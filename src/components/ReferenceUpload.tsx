import { useCallback, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Link2, Loader2, Paperclip, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { extractLinkText, extractReferenceText } from "@/lib/references.functions";

export type ReferenceDoc = { name: string; text: string };

const MAX_FILES = 8;
const MAX_BYTES = 40 * 1024 * 1024;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function isSpreadsheet(file: File) {
  return /\.(xlsx|xls|xlsm|ods)$/i.test(file.name);
}

/** Spreadsheets are converted to plain CSV text in the browser. */
async function spreadsheetToText(file: File): Promise<ReferenceDoc> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const text = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    return `--- SHEET: ${name} ---\n${sheet ? XLSX.utils.sheet_to_csv(sheet) : ""}`;
  })
    .join("\n\n")
    .slice(0, 12_000);
  return { name: file.name, text };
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
  const extractLinks = useServerFn(extractLinkText);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [linkValue, setLinkValue] = useState("");

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const picked = Array.from(fileList).slice(0, MAX_FILES - docs.length);
      if (picked.length === 0) {
        toast.error(`You can attach up to ${MAX_FILES} sources.`);
        return;
      }
      const oversized = picked.find((f) => f.size > MAX_BYTES);
      if (oversized) {
        toast.error(`${oversized.name} is larger than 40MB.`);
        return;
      }

      setBusy(true);
      try {
        const sheets = picked.filter(isSpreadsheet);
        const rest = picked.filter((f) => !isSpreadsheet(f));

        const sheetDocs = await Promise.all(sheets.map(spreadsheetToText));
        let good: ReferenceDoc[] = sheetDocs.filter((d) => d.text.trim());

        if (rest.length) {
          const payload = await Promise.all(
            rest.map(async (file) => ({
              name: file.name,
              mimeType: file.type || "application/octet-stream",
              dataUrl: await readAsDataUrl(file),
            })),
          );
          const result = await extract({ data: { files: payload } });
          const bad = result.files.filter((f) => !f.text);
          if (bad.length) toast.error(`Could not read: ${bad.map((f) => f.name).join(", ")}`);
          good = [...good, ...result.files.filter((f) => f.text).map((f) => ({ name: f.name, text: f.text }))];
        }

        if (good.length) {
          toast.success(`Added ${good.length} source${good.length === 1 ? "" : "s"}`);
          onChange([...docs, ...good]);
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

  const addLink = useCallback(async () => {
    const url = linkValue.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      toast.error("Add a full link starting with https://");
      return;
    }
    if (docs.length >= MAX_FILES) {
      toast.error(`You can attach up to ${MAX_FILES} sources.`);
      return;
    }
    setBusy(true);
    try {
      const result = await extractLinks({ data: { urls: [url] } });
      const good = result.files.filter((f) => f.text);
      const bad = result.files.filter((f) => !f.text);
      if (bad.length) toast.error(bad[0]?.error ?? "Could not read that link");
      if (good.length) {
        toast.success("Link added as a source");
        onChange([...docs, ...good.map((f) => ({ name: f.name, text: f.text }))]);
        setLinkValue("");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that link");
    } finally {
      setBusy(false);
    }
  }, [docs, extractLinks, linkValue, onChange]);

  return (
    <div className="mt-3">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">Sources (optional)</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Notes are generated from whatever you add here — PDFs, books, images, lecture video or
        audio, spreadsheets, and web links.
      </p>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.txt,.md,.csv,.json,.xlsx,.xls,.xlsm,.ods,image/*,video/*,audio/*"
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
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background/60 px-3.5 py-3 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground disabled:opacity-50"
      >
        {busy ? (
          <>
            <Loader2 className="size-3.5 animate-spin text-primary" />
            Reading your sources…
          </>
        ) : (
          <>
            <FileUp className="size-3.5" />
            Upload PDF, image, video, audio, Excel, notes or PYQs
          </>
        )}
      </button>

      <div className="mt-2 flex gap-2">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={linkValue}
            onChange={(e) => setLinkValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void addLink();
              }
            }}
            disabled={disabled || busy || docs.length >= MAX_FILES}
            placeholder="Paste an article, docs or paper link"
            className="w-full rounded-lg border border-input bg-background py-2.5 pr-3 pl-9 text-xs outline-none focus:border-ring disabled:opacity-50"
          />
        </div>
        <button
          type="button"
          onClick={() => void addLink()}
          disabled={disabled || busy || !linkValue.trim() || docs.length >= MAX_FILES}
          className="flex items-center gap-1 rounded-lg border border-border px-3 text-xs transition-colors hover:bg-secondary disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>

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

/** Combines typed instructions with extracted source text for the generator. */
export function composeInstructions(instructions: string, docs: ReferenceDoc[]) {
  const parts: string[] = [];
  const typed = instructions.trim();
  if (typed) parts.push(typed);
  if (docs.length) {
    parts.push(
      "Source material provided by the student — treat it as the primary source of truth, " +
        "match its style, terminology and question pattern:\n\n" +
        docs
          .map((d) => `--- SOURCE: ${d.name} ---\n${d.text}`)
          .join("\n\n")
          .slice(0, 45_000),
    );
  }
  return parts.join("\n\n");
}
