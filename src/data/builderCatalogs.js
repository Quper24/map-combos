import { attachPresetFiles } from '../lib/presetCombos.js';

const newestFirst = (left, right) => Number(right.split('.')[1]) - Number(left.split('.')[1]);

export const builderCatalogs = attachPresetFiles(
  Object.values(
    import.meta.glob('../../content/combo-builder/*.json', { eager: true, import: 'default' }),
  ),
  Object.values(
    import.meta.glob('../../content/combo-builder/presets/*.json', {
      eager: true,
      import: 'default',
    }),
  ),
).sort((a, b) => newestFirst(a.version, b.version) || b.game.localeCompare(a.game));
