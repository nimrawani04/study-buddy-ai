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
