import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Signing you in — StudyOS" },
      { name: "description", content: "Finishing your StudyOS sign-in." },
      { property: "og:title", content: "Signing you in — StudyOS" },
      { property: "og:description", content: "Finishing your StudyOS sign-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CallbackPage,
});

function safePath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/workspace";
  return value;
}

function CallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    let next = "/workspace";
    try {
      next = safePath(window.sessionStorage.getItem("studyos:next"));
      window.sessionStorage.removeItem("studyos:next");
    } catch {
      /* ignore */
    }

    async function settle() {
      // The session may land a beat after the provider redirect resolves.
      for (let attempt = 0; attempt < 20 && !cancelled; attempt += 1) {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          navigate({ to: next, replace: true });
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      if (!cancelled) navigate({ to: "/auth", replace: true });
    }

    void settle();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Signing you in…
      </p>
    </div>
  );
}
