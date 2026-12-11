import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_PRESETS,
  buildAccentScale,
  DEFAULT_THEME_CONFIG,
  normalizeHex,
  resolveAccentHex,
} from './theme';

test('normalizeHex normalizes 3-digit and 6-digit hex strings and rejects invalid input', () => {
  assert.equal(normalizeHex('#0F8'), '#00ff88');
  assert.equal(normalizeHex('  #1D4ED8 '), '#1d4ed8');
  assert.equal(normalizeHex('not-a-hex'), '#047857');
});

test('buildAccentScale generates full 50-900 shade spectrum from base hex', () => {
  const scale = buildAccentScale('#1d4ed8');
  assert.equal(scale[600], '#1d4ed8');
  assert.equal(scale[700], '#1d4ed8');
  assert.match(scale[50], /^#[0-9a-f]{6}$/);
  assert.match(scale[900], /^#[0-9a-f]{6}$/);
  assert.notEqual(scale[50], scale[700]);
  assert.notEqual(scale[900], scale[700]);
});

test('resolveAccentHex selects preset hex or custom hex accurately', () => {
  assert.equal(resolveAccentHex(DEFAULT_THEME_CONFIG), ACCENT_PRESETS[0].hex);
  assert.equal(
    resolveAccentHex({ ...DEFAULT_THEME_CONFIG, accentPresetId: 'indigo' }),
    '#4338ca'
  );
  assert.equal(
    resolveAccentHex({
      ...DEFAULT_THEME_CONFIG,
      accentPresetId: 'custom',
      customAccentHex: '#7C3AED',
    }),
    '#7c3aed'
  );
});
