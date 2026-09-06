import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ContinueStudying } from "@/components/ContinueStudying";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { deleteStudySet, listStudySets } from "@/lib/study.functions";
import { OUTPUT_META, type OutputKind } from "@/lib/study-schemas";

export const Route = createFileRoute("/_authenticated/workspace/library")({
  head: () => ({
    meta: [
      { title: "Library — StudyOS" },
      { name: "description", content: "All the study sets you have generated and saved." },
      { property: "og:title", content: "Library — StudyOS" },
      { property: "og:description", content: "Your saved StudyOS study sets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LibraryPage,
});

function LibraryPage() {
  const fetchSets = useServerFn(listStudySets);
  const removeSet = useServerFn(deleteStudySet);
  const queryClient = useQueryClient();

  const { data, isPending } = useQuery({ queryKey: ["study-sets"], queryFn: () => fetchSets() });

  const del = useMutation({
    mutationFn: (setId: string) => removeSet({ data: { setId } }),
    onSuccess: () => {
      toast.success("Study set deleted");
      void queryClient.invalidateQueries({ queryKey: ["study-sets"] });
    },
    onError: () => toast.error("Could not delete that set"),
  });

  return (
    <WorkspaceShell>
      <h1 className="text-4xl">Library</h1>
      <p className="mt-2 text-muted-foreground">Every study set you have generated.</p>

      <ContinueStudying />

      {isPending ? (
        <div className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your sets…
        </div>
      ) : !data?.length ? (
        <div className="panel mt-8 p-8 text-center">
          <p className="text-muted-foreground">Nothing here yet.</p>
          <Link
            to="/workspace"
            className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Generate your first set
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {data.map((set) => (
            <li key={set.id} className="panel flex items-start gap-4 p-5">
              <Link to="/workspace/set/$setId" params={{ setId: set.id }} className="min-w-0 flex-1">
                <p className="font-display text-2xl">{set.subject}</p>
                <p className="mt-1 truncate text-sm text-muted-foreground">
                  {set.topics.join(" · ")}
                </p>
                {(set.is_pack || set.exam_date) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    {set.is_pack && (
                      <span className="rounded-full border border-primary/50 px-2.5 py-0.5 text-primary">
                        Study pack
                      </span>
                    )}
                    {set.exam_date && (
                      <span className="text-muted-foreground">
                        Exam {new Date(`${set.exam_date}T00:00:00`).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(set.outputs as OutputKind[]).map((kind) => (
                    <span
                      key={kind}
                      className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {OUTPUT_META[kind]?.label ?? kind}
                    </span>
                  ))}
                </div>
              </Link>
              <div className="flex flex-col items-end gap-3">
                <span className="text-xs text-muted-foreground">
                  {new Date(set.created_at).toLocaleDateString()}
                </span>
                <button
                  onClick={() => del.mutate(set.id)}
                  aria-label={`Delete ${set.subject}`}
                  className="text-muted-foreground transition-colors hover:text-destructive"
                >
                  <Trash2 className="size-4" strokeWidth={1.75} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </WorkspaceShell>
  );
}
