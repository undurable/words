import { describe, expect, it } from 'vitest';
import { buildReminderIcs, escapeText, firstOccurrence, foldLine, isValidTime } from './reminder';

const now = new Date(2026, 11, 20, 9, 30).getTime(); // local 09:30

const base = {
  time: '08:00',
  url: 'https://words.undurable.com/',
  now,
  summary: 'Undurable Words',
  description: 'Una riga, anche imperfetta.',
};

describe('isValidTime', () => {
  it('accepts HH:mm only', () => {
    expect(isValidTime('08:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('8:00')).toBe(false);
    expect(isValidTime('08:60')).toBe(false);
  });
});

describe('firstOccurrence', () => {
  it('is today when the time is still ahead', () => {
    expect(firstOccurrence('21:15', now)).toEqual(new Date(2026, 11, 20, 21, 15));
  });
  it('is tomorrow when the time has passed or is now', () => {
    expect(firstOccurrence('08:00', now)).toEqual(new Date(2026, 11, 21, 8, 0));
    expect(firstOccurrence('09:30', now)).toEqual(new Date(2026, 11, 21, 9, 30));
  });
  it('rolls over the end of the year', () => {
    expect(firstOccurrence('07:00', new Date(2026, 11, 31, 22, 0).getTime())).toEqual(new Date(2027, 0, 1, 7, 0));
  });
});

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
  });
});

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:ciao')).toBe('SUMMARY:ciao');
  });
  it('folds at 75 octets, counting multi-byte characters', () => {
    const line = 'DESCRIPTION:' + 'è'.repeat(80);
    const parts = foldLine(line).split('\r\n');
    const enc = new TextEncoder();
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => enc.encode(p).length <= 75)).toBe(true);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
  });
});

describe('buildReminderIcs', () => {
  const ics = buildReminderIcs(base);
  const lines = ics.split('\r\n');

  it('is one daily event with an alarm at start, CRLF terminated', () => {
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain('TRIGGER:PT0M');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it('starts at a floating local time, tomorrow here', () => {
    expect(lines).toContain('DTSTART:20261221T080000');
  });

  it('carries the link and escaped text', () => {
    expect(lines).toContain('URL:https://words.undurable.com/');
    expect(lines).toContain('DESCRIPTION:Una riga\\, anche imperfetta.\\nhttps://words.undurable.com/');
  });

  it('has a stable UID, so importing again updates the same event', () => {
    expect(buildReminderIcs({ ...base, time: '19:00' })).toContain('UID:daily-reminder@words.undurable.com');
  });

  it('rejects an invalid time', () => {
    expect(() => buildReminderIcs({ ...base, time: '25:00' })).toThrow();
  });
});
