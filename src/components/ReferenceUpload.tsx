import { useCallback, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";

import { extractReferenceText } from "@/lib/references.functions";

export type ReferenceDoc = { name: string; text: string };

const MAX_FILES = 5;
const MAX_BYTES = 15 * 1024 * 1024;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function ReferenceUpload({
  docs,
  onChange,
  disabled,
}: {
  docs: ReferenceDoc[];
  onChange: (docs: ReferenceDoc[]) => void;
  disabled?: boolean;
}) {
  const extract = useServerFn(extractReferenceText);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const picked = Array.from(fileList).slice(0, MAX_FILES - docs.length);
      if (picked.length === 0) {
        toast.error(`You can attach up to ${MAX_FILES} files.`);
        return;
      }
      const oversized = picked.find((f) => f.size > MAX_BYTES);
      if (oversized) {
        toast.error(`${oversized.name} is larger than 15MB.`);
        return;
      }

      setBusy(true);
      try {
        const payload = await Promise.all(
          picked.map(async (file) => ({
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            dataUrl: await readAsDataUrl(file),
          })),
        );

        const result = await extract({ data: { files: payload } });
        const good = result.files.filter((f) => f.text);
        const bad = result.files.filter((f) => !f.text);

        if (bad.length) toast.error(`Could not read: ${bad.map((f) => f.name).join(", ")}`);
        if (good.length) {
          toast.success(`Added ${good.length} reference file${good.length === 1 ? "" : "s"}`);
          onChange([...docs, ...good.map((f) => ({ name: f.name, text: f.text }))]);
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Upload failed");
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [docs, extract, onChange],
  );

  return (
    <div className="mt-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.txt,.md,.csv,.json,image/*"
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={disabled || busy || docs.length >= MAX_FILES}
        onClick={() => inputRef.current?.click()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFiles(e.dataTransfer.files);
        }}
        onDragOver={(e) => e.preventDefault()}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background/60 px-3.5 py-3 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground disabled:opacity-50"
      >
        {busy ? (
          <>
            <Loader2 className="size-3.5 animate-spin text-primary" />
            Reading your files…
          </>
        ) : (
          <>
            <FileUp className="size-3.5" />
            Upload reference files — PYQs, notes, syllabus (PDF, image, text)
          </>
        )}
      </button>

      {docs.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {docs.map((doc, index) => (
            <li
              key={`${doc.name}-${index}`}
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs"
            >
              <Paperclip className="size-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">{doc.name}</span>
              <span className="shrink-0 text-muted-foreground">
                {Math.max(1, Math.round(doc.text.length / 1000))}k chars
              </span>
              <button
                type="button"
                aria-label={`Remove ${doc.name}`}
                onClick={() => onChange(docs.filter((_, i) => i !== index))}
                className="shrink-0 text-muted-foreground hover:text-destructive"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Combines typed instructions with extracted reference text for the generator. */
export function composeInstructions(instructions: string, docs: ReferenceDoc[]) {
  const parts: string[] = [];
  const typed = instructions.trim();
  if (typed) parts.push(typed);
  if (docs.length) {
    parts.push(
      "Reference material provided by the student — treat it as the primary source of truth, " +
        "match its style, terminology and question pattern:\n\n" +
        docs
          .map((d) => `--- FILE: ${d.name} ---\n${d.text}`)
          .join("\n\n")
          .slice(0, 45_000),
    );
  }
  return parts.join("\n\n");
}
