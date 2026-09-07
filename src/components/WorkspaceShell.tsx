import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookMarked,
  CalendarClock,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Library,
  LogOut,
  NotebookPen,
  PackageOpen,
} from "lucide-react";
import type { ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

const nav = [
  { to: "/workspace", label: "Generate", icon: LayoutDashboard },
  { to: "/workspace/dashboard", label: "Dashboard", icon: Gauge },
  { to: "/workspace/research", label: "Research", icon: FlaskConical },
  { to: "/workspace/pack", label: "Study Pack", icon: PackageOpen },
  { to: "/workspace/planner", label: "Planner", icon: CalendarClock },
  { to: "/workspace/journal", label: "Journal", icon: NotebookPen },
  { to: "/workspace/reading-list", label: "Reading list", icon: BookMarked },
  { to: "/workspace/library", label: "Library", icon: Library },
] as const;

/** Compact tab bar for the installed (standalone) app on phones. */
const mobileNav = [
  { to: "/workspace", label: "Generate", icon: LayoutDashboard },
  { to: "/workspace/dashboard", label: "Dashboard", icon: Gauge },
  { to: "/workspace/journal", label: "Journal", icon: NotebookPen },
  { to: "/workspace/planner", label: "Planner", icon: CalendarClock },
  { to: "/workspace/library", label: "Library", icon: Library },
] as const;




export function WorkspaceShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 md:flex">
        <Link to="/workspace" className="font-display px-2 text-2xl tracking-tight">
          Study<span className="text-primary">OS</span>
        </Link>

        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map(({ to, label, icon: Icon }) => {
            const active = to === "/workspace" ? pathname === to : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors " +
                  (active
                    ? "bg-sidebar-accent text-sidebar-primary"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60")
                }
              >
                <Icon className="size-4" strokeWidth={1.75} />
                {label}
              </Link>
            );
          })}
        </nav>

        <button
          onClick={signOut}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/60"
        >
          <LogOut className="size-4" strokeWidth={1.75} />
          Sign out
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-border px-6 py-4 md:hidden">
          <Link to="/workspace" className="font-display text-xl">
            Study<span className="text-primary">OS</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/workspace/library" className="text-muted-foreground">
              Library
            </Link>
            <button onClick={signOut} className="text-muted-foreground">
              Sign out
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-6 py-10 pb-24 md:pb-10">{children}</main>

        <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card/95 backdrop-blur md:hidden">
          {mobileNav.map(({ to, label, icon: Icon }) => {
            const active = to === "/workspace" ? pathname === to : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={
                  "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] transition-colors " +
                  (active ? "text-primary" : "text-muted-foreground")
                }
              >
                <Icon className="size-5" strokeWidth={1.75} />
                {label}
              </Link>
            );
          })}
        </nav>

      </div>
    </div>
  );
}
