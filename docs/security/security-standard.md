# psy_kick security standard

Version 1 · 2026-12-22 · applies to the app (Nuxt 4 on Netlify), the Supabase project, and this GitHub repository.

This is the rule book the PR security audit (`/pr-audits:security-audit`) judges changes against. It writes down what the code already does where that is sound, and tightens it where the 2026-12-22 audit found holes. "Must" is a rule; "should" is a default you can break with a stated reason in the PR.

## 1. What we protect

psy_kick is a blind remote-viewing practice app. Its value rests on the **blind**: nobody may learn a session's target before the session is locked, and nobody may change the answer key after.

| Asset | Why it matters | Classification |
|---|---|---|
| A session's sealed target (`sessions.target_id`, `session_candidates.is_target`) | Knowing it before lock, or changing it after, fakes a hit | Secret until the owner reveals; then owner-only |
| Judgements (`judgements.hit`, `ranking`) | Feed personal stats, crowd scores and the public leaderboard | Integrity-critical |
| The target pool (`targets`, the private `targets` bucket) | The whole pool's paths and captions make targets guessable | Server-only |
| Perceptions, AOL, notes | The viewer's own record; perceptions are shown to crowd judges anonymously | Private to the owner, except perceptions shown blind to judges |
| Account email | Users sign in by username; email is never shown to anyone else | Private (PII) |
| Username (`profiles.handle`) | The only public identity | Public |
| Service-role key | Bypasses every database rule | Secret, server-only |

Never logged, never sent to analytics, never put in a URL or page title: passwords, session tokens, the service-role key, emails, and any target id before reveal.

## 2. Architecture rule: the browser only talks to Supabase Auth

- **Must:** browser code uses the Supabase client for **Auth only** (`supabase.auth.*`). Every table, view, function and storage read or write goes through a Nitro route in `server/api/**`.
- **Must:** server routes use `useServiceRoleClient()` and do their own checks (§3). `useUserClient()` is only for `getServerUser()`.
- **Must:** the `anon` and `authenticated` roles have **no** grants on `public` tables, views, sequences or functions (migration 008). RLS stays enabled on every table with no client policies, so a grant added by mistake still exposes nothing.
- **Must:** a new table, view or function in `public` ships with RLS enabled and no client grant. If a feature truly needs direct client access, the PR adds the narrowest column-level grant and policy, a test in `supabase/tests/security/`, and a line in §9's change log.
- **Must:** `SECURITY DEFINER` functions set `search_path`, check their inputs, and are granted to `service_role` only. Trigger functions set `search_path` too.

## 3. Access control in server routes

### 3.1 Identity
- **Must:** every route except `auth/login` and `auth/reset` starts with `getServerUser(event)`, which verifies the bearer token with Supabase (`auth.getUser()`), not by decoding it.
- **Must:** user ids come from the verified user, never from the body or query.

### 3.2 Ownership
- **Must:** every query on a user's data filters on `user_id = user.id` (or joins through a session that does), including the write that follows a read. Write as `.eq('id', x).eq('user_id', user.id)`, not `.eq('id', x)` alone.
- **Must:** ids from the request that point at child rows (candidate ids in a ranking, for example) are checked against the parent the caller owns before any write.

### 3.3 Session lifecycle (the blind)
The order is **begin → capture → lock → judge → reveal**, each step once.

| Rule | Enforced in |
|---|---|
| The target and the four candidates are chosen by the server and sealed at begin | `session/begin`, trigger `candidates_integrity`, `sessions_integrity` |
| No route returns `target_id`, `is_target` or a target image before reveal; the candidates route returns unlabelled signed URLs only after lock | routes |
| Perceptions, AOL and notes change only before lock | routes, `perceptions_lock_guard`, `aol_lock_guard`, `sessions_notes_lock_guard` |
| Judge needs lock; reveal needs judge; each timestamp is set once | `session/judge`, `session/reveal`, `sessions_integrity` |
| A session can be cancelled only until it is self-judged (otherwise misses could be thrown away) | `session/cancel` |
| `hit` is computed on the server from `is_target`, and the database re-checks it against the ranking | routes, `judgements_integrity` |

### 3.4 Crowd judging
- **Must:** only cloud + verified accounts judge others (`requireCloudVerified`). The server assigns the session (`review_queue`); the judge never picks it.
- **Must:** `review/submit` re-checks that the session is in this judge's queue, validates the ranking (§4), computes `hit` itself, and relies on `unique(session_id, judger_id)` for double submits.
- **Must:** the judging payload never includes the owner's identity, notes, AOL or `is_target`.
- **Should:** quorum (5) and qualifying minimum (20) stay in one place each; change the SQL view and the endpoint together.

## 4. Input validation

- **Must:** every route validates its body and route params with `server/utils/validation.ts` (wrapped in `validate()` from `server/utils/http.ts`) before touching the database. Until the project adopts a schema library (zod or valibot), add new parsers there, with tests in `tests/validation.test.ts`.
- **Must:** route params that are ids are parsed with `parseUuid`.

### 4.1 Ranking forms (`session/judge`, `review/submit`)
Exactly this session's four candidate ids, ranks 1, 2, 3 and 4 once each, integers only (`parseRanking`).

### 4.2 The capture form (`session/[id]/impressions`)
The form is autosaved; the server is the gate.

| Field | Rule | Server limit | Client |
|---|---|---|---|
| `gestalt_tags` | from the fixed list in `validation.ts` (`GESTALT_TAGS`), deduplicated | 6 values | toggles |
| `dimensional_tags` | from `DIMENSIONAL_TAGS`, deduplicated | 10 values | toggles |
| `sensory` | object with only `color, texture, temp, sound, smell, taste`, string values | 200 chars each | `maxlength=200` |
| `ideogram`, `sketch` | strokes `{ mode: pen\|erase, width ≤ 20, points: [x, y][] }`, finite numbers, clamped to −0.5…1.5 and rounded to 4 decimals | 400 strokes, 10,000 points per stroke, 50,000 points per field | canvas |
| `aol` | list of strings | 5,000 chars total | `maxlength=5000` |
| `notes` | string | 5,000 chars | `maxlength=5000` |

Database CHECK constraints (migration 008) are a looser backstop: sketch/ideogram ≤ 1 MB each, sensory ≤ 4 KB, AOL ≤ 40 KB, notes ≤ 10,000 chars, judgement ranking ≤ 1 KB.

- **Must:** when you change a client field's limit, change `LIMITS` in `validation.ts` and the table above in the same PR. The client limit must never be looser than the server's, because autosave errors are quiet until lock.
- **Must:** the capture page refuses to lock when the final save fails.

### 4.3 Output
- **Must:** user text is rendered with Vue interpolation. `v-html` only for constant markup defined in the same file (today: `leaderboard.vue` `eventText`, the how-this-works illustrations' `GESTALTS`), with a comment saying so.
- **Must:** no user-controlled value in `href`/`src` without a scheme check. Image `src` values come from signed URLs minted on the server.

## 5. Authentication

### 5.1 Accounts
- Visitors get an anonymous Supabase account on first API use; upgrading (email + password, or Google link) keeps the same uid.
- Social features need a cloud + verified account (`isCloudVerified` / `public.is_cloud_verified`, which must agree).
- **Must:** guests (anonymous accounts) never hold a chosen username. A guest's profile gets a generated placeholder (`generateHandle()`) that is never shown. Sign-up only checks availability (`auth/username-available`) and carries the chosen name in the sign-up's user metadata; `profile/ensure` claims it once the email is confirmed, and only while the handle is still a placeholder. If someone else confirmed the name first, the placeholder stays and the user picks another in settings.
- **Must:** usernames match `^[A-Za-z0-9_]{3,20}$`, are unique case-insensitively, and are written only by `profile/ensure` and `profile/username` (signed-up accounts only).
- **Must:** username → email resolution happens only on the server (`email_by_identity`, service role). No route returns another user's email.

### 5.1a Private and public accounts
- **Must:** `profiles.is_private` defaults to true. The sign-up form offers the choice (on by default) and settings can change it (`profile/privacy`).
- **Must:** whether someone may see another account's hits, misses or released sessions is decided by `public.can_view_results(viewer, owner)` and its rule only: yourself, a public account, or an **accepted** follower. Routes that show another user's results (`network/activity`, and any new one) read accepted follows only.
- **Must:** a follow to a private account is stored as `pending` and only the followed account can accept or decline it (`network/requests`, followee taken from the session, never the body). Re-following never changes an existing edge's status. Going public accepts pending requests; going private keeps existing followers.
- **Must:** private accounts don't appear in public leaderboard standings; the owner still sees their own row.
- **Must:** a block (`public.blocks`, written only by `network/block` as the session user) means the blocked user can't follow, request to follow or see the blocker's results (`can_view_results` checks it first), and the blocker drops out of the blocked user's leaderboard. Blocking deletes follows between the two in both directions; a follow attempt by someone you blocked gets a plain "user not found". Owners can remove a follower (`network/followers`) and unblock in settings (`network/blocks`). Remove and block each open a warn confirm that says what happens before anything is sent, and a failure shows in that dialog in the error-text colour.
- Accounts that existed before migration 009 became private; their existing followers stayed approved, and each signed-up account sees a one-time notice saying so (`profiles.privacy_notice_pending`, dismissed through `profile/privacy-notice` or by changing the setting).

### 5.2 Sign-in
- **Must:** `auth/login` returns one generic 401 for every failure (no account enumeration).
- **Must:** sign-in and reset are throttled per hashed identity and per client IP (`throttleAuth`, table `auth_throttle`): login 10 per identity and 30 per IP per 15 minutes; reset 3 and 10. Because the server signs in on the user's behalf, Supabase Auth's own per-IP limits only ever see Netlify.
- **Must:** password changes for accounts that have a password re-verify the current one (`verifyPassword`).
- **Must:** new passwords are at least 8 characters (`LIMITS.passwordMin`, `PASSWORD_MIN` in `useAuth`, the sign-up, settings and reset forms, `profile/password`, and Supabase Auth's own minimum). Sign-in still accepts older, shorter passwords; Supabase checks the length only when a password is set. Change them together, the app first.
- **Must:** an account with a verified authenticator app (TOTP) is served only at assurance level `aal2`. `getServerUser` refuses an `aal1` token for such an account with 401 `mfa_required` (`server/utils/mfa.ts`), and the app then asks for the code (`MfaChallengeDialog`, which can't be dismissed, only completed or signed out of). This covers password, Google and recovery-link sessions alike.
- **Must:** setup and removal of the authenticator app go through Supabase Auth's MFA API from the browser. Removal needs an `aal2` session (Supabase enforces it) and a warn confirm. An unfinished setup is cleared before a new one starts. Losing the app means the owner removes the factor in the Supabase dashboard (Authentication, Users); recovery codes are a follow-up once Supabase's recovery-codes feature is out of experimental.

### 5.3 Reset and redirects
- **Must:** reset always answers `{ ok: true }`, whether or not the account exists.
- **Must:** the reset link's `redirectTo` is this site's own `/auth/reset` only (`safeResetRedirect`). OAuth and email-confirm redirects go to `/auth/confirm` on the current origin.
- **Must:** Supabase Auth's redirect allow-list contains only the production origin's `/auth/confirm` and `/auth/reset`, and the local dev origin. No wildcards on other domains.

## 6. Transport, headers and caching

Set in `nuxt.config.ts` `routeRules`:
- **Must:** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`.
- **Must:** `/api/**` responses carry `Cache-Control: no-store`.
- **Should:** the CSP is report-only today (`default-src 'self'`, images and connections to `*.supabase.co`). Enforce it once the deploy preview's console shows no `[Report Only]` violations. Don't add a source to it without saying why in the PR.
- Auth uses bearer tokens in headers, not cookies, so CSRF tokens aren't needed. If that ever changes to cookies, add `SameSite=Lax`, `Secure`, `HttpOnly` and CSRF protection on state changes.

## 7. Secrets and configuration

- **Must:** the service-role key lives only in Netlify's environment as `NUXT_SUPABASE_SERVICE_KEY` (server runtime config). Nothing secret uses a `NUXT_PUBLIC_` name.
- **Must:** no secret in the repo, including history. `.env.example` holds only the public Supabase CLI demo keys (issuer `supabase-demo`), which work only against a local stack.
- **Must:** `.env`, `.env.local`, `.env.*.local` stay ignored. Seed scripts read keys from the environment.
- **Must:** server errors are logged with `internalError()` and returned as a generic 500. Database or Auth error text never reaches the client.
- **Must:** migrations in `supabase/migrations/` match production's migration history. A change applied in the dashboard is committed in the same week.

## 8. Dependencies, CI and the repository

- **Must:** one package manager, Bun, with `bun.lock` committed and `bun install --frozen-lockfile` in CI and on Netlify.
- **Must:** CI (`.github/workflows/ci.yml`) runs on every PR: install, unit tests, build, and the database security tests (`supabase/tests/security/run.sh`), which replay every attack from the audit against a throwaway Postgres.
- **Must:** workflows declare `permissions:` at the top (read-only by default), check out with `persist-credentials: false`, never use `pull_request_target` with PR code, and pass untrusted event text through `env:`.
- **Must:** third-party actions are pinned to a full commit SHA; first-party `actions/*` may use a major tag.
- **Should:** `bun audit` shows no critical or high advisory in packages that run in production (the server bundle and the browser). Dev-only tooling advisories are fixed in the next dependency PR.
- **Must:** a PR that changes anything on screen, security fixes included, carries a before and an after screenshot of each change, committed under `docs/<area>/audits/screenshots/<date>/` as `<what>-before.png` and `<what>-after.png` and listed in the PR description. A change that can't be pictured (a limit, a hidden state, motion) gets a row that says why and what it would take to capture it.
- **Must (settings, owner only):** a ruleset on `main` requiring a PR and the `build` and `db-security` checks, blocking force-pushes and deletion; secret scanning with push protection; Dependabot alerts and security updates; private vulnerability reporting (`SECURITY.md` points to it).

## 9. Supabase project settings (owner only)

- Leaked-password protection on (Pro plan and above); MFA with TOTP enabled, which the app's two_factor card in settings uses; minimum password length 8, set after the app's own minimum is live.
- Anonymous sign-ins stay on (the app needs them), with Supabase's CAPTCHA or rate limits for anonymous sign-ins considered if abuse appears.
- Redirect allow-list as in §5.3. Email confirmation required for email/password sign-ups.
- The `targets` bucket stays private with no storage policies; images are only served as short-lived signed URLs (5 minutes for judging, 1 hour for history thumbnails).
- Security Advisor shows no ERROR-level finding. `rls_auto_enable` (created by the dashboard, not by a migration) keeps its event trigger but is not executable by `anon`/`authenticated`; migration 008 revokes it.

### Change log
- 2026-12-22 v1: written with the full audit (`docs/security/audits/2026-12-22-full-audit.md`).
- 2026-12-22 v1.1: §8 requires before and after screenshots for every on-screen change.
- 2026-12-22 v1.2: §5.2 adds two-factor sign-in (TOTP, enforced server-side) and raises the password minimum to 8.
