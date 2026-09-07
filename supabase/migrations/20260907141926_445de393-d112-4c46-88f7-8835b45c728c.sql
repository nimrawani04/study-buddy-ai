CREATE TABLE public.journal_entries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date date NOT NULL DEFAULT (now()::date),
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  minutes integer NOT NULL DEFAULT 0,
  mood integer,
  set_id uuid REFERENCES public.study_sets(id) ON DELETE SET NULL,
  reading_list_item_id uuid REFERENCES public.reading_list_items(id) ON DELETE SET NULL,
  plan_task_id uuid REFERENCES public.study_plan_tasks(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.journal_entries TO authenticated;
GRANT ALL ON public.journal_entries TO service_role;

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own journal entries" ON public.journal_entries
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX journal_entries_user_date_idx ON public.journal_entries (user_id, entry_date DESC);

CREATE TRIGGER update_journal_entries_updated_at
  BEFORE UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();