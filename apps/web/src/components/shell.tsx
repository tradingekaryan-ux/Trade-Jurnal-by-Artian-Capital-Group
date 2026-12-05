"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { FILTER_KEYS } from "@luxalgo/journal-core";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bitcoin,
  BookOpen,
  BookText,
  BookmarkPlus,
  Building2,
  CalendarClock,
  CalendarDays,
  ChartCandlestick,
  ChartColumnBig,
  FlaskConical,
  Import,
  Landmark,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  ListOrdered,
  Megaphone,
  Menu,
  NotebookPen,
  Plus,
  Settings,
  Share2,
  Store,
  Trophy,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ArtianMark } from "@/components/artian-mark";

import { UserMenu, UserMenuCompact } from "./user-menu";
import { PoweredByLuxAlgo } from "./powered-by-luxalgo";
import { ThemeToggle } from "./theme";
import { PageTransition } from "./page-transition";
import { ScrollTopButton } from "./motion";
import { Button } from "./ui/button";
import { HoverHint } from "./ui/tooltip";

/** Ordered like a standard workspace: overview → journals → daily workflow →
 * review → research → community. Profile lives in the top-bar account menu;
 * setup tools live in NAV_SETUP. Every destination gets its own glyph because
 * the desktop rail is icon-only. */
const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/journal/cfd", label: "CFD journal", icon: ChartCandlestick },
  { href: "/journal/futures", label: "Futures journal", icon: CalendarClock },
  { href: "/journal/crypto", label: "Crypto journal", icon: Bitcoin },
  { href: "/journal/stock", label: "US Stock journal", icon: Building2 },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/journal", label: "Daily journal", icon: NotebookPen },
  { href: "/trades", label: "Trades", icon: ListOrdered },
  { href: "/notebook", label: "Notebook", icon: BookText },
  { href: "/playbooks", label: "Playbooks", icon: BookOpen },
  { href: "/progress", label: "Progress", icon: ListChecks },
  { href: "/missed", label: "Missed trades", icon: BookmarkPlus },
  { href: "/reports", label: "Reports", icon: ChartColumnBig },
  { href: "/prop-sim", label: "Strategy lab", icon: FlaskConical },
  { href: "/prop-firms", label: "Prop firms", icon: Landmark },
  { href: "/ranking", label: "Ranking", icon: Trophy },
  { href: "/share", label: "PnL & Post Share", icon: Share2 },
  { href: "/promo", label: "Promo", icon: Megaphone },
  { href: "/ideas", label: "Trades Idea", icon: Lightbulb },
  { href: "/marketplace", label: "Marketplace", icon: Store },
] as const;

const NAV_SETUP = [
  { href: "/import", label: "Import", icon: Import },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

/** Highlight exactly one section, even where routes share a prefix. */
const isNavActive = (href: string, pathname: string): boolean => {
  if (href === "/") return pathname === "/";
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  // /journal/[date] belongs to Daily journal; /journal/cfd|futures|... do not.
  if (href === "/journal" && /^\/journal\/(cfd|futures|crypto|stock)(\/|$)/.test(pathname))
    return false;
  return true;
};

/** Icon-only destination for the desktop rail; the label rides in a hover hint. */
function RailLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <HoverHint content={label} side="right">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        aria-label={label}
        className={cn(
          "journal-rail-link flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground",
          !active && "hover:bg-accent hover:text-foreground",
        )}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </Link>
    </HoverHint>
  );
}

/** Labelled destination used inside the mobile drawer. */
function NavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="journal-nav-link text-muted-foreground"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const filterQuery = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = search.get(key);
    if (value) filterQuery.set(key, value);
  }
  if (search.get("range")) filterQuery.set("range", search.get("range")!);
  // Halaman publik memakai guest shell — tanpa navigasi, logout, atau toggle internal.
  if (pathname === "/login" || pathname === "/register") return <>{children}</>;
  const navigation = () => (
    <nav
      aria-label="Journal navigation"
      className="journal-sidebar-navigation min-h-0 flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto overscroll-contain p-2"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) setMenuOpen(false);
      }}
    >
      {NAV.map(({ href, label, icon }) => (
        <NavLink
          key={href}
          href={href === "/prop-firms" ? href : filterQuery.size ? `${href}?${filterQuery}` : href}
          label={label}
          icon={icon}
          active={isNavActive(href, pathname)}
        />
      ))}
      <div className="!my-3 border-t" />
      {NAV_SETUP.map(({ href, label, icon }) => (
        <NavLink
          key={href}
          href={filterQuery.size ? `${href}?${filterQuery}` : href}
          label={label}
          icon={icon}
          active={isNavActive(href, pathname)}
        />
      ))}
    </nav>
  );
  const rail = (
    <nav
      aria-label="Journal navigation"
      className="journal-rail-navigation flex min-h-0 flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1.5 py-2"
    >
      {NAV.map(({ href, label, icon }) => (
        <RailLink
          key={href}
          href={href === "/prop-firms" ? href : filterQuery.size ? `${href}?${filterQuery}` : href}
          label={label}
          icon={icon}
          active={isNavActive(href, pathname)}
        />
      ))}
      <div className="journal-rail-divider w-full" />
      {NAV_SETUP.map(({ href, label, icon }) => (
        <RailLink
          key={href}
          href={filterQuery.size ? `${href}?${filterQuery}` : href}
          label={label}
          icon={icon}
          active={isNavActive(href, pathname)}
        />
      ))}
    </nav>
  );
  const footer = (
    <div className="journal-sidebar-footer space-y-1.5 border-t p-3 text-xs text-muted-foreground">
      <UserMenu />
      <PoweredByLuxAlgo />
      <div>Bukan nasihat investasi.</div>
    </div>
  );
  return (
    <div className="journal-shell flex min-h-dvh flex-col">
      <header className="journal-topbar sticky top-0 flex h-12 shrink-0 items-center gap-2 border-b bg-background/70 px-2.5 backdrop-blur-xl">
        <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogPrimitive.Trigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="journal-nav-overlay fixed inset-0 z-40 bg-black/55 backdrop-blur-sm" />
            <DialogPrimitive.Content
              className="journal-nav-drawer fixed inset-y-0 left-0 z-50 flex w-[min(288px,calc(100vw-40px))] flex-col border-r bg-card shadow-2xl"
              aria-describedby={undefined}
            >
              <div className="flex h-12 shrink-0 items-center gap-2.5 border-b px-4">
                <ArtianMark className="h-5 w-5" />
                <DialogPrimitive.Title className="text-sm font-semibold">
                  Trade Jurnal
                </DialogPrimitive.Title>
                <DialogPrimitive.Close asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ml-auto h-8 w-8"
                    aria-label="Close navigation"
                  >
                    <X />
                  </Button>
                </DialogPrimitive.Close>
              </div>
              {navigation()}
              {footer}
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
        <Link href="/" className="journal-topbar-brand">
          <ArtianMark className="h-5 w-5 shrink-0" />
          <span className="journal-topbar-wordmark hidden min-[380px]:inline">Trade Jurnal</span>
        </Link>
        <span className="journal-topbar-sep hidden sm:block" aria-hidden="true" />
        <span className="journal-topbar-tag hidden md:block">Artian Capital Group</span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button asChild variant="outline" size="sm" className="hidden h-8 gap-1.5 sm:inline-flex">
            <Link href="/import">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Impor
            </Link>
          </Button>
          <ThemeToggle iconOnly />
          <UserMenuCompact />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          className="journal-rail sticky top-12 hidden h-[calc(100dvh-3rem)] shrink-0 flex-col border-r bg-background/70 backdrop-blur-xl lg:flex"
          aria-label="Sections"
        >
          {rail}
        </aside>
        <PageTransition>{children}</PageTransition>
      </div>
      <ScrollTopButton />
    </div>
  );
}
