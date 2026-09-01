import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Loader2, Quote } from "lucide-react";

import { getSharedReadingPath } from "@/lib/research.functions";
import type { SharedPathPayload } from "@/lib/research-types";

export const Route = createFileRoute("/share/$shareId")({
  head: () => ({
    meta: [
      { title: "Shared research reading path — StudyOS" },
      {
        name: "description",
        content: "A shared, ordered reading path through the key papers on a research topic.",
      },
      { property: "og:title", content: "Shared research reading path — StudyOS" },
      {
        property: "og:description",
        content: "Foundations, core reading and advanced work on a topic — shared from StudyOS.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SharedPathPage,
});

const STAGES = [
  { key: "foundation", label: "Start here — foundations" },
  { key: "core", label: "Core reading" },
  { key: "advanced", label: "Go deeper" },
] as const;

function SharedPathPage() {
  const { shareId } = Route.useParams();
  const fetchPath = useServerFn(getSharedReadingPath);

  const { data, isLoading, error } = useQuery({
    queryKey: ["shared-path", shareId],
    queryFn: async () => (await fetchPath({ data: { shareId } })) as { payload: SharedPathPayload } | null,
  });

  const payload = data?.payload ?? null;
  const byId = new Map((payload?.papers ?? []).map((p) => [p.id, p]));
  const ordered = new Set((payload?.order ?? []).map((s) => s.id));
  const extras = (payload?.papers ?? []).filter((p) => !ordered.has(p.id));

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <Link to="/" className="font-display text-xl">
        Study<span className="text-primary">OS</span>
      </Link>

      {isLoading && (
        <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading the shared reading path…
        </p>
      )}

      {(error || (!isLoading && !payload)) && (
        <p className="mt-10 text-muted-foreground">
          This reading path link is no longer available.
        </p>
      )}

      {payload && (
        <>
          <p className="mt-10 text-xs tracking-wide text-primary uppercase">
            Shared reading path
          </p>
          <h1 className="mt-2 text-4xl md:text-5xl">{payload.topic}</h1>

          {payload.overview && (
            <section className="panel mt-8 p-6">
              <h2 className="text-xs tracking-wide text-muted-foreground uppercase">
                Research landscape
              </h2>
              <p className="mt-2 leading-relaxed">{payload.overview}</p>
            </section>
          )}

          <div className="mt-10 space-y-10">
            {STAGES.map((stage) => {
              const steps = (payload.order ?? []).filter((s) => s.stage === stage.key);
              if (!steps.length) return null;
              return (
                <section key={stage.key}>
                  <h2 className="text-2xl">{stage.label}</h2>
                  <ol className="mt-4 space-y-4">
                    {steps.map((step, index) => {
                      const paper = byId.get(step.id);
                      if (!paper) return null;
                      return (
                        <li key={step.id} className="panel p-5">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <PaperLine
                                title={paper.title}
                                link={paper.openAccessUrl ?? paper.doi}
                                meta={[
                                  paper.authors.join(", "),
                                  paper.year ? String(paper.year) : "",
                                  paper.venue ?? "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                                citations={paper.citations}
                              />
                              <p className="mt-3 text-sm">
                                <span className="text-muted-foreground">Why now: </span>
                                {step.why}
                              </p>
                              <p className="mt-1.5 text-sm">
                                <span className="text-muted-foreground">Take away: </span>
                                {step.takeaway}
                              </p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}

            {extras.length > 0 && (
              <section>
                <h2 className="text-2xl">
                  {payload.order?.length ? "Also relevant" : "Papers found"}
                </h2>
                <ul className="mt-4 space-y-3">
                  {extras.map((paper) => (
                    <li key={paper.id} className="panel p-5">
                      <PaperLine
                        title={paper.title}
                        link={paper.openAccessUrl ?? paper.doi}
                        meta={[
                          paper.authors.join(", "),
                          paper.year ? String(paper.year) : "",
                          paper.venue ?? "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        citations={paper.citations}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <p className="mt-12 text-sm text-muted-foreground">
            Want your own reading paths?{" "}
            <Link to="/auth" className="text-primary hover:underline">
              Open StudyOS
            </Link>
            .
          </p>
        </>
      )}
    </main>
  );
}

function PaperLine({
  title,
  link,
  meta,
  citations,
}: {
  title: string;
  link: string | null;
  meta: string;
  citations: number;
}) {
  return (
    <>
      <h3 className="text-base leading-snug font-semibold">
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-start gap-1.5 hover:text-primary"
          >
            {title}
            <ExternalLink className="mt-1 size-3.5 shrink-0 opacity-60" />
          </a>
        ) : (
          title
        )}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">{meta || "Unknown authors"}</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Quote className="size-3" />
        {citations.toLocaleString()} citations
      </p>
    </>
  );
}
