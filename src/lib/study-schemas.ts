import { z } from "zod";

export const OUTPUT_KINDS = [
  "notes",
  "summary",
  "flashcards",
  "mcqs",
  "short_questions",
  "long_questions",
  "mock_paper",
] as const;


export type OutputKind = (typeof OUTPUT_KINDS)[number];

export const OUTPUT_META: Record<
  OutputKind,
  { label: string; blurb: string; icon: string }
> = {
  notes: {
    label: "Detailed notes",
    blurb: "Exam-ready unit notes with sections, comparisons and tables",
    icon: "BookOpen",
  },
  summary: {
    label: "Revision summary",
    blurb: "One-page condensed sheet for the night before",
    icon: "Sparkles",
  },
  flashcards: {
    label: "Flashcards",
    blurb: "Active-recall cards you can flip through",
    icon: "Layers",
  },
  mcqs: {
    label: "MCQs",
    blurb: "Multiple choice questions with answers and reasoning",
    icon: "ListChecks",
  },
  short_questions: {
    label: "Short questions",
    blurb: "2–5 mark questions with model answers",
    icon: "PenLine",
  },
  long_questions: {
    label: "Long questions",
    blurb: "10 mark questions with structured answers",
    icon: "ScrollText",
  },
  mock_paper: {
    label: "Mock paper",
    blurb: "Full exam-style paper with marking scheme and answer key",
    icon: "FileText",
  },
};


export const LEVELS = [
  "school",
  "undergraduate",
  "university",
  "postgraduate",
  "research",
] as const;
export type Level = (typeof LEVELS)[number];

export const markdownSchema = z.object({ markdown: z.string() });

export const flashcardsSchema = z.object({
  cards: z.array(z.object({ front: z.string(), back: z.string(), topic: z.string() })),
});

export const mcqsSchema = z.object({
  items: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      answerIndex: z.number(),
      explanation: z.string(),
    }),
  ),
});

export const questionsSchema = z.object({
  items: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
      marks: z.number(),
    }),
  ),
});

export type MarkdownContent = z.infer<typeof markdownSchema>;
export type FlashcardsContent = z.infer<typeof flashcardsSchema>;
export type McqsContent = z.infer<typeof mcqsSchema>;
export type QuestionsContent = z.infer<typeof questionsSchema>;

export const generateInputSchema = z.object({
  subject: z.string().min(2).max(160),
  topics: z.array(z.string().min(1).max(200)).min(1).max(20),
  outputs: z.array(z.enum(OUTPUT_KINDS)).min(1),
  level: z.enum(LEVELS).default("university"),
  instructions: z.string().max(60_000).optional(),
  examDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  isPack: z.boolean().optional(),
});


export type GenerateInput = z.infer<typeof generateInputSchema>;
