// Tailwind class sets for elements that repeat across components.
export const PRIMARY = 'h-[46px] rounded-xl bg-accent font-semibold text-surface disabled:opacity-60';
export const FIELD = 'h-[46px] w-full min-w-0 rounded-xl border border-line-2 bg-white px-3.5 text-ink focus:border-accent focus:outline-none';
export const MINI = 'flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-track';
export const LABEL = 'text-[13px] font-semibold text-ink-2';
export const SUB = 'text-xs text-muted';
export const OUTLINE = 'inline-flex h-[34px] items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] font-semibold text-accent hover:border-accent';
export const TRACK = 'flex items-center gap-1.5 rounded-xl bg-track p-1';
export const tab = (on: boolean) => `flex h-9 items-center rounded-[9px] px-3.5 ${on ? 'bg-ink font-semibold text-surface' : 'font-medium text-ink-2'}`;
