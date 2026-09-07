import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Loader2, NotebookPen, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import { listJournalEntries, saveJournalEntry, deleteJournalEntry } from "@/lib/journal.functions";
import { listStudySets } from "@/lib/study.functions";
import { listPlanTasks } from "@/lib/planner.functions";
import { listReadingList } from "@/lib/research.functions";

export const Route = createFileRoute("/_authenticated/workspace/journal")({
  head: () => ({
    meta: [
      { title: "Study journal — daily notes linked to packs & papers | StudyOS" },
      {
        name: "description",
        content:
          "Write a short journal entry each study day, link it to a pack, a saved paper or a planned day, and watch your streak build on the dashboard.",
      },
      { property: "og:title", content: "Study journal — StudyOS" },
      {
        property: "og:description",
        content: "Daily study notes linked to your packs, papers and planner days.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: JournalPage,
});

const MOODS = [
  { value: 1, label: "Rough" },
  { value: 2, label: "Slow" },
  { value: 3, label: "Okay" },
  { value: 4, label: "Good" },
  { value: 5, label: "Great" },
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function prettyDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

function JournalPage() {
  const queryClient = useQueryClient();
  const fetchEntries = useServerFn(listJournalEntries);
  const fetchSets = useServerFn(listStudySets);
  const fetchTasks = useServerFn(listPlanTasks);
  const fetchPapers = useServerFn(listReadingList);
  const save = useServerFn(saveJournalEntry);
  const remove = useServerFn(deleteJournalEntry);

  const entries = useQuery({ queryKey: ["journal"], queryFn: () => fetchEntries() });
  const sets = useQuery({ queryKey: ["study-sets"], queryFn: () => fetchSets() });
  const tasks = useQuery({ queryKey: ["plan-tasks"], queryFn: () => fetchTasks() });
  const papers = useQuery({ queryKey: ["reading-list"], queryFn: () => fetchPapers() });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(today());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [minutes, setMinutes] = useState("");
  const [mood, setMood] = useState("");
  const [setId, setSetId] = useState("");
  const [paperId, setPaperId] = useState("");
  const [taskId, setTaskId] = useState("");

  const setRows = (sets.data ?? []) as unknown as { id: string; subject: string; is_pack: boolean }[];
  const paperRows = (papers.data ?? []) as unknown as { id: string; title: string }[];
  const taskRows = tasks.data ?? [];

  const dayTasks = useMemo(
    () => taskRows.filter((task) => task.due_date === entryDate),
    [taskRows, entryDate],
  );

  const setName = (id: string | null) => setRows.find((s) => s.id === id)?.subject ?? null;
  const paperName = (id: string | null) => paperRows.find((p) => p.id === id)?.title ?? null;
  const taskName = (id: string | null) => taskRows.find((t) => t.id === id)?.title ?? null;

  function reset() {
    setEditingId(null);
    setEntryDate(today());
    setTitle("");
    setBody("");
    setMinutes("");
    setMood("");
    setSetId("");
    setPaperId("");
    setTaskId("");
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          ...(editingId ? { id: editingId } : {}),
          entryDate,
          title: title.trim(),
          body: body.trim(),
          minutes: Number(minutes) || 0,
          mood: mood ? Number(mood) : null,
          setId: setId || null,
          readingListItemId: paperId || null,
          planTaskId: taskId || null,
        },
      }),
    onSuccess: () => {
      toast.success(editingId ? "Entry updated" : "Entry saved");
      reset();
      queryClient.invalidateQueries({ queryKey: ["journal"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["journal"] });
      toast.success("Entry deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = entries.data ?? [];
  const totalMinutes = rows.reduce((sum, row) => sum + row.minutes, 0);

  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Study journal</h1>
      <p className="mt-3 text-muted-foreground">
        A few lines each day about what you studied — link it to a pack, a paper or a planned day and
        it counts towards your dashboard progress.
      </p>

      <section className="panel mt-8 p-6">
        <h2 className="flex items-center gap-2 text-2xl">
          <NotebookPen className="size-5" strokeWidth={1.75} />
          {editingId ? "Edit entry" : "Today’s entry"}
        </h2>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="text-sm">
            <span className="text-muted-foreground">Date</span>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="text-muted-foreground">Minutes studied</span>
            <input
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))}
              placeholder="60"
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="text-muted-foreground">How it went</span>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              <option value="">Not saying</option>
              {MOODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 block text-sm">
          <span className="text-muted-foreground">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="IoT architecture layers finally clicked"
            className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
          />
        </label>

        <label className="mt-4 block text-sm">
          <span className="text-muted-foreground">What you studied</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder="Covered gateway protocols, still shaky on MQTT QoS levels…"
            className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 leading-relaxed"
          />
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-sm">
            <span className="text-muted-foreground">Study pack</span>
            <select
              value={setId}
              onChange={(e) => setSetId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              <option value="">None</option>
              {setRows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subject}
                  {s.is_pack ? " · pack" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="text-muted-foreground">Paper</span>
            <select
              value={paperId}
              onChange={(e) => setPaperId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              <option value="">None</option>
              {paperRows.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title.slice(0, 70)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="text-muted-foreground">Planned goal for this day</span>
            <select
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              <option value="">{dayTasks.length ? "None" : "Nothing planned"}</option>
              {dayTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title.slice(0, 70)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || (!title.trim() && !body.trim())}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm text-primary-foreground transition-opacity disabled:opacity-50"
          >
            {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {editingId ? "Save changes" : "Save entry"}
          </button>
          {editingId && (
            <button onClick={reset} className="text-sm text-muted-foreground">
              Cancel
            </button>
          )}
        </div>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl">Your entries</h2>
          <p className="text-xs text-muted-foreground">
            {rows.length} entries · {Math.round(totalMinutes / 60)} h logged
          </p>
        </div>

        {entries.isLoading ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading your journal…
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            Nothing written yet — save your first entry above.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {rows.map((row) => (
              <li key={row.id} className="panel p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs tracking-wide text-muted-foreground uppercase">
                      {prettyDate(row.entry_date)}
                      {row.minutes ? ` · ${row.minutes} min` : ""}
                      {row.mood ? ` · ${MOODS.find((m) => m.value === row.mood)?.label}` : ""}
                    </p>
                    {row.title && <p className="mt-1.5 font-semibold">{row.title}</p>}
                    {row.body && (
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                        {row.body}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {setName(row.set_id) && (
                        <span className="rounded-full border border-border px-2.5 py-1">
                          {setName(row.set_id)}
                        </span>
                      )}
                      {paperName(row.reading_list_item_id) && (
                        <span className="rounded-full border border-border px-2.5 py-1">
                          {paperName(row.reading_list_item_id)!.slice(0, 60)}
                        </span>
                      )}
                      {taskName(row.plan_task_id) && (
                        <span className="rounded-full border border-border px-2.5 py-1">
                          {taskName(row.plan_task_id)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      onClick={() => {
                        setEditingId(row.id);
                        setEntryDate(row.entry_date);
                        setTitle(row.title);
                        setBody(row.body);
                        setMinutes(row.minutes ? String(row.minutes) : "");
                        setMood(row.mood ? String(row.mood) : "");
                        setSetId(row.set_id ?? "");
                        setPaperId(row.reading_list_item_id ?? "");
                        setTaskId(row.plan_task_id ?? "");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-xs text-primary"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(row.id)}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="size-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </WorkspaceShell>
  );
}
