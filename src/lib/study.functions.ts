import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateInputSchema, type OutputKind } from "./study-schemas";

export const generateStudySet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generateInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: set, error: setError } = await supabase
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


    if (setError || !set) throw new Error(setError?.message ?? "Could not create study set");

    const { generateOutput } = await import("./study-generate.server");

    const results = await Promise.allSettled(
      data.outputs.map(async (kind: OutputKind) => ({
        kind,
        content: await generateOutput(kind, data),
      })),
    );

    const rows = results
      .filter(
        (r): r is PromiseFulfilledResult<{ kind: OutputKind; content: unknown }> =>
          r.status === "fulfilled",
      )
      .map((r) => ({
        set_id: set.id,
        user_id: userId,
        kind: r.value.kind,
        content: r.value.content as never,
      }));

    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length) {
      console.error(
        "study generation failures",
        failed.map((f) => (f as PromiseRejectedResult).reason),
      );
    }

    if (rows.length) {
      const { error: outErr } = await supabase.from("study_outputs").insert(rows);
      if (outErr) throw new Error(outErr.message);
    }

    await supabase
      .from("study_sets")
      .update({ status: rows.length ? "complete" : "failed" })
      .eq("id", set.id);

    if (!rows.length) {
      throw new Error("Generation failed. Please try again in a moment.");
    }

    return { setId: set.id as string, generated: rows.length, failed: failed.length };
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
