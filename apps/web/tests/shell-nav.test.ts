// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { Shell } from "../src/components/shell";

const state = vi.hoisted(() => ({ pathname: "/trades" }));

vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
// next/link and next/image need the App Router runtime; this test reads the nav
// structure, so a plain anchor/img carrying the same attributes is enough.
vi.mock("next/link", () => ({
  default: (raw: Record<string, unknown>) =>
    createElement(
      "a",
      {
        href: String(raw.href),
        className: raw.className,
        "aria-current": raw["aria-current"],
        "aria-label": raw["aria-label"],
        onClick: raw.onClick,
      },
      raw.children as ReactNode,
    ),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt, className }: { src: unknown; alt?: string; className?: string }) =>
    createElement("img", { src: String(src), alt, className }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  state.pathname = "/trades";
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
  // The account menu asks for session, quota and profile; nothing here needs
  // the answers.
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve({ ok: false })),
  );

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const renderShell = () =>
  act(async () =>
    root.render(
      createElement(TooltipProvider, {
        delayDuration: 0,
        children: createElement(Shell, {
          children: createElement("main", { children: "page content" }),
        }),
      }),
    ),
  );

const railLinks = () =>
  Array.from(container.querySelectorAll<HTMLAnchorElement>("aside.journal-rail a"));

it("menempatkan brand dan akun di nav bar atas", async () => {
  await renderShell();

  const topbar = container.querySelector<HTMLElement>("header.journal-topbar");
  expect(topbar, "top nav bar").toBeTruthy();
  expect(topbar!.textContent).toContain("Trade Jurnal");
  expect(topbar!.textContent).toContain("Artian Capital Group");
  expect(topbar!.querySelector('a[href="/"]'), "brand link").toBeTruthy();
  expect(topbar!.querySelector('[aria-label="Account menu"]'), "account menu").toBeTruthy();
  expect(
    topbar!.querySelector('[aria-label="Open navigation"]'),
    "mobile nav trigger",
  ).toBeTruthy();
});

it("menampilkan satu ikon berbeda untuk setiap halaman di rail", async () => {
  await renderShell();

  const links = railLinks();
  // 20 destinations + 3 setup tools; Profile lives in the account menu.
  expect(links).toHaveLength(23);

  const icons = links.map((link) => {
    const svg = link.querySelector("svg");
    expect(svg, `ikon untuk ${link.getAttribute("aria-label")}`).toBeTruthy();
    const glyph = Array.from(svg!.classList).find((name) => name.startsWith("lucide-"));
    expect(glyph, `glyph untuk ${link.getAttribute("aria-label")}`).toBeTruthy();
    return glyph;
  });
  // The rail is icon-only, so a repeated glyph would make two destinations
  // indistinguishable.
  expect(new Set(icons).size).toBe(links.length);

  for (const link of links) {
    expect(link.getAttribute("aria-label"), link.outerHTML).toBeTruthy();
    expect(link.textContent?.trim(), link.outerHTML).toBe("");
  }
});

it("menandai halaman aktif dan memisahkan menu setup", async () => {
  await renderShell();

  const active = railLinks().filter((link) => link.getAttribute("aria-current") === "page");
  expect(active).toHaveLength(1);
  expect(active[0]!.getAttribute("href")).toBe("/trades");

  const rail = container.querySelector<HTMLElement>("aside.journal-rail")!;
  expect(rail.querySelector(".journal-rail-divider"), "pemisah menu setup").toBeTruthy();
  expect(rail.querySelector('a[href="/settings"]'), "link Settings").toBeTruthy();
  // Pengaturan profil pindah dari rail ke menu akun di nav bar atas.
  expect(rail.querySelector('a[href="/profile"]'), "profil tidak di rail").toBeNull();
});

it("menampilkan foto profil di menu akun pojok kanan atas", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: unknown) => {
      if (String(input).includes("/api/profile")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              profile: { display_name: "Artian Trader", avatar_url: "https://cdn.test/me.png" },
            }),
        });
      }
      return Promise.resolve({ ok: false });
    }),
  );

  await renderShell();
  await act(async () => {});

  const topbar = container.querySelector<HTMLElement>("header.journal-topbar")!;
  const photo = topbar.querySelector<HTMLImageElement>('img[alt="Foto profil"]');
  expect(photo, "foto profil di nav bar atas").toBeTruthy();
  expect(photo!.getAttribute("src")).toBe("https://cdn.test/me.png");

  // The account menu carries the profile entry the rail no longer has.
  const trigger = topbar.querySelector('[aria-label="Account menu"]');
  expect(trigger, "pemicu menu akun").toBeTruthy();
});
