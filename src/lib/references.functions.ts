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

export type ReferenceFileInput = z.infer<typeof fileSchema>;

const MODEL = "google/gemini-3.6-flash";
const MAX_CHARS_PER_FILE = 12_000;

function blockFor(file: ReferenceFileInput) {
  if (file.mimeType.startsWith("image/")) {
    return { type: "image_url" as const, image_url: { url: file.dataUrl } };
  }
  return {
    type: "file" as const,
    file: { filename: file.name, file_data: file.dataUrl },
  };
}

/**
 * Reads uploaded reference material (PDFs, previous-year papers, notes, images)
 * and returns plain text the generator can be grounded on.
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
                content: [
                  {
                    type: "text",
                    text:
                      "Transcribe this academic reference material into clean plain text. " +
                      "Keep question numbers, marks, section headers, definitions, formulas and " +
                      "tables (as simple text). Do not summarise, do not add commentary, do not " +
                      "invent content. If it is an exam paper, preserve every question verbatim.",
                  },
                  blockFor(file),
                ],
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
