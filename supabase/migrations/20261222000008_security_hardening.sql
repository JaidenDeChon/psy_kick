-- psy_kick migration 008: security hardening (2026-12-22 audit)
--
-- See docs/security/security-standard.md and docs/security/audits/2026-12-22-full-audit.md.
--
-- 1. Server-only data access. The browser only ever talks to Supabase Auth; every
--    table read and write goes through a Nitro server route using the service role
--    (which bypasses RLS and does its own ownership checks). The old client policies
--    let a signed-in user, anonymous ones included, call PostgREST directly with
--    their own token and read their sealed target before locking, move the target
--    after locking, and insert judgements with hit = true. This migration removes
--    every client grant and policy on public tables. RLS stays enabled with no
--    policies, so anything that gets a grant by mistake still sees nothing.
-- 2. Integrity triggers that hold even for the service role: the sealed target and
--    candidate set can't change, lock / judge / reveal happen once and in order, and
--    a judgement's hit must match its ranking.
-- 3. Size limits on what the capture form stores.
-- 4. A small throttle table for the sign-in and password-reset routes.
--
-- Safe to run before or after the matching app deploy: the app never used the
-- client grants this removes, and the throttle is skipped (fail-open, logged) until
-- this migration exists.

-- ─── 1. Server-only data access ──────────────────────────────────────────────

DROP POLICY IF EXISTS "targets_authenticated_read"          ON public.targets;
DROP POLICY IF EXISTS "profiles_own_read"                   ON public.profiles;
DROP POLICY IF EXISTS "profiles_own_insert"                 ON public.profiles;
DROP POLICY IF EXISTS "profiles_own_update"                 ON public.profiles;
DROP POLICY IF EXISTS "sessions_own_read"                   ON public.sessions;
DROP POLICY IF EXISTS "sessions_own_insert"                 ON public.sessions;
DROP POLICY IF EXISTS "sessions_own_update"                 ON public.sessions;
DROP POLICY IF EXISTS "candidates_own_read"                 ON public.session_candidates;
DROP POLICY IF EXISTS "candidates_own_insert"               ON public.session_candidates;
DROP POLICY IF EXISTS "candidates_own_update"               ON public.session_candidates;
DROP POLICY IF EXISTS "perceptions_own_read"                ON public.session_perceptions;
DROP POLICY IF EXISTS "perceptions_own_write"               ON public.session_perceptions;
DROP POLICY IF EXISTS "perceptions_own_update"              ON public.session_perceptions;
DROP POLICY IF EXISTS "aol_own_read"                        ON public.session_aol;
DROP POLICY IF EXISTS "aol_own_write"                       ON public.session_aol;
DROP POLICY IF EXISTS "aol_own_update"                      ON public.session_aol;
DROP POLICY IF EXISTS "judgements_own_read"                 ON public.judgements;
DROP POLICY IF EXISTS "judgements_own_insert"               ON public.judgements;
DROP POLICY IF EXISTS "judgements_crowd_requires_verified"  ON public.judgements;
DROP POLICY IF EXISTS "follows_party_read"                  ON public.follows;
DROP POLICY IF EXISTS "follows_own_insert"                  ON public.follows;
DROP POLICY IF EXISTS "follows_own_delete"                  ON public.follows;
DROP POLICY IF EXISTS "reports_own_insert"                  ON public.reports;

REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- New tables, views, sequences and functions in public stay closed to clients
-- unless a later migration grants them on purpose.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- is_cloud_verified was only granted to clients for the policies dropped above.
-- Left open, anyone could ask whether any user id is a confirmed account.
REVOKE ALL ON FUNCTION public.is_cloud_verified(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_cloud_verified(uuid) TO service_role;

-- rls_auto_enable() was made by the Supabase dashboard (not by a migration). Its
-- event trigger, ensure_rls, still switches RLS on for every new public table, so it
-- stays; only REST/RPC access goes (Supabase linter 0028/0029). An event trigger's
-- function runs without an EXECUTE check, so the trigger keeps working.
DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- Trigger functions: pin search_path (Supabase linter 0011) and close RPC access.
ALTER FUNCTION public.enforce_session_not_locked() SET search_path = public, pg_temp;
ALTER FUNCTION public.enforce_notes_not_locked()   SET search_path = public, pg_temp;
ALTER FUNCTION public.enforce_lock_irreversible()  SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.enforce_session_not_locked() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_notes_not_locked()   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_lock_irreversible()  FROM PUBLIC, anon, authenticated;

-- ─── 2. Integrity triggers ───────────────────────────────────────────────────

-- sessions: owner, sealed target and reference number never change; each
-- milestone is set once; judge needs lock and reveal needs judge.
CREATE OR REPLACE FUNCTION public.enforce_session_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'sessions.user_id cannot change';
    END IF;
    IF NEW.target_id IS DISTINCT FROM OLD.target_id THEN
      RAISE EXCEPTION 'The sealed target cannot change';
    END IF;
    IF NEW.reference_number IS DISTINCT FROM OLD.reference_number THEN
      RAISE EXCEPTION 'sessions.reference_number cannot change';
    END IF;
    IF OLD.locked_at IS NOT NULL AND NEW.locked_at IS DISTINCT FROM OLD.locked_at THEN
      RAISE EXCEPTION 'locked_at is set once';
    END IF;
    IF OLD.judged_at IS NOT NULL AND NEW.judged_at IS DISTINCT FROM OLD.judged_at THEN
      RAISE EXCEPTION 'judged_at is set once';
    END IF;
    IF OLD.revealed_at IS NOT NULL AND NEW.revealed_at IS DISTINCT FROM OLD.revealed_at THEN
      RAISE EXCEPTION 'revealed_at is set once';
    END IF;
  END IF;
  IF NEW.judged_at IS NOT NULL AND NEW.locked_at IS NULL THEN
    RAISE EXCEPTION 'A session must be locked before it is judged';
  END IF;
  IF NEW.revealed_at IS NOT NULL AND NEW.judged_at IS NULL THEN
    RAISE EXCEPTION 'A session must be judged before it is revealed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sessions_integrity ON public.sessions;
CREATE TRIGGER sessions_integrity
  BEFORE INSERT OR UPDATE ON public.sessions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_session_integrity();

-- session_candidates: the four candidates (which image, which is the target, slot
-- order) are sealed when the session begins. Only judged_rank may be filled in, once.
CREATE OR REPLACE FUNCTION public.enforce_candidate_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.sessions WHERE id = NEW.session_id AND locked_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Candidates cannot be added to a locked session';
    END IF;
  ELSE
    IF NEW.session_id IS DISTINCT FROM OLD.session_id
       OR NEW.image_id IS DISTINCT FROM OLD.image_id
       OR NEW.is_target IS DISTINCT FROM OLD.is_target
       OR NEW.slot IS DISTINCT FROM OLD.slot THEN
      RAISE EXCEPTION 'Session candidates are sealed';
    END IF;
    IF OLD.judged_rank IS NOT NULL AND NEW.judged_rank IS DISTINCT FROM OLD.judged_rank THEN
      RAISE EXCEPTION 'judged_rank is set once';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS candidates_integrity ON public.session_candidates;
CREATE TRIGGER candidates_integrity
  BEFORE INSERT OR UPDATE ON public.session_candidates
  FOR EACH ROW EXECUTE FUNCTION public.enforce_candidate_integrity();

ALTER TABLE public.session_candidates DROP CONSTRAINT IF EXISTS session_candidates_slot_range;
ALTER TABLE public.session_candidates ADD CONSTRAINT session_candidates_slot_range
  CHECK (slot BETWEEN 1 AND 4);
ALTER TABLE public.session_candidates DROP CONSTRAINT IF EXISTS session_candidates_rank_range;
ALTER TABLE public.session_candidates ADD CONSTRAINT session_candidates_rank_range
  CHECK (judged_rank IS NULL OR judged_rank BETWEEN 1 AND 4);
CREATE UNIQUE INDEX IF NOT EXISTS session_candidates_slot_key
  ON public.session_candidates (session_id, slot);
CREATE UNIQUE INDEX IF NOT EXISTS session_candidates_one_target_key
  ON public.session_candidates (session_id) WHERE is_target;

-- judgements: only on locked sessions; the ranking must rank exactly this session's
-- four candidates 1–4; hit must equal "the target is ranked 1"; nothing changes after.
CREATE OR REPLACE FUNCTION public.enforce_judgement_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  target_candidate uuid;
  ranks int[];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Judgements cannot be changed';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.sessions WHERE id = NEW.session_id AND locked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Only locked sessions can be judged';
  END IF;

  IF jsonb_typeof(NEW.ranking) <> 'object'
     OR (SELECT count(*) FROM jsonb_object_keys(NEW.ranking)) <> 4
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(NEW.ranking) k
       WHERE k NOT IN (SELECT c.id::text FROM public.session_candidates c WHERE c.session_id = NEW.session_id)
     ) THEN
    RAISE EXCEPTION 'The ranking must cover exactly this session''s four candidates';
  END IF;

  SELECT array_agg(v::int ORDER BY v::int) INTO ranks FROM jsonb_each_text(NEW.ranking) AS e(k, v);
  IF ranks IS DISTINCT FROM ARRAY[1, 2, 3, 4] THEN
    RAISE EXCEPTION 'The ranking must use 1, 2, 3 and 4 once each';
  END IF;

  SELECT id INTO target_candidate FROM public.session_candidates
  WHERE session_id = NEW.session_id AND is_target;
  IF NEW.hit IS DISTINCT FROM ((NEW.ranking ->> target_candidate::text)::int = 1) THEN
    RAISE EXCEPTION 'hit does not match the ranking';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS judgements_integrity ON public.judgements;
CREATE TRIGGER judgements_integrity
  BEFORE INSERT OR UPDATE ON public.judgements
  FOR EACH ROW EXECUTE FUNCTION public.enforce_judgement_integrity();

REVOKE ALL ON FUNCTION public.enforce_session_integrity()   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_candidate_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_judgement_integrity() FROM PUBLIC, anon, authenticated;

-- ─── 3. Size limits (backstop for server/utils/validation.ts) ────────────────
-- The server limits are tighter; these only stop a bug or a bypass from storing
-- megabytes that every crowd judge's browser would then have to draw.

ALTER TABLE public.session_perceptions DROP CONSTRAINT IF EXISTS session_perceptions_shape;
ALTER TABLE public.session_perceptions ADD CONSTRAINT session_perceptions_shape CHECK (
  jsonb_typeof(sensory) = 'object'
  AND jsonb_typeof(ideogram) = 'array'
  AND jsonb_typeof(sketch) = 'array'
  AND octet_length(sensory::text) <= 4000
  AND octet_length(ideogram::text) <= 1000000
  AND octet_length(sketch::text) <= 1000000
  AND cardinality(gestalt_tags) <= 16
  AND cardinality(dimensional_tags) <= 16
);

ALTER TABLE public.session_aol DROP CONSTRAINT IF EXISTS session_aol_shape;
ALTER TABLE public.session_aol ADD CONSTRAINT session_aol_shape CHECK (
  jsonb_typeof(entries) = 'array' AND octet_length(entries::text) <= 40000
);

ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_notes_length;
ALTER TABLE public.sessions ADD CONSTRAINT sessions_notes_length CHECK (
  notes IS NULL OR char_length(notes) <= 10000
);

ALTER TABLE public.judgements DROP CONSTRAINT IF EXISTS judgements_ranking_size;
ALTER TABLE public.judgements ADD CONSTRAINT judgements_ranking_size CHECK (
  octet_length(ranking::text) <= 1000
);

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_shape;
ALTER TABLE public.reports ADD CONSTRAINT reports_shape CHECK (
  target_type IN ('session', 'judgement', 'user')
  AND (reason IS NULL OR char_length(reason) <= 2000)
);

-- ─── 4. Sign-in / reset throttle ─────────────────────────────────────────────
-- Server-side sign-in means every attempt reaches Supabase Auth from Netlify's IPs,
-- so Auth's own per-IP limit can't tell attackers from users. The server routes
-- count attempts here per hashed identity and per client IP instead.

CREATE TABLE IF NOT EXISTS public.auth_throttle (
  bucket text NOT NULL,
  hit_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_throttle_bucket_idx ON public.auth_throttle (bucket, hit_at);
ALTER TABLE public.auth_throttle ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_throttle FROM anon, authenticated;

-- Returns true and records the attempt when the bucket is under its limit;
-- returns false (attempt not recorded) when it is full.
CREATE OR REPLACE FUNCTION public.auth_throttle_hit(p_bucket text, p_limit int, p_window_seconds int)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  n int;
BEGIN
  IF random() < 0.02 THEN
    DELETE FROM public.auth_throttle WHERE hit_at < now() - interval '1 day';
  END IF;

  SELECT count(*) INTO n FROM public.auth_throttle
  WHERE bucket = p_bucket AND hit_at >= now() - make_interval(secs => p_window_seconds);

  IF n >= p_limit THEN
    RETURN false;
  END IF;

  INSERT INTO public.auth_throttle (bucket) VALUES (p_bucket);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.auth_throttle_hit(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_throttle_hit(text, int, int) TO service_role;
GRANT SELECT, INSERT, DELETE ON public.auth_throttle TO service_role;
