import { jsPDF } from "jspdf";

import {
  OUTPUT_META,
  type FlashcardsContent,
  type MarkdownContent,
  type McqsContent,
  type OutputKind,
  type QuestionsContent,
} from "./study-schemas";

type SetMeta = {
  subject: string;
  topics: string[];
  level?: string | null;
  exam_date?: string | null;
  is_pack?: boolean | null;
  created_at?: string | null;
};

type OutputRow = { kind: string; content: unknown };

const PAGE = { w: 595.28, h: 841.89 };
const M = { top: 64, bottom: 64, left: 56, right: 56 };
const MAX_W = PAGE.w - M.left - M.right;

const INK = [26, 24, 22] as const;
const MUTED = [110, 104, 96] as const;
const ACCENT = [151, 92, 30] as const;

function stripInline(text: string) {
  return text
    .replace(/`{1,3}([^`]*)`{1,3}/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+$/g, "");
}

class Doc {
  doc = new jsPDF({ unit: "pt", format: "a4" });
  y = M.top;
  page = 1;

  private setFont(size: number, bold = false, color: readonly number[] = INK) {
    this.doc.setFont("helvetica", bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(color[0]!, color[1]!, color[2]!);
  }

  private ensure(space: number) {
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
    this.setFont(size, opts.bold, opts.color);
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
    this.ensure(60);
    this.gap(10);
    this.text(label.toUpperCase(), { size: 9, bold: true, color: ACCENT, lead: 13 });
    this.text(label, { size: 19, bold: true, lead: 24 });
    this.rule();
  }

  markdown(markdown: string) {
    const lines = markdown.replace(/\r/g, "").split("\n");
    let inCode = false;

    for (const raw of lines) {
      const line = raw.replace(/\t/g, "  ");
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        inCode = !inCode;
        continue;
      }
      if (!trimmed) {
        this.gap(6);
        continue;
      }
      if (inCode) {
        this.text(line, { size: 9, color: MUTED, indent: 12, lead: 12 });
        continue;
      }

      const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
      if (heading) {
        const level = heading[1]!.length;
        const size = level <= 1 ? 16 : level === 2 ? 13.5 : 11.5;
        this.gap(8);
        this.text(stripInline(heading[2]!), { size, bold: true, lead: size * 1.4 });
        this.gap(2);
        continue;
      }

      if (/^([-*_])\1{2,}$/.test(trimmed)) {
        this.rule();
        continue;
      }

      // Markdown tables → aligned pipe rows
      if (trimmed.startsWith("|")) {
        if (/^\|[\s:|-]+\|$/.test(trimmed)) continue;
        const cells = trimmed
          .split("|")
          .slice(1, -1)
          .map((c) => stripInline(c.trim()));
        this.text(cells.join("  ·  "), { size: 9.5, indent: 10, lead: 13 });
        continue;
      }

      const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
      if (bullet) {
        this.text(`•  ${stripInline(bullet[1]!)}`, { indent: 12 });
        continue;
      }

      const ordered = /^(\d+)[.)]\s+(.*)$/.exec(trimmed);
      if (ordered) {
        this.text(`${ordered[1]}.  ${stripInline(ordered[2]!)}`, { indent: 12 });
        continue;
      }

      const quote = /^>\s?(.*)$/.exec(trimmed);
      if (quote) {
        this.text(stripInline(quote[1]!), { color: MUTED, indent: 14 });
        continue;
      }

      this.text(stripInline(trimmed));
    }
  }

  footer(subject: string) {
    const total = this.doc.getNumberOfPages();
    for (let i = 1; i <= total; i += 1) {
      this.doc.setPage(i);
      this.setFont(8, false, MUTED);
      this.doc.text(subject, M.left, PAGE.h - 32);
      this.doc.text(`${i} / ${total}`, PAGE.w - M.right, PAGE.h - 32, { align: "right" });
    }
  }
}

function renderFlashcards(d: Doc, content: FlashcardsContent) {
  content.cards.forEach((card, i) => {
    d.gap(4);
    d.text(`${i + 1}. ${stripInline(card.front)}`, { bold: true });
    d.text(stripInline(card.back), { color: MUTED, indent: 12 });
    if (card.topic) d.text(card.topic, { size: 8.5, color: ACCENT, indent: 12, lead: 12 });
  });
}

function renderMcqs(d: Doc, content: McqsContent) {
  content.items.forEach((item, i) => {
    d.gap(4);
    d.text(`${i + 1}. ${stripInline(item.question)}`, { bold: true });
    item.options.forEach((option, oi) => {
      d.text(`${String.fromCharCode(65 + oi)}.  ${stripInline(option)}`, { indent: 14 });
    });
    d.text(`Answer: ${String.fromCharCode(65 + item.answerIndex)}`, {
      bold: true,
      color: ACCENT,
      indent: 14,
    });
    if (item.explanation) d.text(stripInline(item.explanation), { color: MUTED, indent: 14 });
  });
}

function renderQuestions(d: Doc, content: QuestionsContent) {
  content.items.forEach((item, i) => {
    d.gap(4);
    d.text(`${i + 1}. ${stripInline(item.question)}  (${item.marks} marks)`, { bold: true });
    d.markdown(item.answer);
  });
}

function renderOutput(d: Doc, kind: OutputKind, content: unknown) {
  switch (kind) {
    case "notes":
    case "summary":
    case "mock_paper":
      d.markdown((content as MarkdownContent).markdown ?? "");
      break;
    case "flashcards":
      renderFlashcards(d, content as FlashcardsContent);
      break;
    case "mcqs":
      renderMcqs(d, content as McqsContent);
      break;
    default:
      renderQuestions(d, content as QuestionsContent);
  }
}

const ORDER: OutputKind[] = [
  "notes",
  "summary",
  "flashcards",
  "mcqs",
  "short_questions",
  "long_questions",
  "mock_paper",
];

export function renderStudyPackDoc(set: SetMeta, outputs: OutputRow[]) {
  const d = new Doc();

  // Cover
  d.text(set.is_pack ? "STUDY PACK" : "STUDY SET", {
    size: 9,
    bold: true,
    color: ACCENT,
    lead: 14,
  });
  d.text(set.subject, { size: 28, bold: true, lead: 34 });
  d.gap(4);
  if (set.topics?.length) d.text(set.topics.join(" · "), { size: 10.5, color: MUTED });
  const facts: string[] = [];
  if (set.level) facts.push(`Level: ${set.level}`);
  if (set.exam_date)
    facts.push(`Exam: ${new Date(`${set.exam_date}T00:00:00`).toLocaleDateString()}`);
  facts.push(`Exported: ${new Date().toLocaleDateString()}`);
  d.gap(2);
  d.text(facts.join("   |   "), { size: 9.5, color: MUTED });
  d.rule();

  const sorted = [...outputs].sort(
    (a, b) => ORDER.indexOf(a.kind as OutputKind) - ORDER.indexOf(b.kind as OutputKind),
  );

  // Contents
  d.text("Contents", { size: 12, bold: true });
  sorted.forEach((output, i) => {
    const kind = output.kind as OutputKind;
    d.text(`${i + 1}.  ${OUTPUT_META[kind]?.label ?? kind}`, { size: 10, indent: 10, lead: 14 });
  });

  sorted.forEach((output) => {
    const kind = output.kind as OutputKind;
    d.sectionTitle(OUTPUT_META[kind]?.label ?? kind);
    renderOutput(d, kind, output.content);
  });

  d.footer(set.subject);

  const slug =
    set.subject
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "study-pack";

  return { doc: d.doc, filename: `${slug}.pdf` };
}

export function buildStudyPackPdf(set: SetMeta, outputs: OutputRow[]) {
  const { doc, filename } = renderStudyPackDoc(set, outputs);
  doc.save(filename);
}
