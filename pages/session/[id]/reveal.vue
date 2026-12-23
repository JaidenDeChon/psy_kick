<template>
  <div class="reveal-screen">
    <!-- Pre-reveal state: reference number flares -->
    <Transition name="ref-exit" @after-leave="showImage = true">
      <div v-if="revealing" class="ref-phase">
        <h1 class="label-mono" style="color: var(--psy-text-faint); margin-bottom: 12px">signal_resolves<span class="sr-only">: revealing the target</span></h1>
        <div
          class="ref-token ref-flare psy-glow-text"
          :class="{ flaring: flaring }"
          style="font-size: 36px; color: var(--psy-signal)"
        >
          {{ referenceNumber || '——' }}
        </div>
        <p style="font-size: 13px; color: var(--psy-text-faint); margin-top: 16px; font-family: var(--psy-font-mono)">
          // sealed · locked · revealing
        </p>
      </div>
    </Transition>

    <!-- Target image crossfade -->
    <Transition name="image-reveal">
      <div v-if="showImage && targetUrl" class="image-phase">
        <h1 class="label-mono" style="color: var(--psy-signal); margin-bottom: 16px">target_revealed</h1>
        <div class="target-image-wrap psy-glow">
          <img :src="targetUrl" :alt="caption || 'target image'" class="target-image" />
        </div>
        <p v-if="caption" style="font-size: 13px; color: var(--psy-text-muted); margin-top: 12px; font-family: var(--psy-font-mono)">
          {{ caption }}
        </p>
        <div class="reveal-actions">
          <UButton
            size="lg"
            @click="goResult"
          >
            view_score →
          </UButton>
        </div>
      </div>
    </Transition>

    <p class="sr-only" role="status">{{ showImage ? 'Target revealed.' : '' }}</p>

    <!-- Error state -->
    <div v-if="error" class="error-state">
      <p role="alert" style="color: var(--psy-locked-text)">{{ error }}</p>
      <UButton color="neutral" variant="outline" @click="doReveal">retry</UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { apiFetch } = useApi()

const sessionId = route.params.id as string
const referenceNumber = ref('')
const targetUrl = ref('')
const caption = ref('')
const revealing = ref(true)
const showImage = ref(false)
const flaring = ref(false)
const error = ref('')

usePageTitle('Target reveal')

async function doReveal() {
  error.value = ''
  try {
    const data = await apiFetch<{
      target_url: string
      caption: string | null
      reference_number: string
    }>(`/api/session/${sessionId}/reveal`, { method: 'POST' })

    referenceNumber.value = data.reference_number
    targetUrl.value = data.target_url
    caption.value = data.caption ?? ''

    // Flare animation then crossfade
    setTimeout(() => { flaring.value = true }, 300)
    setTimeout(() => { revealing.value = false }, 1800)
  }
  catch (e: unknown) {
    const msg = (e as { data?: { message?: string } }).data?.message ?? 'Reveal failed'
    error.value = msg
    revealing.value = false
  }
}

function goResult() {
  router.push(`/session/${sessionId}/result?finished=1`)
}

onMounted(async () => {
  // Check if already revealed (allow refresh)
  try {
    const data = await apiFetch<{ reference_number: string; status: string }>(`/api/session/${sessionId}`)
    referenceNumber.value = data.reference_number
    if (data.status === 'locked') { router.replace(`/session/${sessionId}/judge`); return }
    if (!['judged', 'revealed'].includes(data.status)) { router.replace('/'); return }
  }
  catch { /* will fail gracefully below */ }

  await doReveal()
})
</script>

<style scoped>
.reveal-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: calc(100dvh - 49px);
  gap: 24px;
  padding: 40px 24px;
  position: relative;
}

.ref-phase {
  text-align: center;
}

.ref-flare {
  transition: transform var(--psy-dur-motion) ease, opacity var(--psy-dur-motion) ease;
}

.ref-flare.flaring {
  transform: scale(1.15);
  filter: brightness(1.6);
}

.image-phase {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
}

.target-image-wrap {
  border-radius: 4px;
  overflow: hidden;
  border: 2px solid var(--psy-signal);
  max-width: min(500px, 90vw);
}

.target-image {
  display: block;
  width: 100%;
  height: auto;
  max-height: 60vh;
  object-fit: contain;
}

.reveal-actions {
  margin-top: 32px;
}

.error-state {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

/* Transitions */
.ref-exit-leave-active {
  transition: opacity var(--psy-dur-motion) ease, transform var(--psy-dur-motion) ease;
}
.ref-exit-leave-to {
  opacity: 0;
  transform: scale(1.3);
}

.image-reveal-enter-active {
  transition: opacity var(--psy-dur-motion) ease, transform var(--psy-dur-motion) ease;
}
.image-reveal-enter-from {
  opacity: 0;
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .ref-flare.flaring { transform: none; filter: none; }
  .ref-exit-leave-active, .image-reveal-enter-active { transition: opacity var(--psy-dur-fade) ease; }
  .image-reveal-enter-from { transform: none; }
}
</style>
