"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Reveal committed pages — and the first paint after a load/reload — without
 * delaying navigation or freezing the old screen. */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const main = useRef<HTMLElement>(null);
  const previousPath = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return;
    const firstPaint = previousPath.current === null;
    previousPath.current = pathname;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    const animation = main.current?.animate(
      [
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: firstPaint ? 440 : 240,
        easing: firstPaint ? "cubic-bezier(0.22, 1, 0.36, 1)" : "ease-out",
      },
    );
    const settle = () => {
      if (motion.matches) animation?.cancel();
    };
    motion.addEventListener("change", settle);
    return () => {
      animation?.cancel();
      motion.removeEventListener("change", settle);
    };
  }, [pathname]);

  return (
    <main ref={main} className="journal-main min-w-0 flex-1" data-page-transition>
      {children}
    </main>
  );
}
