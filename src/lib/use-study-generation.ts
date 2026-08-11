import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { createStudySet, finalizeStudySet, generateSetOutput } from "./study.functions";
import type { GenerateInput, OutputKind } from "./study-schemas";

export type StepStatus = "pending" | "running" | "done" | "error";

export type GenerationStep = { kind: OutputKind; status: StepStatus };

/**
 * Generates a study set one output at a time so each request stays short —
 * a single request generating every section exceeds the platform request limit.
 */
export function useStudyGeneration() {
  const navigate = useNavigate();
  const create = useServerFn(createStudySet);
  const generateOne = useServerFn(generateSetOutput);
  const finalize = useServerFn(finalizeStudySet);

  const [isRunning, setIsRunning] = useState(false);
  const [steps, setSteps] = useState<GenerationStep[]>([]);

  const run = useCallback(
    async (input: GenerateInput) => {
      if (isRunning) return;
      setIsRunning(true);
      setSteps(input.outputs.map((kind) => ({ kind, status: "pending" as StepStatus })));

      const mark = (kind: OutputKind, status: StepStatus) =>
        setSteps((prev) => prev.map((s) => (s.kind === kind ? { ...s, status } : s)));

      try {
        const { setId } = await create({ data: input });

        let ok = 0;
        for (const kind of input.outputs) {
          mark(kind, "running");
          try {
            await generateOne({ data: { setId, kind } });
            ok += 1;
            mark(kind, "done");
          } catch (error) {
            console.error("generation failed", kind, error);
            mark(kind, "error");
          }
        }

        await finalize({ data: { setId } });

        if (!ok) {
          toast.error("Generation failed. Please try again in a moment.");
          setIsRunning(false);
          return;
        }

        const failed = input.outputs.length - ok;
        if (failed) toast.warning(`${failed} section(s) could not be generated.`);
        toast.success("Your study material is ready");
        navigate({ to: "/workspace/set/$setId", params: { setId } });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Generation failed. Try again.");
      } finally {
        setIsRunning(false);
      }
    },
    [create, generateOne, finalize, isRunning, navigate],
  );

  return { run, isRunning, steps };
}
