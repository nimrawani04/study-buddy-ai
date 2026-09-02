CREATE TABLE public.study_plan_tasks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  set_id uuid REFERENCES public.study_sets(id) ON DELETE CASCADE,
  reading_list_item_id uuid REFERENCES public.reading_list_items(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'topic',
  title text NOT NULL,
  detail text,
  due_date date NOT NULL,
  position integer NOT NULL DEFAULT 0,
  done boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_plan_tasks TO authenticated;
GRANT ALL ON public.study_plan_tasks TO service_role;

ALTER TABLE public.study_plan_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own planner tasks"
ON public.study_plan_tasks FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE INDEX study_plan_tasks_user_due_idx ON public.study_plan_tasks (user_id, due_date);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_study_plan_tasks_updated_at
BEFORE UPDATE ON public.study_plan_tasks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();