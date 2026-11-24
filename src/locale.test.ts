import { describe, expect, it } from 'vitest';
import { formatLongDate, languageLocale } from './locale';

describe('locale formatting', () => {
  it('maps active UI languages to deterministic locales', () => {
    expect(languageLocale('en')).toBe('en-US');
    expect(languageLocale('es')).toBe('es-US');
  });
  it('formats dashboard dates in the selected language', () => {
    expect(formatLongDate('2026-11-23','en').toLowerCase()).toContain('november');
    expect(formatLongDate('2026-11-23','es').toLowerCase()).toContain('noviembre');
  });
});
