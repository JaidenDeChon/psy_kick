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
    // Motion (D8, standard §5): movement takes --psy-dur-motion (300 ms),
    // colour changes and fades take --psy-dur-fade (100 ms).
    modal: {
      variants: {
        transition: {
          true: {
            overlay: 'data-[state=open]:animate-[fade-in_100ms_ease-out] data-[state=closed]:animate-[fade-out_100ms_ease-in]',
            content: 'data-[state=open]:animate-[scale-in_300ms_ease-out] data-[state=closed]:animate-[scale-out_300ms_ease-in]',
          },
        },
      },
    },
    tabs: {
      slots: {
        indicator: 'duration-(--psy-dur-motion)',
      },
    },
    switch: {
      slots: {
        base: 'duration-(--psy-dur-fade)',
        thumb: 'duration-(--psy-dur-motion)',
        icon: 'duration-(--psy-dur-fade)',
      },
    },
  },
})
