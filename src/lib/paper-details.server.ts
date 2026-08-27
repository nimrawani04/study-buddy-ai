/** Fetch one paper's record from OpenAlex and have AI summarise it for study. */
import type { PaperDetails } from "./research-types";

type OpenAlexWork = {
  id?: string;
  display_name?: string;
  publication_year?: number | null;
  cited_by_count?: number;
  type?: string | null;
  doi?: string | null;
  language?: string | null;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: { source?: { display_name?: string } | null } | null;
  best_oa_location?: { landing_page_url?: string | null; pdf_url?: string | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
  keywords?: { display_name?: string }[];
  topics?: { display_name?: string }[];
  concepts?: { display_name?: string; score?: number }[];
  referenced_works?: string[];
};

function inflateAbstract(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word;
  }
  const text = words.filter(Boolean).join(" ").trim();
  return text || null;
}

const SCHEMA = {
  name: "paper_analysis",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["keyContribution", "excerpts", "readingNotes"],
    properties: {
      keyContribution: { type: "string" },
      excerpts: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["quote", "relevance"],
          properties: {
            quote: { type: "string" },
            relevance: { type: "string" },
          },
        },
      },
      readingNotes: { type: "array", items: { type: "string" } },
    },
  },
} as const;

export async function fetchPaperDetails(
  paperId: string,
  topic: string,
): Promise<PaperDetails> {
  const cleanId = paperId.replace("https://openalex.org/", "");
  const url = new URL(`https://api.openalex.org/works/${encodeURIComponent(cleanId)}`);
  url.searchParams.set("mailto", "studyos@lovable.app");

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Could not load that paper (${response.status}).`);

  const work = (await response.json()) as OpenAlexWork;
  const abstract = inflateAbstract(work.abstract_inverted_index);
  const keywords = [
    ...(work.keywords ?? []).map((k) => k.display_name),
    ...(work.topics ?? []).map((t) => t.display_name),
    ...(work.concepts ?? []).filter((c) => (c.score ?? 0) > 0.3).map((c) => c.display_name),
  ]
    .filter((value): value is string => Boolean(value))
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, 12);

  const base: PaperDetails = {
    id: cleanId,
    title: work.display_name ?? "Untitled",
    authors: (work.authorships ?? [])
      .map((a) => a.author?.display_name)
      .filter((name): name is string => Boolean(name)),
    year: work.publication_year ?? null,
    venue: work.primary_location?.source?.display_name ?? null,
    citations: work.cited_by_count ?? 0,
    doi: work.doi ?? null,
    openAccessUrl:
      work.best_oa_location?.pdf_url ?? work.best_oa_location?.landing_page_url ?? work.doi ?? null,
    abstract,
    keywords,
    referenceCount: work.referenced_works?.length ?? 0,
    keyContribution: "",
    excerpts: [],
    readingNotes: [],
    analysisError: "",
  };

  if (!abstract) {
    return {
      ...base,
      analysisError: "This record has no abstract in the open index, so there is nothing to analyse.",
    };
  }

  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { ...base, analysisError: "AI is not configured." };

  try {
    const ai = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
      body: JSON.stringify({
        model: "google/gemini-3.6-flash",
        messages: [
          {
            role: "system",
            content:
              "You analyse academic papers for students. You may ONLY use the text supplied. " +
              "Excerpt quotes must be copied verbatim from the supplied text — never paraphrase " +
              "inside a quote and never invent sentences, results or numbers.",
          },
          {
            role: "user",
            content:
              `Student's topic: ${topic || base.title}\n` +
              `Paper: ${base.title} (${base.year ?? "n/a"}, ${base.venue ?? "n/a"})\n` +
              `Indexed keywords: ${keywords.join(", ") || "none"}\n\n` +
              `Paper text available (abstract):\n${abstract.slice(0, 6000)}\n\n` +
              "Return: 'keyContribution' — 1–2 sentences on what this paper actually contributes; " +
              "'excerpts' — 2–4 verbatim sentences or clauses lifted from the text above that are " +
              "most relevant to the student's topic, each with a short 'relevance' note explaining " +
              "why it matters; 'readingNotes' — 2–4 short bullets on what to extract while reading " +
              "(method, scope, limitations, how to cite it).",
          },
        ],
        response_format: { type: "json_schema", json_schema: SCHEMA },
      }),
    });

    if (!ai.ok) {
      const body = await ai.text();
      throw new Error(`[${ai.status}] ${body}`);
    }

    const json = (await ai.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("empty analysis");

    const parsed = JSON.parse(content) as {
      keyContribution: string;
      excerpts: { quote: string; relevance: string }[];
      readingNotes: string[];
    };

    return {
      ...base,
      keyContribution: parsed.keyContribution ?? "",
      excerpts: parsed.excerpts ?? [],
      readingNotes: parsed.readingNotes ?? [],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      ...base,
      analysisError: message.includes("[402]")
        ? "The AI breakdown needs AI credits, which have run out — showing the abstract only."
        : "Could not build the AI breakdown right now — showing the abstract only.",
    };
  }
}
