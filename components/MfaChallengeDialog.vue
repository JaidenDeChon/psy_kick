<template>
  <!-- Second sign-in step for accounts with an authenticator app (security standard §5.2).
       It can't be dismissed: the session can't use the app until the code is in,
       so the only other way out is signing out. -->
  <DialogShell
    v-model:open="open"
    eyebrow="two_factor"
    title="Enter your code"
    description="Enter the 6-digit code from your authenticator app to finish signing in."
    :dismissible="false"
    close-disabled
  >
    <form id="mfa-challenge-form" class="dialog-stack" @submit.prevent="submit">
      <p class="dialog-copy">
        Open the authenticator app you set up for psy_kick and enter the 6-digit code it shows.
      </p>
      <div>
        <label class="psy-field-label" for="mfa-code">code</label>
        <input
          id="mfa-code"
          ref="codeInput"
          v-model="code"
          class="code-input"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          pattern="[0-9]{6}"
          maxlength="6"
          aria-describedby="mfa-code-hint"
          :disabled="verifying"
          required
        >
        <p id="mfa-code-hint" class="code-hint">6 digits · a new code shows every 30 seconds</p>
      </div>
      <p v-if="error" class="dialog-error" role="alert">{{ error }}</p>
    </form>

    <template #footer>
      <div class="modal-footer-btns">
        <UButton color="neutral" variant="ghost" :disabled="verifying" @click="onSignOut">
          sign_out
        </UButton>
        <UButton type="submit" form="mfa-challenge-form" :loading="verifying">
          verify →
        </UButton>
      </div>
    </template>
  </DialogShell>
</template>

<script setup lang="ts">
import { parseTotpCode } from '~/server/utils/mfa'

const mfaRequired = useState<boolean>('mfaRequired', () => false)
const { isPermanent, verifyTwoFactorCode, signOut } = useAuth()

// Only a signed-up account can owe a code; guests never have a factor.
const open = computed({
  get: () => mfaRequired.value && isPermanent.value,
  set: () => { /* closing happens by verifying or signing out */ },
})

const code = ref('')
const error = ref('')
const verifying = ref(false)
const codeInput = ref<HTMLInputElement | null>(null)

watch(open, (isOpen) => {
  if (isOpen) {
    code.value = ''
    error.value = ''
    nextTick(() => codeInput.value?.focus())
  }
})

async function submit() {
  const clean = parseTotpCode(code.value)
  if (!clean) {
    error.value = 'Enter the 6 digits your app shows.'
    return
  }
  verifying.value = true
  error.value = ''
  try {
    await verifyTwoFactorCode(clean)
    mfaRequired.value = false
    // Pages that loaded while the code was owed got refused; load them again.
    reloadNuxtApp()
  }
  catch {
    error.value = "That code didn't work. Check that it's the newest one and try again."
    code.value = ''
    nextTick(() => codeInput.value?.focus())
  }
  finally {
    verifying.value = false
  }
}

async function onSignOut() {
  await signOut()
  mfaRequired.value = false
}
</script>

<style scoped>
.dialog-stack { display: flex; flex-direction: column; gap: 14px; }
.dialog-copy { font-size: 14px; color: var(--psy-text-muted); }
.dialog-error { margin: 0; font-size: 13px; line-height: 1.5; color: var(--psy-locked-text); }
.modal-footer-btns { display: flex; gap: 12px; justify-content: flex-end; width: 100%; }

.code-input {
  width: 100%;
  background: var(--psy-bg-inset);
  border: 1px solid var(--psy-field-border);
  border-radius: 2px;
  padding: 12px 13px;
  font-family: var(--psy-font-mono);
  font-size: 20px;
  letter-spacing: 0.3em;
  color: var(--psy-text);
}
.code-input:focus { border-color: var(--psy-signal); box-shadow: 0 0 0 1px var(--psy-signal); }
.code-input:disabled { opacity: 0.6; }

.code-hint {
  margin-top: 6px;
  font-family: var(--psy-font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--psy-text-faint);
}
</style>
