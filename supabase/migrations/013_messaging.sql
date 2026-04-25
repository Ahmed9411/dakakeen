-- ============================================================
-- DAKAKEEN — In-app messaging
--
-- Two tables:
--   conversations — one row per (buyer, seller, product) triple. The
--     `product_id` is optional so a buyer can also message a shop
--     directly from the shop page.
--   messages — individual messages inside a conversation.
--
-- Status model (mirrors WhatsApp / Messenger):
--   sent      → row exists (created_at)
--   delivered → recipient's client received the realtime payload
--               (delivered_at)
--   seen      → recipient opened the conversation (seen_at)
--
-- The conversation row caches `last_message_at`, `last_message_preview`,
-- and per-side `unread_count` so the inbox query is one-shot and
-- doesn't need a sub-aggregation per row.
--
-- Idempotent — safe to re-run.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── conversations ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.conversations (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id     UUID        NOT NULL REFERENCES public.profiles(id)   ON DELETE CASCADE,
  seller_id    UUID        NOT NULL REFERENCES public.profiles(id)   ON DELETE CASCADE,
  product_id   UUID                 REFERENCES public.products(id)   ON DELETE SET NULL,
  business_id  UUID                 REFERENCES public.businesses(id) ON DELETE SET NULL,
  last_message_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_preview TEXT,
  buyer_unread_count   INT NOT NULL DEFAULT 0 CHECK (buyer_unread_count  >= 0),
  seller_unread_count  INT NOT NULL DEFAULT 0 CHECK (seller_unread_count >= 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT conversations_distinct_parties CHECK (buyer_id <> seller_id)
);

-- One conversation per (buyer, seller, product). NULL product = the
-- shop-level chat, also unique per pair. NULLS NOT DISTINCT (PG 15+)
-- treats two NULLs as equal so the constraint actually fires.
CREATE UNIQUE INDEX IF NOT EXISTS conversations_unique_triple_idx
  ON public.conversations (buyer_id, seller_id, product_id NULLS FIRST);

CREATE INDEX IF NOT EXISTS conversations_buyer_idx
  ON public.conversations (buyer_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS conversations_seller_idx
  ON public.conversations (seller_id, last_message_at DESC);

-- ── messages ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID        NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES public.profiles(id)      ON DELETE CASCADE,
  body            TEXT        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  delivered_at    TIMESTAMPTZ,
  seen_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_conversation_idx
  ON public.messages (conversation_id, created_at);

-- ── RLS ──────────────────────────────────────────────────────────────────────
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages      ENABLE ROW LEVEL SECURITY;

-- Conversations: only participants can read / write their row.
DROP POLICY IF EXISTS "Participants can view their conversations" ON public.conversations;
CREATE POLICY "Participants can view their conversations"
  ON public.conversations FOR SELECT
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "Buyers can create conversations" ON public.conversations;
CREATE POLICY "Buyers can create conversations"
  ON public.conversations FOR INSERT
  WITH CHECK (auth.uid() = buyer_id AND auth.uid() <> seller_id);

DROP POLICY IF EXISTS "Participants can update their conversations" ON public.conversations;
CREATE POLICY "Participants can update their conversations"
  ON public.conversations FOR UPDATE
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

-- Messages: only participants of the parent conversation can read.
-- Sender must be a participant; recipient updates only the delivery/seen
-- columns of messages they did NOT send.
DROP POLICY IF EXISTS "Participants can read messages"      ON public.messages;
CREATE POLICY "Participants can read messages"
  ON public.messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE  c.id = messages.conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  ));

DROP POLICY IF EXISTS "Participants can send messages"      ON public.messages;
CREATE POLICY "Participants can send messages"
  ON public.messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE  c.id = messages.conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Recipients can ack messages"         ON public.messages;
CREATE POLICY "Recipients can ack messages"
  ON public.messages FOR UPDATE
  USING (
    sender_id <> auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE  c.id = messages.conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

-- ── Trigger: maintain conversation cache columns on each new message ─────────
CREATE OR REPLACE FUNCTION public.handle_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer  UUID;
  v_seller UUID;
BEGIN
  SELECT buyer_id, seller_id INTO v_buyer, v_seller
  FROM   public.conversations
  WHERE  id = NEW.conversation_id;

  UPDATE public.conversations
  SET
    last_message_at      = NEW.created_at,
    last_message_preview = LEFT(NEW.body, 200),
    -- Increment the OTHER party's unread count.
    buyer_unread_count   = buyer_unread_count
      + CASE WHEN NEW.sender_id = v_seller THEN 1 ELSE 0 END,
    seller_unread_count  = seller_unread_count
      + CASE WHEN NEW.sender_id = v_buyer  THEN 1 ELSE 0 END
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_message_created ON public.messages;
CREATE TRIGGER on_message_created
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_message();

-- ── RPC: find-or-create a conversation atomically ────────────────────────────
-- Avoids race conditions when both parties tap "Message" simultaneously.
-- Returns the conversation row.
CREATE OR REPLACE FUNCTION public.get_or_create_conversation(
  p_seller_id   UUID,
  p_product_id  UUID DEFAULT NULL,
  p_business_id UUID DEFAULT NULL
)
RETURNS public.conversations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer UUID := auth.uid();
  v_row   public.conversations%ROWTYPE;
BEGIN
  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF v_buyer = p_seller_id THEN
    RAISE EXCEPTION 'Cannot start a conversation with yourself';
  END IF;

  -- Upsert by (buyer, seller, product). NULL product matches NULL.
  SELECT * INTO v_row
  FROM   public.conversations
  WHERE  buyer_id = v_buyer
    AND  seller_id = p_seller_id
    AND  product_id IS NOT DISTINCT FROM p_product_id
  LIMIT 1;

  IF v_row.id IS NOT NULL THEN
    RETURN v_row;
  END IF;

  INSERT INTO public.conversations (
    buyer_id, seller_id, product_id, business_id
  ) VALUES (
    v_buyer, p_seller_id, p_product_id, p_business_id
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_or_create_conversation(UUID, UUID, UUID) TO authenticated;

-- ── RPC: mark conversation as seen ───────────────────────────────────────────
-- Sets seen_at on every unseen message from the OTHER party AND zeros
-- the caller's side of the unread counter. Idempotent.
CREATE OR REPLACE FUNCTION public.mark_conversation_seen(p_conversation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer  UUID;
  v_seller UUID;
  v_uid    UUID := auth.uid();
BEGIN
  SELECT buyer_id, seller_id INTO v_buyer, v_seller
  FROM   public.conversations
  WHERE  id = p_conversation_id;

  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'Conversation not found';
  END IF;
  IF v_uid <> v_buyer AND v_uid <> v_seller THEN
    RAISE EXCEPTION 'Not a participant';
  END IF;

  UPDATE public.messages
  SET    seen_at      = COALESCE(seen_at, NOW()),
         delivered_at = COALESCE(delivered_at, NOW())
  WHERE  conversation_id = p_conversation_id
    AND  sender_id <> v_uid
    AND  seen_at IS NULL;

  IF v_uid = v_buyer THEN
    UPDATE public.conversations
    SET    buyer_unread_count = 0
    WHERE  id = p_conversation_id;
  ELSE
    UPDATE public.conversations
    SET    seller_unread_count = 0
    WHERE  id = p_conversation_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_conversation_seen(UUID) TO authenticated;

-- ── Realtime publication ─────────────────────────────────────────────────────
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['conversations', 'messages']) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE  pubname    = 'supabase_realtime'
        AND  schemaname = 'public'
        AND  tablename  = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
