import { describe, expect, it } from 'vitest';
import { guardReducer, initialGuard, type GuardEvent, type GuardState } from './guard';

function run(events: GuardEvent[], start: GuardState = initialGuard()) {
  let state = start;
  const results = events.map((e) => {
    const r = guardReducer(state, e);
    state = r.state;
    return r;
  });
  return { state, results, last: results[results.length - 1]! };
}

describe('guardReducer: typing', () => {
  it('accepts appended text', () => {
    const { state, last } = run([
      { type: 'input', value: 'C' },
      { type: 'input', value: 'Ci' },
      { type: 'input', value: 'Ciao ' },
    ]);
    expect(last).toMatchObject({ value: 'Ciao ', rejected: false });
    expect(state.committed).toBe('Ciao ');
  });
});

describe('guardReducer: delete', () => {
  it('restores text after a deletion', () => {
    const { state, last } = run([{ type: 'input', value: 'Cia' }], initialGuard('Ciao'));
    expect(last).toMatchObject({ value: 'Ciao', rejected: true });
    expect(state.committed).toBe('Ciao');
  });

  it('restores text after clearing everything', () => {
    const { last } = run([{ type: 'input', value: '' }], initialGuard('Ciao mondo'));
    expect(last).toMatchObject({ value: 'Ciao mondo', rejected: true });
  });
});

describe('guardReducer: replace', () => {
  it('undoes autocorrect of earlier text but keeps the new suffix', () => {
    // "mondi" corrected to "mondo" while a space is typed.
    const { state, last } = run([{ type: 'input', value: 'Ciao mondo ' }], initialGuard('Ciao mondi'));
    expect(last).toMatchObject({ value: 'Ciao mondi ', rejected: true });
    expect(state.committed).toBe('Ciao mondi ');
  });

  it('undoes a same-length replacement without adding anything', () => {
    const { last } = run([{ type: 'input', value: 'Ciao Mondo' }], initialGuard('Ciao mondo'));
    expect(last).toMatchObject({ value: 'Ciao mondo', rejected: true });
  });

  it('undoes a change in the middle while text is also appended', () => {
    const { last } = run([{ type: 'input', value: 'Ciao XXndo, sì' }], initialGuard('Ciao mondo'));
    expect(last).toMatchObject({ value: 'Ciao mondo, sì', rejected: true });
  });
});

describe('guardReducer: composition', () => {
  it('lets the composing span at the end change freely', () => {
    const { state, results } = run(
      [
        { type: 'compositionstart' },
        { type: 'input', value: 'Ciao m' },
        { type: 'input', value: 'Ciao mo' },
        { type: 'input', value: 'Ciao m' }, // the keyboard revises its own span
        { type: 'input', value: 'Ciao mondo' },
        { type: 'compositionend', value: 'Ciao mondo' },
      ],
      initialGuard('Ciao '),
    );
    expect(results.every((r) => !r.rejected)).toBe(true);
    expect(state).toEqual({ committed: 'Ciao mondo', composing: false, base: 'Ciao mondo' });
  });

  it('does not commit during composition', () => {
    const { state } = run([{ type: 'compositionstart' }, { type: 'input', value: 'Ciao mo' }], initialGuard('Ciao '));
    expect(state.committed).toBe('Ciao ');
    expect(state.composing).toBe(true);
  });

  it('blocks composition that reaches into committed text', () => {
    const { last } = run(
      [{ type: 'compositionstart' }, { type: 'input', value: 'Cia' }],
      initialGuard('Ciao '),
    );
    expect(last).toMatchObject({ value: 'Ciao ', rejected: true });
  });

  it('repairs a compositionend that rewrote earlier text', () => {
    const { state, last } = run(
      [{ type: 'compositionstart' }, { type: 'compositionend', value: 'Ciao Mondo' }],
      initialGuard('Ciao mond'),
    );
    expect(last).toMatchObject({ value: 'Ciao mondo', rejected: true });
    expect(state.composing).toBe(false);
  });

  it('accepts a whole word inserted by prediction', () => {
    const { last } = run([{ type: 'input', value: 'Ciao mondo ' }], initialGuard('Ciao '));
    expect(last).toMatchObject({ value: 'Ciao mondo ', rejected: false });
  });
});

describe('guardReducer: reset', () => {
  it('starts over from a given value', () => {
    const { state, last } = run([{ type: 'reset' }], initialGuard('vecchio'));
    expect(last.value).toBe('');
    expect(state).toEqual(initialGuard());
  });
});
