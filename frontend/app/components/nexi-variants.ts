import { cva } from 'class-variance-authority';

export const surfaceVariants = cva(
  'min-w-0 border text-[var(--nexi-text)]',
  {
    variants: {
      tier: {
        shell: 'nexi-shell-glass border-[var(--nexi-border-subtle)]',
        panel: 'nexi-station-card border-[var(--nexi-border-raised)]',
        raised: 'nexi-raised-panel border-[var(--nexi-border-raised)]',
        execution: 'nexi-execution-surface border-[var(--nexi-border-subtle)]',
        row: 'nexi-market-row border-[var(--nexi-border-subtle)]',
      },
      radius: {
        compact: 'rounded-[var(--nexi-radius-xs)]',
        control: 'rounded-[var(--nexi-radius-sm)]',
        panel: 'rounded-[var(--nexi-radius-md)]',
        sheet: 'rounded-[var(--nexi-radius-lg)]',
      },
      padding: {
        none: '',
        compact: 'p-3',
        default: 'p-[var(--nexi-panel-padding)]',
        spacious: 'p-[var(--nexi-panel-padding-spacious)]',
      },
    },
    defaultVariants: { tier: 'panel', radius: 'panel', padding: 'default' },
  },
);

export const controlVariants = cva(
  'nexi-interactive nexi-ripple inline-flex min-h-[var(--nexi-touch-target)] min-w-0 max-w-full items-center justify-center whitespace-normal break-words font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      intent: {
        primary: 'border border-violet-300/25 bg-[linear-gradient(135deg,#6D41FF,#9B55FF)] text-white shadow-[var(--nexi-shadow-cta)] hover:brightness-[1.08]',
        secondary: 'border border-[var(--nexi-border-raised)] bg-[var(--nexi-surface-elevated)] text-[var(--nexi-text)]',
        quiet: 'border border-transparent bg-transparent text-[var(--nexi-text-secondary)] hover:bg-white/[0.045] hover:text-white',
        data: 'border border-cyan-300/20 bg-cyan-300/[0.06] text-[var(--nexi-cyan)]',
        danger: 'border border-rose-300/25 bg-rose-400/10 text-[var(--nexi-negative-soft)]',
      },
      size: {
        compact: 'rounded-[var(--nexi-radius-xs)] px-3 text-[length:var(--nexi-label-size)]',
        default: 'rounded-[var(--nexi-radius-sm)] px-4 text-[length:var(--nexi-body-size)]',
        icon: 'h-[var(--nexi-touch-target)] w-[var(--nexi-touch-target)] shrink-0 rounded-[var(--nexi-radius-sm)] p-0',
      },
      selected: {
        true: 'ring-1 ring-inset ring-violet-300/30 shadow-[0_0_24px_rgba(139,92,246,.16)]',
        false: '',
      },
    },
    defaultVariants: { intent: 'secondary', size: 'default', selected: false },
  },
);
