import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Layers, ListChecks, ScrollText, Sparkles, PenLine } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyOS — turn any topic into exam-ready study material" },
      {
        name: "description",
        content:
          "Enter your subject and topics, pick what you need, and StudyOS builds detailed notes, revision summaries, flashcards, MCQs and question banks you can save.",
      },
      { property: "og:title", content: "StudyOS — your AI study workspace" },
      {
        property: "og:description",
        content:
          "Notes, flashcards, MCQs and exam questions generated from your own syllabus topics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: BookOpen, title: "Detailed notes", body: "Sectioned unit notes with definitions, comparison tables and exam questions." },
  { icon: Sparkles, title: "Revision summary", body: "A condensed one-pager for the night before the paper." },
  { icon: Layers, title: "Flashcards", body: "Active-recall cards generated evenly across every topic." },
  { icon: ListChecks, title: "MCQs", body: "Exam-style multiple choice with answers and explanations." },
  { icon: PenLine, title: "Short questions", body: "2 and 5 mark questions with model answers." },
  { icon: ScrollText, title: "Long questions", body: "10 mark questions with structured answers." },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl tracking-tight">
          Study<span className="text-primary">OS</span>
        </span>
        <Link
          to="/auth"
          className="rounded-lg border border-border px-4 py-2 text-sm text-foreground transition-colors hover:bg-secondary"
        >
          Sign in
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24">
        <section className="pt-12 pb-16 md:pt-20">
          <p className="mb-5 inline-flex rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs tracking-wide text-muted-foreground uppercase">
            Source-grounded academic workspace
          </p>
          <h1 className="max-w-3xl text-5xl leading-[1.05] md:text-7xl">
            Give it a topic.
            <br />
            <span className="text-primary italic">Get the whole study pack.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Enter your subject and the topics from your syllabus, tick what you need, and StudyOS
            builds notes, flashcards, MCQs and question banks — saved to your workspace.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lamp transition-transform hover:-translate-y-0.5"
            >
              Start studying
            </Link>
            <a
              href="#outputs"
              className="rounded-lg border border-border px-6 py-3 text-sm font-medium transition-colors hover:bg-secondary"
            >
              See what it generates
            </a>
          </div>
        </section>

        <section id="outputs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <article key={title} className="panel p-6">
              <Icon className="mb-4 size-5 text-primary" strokeWidth={1.75} />
              <h2 className="text-xl">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </article>
          ))}
        </section>

        <section className="panel rule-lines mt-16 p-8">
          <h2 className="text-3xl">How a session works</h2>
          <ol className="mt-6 grid gap-6 text-sm text-muted-foreground md:grid-cols-3">
            <li>
              <span className="font-display text-3xl text-primary">01</span>
              <p className="mt-2">
                Type your subject, then paste the topic list straight from your syllabus.
              </p>
            </li>
            <li>
              <span className="font-display text-3xl text-primary">02</span>
              <p className="mt-2">
                Tick the outputs you want and set the academic level and any special instructions.
              </p>
            </li>
            <li>
              <span className="font-display text-3xl text-primary">03</span>
              <p className="mt-2">
                Everything is generated together and saved as a study set you can revisit anytime.
              </p>
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
