CREATE TABLE public.study_sets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topics TEXT[] NOT NULL DEFAULT '{}',
  instructions TEXT,
  outputs TEXT[] NOT NULL DEFAULT '{}',
  level TEXT NOT NULL DEFAULT 'university',
  status TEXT NOT NULL DEFAULT 'complete',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_sets TO authenticated;
GRANT ALL ON public.study_sets TO service_role;
ALTER TABLE public.study_sets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own study sets" ON public.study_sets FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.study_outputs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  set_id UUID NOT NULL REFERENCES public.study_sets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  kind TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_outputs TO authenticated;
GRANT ALL ON public.study_outputs TO service_role;
ALTER TABLE public.study_outputs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own study outputs" ON public.study_outputs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX study_sets_user_created_idx ON public.study_sets (user_id, created_at DESC);
CREATE INDEX study_outputs_set_idx ON public.study_outputs (set_id);