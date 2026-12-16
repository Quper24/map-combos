import test from 'node:test';
import assert from 'node:assert/strict';
import { removeEntryFromPresets, validateCatalog } from '../src/lib/comboBuilder.js';

test('removing a mod clears preset selections and preserves release history', () => {
  const entry = (id, shareIndex) => ({ id, shareIndex, title: id, type: 'mod', files: [] });
  const release = { version: '1', date: '2026-12-16', entries: [{ id: 'ikarus', title: 'Ikarus' }] };
  const before = { game: 'ets2', version: '1.62', order: [], conflicts: [], entries: [entry('ikarus', 0), entry('other', 1)], presets: [
    { id: 'best', title: 'Best', selection: ['ikarus', 'other'], releases: [release] },
    { id: 'server', title: 'Server', selection: ['ikarus', 'other'], optionalSelection: ['ikarus'], tags: ['server'] },
  ] };
  validateCatalog(before, true);
  const after = { ...before, entries: before.entries.filter(e => e.id !== 'ikarus'), retiredIds: ['ikarus'], presets: removeEntryFromPresets(before.presets, 'ikarus') };
  validateCatalog(after, true);
  assert.deepEqual(after.presets[0].selection, ['other']);
  assert.deepEqual(after.presets[1].optionalSelection, []);
  assert.deepEqual(after.presets[0].releases, [release]);
  assert.deepEqual(before.presets[0].selection, ['ikarus', 'other']);
});
