-- ============================================================
-- DAKAKEEN — Product Comments & Likes
-- Threaded comments (1 level of replies) on products.
-- Like counter maintained by trigger (no N+1 query).
-- Real-time enabled via Supabase Realtime publication.
-- ============================================================

-- ── 1. Tables ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.product_comments (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID        NOT NULL REFERENCES public.products(id)          ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES auth.users(id)               ON DELETE CASCADE,
  parent_id  UUID                 REFERENCES public.product_comments(id)  ON DELETE CASCADE,
  body       TEXT        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  like_count INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.comment_likes (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  comment_id UUID        NOT NULL REFERENCES public.product_comments(id)  ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES auth.users(id)               ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (comment_id, user_id)
);

-- ── 2. Indexes ────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS product_comments_product_id_idx
  ON public.product_comments (product_id, like_count DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS product_comments_parent_id_idx
  ON public.product_comments (parent_id)
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS comment_likes_comment_id_idx
  ON public.comment_likes (comment_id);

CREATE INDEX IF NOT EXISTS comment_likes_user_id_idx
  ON public.comment_likes (user_id);

-- ── 3. RLS ────────────────────────────────────────────────────────────────────

ALTER TABLE public.product_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_likes    ENABLE ROW LEVEL SECURITY;

-- product_comments
DROP POLICY IF EXISTS "Comments visible to all"       ON public.product_comments;
DROP POLICY IF EXISTS "Authenticated users can comment" ON public.product_comments;
DROP POLICY IF EXISTS "Users can delete own comments" ON public.product_comments;

CREATE POLICY "Comments visible to all"
  ON public.product_comments FOR SELECT USING (true);

CREATE POLICY "Authenticated users can comment"
  ON public.product_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own comments"
  ON public.product_comments FOR DELETE
  USING (auth.uid() = user_id);

-- comment_likes
DROP POLICY IF EXISTS "Likes visible to all"   ON public.comment_likes;
DROP POLICY IF EXISTS "Auth users can like"    ON public.comment_likes;
DROP POLICY IF EXISTS "Users can unlike"       ON public.comment_likes;

CREATE POLICY "Likes visible to all"
  ON public.comment_likes FOR SELECT USING (true);

CREATE POLICY "Auth users can like"
  ON public.comment_likes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unlike"
  ON public.comment_likes FOR DELETE
  USING (auth.uid() = user_id);

-- ── 4. Trigger — keep like_count in sync ─────────────────────────────────────

CREATE OR REPLACE FUNCTION public.update_comment_like_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.product_comments
    SET like_count = like_count + 1
    WHERE id = NEW.comment_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.product_comments
    SET like_count = GREATEST(0, like_count - 1)
    WHERE id = OLD.comment_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_comment_like_change ON public.comment_likes;
CREATE TRIGGER on_comment_like_change
  AFTER INSERT OR DELETE ON public.comment_likes
  FOR EACH ROW EXECUTE FUNCTION public.update_comment_like_count();

-- ── 5. updated_at auto-refresh ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS product_comments_updated_at ON public.product_comments;
CREATE TRIGGER product_comments_updated_at
  BEFORE UPDATE ON public.product_comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 6. Enable Realtime ────────────────────────────────────────────────────────
-- Run this in Supabase Dashboard → Database → Replication if not already done:
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.product_comments;
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.comment_likes;
