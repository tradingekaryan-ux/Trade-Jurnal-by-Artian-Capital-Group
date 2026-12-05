// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AmbientBackground, Reveal, ScrollTopButton } from "../src/components/motion";

const state = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

let container: HTMLDivElement;
let root: Root;
let observers: { callback: IntersectionObserverCallback; element: Element }[];
let originalRect: typeof Element.prototype.getBoundingClientRect;
let originalGetContext: HTMLCanvasElement["getContext"];
let canvasGetContext: ReturnType<typeof vi.fn>;

const rectAt = (top: number, height = 200): DOMRect =>
  ({
    top,
    bottom: top + height,
    left: 0,
    right: 800,
    width: 800,
    height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

const mediaQuery = (matches: boolean) =>
  ({
    matches,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList;

beforeEach(() => {
  state.pathname = "/";
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  observers = [];

  // jsdom has no matchMedia and no 2D canvas; both are optional in the code.
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(false)));
  canvasGetContext = vi.fn(() => {
    const gradient = { addColorStop: vi.fn() };
    return {
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      createRadialGradient: vi.fn(() => gradient),
      fillStyle: "",
      strokeStyle: "",
    };
  });
  originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext =
    canvasGetContext as unknown as HTMLCanvasElement["getContext"];

  class FakeIntersectionObserver {
    constructor(private readonly callback: IntersectionObserverCallback) {}
    observe(element: Element) {
      observers.push({ callback: this.callback, element });
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds = [];
  }
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

  originalRect = Element.prototype.getBoundingClientRect;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  Element.prototype.getBoundingClientRect = originalRect;
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const render = (node: ReactNode) => act(async () => root.render(node));

it("mengangkat bagian yang sudah terlihat tanpa menyembunyikannya lebih dulu", async () => {
  Element.prototype.getBoundingClientRect = () => rectAt(40);

  await render(createElement(Reveal, { from: "up", children: "sudah terlihat" }));

  const section = container.querySelector<HTMLElement>(".reveal")!;
  expect(section.getAttribute("data-reveal")).toBe("up");
  // On screen: the CSS entrance plays on its own, nothing gets armed.
  expect(section.getAttribute("data-armed")).toBeNull();
  expect(observers).toHaveLength(0);
  expect(section.textContent).toContain("sudah terlihat");
});

it("menyembunyikan bagian di bawah lipatan lalu menampilkannya saat masuk viewport", async () => {
  Element.prototype.getBoundingClientRect = () => rectAt(2400);

  await render(createElement(Reveal, { from: "left", children: "di bawah lipatan" }));

  const section = container.querySelector<HTMLElement>(".reveal")!;
  expect(section.getAttribute("data-armed"), "diangkat saat off-screen").not.toBeNull();

  await act(async () => {
    observers[0]!.callback(
      [{ isIntersecting: true, target: observers[0]!.element } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
  expect(section.getAttribute("data-armed")).toBeNull();
  expect(section.textContent).toContain("di bawah lipatan");
});

it("membiarkan konten tetap terlihat saat pengunjung meminta reduced motion", async () => {
  Element.prototype.getBoundingClientRect = () => rectAt(2400);
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => mediaQuery(query.includes("reduce"))),
  );

  await render(createElement(Reveal, { from: "down", children: "tanpa animasi" }));

  expect(container.querySelector<HTMLElement>(".reveal")!.getAttribute("data-armed")).toBeNull();
  expect(observers).toHaveLength(0);
});

it("menaikkan tombol scroll ke atas setelah halaman digulir", async () => {
  Object.defineProperty(window, "scrollY", { configurable: true, writable: true, value: 0 });
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);

  await render(createElement(ScrollTopButton));
  const button = container.querySelector<HTMLButtonElement>('[aria-label="Kembali ke atas"]')!;
  expect(button.getAttribute("data-visible")).toBe("false");
  expect(button.tabIndex).toBe(-1);

  await act(async () => {
    Object.defineProperty(window, "scrollY", { configurable: true, writable: true, value: 900 });
    window.dispatchEvent(new Event("scroll"));
  });
  expect(button.getAttribute("data-visible")).toBe("true");
  expect(button.tabIndex).toBe(0);

  await act(async () => button.click());
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
});

it("memasang field partikel di dashboard", async () => {
  state.pathname = "/";
  await render(createElement(AmbientBackground));

  expect(container.querySelector("canvas"), "canvas partikel").toBeTruthy();
  expect(container.querySelector(".ambient-field"), "glow ambien").toBeTruthy();
});

it("tidak memasang field partikel di halaman data", async () => {
  state.pathname = "/trades";
  await render(createElement(AmbientBackground));

  expect(container.querySelector("canvas")).toBeNull();
  expect(container.innerHTML).toBe("");
});
