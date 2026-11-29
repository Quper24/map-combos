import { attachPresetFiles, combinedPresetPairs, presetCombo } from '../lib/presetCombos.js';

const archives = import.meta.glob('../../content/combos/*.json', { import: 'default' });
const releases = import.meta.glob('../../content/combo-builder/*.json', { import: 'default' });
const presets = import.meta.glob('../../content/combo-builder/presets/*.json', {
  import: 'default',
});
const catalogLoads = new Map();
const publishedCatalogLoads = new Map();
const comboLoads = new Map();

export function loadBuilderCatalog(key) {
  if (!catalogLoads.has(key)) {
    catalogLoads.set(key, releases[`../../content/combo-builder/${key}.json`]());
  }
  return catalogLoads.get(key);
}

export function loadBuilderPreset(catalog, { id, file }) {
  const inline = catalog.presets.find((preset) => preset.id === id);
  if (inline) return inline;
  return presets[`../../content/combo-builder/presets/${file}`]().then(({ preset }) => preset);
}

function loadPublishedCatalog(key) {
  if (!publishedCatalogLoads.has(key)) {
    const [game, version] = key.split('-');
    const presetLoaders = Object.entries(presets)
      .filter(
        ([path]) =>
          path.startsWith(`../../content/combo-builder/presets/${game}-`) &&
          path.endsWith(`-${version}.json`),
      )
      .map(([, load]) => load());
    publishedCatalogLoads.set(
      key,
      Promise.all([loadBuilderCatalog(key), ...presetLoaders]).then(
        ([catalog, ...files]) => attachPresetFiles([catalog], files)[0],
      ),
    );
  }
  return publishedCatalogLoads.get(key);
}

export function loadComboDetails(card) {
  if (!comboLoads.has(card.id)) {
    const detail = card.release
      ? loadPublishedCatalog(card.release).then((catalog) => {
          const preset =
            catalog.presets.find(({ id }) => id === card.presetId) ||
            combinedPresetPairs(catalog).find(({ preset }) => preset.id === card.presetId)?.preset;
          return preset && presetCombo(catalog, preset);
        })
      : archives[`../../content/combos/v${card.version_game}.json`]().then((rows) =>
          rows.find(({ id }) => id === card.id),
        );
    comboLoads.set(card.id, detail);
  }
  return comboLoads.get(card.id);
}
