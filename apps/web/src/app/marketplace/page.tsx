"use client";

import { useEffect, useMemo, useState } from "react";
import { FilterBar } from "@/components/filter-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerifiedBadge } from "@/components/verified-badge";
import { CreatePostFab } from "@/components/create-post-fab";
import { useToast } from "@/components/ui/toast";

const KINDS: readonly string[] = ["product", "service"];
const PRICE_TYPES: readonly string[] = ["free", "fixed", "hidden", "negotiable"];

const PRICE_LABELS: Record<string, string> = {
  free: "Gratis",
  fixed: "Fixed",
  hidden: "Dirahasiakan",
  negotiable: "Bisa nego",
};
const KIND_LABELS: Record<string, string> = {
  product: "Produk Digital",
  service: "Jasa",
};

interface MarketProduct {
  id: string;
  userId: string;
  author: string;
  authorRole?: string;
  kind: "product" | "service";
  title: string;
  description: string;
  category: string;
  priceType: "free" | "fixed" | "hidden" | "negotiable";
  priceAmount: number;
  contactEnabled: boolean;
  urlEnabled: boolean;
  contactWhatsapp: string | null;
  productUrl: string | null;
  coverImageUrl: string | null;
  coverImageName: string | null;
  images: Array<{ url: string; name: string }>;
  createdAt: string;
  hasImage: boolean;
}

interface Session {
  id: string | null;
  authenticated: boolean;
  username: string | null;
}

interface MarketVoteSummary {
  average: number;
  count: number;
  mine: number | null;
}

export default function MarketplacePage() {
  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [votes, setVotes] = useState<Record<string, MarketVoteSummary>>({});
  const [session, setSession] = useState<Session | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("indicator");
  const [kind, setKind] = useState("product");
  const [priceType, setPriceType] = useState<"free" | "fixed" | "hidden" | "negotiable">("free");
  const [priceAmount, setPriceAmount] = useState(0);
  const [contactEnabled, setContactEnabled] = useState(false);
  const [urlEnabled, setUrlEnabled] = useState(false);
  const [contactWhatsapp, setContactWhatsapp] = useState("");
  const [formattedWhatsapp, setFormattedWhatsapp] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Preview URLs dari File — dibuat sekali per perubahan images lalu di-revoke
  // saat berganti/unmount supaya tidak terjadi memory leak object URL.
  const imageUrls = useMemo(() => images.map((file) => URL.createObjectURL(file)), [images]);
  useEffect(() => {
    return () => {
      for (const url of imageUrls) URL.revokeObjectURL(url);
    };
  }, [imageUrls]);

  const loadVotes = (items: MarketProduct[]) => {
    if (items.length === 0) {
      setVotes({});
      return;
    }
    fetch(`/api/marketplace/vote?ids=${encodeURIComponent(items.map((p) => p.id).join(","))}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { votes: Record<string, MarketVoteSummary> }) => setVotes(body.votes))
      .catch(() => setVotes({}));
  };

  const load = () => {
    fetch("/api/marketplace")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { products: MarketProduct[] }) => {
        setProducts(body.products);
        loadVotes(body.products);
      })
      .catch(() => setError("Gagal memuat marketplace."));
  };
  useEffect(() => {
    load();
    fetch("/api/auth")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: Session) => setSession(body))
      .catch(() => setSession(null));
  }, []);

  const { show: showToast } = useToast();

  const submit = async (close?: () => void) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("title", title);
      form.set("description", description);
      form.set("category", category);
      form.set("kind", kind);
      form.set("priceType", priceType);
      form.set("priceAmount", String(priceAmount));
      form.set("contactEnabled", String(contactEnabled));
      form.set("urlEnabled", String(urlEnabled));
      form.set("contactWhatsapp", contactWhatsapp);
      form.set("productUrl", productUrl);
      images.forEach((file, index) => form.set(`image${index + 1}`, file));
      const response = await fetch("/api/marketplace", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Gagal membuat produk.");
      setTitle("");
      setDescription("");
      setCategory("indicator");
      setKind("product");
      setPriceType("free");
      setPriceAmount(0);
      setContactEnabled(false);
      setUrlEnabled(false);
      setContactWhatsapp("");
      setProductUrl("");
      setImages([]);
      showToast({ title: "Produk berhasil diposting.", variant: "success" });
      close?.();
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal membuat produk.");
      showToast({
        title: "Gagal membuat produk.",
        description: cause instanceof Error ? cause.message : "",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const vote = async (product: MarketProduct, value: number) => {
    try {
      const response = await fetch("/api/marketplace/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, value }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Gagal memberi bintang.");
      setVotes((current) => ({ ...current, [product.id]: body as MarketVoteSummary }));
      showToast({ title: "Bintang tersimpan.", variant: "success" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memberi bintang.");
      showToast({
        title: "Gagal memberi bintang.",
        description: cause instanceof Error ? cause.message : "",
        variant: "destructive",
      });
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Nomor WhatsApp disalin.");
    } catch {
      setError("Gagal menyalin. Salin manual saja.");
    }
  };

  const starFill = (summary: MarketVoteSummary | undefined, star: number) => {
    if (!summary) return "outline";
    if (summary.average >= star - 0.25) return "default";
    return "outline";
  };

  const whatsappLink = (number: string) => {
    const digits = number.replace(/[^0-9]/g, "");
    return `https://wa.me/${digits}`;
  };

  const formatWhatsapp = (value: string): string => {
    const digits = value.replace(/[^0-9+]/g, "");
    if (!digits) return "";
    let formatted = "";
    let i = 0;
    if (digits.startsWith("+")) {
      formatted = "+";
      i = 1;
    } else if (digits.startsWith("62") && digits.length > 2) {
      formatted = "+62 ";
      i = 2;
    } else if (digits.startsWith("08")) {
      formatted = digits.slice(0, 4);
      i = 4;
    }
    while (i < digits.length) {
      if (formatted) formatted += " ";
      formatted += digits.slice(i, i + 4);
      i += 4;
    }
    return formatted;
  };

  return (
    <div>
      <FilterBar title="Marketplace" />
      <div className="mx-auto max-w-5xl space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          Jual beli produk digital trading (EA, Cbot, Indicator, dll.) dan jasa. Produk disertai
          maksimal 5 gambar (gambar pertama wajib sebagai cover). Penjual dapat mengaktifkan
          "Hubungi Penjual" (WhatsApp) dan/atau "Product URL" (unduhan langsung). Keduanya bisa
          aktif bersamaan. Untuk mengedit atau menghapus produk Anda sendiri, buka halaman{" "}
          <a href="/profile" className="underline">
            Profile
          </a>
          .
        </p>

        <CreatePostFab
          title="Posting produk baru"
          description="Jual produk digital (EA, Cbot, Indicator, dll.) atau jasa."
          label="Posting produk baru"
        >
          {(close) => (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="market-title">Judul</Label>
                  <Input
                    id="market-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="EA Scalping Pro v2"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="market-kind">Jenis</Label>
                  <select
                    id="market-kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as "product" | "service")}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="market-category">Kategori</Label>
                  <Input
                    id="market-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Indicator, EA, Cbot, Signal, Jasa, dll."
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="market-price-type">Tipe Harga</Label>
                  <select
                    id="market-price-type"
                    value={priceType}
                    onChange={(e) => setPriceType(e.target.value as any)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {PRICE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {PRICE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                {priceType === "fixed" && (
                  <div className="space-y-1">
                    <Label htmlFor="market-price-amount">Harga (USD)</Label>
                    <Input
                      id="market-price-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={String(priceAmount)}
                      onChange={(e) => setPriceAmount(Number(e.target.value) || 0)}
                      placeholder="1.00"
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <Label>Opsi Kontak &amp; Unduhan (bisa pilih keduanya)</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={contactEnabled}
                      onChange={(e) => setContactEnabled(e.target.checked)}
                    />
                    <Label>Hubungi Penjual (WhatsApp)</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={urlEnabled}
                      onChange={(e) => setUrlEnabled(e.target.checked)}
                    />
                    <Label>Product URL (unduhan langsung)</Label>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Ini bukan ekspedisi fisik. Pilih kontak WhatsApp jika pembeli harus menghubungi
                  Anda terlebih dahulu, atau Product URL jika pembeli bisa mengunduh langsung.
                  Keduanya bisa aktif bersama.
                </p>
              </div>
              {contactEnabled && (
                <div className="space-y-1">
                  <Label htmlFor="market-contact-whatsapp">Nomor WhatsApp</Label>
                  <Input
                    id="market-contact-whatsapp"
                    type="tel"
                    value={formattedWhatsapp}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9+]/g, "");
                      setContactWhatsapp(raw);
                      setFormattedWhatsapp(formatWhatsapp(raw));
                    }}
                    placeholder="0812 3456 7890"
                  />
                  <p className="text-xs text-muted-foreground">
                    Pengguna akan diarahkan ke WhatsApp Anda untuk kontak langsung.
                  </p>
                </div>
              )}
              {urlEnabled && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="market-product-url">Product URL</Label>
                    <Input
                      id="market-product-url"
                      type="url"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={urlEnabled}
                      onChange={(e) => setUrlEnabled(e.target.checked)}
                    />
                    <Label>Aktifkan unduhan langsung</Label>
                  </div>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="market-description">Deskripsi</Label>
                <textarea
                  id="market-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                  placeholder="Fitur, cara instalasi, syarat, dan lain-lain…"
                />
              </div>
              <div className="space-y-1">
                <Label>Gambar (maksimal 5, cover wajib)</Label>
                <div className="flex flex-wrap gap-2">
                  {images.map((file, index) => (
                    <div key={index} className="relative group">
                      <img
                        src={imageUrls[index]}
                        alt={file.name}
                        className="h-20 w-24 rounded-md object-cover"
                      />
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setImages(images.filter((_, i) => i !== index))}
                        className="absolute -top-2 -right-2 h-6 w-6 p-0"
                      >
                        ×
                      </Button>
                    </div>
                  ))}
                  {images.length < 5 && (
                    <label className="flex h-20 w-24 items-center justify-center rounded-md border border-dashed border-muted text-xs text-muted-foreground hover:border-lime cursor-pointer group">
                      <span className="group-hover:text-lime">+ Gambar</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          const newFiles = Array.from(e.target.files ?? []);
                          const remaining = 5 - images.length;
                          setImages([...images, ...newFiles.slice(0, remaining)]);
                        }}
                      />
                    </label>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Gambar pertama adalah cover produk. Maksimal 5 gambar, masing-masing maksimal 16
                  MB.
                </p>
              </div>
              {(error || message) && (
                <p className={`text-sm ${error ? "text-destructive" : "text-profit"}`}>
                  {error || message}
                </p>
              )}
              <Button
                onClick={() => void submit(close)}
                disabled={
                  busy ||
                  title.trim().length < 2 ||
                  images.length === 0 ||
                  (!contactEnabled && !urlEnabled)
                }
              >
                {busy ? "Memposting…" : "Posting produk"}
              </Button>
            </div>
          )}
        </CreatePostFab>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const summary = votes[product.id];
            return (
              <Card key={product.id}>
                <CardContent className="space-y-2 pt-4">
                  {product.hasImage && (
                    <img
                      src={`/api/marketplace/${encodeURIComponent(product.id)}/image`}
                      alt={product.title}
                      loading="lazy"
                      className="h-36 w-full rounded-md object-cover"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{product.title}</h3>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        {product.author}
                        <VerifiedBadge role={product.authorRole} />
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-xs ${
                        product.kind === "service"
                          ? "bg-loss/15 text-loss"
                          : "bg-profit/15 text-profit"
                      }`}
                    >
                      {KIND_LABELS[product.kind]}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground line-clamp-2">
                    {product.description}
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">
                        Kategori: {product.category}
                      </span>
                      <span className="text-xs font-semibold">
                        {PRICE_LABELS[product.priceType]}
                        {product.priceType === "fixed" && ` $${product.priceAmount.toFixed(2)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">
                        Kontak &amp; Unduhan:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {product.contactEnabled && product.contactWhatsapp && (
                          <span
                            className="text-xs flex items-center gap-1 underline cursor-pointer"
                            onClick={() => {
                              window.open(whatsappLink(product.contactWhatsapp!), "_blank");
                            }}
                          >
                            WhatsApp: {product.contactWhatsapp}
                          </span>
                        )}
                        {product.urlEnabled && product.productUrl && (
                          <a
                            href={product.productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs underline"
                          >
                            Unduh sekarang ↗
                          </a>
                        )}
                        {!product.contactEnabled && !product.urlEnabled && (
                          <span className="text-xs text-muted-foreground">
                            Belum ada opsi kontak
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                    {(() => {
                      const summary = votes[product.id];
                      if (!summary || summary.count === 0) {
                        return (
                          <>
                            <span className="text-xs text-muted-foreground">
                              Rating: Belum ada rating
                            </span>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Button
                                key={star}
                                size="sm"
                                variant="outline"
                                disabled={!session?.authenticated}
                                onClick={() => void vote(product, star)}
                                className="h-6 w-6 p-0 text-[10px]"
                              >
                                ★
                              </Button>
                            ))}
                            {!session?.authenticated && (
                              <span className="text-xs text-muted-foreground">
                                Login untuk memberi rating.
                              </span>
                            )}
                          </>
                        );
                      }
                      return (
                        <>
                          <span className="text-xs text-muted-foreground">
                            Rating: {summary.average.toFixed(1)} ({summary.count} bintang)
                          </span>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Button
                              key={star}
                              size="sm"
                              variant={starFill(summary, star)}
                              disabled={!session?.authenticated}
                              onClick={() => void vote(product, star)}
                              className="h-6 w-6 p-0 text-[10px]"
                            >
                              ★
                            </Button>
                          ))}
                          {!session?.authenticated && (
                            <span className="text-xs text-muted-foreground">
                              Login untuk memberi rating.
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {products.length === 0 && (
            <p className="text-sm text-muted-foreground">Belum ada produk di marketplace.</p>
          )}
        </div>
      </div>
    </div>
  );
}
