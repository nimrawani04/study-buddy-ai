import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type StudyProgress = {
  set_id: string;
  last_kind: string | null;
  flipped: number[];
  answers: Record<string, number>;
  scroll_y: number;
  updated_at: string;
};

type SaveInput = {
  setId: string;
  lastKind?: string | null;
  flipped?: number[];
  answers?: Record<string, number>;
  scrollY?: number;
};

/** Upserts the student's place in a study set so they can resume later. */
export const saveStudyProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SaveInput) => {
    if (!input?.setId || typeof input.setId !== "string") throw new Error("Missing setId");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("study_progress").upsert(
      {
        user_id: context.userId,
        set_id: data.setId,
        last_kind: data.lastKind ?? null,
        flipped: (data.flipped ?? []) as never,
        answers: (data.answers ?? {}) as never,
        scroll_y: Math.max(0, Math.round(data.scrollY ?? 0)),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,set_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const getStudyProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { setId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("study_progress")
      .select("set_id, last_kind, flipped, answers, scroll_y, updated_at")
      .eq("set_id", data.setId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (row ?? null) as StudyProgress | null;
  });

/** Recently studied sets, newest first — powers "resume where you left off". */
export const listRecentProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("study_progress")
      .select("set_id, last_kind, updated_at, study_sets(subject, topics, is_pack)")
      .order("updated_at", { ascending: false })
      .limit(5);
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{
      set_id: string;
      last_kind: string | null;
      updated_at: string;
      study_sets: { subject: string; topics: string[]; is_pack: boolean } | null;
    }>;
  });

export type SetCompletion = {
  set_id: string;
  subject: string;
  is_pack: boolean;
  flashcards_total: number;
  flashcards_done: number;
  mcqs_total: number;
  mcqs_done: number;
  percent: number;
};

/** How much of each set the student has actually studied (cards flipped, MCQs answered). */
export const listSetCompletion = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: sets, error: setsErr }, { data: outputs, error: outErr }, { data: progress, error: progErr }] =
      await Promise.all([
        context.supabase
          .from("study_sets")
          .select("id, subject, is_pack, created_at")
          .eq("status", "complete")
          .order("created_at", { ascending: false })
          .limit(40),
        context.supabase.from("study_outputs").select("set_id, kind, content").in("kind", ["flashcards", "mcqs"]),
        context.supabase.from("study_progress").select("set_id, flipped, answers"),
      ]);
    if (setsErr) throw new Error(setsErr.message);
    if (outErr) throw new Error(outErr.message);
    if (progErr) throw new Error(progErr.message);

    const totals = new Map<string, { flash: number; mcq: number }>();
    for (const row of outputs ?? []) {
      const entry = totals.get(row.set_id) ?? { flash: 0, mcq: 0 };
      const content = (row.content ?? {}) as { cards?: unknown[]; items?: unknown[] };
      if (row.kind === "flashcards") entry.flash += Array.isArray(content.cards) ? content.cards.length : 0;
      if (row.kind === "mcqs") entry.mcq += Array.isArray(content.items) ? content.items.length : 0;
      totals.set(row.set_id, entry);
    }

    const studied = new Map<string, { flipped: number; answered: number }>();
    for (const row of progress ?? []) {
      const flipped = Array.isArray(row.flipped) ? new Set(row.flipped as unknown[]).size : 0;
      const answered =
        row.answers && typeof row.answers === "object" ? Object.keys(row.answers as object).length : 0;
      studied.set(row.set_id, { flipped, answered });
    }

    return (sets ?? [])
      .map((set) => {
        const total = totals.get(set.id) ?? { flash: 0, mcq: 0 };
        const done = studied.get(set.id) ?? { flipped: 0, answered: 0 };
        const flashDone = Math.min(done.flipped, total.flash);
        const mcqDone = Math.min(done.answered, total.mcq);
        const denom = total.flash + total.mcq;
        return {
          set_id: set.id,
          subject: set.subject,
          is_pack: set.is_pack,
          flashcards_total: total.flash,
          flashcards_done: flashDone,
          mcqs_total: total.mcq,
          mcqs_done: mcqDone,
          percent: denom ? Math.round(((flashDone + mcqDone) / denom) * 100) : 0,
        } satisfies SetCompletion;
      })
      .filter((row) => row.flashcards_total + row.mcqs_total > 0);
  });
