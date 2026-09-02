/** Research pipeline: find real papers on OpenAlex, then have AI order them for study. */
import type { ReadingStep, ResearchPaper } from "./research-types";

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

type SemanticScholarPaper = {
  paperId?: string;
  title?: string;
  abstract?: string | null;
  year?: number | null;
  venue?: string | null;
  citationCount?: number;
  authors?: { name?: string }[];
  externalIds?: { DOI?: string | null } | null;
  openAccessPdf?: { url?: string | null } | null;
  publicationTypes?: string[] | null;
  journal?: { name?: string | null; volume?: string | null; pages?: string | null } | null;
  publicationVenue?: { name?: string | null; publisher?: string | null } | null;
};

type CitationParts = {
  authors: string[];
  year: number | null;
  title: string;
  venue: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  doi?: string | null;
};

/** APA-flavoured full citation built from the index metadata (never invented). */
function formatCitation(parts: CitationParts): string {
  const authors =
    parts.authors.length === 0
      ? ""
      : parts.authors.length > 6
        ? `${parts.authors.slice(0, 6).join(", ")}, et al.`
        : parts.authors.join(", ");

  const segments: string[] = [];
  if (authors) segments.push(authors);
  segments.push(`(${parts.year ?? "n.d."})`);
  segments.push(parts.title.replace(/\.\s*$/, "") + ".");

  if (parts.venue) {
    let venue = parts.venue;
    if (parts.volume) venue += `, ${parts.volume}${parts.issue ? `(${parts.issue})` : ""}`;
    if (parts.pages) venue += `, ${parts.pages}`;
    segments.push(venue + ".");
  }

  if (parts.doi) {
    const doi = parts.doi.startsWith("http")
      ? parts.doi
      : `https://doi.org/${parts.doi.replace(/^doi:/i, "")}`;
    segments.push(doi);
  }

  return segments.join(" ").replace(/\s+/g, " ").trim();
}


function inflateAbstract(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word;
  }
  const text = words.filter(Boolean).join(" ").trim();
  return text ? text.slice(0, 1200) : null;
}

function cleanMarkup(value: string | undefined): string | null {
  if (!value) return null;
  const text = value
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, 1200) : null;
}

function retryDelay(response: Response, attempt: number): number {
  const seconds = Number(response.headers.get("retry-after"));
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 3000);
  return 500 * (attempt + 1);
}

async function fetchWithRateLimitRetry(url: URL): Promise<Response> {
  let response = await fetch(url, { headers: { Accept: "application/json" } });
  for (let attempt = 0; response.status === 429 && attempt < 2; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
    response = await fetch(url, { headers: { Accept: "application/json" } });
  }
  return response;
}

async function searchOpenAlex(topic: string, limit: number): Promise<ResearchPaper[]> {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", topic);
  url.searchParams.set("per-page", String(limit));
  url.searchParams.set("sort", "relevance_score:desc");
  url.searchParams.set("filter", "has_abstract:true");
  url.searchParams.set("mailto", "studyos@lovable.app");
  url.searchParams.set(
    "select",
    "id,display_name,publication_year,cited_by_count,type,doi,authorships,primary_location,best_oa_location,abstract_inverted_index",
  );

  const response = await fetchWithRateLimitRetry(url);
  if (!response.ok) {
    throw new Error(`OpenAlex search failed (${response.status})`);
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

async function searchCrossref(topic: string, limit: number): Promise<ResearchPaper[]> {
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query", topic);
  url.searchParams.set("rows", String(limit));
  url.searchParams.set("select", "DOI,title,author,published,published-print,published-online,container-title,is-referenced-by-count,URL,abstract,type,link");
  url.searchParams.set("mailto", "studyos@lovable.app");

  const response = await fetchWithRateLimitRetry(url);
  if (!response.ok) throw new Error(`Crossref search failed (${response.status})`);

  const json = (await response.json()) as { message?: { items?: CrossrefWork[] } };
  return (json.message?.items ?? [])
    .filter((work) => work.DOI && work.title?.[0])
    .map((work) => {
      const dateParts =
        work.published?.["date-parts"] ??
        work.published_print?.["date-parts"] ??
        work.published_online?.["date-parts"];
      const pdf = work.link?.find((link) => link["content-type"] === "application/pdf")?.URL;
      return {
        id: `doi:${work.DOI}`,
        title: work.title?.[0] ?? "Untitled",
        authors: (work.author ?? [])
          .map((author) => [author.given, author.family].filter(Boolean).join(" "))
          .filter(Boolean)
          .slice(0, 5),
        year: dateParts?.[0]?.[0] ?? null,
        venue: work["container-title"]?.[0] ?? null,
        citations: work["is-referenced-by-count"] ?? 0,
        openAccessUrl: pdf ?? work.URL ?? `https://doi.org/${work.DOI}`,
        doi: `https://doi.org/${work.DOI}`,
        abstract: cleanMarkup(work.abstract),
        type: work.type ?? null,
      };
    });
}

export async function searchPapers(topic: string, limit = 14): Promise<ResearchPaper[]> {
  try {
    const papers = await searchOpenAlex(topic, limit);
    if (papers.length) return papers;
  } catch {
    // OpenAlex occasionally throttles shared server addresses; use Crossref instead.
  }

  try {
    return await searchCrossref(topic, limit);
  } catch {
    throw new Error("The academic indexes are temporarily busy. Please wait a moment and try again.");
  }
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
