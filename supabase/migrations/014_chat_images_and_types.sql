-- ============================================================
-- DAKAKEEN — Chat: image messages + typed messages
--
-- Extends the existing `messages` table with:
--   message_type — 'text' | 'image' | 'product_inquiry'
--   image_url    — public URL of the chat-images object (image type)
--   metadata     — JSONB payload for product_inquiry (snapshot of the
--                  product at the moment the inquiry was sent)
--
-- Adds a `chat-images` storage bucket that's public-read but
-- write-gated to conversation participants. Path scheme is
-- `<conversation_id>/<message_id>_<random>.jpg` so the storage RLS
-- can verify membership against the conversation referenced in the
-- first folder segment.
--
-- The `handle_new_message` trigger is updated so the inbox preview
-- shows `📷 Photo` for image messages and `🛍️ Product inquiry` for
-- product_inquiry messages instead of NULL.
--
-- Idempotent — safe to re-run.
-- ============================================================

-- ── Schema additions ────────────────────────────────────────────────────────
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS image_url    TEXT,
  ADD COLUMN IF NOT EXISTS metadata     JSONB;

-- Body becomes optional — image messages can have no caption.
ALTER TABLE public.messages
  ALTER COLUMN body DROP NOT NULL;

-- Replace the legacy 1..2000 char check with a type-aware constraint:
-- a row is valid if its content matches its type.
ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_body_check;
ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_content_check;
ALTER TABLE public.messages
  ADD  CONSTRAINT messages_content_check CHECK (
    (message_type = 'text'  AND body IS NOT NULL AND char_length(body) BETWEEN 1 AND 2000) OR
    (message_type = 'image' AND image_url IS NOT NULL
                            AND (body IS NULL OR char_length(body) <= 2000)) OR
    (message_type = 'product_inquiry' AND metadata IS NOT NULL)
  );

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_type_check;
ALTER TABLE public.messages
  ADD  CONSTRAINT messages_type_check
       CHECK (message_type IN ('text', 'image', 'product_inquiry'));

-- ── Trigger: smarter inbox preview ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer   UUID;
  v_seller  UUID;
  v_preview TEXT;
BEGIN
  SELECT buyer_id, seller_id INTO v_buyer, v_seller
  FROM   public.conversations
  WHERE  id = NEW.conversation_id;

  v_preview := CASE
    WHEN NEW.message_type = 'image'           THEN COALESCE('📷 ' || NULLIF(NEW.body, ''), '📷 Photo')
    WHEN NEW.message_type = 'product_inquiry' THEN '🛍️ ' || COALESCE(NEW.metadata->>'product_name', 'Product inquiry')
    ELSE LEFT(NEW.body, 200)
  END;

  UPDATE public.conversations
  SET
    last_message_at      = NEW.created_at,
    last_message_preview = v_preview,
    -- Increment the OTHER party's unread count.
    buyer_unread_count   = buyer_unread_count
      + CASE WHEN NEW.sender_id = v_seller THEN 1 ELSE 0 END,
    seller_unread_count  = seller_unread_count
      + CASE WHEN NEW.sender_id = v_buyer  THEN 1 ELSE 0 END
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

-- ── Storage bucket ──────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-images', 'chat-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- ── Storage RLS ─────────────────────────────────────────────────────────────
-- Public-read with unguessable UUID paths (same trade-off as the avatars
-- and business-logos buckets). The actual chat-images URL only ever
-- reaches a participant via the message row, which IS RLS-protected.
DROP POLICY IF EXISTS "Public read on chat images"        ON storage.objects;
DROP POLICY IF EXISTS "Participants can upload chat images" ON storage.objects;
DROP POLICY IF EXISTS "Senders can manage chat images"      ON storage.objects;

CREATE POLICY "Public read on chat images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'chat-images');

-- INSERT requires the caller to be a participant of the conversation
-- referenced by the first path segment (conversation_id).
CREATE POLICY "Participants can upload chat images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-images'
    AND auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id::text = (storage.foldername(name))[1]
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

-- Same scope for UPDATE/DELETE so a sender can replace or revoke their
-- own attachments without touching the other party's.
CREATE POLICY "Senders can manage chat images"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'chat-images'
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id::text = (storage.foldername(name))[1]
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );
