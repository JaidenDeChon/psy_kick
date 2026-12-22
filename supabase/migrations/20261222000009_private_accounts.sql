-- psy_kick migration 009: private and public accounts
--
-- Jaiden's call, 2026-12-22: accounts can be private or public, new accounts start
-- private, and the choice is on the sign-up form and in settings.
--   public  — anyone who follows you sees your hits, misses and released sessions
--   private — only followers you approve see them; a new follow is a request
-- Private accounts also stay off the public leaderboard (the owner still sees
-- their own progress).
--
-- Existing accounts: every account becomes private (the new default). People who
-- already followed someone stay approved (Jaiden, 2026-12-22: no re-asking), and
-- each existing signed-up account is shown a one-time notice that says so.
--
-- Enforcement: clients have no table access (migration 008), so every read goes
-- through a server route, and those routes use public.can_view_results() below as
-- the single rule. The follows table records each edge as 'pending' or 'accepted'.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS privacy_notice_pending boolean NOT NULL DEFAULT false;

-- One-time notice for accounts that existed before this migration (signed-up ones;
-- guests have no followers and choose at sign-up).
UPDATE public.profiles p SET privacy_notice_pending = true
WHERE EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id AND u.is_anonymous IS NOT TRUE);

-- Existing follows are added as accepted; only follows made after this point
-- start as requests.
ALTER TABLE public.follows
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'accepted';
UPDATE public.follows SET accepted_at = created_at WHERE status = 'accepted' AND accepted_at IS NULL;
ALTER TABLE public.follows ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.follows DROP CONSTRAINT IF EXISTS follows_status_check;
ALTER TABLE public.follows ADD CONSTRAINT follows_status_check
  CHECK (status IN ('pending', 'accepted') AND (status = 'pending') = (accepted_at IS NULL));
CREATE INDEX IF NOT EXISTS follows_followee_status_idx ON public.follows (followee_id, status);

-- May `viewer` see `owner`'s results (hits, misses, released sessions)?
-- Yes for yourself, for a public account, or when the viewer is an accepted follower.
CREATE OR REPLACE FUNCTION public.can_view_results(viewer uuid, owner uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT viewer = owner
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = owner AND NOT p.is_private)
    OR EXISTS (
      SELECT 1 FROM public.follows f
      WHERE f.follower_id = viewer AND f.followee_id = owner AND f.status = 'accepted'
    );
$$;
REVOKE ALL ON FUNCTION public.can_view_results(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_results(uuid, uuid) TO service_role;

-- Leaderboard rows carry the privacy flag so the endpoint can keep private
-- accounts off the public standings. (New column appended: CREATE OR REPLACE
-- keeps the view's grants, which stay revoked from clients.)
CREATE OR REPLACE VIEW public.leaderboard_stats AS
SELECT
  cs.owner_id AS user_id,
  p.handle,
  count(*) FILTER (WHERE cs.quorum_met)                  AS n_eligible,
  count(*) FILTER (WHERE cs.quorum_met AND cs.crowd_hit) AS n_crowd_hits,
  p.is_private
FROM public.session_crowd_stats cs
JOIN public.profiles p ON p.id = cs.owner_id
WHERE public.is_cloud_verified(cs.owner_id)
GROUP BY cs.owner_id, p.handle, p.is_private;
REVOKE ALL ON public.leaderboard_stats FROM anon, authenticated;
