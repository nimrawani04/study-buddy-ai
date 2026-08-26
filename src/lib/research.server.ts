/** Research pipeline: find real papers on OpenAlex, then have AI order them for study. */

export type ResearchPaper = {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  citations: number;
  openAccessUrl: string | null;
  doi: string | null;
  abstract: string | null;
  type: string | null;
};

export type ReadingStep = {
  id: string;
  stage: "foundation" | "core" | "advanced";
  why: string;
  takeaway: string;
};

export type ResearchResult = {
  topic: string;
  overview: string;
  papers: ResearchPaper[];
  order: ReadingStep[];
  searchTips: string[];
};

type OpenAlexWork = {
  id?: string;
  display_name?: string;
  publication_year?: number | null;
  cited_by_count?: number;
  type?: string | null;
  doi?: string | null;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: { source?: { display_name?: string } | null } | null;
  best_oa_location?: { landing_page_url?: string | null; pdf_url?: string | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
};

function inflateAbstract(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word;
  }
  const text = words.filter(Boolean).join(" ").trim();
  return text ? text.slice(0, 1200) : null;
}

export async function searchPapers(topic: string, limit = 14): Promise<ResearchPaper[]> {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", topic);
  url.searchParams.set("per-page", String(limit));
  url.searchParams.set("sort", "relevance_score:desc");
  url.searchParams.set("filter", "has_abstract:true");
  url.searchParams.set("mailto", "studyos@lovable.app");

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Paper search failed (${response.status}). Please try again.`);
  }

  const json = (await response.json()) as { results?: OpenAlexWork[] };
  const works = json.results ?? [];

  return works
    .filter((work) => work.id && work.display_name)
    .map((work) => ({
      id: (work.id ?? "").replace("https://openalex.org/", ""),
      title: work.display_name ?? "Untitled",
      authors: (work.authorships ?? [])
        .map((a) => a.author?.display_name)
        .filter((name): name is string => Boolean(name))
        .slice(0, 5),
      year: work.publication_year ?? null,
      venue: work.primary_location?.source?.display_name ?? null,
      citations: work.cited_by_count ?? 0,
      openAccessUrl:
        work.best_oa_location?.pdf_url ??
        work.best_oa_location?.landing_page_url ??
        (work.doi ? work.doi : null),
      doi: work.doi ?? null,
      abstract: inflateAbstract(work.abstract_inverted_index),
      type: work.type ?? null,
    }));
}

const SCHEMA = {
  name: "reading_plan",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["overview", "order", "searchTips"],
    properties: {
      overview: { type: "string" },
      order: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "stage", "why", "takeaway"],
          properties: {
            id: { type: "string" },
            stage: { type: "string", enum: ["foundation", "core", "advanced"] },
            why: { type: "string" },
            takeaway: { type: "string" },
          },
        },
      },
      searchTips: { type: "array", items: { type: "string" } },
    },
  },
} as const;

export async function buildReadingPlan(
  topic: string,
  papers: ResearchPaper[],
): Promise<{ overview: string; order: ReadingStep[]; searchTips: string[] }> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured");

  const catalogue = papers
    .map(
      (p) =>
        `id: ${p.id}\ntitle: ${p.title}\nyear: ${p.year ?? "n/a"}\nvenue: ${p.venue ?? "n/a"}\n` +
        `citations: ${p.citations}\nabstract: ${(p.abstract ?? "").slice(0, 600)}`,
    )
    .join("\n---\n");

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
    body: JSON.stringify({
      model: "google/gemini-3.6-flash",
      messages: [
        {
          role: "system",
          content:
            "You are an academic research advisor. You only use the papers given to you — never " +
            "invent titles, ids, authors or findings. Be concrete and technical.",
        },
        {
          role: "user",
          content:
            `Research topic: ${topic}\n\nCandidate papers:\n${catalogue}\n\n` +
            "Write a 2–4 sentence overview of the research landscape for this topic. Then order " +
            "the papers into a study path: reuse the exact given ids, assign each a stage " +
            "(foundation = surveys/background first, core = the essential works, advanced = " +
            "recent or specialised), and for each give 'why' it comes at that point and the one " +
            "'takeaway' the student should extract. Skip papers that are off-topic. Finally give " +
            "3–5 concrete search tips (queries, venues, keywords) for going deeper.",
        },
      ],
      response_format: { type: "json_schema", json_schema: SCHEMA },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Reading plan failed [${response.status}]: ${body}`);
  }

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error("The reading plan came back empty. Please try again.");

  const parsed = JSON.parse(content) as {
    overview: string;
    order: ReadingStep[];
    searchTips: string[];
  };

  const known = new Set(papers.map((p) => p.id));
  return {
    overview: parsed.overview,
    order: (parsed.order ?? []).filter((step) => known.has(step.id)),
    searchTips: parsed.searchTips ?? [],
  };
}
