CREATE TABLE public.reading_list_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  paper_id TEXT NOT NULL,
  topic TEXT,
  title TEXT NOT NULL,
  authors TEXT[] NOT NULL DEFAULT '{}',
  year INTEGER,
  venue TEXT,
  citations INTEGER NOT NULL DEFAULT 0,
  url TEXT,
  doi TEXT,
  abstract TEXT,
  key_contribution TEXT,
  notes TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, paper_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_list_items TO authenticated;
GRANT ALL ON public.reading_list_items TO service_role;
ALTER TABLE public.reading_list_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own reading list" ON public.reading_list_items FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.shared_reading_paths (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users ON DELETE SET NULL,
  topic TEXT NOT NULL,
  overview TEXT,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.shared_reading_paths TO authenticated;
GRANT SELECT ON public.shared_reading_paths TO anon;
GRANT ALL ON public.shared_reading_paths TO service_role;
ALTER TABLE public.shared_reading_paths ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone with the link can view a shared path" ON public.shared_reading_paths FOR SELECT USING (true);
CREATE POLICY "Users create their own shared paths" ON public.shared_reading_paths FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete their own shared paths" ON public.shared_reading_paths FOR DELETE TO authenticated USING (auth.uid() = user_id);