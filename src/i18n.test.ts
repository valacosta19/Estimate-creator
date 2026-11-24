import { describe, expect, it } from 'vitest';
import { copy } from './i18n';

describe('interface translations', () => {
  it('keeps English and Spanish dictionaries in exact key parity', () => {
    expect(Object.keys(copy.es).sort()).toEqual(Object.keys(copy.en).sort());
  });
  it('localizes the custom drawing workflow', () => {
    expect(copy.en.customOutline).not.toBe(copy.es.customOutline);
    expect(copy.es.finishOutline).toContain('contorno');
    expect(copy.es.placingDownspout).toContain('canaleta');
  });
  it('uses a settings-specific save action in both languages', () => {
    expect(copy.en.saveSettings).toBe('Save settings');
    expect(copy.es.saveSettings).toBe('Guardar configuración');
    expect(copy.en.saveSettings).not.toBe(copy.en.save);
    expect(copy.es.saveSettings).not.toBe(copy.es.save);
  });
});
