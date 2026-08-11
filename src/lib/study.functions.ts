import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateInputSchema, OUTPUT_KINDS, type OutputKind } from "./study-schemas";

/** Step 1 — create the set row fast, so the long AI work can be split per output. */
export const createStudySet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generateInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: set, error } = await supabase
      .from("study_sets")
      .insert({
        user_id: userId,
        subject: data.subject,
        topics: data.topics,
        outputs: data.outputs,
        level: data.level,
        instructions: data.instructions ?? null,
        exam_date: data.examDate ?? null,
        is_pack: data.isPack ?? false,
        status: "generating",
      })
      .select("id")
      .single();

    if (error || !set) throw new Error(error?.message ?? "Could not create study set");
    return { setId: set.id as string };
  });

/** Step 2 — generate exactly one output for a set (one short-lived request each). */
export const generateSetOutput = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { setId: string; kind: OutputKind }) => {
    if (!input?.setId || typeof input.setId !== "string") throw new Error("Missing setId");
    if (!OUTPUT_KINDS.includes(input.kind)) throw new Error("Unknown output kind");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: set, error } = await supabase
      .from("study_sets")
      .select("id, subject, topics, level, instructions, exam_date")
      .eq("id", data.setId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!set) throw new Error("Study set not found");

    const { generateOutput } = await import("./study-generate.server");

    const content = await generateOutput(data.kind, {
      subject: set.subject,
      topics: set.topics,
      level: (set.level ?? "university") as never,
      outputs: [data.kind],
      ...(set.instructions ? { instructions: set.instructions } : {}),
      ...(set.exam_date ? { examDate: set.exam_date } : {}),
    });

    const { error: insertError } = await supabase.from("study_outputs").insert({
      set_id: set.id,
      user_id: userId,
      kind: data.kind,
      content: content as never,
    });
    if (insertError) throw new Error(insertError.message);

    return { kind: data.kind, ok: true as const };
  });

/** Step 3 — mark the set complete (or failed when nothing was produced). */
export const finalizeStudySet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { setId: string }) => input)
  .handler(async ({ data, context }) => {
    const { count, error } = await context.supabase
      .from("study_outputs")
      .select("id", { count: "exact", head: true })
      .eq("set_id", data.setId);
    if (error) throw new Error(error.message);

    const generated = count ?? 0;
    await context.supabase
      .from("study_sets")
      .update({ status: generated ? "complete" : "failed" })
      .eq("id", data.setId);

    return { generated };
  });

export const listStudySets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("study_sets")
      .select("id, subject, topics, outputs, level, status, exam_date, is_pack, created_at")
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getStudySet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { setId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: set, error } = await context.supabase
      .from("study_sets")
      .select(
        "id, subject, topics, outputs, level, instructions, status, exam_date, is_pack, created_at",
      )
      .eq("id", data.setId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!set) return null;

    const { data: outputs, error: outErr } = await context.supabase
      .from("study_outputs")
      .select("id, kind, content")
      .eq("set_id", data.setId);
    if (outErr) throw new Error(outErr.message);

    return { set, outputs: outputs ?? [] };
  });

export const deleteStudySet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { setId: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("study_sets").delete().eq("id", data.setId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
