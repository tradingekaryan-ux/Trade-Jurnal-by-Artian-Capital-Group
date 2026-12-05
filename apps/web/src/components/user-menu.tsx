"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, CircleUserRound, LogOut, Shield } from "lucide-react";
import { postJson } from "@/lib/use-api";
import { VerifiedBadge, RoleName } from "./verified-badge";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface SessionInfo {
  id: string | null;
  authenticated: boolean;
  username: string | null;
  isAdmin: boolean;
  role?: string;
}

/** Standalone logout control, usable anywhere (including page headers). */
export function LogoutButton({
  className = "",
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    setBusy(true);
    await postJson("/api/auth", {}, "DELETE");
    router.push("/login");
    router.refresh();
  };

  return (
    <Button
      variant={iconOnly ? "ghost" : "outline"}
      size="sm"
      className={className}
      disabled={busy}
      onClick={logout}
      aria-label="Keluar"
      title="Keluar"
    >
      <LogOut className={iconOnly ? "h-4 w-4" : "mr-1.5 h-3 w-3"} />
      {!iconOnly && (busy ? "Keluar…" : "Keluar")}
    </Button>
  );
}

/** Session + daily AI quota, shared by the drawer footer and the top bar. */
function useSession() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number } | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: SessionInfo) => setSession(data))
      .catch(() => setSession(null));
    fetch("/api/ai/quota")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: { used: number; limit: number }) => setQuota(data))
      .catch(() => setQuota(null));
  }, []);

  return { session, quota };
}

export function UserMenu() {
  const router = useRouter();
  const { session, quota } = useSession();

  const logout = async () => {
    await postJson("/api/auth", {}, "DELETE");
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="space-y-1">
      {session?.username && (
        <div
          className="inline-flex max-w-full items-center gap-1 truncate text-xs font-medium"
          title={session.username}
        >
          {session.username}
          <VerifiedBadge role={session.role} />
        </div>
      )}
      {session?.role && (
        <div className="text-xs text-muted-foreground">
          <RoleName role={session.role} />
        </div>
      )}
      {quota && (
        <div className="text-xs text-muted-foreground" title="Kuota AI harian">
          AI {quota.used}/{quota.limit}
        </div>
      )}
      {session?.isAdmin && (
        <Link
          href="/admin"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <Shield className="h-3 w-3" /> Admin · Model AI
        </Link>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-full justify-start px-1 text-xs text-muted-foreground"
        onClick={logout}
      >
        <LogOut className="mr-1.5 h-3 w-3" /> Keluar
      </Button>
    </div>
  );
}

/** Compact account control for the global top bar: identity on the left,
 * role, quota, admin and logout behind a single menu. */
export function UserMenuCompact() {
  const router = useRouter();
  const { session, quota } = useSession();

  const logout = async () => {
    await postJson("/api/auth", {}, "DELETE");
    router.push("/login");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2 text-muted-foreground hover:text-foreground"
          aria-label="Account menu"
        >
          <CircleUserRound className="h-4 w-4" aria-hidden="true" />
          <span className="hidden max-w-24 truncate md:inline">{session?.username ?? "Akun"}</span>
          {session?.username && <VerifiedBadge role={session.role} />}
          <ChevronDown className="hidden h-3 w-3 opacity-70 md:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <div className="px-2.5 py-2">
          <div className="flex items-center gap-1.5 truncate text-sm font-medium">
            <span className="truncate">{session?.username ?? "—"}</span>
            {session?.username && <VerifiedBadge role={session.role} />}
          </div>
          {session?.role && (
            <div className="text-xs text-muted-foreground">
              <RoleName role={session.role} />
            </div>
          )}
          {quota && (
            <div className="text-xs text-muted-foreground" title="Kuota AI harian">
              AI {quota.used}/{quota.limit}
            </div>
          )}
        </div>
        <div className="mx-2 h-px bg-border" />
        {session?.isAdmin && (
          <DropdownMenuItem
            className="text-xs"
            onSelect={() => {
              router.push("/admin");
            }}
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" /> Admin · Model AI
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="text-xs" onSelect={logout}>
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
