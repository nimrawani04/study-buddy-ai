import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, ExternalLink, Loader2, Quote, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  listReadingList,
  removeReadingListItem,
  setReadingListItemRead,
} from "@/lib/research.functions";

export const Route = createFileRoute("/_authenticated/workspace/reading-list")({
  head: () => ({
    meta: [
      { title: "My reading list — StudyOS" },
      {
        name: "description",
        content: "Papers you saved from Research, with a read/unread toggle to track your progress.",
      },
      { property: "og:title", content: "My reading list — StudyOS" },
      {
        property: "og:description",
        content: "Track the academic papers you saved and mark them as read as you work through them.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReadingListPage,
});

type Item = {
  id: string;
  paper_id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  citations: number;
  url: string | null;
  doi: string | null;
  abstract: string | null;
  key_contribution: string | null;
  topic: string | null;
  read: boolean;
  created_at: string;
};

function ReadingListPage() {
  const fetchList = useServerFn(listReadingList);
  const toggleRead = useServerFn(setReadingListItemRead);
  const removeItem = useServerFn(removeReadingListItem);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["reading-list"],
    queryFn: async () => (await fetchList()) as unknown as Item[],
  });

  const toggle = useMutation({
    mutationFn: (vars: { id: string; read: boolean }) => toggleRead({ data: vars }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reading-list"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update that paper"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeItem({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed from your reading list");
      void queryClient.invalidateQueries({ queryKey: ["reading-list"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not remove that paper"),
  });

  const items = data ?? [];
  const readCount = items.filter((i) => i.read).length;

  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Reading list</h1>
      <p className="mt-3 text-muted-foreground">
        Papers you saved from Research. Tick one off once you have read it.
      </p>

      {items.length > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          {readCount} of {items.length} read
        </p>
      )}

      {isLoading && (
        <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your saved papers…
        </p>
      )}

      {!isLoading && items.length === 0 && (
        <div className="panel mt-8 flex flex-col items-start gap-3 p-6">
          <BookOpen className="size-5 text-primary" />
          <p className="text-sm text-muted-foreground">
            Nothing saved yet. Open a paper in Research and hit “Save to reading list”.
          </p>
        </div>
      )}

      <ul className="mt-8 space-y-3">
        {items.map((item) => {
          const link = item.url ?? item.doi;
          return (
            <li key={item.id} className="panel p-5">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  aria-label={item.read ? "Mark as unread" : "Mark as read"}
                  onClick={() => toggle.mutate({ id: item.id, read: !item.read })}
                  className={
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors " +
                    (item.read
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input hover:bg-secondary")
                  }
                >
                  {item.read && <Check className="size-4" strokeWidth={2.5} />}
                </button>

                <div className="min-w-0 flex-1">
                  <h2
                    className={
                      "text-base leading-snug font-semibold " +
                      (item.read ? "text-muted-foreground line-through" : "")
                    }
                  >
                    {link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-start gap-1.5 hover:text-primary"
                      >
                        {item.title}
                        <ExternalLink className="mt-1 size-3.5 shrink-0 opacity-60" />
                      </a>
                    ) : (
                      item.title
                    )}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.authors.length ? item.authors.join(", ") : "Unknown authors"}
                    {item.year ? ` · ${item.year}` : ""}
                    {item.venue ? ` · ${item.venue}` : ""}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Quote className="size-3" />
                    {item.citations.toLocaleString()} citations
                    {item.topic ? ` · saved from “${item.topic}”` : ""}
                  </p>
                  {item.key_contribution && (
                    <p className="mt-2 text-sm">
                      <span className="text-muted-foreground">Key contribution: </span>
                      {item.key_contribution}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Remove from reading list"
                  onClick={() => remove.mutate(item.id)}
                  className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </WorkspaceShell>
  );
}
