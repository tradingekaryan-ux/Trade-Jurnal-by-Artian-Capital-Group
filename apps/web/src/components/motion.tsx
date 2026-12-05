"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Screens that get the ambient particle field: dashboard and auth. The data
 * screens stay quiet behind their numbers. */
const AMBIENT_PATHS = new Set(["/", "/login", "/register"]);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  glow: boolean;
}

/** Parse a #rgb/#rrggbb token into channels for canvas rgba(). */
function readRgb(value: string): [number, number, number] {
  const hex = value.trim().replace(/^#/, "");
  const toInt = (part: string) => parseInt(part.length === 1 ? part + part : part, 16);
  if (hex.length === 3)
    return [toInt(hex.slice(0, 1)), toInt(hex.slice(1, 2)), toInt(hex.slice(2, 3))];
  if (hex.length === 6)
    return [toInt(hex.slice(0, 2)), toInt(hex.slice(2, 4)), toInt(hex.slice(4, 6))];
  return [204, 255, 0];
}

/** Slow lime dust with faint threads between neighbours. Static when the
 * visitor prefers reduced motion, and never blocking the main thread. */
export function ParticleField({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    const context = ctx;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 1;
    let height = 1;
    let rgb: [number, number, number] = [204, 255, 0];
    let particles: Particle[] = [];
    let frame = 0;

    const color = () => {
      const token = getComputedStyle(document.documentElement).getPropertyValue("--brand");
      rgb = token ? readRgb(token) : [204, 255, 0];
    };

    const seed = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(window.innerWidth, 1);
      height = Math.max(window.innerHeight, 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.max(26, Math.min(80, Math.round((width * height) / 26_000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.26,
        vy: (Math.random() - 0.5) * 0.26,
        r: Math.random() * 1.5 + 0.6,
        a: Math.random() * 0.4 + 0.16,
        glow: Math.random() < 0.12,
      }));
    };

    const draw = (move: boolean) => {
      const [r, g, b] = rgb;
      context.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        if (!a) continue;
        for (let j = i + 1; j < particles.length; j++) {
          const c = particles[j];
          if (!c) continue;
          const dist = Math.hypot(a.x - c.x, a.y - c.y);
          if (dist > 130) continue;
          context.strokeStyle = `rgba(${r}, ${g}, ${b}, ${((1 - dist / 130) * 0.14).toFixed(3)})`;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(c.x, c.y);
          context.stroke();
        }
      }
      for (const p of particles) {
        if (move) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -4) p.x = width + 4;
          else if (p.x > width + 4) p.x = -4;
          if (p.y < -4) p.y = height + 4;
          else if (p.y > height + 4) p.y = -4;
        }
        if (p.glow) {
          const halo = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 6);
          halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${p.a})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          context.fillStyle = halo;
          context.beginPath();
          context.arc(p.x, p.y, p.r * 6, 0, Math.PI * 2);
          context.fill();
        }
        context.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        context.fill();
      }
    };

    const tick = () => {
      if (!document.hidden) draw(true);
      frame = requestAnimationFrame(tick);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches) {
        draw(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      color();
      seed();
      draw(false);
    };

    // Re-read the accent when the theme flips so the dust keeps its colour.
    const theme = new MutationObserver(color);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    sync();
    restart();
    window.addEventListener("resize", sync);
    reduced.addEventListener("change", restart);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
      reduced.removeEventListener("change", restart);
      theme.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn("h-full w-full", className)} />;
}

/** Fixed ambience behind the dashboard and the auth screens. */
export function AmbientBackground() {
  const pathname = usePathname();
  if (!AMBIENT_PATHS.has(pathname)) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <div className="ambient-field absolute inset-0" />
      <ParticleField className="absolute inset-0" />
    </div>
  );
}

/**
 * Slide a section in from `once` it is on screen. Sections already in view
 * animate from the first paint via CSS keyframes; sections below the fold are
 * armed (hidden, animation off) here and replay when the observer sees them —
 * so nothing blinks and a missing observer never strands content at opacity 0.
 */
export function Reveal({
  children,
  from = "up",
  delay = 0,
  className,
}: {
  children: ReactNode;
  from?: "up" | "down" | "left" | "right";
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    // On screen: the CSS entrance already plays on its own.
    if (rect.bottom > 0 && rect.top < window.innerHeight) return;
    setArmed(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setArmed(false);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn("reveal", className)}
      data-reveal={from}
      data-armed={armed ? "" : undefined}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** Rises from the corner once the page scrolls, and glides back to the top. */
export function ScrollTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 320);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toTop = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Kembali ke atas"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      data-visible={visible}
      className="scroll-top-btn fixed bottom-5 right-5 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <ArrowUp className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
