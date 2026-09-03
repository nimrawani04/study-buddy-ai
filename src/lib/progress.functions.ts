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
