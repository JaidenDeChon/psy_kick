export default defineNuxtConfig({
  modules: [
    '@nuxt/ui',
    '@nuxt/fonts',
    // Inline module (runs AFTER @nuxt/ui): NuxtUI pushes 'reka-ui' into
    // build.transpile, which excludes it from Vite's dep pre-bundler and forces
    // it to be served as ~540 separate modules in dev. Removing it lets the
    // optimizeDeps.include below pre-bundle reka-ui into a single file.
    (_inlineOptions, nuxt) => {
      nuxt.options.build.transpile = nuxt.options.build.transpile.filter(
        t => t !== 'reka-ui'
      )
    },
  ],
  css: ['~/assets/css/main.css'],

  // Language of the page (WCAG 3.1.1). See docs/development/accessibility.md.
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
    },
  },
  ssr: true,
  devtools: { enabled: true },

  fonts: {
    families: [
      { name: 'Lato', provider: 'google', weights: [300, 400, 700, 900], styles: ['normal'] },
      { name: 'IBM Plex Mono', provider: 'google', weights: [400, 500, 600], styles: ['normal'] },
    ],
  },

  colorMode: {
    preference: 'system',
    classSuffix: '',
  },

  runtimeConfig: {
    supabaseServiceKey: '',
    public: {
      supabaseUrl: '',
      supabaseAnonKey: '',
    },
  },

  nitro: {
    preset: 'netlify',
  },

  // Security headers (docs/security/security-standard.md §6). The CSP is
  // report-only for now: watch the browser console on the deploy preview for
  // "[Report Only]" lines, then switch the header name to enforce it.
  routeRules: {
    '/**': {
      headers: {
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Content-Security-Policy-Report-Only': [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://*.supabase.co",
          "font-src 'self' data:",
          "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.iconify.design",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "object-src 'none'",
        ].join('; '),
      },
    },
    // API responses carry session tokens and private data: never cache them.
    '/api/**': {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  },

  vite: {
    // Force Vite to pre-bundle these in dev. Without this, NuxtUI's headless
    // dependency `reka-ui` is served as ~540 separate unbundled ES modules,
    // creating a multi-second request waterfall before the page can hydrate.
    // Pre-bundling collapses each into a single optimized file.
    optimizeDeps: {
      include: [
        'reka-ui',
        'reka-ui/namespaced',
        '@internationalized/date',
        '@internationalized/number',
        'tailwind-variants',
        '@tanstack/vue-virtual',
      ],
      // Supabase is lazy/dynamic-imported (off the homepage critical path). Don't
      // let Vite pre-bundle it: its scanner drags in optional React-Native/ws/
      // opentelemetry platform deps that don't exist in the browser and spam
      // "incompatible with the dep optimizer" warnings. Excluded → served as
      // native ESM on demand the first time /sessions loads.
      exclude: [
        '@supabase/supabase-js',
        '@supabase/auth-js',
        '@supabase/postgrest-js',
        '@supabase/realtime-js',
        '@supabase/storage-js',
        '@supabase/functions-js',
      ],
    },
  },

  compatibilityDate: '2025-11-01',
})
