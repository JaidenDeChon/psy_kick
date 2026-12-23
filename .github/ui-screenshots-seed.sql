-- Stand-in data for the UI screenshots check. Never run against production.
--
-- The check starts a throwaway local Supabase on the runner (the PR's migrations
-- plus supabase/seed.sql), then runs this file. Both builds, before and after,
-- use the same database.
--
-- It adds a made-up, confirmed account to sign in as and five other operators,
-- with sessions at every stage: one being captured, one waiting to be judged,
-- and finished ones with crowd scores (enough for the leaderboard). The other
-- operators have sessions in the signed-in account's review queue. Sessions are
-- built the way the app builds them (impressions, then lock, judge, reveal), so
-- the integrity rules of later migrations accept them too; columns added later
-- (private accounts, follow requests) are filled in only where they exist.
-- Ids and dates are fixed, so every run sees the same data.
--
-- Sign-in for the screenshots: shots@example.com / shots-password-1
-- Fixed session ids the check opens:
--   …0001 capturing (cool-down, capture), …0002 locked (judge),
--   …0003 revealed (reveal, result)

-- ─── accounts ───────────────────────────────────────────────────────────────
DO $$
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  SELECT '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
         u.email, extensions.crypt(u.pw, extensions.gen_salt('bf')),
         '2026-11-01T09:00:00Z', '{"provider":"email","providers":["email"]}', '{}',
         '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z', '', '', '', ''
  FROM (VALUES
    ('00000000-0000-4000-8000-0000000000a1'::uuid, 'shots@example.com',  'shots-password-1'),
    ('00000000-0000-4000-8000-0000000000b2'::uuid, 'peer@example.com',   gen_random_uuid()::text),
    ('00000000-0000-4000-8000-0000000000b3'::uuid, 'basalt@example.com', gen_random_uuid()::text),
    ('00000000-0000-4000-8000-0000000000b4'::uuid, 'cinder@example.com', gen_random_uuid()::text),
    ('00000000-0000-4000-8000-0000000000b5'::uuid, 'dune@example.com',   gen_random_uuid()::text),
    ('00000000-0000-4000-8000-0000000000b6'::uuid, 'ember@example.com',  gen_random_uuid()::text)
  ) AS u(id, email, pw);

  INSERT INTO auth.identities (
    id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  SELECT gen_random_uuid(), u.id::text, u.id,
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
         'email', '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z'
  FROM auth.users u WHERE u.email LIKE '%@example.com';

  INSERT INTO public.profiles (id, handle, created_at) VALUES
    ('00000000-0000-4000-8000-0000000000a1', 'operator_demo', '2026-11-01T09:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b2', 'peer_viewer',   '2026-11-01T09:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b3', 'op_basalt',     '2026-11-01T09:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b4', 'op_cinder',     '2026-11-01T09:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b5', 'op_dune',       '2026-11-01T09:00:00Z'),
    ('00000000-0000-4000-8000-0000000000b6', 'op_ember',      '2026-11-01T09:00:00Z');

  -- Private accounts (a later migration) default to private; these are public so
  -- the leaderboard and the activity feed have rows.
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_private') THEN
    EXECUTE 'UPDATE public.profiles SET is_private = false';
  END IF;
END $$;

-- A ranking of a session's four candidates with the target at target_rank and
-- the decoys filling the other ranks in slot order.
CREATE OR REPLACE FUNCTION pg_temp.shots_ranking(sid uuid, target_rank int) RETURNS jsonb
LANGUAGE sql AS $fn$
  WITH decoys AS (
    SELECT id, row_number() OVER (ORDER BY slot) AS k
    FROM public.session_candidates WHERE session_id = sid AND NOT is_target
  ), free AS (
    SELECT r, row_number() OVER (ORDER BY r) AS k
    FROM generate_series(1, 4) r WHERE r <> target_rank
  )
  SELECT jsonb_object_agg(id::text, rank) FROM (
    SELECT id, target_rank AS rank FROM public.session_candidates WHERE session_id = sid AND is_target
    UNION ALL
    SELECT d.id, f.r FROM decoys d JOIN free f USING (k)
  ) x
$fn$;

-- ─── one session, built the way the app builds it ─────────────────────────────
-- stage: 'capturing' | 'locked' | 'judged' | 'revealed'. Candidates and
-- perceptions go in before the lock (the integrity triggers require it).
CREATE OR REPLACE FUNCTION pg_temp.shots_session(
  owner uuid, sid uuid, stage text, n int, self_hit boolean,
  judges uuid[], crowd_hits int, made timestamptz
) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  targets uuid[];
  tgt uuid;
  slot_of_target int := (n % 4) + 1;
  cand uuid[] := ARRAY[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  imgs uuid[];
  ranking jsonb;
  i int;
  j int;
BEGIN
  SELECT array_agg(id ORDER BY category::text, id) INTO targets
  FROM (SELECT DISTINCT ON (category) id, category FROM public.targets WHERE active ORDER BY category, id) t;
  tgt := targets[(n % array_length(targets, 1)) + 1];

  INSERT INTO public.sessions (id, user_id, target_id, reference_number, status, notes, created_at)
  VALUES (sid, owner, tgt,
          lpad(((n * 7919) % 9000 + 1000)::text, 4, '0') || '—' || lpad(((n * 389) % 900 + 100)::text, 3, '0'),
          'capturing',
          CASE WHEN n % 2 = 0 THEN 'Cold air, a long horizontal line, something humming.' END,
          made);

  -- Candidate images: the target in slot_of_target, three other targets around it.
  imgs := ARRAY(SELECT x FROM unnest(targets) x WHERE x <> tgt LIMIT 3);
  j := 1;
  FOR i IN 1..4 LOOP
    IF i = slot_of_target THEN
      INSERT INTO public.session_candidates (id, session_id, image_id, is_target, slot)
      VALUES (cand[i], sid, tgt, true, i);
    ELSE
      INSERT INTO public.session_candidates (id, session_id, image_id, is_target, slot)
      VALUES (cand[i], sid, imgs[j], false, i);
      j := j + 1;
    END IF;
  END LOOP;

  INSERT INTO public.session_perceptions (session_id, gestalt_tags, sensory, dimensional_tags, ideogram, sketch)
  VALUES (sid,
          string_to_array((ARRAY['water,structure', 'land,life', 'energy,motion',
                                 'structure,motion', 'land,water', 'life,energy'])[(n % 6) + 1], ','),
          jsonb_build_object('color', CASE WHEN n % 3 = 0 THEN 'grey blue' ELSE 'warm ochre' END,
                             'texture', 'rough, gritty', 'temp', 'cool', 'sound', 'low hum'),
          CASE WHEN n % 2 = 0 THEN ARRAY['tall','narrow'] ELSE ARRAY['wide','open','flat'] END,
          '[{"mode":"pen","width":2.5,"points":[[0.2,0.6],[0.35,0.3],[0.5,0.55],[0.7,0.25],[0.85,0.5]]}]'::jsonb,
          '[{"mode":"pen","width":2.5,"points":[[0.1,0.8],[0.3,0.4],[0.5,0.8]]},
            {"mode":"pen","width":2.5,"points":[[0.55,0.8],[0.55,0.3],[0.75,0.3],[0.75,0.8]]},
            {"mode":"pen","width":6,"points":[[0.05,0.85],[0.95,0.85]]}]'::jsonb)
  ON CONFLICT (session_id) DO NOTHING;
  INSERT INTO public.session_aol (session_id, entries)
  VALUES (sid, '["lighthouse","harbour wall"]'::jsonb)
  ON CONFLICT (session_id) DO NOTHING;

  IF stage = 'capturing' THEN RETURN; END IF;

  UPDATE public.sessions SET locked_at = made + interval '9 minutes', status = 'locked' WHERE id = sid;
  IF stage = 'locked' THEN RETURN; END IF;

  -- Owner's own ranking: target #1 for a hit, #2 otherwise.
  ranking := pg_temp.shots_ranking(sid, CASE WHEN self_hit THEN 1 ELSE 2 END);
  INSERT INTO public.judgements (session_id, judger_id, ranking, hit, created_at)
  VALUES (sid, owner, ranking, self_hit, made + interval '11 minutes');
  FOR i IN 1..4 LOOP
    UPDATE public.session_candidates SET judged_rank = (ranking ->> cand[i]::text)::int WHERE id = cand[i];
  END LOOP;
  UPDATE public.sessions SET judged_at = made + interval '11 minutes', status = 'judged' WHERE id = sid;

  -- Crowd judges: the first crowd_hits of them rank the target #1, the rest #3.
  FOR i IN 1..coalesce(array_length(judges, 1), 0) LOOP
    INSERT INTO public.judgements (session_id, judger_id, ranking, hit, created_at)
    VALUES (sid, judges[i], pg_temp.shots_ranking(sid, CASE WHEN i <= crowd_hits THEN 1 ELSE 3 END),
            i <= crowd_hits, made + make_interval(hours => i));
  END LOOP;

  IF stage = 'judged' THEN RETURN; END IF;
  UPDATE public.sessions SET revealed_at = made + interval '12 minutes', status = 'revealed' WHERE id = sid;
END
$fn$;

-- ─── sessions ─────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  viewer uuid := '00000000-0000-4000-8000-0000000000a1';
  ops uuid[] := ARRAY['00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b3',
                       '00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-0000000000b5',
                       '00000000-0000-4000-8000-0000000000b6']::uuid[];
  everyone uuid[];
  others uuid[];
  base timestamptz := '2026-11-10T15:00:00Z';
  i int;
  o int;
  n int := 0;
BEGIN
  everyone := array_prepend(viewer, ops);

  -- The signed-in account: 12 finished sessions (8 with a full crowd), one of
  -- each unfinished stage, all with fixed ids so the check can open them.
  FOR i IN 1..12 LOOP
    n := n + 1;
    PERFORM pg_temp.shots_session(viewer, gen_random_uuid(), 'revealed', n, i % 3 = 0,
      CASE WHEN i <= 8 THEN ops ELSE ops[1:2] END, CASE WHEN i % 4 = 0 THEN 4 ELSE 1 END,
      base + make_interval(days => i * 3));
  END LOOP;
  n := n + 1;
  PERFORM pg_temp.shots_session(viewer, '00000000-0000-4000-8000-000000000003', 'revealed', n, true,
    ops[1:3], 2, base + interval '38 days');
  n := n + 1;
  PERFORM pg_temp.shots_session(viewer, '00000000-0000-4000-8000-000000000002', 'locked', n, false,
    NULL, 0, base + interval '39 days');
  n := n + 1;
  PERFORM pg_temp.shots_session(viewer, '00000000-0000-4000-8000-000000000001', 'capturing', n, false,
    NULL, 0, base + interval '39 days 2 hours');

  -- Five other operators with 22 crowd-scored sessions each (enough to rank on
  -- the leaderboard). Each has a different number of crowd hits (8, 10, 12, 14
  -- and 16), so no two tie and the board's order is the same on every run, plus three locked sessions each waiting for the viewer.
  FOR o IN 1..5 LOOP
    others := ARRAY(SELECT x FROM unnest(everyone) x WHERE x <> ops[o]);
    FOR i IN 1..22 LOOP
      n := n + 1;
      PERFORM pg_temp.shots_session(ops[o], gen_random_uuid(), 'revealed', n, (i + o) % 3 = 0,
        others, CASE WHEN i <= 6 + 2 * o THEN 4 ELSE 1 END,
        base + make_interval(days => (i + o) % 30, hours => o));
    END LOOP;
    FOR i IN 1..3 LOOP
      n := n + 1;
      PERFORM pg_temp.shots_session(ops[o], gen_random_uuid(), 'judged', n, i = 2,
        ARRAY(SELECT x FROM unnest(others) x WHERE x <> viewer LIMIT 2), 1,
        base + make_interval(days => 36 + i, hours => o));
    END LOOP;
  END LOOP;

  -- The viewer follows three operators (accepted where follow requests exist).
  INSERT INTO public.follows (follower_id, followee_id) SELECT viewer, x FROM unnest(ops[1:3]) x
  ON CONFLICT DO NOTHING;
  INSERT INTO public.follows (follower_id, followee_id) VALUES (ops[4], viewer) ON CONFLICT DO NOTHING;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'follows' AND column_name = 'status') THEN
    EXECUTE $q$UPDATE public.follows SET status = 'accepted', accepted_at = '2026-11-02T09:00:00Z'
             $q$;
  END IF;
END $$;

