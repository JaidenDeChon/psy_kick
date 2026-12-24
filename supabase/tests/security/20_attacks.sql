-- Every statement here is an attack seen working in the 2026-12-22 audit (or a
-- close variant). Each must FAIL. Run with: supabase/tests/security/run.sh
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
\pset tuples_only on
\pset format unaligned

CREATE OR REPLACE FUNCTION pg_temp.must_fail(label text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'ok   %  (%)', label, sqlerrm;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL % — the statement succeeded', label;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.must_pass(label text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE WARNING 'ok   %', label;
END $$;

-- ── As the session owner (alice), straight to PostgREST with her own token ──
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000001';
SELECT pg_temp.must_fail('A1  owner reads sealed target before lock', $$SELECT target_id FROM public.sessions$$);
SELECT pg_temp.must_fail('A1b owner reads is_target before lock', $$SELECT is_target FROM public.session_candidates$$);
SELECT pg_temp.must_fail('A3  owner moves the target after lock', $$UPDATE public.session_candidates SET is_target = NOT is_target$$);
SELECT pg_temp.must_fail('A3b owner rewrites sessions.target_id', $$UPDATE public.sessions SET target_id = '10000000-0000-0000-0000-000000000007'$$);
SELECT pg_temp.must_fail('A6  owner inserts a self hit', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '{}', true)$$);
SELECT pg_temp.must_fail('A7  owner edits status and timestamps', $$UPDATE public.sessions SET status = 'revealed', judged_at = now(), revealed_at = now()$$);
SELECT pg_temp.must_fail('A8  owner adds a candidate', $$INSERT INTO public.session_candidates(session_id, image_id, is_target, slot) VALUES ('5e000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', true, 5)$$);
SELECT pg_temp.must_fail('A8b owner inserts a pre-locked session with a chosen target', $$INSERT INTO public.sessions(user_id, target_id, reference_number, status, locked_at) VALUES ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'x', 'locked', now())$$);
SELECT pg_temp.must_fail('A15 owner stores a huge sketch directly', $$UPDATE public.session_perceptions SET sketch = '[]'$$);
SELECT pg_temp.must_fail('A16 owner sets a handle directly', $$UPDATE public.profiles SET handle = 'admin'$$);
SELECT pg_temp.must_fail('A12 owner reads leaderboard view', $$SELECT * FROM public.leaderboard_stats$$);
SELECT pg_temp.must_fail('A12b owner calls review_queue', $$SELECT * FROM public.review_queue('a0000000-0000-0000-0000-000000000001')$$);
SELECT pg_temp.must_fail('A12c owner calls email_by_identity', $$SELECT public.email_by_identity('bob')$$);
SELECT pg_temp.must_fail('A18 owner calls auth_throttle_hit', $$SELECT public.auth_throttle_hit('x', 1, 60)$$);
ROLLBACK;

-- ── As another confirmed user (bob) ──
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'b0000000-0000-0000-0000-000000000002';
SELECT pg_temp.must_fail('A4  forged crowd hit on a locked session', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '{}', true)$$);
SELECT pg_temp.must_fail('A5  forged crowd hit on an unlocked session', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '{}', true)$$);
SELECT pg_temp.must_fail('A9  cross-user read of perceptions', $$SELECT * FROM public.session_perceptions$$);
SELECT pg_temp.must_fail('A10 cross-user write of perceptions', $$UPDATE public.session_perceptions SET gestalt_tags = '{pwn}'$$);
SELECT pg_temp.must_fail('A17 follow insert', $$INSERT INTO public.follows(follower_id, followee_id) VALUES ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001')$$);
SELECT pg_temp.must_fail('A17b reports read', $$SELECT * FROM public.reports$$);
ROLLBACK;

-- ── As an anonymous visitor (carol) and with no token at all ──
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000003';
SELECT pg_temp.must_fail('A2  anonymous user reads the target pool', $$SELECT storage_path FROM public.targets$$);
ROLLBACK;
BEGIN; SET LOCAL ROLE anon;
SELECT pg_temp.must_fail('A11 no-token read of targets', $$SELECT * FROM public.targets$$);
SELECT pg_temp.must_fail('A13 verified-account oracle', $$SELECT public.is_cloud_verified('a0000000-0000-0000-0000-000000000001')$$);
SELECT pg_temp.must_fail('A19 call the dashboard''s rls_auto_enable over RPC', $$SELECT public.rls_auto_enable()$$);
ROLLBACK;

-- ── Integrity rules that hold even for the service role (server bugs) ──
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_temp.must_fail('I1  service role moves the target', $$UPDATE public.session_candidates SET is_target = NOT is_target WHERE session_id = '5e000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.must_fail('I2  service role rewrites target_id', $$UPDATE public.sessions SET target_id = '10000000-0000-0000-0000-000000000007' WHERE id = '5e000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.must_fail('I3  reveal before judge', $$UPDATE public.sessions SET revealed_at = now() WHERE id = '5e000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.must_fail('I4  judge an unlocked session', $$UPDATE public.sessions SET judged_at = now() WHERE id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_fail('I5  move locked_at', $$UPDATE public.sessions SET locked_at = now() - interval '1 day' WHERE id = '5e000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.must_fail('I6  judgement on an unlocked session', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '{"ca000000-0000-0000-0000-000000000001":1,"ca000000-0000-0000-0000-000000000002":2,"ca000000-0000-0000-0000-000000000003":3,"ca000000-0000-0000-0000-000000000004":4}', true)$$);
SELECT pg_temp.must_fail('I7  hit that contradicts the ranking', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '{"cb000000-0000-0000-0000-000000000001":4,"cb000000-0000-0000-0000-000000000002":1,"cb000000-0000-0000-0000-000000000003":2,"cb000000-0000-0000-0000-000000000004":3}', true)$$);
SELECT pg_temp.must_fail('I8  ranking with another session''s candidate', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '{"ca000000-0000-0000-0000-000000000001":1,"cb000000-0000-0000-0000-000000000002":2,"cb000000-0000-0000-0000-000000000003":3,"cb000000-0000-0000-0000-000000000004":4}', false)$$);
SELECT pg_temp.must_fail('I9  ranking with a tie', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '{"cb000000-0000-0000-0000-000000000001":1,"cb000000-0000-0000-0000-000000000002":1,"cb000000-0000-0000-0000-000000000003":3,"cb000000-0000-0000-0000-000000000004":4}', true)$$);
SELECT pg_temp.must_fail('I10 add a candidate to a locked session', $$INSERT INTO public.session_candidates(session_id, image_id, is_target, slot) VALUES ('5e000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', false, 4)$$);
SELECT pg_temp.must_fail('I11 18 MB sketch', $$UPDATE public.session_perceptions SET sketch = (SELECT jsonb_agg(jsonb_build_object('points', jsonb_build_array(i, i))) FROM generate_series(1, 300000) i) WHERE session_id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_fail('I12 sensory as an array', $$UPDATE public.session_perceptions SET sensory = '[]' WHERE session_id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_fail('I13 20k-character notes', $$UPDATE public.sessions SET notes = repeat('x', 20000) WHERE id = '5e000000-0000-0000-0000-000000000001'$$);
ROLLBACK;

-- ── The real server flow still works (service role) ──
BEGIN; SET LOCAL ROLE service_role;
SELECT pg_temp.must_pass('P1  save impressions while capturing', $$UPDATE public.session_perceptions SET gestalt_tags = '{land}', sketch = '[{"mode":"pen","width":2.5,"points":[[0.1,0.2],[0.3,0.4]]}]' WHERE session_id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_pass('P2  lock', $$UPDATE public.sessions SET locked_at = now(), status = 'locked' WHERE id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_pass('P3  self-judge (hit)', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"ca000000-0000-0000-0000-000000000001":1,"ca000000-0000-0000-0000-000000000002":2,"ca000000-0000-0000-0000-000000000003":3,"ca000000-0000-0000-0000-000000000004":4}', true)$$);
SELECT pg_temp.must_pass('P4  record judged ranks', $$UPDATE public.session_candidates SET judged_rank = slot WHERE session_id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_pass('P5  mark judged', $$UPDATE public.sessions SET judged_at = now(), status = 'judged' WHERE id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_pass('P6  reveal', $$UPDATE public.sessions SET revealed_at = now(), status = 'revealed' WHERE id = '5e000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_pass('P7  crowd judgement (miss)', $$INSERT INTO public.judgements(session_id, judger_id, ranking, hit) VALUES ('5e000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '{"cb000000-0000-0000-0000-000000000001":2,"cb000000-0000-0000-0000-000000000002":1,"cb000000-0000-0000-0000-000000000003":3,"cb000000-0000-0000-0000-000000000004":4}', false)$$);
SELECT pg_temp.must_pass('P8  opt out of public scoring', $$UPDATE public.sessions SET allow_public_scoring = false WHERE id = '5e000000-0000-0000-0000-000000000002'$$);
DO $t$ BEGIN
  IF NOT public.auth_throttle_hit('t', 2, 60) OR NOT public.auth_throttle_hit('t', 2, 60) OR public.auth_throttle_hit('t', 2, 60) THEN
    RAISE EXCEPTION 'FAIL P9 throttle did not block the third attempt';
  END IF;
  RAISE WARNING 'ok   P9  throttle allows two attempts then blocks the third';
END $t$;
SELECT pg_temp.must_pass('P10 cancel (delete) a session cascades', $$DELETE FROM public.sessions WHERE id = '5e000000-0000-0000-0000-000000000002'$$);
ROLLBACK;

-- ── Private accounts (migration 009) ──
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'b0000000-0000-0000-0000-000000000002';
SELECT pg_temp.must_fail('A20 client calls can_view_results', $$SELECT public.can_view_results('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001')$$);
SELECT pg_temp.must_fail('A21 client accepts its own follow request', $$UPDATE public.follows SET status = 'accepted'$$);
SELECT pg_temp.must_fail('A22 client reads or removes blocks', $$DELETE FROM public.blocks$$);
ROLLBACK;
BEGIN; SET LOCAL ROLE service_role;
INSERT INTO public.follows(follower_id, followee_id) VALUES ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001');
SELECT pg_temp.must_fail('I14 accepted without accepted_at', $$UPDATE public.follows SET status = 'accepted' WHERE followee_id = 'a0000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_fail('I15 unknown follow status', $$UPDATE public.follows SET status = 'blocked' WHERE followee_id = 'a0000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.must_fail('I16 block yourself', $$INSERT INTO public.blocks(blocker_id, blocked_id) VALUES ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001')$$);
DO $t$ BEGIN
  -- new profiles start private
  IF NOT (SELECT is_private FROM public.profiles WHERE id = 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P13 profiles do not default to private';
  END IF;
  IF public.can_view_results('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P14 a pending follower can see a private account';
  END IF;
  IF NOT public.can_view_results('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P15 owner cannot see their own results';
  END IF;
  UPDATE public.follows SET status = 'accepted', accepted_at = now() WHERE followee_id = 'a0000000-0000-0000-0000-000000000001';
  IF NOT public.can_view_results('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P16 an approved follower cannot see a private account';
  END IF;
  IF public.can_view_results('d0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P17 a stranger can see a private account';
  END IF;
  UPDATE public.profiles SET is_private = false WHERE id = 'a0000000-0000-0000-0000-000000000001';
  IF NOT public.can_view_results('d0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P18 a public account is hidden';
  END IF;
  -- a block beats both public and an accepted follow
  INSERT INTO public.blocks(blocker_id, blocked_id) VALUES ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002');
  IF public.can_view_results('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P19 a blocked user can still see results';
  END IF;
  IF NOT public.can_view_results('d0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'FAIL P20 a block hides the account from everyone';
  END IF;
  RAISE WARNING 'ok   P13–P18 private by default; only the owner and approved followers see a private account; public is open; P19–P20 a block hides results from the blocked user only';
END $t$;
ROLLBACK;

-- The auto-RLS event trigger still works after its RPC access was closed.
BEGIN;
CREATE TABLE public.p11_new_table (id int);
DO $t$ BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.p11_new_table'::regclass) THEN
    RAISE EXCEPTION 'FAIL P11 a new public table did not get RLS';
  END IF;
  IF has_table_privilege('anon', 'public.p11_new_table', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL P12 a new public table is readable by anon';
  END IF;
  RAISE WARNING 'ok   P11 new tables still get RLS automatically; P12 and no client grant';
END $t$;
ROLLBACK;

\echo 'security tests: all passed'
