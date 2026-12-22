export default defineAppConfig({
  ui: {
    colors: {
      primary: 'primary',
      neutral: 'neutral',
    },
    // Button rules live in docs/design/design-system.md §8. Every action in the
    // app is a UButton: mono label with the action tracking, the 2 px radius,
    // tan `primary` by default. Use `neutral` outline/ghost for secondary
    // actions, `secondary` (signal blue) only for a flow's entry call to action,
    // and `error` only on the confirm button of a destructive dialog.
    button: {
      slots: {
        base: 'font-[family-name:var(--psy-font-mono)] tracking-[0.06em] rounded-[var(--ui-radius)]',
      },
      defaultVariants: {
        color: 'primary',
      },
    },
  },
})
