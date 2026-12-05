"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CreatePostFabProps {
  /** Judul popup, mis. "Buat promo baru". */
  title: string;
  /** Deskripsi singkat di bawah judul (opsional). */
  description?: string;
  /** Label tombol mengambang untuk aksesibilitas. */
  label?: string;
  /** Isi form — menerima fungsi close untuk menutup popup setelah sukses. */
  children: (close: () => void) => ReactNode;
}

/**
 * Tombol mengambang "+" di atas FAB Discord (bottom-20 right-5) yang
 * memunculkan form postingan dalam popup window. Menggantikan form yang
 * sebelumnya selalu tampil di halaman promo / trade idea / marketplace.
 */
export function CreatePostFab({ title, description, label, children }: CreatePostFabProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={label ?? title}
        title={label ?? title}
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/40 transition-transform hover:scale-105"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children(() => setOpen(false))}
        </DialogContent>
      </Dialog>
    </>
  );
}
