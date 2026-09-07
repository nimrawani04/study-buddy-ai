import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  BookMarked,
  CalendarClock,
  CheckCircle2,
  Loader2,
  NotebookPen,
  PackageOpen,
} from "lucide-react";

import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ContinueStudying } from "@/components/ContinueStudying";
import { listStudySets } from "@/lib/study.functions";
import { listPlanTasks } from "@/lib/planner.functions";
import { listReadingList } from "@/lib/research.functions";
import { listSetCompletion } from "@/lib/progress.functions";
import { listJournalEntries } from "@/lib/journal.functions";


export const Route = createFileRoute("/_authenticated/workspace/dashboard")({
  head: () => ({
    meta: [
      { title: "Study dashboard & exam goal tracker — StudyOS" },
      {
        name: "description",
        content:
          "See your finished study packs, planned days ticked off, papers read and how many days are left until your exam.",
      },
      { property: "og:title", content: "Study dashboard & exam goal tracker — StudyOS" },
      {
        property: "og:description",
        content: "Track packs completed, planner days done and papers read against your exam date.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

type SetRow = {
  id: string;
  subject: string;
  topics: string[];
  status: string;
  is_pack: boolean;
  exam_date: string | null;
  created_at: string;
};

function daysBetween(from: Date, to: Date) {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
}

function DashboardPage() {
  const fetchSets = useServerFn(listStudySets);
  const fetchTasks = useServerFn(listPlanTasks);
  const fetchPapers = useServerFn(listReadingList);
  const fetchCompletion = useServerFn(listSetCompletion);
  const fetchJournal = useServerFn(listJournalEntries);

  const sets = useQuery({ queryKey: ["study-sets"], queryFn: () => fetchSets() });
  const tasks = useQuery({ queryKey: ["plan-tasks"], queryFn: () => fetchTasks() });
  const papers = useQuery({ queryKey: ["reading-list"], queryFn: () => fetchPapers() });
  const completion = useQuery({ queryKey: ["set-completion"], queryFn: () => fetchCompletion() });
  const journal = useQuery({ queryKey: ["journal"], queryFn: () => fetchJournal() });

  const loading = sets.isLoading || tasks.isLoading || papers.isLoading;

  const setRows = (sets.data ?? []) as unknown as SetRow[];
  const taskRows = tasks.data ?? [];
  const paperRows = (papers.data ?? []) as unknown as { id: string; read: boolean }[];
  const completionRows = completion.data ?? [];
  const journalRows = journal.data ?? [];


  const completePacks = setRows.filter((s) => s.is_pack && s.status === "complete");
  const completeSets = setRows.filter((s) => s.status === "complete");

  const dayMap = new Map<string, { total: number; done: number }>();
  for (const task of taskRows) {
    const entry = dayMap.get(task.due_date) ?? { total: 0, done: 0 };
    entry.total += 1;
    if (task.done) entry.done += 1;
    dayMap.set(task.due_date, entry);
  }
  const days = [...dayMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const daysDone = days.filter(([, d]) => d.total > 0 && d.done === d.total).length;
  const tasksDone = taskRows.filter((t) => t.done).length;

  const papersRead = paperRows.filter((p) => p.read).length;

  const today = new Date();
  const examDates = setRows
    .map((s) => s.exam_date)
    .filter((d): d is string => !!d)
    .map((d) => new Date(`${d}T00:00:00Z`))
    .filter((d) => daysBetween(today, d) >= 0)
    .sort((a, b) => a.getTime() - b.getTime());
  const nextExam = examDates[0] ?? null;
  const daysLeft = nextExam ? Math.max(0, daysBetween(today, nextExam)) : null;

  const goalTotal = taskRows.length;
  const goalPct = goalTotal ? Math.round((tasksDone / goalTotal) * 100) : 0;

  return (
    <WorkspaceShell>
      <h1 className="text-4xl md:text-5xl">Your dashboard</h1>
      <p className="mt-3 text-muted-foreground">
        Everything you have finished so far, and how much is left before your exam.
      </p>

      {loading ? (
        <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Pulling your progress together…
        </p>
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={<PackageOpen className="size-4" />}
              label="Study packs finished"
              value={completePacks.length}
              hint={`${completeSets.length} sets ready in total`}
            />
            <Stat
              icon={<CalendarClock className="size-4" />}
              label="Planned days completed"
              value={daysDone}
              hint={days.length ? `of ${days.length} scheduled days` : "No plan built yet"}
            />
            <Stat
              icon={<BookMarked className="size-4" />}
              label="Papers read"
              value={papersRead}
              hint={`${paperRows.length} saved to your reading list`}
            />
            <Stat
              icon={<CheckCircle2 className="size-4" />}
              label="Days to exam"
              value={daysLeft ?? "—"}
              hint={
                nextExam
                  ? nextExam.toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "long",
                      timeZone: "UTC",
                    })
                  : "Add an exam date to a pack"
              }
            />
          </div>

          <section className="panel mt-8 p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl">Goal tracker</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {goalTotal
                    ? `${tasksDone} of ${goalTotal} study goals ticked off${
                        daysLeft !== null ? ` · ${daysLeft} days left` : ""
                      }`
                    : "Build a plan in the Planner and your goals will show up here."}
                </p>
              </div>
              <Link
                to="/workspace/planner"
                className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary"
              >
                Open planner
              </Link>
            </div>

            <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{goalPct}% complete</p>

            {days.length > 0 && (
              <ol className="mt-6 space-y-2">
                {days.map(([date, d]) => {
                  const complete = d.done === d.total;
                  return (
                    <li
                      key={date}
                      className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5 text-sm"
                    >
                      <span className={complete ? "text-muted-foreground line-through" : ""}>
                        {new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: "UTC",
                        })}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {d.done}/{d.total} done
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="panel mt-8 p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl">Material studied</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  How much of each pack you have actually worked through — cards flipped, MCQs
                  answered, papers read.
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {papersRead}/{paperRows.length} papers read
              </p>
            </div>

            {completionRows.length === 0 ? (
              <p className="mt-5 text-sm text-muted-foreground">
                Once you flip flashcards or answer MCQs inside a pack, your progress shows up here.
              </p>
            ) : (
              <ul className="mt-5 space-y-4">
                {completionRows.map((row) => (
                  <li key={row.set_id}>
                    <Link
                      to="/workspace/set/$setId"
                      params={{ setId: row.set_id }}
                      className="block rounded-lg border border-border p-4 transition-colors hover:border-primary/60"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">
                          {row.subject}
                          {row.is_pack ? " · pack" : ""}
                        </span>
                        <span className="text-sm text-primary">{row.percent}%</span>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-500"
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {row.flashcards_total > 0 &&
                          `${row.flashcards_done}/${row.flashcards_total} flashcards`}
                        {row.flashcards_total > 0 && row.mcqs_total > 0 ? " · " : ""}
                        {row.mcqs_total > 0 && `${row.mcqs_done}/${row.mcqs_total} MCQs`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel mt-8 p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-2xl">
                  <NotebookPen className="size-5" strokeWidth={1.75} /> Journal
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {journalRows.length
                    ? `${journalRows.length} entries · ${journalDays} days written · ${Math.round(
                        journalMinutes / 60,
                      )} h logged`
                    : "Write a line about each study day and it will show up here."}
                </p>
              </div>
              <Link
                to="/workspace/journal"
                className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-secondary"
              >
                Open journal
              </Link>
            </div>

            {journalRows.length > 0 && (
              <ul className="mt-5 space-y-2">
                {journalRows.slice(0, 5).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-2.5 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {entry.title || entry.body.slice(0, 80) || "Untitled entry"}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(`${entry.entry_date}T00:00:00Z`).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      })}
                      {entry.minutes ? ` · ${entry.minutes} min` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="mt-8">
            <ContinueStudying />
          </div>


          {completeSets.length > 0 && (
            <section className="mt-8">
              <h2 className="text-2xl">Finished material</h2>
              <ul className="mt-4 space-y-2">
                {completeSets.slice(0, 8).map((set) => (
                  <li key={set.id}>
                    <Link
                      to="/workspace/set/$setId"
                      params={{ setId: set.id }}
                      className="panel flex items-center justify-between px-5 py-3.5 text-sm transition-colors hover:bg-secondary/50"
                    >
                      <span className="min-w-0 truncate">
                        {set.subject}
                        {set.is_pack ? " · pack" : ""}
                      </span>
                      <span className="shrink-0 pl-4 text-xs text-muted-foreground">
                        {set.topics.length} topics
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </WorkspaceShell>
  );
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  hint: string;
}) {
  return (
    <div className="panel p-5">
      <p className="flex items-center gap-2 text-xs tracking-wide text-muted-foreground uppercase">
        {icon}
        {label}
      </p>
      <p className="font-display mt-3 text-4xl">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
