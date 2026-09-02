import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarClock, Check, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  clearStudyPlan,
  generateStudyPlan,
  listPlanTasks,
  setPlanTaskDone,
  type PlanTask,
} from "@/lib/planner.functions";
import { listStudySets } from "@/lib/study.functions";

export const Route = createFileRoute("/_authenticated/workspace/planner")({
  head: () => ({
    meta: [
      { title: "Study planner & exam timeline — StudyOS" },
      {
        name: "description",
        content:
          "Schedule your study packs around exam dates with daily goals, a progress timeline and saved papers folded in.",
      },
      { property: "og:title", content: "Study planner & exam timeline — StudyOS" },
      {
        property: "og:description",
        content: "Daily study goals counted down to your exam date, synced with your reading list.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlannerPage,
});

type StudySet = {
  id: string;
  subject: string;
  topics: string[];
  outputs: string[];
  exam_date: string | null;
  is_pack: boolean;
};

const KIND_LABEL: Record<string, string> = {
  topic: "Notes",
  recall: "Recall",
  practice: "Practice",
  paper: "Paper",
  mock: "Mock paper",
  revision: "Revision",
};

function daysUntil(date: string): number {
  const target = new Date(`${date}T00:00:00Z`).getTime();
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((target - today) / 86_400_000);
}

function dayLabel(date: string): string {
  const diff = daysUntil(date);
  const formatted = new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  if (diff === 0) return `Today · ${formatted}`;
  if (diff === 1) return `Tomorrow · ${formatted}`;
  return formatted;
}

function PlannerPage() {
  const fetchSets = useServerFn(listStudySets);
  const fetchTasks = useServerFn(listPlanTasks);
  const generate = useServerFn(generateStudyPlan);
  const toggle = useServerFn(setPlanTaskDone);
  const clear = useServerFn(clearStudyPlan);
  const queryClient = useQueryClient();

  const [selectedSet, setSelectedSet] = useState("");
  const [maxPerDay, setMaxPerDay] = useState(3);
  const [includeReadingList, setIncludeReadingList] = useState(true);

  const sets = useQuery({
    queryKey: ["study-sets"],
    queryFn: async () => (await fetchSets()) as unknown as StudySet[],
  });

  const tasks = useQuery({
    queryKey: ["plan-tasks"],
    queryFn: async () => (await fetchTasks()) as unknown as PlanTask[],
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["plan-tasks"] });
    void queryClient.invalidateQueries({ queryKey: ["reading-list"] });
  };

  const build = useMutation({
    mutationFn: () =>
      generate({ data: { setId: selectedSet, includeReadingList, maxPerDay } }),
    onSuccess: (result) => {
      const r = result as { tasks: number; days: number };
      toast.success(`Scheduled ${r.tasks} goals across ${r.days} day${r.days === 1 ? "" : "s"}`);
      refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not build the plan"),
  });

  const tick = useMutation({
    mutationFn: (vars: { id: string; done: boolean }) => toggle({ data: vars }),
    onSuccess: refresh,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update that goal"),
  });

  const wipe = useMutation({
    mutationFn: (setId: string) => clear({ data: { setId } }),
    onSuccess: () => {
      toast.success("Plan cleared");
      refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not clear the plan"),
  });

  const allSets = sets.data ?? [];
  const setById = useMemo(
    () => new Map(allSets.map((s) => [s.id, s] as const)),
    [allSets],
  );
  const allTasks = tasks.data ?? [];

  const days = useMemo(() => {
    const grouped = new Map<string, PlanTask[]>();
    for (const task of allTasks) {
      const list = grouped.get(task.due_date) ?? [];
      list.push(task);
      grouped.set(task.due_date, list);
    }
    return [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [allTasks]);

  const doneCount = allTasks.filter((t) => t.done).length;
  const percent = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;
  const plannedSetIds = [...new Set(allTasks.map((t) => t.set_id).filter(Boolean))] as string[];
  const nextExam = plannedSetIds
    .map((id) => setById.get(id)?.exam_date)
    .filter((d): d is string => Boolean(d))
    .sort()[0];

  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Study planner</h1>
      <p className="mt-3 text-muted-foreground">
        Pick a study pack and StudyOS spreads its topics, practice and saved papers across the days
        left before your exam — with daily goals you tick off as you go.
      </p>

      <section className="panel mt-8 p-5 md:p-6">
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <label className="block text-sm">
            <span className="text-muted-foreground">Study pack</span>
            <select
              value={selectedSet}
              onChange={(e) => setSelectedSet(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2.5 outline-none focus:border-ring"
            >
              <option value="">Choose a set…</option>
              {allSets.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.subject}
                  {set.exam_date ? ` · exam ${set.exam_date}` : ""}
                  {set.is_pack ? " · pack" : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="text-muted-foreground">Goals per day</span>
            <input
              type="number"
              min={1}
              max={8}
              value={maxPerDay}
              onChange={(e) => setMaxPerDay(Math.min(8, Math.max(1, Number(e.target.value) || 1)))}
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2.5 outline-none focus:border-ring"
            />
          </label>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={includeReadingList}
            onChange={(e) => setIncludeReadingList(e.target.checked)}
            className="size-4 accent-primary"
          />
          Fold in unread papers from my reading list
        </label>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!selectedSet || build.isPending}
            onClick={() => build.mutate()}
            className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
          >
            {build.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {build.isPending ? "Scheduling…" : "Build my plan"}
          </button>
          {selectedSet && allTasks.some((t) => t.set_id === selectedSet) && (
            <button
              type="button"
              onClick={() => wipe.mutate(selectedSet)}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary"
            >
              <Trash2 className="size-4" /> Clear this plan
            </button>
          )}
        </div>
      </section>

      {allTasks.length > 0 && (
        <section className="panel mt-6 p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs tracking-wide text-muted-foreground uppercase">Progress</h2>
            {nextExam && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <CalendarClock className="size-4" />
                {Math.max(0, daysUntil(nextExam))} days to exam ({nextExam})
              </p>
            )}
          </div>
          <p className="mt-2 text-2xl">
            {doneCount} / {allTasks.length} goals done
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
          </div>
        </section>
      )}

      {tasks.isLoading && (
        <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your timeline…
        </p>
      )}

      {!tasks.isLoading && allTasks.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground">
          No plan yet. Choose a study pack above and hit “Build my plan”.
        </p>
      )}

      <ol className="mt-8 space-y-6">
        {days.map(([date, dayTasks]) => {
          const dayDone = dayTasks.filter((t) => t.done).length;
          const past = daysUntil(date) < 0;
          return (
            <li key={date} className="relative border-l border-border pl-6">
              <span
                className={
                  "absolute -left-[5px] top-1.5 size-2.5 rounded-full " +
                  (dayDone === dayTasks.length ? "bg-primary" : past ? "bg-destructive" : "bg-border")
                }
              />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg">{dayLabel(date)}</h3>
                <span className="text-xs text-muted-foreground">
                  {dayDone}/{dayTasks.length} done
                </span>
              </div>

              <ul className="mt-3 space-y-2">
                {dayTasks.map((task) => (
                  <li key={task.id} className="panel flex items-start gap-3 p-4">
                    <button
                      type="button"
                      aria-label={task.done ? "Mark as not done" : "Mark as done"}
                      onClick={() => tick.mutate({ id: task.id, done: !task.done })}
                      className={
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors " +
                        (task.done
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input hover:bg-secondary")
                      }
                    >
                      {task.done && <Check className="size-4" strokeWidth={2.5} />}
                    </button>
                    <div className="min-w-0">
                      <p className={"text-sm font-medium " + (task.done ? "line-through opacity-60" : "")}>
                        {task.title}
                      </p>
                      {task.detail && (
                        <p className="mt-1 text-xs text-muted-foreground">{task.detail}</p>
                      )}
                      <p className="mt-1.5 text-[11px] tracking-wide text-primary uppercase">
                        {KIND_LABEL[task.kind] ?? task.kind}
                        {task.set_id && setById.get(task.set_id)
                          ? ` · ${setById.get(task.set_id)!.subject}`
                          : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </WorkspaceShell>
  );
}
