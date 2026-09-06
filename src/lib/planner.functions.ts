import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PlanTask = {
  id: string;
  set_id: string | null;
  reading_list_item_id: string | null;
  kind: string;
  title: string;
  detail: string | null;
  due_date: string;
  position: number;
  done: boolean;
};

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

type Draft = {
  kind: string;
  title: string;
  detail: string | null;
  readingListItemId?: string | null;
};

/** Deterministic day-by-day schedule for one study pack, ending on the exam date. */
function buildDrafts(
  topics: string[],
  outputs: string[],
  hasMockPaper: boolean,
  papers: { id: string; title: string }[],
): Draft[] {
  const drafts: Draft[] = [];

  for (const topic of topics) {
    drafts.push({ kind: "topic", title: `Study notes — ${topic}`, detail: "Read the generated notes and summarise them in your own words." });
    if (outputs.includes("flashcards"))
      drafts.push({ kind: "recall", title: `Flashcard recall — ${topic}`, detail: "Run the deck twice; keep the cards you miss." });
    if (outputs.includes("mcqs") || outputs.includes("mcq"))
      drafts.push({ kind: "practice", title: `MCQ practice — ${topic}`, detail: "Aim for 80% before moving on." });
    if (outputs.includes("short_questions") || outputs.includes("long_questions"))
      drafts.push({ kind: "practice", title: `Write answers — ${topic}`, detail: "Answer from memory, then compare with the model answer." });
  }


  for (const paper of papers) {
    drafts.push({
      kind: "paper",
      title: `Read paper — ${paper.title}`,
      detail: "From your reading list. Ticking this here marks it read there too.",
      readingListItemId: paper.id,
    });
  }

  if (hasMockPaper)
    drafts.push({ kind: "mock", title: "Attempt the mock paper (timed)", detail: "Full paper, no notes, strict time limit." });
  drafts.push({ kind: "revision", title: "Revision sweep — all topics", detail: "Skim every set of notes and re-test weak areas." });
  drafts.push({ kind: "revision", title: "Final recap — weakest topics only", detail: "Last look at whatever you keep getting wrong." });

  return drafts;
}

const generateSchema = z.object({
  setId: z.string().uuid(),
  includeReadingList: z.boolean().default(true),
  maxPerDay: z.number().int().min(1).max(8).default(3),
});

export const generateStudyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: set, error: setError } = await supabase
      .from("study_sets")
      .select("id, subject, topics, outputs, exam_date")
      .eq("id", data.setId)
      .single();
    if (setError || !set) throw new Error(setError?.message ?? "Study set not found");

    let papers: { id: string; title: string }[] = [];
    if (data.includeReadingList) {
      const { data: rows } = await supabase
        .from("reading_list_items")
        .select("id, title")
        .eq("read", false)
        .order("created_at", { ascending: true })
        .limit(12);
      papers = rows ?? [];
    }

    const outputs = (set.outputs ?? []) as string[];
    const drafts = buildDrafts(
      (set.topics ?? []) as string[],
      outputs,
      outputs.includes("mock_paper"),
      papers,
    );
    if (!drafts.length) throw new Error("This set has no topics to schedule yet.");

    const today = new Date(`${isoDay(new Date())}T00:00:00Z`);
    const exam = set.exam_date ? new Date(`${set.exam_date}T00:00:00Z`) : null;
    const rawDays = exam ? Math.round((exam.getTime() - today.getTime()) / 86_400_000) : 7;
    // Days we can actually study on (exam day excluded), never fewer than capacity allows.
    const available = Math.max(1, rawDays > 0 ? rawDays : 1);
    const minDays = Math.ceil(drafts.length / data.maxPerDay);
    const days = Math.max(minDays, available);

    // Final day is the recap day: keep the last recap draft there, spread the rest evenly.
    const recap = days > 1 ? drafts.slice(-1) : [];
    const body = days > 1 ? drafts.slice(0, -1) : drafts;
    const studyDays = Math.max(1, days - recap.length);
    const perDay = Math.ceil(body.length / studyDays);

    await supabase.from("study_plan_tasks").delete().eq("set_id", data.setId);

    const scheduled = [
      ...body.map((draft, index) => ({ draft, dayOffset: Math.min(studyDays - 1, Math.floor(index / perDay)) })),
      ...recap.map((draft) => ({ draft, dayOffset: days - 1 })),
    ];

    const rows = scheduled.map(({ draft, dayOffset }, index) => ({
      user_id: userId,
      set_id: data.setId,
      reading_list_item_id: draft.readingListItemId ?? null,
      kind: draft.kind,
      title: draft.title,
      detail: draft.detail,
      due_date: isoDay(addDays(today, dayOffset)),
      position: index,
      done: false,
    }));


    const { error } = await supabase.from("study_plan_tasks").insert(rows);
    if (error) throw new Error(error.message);

    return { tasks: rows.length, days, examDate: set.exam_date ?? null };
  });

export const listPlanTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("study_plan_tasks")
      .select("id, set_id, reading_list_item_id, kind, title, detail, due_date, position, done")
      .order("due_date", { ascending: true })
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as PlanTask[];
  });

/** Toggling a paper task keeps the Reading List read state in sync. */
export const setPlanTaskDone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), done: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("study_plan_tasks")
      .update({ done: data.done })
      .eq("id", data.id)
      .select("reading_list_item_id")
      .single();
    if (error) throw new Error(error.message);

    if (row?.reading_list_item_id) {
      await context.supabase
        .from("reading_list_items")
        .update({ read: data.done })
        .eq("id", row.reading_list_item_id);
    }
    return { updated: true };
  });

export const clearStudyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ setId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("study_plan_tasks")
      .delete()
      .eq("set_id", data.setId);
    if (error) throw new Error(error.message);
    return { cleared: true };
  });
