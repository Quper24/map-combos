import test from 'node:test';
import assert from 'node:assert/strict';
import { comboSize, formatComboSize } from '../src/lib/comboSize.js';
import { resolveCombo } from '../src/lib/comboBuilder.js';

test('size counts actual selected files including automatic dependencies and unknown files', () => {
  const catalog = {
    entries: [
      { id: 'map', type: 'map', files: ['a'], requires: ['fix'] },
      { id: 'fix', type: 'fix', files: ['b'] },
    ],
    order: [{ key: 'a', sizeBytes: 1073741824 }, { key: 'b' }],
    conflicts: [],
  };
  const full = comboSize(resolveCombo(catalog, ['map']).files);
  assert.deepEqual(full, { bytes: 1073741824, missing: 1, count: 2 });
  assert.match(formatComboSize(full, (s) => s), /Известный размер.*1.*Нет данных.*1/);
  assert.equal(formatComboSize(comboSize([]), (s) => s), '');
  assert.equal(formatComboSize(comboSize([{}]), (s) => s), 'Размер файлов неизвестен');
  assert.match(formatComboSize(comboSize([{ sizeBytes: 0 }]), (s) => s), /^Размер файлов/);
});
