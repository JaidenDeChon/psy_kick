-- Stand-in data for the UI screenshots check. Never run against production.
--
-- The check starts a throwaway local Supabase on the runner (all migrations plus
-- supabase/seed.sql), then runs this file. It adds two made-up, confirmed
-- accounts with finished sessions, so the signed-in pages show real-looking
-- content. Everything is fixed (ids, dates, scores) so the before and after
-- builds see exactly the same data.
--
-- Sign-in for the screenshots: shots@example.com / shots-password-1

DO $$
DECLARE
  demo  constant uuid := '00000000-0000-4000-8000-0000000000a1';
  peer  constant uuid := '00000000-0000-4000-8000-0000000000b2';
  cats  constant text[] := ARRAY['land', 'water', 'structure', 'motion', 'life', 'energy'];
  t     uuid[];
  owner uuid;
  sid   uuid;
  day   timestamptz;
  tgt   int;
  rank  int;
  n     int;
BEGIN
  -- ─── accounts ─────────────────────────────────────────────────────────────
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  SELECT '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
         u.email, extensions.crypt('shots-password-1', extensions.gen_salt('bf')),
         '2026-11-01T09:00:00Z', '{"provider":"email","providers":["email"]}', '{}',
         '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z', '', '', '', ''
  FROM (VALUES (demo, 'shots@example.com'), (peer, 'peer@example.com')) AS u(id, email);

  INSERT INTO auth.identities (
    id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  SELECT gen_random_uuid(), u.id::text, u.id,
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
         'email', '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z', '2026-11-01T09:00:00Z'
  FROM auth.users u WHERE u.id IN (demo, peer);

  INSERT INTO profiles (id, handle, created_at) VALUES
    (demo, 'operator_demo', '2026-11-01T09:00:00Z'),
    (peer, 'peer_viewer',   '2026-11-01T09:00:00Z');

  INSERT INTO follows (follower_id, followee_id, created_at)
  VALUES (demo, peer, '2026-11-02T09:00:00Z');

  -- One target id per category, in a fixed order.
  SELECT array_agg(id ORDER BY array_position(cats, category::text)) INTO t
  FROM (SELECT DISTINCT ON (category) id, category FROM targets ORDER BY category, created_at, id) x;

  -- ─── finished sessions ──────────────────────────────────────────────────────
  -- 12 for the demo account (its history and stats), 4 for the peer (the demo
  -- account's review queue). Each has the target plus 3 decoys, a self-judgement
  -- and a reveal.
  FOR n IN 1..16 LOOP
    owner := CASE WHEN n <= 12 THEN demo ELSE peer END;
    sid   := ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid;
    day   := '2026-11-30T15:00:00Z'::timestamptz + (n * interval '1 day');
    tgt   := ((n * 5) % 6) + 1;          -- which category is the target
    rank  := ((n * 7) % 4) + 1;          -- where the owner ranked it (1 = hit)

    -- Insert while still capturing (the lock triggers refuse impressions on a
    -- locked session), then lock, judge and reveal it below.
    INSERT INTO sessions (id, user_id, target_id, reference_number, status, notes, created_at)
    VALUES (sid, owner, t[tgt], 'RV-' || lpad((4100 + n)::text, 4, '0'), 'capturing',
            'cool, layered, a low hum', day);

    INSERT INTO session_candidates (session_id, image_id, is_target, slot, judged_rank)
    SELECT sid, t[((tgt - 1 + k) % 6) + 1], k = 0, ((k + n) % 4) + 1,
           CASE WHEN k = 0 THEN rank ELSE ((rank + k - 1) % 4) + 1 END
    FROM generate_series(0, 3) AS k;

    INSERT INTO session_perceptions (session_id, gestalt_tags, sensory, dimensional_tags)
    VALUES (sid, ARRAY['natural', 'open'],
            '{"color": "blue-grey", "texture": "smooth", "temp": "cool", "sound": "low hum"}',
            ARRAY['wide', 'horizontal']);

    INSERT INTO session_aol (session_id, entries)
    VALUES (sid, '[{"text": "a harbour?", "at": "sketch"}]');

    INSERT INTO judgements (session_id, judger_id, ranking, hit, created_at)
    VALUES (sid, owner, '{}', rank = 1, day + interval '14 minutes');

    UPDATE sessions
    SET status = 'revealed', locked_at = day + interval '12 minutes',
        judged_at = day + interval '14 minutes', revealed_at = day + interval '15 minutes'
    WHERE id = sid;
  END LOOP;
END $$;
