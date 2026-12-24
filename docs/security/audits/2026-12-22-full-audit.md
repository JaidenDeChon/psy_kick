# Security audit · psy_kick · 2026-12-22

Full review of the app, the Supabase project (`psy_kick`), and the GitHub repository, against [the security standard](../security-standard.md) written alongside it. Format follows the PR-audit protocol's summary (JaidenDeChon/PR-audits-and-workflows).

**Verdict: 4 blockers and 10 should-fix items found; 14 are fixed in this PR (code, migration 008, dependency upgrade), plus guest usernames. 5 items need the owner's settings or decision.**

## How it was tested

- Read every server route, migration, composable and the session pages.
- Read the live database's policies, grants, functions, buckets and migration history (read-only queries). Live policies and grants matched the repo; production also had a migration (`20260626000007_more_categories`) that was never committed. It is restored to the repo in this PR.
- **Exploitation:** rebuilt the schema from the migrations on a local Postgres with a small stand-in for Supabase's `auth` schema and roles, then attacked it as an anonymous visitor, as a session owner and as a second confirmed user, the way PostgREST would run their requests. 9 of 17 attacks worked before the fix and none after. The attacks are now a test suite (`supabase/tests/security/`, run in CI).
- Nothing was written to the production database or sent to the live site. The live site couldn't be reached from the test environment, so HTTP-level attacks on the deployed API were checked by reading the code only.

## Findings

| # | Level | Finding | Where | Status |
|---|---|---|---|---|
| 1 | Blocker | Any signed-in user, anonymous ones included, could call Supabase's REST API directly with their own token: read their session's sealed target before capturing (`sessions.target_id`, `is_target`, the target's path and caption), and read the whole 1,850-image pool | `supabase/migrations/20260623000002_rls.sql` (`sessions_own_read`, `candidates_own_read`, `targets_authenticated_read`) | Fixed: migration 008 removes all client grants and policies (§2) |
| 2 | Blocker | Owners could rewrite the answer key after locking: swap `is_target` to the candidate their sketch matches, change `target_id`, add candidates, or insert a ready-locked session with a target they chose. Crowd judges would then score a "hit" | `…_rls.sql` (`candidates_own_update`, `candidates_own_insert`, `sessions_own_update`, `sessions_own_insert`) | Fixed: grants removed, and triggers seal target and candidates even for the service role (§3.3) |
| 3 | Blocker | Any confirmed user could insert `judgements` rows directly with `hit = true` on any session, even unlocked ones or ones not in their queue. A few accounts could put anyone on the leaderboard. Owners could also add self-hits | `…_rls.sql` `judgements_own_insert`, `…_social.sql` `judgements_crowd_requires_verified` | Fixed: grants removed; trigger requires a locked session, a ranking of exactly that session's candidates, and `hit` matching the ranking |
| 4 | Blocker | `POST /api/session/:id/judge` wrote `judged_rank` for whatever candidate ids the body named, as the service role, so any user could overwrite ranks on anyone's sessions | `server/api/session/[id]/judge.post.ts` | Fixed: `parseRanking` against this session's candidates; update also scoped by `session_id` |
| 5 | Should fix | Reveal only required lock, so an owner could reveal, then judge with the answer in hand (a guaranteed self-hit, shown to followers in the activity feed) | `server/api/session/[id]/reveal.post.ts` | Fixed: reveal requires judge, in the route and in `sessions_integrity` |
| 6 | Should fix | An owner could cancel a session after seeing their self-score, keeping only hits; cancelling also deleted other people's crowd votes on it | `server/api/session/[id]/cancel.post.ts` | Fixed: cancel refused once judged; the sessions list hides the button for those |
| 7 | Should fix | **Capture form:** `impressions` stored the request body as is. No tag vocabulary, no field whitelist, no length or size limits (an 18 MB sketch was accepted). Perceptions are drawn in other people's browsers during crowd judging | `server/api/session/[id]/impressions.patch.ts` | Fixed: `parsePerceptions`/`parseAol`/`parseNotes` (§4.2), DB CHECK backstops, `maxlength` on the form, lock stops if the final save fails |
| 8 | Should fix | The result page took the newest judgement on the session from any judge, so a crowd vote could show as the owner's own result | `server/api/session/[id]/result.get.ts` | Fixed: filtered to the owner's own judgement |
| 9 | Should fix | Sign-in and reset had no throttle. All attempts reach Supabase Auth from Netlify's IPs, so Auth's per-IP limit can't separate attackers from users | `server/api/auth/login.post.ts`, `reset.post.ts` | Fixed: `throttleAuth` + `auth_throttle` table (fails open until migration 008 is applied) |
| 10 | Should fix | Reset accepted any `redirectTo` from the client; only Supabase's allow-list stood between a reset link and another site | `server/api/auth/reset.post.ts` | Fixed: `safeResetRedirect` keeps only this origin's `/auth/reset` |
| 11 | Should fix | Database and Auth error text (table, constraint and column names) was returned to the browser in 500s across 14 routes | `server/api/**` | Fixed: `internalError()` logs and returns a generic message |
| 12 | Should fix | No security headers on the site; API responses (which include session tokens from sign-in) had no `Cache-Control` | `nuxt.config.ts` | Fixed: HSTS, nosniff, frame-deny, referrer and permissions policies, `no-store` on `/api/**`, CSP in report-only mode |
| 13 | Should fix | Repo hygiene: public repo with no CI, no Dependabot config, no `SECURITY.md`, a production migration missing from the repo | repo | Fixed: CI (build, unit tests, DB attack tests), Dependabot, `SECURITY.md`, migration 7 restored |
| 14 | Consider | `follow` matched usernames with ILIKE unescaped, so `_` and `%` worked as wildcards | `server/api/network/follow.post.ts` | Fixed |
| 15 | Consider | `is_cloud_verified` and the trigger functions were executable over the REST API by `anon`; trigger functions had a mutable `search_path` (Supabase advisor) | migrations 003, 006 | Fixed in migration 008 |
| 16 | Should fix | `bun audit`: 137 advisories (8 critical, 70 high). Nearly all were dev or build tooling (Nuxt devtools, Vite dev server, tar, simple-git, shell-quote); a few reached the runtime (Vue SSR, devalue, seroval) | `bun.lock` | Fixed (owner's yes, Dec 22): `bun update` within existing ranges (Nuxt 4.7.1, Vue 3.5.48, @nuxt/ui 4.13.3, supabase-js 2.121.0). 25 left, none critical, all build-time only: `tar` (held below v8 by `@mapbox/node-pre-gyp`), `minimatch` via `archiver`, `esbuild` dev server on Windows |
| 17 | Should fix | GitHub settings: no ruleset or branch protection on `main`, private vulnerability reporting off; secret scanning and Dependabot alerts couldn't be read (not visible to this integration) | repo settings | **Open: owner only (§8)** |
| 18 | Should fix | Supabase Auth: leaked-password protection off, too few MFA options (advisor); redirect allow-list not visible from here | Supabase dashboard | **Open: owner only (§9)** |
| 19 | Consider | `public.rls_auto_enable()` (made by the dashboard, not a migration) is executable by `anon`/`authenticated`. It is an event-trigger function, so calling it over RPC errors, but it should be closed | Supabase | **Fixed:** migration 008 revokes client execute when the function exists; the event trigger keeps working (tests A19, P11, P12) |
| 20 | Consider | Anyone could claim a username from an anonymous account (`reserve-username`), and 82 of 88 profiles are anonymous | `server/api/auth/reserve-username.post.ts` | Fixed (owner's decision, Dec 22): guests can't hold a chosen username. Sign-up checks availability, and the name is claimed only after the email is confirmed. Existing data: all 82 guest profiles have generated placeholders and none holds a chosen name, so nothing is released |
| 22 | Consider | Following someone showed you their hits and misses without their consent | product | Fixed (migration 009): accounts are private or public, private by default, chosen on the sign-up form and in settings. A follow to a private account is a request the owner approves; private accounts stay off the public leaderboard |
| 21 | Consider | Password minimum is 6 in Supabase, the UI and `profile/password`; the standard asks for 8 | Supabase + UI | **Open: owner's call** |

Held up under attack (no change needed): cross-user reads and writes between two accounts, the leaderboard and crowd views, `review_queue` and `email_by_identity` (service-role only), perception writes after lock, the private `targets` bucket (no storage policies, signed URLs only), username→email privacy, enumeration-safe reset, token verification with `auth.getUser()`, no `v-html` with user data, no secrets in the repo or its history (`.env.example` holds only Supabase's public local-demo keys).

## The form after reviewing

The capture form (`pages/session/[id]/capture.vue`, saved by `PATCH /api/session/:id/impressions`) writes to `session_perceptions` (gestalt tags, sensory fields, dimensional tags, ideogram, sketch), `session_aol.entries` and `sessions.notes`. Before this PR the route did check ownership and the lock, but trusted the body's shape and size, and the database let the owner write those tables directly too (finding 1). The ranking forms (`judge.vue` → `session/judge`, `review_others.vue` → `review/submit`) write `judgements` and `session_candidates.judged_rank`; see findings 3 and 4. After this PR: one user can't read or write another's session through any path tested, and every field is validated on the server with the limits in standard §4.2.

## Overlaps with the design and accessibility audits

- `pages/sessions.vue`: the cancel button no longer shows on sessions that are already self-scored. Visible change; wording or a hint there is the design channel's call.
- `capture.vue`: `maxlength` on the sensory inputs (200), AOL (5,000) and notes (5,000) with no visible counter, and a browser `alert()` when the final save fails at lock. A counter and an inline error would be better UX and a11y; left to those channels.
- The capture form's density (the reason it was flagged) is a design and accessibility question; nothing here changes its layout.

## Not checked

Live HTTP headers and the deployed API (not reachable from the test environment), Netlify environment variables and deploy settings, Supabase Auth settings beyond what the advisor reports, GitHub secret scanning, Dependabot alert status, Actions settings and collaborators (not readable through this integration), and the live CSP's report-only console output.

Standard: [docs/security/security-standard.md](../security-standard.md)
