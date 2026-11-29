import index from 'virtual:combo-index';
import { readBuilderDrafts } from '../lib/builderDraft.js';
import { catalogKey, presetCombo } from '../lib/presetCombos.js';

export const { byVersion: combosByVersion, currentVersion: currentComboVersion, releases } = index;
export const allCombos = [...Object.values(combosByVersion).flat(), ...index.combined];

export function editorDraftCombos() {
  if (!(import.meta.env.DEV && import.meta.env.MODE === 'editor')) return [];
  return readBuilderDrafts().catalogs.flatMap((catalog) => {
    const publishedIds = new Set(
      (combosByVersion[catalog.version] || [])
        .filter(({ release }) => release === catalogKey(catalog))
        .map(({ presetId }) => presetId),
    );
    return catalog.presets
      .filter(({ id }) => !publishedIds.has(id))
      .map((preset) => ({ ...presetCombo(catalog, preset), draft: true }));
  });
}
