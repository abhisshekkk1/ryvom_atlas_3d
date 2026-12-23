import { describe, expect, it } from 'vitest';
import { nextThemePref, resolveTheme } from './appState';

describe('theme preference cycle', () => {
  it('cycles Light -> Dark -> Auto -> Light', () => {
    expect(nextThemePref('light')).toBe('dark');
    expect(nextThemePref('dark')).toBe('auto');
    expect(nextThemePref('auto')).toBe('light');
  });

  it('resolves explicit preferences regardless of system', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('auto follows the system colour scheme', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
  });
});
