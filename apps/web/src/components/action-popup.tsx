"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type PopupStatus = "loading" | "success" | "error" | "hidden";

interface PopupState {
  status: PopupStatus;
  title: string;
  message: string;
}

let state: PopupState = { status: "hidden", title: "", message: "" };
const listeners = new Set<(s: PopupState) => void>();

function notify() {
  listeners.forEach((fn) => fn({ ...state }));
}

let dismissTimer: ReturnType<typeof setTimeout> | null = null;

function clearTimer() {
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }
}

export function showLoading(title = "Memproses…") {
  clearTimer();
  state = { status: "loading", title, message: "" };
  notify();
}

export function showSuccess(message?: string, title?: string) {
  clearTimer();
  state = { status: "success", title: title ?? "Berhasil", message: message ?? "Berhasil" };
  notify();
  dismissTimer = setTimeout(() => {
    state = { status: "hidden", title: "", message: "" };
    notify();
  }, 1400);
}

export function showError(message?: string, title?: string) {
  clearTimer();
  state = { status: "error", title: title ?? "Gagal", message: message ?? "Terjadi kesalahan" };
  notify();
  dismissTimer = setTimeout(() => {
    state = { status: "hidden", title: "", message: "" };
    notify();
  }, 3200);
}

export function closeActionPopup() {
  clearTimer();
  state = { status: "hidden", title: "", message: "" };
  notify();
}

export function ActionPopup() {
  const [s, setS] = useState<PopupState>(state);

  useEffect(() => {
    listeners.add(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);

  if (s.status === "hidden") return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={() => {
        if (s.status !== "loading") closeActionPopup();
      }}
    >
      <div
        className={cn(
          "mx-4 w-full max-w-xs rounded-2xl border bg-card p-6 text-center shadow-2xl",
          "animate-in fade-in zoom-in-95 duration-200",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex justify-center">
          {s.status === "loading" && <Loader2 className="h-12 w-12 animate-spin text-primary" />}
          {s.status === "success" && (
            <CheckCircle2 className="h-12 w-12 text-profit animate-in zoom-in duration-300" />
          )}
          {s.status === "error" && (
            <XCircle className="h-12 w-12 text-destructive animate-in zoom-in duration-300" />
          )}
        </div>
        <p className="text-base font-semibold">{s.title}</p>
        {s.message && <p className="mt-1 text-sm text-muted-foreground break-words">{s.message}</p>}
        {s.status !== "loading" && (
          <button
            type="button"
            className="mt-4 text-xs text-muted-foreground underline"
            onClick={closeActionPopup}
          >
            Tutup
          </button>
        )}
      </div>
    </div>
  );
}
