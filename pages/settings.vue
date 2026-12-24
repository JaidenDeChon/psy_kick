<template>
  <section class="settings-screen">
    <ScreenHeader eyebrow="account" title="my_profile" />

    <div v-if="loading" class="loading" role="status">loading_</div>

    <div v-else class="cards">
      <!-- ── identity ──────────────────────────────────────────────────────── -->
      <form class="card" @submit.prevent="saveUsername">
        <div class="card-head">
          <h2 class="card-title">identity</h2>
          <p class="card-desc">
            Your public username — the only thing other operators see. Your email stays private.
          </p>
        </div>

        <div class="card-body">
          <div class="field">
            <label class="psy-field-label" for="set-username">username</label>
            <input
              id="set-username"
              name="username"
              v-model.trim="username"
              class="input"
              type="text"
              autocomplete="username"
              pattern="[A-Za-z0-9_]+"
              minlength="3"
              maxlength="20"
              title="3 to 20 characters: letters, numbers and underscores"
              aria-describedby="set-username-hint"
              :disabled="savingName"
              required
            >
            <p id="set-username-hint" class="hint">3–20 characters · letters, numbers, underscores</p>
          </div>

          <div v-if="email" class="field">
            <label class="psy-field-label" for="set-email">email · private</label>
            <input id="set-email" class="input" type="email" :value="email" disabled>
          </div>
        </div>

        <div class="card-foot">
          <!-- Live region stays mounted so the result is announced (WCAG 4.1.3). -->
          <div class="msg-region" role="status">
            <p v-if="nameMsg" class="msg" :class="nameOk ? 'msg--ok' : 'msg--err'">{{ nameMsg }}</p>
          </div>
          <UButton class="settings-submit" type="submit" size="lg" :loading="savingName" :disabled="!nameChanged">
            update_username →
          </UButton>
        </div>
      </form>

      <!-- ── privacy ───────────────────────────────────────────────────────── -->
      <form class="card" @submit.prevent="savePrivacy">
        <div class="card-head">
          <h2 class="card-title">privacy</h2>
          <p class="card-desc">
            Private: only followers you approve see your hits, misses and released sessions,
            and you stay off the public leaderboard. Public: anyone who follows you sees them.
          </p>
        </div>

        <div class="card-body">
          <div class="field">
            <div class="switch-row">
              <label class="psy-field-label" for="set-private">private account</label>
              <USwitch id="set-private" v-model="isPrivate" aria-describedby="set-private-hint" :disabled="savingPrivacy" />
            </div>
            <p id="set-private-hint" class="psy-field-hint">{{ isPrivate ? 'on: only followers you approve see your results, and you stay off the public leaderboard' : 'off: anyone who follows you sees your results, and you appear on the public leaderboard once you qualify' }}</p>
          </div>
        </div>

        <div class="card-foot">
          <div class="msg-region" role="status">
            <p v-if="privacyMsg" class="msg" :class="privacyOk ? 'msg--ok' : 'msg--err'">{{ privacyMsg }}</p>
          </div>
          <UButton class="settings-submit" type="submit" size="lg" :loading="savingPrivacy" :disabled="!privacyChanged">
            update_privacy →
          </UButton>
        </div>
      </form>

      <!-- ── blocked users ─────────────────────────────────────────────────── -->
      <section class="card" aria-labelledby="blocked-title">
        <div class="card-head">
          <h2 id="blocked-title" class="card-title">blocked_users</h2>
          <p class="card-desc">
            Blocked users can't follow you, send you a follow request or see your results.
            Block someone from the follower menu on the network page.
          </p>
        </div>

        <div class="card-body">
          <p v-if="!blocked.length" class="hint">You haven't blocked anyone.</p>
          <ul v-else class="blocked-list">
            <li v-for="b in blocked" :key="b.user_id" class="blocked-row">
              <span class="blocked-name">{{ b.handle }}</span>
              <UButton size="sm" color="neutral" variant="outline" :loading="unblocking === b.user_id" :aria-label="`unblock ${b.handle}`" @click="unblock(b.user_id, b.handle)">
                <span aria-hidden="true">↺ </span>unblock
              </UButton>
            </li>
          </ul>
        </div>

        <div class="card-foot">
          <div class="msg-region" role="status">
            <p v-if="blockMsg" class="msg" :class="blockOk ? 'msg--ok' : 'msg--err'">{{ blockMsg }}</p>
          </div>
        </div>
      </section>

      <!-- ── security ──────────────────────────────────────────────────────── -->
      <form class="card" @submit.prevent="savePassword">
        <div class="card-head">
          <h2 class="card-title">security</h2>
          <p class="card-desc">
            {{ hasPassword
              ? 'Change the password you use to sign in.'
              : 'Set a password so you can also sign in without Google.' }}
          </p>
        </div>

        <div class="card-body">
          <div v-if="hasPassword" class="field">
            <label class="psy-field-label" for="pw-current">current_password</label>
            <input
              id="pw-current"
              name="current-password"
              v-model="currentPassword"
              class="input"
              type="password"
              autocomplete="current-password"
              placeholder="••••••••"
              :disabled="savingPw"
              required
            >
          </div>

          <div class="field">
            <label class="psy-field-label" for="pw-new">new_password</label>
            <input
              id="pw-new"
              name="new-password"
              v-model="newPassword"
              class="input"
              type="password"
              autocomplete="new-password"
              placeholder="••••••••"
              minlength="8"
              aria-describedby="pw-new-hint"
              :disabled="savingPw"
              required
            >
            <p id="pw-new-hint" class="hint">at least 8 characters</p>
          </div>

          <div class="field">
            <label class="psy-field-label" for="pw-confirm">confirm_password</label>
            <input
              id="pw-confirm"
              name="new-password"
              v-model="confirmPassword"
              class="input"
              type="password"
              autocomplete="new-password"
              placeholder="••••••••"
              minlength="8"
              :disabled="savingPw"
              required
            >
          </div>
        </div>

        <div class="card-foot">
          <div class="msg-region" role="status">
            <p v-if="pwMsg" class="msg" :class="pwOk ? 'msg--ok' : 'msg--err'">{{ pwMsg }}</p>
          </div>
          <UButton class="settings-submit" type="submit" size="lg" :loading="savingPw">
            {{ hasPassword ? 'update_password →' : 'set_password →' }}
          </UButton>
        </div>
      </form>

      <!-- ── two-factor sign-in ───────────────────────────────────────────── -->
      <section class="card" aria-labelledby="tf-title">
        <div class="card-head">
          <h2 id="tf-title" class="card-title">two_factor</h2>
          <p class="card-desc">
            {{ tfOn
              ? 'Two-factor sign-in is on. Each time you sign in, you also enter a code from your authenticator app.'
              : 'Ask for a 6-digit code from an authenticator app, such as 1Password, Google Authenticator or Authy, each time you sign in.' }}
          </p>
        </div>

        <div class="card-body">
          <p v-if="tfLoading" class="hint" role="status">checking_</p>

          <template v-else-if="tfSetup">
            <p class="tf-step">Scan this QR code with your authenticator app, or enter the key by hand.</p>
            <img class="tf-qr" :src="tfSetup.qrCode" alt="QR code for adding psy_kick to your authenticator app" width="180" height="180">
            <div class="field">
              <p class="psy-field-label" id="tf-secret-label">setup_key</p>
              <p class="tf-secret" aria-labelledby="tf-secret-label">{{ tfSetup.secret }}</p>
            </div>
            <form id="tf-confirm-form" class="field" @submit.prevent="confirmTf">
              <label class="psy-field-label" for="tf-code">code</label>
              <input
                id="tf-code"
                v-model="tfCode"
                class="input"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                aria-describedby="tf-code-hint"
                :disabled="tfBusy"
                required
              >
              <p id="tf-code-hint" class="hint">enter the 6-digit code the app shows to finish</p>
            </form>
            <p class="hint">If you lose the app later, the site owner has to remove two-factor from your account before you can sign in.</p>
          </template>
        </div>

        <div class="card-foot">
          <div class="msg-region" role="status">
            <p v-if="tfMsg" class="msg" :class="tfOk ? 'msg--ok' : 'msg--err'">{{ tfMsg }}</p>
          </div>
          <template v-if="!tfLoading">
            <template v-if="tfSetup">
              <UButton color="neutral" variant="ghost" :disabled="tfBusy" @click="cancelTf">cancel</UButton>
              <UButton class="settings-submit" type="submit" form="tf-confirm-form" size="lg" :loading="tfBusy">turn_on →</UButton>
            </template>
            <UButton v-else-if="tfOn" color="neutral" variant="outline" size="lg" :disabled="tfBusy" @click="showTfOff = true">
              <span aria-hidden="true">✕ </span>turn_off
            </UButton>
            <UButton v-else class="settings-submit" size="lg" :loading="tfBusy" @click="beginTf">set_up →</UButton>
          </template>
        </div>
      </section>

      <DialogShell
        v-model:open="showTfOff"
        eyebrow="lowers_security"
        title="Turn off two-factor sign-in?"
        tone="warn"
        :dismissible="!tfBusy"
        :close-disabled="tfBusy"
      >
        <div class="dialog-stack">
          <p class="dialog-copy">
            Signing in will only need your password or Google again. You can set up an authenticator app again at any time.
          </p>
          <p v-if="tfOffError" class="dialog-error" role="alert">{{ tfOffError }}</p>
        </div>
        <template #footer>
          <div class="modal-footer-btns">
            <UButton color="neutral" variant="ghost" :disabled="tfBusy" @click="showTfOff = false">keep_it_on</UButton>
            <UButton color="error" :loading="tfBusy" @click="turnOffTf"><span aria-hidden="true">✕ </span>turn_off</UButton>
          </div>
        </template>
      </DialogShell>
    </div>
  </section>
</template>

<script setup lang="ts">
import { parseTotpCode } from '~/server/utils/mfa'

usePageTitle('My profile')

const { apiFetch } = useApi()
const { setHandle, hasTwoFactor, startTwoFactorSetup, confirmTwoFactorSetup, removeTwoFactor } = useAuth()
const router = useRouter()

interface Me {
  handle: string
  email: string | null
  isAnonymous: boolean
  hasPassword: boolean
  isPrivate: boolean
}

const loading = ref(true)
const email = ref<string | null>(null)
const hasPassword = ref(false)

// identity
const initialUsername = ref('')
const username = ref('')
const savingName = ref(false)
const nameMsg = ref('')
const nameOk = ref(false)

// security
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const savingPw = ref(false)
const pwMsg = ref('')
const pwOk = ref(false)

// two-factor sign-in (authenticator app)
const tfLoading = ref(true)
const tfOn = ref(false)
const tfBusy = ref(false)
const tfSetup = ref<{ factorId: string; qrCode: string; secret: string } | null>(null)
const tfCode = ref('')
const tfMsg = ref('')
const tfOk = ref(false)
const showTfOff = ref(false)
const tfOffError = ref('')

async function loadTf() {
  try { tfOn.value = await hasTwoFactor() }
  catch { tfOk.value = false; tfMsg.value = 'Could not check two-factor sign-in.' }
  finally { tfLoading.value = false }
}

async function beginTf() {
  tfBusy.value = true
  tfMsg.value = ''
  try {
    tfSetup.value = await startTwoFactorSetup()
    tfCode.value = ''
  }
  catch (e) {
    tfOk.value = false
    tfMsg.value = friendly(e, 'Could not start setup. Try again.')
  }
  finally { tfBusy.value = false }
}

function cancelTf() {
  // The unfinished setup is cleared the next time setup starts.
  tfSetup.value = null
  tfCode.value = ''
  tfMsg.value = ''
}

async function confirmTf() {
  const setup = tfSetup.value
  const code = parseTotpCode(tfCode.value)
  if (!setup) return
  if (!code) { tfOk.value = false; tfMsg.value = 'Enter the 6 digits your app shows.'; return }
  tfBusy.value = true
  tfMsg.value = ''
  try {
    await confirmTwoFactorSetup(setup.factorId, code)
    tfSetup.value = null
    tfOn.value = true
    tfOk.value = true
    tfMsg.value = 'two-factor sign-in is on'
  }
  catch {
    tfOk.value = false
    tfMsg.value = "That code didn't work. Check that it's the newest one and try again."
  }
  finally { tfBusy.value = false }
}

async function turnOffTf() {
  tfBusy.value = true
  tfOffError.value = ''
  try {
    await removeTwoFactor()
    tfOn.value = false
    showTfOff.value = false
    tfOk.value = true
    tfMsg.value = 'two-factor sign-in is off'
  }
  catch (e) {
    tfOffError.value = friendly(e, 'Could not turn off two-factor sign-in. Try again.')
  }
  finally { tfBusy.value = false }
}

interface Blocked { user_id: string; handle: string; since: string }
const blocked = ref<Blocked[]>([])
const unblocking = ref<string | null>(null)
const blockMsg = ref('')
const blockOk = ref(false)

async function unblock(userId: string, handle: string) {
  unblocking.value = userId
  blockMsg.value = ''
  try {
    await apiFetch('/api/network/block', { method: 'POST', body: { user_id: userId, block: false } })
    blocked.value = blocked.value.filter(b => b.user_id !== userId)
    blockOk.value = true
    blockMsg.value = `${handle} is unblocked`
  }
  catch (e) {
    blockOk.value = false
    blockMsg.value = friendly(e, `Could not unblock ${handle}.`)
  }
  finally { unblocking.value = null }
}

const isPrivate = ref(true)
const initialPrivate = ref(true)
const savingPrivacy = ref(false)
const privacyMsg = ref('')
const privacyOk = ref(false)
const privacyChanged = computed(() => isPrivate.value !== initialPrivate.value)

const nameChanged = computed(() => username.value !== initialUsername.value && username.value.length >= 3)

function friendly(e: unknown, fallback: string): string {
  const err = e as { data?: { message?: string }; message?: string }
  return err?.data?.message ?? err?.message ?? fallback
}

onMounted(async () => {
  try {
    const me = await apiFetch<Me>('/api/profile/me')
    if (me.isAnonymous) { router.replace('/'); return } // settings is for permanent accounts only
    initialUsername.value = me.handle
    username.value = me.handle
    email.value = me.email
    hasPassword.value = me.hasPassword
    isPrivate.value = me.isPrivate
    initialPrivate.value = me.isPrivate
    blocked.value = (await apiFetch<{ blocked: Blocked[] }>('/api/network/blocks').catch(() => ({ blocked: [] }))).blocked
    loadTf()
  }
  catch {
    router.replace('/')
  }
  finally {
    loading.value = false
  }
})

async function saveUsername() {
  if (savingName.value || !nameChanged.value) return
  savingName.value = true
  nameMsg.value = ''
  try {
    const { handle } = await apiFetch<{ handle: string }>('/api/profile/username', {
      method: 'POST',
      body: { username: username.value },
    })
    setHandle(handle)
    initialUsername.value = handle
    nameOk.value = true
    nameMsg.value = 'username updated'
  }
  catch (e) {
    nameOk.value = false
    nameMsg.value = friendly(e, 'Could not update username.')
  }
  finally {
    savingName.value = false
  }
}

async function savePrivacy() {
  if (savingPrivacy.value || !privacyChanged.value) return
  savingPrivacy.value = true
  privacyMsg.value = ''
  try {
    const res = await apiFetch<{ isPrivate: boolean }>('/api/profile/privacy', {
      method: 'POST',
      body: { private: isPrivate.value },
    })
    initialPrivate.value = res.isPrivate
    privacyOk.value = true
    privacyMsg.value = res.isPrivate ? 'account is private' : 'account is public'
  }
  catch (e) {
    privacyOk.value = false
    privacyMsg.value = friendly(e, 'Could not update privacy.')
  }
  finally {
    savingPrivacy.value = false
  }
}

async function savePassword() {
  if (savingPw.value) return
  if (newPassword.value !== confirmPassword.value) {
    pwOk.value = false
    pwMsg.value = 'Passwords do not match.'
    return
  }
  savingPw.value = true
  pwMsg.value = ''
  try {
    await apiFetch('/api/profile/password', {
      method: 'POST',
      body: { currentPassword: currentPassword.value || undefined, newPassword: newPassword.value },
    })
    const wasSet = hasPassword.value
    hasPassword.value = true
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    pwOk.value = true
    pwMsg.value = wasSet ? 'password updated' : 'password set — you can now sign in without Google'
  }
  catch (e) {
    pwOk.value = false
    pwMsg.value = friendly(e, 'Could not update password.')
  }
  finally {
    savingPw.value = false
  }
}
</script>

<style scoped>
.settings-screen {
  padding: clamp(40px, 6vw, 64px) clamp(22px, 6vw, 72px) clamp(48px, 7vw, 72px);
  max-width: 760px;
}

.loading {
  font-family: var(--psy-font-mono);
  color: var(--psy-text-faint);
  padding: 60px 0;
}

/* ── Cards ──────────────────────────────────────────────────────────────── */
.cards {
  margin-top: 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.card {
  background: var(--psy-bg-base);
  border: 1px solid var(--psy-line);
  border-radius: var(--psy-radius-lg, 4px);
  padding: 24px 26px;
}

.card-head { margin-bottom: 20px; }

.card-title {
  font-family: var(--psy-font-mono);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--psy-text-highlighted);
  margin: 0;
}

.card-desc {
  margin-top: 8px;
  font-family: var(--psy-font-sans);
  font-size: 13px;
  line-height: 1.6;
  color: var(--psy-text-muted);
  max-width: 52ch;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field { display: block; }
.blocked-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.blocked-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.blocked-name { font-family: var(--psy-font-mono); font-size: 13px; color: var(--psy-text); }
.switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.switch-row .psy-field-label { margin: 0; }

.input {
  width: 100%;
  background: var(--psy-bg-inset);
  border: 1px solid var(--psy-field-border);
  border-radius: 2px;
  padding: 12px 13px;
  font-family: var(--psy-font-mono);
  font-size: 14px;
  color: var(--psy-text);
}

.input::placeholder { color: var(--psy-text-faint); }
.input:focus { border-color: var(--psy-signal); box-shadow: 0 0 0 1px var(--psy-signal); }
.input:disabled { opacity: 0.6; }

/* ── Footer (message + save) ────────────────────────────────────────────── */
.card-foot {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--psy-line);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}

.msg-region { margin-right: auto; }

.hint {
  margin-top: 6px;
  font-family: var(--psy-font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--psy-text-faint);
}

.msg {
  margin: 0;
  margin-right: auto;
  font-family: var(--psy-font-mono);
  font-size: 12px;
  line-height: 1.5;
}

.msg--ok { color: var(--psy-signal); }
.msg--err { color: var(--psy-locked-text); }

@media (max-width: 520px) {
  .card-foot { flex-direction: column; align-items: stretch; }
  .msg { margin-right: 0; }
  .settings-submit { width: 100%; justify-content: center; }
}
/* two-factor setup */
.tf-step { margin: 0; font-size: 13px; line-height: 1.6; color: var(--psy-text-muted); }
/* QR codes need dark modules on a light ground to scan, in both themes. */
.tf-qr { display: block; width: 180px; height: 180px; background: #fff; padding: 8px; border-radius: 2px; }
.tf-secret { margin: 0; font-family: var(--psy-font-mono); font-size: 13px; letter-spacing: 0.08em; word-break: break-all; color: var(--psy-text); user-select: all; }
.dialog-stack { display: flex; flex-direction: column; gap: 14px; }
.dialog-copy { font-size: 14px; color: var(--psy-text-muted); }
.dialog-error { margin: 0; font-size: 13px; line-height: 1.5; color: var(--psy-locked-text); }
.modal-footer-btns { display: flex; gap: 12px; justify-content: flex-end; width: 100%; }
</style>
