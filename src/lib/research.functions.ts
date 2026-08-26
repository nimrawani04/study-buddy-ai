import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
