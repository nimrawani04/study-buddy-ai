import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const fileSchema = z.object({
  name: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(120),
  /** data:<mime>;base64,<data> */
  dataUrl: z.string().min(16),
});

const inputSchema = z.object({
  files: z.array(fileSchema).min(1).max(5),
});

const linkSchema = z.object({
  urls: z.array(z.string().url().max(2000)).min(1).max(5),
});

export type ReferenceFileInput = z.infer<typeof fileSchema>;

const MODEL = "google/gemini-3.6-flash";
const MAX_CHARS_PER_FILE = 12_000;

function blockFor(file: ReferenceFileInput) {
  if (file.mimeType.startsWith("image/")) {
    return { type: "image_url" as const, image_url: { url: file.dataUrl } };
  }
  if (file.mimeType.startsWith("video/")) {
    return { type: "video_url" as const, video_url: { url: file.dataUrl } };
  }
  if (file.mimeType.startsWith("audio/")) {
    const [, base64 = ""] = file.dataUrl.split(",");
    const format = file.mimeType.includes("mp4")
      ? "m4a"
      : file.mimeType.includes("mpeg")
        ? "mp3"
        : file.mimeType.includes("wav")
          ? "wav"
          : "webm";
    return { type: "input_audio" as const, input_audio: { data: base64, format } };
  }
  return {
    type: "file" as const,
    file: { filename: file.name, file_data: file.dataUrl },
  };
}

function promptFor(file: ReferenceFileInput) {
  if (file.mimeType.startsWith("video/") || file.mimeType.startsWith("audio/")) {
    return (
      "Transcribe this lecture recording into clean plain text notes. Preserve every " +
      "definition, formula, example, diagram description and question mentioned by the " +
      "speaker, in order. Do not summarise, do not add commentary, do not invent content."
    );

  }
  return (
    "Transcribe this academic reference material into clean plain text. " +
    "Keep question numbers, marks, section headers, definitions, formulas and " +
    "tables (as simple text). Do not summarise, do not add commentary, do not " +
    "invent content. If it is an exam paper, preserve every question verbatim."
  );
}

/**
 * Reads uploaded source material (PDFs, previous-year papers, notes, images,
 * spreadsheets, lecture video/audio) and returns plain text for grounding.
 */
export const extractReferenceText = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }) => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("AI is not configured");

    const results: { name: string; text: string; error?: string }[] = [];

    for (const file of data.files) {
      try {
        const isText =
          file.mimeType.startsWith("text/") ||
          /\.(txt|md|csv|json)$/i.test(file.name);

        if (isText) {
          const base64 = file.dataUrl.split(",")[1] ?? "";
          const decoded = Buffer.from(base64, "base64").toString("utf8");
          results.push({ name: file.name, text: decoded.slice(0, MAX_CHARS_PER_FILE) });
          continue;
        }

        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Lovable-API-Key": apiKey,
          },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              {
                role: "user",
                content: [{ type: "text", text: promptFor(file) }, blockFor(file)],
              },
            ],
          }),
        });

        if (!response.ok) {
          const detail = await response.text();
          throw new Error(detail.slice(0, 300) || `Gateway error ${response.status}`);
        }

        const json = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = json.choices?.[0]?.message?.content?.trim() ?? "";
        if (!text) throw new Error("No readable content found");

        results.push({ name: file.name, text: text.slice(0, MAX_CHARS_PER_FILE) });
      } catch (error) {
        results.push({
          name: file.name,
          text: "",
          error: error instanceof Error ? error.message : "Could not read this file",
        });
      }
    }

    return { files: results };
  });

function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Fetches web/article links the student added and returns their readable text. */
export const extractLinkText = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => linkSchema.parse(input))
  .handler(async ({ data }) => {
    const results: { name: string; text: string; error?: string }[] = [];

    for (const url of data.urls) {
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; StudyOS/1.0)" },
        });
        if (!response.ok) throw new Error(`Could not open link (${response.status})`);

        const contentType = response.headers.get("content-type") ?? "";
        if (contentType.includes("pdf")) {
          const apiKey = process.env["LOVABLE_API_KEY"];
          if (!apiKey) throw new Error("AI is not configured");
          const buffer = Buffer.from(await response.arrayBuffer());
          const ai = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
            body: JSON.stringify({
              model: MODEL,
              messages: [
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text:
                        "Transcribe this document into clean plain text. Keep headings, " +
                        "definitions, formulas and tables. Do not summarise or invent content.",
                    },
                    {
                      type: "file",
                      file: {
                        filename: "linked.pdf",
                        file_data: `data:application/pdf;base64,${buffer.toString("base64")}`,
                      },
                    },
                  ],
                },
              ],
            }),
          });
          if (!ai.ok) throw new Error((await ai.text()).slice(0, 200));
          const json = (await ai.json()) as { choices?: { message?: { content?: string } }[] };
          const text = json.choices?.[0]?.message?.content?.trim() ?? "";
          if (!text) throw new Error("No readable content found");
          results.push({ name: url, text: text.slice(0, MAX_CHARS_PER_FILE) });
          continue;
        }

        const text = htmlToText(await response.text());
        if (text.length < 40) throw new Error("This page had no readable text");
        results.push({ name: url, text: text.slice(0, MAX_CHARS_PER_FILE) });
      } catch (error) {
        results.push({
          name: url,
          text: "",
          error: error instanceof Error ? error.message : "Could not read this link",
        });
      }
    }

    return { files: results };
  });
