<template>
  <div class="app-shell" :class="{ 'nav-open': mobileOpen }">
    <a href="#main" class="skip-link" @click.prevent="focusMain">Skip to main content</a>

    <!-- Mobile top bar — only shows below the sidebar breakpoint -->
    <header class="mobile-topbar">
      <NuxtLink to="/" class="topbar-logo">psy_kick<span class="blink-underscore psy-cursor-blink" aria-hidden="true">_</span></NuxtLink>
      <UButton
        ref="menuButton"
        color="neutral"
        variant="outline"
        size="lg"
        square
        class="topbar-menu"
        aria-label="Menu"
        aria-controls="site-sidebar"
        :aria-expanded="mobileOpen ? 'true' : 'false'"
        @click="mobileOpen = !mobileOpen"
      >
        <span v-if="!mobileOpen" aria-hidden="true">≡</span>
        <span v-else aria-hidden="true">✕</span>
      </UButton>
    </header>

    <!-- Drawer backdrop (mobile) -->
    <div v-if="mobileOpen" class="nav-backdrop" @click="mobileOpen = false" />

    <!-- Sidebar. Below the breakpoint it's an off-canvas drawer: inert while
         closed so keyboard and screen-reader users can't land in it unseen. -->
    <aside id="site-sidebar" class="psy-sidebar" :inert="drawerHidden || undefined" @keydown.esc="closeDrawer">
      <div class="sidebar-brand">
        <NuxtLink to="/" class="sidebar-logo">psy_kick<span class="blink-underscore psy-cursor-blink" aria-hidden="true">_</span></NuxtLink>
        <div class="sidebar-eyebrow">remote_viewing_practice</div>
      </div>

      <nav class="sidebar-nav" aria-label="Main">
        <ul class="sidebar-list">
          <li v-for="link in navLinks" :key="link.to">
            <NuxtLink
              :to="link.to"
              class="sidebar-link"
              :class="{ 'sidebar-link--active': isLinkActive(link) }"
              :aria-current="isLinkActive(link) ? 'page' : undefined"
            >
              <span class="sidebar-glyph" aria-hidden="true">{{ link.glyph }}</span>
              <span>{{ link.label }}</span>
            </NuxtLink>
          </li>
        </ul>

        <p id="nav-network-label" class="sidebar-section">// network</p>

        <ul class="sidebar-list" aria-labelledby="nav-network-label">
          <li v-for="link in networkLinks" :key="link.to">
            <NuxtLink
              :to="link.to"
              class="sidebar-link"
              :class="{ 'sidebar-link--active': isLinkActive(link) }"
              :aria-current="isLinkActive(link) ? 'page' : undefined"
            >
              <span class="sidebar-glyph" aria-hidden="true">{{ link.glyph }}</span>
              <span class="sidebar-link-label">{{ link.label }}</span>
              <ClientOnly>
                <span v-if="link.badge" class="nav-badge" :class="{ 'nav-badge--empty': reviewQueueCount === 0 }">{{ reviewQueueCount }}<span class="sr-only"> waiting</span></span>
              </ClientOnly>
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <div class="sidebar-footer">
        <div class="footer-user">
          <div class="footer-avatar" aria-hidden="true">{{ avatarLetter }}</div>
          <div class="footer-user-meta">
            <div class="footer-user-name">{{ displayName }}</div>
            <div class="footer-user-sub">{{ userSub }}</div>
          </div>
          <ClientOnly>
            <UButton v-if="isPermanent" color="neutral" variant="outline" size="xs" square aria-label="sign out" title="sign_out" @click="onSignOut"><span aria-hidden="true">⎋</span></UButton>
          </ClientOnly>
        </div>

        <ClientOnly>
          <UButton v-if="isAnonymous" color="secondary" variant="outline" size="sm" block class="footer-btn" @click="authOpen = true"><span aria-hidden="true">→ </span>sign_in / sign_up</UButton>
          <UButton
            v-else
            to="/settings"
            color="neutral"
            :variant="route.path === '/settings' ? 'subtle' : 'outline'"
            size="sm"
            block
            class="footer-btn"
            :aria-current="route.path === '/settings' ? 'page' : undefined"
          ><span aria-hidden="true">⚙ </span>my_profile</UButton>
        </ClientOnly>

        <ClientOnly>
          <UButton color="neutral" variant="outline" size="sm" block class="footer-btn" @click="toggleTheme">
            <span class="sr-only">theme: </span><span aria-hidden="true">{{ themeGlyph }} </span>{{ themeName }}
          </UButton>
          <template #fallback>
            <UButton color="neutral" variant="outline" size="sm" block class="footer-btn"><span class="sr-only">theme: </span><span aria-hidden="true">◐ </span>dark</UButton>
          </template>
        </ClientOnly>
      </div>
    </aside>

    <!-- Main — scrolls independently of the sidebar. tabindex=-1 lets the skip
         link and route changes move focus here. -->
    <main id="main" ref="mainEl" class="app-main" tabindex="-1">
      <!-- One-time notice for accounts that existed before private accounts. -->
      <div v-if="privacyNotice && isPermanent" class="privacy-notice" role="status">
        <p class="privacy-notice-text">
          Your account is now private. Only followers you approve can see your hits, misses and
          released sessions. People who already followed you are still approved and can still see
          them. You can remove or block followers on the <NuxtLink to="/leaderboard">network page</NuxtLink>,
          manage blocked users or make your account public in <NuxtLink to="/settings">settings</NuxtLink>.
        </p>
        <UButton size="sm" color="neutral" variant="outline" :loading="dismissingNotice" @click="dismissPrivacyNotice">got_it</UButton>
      </div>
      <slot />
    </main>

    <AuthDialog v-model:open="authOpen" />
    <MfaChallengeDialog />
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const colorMode = useColorMode()
const { apiFetch } = useApi()

const { user, handle, isAnonymous, isPermanent, hydrateFromStorage, signOut } = useAuth()
const authOpen = ref(false)

const privacyNotice = useState<boolean>('privacyNotice', () => false)
const dismissingNotice = ref(false)
async function dismissPrivacyNotice() {
  dismissingNotice.value = true
  try {
    await apiFetch('/api/profile/privacy-notice', { method: 'POST' })
    privacyNotice.value = false
  }
  catch { /* keep it showing so it can be dismissed again */ }
  finally { dismissingNotice.value = false }
}

const displayName = computed(() =>
  isPermanent.value ? (handle.value || user.value?.email?.split('@')[0] || 'operator') : 'you'
)
const avatarLetter = computed(() => displayName.value.charAt(0) || 'y')

async function onSignOut() {
  await signOut()
}

const mobileOpen = ref(false)

const navLinks = [
  { to: '/',         label: 'home',    glyph: '⌂', match: ['/'] as string[], exact: true },
  { to: '/sessions', label: 'session', glyph: '◎', match: ['/sessions', '/session'] },
  { to: '/history',  label: 'history', glyph: '▤', match: ['/history'] },
  { to: '/stats',    label: 'stats',   glyph: '◴', match: ['/stats'] },
]

const networkLinks = [
  { to: '/leaderboard',   label: 'leaderboard',   glyph: '≡', match: ['/leaderboard'] as string[], badge: false },
  { to: '/review_others', label: 'review_others', glyph: '⊞', match: ['/review_others'], badge: true },
]

function isLinkActive(link: { exact?: boolean; match: string[] }) {
  if (link.exact) return route.path === '/'
  return link.match.some(p => route.path.startsWith(p))
}

const reviewQueueCount = useState<number>('reviewQueueCount', () => 0)

// ── Mobile drawer ───────────────────────────────────────────────────────────
// Below 880px the sidebar is off-canvas. While it's closed it must be inert so
// focus never lands inside content you can't see (WCAG 2.4.3, 2.4.7).
// UButton component; its root element is the <button>.
const menuButton = ref<{ $el?: HTMLElement } | null>(null)
const mainEl = ref<HTMLElement | null>(null)
const isMobile = ref(false)
const drawerHidden = computed(() => isMobile.value && !mobileOpen.value)

function closeDrawer() {
  if (!mobileOpen.value) return
  mobileOpen.value = false
  nextTick(() => menuButton.value?.$el?.focus())
}

function focusMain() {
  mainEl.value?.focus()
}

let mq: MediaQueryList | null = null
function onMq() { isMobile.value = !!mq?.matches }
onMounted(() => {
  mq = window.matchMedia('(max-width: 880px)')
  onMq()
  mq.addEventListener('change', onMq)
})
onBeforeUnmount(() => mq?.removeEventListener('change', onMq))

// Close the drawer whenever navigation happens, and move focus to the new
// page's main region so keyboard users start at its top (WCAG 2.4.3).
// <NuxtRouteAnnouncer> in app.vue announces the new page title.
watch(() => route.path, () => {
  mobileOpen.value = false
  nextTick(() => mainEl.value?.focus({ preventScroll: true }))
})

// ── Theme toggle ────────────────────────────────────────────────────────────
const themeGlyph = computed(() => (colorMode.value === 'dark' ? '◐' : '○'))
const themeName = computed(() => (colorMode.value === 'dark' ? 'dark' : 'light'))
function toggleTheme() {
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
}

// ── Sidebar sample count ────────────────────────────────────────────────────
// The home page is intentionally Supabase-free (it just paints). Anywhere else
// the client is loaded already, so we lazily fetch n once for the footer.
const sidebarN = useState<number | null>('sidebarN', () => null)
const userSub = computed(() =>
  sidebarN.value !== null ? `n=${sidebarN.value} · unranked` : 'unranked'
)

onMounted(async () => {
  hydrateFromStorage()
  // The home page is intentionally Supabase-free — don't trigger client init there.
  if (route.path === '/') return

  if (sidebarN.value === null) {
    try {
      const data = await apiFetch<{ stats: { n: number } }>('/api/stats')
      sidebarN.value = data.stats.n
    }
    catch { /* leave the footer at 'unranked' */ }
  }

  // Queue count for the review_others nav badge (0 for anonymous / unverified).
  try {
    const q = await apiFetch<{ count: number }>('/api/review/queue')
    reviewQueueCount.value = q.count
  }
  catch { /* leave the badge at 0 */ }
})
</script>

<style scoped>
/* ── Shell ──────────────────────────────────────────────────────────────── */
.app-shell {
  display: flex;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
}

/* ── Sidebar ────────────────────────────────────────────────────────────── */
.psy-sidebar {
  width: 248px;
  flex-shrink: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--psy-bg-base);
  border-right: 1px solid var(--psy-line);
  overflow-y: auto;
}

.sidebar-brand {
  padding: 26px 24px 30px;
}

.sidebar-logo {
  font-family: var(--psy-font-mono);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--psy-text);
  text-decoration: none;
}

.blink-underscore {
  color: var(--psy-signal);
}

.sidebar-eyebrow {
  font-family: var(--psy-font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--psy-text-faint);
  margin-top: 7px;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 14px;
}

.sidebar-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.sidebar-link {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  text-align: left;
  padding: 11px 12px;
  font-family: var(--psy-font-sans);
  font-size: 14px;
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--psy-text-muted);
  text-decoration: none;
  border-radius: 2px;
  transition: background var(--psy-dur-fade), color var(--psy-dur-fade);
}

.sidebar-link:hover {
  background: color-mix(in srgb, var(--psy-bg-panel) 60%, transparent);
  color: var(--psy-text);
}

.sidebar-link--active {
  background: var(--psy-bg-panel);
  color: var(--psy-text-highlighted);
  box-shadow: inset 2px 0 0 var(--psy-tan);
  font-weight: 700;
}

.sidebar-glyph {
  width: 16px;
  display: inline-block;
  text-align: center;
  flex-shrink: 0;
}

.sidebar-link-label { flex: 1; }

/* Section divider inside the nav (e.g. "// network") */
.sidebar-section {
  font-family: var(--psy-font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--psy-text-faint);
  padding: 18px 12px 8px;
  margin: 0;
}

/* Queue badge on review_others */
.nav-badge {
  flex-shrink: 0;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--psy-font-mono);
  font-size: 10px;
  color: var(--psy-signal);
  border: 1px solid var(--psy-signal);
  border-radius: 2px;
}

/* Nothing waiting → stay quiet; reserve the signal accent for a non-empty queue. */
.nav-badge--empty {
  color: var(--psy-text-faint);
  border-color: var(--psy-line-strong);
}

.sidebar-footer {
  margin-top: auto;
  padding: 18px 20px;
  border-top: 1px solid var(--psy-line);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.footer-user {
  display: flex;
  align-items: center;
  gap: 10px;
}

.footer-avatar {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border: 1px solid var(--psy-line-strong);
  background: var(--psy-bg-panel);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--psy-font-mono);
  font-size: 12px;
  color: var(--psy-tan);
}

.footer-user-meta { line-height: 1.3; flex: 1; min-width: 0; }

.footer-user-name {
  font-size: 13px;
  color: var(--psy-text);
}

.footer-btn { justify-content: flex-start; padding-block: 8px; }

.footer-user-sub {
  font-family: var(--psy-font-mono);
  font-size: 10px;
  color: var(--psy-text-faint);
}

/* sign_in / sign_up — signal-outlined, shown only while anonymous */

/* my_profile — neutral outline, shown only once signed in */

/* ── Main ───────────────────────────────────────────────────────────────── */
.app-main {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow-y: auto;
}

/* ── Mobile top bar (hidden on desktop) ─────────────────────────────────── */
.mobile-topbar { display: none; }

.topbar-logo {
  font-family: var(--psy-font-mono);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--psy-text);
  text-decoration: none;
}

.topbar-menu {
  width: 38px;
  height: 38px;
  justify-content: center;
  font-size: 18px;
  line-height: 1;
}

.nav-backdrop { display: none; }

/* ── Responsive: collapse the sidebar into a drawer ─────────────────────── */
@media (max-width: 880px) {
  .app-shell {
    flex-direction: column;
  }

  .mobile-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
    height: 54px;
    padding: 0 18px;
    background: var(--psy-bg-base);
    border-bottom: 1px solid var(--psy-line);
    z-index: 30;
  }

  .nav-backdrop {
    display: block;
    position: fixed;
    inset: 54px 0 0 0;
    background: rgb(0 0 0 / 0.6);  /* same scrim as dialogs (bg-black/60) */
    z-index: 40;
  }

  .psy-sidebar {
    position: fixed;
    top: 54px;
    left: 0;
    bottom: 0;
    height: auto;
    width: 270px;
    max-width: 84vw;
    transform: translateX(-100%);
    transition: transform var(--psy-dur-motion) ease;
    z-index: 50;
  }

  .app-shell.nav-open .psy-sidebar {
    transform: translateX(0);
  }

  /* The logo/brand is already in the top bar on mobile. */
  .sidebar-brand { display: none; }
  .sidebar-nav { padding-top: 16px; }

  .app-main {
    flex: 1;
    height: auto;
    min-height: 0;
    overflow-x: hidden;
  }
}

@media (max-width: 880px) and (prefers-reduced-motion: reduce) {
  .psy-sidebar { transition: none; }
}
.privacy-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  margin: 16px clamp(22px, 6vw, 72px) 0;
  padding: 14px 16px;
  border: 1px solid var(--psy-line);
  border-left: 3px solid var(--psy-signal);
  border-radius: var(--psy-radius);
  background: var(--psy-bg-panel);
}
.privacy-notice-text { flex: 1 1 32ch; margin: 0; font-size: 13px; line-height: 1.55; color: var(--psy-text); }
.privacy-notice-text a { color: var(--psy-text-highlighted); text-decoration: underline; }
</style>
