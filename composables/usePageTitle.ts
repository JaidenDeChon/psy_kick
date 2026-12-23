/**
 * Sets the page's <title> (app.vue's titleTemplate appends "· psy_kick").
 * Every page calls this once so each route has a unique, descriptive title
 * that <NuxtRouteAnnouncer> reads out after navigation (WCAG 2.4.2).
 * Never put personal data in a title: titles show in history and screen shares.
 */
export function usePageTitle(title: string) {
  useHead({ title })
}
