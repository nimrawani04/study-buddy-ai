import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import type { z } from "zod";

import {
  flashcardsSchema,
  markdownSchema,
  mcqsSchema,
  questionsSchema,
  type GenerateInput,
  type OutputKind,
} from "./study-schemas";

const MODEL_ID = "openai/gpt-5.6-sol";

function provider() {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("Missing LOVABLE_API_KEY");
  return createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: {
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}

const RESEARCH_DIRECTIVE = `RESEARCH-BASED MODE — go far deeper than a syllabus answer:
- Treat every topic as a literature review: define the problem space, trace how the
  understanding developed, and cover competing approaches with their trade-offs.
- Ground claims in the established literature: name the seminal works, standards,
  protocols, models and authors that are genuinely well known for this topic, with
  years where you are certain. Never fabricate a title, author, DOI or number — if you
  are unsure, describe the finding without attributing it.
- Include mechanisms, formal definitions, derivations, quantitative results, evaluation
  methods, limitations and open research gaps.
- Prefer precise technical language; add a short "Further reading / key literature"
  list at the end of each topic where the format allows it.
- When the student supplied source material, build the depth on that material first and
  clearly separate anything drawn from wider literature.`;

function context(input: GenerateInput) {
  return [
    `Subject: ${input.subject}`,
    `Academic level: ${input.level}`,
    `Topics to cover:\n${input.topics.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    input.examDate ? `Exam date (deadline): ${input.examDate}` : "",
    input.instructions ? `Extra instructions from the student: ${input.instructions}` : "",
    input.level === "research" ? RESEARCH_DIRECTIVE : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}



const PROMPTS: Record<OutputKind, string> = {
  notes: `Write complete exam-preparation notes in Markdown covering every listed topic.
Structure: "# <Subject> — <unit title>", then a numbered section per topic with a clear
explanation, key definitions in bold, bullet lists of important points, at least one
Markdown comparison table where a comparison is natural, worked examples where useful,
and a short "Common mistakes" note. Describe diagrams in words inside a blockquote when a
figure would normally appear. End with an "Important exam questions" section grouped into
2 marks / 5 marks / 10 marks. Keep it dense and factual — no filler, no meta commentary.
Return the whole thing as one Markdown string.`,
  summary: `Write a one-page quick revision sheet in Markdown: a tight bullet summary per topic,
a "Must-remember definitions" list, a "Key comparisons" table, and a final
"If you only have 10 minutes" list of the highest-yield facts. Return Markdown only.`,
  flashcards: `Create 18–30 active-recall flashcards spread evenly across the topics. Each card:
a single crisp question on the front, a precise 1–3 sentence answer on the back, and the
topic it belongs to. Avoid yes/no questions and avoid duplicates.`,
  mcqs: `Create 12–20 exam-style multiple choice questions across the topics. Each has exactly
4 options, the zero-based index of the correct option, and a one-sentence explanation of
why it is correct. Make distractors plausible, not silly.`,
  short_questions: `Create 10–14 short-answer exam questions (2 or 5 marks) across the topics, each with a
concise model answer written the way a student should write it in an exam, and the marks value.`,
  long_questions: `Create 5–8 long-answer exam questions (10 marks each) across the topics, each with a
structured model answer using short paragraphs and bullet points, including relevant
comparisons or steps, and the marks value.`,
  mock_paper: `Write a complete mock examination paper in Markdown for this subject, as if set by the
department. Start with a header block: subject, level, total marks (70), duration (3 hours)
and general instructions. Then Section A (10 x 2 mark short answers), Section B (5 x 5 mark
questions with internal choice) and Section C (2 x 10 mark long questions with choice),
distributed fairly across every listed topic. After the paper, add a horizontal rule and a
"Marking scheme & answer key" section with a concise model answer and mark breakdown for
every question. Return the whole thing as one Markdown string.`,
};

const SCHEMAS = {
  notes: markdownSchema,
  summary: markdownSchema,
  flashcards: flashcardsSchema,
  mcqs: mcqsSchema,
  short_questions: questionsSchema,
  long_questions: questionsSchema,
  mock_paper: markdownSchema,
} satisfies Record<OutputKind, z.ZodTypeAny>;


export async function generateOutput(kind: OutputKind, input: GenerateInput): Promise<unknown> {
  const lovable = provider();
  const schema: z.ZodTypeAny = SCHEMAS[kind];
  const result = streamText({
    model: lovable.responses(MODEL_ID),
    system:
      "You are an academic study-material generator for university students. You produce " +
      "accurate, source-faithful, syllabus-style material. Never invent citations or fake " +
      "references. Be specific and technical rather than vague.",
    prompt: `${context(input)}\n\n---\n\n${PROMPTS[kind]}`,
    output: Output.object({ schema }),
    providerOptions: {
      openai: {
        store: false,
      },
    },
  });

  return await result.output;
}
