ALTER TABLE public.study_sets
  ADD COLUMN IF NOT EXISTS exam_date date,
  ADD COLUMN IF NOT EXISTS is_pack boolean NOT NULL DEFAULT false;