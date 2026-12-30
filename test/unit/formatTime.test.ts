import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from '../../app/utils/formatTime';

describe('formatRelativeTime', () => {
  const baseMs = Date.parse('2026-12-30T12:00:00.000Z');

  it('formats times under one minute as Just now', () => {
    expect(formatRelativeTime('2026-12-30T11:59:30.000Z', baseMs)).toBe('Just now');
  });

  it('formats minutes, hours, and days ago accurately', () => {
    expect(formatRelativeTime('2026-12-30T11:45:00.000Z', baseMs)).toBe('15m ago');
    expect(formatRelativeTime('2026-12-30T09:00:00.000Z', baseMs)).toBe('3h ago');
    expect(formatRelativeTime('2026-12-27T12:00:00.000Z', baseMs)).toBe('3d ago');
  });

  it('formats dates older than 7 days as a localized date string', () => {
    const formatted = formatRelativeTime('2026-12-10T12:00:00.000Z', baseMs);
    expect(formatted).not.toContain('ago');
    expect(formatted).not.toBe('Just now');
    expect(formatted.length).toBeGreaterThan(0);
  });

  it('returns raw input for invalid date strings', () => {
    expect(formatRelativeTime('not-a-date', baseMs)).toBe('not-a-date');
  });
});
