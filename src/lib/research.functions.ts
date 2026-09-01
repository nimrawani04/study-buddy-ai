import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

const inputSchema = z.object({ topic: z.string().min(2).max(200) });

/** Finds real papers for a topic and returns an AI-ordered reading path. */
export const researchTopic = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }) => {
    const { searchPapers, buildReadingPlan } = await import("./research.server");

    const papers = await searchPapers(data.topic);
    if (!papers.length) {
      return { topic: data.topic, overview: "", papers, order: [], searchTips: [], planError: "" };
    }

    try {
      const plan = await buildReadingPlan(data.topic, papers);
      return { topic: data.topic, papers, ...plan, planError: "" };
    } catch (error) {
      // Still return the papers so the search is useful without the AI ordering.
      const message = error instanceof Error ? error.message : "Could not build the reading order.";
      const friendly = message.includes("[402]")
        ? "The reading order needs AI credits, which have run out — showing the papers we found."
        : "Could not build the reading order right now — showing the papers we found.";
      return {
        topic: data.topic,
        papers,
        overview: "",
        order: [],
        searchTips: [],
        planError: friendly,
      };
    }
  });

const detailsSchema = z.object({
  paperId: z.string().min(2).max(120),
  topic: z.string().max(200).optional(),
});

/** Abstract, key contribution, relevant excerpts and reading notes for one paper. */
export const paperDetails = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => detailsSchema.parse(input))
  .handler(async ({ data }) => {
    const { fetchPaperDetails } = await import("./paper-details.server");
    return fetchPaperDetails(data.paperId, data.topic ?? "");
  });

const savePaperSchema = z.object({
  paperId: z.string().min(1).max(120),
  title: z.string().min(1).max(600),
  authors: z.array(z.string().max(200)).max(30).default([]),
  year: z.number().int().nullable().optional(),
  venue: z.string().max(300).nullable().optional(),
  citations: z.number().int().nonnegative().default(0),
  url: z.string().max(1000).nullable().optional(),
  doi: z.string().max(300).nullable().optional(),
  abstract: z.string().max(6000).nullable().optional(),
  keyContribution: z.string().max(2000).nullable().optional(),
  topic: z.string().max(200).nullable().optional(),
});

/** One-click save of a paper to the signed-in student's reading list. */
export const savePaperToReadingList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => savePaperSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { error } = await supabase.from("reading_list_items").upsert(
      {
        user_id: userId,
        paper_id: data.paperId,
        title: data.title,
        authors: data.authors,
        year: data.year ?? null,
        venue: data.venue ?? null,
        citations: data.citations,
        url: data.url ?? null,
        doi: data.doi ?? null,
        abstract: data.abstract ?? null,
        key_contribution: data.keyContribution ?? null,
        topic: data.topic ?? null,
      },
      { onConflict: "user_id,paper_id" },
    );

    if (error) throw new Error(error.message);
    return { saved: true };
  });

export const listReadingList = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("reading_list_items")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const removeReadingListItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("reading_list_items")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { deleted: true };
  });

export const setReadingListItemRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), read: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("reading_list_items")
      .update({ read: data.read })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { updated: true };
  });

const shareSchema = z.object({
  topic: z.string().min(2).max(200),
  overview: z.string().max(4000).default(""),
  papers: z.array(z.record(z.string(), z.unknown())).max(40),
  order: z.array(z.record(z.string(), z.unknown())).max(40),
  searchTips: z.array(z.string().max(500)).max(10).default([]),
});

/** Stores the ordered reading path and returns an id anyone with the link can open. */
export const shareReadingPath = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => shareSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("shared_reading_paths")
      .insert({
        user_id: context.userId,
        topic: data.topic,
        overview: data.overview,
        payload: {
          topic: data.topic,
          overview: data.overview,
          papers: data.papers,
          order: data.order,
          searchTips: data.searchTips,
        } as Json,
      })
      .select("id")
      .single();

    if (error || !row) throw new Error(error?.message ?? "Could not create the share link");
    return { shareId: row.id as string };
  });

export const getSharedReadingPath = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ shareId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Backend is not configured");

    const client = createClient(url, key, {
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const headers = new Headers(init?.headers);
          headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: row, error } = await client
      .from("shared_reading_paths")
      .select("id, topic, overview, payload, created_at")
      .eq("id", data.shareId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return row ?? null;
  });
