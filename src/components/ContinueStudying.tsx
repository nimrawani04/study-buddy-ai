import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { History } from "lucide-react";

import { listRecentProgress } from "@/lib/progress.functions";
import { OUTPUT_META, type OutputKind } from "@/lib/study-schemas";

function relative(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** "Resume where you left off" strip, backed by saved study progress. */
export function ContinueStudying() {
  const fetchRecent = useServerFn(listRecentProgress);
  const { data } = useQuery({ queryKey: ["recent-progress"], queryFn: () => fetchRecent() });

  const items = (data ?? []).filter((row) => row.study_sets);
  if (!items.length) return null;

  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-sm tracking-wide text-muted-foreground uppercase">
        <History className="size-4" strokeWidth={1.75} /> Continue studying
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map((row) => {
          const kind = row.last_kind as OutputKind | null;
          return (
            <Link
              key={row.set_id}
              to="/workspace/set/$setId"
              params={{ setId: row.set_id }}
              className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/60"
            >
              <p className="truncate text-sm font-semibold">{row.study_sets?.subject}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {row.study_sets?.topics.join(" · ")}
              </p>
              <p className="mt-3 text-xs text-primary">
                Resume {kind ? (OUTPUT_META[kind]?.label ?? kind) : "studying"} ·{" "}
                <span className="text-muted-foreground">{relative(row.updated_at)}</span>
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
