import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type JournalEntry = {
  id: string;
  entry_date: string;
  title: string;
  body: string;
  minutes: number;
  mood: number | null;
  set_id: string | null;
  reading_list_item_id: string | null;
  plan_task_id: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT =
  "id, entry_date, title, body, minutes, mood, set_id, reading_list_item_id, plan_task_id, created_at, updated_at";

const entrySchema = z.object({
  id: z.string().uuid().optional(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().max(200).default(""),
  body: z.string().max(20_000).default(""),
  minutes: z.number().int().min(0).max(1440).default(0),
  mood: z.number().int().min(1).max(5).nullable().optional(),
  setId: z.string().uuid().nullable().optional(),
  readingListItemId: z.string().uuid().nullable().optional(),
  planTaskId: z.string().uuid().nullable().optional(),
});

/** Every journal entry for the signed-in student, newest day first. */
export const listJournalEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("journal_entries")
      .select(SELECT)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as JournalEntry[];
  });

/** Creates a new entry or updates an existing one. */
export const saveJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => entrySchema.parse(input))
  .handler(async ({ data, context }) => {
    const row = {
      user_id: context.userId,
      entry_date: data.entryDate,
      title: data.title,
      body: data.body,
      minutes: data.minutes,
      mood: data.mood ?? null,
      set_id: data.setId ?? null,
      reading_list_item_id: data.readingListItemId ?? null,
      plan_task_id: data.planTaskId ?? null,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("journal_entries")
        .update(row)
        .eq("id", data.id)
        .select(SELECT)
        .single();
      if (error) throw new Error(error.message);
      return updated as JournalEntry;
    }

    const { data: created, error } = await context.supabase
      .from("journal_entries")
      .insert(row)
      .select(SELECT)
      .single();
    if (error) throw new Error(error.message);
    return created as JournalEntry;
  });

export const deleteJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("journal_entries").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
