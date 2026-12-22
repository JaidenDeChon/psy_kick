<template>
  <div class="capture-screen">
    <!-- Header: reference, what to expect, save status + stage links -->
    <header class="capture-header">
      <div class="capture-header-main">
        <h1 class="ref-token capture-ref">
          <span class="sr-only">Capture impressions for target </span>{{ referenceNumber }}
        </h1>
        <p class="capture-lead">
          Every field is optional. Work top to bottom and note whatever comes to you. It saves as you go.
        </p>
      </div>
      <div class="capture-header-side">
        <!-- The one save status: always mounted and polite, so each change is
             announced without interrupting typing (WCAG 4.1.3). -->
        <p class="save-status" :class="`save-status--${saveState}`" role="status">
          <span class="label-mono" :class="{ 'psy-cursor-blink': saveState === 'saving' }">{{ saveLabel }}</span>
          <span v-if="saveState === 'refused'" class="save-status-msg">{{ saveMessage }}</span>
        </p>
        <!-- Stage links (D1): the dot shows progress, the label names the card, a tap scrolls to it. -->
        <nav class="stage-stepper" aria-label="worksheet stages">
          <UButton
            v-for="(stage, i) in stages"
            :key="stage.key"
            color="neutral"
            variant="ghost"
            size="xs"
            class="stage-step"
            :class="{ active: currentStage === i, done: currentStage > i }"
            :aria-current="currentStage === i ? 'step' : undefined"
            @click="goToStage(stage.key)"
          >
            <span class="stage-dot" aria-hidden="true" />
            {{ stage.label }}
          </UButton>
        </nav>
      </div>
    </header>

    <!-- Capture cards. Every label, hint and example comes from FIELDS /
         SENSORY_FIELDS in the script, and each hint is tied to its field. -->
    <div class="capture-cards">
      <!-- Stage 1: ideogram + gestalt -->
      <section id="stage-gestalt" class="psy-card capture-card capture-card--signal">
        <div class="ideogram-row">
          <div class="field-col">
            <div class="psy-field-label" aria-hidden="true">{{ FIELDS.ideogram.label }}</div>
            <p :id="hintId('ideogram')" class="psy-field-hint">{{ FIELDS.ideogram.hint }}</p>
            <SketchCanvas
              v-model="form.ideogram"
              size="small"
              :locked="false"
              :label="FIELDS.ideogram.name"
              :describedby="hintId('ideogram')"
            />
          </div>

          <div class="field-col">
            <div :id="labelId('gestalt')" class="psy-field-label">{{ FIELDS.gestalt.label }}</div>
            <p :id="hintId('gestalt')" class="psy-field-hint">{{ FIELDS.gestalt.hint }}</p>
            <div class="tag-group" role="group" :aria-labelledby="labelId('gestalt')" :aria-describedby="hintId('gestalt')">
              <button
                v-for="tag in GESTALT_TAGS"
                :key="tag"
                type="button"
                class="tag-chip"
                :class="{ selected: form.gestalt_tags.includes(tag) }"
                :aria-pressed="form.gestalt_tags.includes(tag)"
                @click="toggleTag(form.gestalt_tags, tag)"
              >
                <span v-if="form.gestalt_tags.includes(tag)" class="tag-check" aria-hidden="true">✓ </span>{{ tag }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Stage 2: sensory impressions — one sense at a time behind tabs (D2).
           A dot on a tab marks a sense that already holds an answer. -->
      <section id="stage-sensory" class="psy-card capture-card">
        <div class="psy-field-label" aria-hidden="true">{{ FIELDS.senses.label }}</div>
        <p :id="hintId('senses')" class="psy-field-hint">{{ FIELDS.senses.hint }}</p>
        <UTabs
          v-model="activeSense"
          :items="senseTabs"
          variant="link"
          color="primary"
          size="sm"
          class="sense-tabs"
          :ui="{ trigger: 'font-[family-name:var(--psy-font-mono)] tracking-[0.06em] px-1.5 sm:px-3', label: 'overflow-visible text-clip' }"
        >
          <template #trailing="{ item }">
            <span v-if="form.sensory[String(item.value)]" class="sense-filled">
              <span class="sr-only">(has an answer)</span>
            </span>
          </template>
          <template #content="{ item }">
            <div class="sense-panel">
              <label class="sr-only" :for="`cap-sense-${item.value}`">{{ senseField(item.value).name }}</label>
              <UInput
                :id="`cap-sense-${item.value}`"
                v-model="form.sensory[String(item.value)]"
                :placeholder="senseField(item.value).example"
                :maxlength="SENSORY_MAX"
                :aria-describedby="hintId('senses')"
                size="sm"
                variant="outline"
                class="capture-input sense-input"
                @input="scheduleSave"
              />
            </div>
          </template>
        </UTabs>
      </section>

      <!-- Stage 3: dimensionals + sketch -->
      <section id="stage-form" class="psy-card capture-card">
        <div class="field-block">
          <div :id="labelId('dimensional')" class="psy-field-label">{{ FIELDS.dimensional.label }}</div>
          <p :id="hintId('dimensional')" class="psy-field-hint">{{ FIELDS.dimensional.hint }}</p>
          <div class="tag-group" role="group" :aria-labelledby="labelId('dimensional')" :aria-describedby="hintId('dimensional')">
            <button
              v-for="tag in DIMENSIONAL_TAGS"
              :key="tag"
              type="button"
              class="tag-chip"
              :class="{ selected: form.dimensional_tags.includes(tag) }"
              :aria-pressed="form.dimensional_tags.includes(tag)"
              @click="toggleTag(form.dimensional_tags, tag)"
            >
              <span v-if="form.dimensional_tags.includes(tag)" class="tag-check" aria-hidden="true">✓ </span>{{ tag }}
            </button>
          </div>
        </div>

        <div class="field-block">
          <div class="psy-field-label" aria-hidden="true">{{ FIELDS.sketch.label }}</div>
          <p :id="hintId('sketch')" class="psy-field-hint">{{ FIELDS.sketch.hint }}</p>
          <SketchCanvas
            v-model="form.sketch"
            size="normal"
            :locked="false"
            :label="FIELDS.sketch.name"
            :describedby="hintId('sketch')"
          />
        </div>
      </section>

      <!-- Set aside (D3): the AOL log and free notes share one quieter card -->
      <section class="psy-card capture-card">
        <div class="field-block">
          <label class="psy-field-label" :for="fieldId('aol')">{{ FIELDS.aol.label }}</label>
          <p :id="hintId('aol')" class="psy-field-hint">{{ FIELDS.aol.hint }}</p>
          <UTextarea
            :id="fieldId('aol')"
            v-model="aolText"
            class="w-full capture-input capture-input--aside"
            :placeholder="FIELDS.aol.example"
            :maxlength="FIELDS.aol.maxlength"
            :aria-describedby="hintId('aol')"
            :rows="3"
            @input="scheduleSave"
          />
        </div>

        <div class="field-block">
          <label class="psy-field-label" :for="fieldId('notes')">{{ FIELDS.notes.label }}</label>
          <p :id="hintId('notes')" class="psy-field-hint">{{ FIELDS.notes.hint }}</p>
          <UTextarea
            :id="fieldId('notes')"
            v-model="form.notes"
            class="w-full capture-input"
            :placeholder="FIELDS.notes.example"
            :maxlength="FIELDS.notes.maxlength"
            :aria-describedby="hintId('notes')"
            :rows="3"
            @input="scheduleSave"
          />
        </div>
      </section>
    </div>

    <!-- Lock button -->
    <div class="lock-row">
      <UButton
        size="lg"
        variant="ghost"
        color="neutral"
        :disabled="cancelling"
        @click="showCancelModal = true"
      >
        <span aria-hidden="true">✕ </span>cancel_session
      </UButton>
      <UButton size="lg" @click="showLockModal = true">
        <span aria-hidden="true">▩ </span>lock_session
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
        <!-- Why locking stopped (a refused final save or a failed lock). -->
        <p v-if="lockError" class="dialog-error" role="alert">{{ lockError }}</p>
      </div>

      <template #footer>
        <div class="modal-footer-btns">
          <UButton color="neutral" variant="ghost" :disabled="locking" @click="showLockModal = false">
            cancel
          </UButton>
          <!-- D5: locking finishes the session; it isn't destructive, so tan primary. -->
          <UButton :loading="locking" @click="lockAndJudge">
            <span aria-hidden="true">▩ </span>lock &amp; judge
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
      <div class="dialog-stack">
        <p class="dialog-copy">
          This session and everything captured so far will be permanently discarded. The target is never revealed.
        </p>
        <p v-if="cancelError" class="dialog-error" role="alert">{{ cancelError }}</p>
      </div>

      <template #footer>
        <div class="modal-footer-btns">
          <UButton color="neutral" variant="ghost" :disabled="cancelling" @click="showCancelModal = false">
            keep_going
          </UButton>
          <UButton :loading="cancelling" color="error" @click="cancelSession">
            <span aria-hidden="true">✕ </span>discard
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
const lockError = ref('')
const cancelError = ref('')
// Autosave status shown in the header: idle (nothing typed yet), saving, saved,
// error (network or server failure, retrying) or refused (the server rejected
// the save; its message is shown and nothing retries until the next edit).
const saveState = ref<'idle' | 'saving' | 'saved' | 'error' | 'refused'>('idle')
const saveMessage = ref('')
const saveLabel = computed(() => ({
  idle: 'saves_as_you_go',
  saving: 'saving_',
  saved: 'saved',
  error: 'not_saved · retrying',
  refused: 'not_saved',
})[saveState.value])
const currentStage = ref(0)
const stages = [
  { key: 'gestalt', label: 'gestalt' },
  { key: 'sensory', label: 'sensory' },
  { key: 'form', label: 'form' },
]

/** Scroll the worksheet to a stage's card (stage links in the header). */
function goToStage(key: string) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  document.getElementById(`stage-${key}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

usePageTitle('Capture impressions')

const GESTALT_TAGS = ['land', 'water', 'structure', 'motion', 'life', 'energy']
const DIMENSIONAL_TAGS = ['tall', 'short', 'wide', 'narrow', 'open', 'enclosed', 'flat', 'deep', 'curved', 'angular']

// ── Field definitions ─────────────────────────────────────────────────────────
// The one place each worksheet field's label, accessible name, hint and example
// is written; the template only reads from here. Character limits mirror
// server/utils/validation.ts (LIMITS), and the server re-checks them.
const FIELDS = {
  ideogram:    { label: 'ideogram_',    name: 'Ideogram',    hint: 'Your first quick mark, made before you think about it.' },
  gestalt:     { label: 'gestalt_',     name: 'Gestalt',     hint: 'What kind of thing it feels like. Pick any that fit.' },
  senses:      { label: 'senses_',      name: 'Senses',      hint: "A word or two for each sense. Skip any that don't come." },
  dimensional: { label: 'dimensional_', name: 'Dimensional', hint: 'Size, shape and space. Pick any that fit.' },
  sketch:      { label: 'sketch_',      name: 'Sketch',      hint: 'Draw what you perceive: shapes, layout, where things sit.' },
  aol: {
    label: 'aol_log · set_aside',
    name: 'AOL log',
    hint: 'Dump analytic guesses here to clear them from your mind. They are recorded separately.',
    example: 'lighthouse, mountain, machinery…',
    maxlength: 5000,
  },
  notes: {
    label: 'notes_',
    name: 'Notes',
    hint: 'Anything else worth keeping.',
    example: 'any other observations…',
    maxlength: 5000,
  },
} as const
type FieldKey = keyof typeof FIELDS
const fieldId = (key: FieldKey) => `cap-${key}`
const labelId = (key: FieldKey) => `cap-${key}-label`
const hintId = (key: FieldKey) => `cap-${key}-hint`

// The six senses share the senses_ hint; each has its own label and example.
const SENSORY_MAX = 200
const SENSORY_FIELDS = [
  { key: 'color',   label: 'color_',   name: 'Color',       example: 'what color impression?' },
  { key: 'texture', label: 'texture_', name: 'Texture',     example: 'rough, smooth, soft…' },
  { key: 'temp',    label: 'temp_',    name: 'Temperature', example: 'hot, cold, cool…' },
  { key: 'sound',   label: 'sound_',   name: 'Sound',       example: 'loud, silent, hum…' },
  { key: 'smell',   label: 'smell_',   name: 'Smell',       example: 'smoky, fresh, salty…' },
  { key: 'taste',   label: 'taste_',   name: 'Taste',       example: 'sweet, bitter, metallic…' },
]

// Sensory tabs (D2): one sense's field at a time; tabs with an answer get a dot.
const activeSense = ref('color')
const senseTabs = SENSORY_FIELDS.map(f => ({ label: f.label, value: f.key }))
function senseField(key: string | number | undefined) {
  return SENSORY_FIELDS.find(f => f.key === key) ?? SENSORY_FIELDS[0]!
}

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

/** The server's own message when it refuses a request (4xx), or null. */
function refusal(e: unknown): string | null {
  const err = e as { statusCode?: number, status?: number, data?: { message?: string } }
  const status = err.statusCode ?? err.status
  if (status && status >= 400 && status < 500) return err.data?.message ?? 'The server refused this save.'
  return null
}

/**
 * Save the worksheet. A network or server failure retries in 5 s (when
 * `retry`); a refusal from the server doesn't retry, and its message shows in
 * the header. Returns null on success, or why it failed (locking stops on it).
 */
async function save(retry = true): Promise<string | null> {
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
    saveMessage.value = ''
    return null
  }
  catch (e: unknown) {
    const refused = refusal(e)
    if (refused) {
      saveState.value = 'refused'
      saveMessage.value = refused
      return refused
    }
    saveState.value = 'error'
    if (retry) {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(save, 5000)
    }
    return 'Your latest changes could not be saved. Check your connection and try again.'
  }
}

// Watch sketches for autosave
watch([() => form.sketch, () => form.ideogram], scheduleSave, { deep: true })

// ── Lock + judge ─────────────────────────────────────────────────────────────
async function lockAndJudge() {
  locking.value = true
  lockError.value = ''
  try {
    // Final save first. If it fails, stop: locking would seal a session whose
    // last edits were never stored. The reason shows in this dialog.
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    const saveError = await save(false)
    if (saveError) {
      lockError.value = saveError
      return
    }

    await apiFetch(`/api/session/${sessionId}/lock`, { method: 'POST' })
    showLockModal.value = false
    await router.push(`/session/${sessionId}/judge`)
  }
  catch (e: unknown) {
    lockError.value = (e as { data?: { message?: string } }).data?.message ?? 'Lock failed. Try again.'
  }
  finally {
    locking.value = false
  }
}

// ── Cancel + discard ────────────────────────────────────────────────────────────
async function cancelSession() {
  cancelling.value = true
  cancelError.value = ''
  try {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    await apiFetch(`/api/session/${sessionId}/cancel`, { method: 'POST' })
    showCancelModal.value = false
    await router.push('/sessions')
  }
  catch (e: unknown) {
    cancelError.value = (e as { data?: { message?: string } }).data?.message ?? 'Cancel failed. Try again.'
  }
  finally {
    cancelling.value = false
  }
}

// A reopened dialog starts without the last error.
watch(showLockModal, (open) => { if (open) lockError.value = '' })
watch(showCancelModal, (open) => { if (open) cancelError.value = '' })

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
  margin: 0;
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
  margin: 0;
  max-width: 32ch;
  font-size: 10px;
  text-align: right;
  color: var(--psy-text-faint);
}
/* Save failures use the one error-text colour (standard §2). */
.save-status--error,
.save-status--refused { color: var(--psy-locked-text); }
.save-status-msg {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.4;
}

.stage-stepper {
  display: flex;
  gap: 2px;
  align-items: center;
}

/* Stage links: dot + label. Upcoming = hollow, current = signal, done = tan. */
.stage-step {
  gap: 6px;
  font-size: 11px;
  color: var(--psy-text-muted);
}
.stage-step.active { color: var(--psy-text-highlighted); }

.stage-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1px solid var(--psy-line-strong);
  transition: background var(--psy-dur-fade), border-color var(--psy-dur-fade), box-shadow var(--psy-dur-fade);
}

.stage-step.active .stage-dot {
  background: var(--psy-signal);
  border-color: var(--psy-signal);
  box-shadow: 0 0 10px var(--psy-signal-glow);
}

.stage-step.done .stage-dot {
  background: var(--psy-tan);
  border-color: var(--psy-tan);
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
  scroll-margin-top: 16px;   /* stage links land with a little air above the card */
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

/* Field labels and hints use the shared .psy-field-label / .psy-field-hint
   (main.css), so every form in the app reads the same (D9). */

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

/* Sensory tabs (D2): six senses visible as tabs, one field at a time. */
.sense-tabs { margin-top: 4px; }

.sense-filled {
  display: inline-block;
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--psy-tan);
}

.sense-panel {
  padding-top: 14px;
  max-width: 420px;   /* a word or two: the field doesn't need the full card */
}

.sense-input { width: 100%; }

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
  transition: border-color var(--psy-dur-fade), color var(--psy-dur-fade);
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
  color: var(--psy-text-highlighted);
}

.dialog-error {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--psy-locked-text);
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

/* The ideogram pad needs the full width on phones. */
@media (max-width: 540px) {
  .ideogram-row { grid-template-columns: 1fr; }
  .capture-header { flex-direction: column; gap: 10px; }
  .capture-header-side { padding-top: 0; }
}
</style>
