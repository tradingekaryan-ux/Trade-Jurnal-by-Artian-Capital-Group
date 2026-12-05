// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DashboardLayout } from "../src/components/dashboard-layout";
import { TooltipProvider } from "../src/components/ui/tooltip";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  if (!Element.prototype.animate) {
    Element.prototype.animate = function animate() {
      const animation = {
        onfinish: null as null | (() => void),
        cancel() {},
        finished: Promise.resolve(),
        play() {},
        pause() {},
      };
      queueMicrotask(() => animation.onfinish?.());
      return animation as unknown as ReturnType<typeof Element.prototype.animate>;
    };
  }
  if (!globalThis.crypto?.randomUUID) {
    vi.stubGlobal("crypto", {
      ...globalThis.crypto,
      randomUUID: () => `id-${Math.random().toString(16).slice(2)}`,
    });
  }

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const widgets = [
  {
    id: "widget-0",
    label: "Net P&L",
    size: "small" as const,
    layoutGroup: "summary" as const,
    content: createElement("div", { children: "Net P&L card" }),
  },
  {
    id: "widget-1",
    label: "Trade win %",
    size: "small" as const,
    layoutGroup: "summary" as const,
    content: createElement("div", { children: "Win % card" }),
  },
  {
    id: "widget-2",
    label: "Calendar",
    size: "wide" as const,
    layoutGroup: "detail" as const,
    content: createElement("div", { children: "Calendar card" }),
  },
];

const renderLayout = () =>
  act(async () =>
    root.render(
      createElement(TooltipProvider, {
        delayDuration: 0,
        children: createElement(DashboardLayout, { widgets }),
      }),
    ),
  );

const clickButton = async (label: string) => {
  const button = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (item) => item.getAttribute("aria-label") === label || item.textContent?.trim() === label,
  );
  expect(button, `button "${label}"`).toBeTruthy();
  await act(async () => button!.click());
};

it("membuka panel Layouts tanpa exception", async () => {
  await renderLayout();
  expect(container.textContent).toContain("3 of 3 cards");

  await clickButton("Dashboard layouts");
  expect(document.body.textContent).toContain("Dashboard layouts");
  expect(document.body.textContent).toContain("Presets");
});

it("membuka panel Customize tanpa exception", async () => {
  await renderLayout();

  const customize = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (item) => item.textContent?.includes("Customize"),
  );
  expect(customize, "Customize trigger").toBeTruthy();
  await act(async () => customize!.click());
  expect(document.body.textContent).toContain("Dashboard cards");
  expect(document.body.textContent).toContain("3 visible");
});

it("menyembunyikan dan menampilkan kartu kembali tanpa exception", async () => {
  await renderLayout();

  const customize = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (item) => item.textContent?.includes("Customize"),
  );
  await act(async () => customize!.click());

  const toggle = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>("[data-card-toggle]")).find(
      (item) => item.getAttribute("aria-label") === "Show Calendar",
    );
  expect(toggle(), "Calendar toggle").toBeTruthy();
  await act(async () => toggle()!.click());
  expect(container.textContent).toContain("1 card is hidden");

  expect(toggle(), "Calendar toggle after hiding").toBeTruthy();
  await act(async () => toggle()!.click());
  expect(container.textContent).toContain("3 of 3 cards");
});
