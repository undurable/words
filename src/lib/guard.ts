/**
 * Append-only input guard, for the "Flusso di coscienza" mode (M5, spec §5): nothing
 * typed can be deleted. Ordinary sessions allow deleting from the end.
 *
 * Pure reducer: the DOM layer feeds it every `input`, `compositionstart`
 * and `compositionend`, writes `value` back to the textarea, and shows a
 * toast when `rejected` is true.
 */
export type GuardState = {
  /** Text that can no longer change. */
  committed: string;
  /** True while an IME or predictive keyboard is composing. */
  composing: boolean;
  /** `committed` at the start of the current composition. */
  base: string;
};

export type GuardEvent =
  | { type: 'input'; value: string }
  | { type: 'compositionstart' }
  | { type: 'compositionend'; value: string }
  | { type: 'reset'; value?: string };

export type GuardResult = {
  state: GuardState;
  /** What the textarea must show after this event. */
  value: string;
  /** The event tried to change earlier text and was (partly) undone. */
  rejected: boolean;
};

export const initialGuard = (value = ''): GuardState => ({ committed: value, composing: false, base: value });

/**
 * When `value` rewrote earlier text, keep `committed` and add only what was
 * typed at the end, if that can be derived: the length difference, taken
 * from the end of `value`.
 */
function recover(committed: string, value: string): string {
  const added = value.length - committed.length;
  if (added <= 0) return committed;
  return committed + value.slice(value.length - added);
}

export function guardReducer(state: GuardState, event: GuardEvent): GuardResult {
  switch (event.type) {
    case 'reset': {
      const next = initialGuard(event.value ?? '');
      return { state: next, value: next.committed, rejected: false };
    }

    case 'compositionstart':
      return { state: { ...state, composing: true, base: state.committed }, value: state.committed, rejected: false };

    case 'input': {
      const { value } = event;
      if (state.composing) {
        // Only the composing span at the end may change.
        if (value.startsWith(state.base)) return { state, value, rejected: false };
        return { state, value: state.base, rejected: true };
      }
      if (value.startsWith(state.committed)) {
        return { state: { ...state, committed: value, base: value }, value, rejected: false };
      }
      const restored = recover(state.committed, value);
      return { state: { ...state, committed: restored, base: restored }, value: restored, rejected: true };
    }

    case 'compositionend': {
      const { value } = event;
      if (value.startsWith(state.base)) {
        return { state: { committed: value, composing: false, base: value }, value, rejected: false };
      }
      const restored = recover(state.base, value);
      return { state: { committed: restored, composing: false, base: restored }, value: restored, rejected: true };
    }
  }
}
