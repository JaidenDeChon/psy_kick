<template>
  <div class="capture-screen">
    <!-- Header: reference, what to expect, save status + stepper -->
    <header class="capture-header">
      <div class="capture-header-main">
        <div class="ref-token capture-ref">{{ referenceNumber }}</div>
        <p class="capture-lead">
          Every field is optional. Work top to bottom and note whatever comes to you. It saves as you go.
        </p>
      </div>
      <div class="capture-header-side">
        <span class="save-status label-mono" :class="`save-status--${saveState}`" role="status">{{ saveLabel }}</span>
        <div class="stage-stepper">
          <span
            v-for="(stage, i) in stages"
            :key="i"
            class="stage-dot"
            :class="{ active: currentStage === i, done: currentStage > i }"
            :title="stage"
          />
        </div>
      </div>
    </header>

    <!-- Capture cards — each grouping stands on its own; the separation does the
         work that section headings used to. Only genuine CRV terms are labelled. -->
    <div class="capture-cards">
      <!-- Ideogram + gestalt -->
      <section class="psy-card capture-card capture-card--signal">
        <div class="ideogram-row">
          <div class="field-col">
            <div class="field-label label-mono">ideogram_</div>
            <p class="field-hint">Your first quick mark, made before you think about it.</p>
            <SketchCanvas v-model="form.ideogram" size="small" :locked="false" />
          </div>

          <div class="field-col">
            <div class="field-label label-mono">gestalt_</div>
            <p class="field-hint">What kind of thing it feels like. Pick any that fit.</p>
            <div class="tag-group">
              <button
                v-for="tag in GESTALT_TAGS"
                :key="tag"
                class="tag-chip"
                :class="{ selected: form.gestalt_tags.includes(tag) }"
                @click="toggleTag(form.gestalt_tags, tag)"
              >
                {{ tag }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Sensory impressions -->
      <section class="psy-card capture-card">
        <p class="field-hint field-hint--lead">A word or two for each sense. Skip any that don't come.</p>
        <div class="sensory-grid">
          <div v-for="field in SENSORY_FIELDS" :key="field.key" class="sensory-field">
            <label class="field-label label-mono">{{ field.label }}</label>
            <UInput
              v-model="form.sensory[field.key]"
              :placeholder="field.placeholder"
              size="sm"
              variant="outline"
              class="capture-input"
              @input="scheduleSave"
            />
          </div>
        </div>
      </section>

      <!-- Dimensionals + sketch -->
      <section class="psy-card capture-card">
        <div class="field-block">
          <div class="field-label label-mono">dimensional_</div>
          <p class="field-hint">Size, shape and space. Pick any that fit.</p>
          <div class="tag-group">
            <button
              v-for="tag in DIMENSIONAL_TAGS"
              :key="tag"
              class="tag-chip"
              :class="{ selected: form.dimensional_tags.includes(tag) }"
              @click="toggleTag(form.dimensional_tags, tag)"
            >
              {{ tag }}
            </button>
          </div>
        </div>

        <div class="field-block">
          <div class="field-label label-mono">sketch_</div>
          <p class="field-hint">Draw what you perceive: shapes, layout, where things sit.</p>
          <SketchCanvas v-model="form.sketch" size="normal" :locked="false" />
        </div>
      </section>

      <!-- AOL — set aside, recorded separately -->
      <section class="psy-card capture-card">
        <div class="field-label label-mono">aol_log · set_aside</div>
        <p class="field-hint">Dump analytic guesses here to clear them from your mind. They are recorded separately.</p>
        <UTextarea
          v-model="aolText"
          class="w-full capture-input capture-input--aside"
          placeholder="lighthouse, mountain, machinery…"
          :rows="3"
          @input="scheduleSave"
        />
      </section>

      <!-- Notes -->
      <section class="psy-card capture-card">
        <div class="field-label label-mono">notes_</div>
        <p class="field-hint">Anything else worth keeping.</p>
        <UTextarea
          v-model="form.notes"
          class="w-full capture-input"
          placeholder="any other observations…"
          :rows="3"
          @input="scheduleSave"
        />
      </section>
    </div>

    <!-- Lock button -->
    <div class="lock-row">
      <UButton
        size="lg"
        variant="ghost"
        color="neutral"
        :disabled="cancelling"
        class="mono-action"
        @click="showCancelModal = true"
      >
        ✕ cancel_session
      </UButton>
      <UButton
        size="lg"
        class="mono-action"
        @click="showLockModal = true"
      >
        ▩ lock_session
      </UButton>
    </div>

    <!-- Lock confirm modal -->
    <DialogShell
      v-model:open="showLockModal"
      eyebrow="irreversible"
      title="Lock this session?"
      tone="warn"
      :dismissible="!locking"
      :close-disabled="locking"
    >
      <div class="dialog-stack">
        <p class="dialog-copy">
          All drawings and notes become permanently read-only. You'll rank the candidates, then the target image is revealed.
        </p>
        <div class="psy-panel dialog-summary">
          <p class="ref-token dialog-ref">{{ referenceNumber }}</p>
          <p class="label-mono dialog-meta">
            {{ fieldCount }} fields captured · sketch {{ hasSketch ? 'included' : 'empty' }}
          </p>
        </div>
      </div>

      <template #footer>
        <div class="modal-footer-btns">
          <UButton variant="ghost" :disabled="locking" @click="showLockModal = false">
            cancel
          </UButton>
          <UButton
            :loading="locking"
            color="error"
            class="mono-action"
            @click="lockAndJudge"
          >
            ▩ lock &amp; judge
          </UButton>
        </div>
      </template>
    </DialogShell>

    <!-- Cancel confirm modal -->
    <DialogShell
      v-model:open="showCancelModal"
      eyebrow="discards_session"
      title="Cancel this session?"
      tone="warn"
      :dismissible="!cancelling"
      :close-disabled="cancelling"
    >
      <p class="dialog-copy">
        This session and everything captured so far will be permanently discarded. The target is never revealed.
      </p>

      <template #footer>
        <div class="modal-footer-btns">
          <UButton variant="ghost" :disabled="cancelling" @click="showCancelModal = false">
            keep_going
          </UButton>
          <UButton
            :loading="cancelling"
            color="error"
            class="mono-action"
            @click="cancelSession"
          >
            ✕ discard
          </UButton>
        </div>
      </template>
    </DialogShell>

  </div>
</template>

<script setup lang="ts">
import type { Stroke } from '~/components/SketchCanvas.vue'

const route = useRoute()
const router = useRouter()
const { apiFetch } = useApi()

const sessionId = route.params.id as string
const referenceNumber = ref('')
const showLockModal = ref(false)
const showCancelModal = ref(false)
const locking = ref(false)
const cancelling = ref(false)
// Autosave status shown in the header: idle (nothing typed yet), saving, saved, error.
const saveState = ref<'idle' | 'saving' | 'saved' | 'error'>('idle')
const saveLabel = computed(() => ({
  idle: 'saves_as_you_go',
  saving: 'saving_',
  saved: 'saved',
  error: 'not_saved · retrying',
})[saveState.value])
const currentStage = ref(0)
const stages = ['gestalt', 'sensory', 'form']

const GESTALT_TAGS = ['land', 'water', 'structure', 'motion', 'life', 'energy']
const DIMENSIONAL_TAGS = ['tall', 'short', 'wide', 'narrow', 'open', 'enclosed', 'flat', 'deep', 'curved', 'angular']
const SENSORY_FIELDS = [
  { key: 'color',   label: 'color_',   placeholder: 'what color impression?' },
  { key: 'texture', label: 'texture_', placeholder: 'rough, smooth, soft…' },
  { key: 'temp',    label: 'temp_',    placeholder: 'hot, cold, cool…' },
  { key: 'sound',   label: 'sound_',   placeholder: 'loud, silent, hum…' },
  { key: 'smell',   label: 'smell_',   placeholder: 'smoky, fresh, salty…' },
  { key: 'taste',   label: 'taste_',   placeholder: 'sweet, bitter, metallic…' },
]

const form = reactive({
  gestalt_tags: [] as string[],
  sensory: { color: '', texture: '', temp: '', sound: '', smell: '', taste: '' } as Record<string, string>,
  dimensional_tags: [] as string[],
  ideogram: [] as Stroke[],
  sketch: [] as Stroke[],
  notes: '',
})

const aolText = ref('')

const fieldCount = computed(() => {
  let n = 0
  n += form.gestalt_tags.length > 0 ? 1 : 0
  n += Object.values(form.sensory).filter(Boolean).length
  n += form.dimensional_tags.length > 0 ? 1 : 0
  n += aolText.value.trim() ? 1 : 0
  n += form.notes.trim() ? 1 : 0
  return n
})

const hasSketch = computed(() => form.sketch.length > 0 || form.ideogram.length > 0)

// Update stage indicator based on form progress
watch([() => form.gestalt_tags, () => form.sensory, () => form.dimensional_tags], () => {
  if (form.dimensional_tags.length > 0 || form.sketch.length > 0) currentStage.value = 2
  else if (Object.values(form.sensory).some(Boolean)) currentStage.value = 1
  else if (form.gestalt_tags.length > 0) currentStage.value = 0
}, { deep: true })

// ── Tag toggle ────────────────────────────────────────────────────────────────
function toggleTag(arr: string[], tag: string) {
  const i = arr.indexOf(tag)
  if (i === -1) arr.push(tag)
  else arr.splice(i, 1)
  scheduleSave()
}

// ── Autosave (debounced, only while unlocked) ─────────────────────────────────
let saveTimer: ReturnType<typeof setTimeout> | null = null

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(save, 1500)
}

/** retry: on failure, try again in 5 s (off for the final save before lock or leaving). */
async function save(retry = true) {
  saveState.value = 'saving'
  try {
    await apiFetch(`/api/session/${sessionId}/impressions`, {
      method: 'PATCH',
      body: {
        perceptions: {
          gestalt_tags: form.gestalt_tags,
          sensory: form.sensory,
          dimensional_tags: form.dimensional_tags,
          ideogram: form.ideogram,
          sketch: form.sketch,
        },
        aol: aolText.value.trim()
          ? aolText.value.split('\n').filter(Boolean)
          : [],
        notes: form.notes,
      },
    })
    saveState.value = 'saved'
  }
  catch {
    // Non-fatal: say so in the header and try again shortly.
    saveState.value = 'error'
    if (retry) {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(save, 5000)
    }
  }
}

// Watch sketches for autosave
watch([() => form.sketch, () => form.ideogram], scheduleSave, { deep: true })

// ── Lock + judge ─────────────────────────────────────────────────────────────
async function lockAndJudge() {
  locking.value = true
  try {
    // Final save first
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    await save(false)

    await apiFetch(`/api/session/${sessionId}/lock`, { method: 'POST' })
    await router.push(`/session/${sessionId}/judge`)
  }
  catch (e: unknown) {
    const msg = (e as { data?: { message?: string } }).data?.message ?? 'Lock failed'
    alert(msg)
  }
  finally {
    locking.value = false
    showLockModal.value = false
  }
}

// ── Cancel + discard ────────────────────────────────────────────────────────────
async function cancelSession() {
  cancelling.value = true
  try {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    await apiFetch(`/api/session/${sessionId}/cancel`, { method: 'POST' })
    await router.push('/sessions')
  }
  catch (e: unknown) {
    const msg = (e as { data?: { message?: string } }).data?.message ?? 'Cancel failed'
    alert(msg)
  }
  finally {
    cancelling.value = false
    showCancelModal.value = false
  }
}

// ── Warn on refresh / tab close (not SPA navigation) ──────────────────────────
function handleBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  // Flush a pending edit once (no retry loop) when leaving the page.
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; void save(false) }
})

// ── Load existing session data ─────────────────────────────────────────────────
onMounted(async () => {
  try {
    const data = await apiFetch<{
      reference_number: string
      status: string
      notes: string | null
      perceptions: {
        gestalt_tags: string[]
        sensory: Record<string, string>
        dimensional_tags: string[]
        ideogram: Stroke[]
        sketch: Stroke[]
      }
      aol: string[]
    }>(`/api/session/${sessionId}`)

    referenceNumber.value = data.reference_number

    // Redirect if session has moved on
    if (data.status === 'revealed') { router.replace(`/session/${sessionId}/result`); return }
    if (data.status === 'judged') { router.replace(`/session/${sessionId}/reveal`); return }
    if (data.status === 'locked') { router.replace(`/session/${sessionId}/judge`); return }

    // Restore saved state
    form.gestalt_tags = data.perceptions.gestalt_tags ?? []
    Object.assign(form.sensory, data.perceptions.sensory ?? {})
    form.dimensional_tags = data.perceptions.dimensional_tags ?? []
    form.ideogram = data.perceptions.ideogram ?? []
    form.sketch = data.perceptions.sketch ?? []
    form.notes = data.notes ?? ''
    aolText.value = (data.aol ?? []).join('\n')
  }
  catch {
    router.replace('/')
  }
})
</script>

<style scoped>
.capture-screen {
  max-width: 760px;
  margin: 0 auto;
  padding: 24px 20px 80px;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.capture-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--psy-line);
}

.capture-header-main { min-width: 0; }

.capture-ref {
  font-size: 18px;
  color: var(--psy-signal);
}

/* One line of orientation: nothing is required, order matters, it autosaves. */
.capture-lead {
  margin: 8px 0 0;
  max-width: 52ch;
  font-size: 13px;
  line-height: 1.55;
  color: var(--psy-text-muted);
}

.capture-header-side {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  padding-top: 6px;
}

/* Autosave status — always present so "saved" is visible, not just "saving". */
.save-status {
  font-size: 10px;
  color: var(--psy-text-faint);
}
.save-status--saving { animation: psy-blink 1s step-end infinite; }
.save-status--error { color: var(--psy-locked-fg); }

@media (prefers-reduced-motion: reduce) {
  .save-status--saving { animation: none; }
}

.stage-stepper {
  display: flex;
  gap: 8px;
  align-items: center;
}

.stage-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--psy-line);
  transition: background 0.2s, box-shadow 0.2s;
}

.stage-dot.active {
  background: var(--psy-signal);
  box-shadow: 0 0 10px var(--psy-signal-glow);
}

.stage-dot.done {
  background: var(--psy-tan);
}

/* ── Card system ──────────────────────────────────────────────────────────────
   Each perception grouping is its own card. Generous padding + a roomy gap
   between cards keeps the page calm rather than dense; the separation alone
   implies the grouping, so no per-card section headings are needed. */
.capture-cards {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

/* Surface (paper fill + hairline + sharp corners) comes from the shared
   .psy-card; here we only set the roomier padding this page wants. */
.capture-card {
  padding: 28px 26px;
}

/* The one signal moment on the page — start of capture gets the blue top rule.
   Scoped + two classes so it reliably beats .psy-card's all-sides border. */
.capture-card--signal {
  border-top: 2px solid var(--psy-signal);
}

/* Ease the roomier padding back a touch on small screens so content keeps width */
@media (max-width: 540px) {
  .capture-card { padding: 22px 18px; }
  .capture-cards { gap: 18px; }
}

/* Stack of labelled blocks inside a single card (dimensionals + sketch) */
.field-block + .field-block {
  margin-top: 24px;
}

.field-label {
  font-size: 10px;
  color: var(--psy-text-muted);
  margin-bottom: 6px;
  display: block;
}

/* Persistent help under a label. Placeholders only show examples and vanish
   on typing, so anything a viewer needs to know goes here instead. */
.field-hint {
  margin: -2px 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--psy-text-muted);
}

.field-hint--lead { margin: 0 0 16px; }

/* Sensory inputs and the two text areas share one text size. Nuxt UI may put
   the class on its wrapper or on the field itself, so cover both. */
.capture-cards :deep(.capture-input),
.capture-cards :deep(.capture-input input),
.capture-cards :deep(.capture-input textarea) { font-size: 13px; }
.capture-cards :deep(textarea) { resize: none; }
.capture-cards :deep(.capture-input--aside),
.capture-cards :deep(.capture-input--aside textarea) {
  font-style: italic;
  color: var(--psy-text);
}

.ideogram-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

.field-col {
  display: flex;
  flex-direction: column;
}

.sensory-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 16px;
}

.sensory-field {
  display: flex;
  flex-direction: column;
}

.tag-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag-chip {
  padding: 4px 10px;
  font-family: var(--psy-font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  border: 1px solid var(--psy-line);
  border-radius: 2px;
  background: transparent;
  color: var(--psy-text-muted);
  cursor: pointer;
  transition: border-color 0.12s, color 0.12s;
}

.tag-chip:hover {
  border-color: var(--psy-tan);
  color: var(--psy-text);
}

.tag-chip.selected {
  border-color: var(--psy-tan);
  box-shadow: inset 0 0 0 1px var(--psy-tan);
  color: var(--psy-text-highlighted);
  font-weight: 600;
  background: color-mix(in srgb, var(--psy-tan) 20%, transparent);
}

.lock-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 24px;
}

/* Mono action labels on Nuxt UI buttons (was repeated inline on each one). */
.mono-action {
  font-family: var(--psy-font-mono);
  letter-spacing: 0.06em;
}

.dialog-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dialog-copy {
  font-size: 14px;
  color: var(--psy-text-muted);
}

.dialog-summary { padding: 12px; }

.dialog-ref {
  font-size: 16px;
  color: var(--psy-signal);
}

.dialog-meta {
  margin-top: 8px;
  color: var(--psy-text-muted);
}

.modal-footer-btns {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  width: 100%;
}

/* Field widths follow the content: one-word sensory answers need ~150px, so
   three columns only where they fit; the ideogram pad needs the full width on
   phones. */
@media (max-width: 640px) {
  .sensory-grid { grid-template-columns: 1fr 1fr; }
}

@media (max-width: 540px) {
  .ideogram-row { grid-template-columns: 1fr; }
  .capture-header { flex-direction: column; gap: 10px; }
  .capture-header-side { padding-top: 0; }
}
</style>
