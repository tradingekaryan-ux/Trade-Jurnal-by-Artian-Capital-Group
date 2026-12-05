// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("@/components/filter-bar", () => ({ FilterBar: () => null }));

const { default: PromoPage } = await import("../src/app/promo/page");
const { default: IdeasPage } = await import("../src/app/ideas/page");
const { default: MarketplacePage } = await import("../src/app/marketplace/page");

const SESSION = {
  id: "u1",
  authenticated: true,
  username: "tester",
  isAdmin: false,
  role: "member",
};

let container: HTMLDivElement;
let root: Root;

/** Stub global fetch. Key = "METHOD /url-prefix", value = body JSON. */
const stubFetch = (routes: Record<string, unknown>) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = ((init?.method as string) || "GET").toUpperCase();
      const key = Object.keys(routes).find((candidate) => {
        const [verb = "", ...rest] = candidate.split(" ");
        return verb.toUpperCase() === method && url.startsWith(rest.join(" "));
      });
      return { ok: true, json: async () => (key ? routes[key] : {}) };
    }),
  );
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // jsdom tidak menyediakan ObjectURL untuk preview gambar marketplace.
  if (typeof URL.createObjectURL !== "function") {
    Object.defineProperty(URL, "createObjectURL", {
      value: () => "blob:mock",
      configurable: true,
    });
  }
  if (typeof URL.revokeObjectURL !== "function") {
    Object.defineProperty(URL, "revokeObjectURL", { value: () => {}, configurable: true });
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

const mount = (page: ReactNode) => act(async () => root.render(page));

/** Tombol mengambang pembuka popup — dirender di halaman, bukan portal. */
const fab = (label: string) =>
  Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.getAttribute("aria-label") === label,
  );

/** Popup Radix dirender via portal ke document.body. */
const dialog = () => document.querySelector<HTMLElement>(".journal-dialog");

const openFab = async (label: string) => {
  const trigger = fab(label);
  expect(trigger, `tombol mengambang "${label}"`).toBeTruthy();
  await act(async () => trigger!.click());
};

const clickByText = async (text: string, scope: ParentNode = document) => {
  const button = Array.from(scope.querySelectorAll<HTMLButtonElement>("button")).find(
    (item) => item.textContent?.trim() === text,
  );
  expect(button, `tombol "${text}"`).toBeTruthy();
  await act(async () => button!.click());
};

const setInputValue = (input: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

const setFile = (input: HTMLInputElement, file: File) => {
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change", { bubbles: true }));
};

const closeViaX = async () => {
  const close = dialog()?.querySelector<HTMLButtonElement>('button[aria-label="Tutup"]');
  expect(close, "tombol tutup X").toBeTruthy();
  await act(async () => close!.click());
};

// ─── /promo ─────────────────────────────────────────────────────────────────

it("promo: form tersembunyi secara default, tombol + membuka popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/promos": { promos: [] },
    "POST /api/promos": { id: "new1" },
  });
  await mount(createElement(PromoPage));

  expect(container.textContent).not.toContain("Buat promo baru");
  expect(container.textContent).not.toContain("Posting promo");
  expect(fab("Buat promo baru")).toBeTruthy();

  await openFab("Buat promo baru");
  expect(dialog()).toBeTruthy();
  expect(dialog()?.textContent).toContain("Buat promo baru");
  expect(dialog()?.textContent).toContain("Posting promo");
});

it("promo: popup menutup otomatis setelah posting berhasil", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/promos": { promos: [] },
    "POST /api/promos": { id: "new1" },
  });
  await mount(createElement(PromoPage));
  await openFab("Buat promo baru");

  const title = dialog()!.querySelector<HTMLInputElement>("#promo-title");
  expect(title).toBeTruthy();
  act(() => setInputValue(title!, "Promo uji popup"));

  await clickByText("Posting promo", dialog()!);
  expect(dialog()).toBeNull();
});

it("promo: tombol X menutup popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/promos": { promos: [] },
  });
  await mount(createElement(PromoPage));
  await openFab("Buat promo baru");
  expect(dialog()).toBeTruthy();

  await closeViaX();
  expect(dialog()).toBeNull();
});

// ─── /ideas ──────────────────────────────────────────────────────────────────

it("ideas: form tersembunyi secara default, tombol + membuka popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/posts": { posts: [] },
    "POST /api/promos": { id: "new1" },
  });
  await mount(createElement(IdeasPage));

  expect(container.textContent).not.toContain("Buat trade idea");
  expect(container.textContent).not.toContain("Posting idea");
  expect(fab("Buat trade idea")).toBeTruthy();

  await openFab("Buat trade idea");
  expect(dialog()).toBeTruthy();
  expect(dialog()?.textContent).toContain("Buat trade idea");
  expect(dialog()?.textContent).toContain("Posting idea");
});

it("ideas: popup menutup otomatis setelah posting berhasil", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/posts": { posts: [] },
    "POST /api/promos": { id: "new1" },
  });
  await mount(createElement(IdeasPage));
  await openFab("Buat trade idea");

  const title = dialog()!.querySelector<HTMLInputElement>("#idea-title");
  expect(title).toBeTruthy();
  act(() => setInputValue(title!, "Setup breakout uji"));

  const image = dialog()!.querySelector<HTMLInputElement>("#idea-image");
  expect(image).toBeTruthy();
  act(() => setFile(image!, new File(["chart"], "chart.png", { type: "image/png" })));

  await clickByText("Posting idea", dialog()!);
  expect(dialog()).toBeNull();
});

it("ideas: tombol X menutup popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/posts": { posts: [] },
  });
  await mount(createElement(IdeasPage));
  await openFab("Buat trade idea");
  expect(dialog()).toBeTruthy();

  await closeViaX();
  expect(dialog()).toBeNull();
});

// ─── /marketplace ────────────────────────────────────────────────────────────

it("marketplace: form tersembunyi secara default, tombol + membuka popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/marketplace": { products: [] },
    "POST /api/marketplace": { id: "new1" },
  });
  await mount(createElement(MarketplacePage));

  expect(container.textContent).not.toContain("Posting produk baru");
  expect(container.textContent).not.toContain("Posting produk");
  expect(fab("Posting produk baru")).toBeTruthy();

  await openFab("Posting produk baru");
  expect(dialog()).toBeTruthy();
  expect(dialog()?.textContent).toContain("Posting produk baru");
  expect(dialog()?.textContent).toContain("Posting produk");
});

it("marketplace: popup menutup otomatis setelah posting berhasil", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/marketplace": { products: [] },
    "POST /api/marketplace": { id: "new1" },
  });
  await mount(createElement(MarketplacePage));
  await openFab("Posting produk baru");

  const title = dialog()!.querySelector<HTMLInputElement>("#market-title");
  expect(title).toBeTruthy();
  act(() => setInputValue(title!, "EA Uji Popup"));

  const image = dialog()!.querySelector<HTMLInputElement>('input[type="file"]');
  expect(image).toBeTruthy();
  act(() => setFile(image!, new File(["cover"], "cover.png", { type: "image/png" })));

  // Minimal satu opsi kontak/unduhan harus aktif agar tombol submit enabled.
  const checkbox = dialog()!.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(checkbox).toBeTruthy();
  await act(async () => checkbox!.click());

  await clickByText("Posting produk", dialog()!);
  expect(dialog()).toBeNull();
});

it("marketplace: tombol X menutup popup", async () => {
  stubFetch({
    "GET /api/auth": SESSION,
    "GET /api/marketplace": { products: [] },
  });
  await mount(createElement(MarketplacePage));
  await openFab("Posting produk baru");
  expect(dialog()).toBeTruthy();

  await closeViaX();
  expect(dialog()).toBeNull();
});
