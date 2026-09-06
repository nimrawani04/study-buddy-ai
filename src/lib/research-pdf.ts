import { jsPDF } from "jspdf";

import type { ReadingStep, ResearchPaper } from "./research-types";

const PAGE = { w: 595.28, h: 841.89 };
const M = { top: 64, bottom: 64, left: 56, right: 56 };
const MAX_W = PAGE.w - M.left - M.right;

const INK = [26, 24, 22] as const;
const MUTED = [110, 104, 96] as const;
const ACCENT = [151, 92, 30] as const;

const STAGE_LABEL: Record<ReadingStep["stage"], string> = {
  foundation: "Start here — foundations",
  core: "Core reading",
  advanced: "Go deeper",
};
const STAGE_ORDER: ReadingStep["stage"][] = ["foundation", "core", "advanced"];

type PathInput = {
  topic: string;
  overview: string;
  papers: ResearchPaper[];
  order: ReadingStep[];
  searchTips: string[];
  shareUrl?: string;
};

class Doc {
  doc = new jsPDF({ unit: "pt", format: "a4" });
  y = M.top;
  page = 1;

  private setFont(size: number, bold = false, color: readonly number[] = INK) {
    this.doc.setFont("helvetica", bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(color[0]!, color[1]!, color[2]!);
  }

  ensure(space: number) {
    if (this.y + space <= PAGE.h - M.bottom) return;
    this.doc.addPage();
    this.page += 1;
    this.y = M.top;
  }

  gap(amount: number) {
    this.y += amount;
  }

  text(
    value: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: readonly number[];
      indent?: number;
      lead?: number;
    } = {},
  ) {
    const size = opts.size ?? 10.5;
    const lead = opts.lead ?? size * 1.42;
    const indent = opts.indent ?? 0;
    const lines = this.doc.splitTextToSize(value, MAX_W - indent) as string[];
    for (const line of lines) {
      this.ensure(lead);
      this.setFont(size, opts.bold, opts.color);
      this.doc.text(line, M.left + indent, this.y + size);
      this.y += lead;
    }
  }

  rule() {
    this.ensure(12);
    this.doc.setDrawColor(215, 208, 197);
    this.doc.setLineWidth(0.6);
    this.doc.line(M.left, this.y + 4, PAGE.w - M.right, this.y + 4);
    this.y += 14;
  }

  sectionTitle(label: string) {
    this.ensure(64);
    this.gap(10);
    this.text(label.toUpperCase(), { size: 9, bold: true, color: ACCENT, lead: 13 });
    this.text(label, { size: 18, bold: true, lead: 23 });
    this.rule();
  }

  footer(label: string) {
    const total = this.doc.getNumberOfPages();
    for (let page = 1; page <= total; page += 1) {
      this.doc.setPage(page);
      this.setFont(8.5, false, MUTED);
      this.doc.text(label, M.left, PAGE.h - 34);
      this.doc.text(`${page} / ${total}`, PAGE.w - M.right, PAGE.h - 34, { align: "right" });
    }
  }
}

function paperBlock(d: Doc, paper: ResearchPaper, index: number, step?: ReadingStep) {
  d.ensure(70);
  d.gap(6);
  d.text(`${index}.  ${paper.title}`, { size: 11.5, bold: true, lead: 15 });
  const meta = [
    paper.authors.length ? paper.authors.slice(0, 5).join(", ") : "Unknown authors",
    paper.year ? String(paper.year) : "",
    paper.venue ?? "",
    `${paper.citations.toLocaleString()} citations`,
  ].filter(Boolean);
  d.text(meta.join("  ·  "), { size: 9, color: MUTED, indent: 12, lead: 12 });
  if (paper.citation) d.text(paper.citation, { size: 9, indent: 12, lead: 12 });
  if (step) {
    d.text(`Why now: ${step.why}`, { size: 10, indent: 12 });
    d.text(`Take away: ${step.takeaway}`, { size: 10, indent: 12 });
  }

  const link = paper.openAccessUrl ?? paper.doi;
  if (link) d.text(link, { size: 8.5, color: ACCENT, indent: 12, lead: 12 });
}

export function renderReadingPathDoc(input: PathInput) {
  const d = new Doc();

  d.text("RESEARCH READING PATH", { size: 9, bold: true, color: ACCENT, lead: 14 });
  d.text(input.topic, { size: 26, bold: true, lead: 32 });
  d.gap(2);
  d.text(
    `${input.order.length || input.papers.length} papers   |   Exported ${new Date().toLocaleDateString()}   |   Sources: OpenAlex open literature index`,
    { size: 9.5, color: MUTED },
  );
  if (input.shareUrl) d.text(`Share link: ${input.shareUrl}`, { size: 9, color: ACCENT });
  d.rule();

  if (input.overview) {
    d.sectionTitle("Research landscape");
    d.text(input.overview, { size: 10.5 });
  }

  const byId = new Map(input.papers.map((p) => [p.id, p]));
  const ordered = new Set(input.order.map((s) => s.id));
  let counter = 0;

  for (const stage of STAGE_ORDER) {
    const steps = input.order.filter((s) => s.stage === stage);
    if (!steps.length) continue;
    d.sectionTitle(STAGE_LABEL[stage]);
    for (const step of steps) {
      const paper = byId.get(step.id);
      if (!paper) continue;
      counter += 1;
      paperBlock(d, paper, counter, step);
    }
  }

  const extras = input.papers.filter((p) => !ordered.has(p.id));
  if (extras.length) {
    d.sectionTitle(input.order.length ? "Also relevant" : "Papers found");
    for (const paper of extras) {
      counter += 1;
      paperBlock(d, paper, counter);
    }
  }

  if (input.searchTips.length) {
    d.sectionTitle("Keep searching");
    for (const tip of input.searchTips) d.text(`•  ${tip}`, { size: 10.5, indent: 8 });
  }

  const cited = input.papers.filter((p) => p.citation);
  if (cited.length) {
    d.sectionTitle("References");
    for (const paper of [...cited].sort((a, b) =>
      (a.authors[0] ?? a.title).localeCompare(b.authors[0] ?? b.title),
    )) {
      d.text(paper.citation!, { size: 9.5, indent: 8, lead: 12 });
      d.gap(3);
    }
  }


  d.footer(`${input.topic} — StudyOS`);

  const slug =
    input.topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "reading-path";

  return { doc: d.doc, filename: `${slug}-reading-path.pdf` };
}

export function buildReadingPathPdf(input: PathInput) {
  const { doc, filename } = renderReadingPathDoc(input);
  doc.save(filename);
}
