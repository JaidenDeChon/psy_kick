<template>
  <header class="screen-header">
    <div class="screen-header-main">
      <div class="screen-eyebrow">// {{ eyebrow }}</div>
      <h1 class="screen-title">{{ title }}</h1>
      <!-- Optional lede or sub-line under the title (styled by the page). -->
      <slot />
    </div>
    <!-- Optional controls on the right: filters, a queue chip. -->
    <div v-if="$slots.aside" class="screen-header-aside">
      <slot name="aside" />
    </div>
  </header>
</template>

<script setup lang="ts">
// The one page header for list/tool screens (standard §8, decision D6):
// mono eyebrow + heavy sans title, with an optional lede and right-hand slot.
defineProps<{
  /** Eyebrow text without the leading "// ". */
  eyebrow: string
  title: string
}>()
</script>

<style scoped>
.screen-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 20px;
}

.screen-header-main { min-width: 0; }

.screen-eyebrow {
  font-family: var(--psy-font-mono);
  font-size: 12px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--psy-text-faint);
  margin-bottom: 14px;
}

.screen-title {
  font-size: clamp(32px, 6vw, 46px);
  font-weight: 900;
  letter-spacing: -0.025em;
  line-height: 1;
  color: var(--psy-text-highlighted);
  margin: 0;
}
</style>
