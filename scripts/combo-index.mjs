import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { resolveCombo } from '../src/lib/comboBuilder.js';
import { comboSize } from '../src/lib/comboSize.js';
import {
  attachPresetFiles,
  catalogKey,
  combinedPresetPairs,
  presetCombo,
  presetFileName,
} from '../src/lib/presetCombos.js';

const directories = ['content/combos', 'content/combo-builder', 'content/combo-builder/presets'];
const indexId = 'virtual:combo-index';

export const loadJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function readContentRecords(dir, watch = () => {}) {
  watch(dir);
  return Promise.all(
    (await readdir(dir))
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map((name) => {
        const path = resolve(dir, name);
        watch(path);
        return loadJson(path);
      }),
  );
}

const newestFirst = (left, right) => right.localeCompare(left, 'en', { numeric: true });

function comboCard({
  id,
  slug,
  aliases,
  title,
  version_game,
  version,
  tags,
  preview,
  date,
  boosty,
  hiddenFromCatalog,
  builder,
}) {
  return {
    id,
    slug,
    aliases,
    title,
    version_game,
    version,
    tags,
    preview,
    date,
    boosty,
    hiddenFromCatalog,
    ...(builder && { release: catalogKey(builder.catalog), presetId: builder.preset.id }),
  };
}

export async function readComboIndex(root = '.', watch) {
  const [archives, releases, presets] = await Promise.all(
    directories.map((dir) => readContentRecords(resolve(root, dir), watch)),
  );
  const sitePath = resolve(root, 'content/site.json');
  watch?.(sitePath);
  const site = await loadJson(sitePath);
  const catalogs = attachPresetFiles(releases, presets).sort(
    (a, b) => newestFirst(a.version, b.version) || b.game.localeCompare(a.game),
  );
  const archivesByVersion = {};
  for (const rows of archives) {
    for (const row of rows) (archivesByVersion[row.version_game] ??= []).push(comboCard(row));
  }
  const published = {};
  const combined = [];
  for (const catalog of catalogs) {
    for (const preset of catalog.presets) {
      (published[catalog.version] ??= []).push({
        ...comboCard(presetCombo(catalog, preset)),
        size: comboSize(
          resolveCombo(
            catalog,
            preset.tags?.includes('server')
              ? preset.selection.filter((id) => !preset.optionalSelection?.includes(id))
              : preset.selection,
            { server: preset.tags?.includes('server') },
          ).files,
        ),
        presetFile: presetFileName(catalog, preset),
      });
    }
    for (const { preset } of combinedPresetPairs(catalog)) {
      if (!resolveCombo(catalog, preset.selection).conflicts.length) {
        combined.push({
          ...comboCard(presetCombo(catalog, preset)),
          size: comboSize(resolveCombo(catalog, preset.selection).files),
        });
      }
    }
  }
  return {
    byVersion: { ...archivesByVersion, ...published },
    combined,
    currentVersion: [site.currentGameVersion, ...Object.keys(published)].sort(newestFirst)[0],
    releases: catalogs.map(({ game, version }) => ({ game, version })),
  };
}

export function comboIndex() {
  const moduleId = '\0' + indexId;
  let root;
  let building;
  return {
    name: 'combo-index',
    configResolved(config) {
      root = config.root;
      building = config.command === 'build';
    },
    resolveId(id) {
      if (id === indexId) return moduleId;
    },
    async load(id) {
      if (id !== moduleId) return;
      // In dev, Vite treats files added by addWatchFile as module imports.
      // The dev server already watches content changes in configureServer.
      const index = await readComboIndex(
        root,
        building ? (file) => this.addWatchFile(file) : undefined,
      );
      return `export default ${JSON.stringify(index)};`;
    },
    configureServer(server) {
      server.watcher.on('all', (event, file) => {
        if (!['add', 'change', 'unlink'].includes(event) || !file.endsWith('.json')) return;
        const path = resolve(file);
        if (
          path !== resolve(root, 'content/site.json') &&
          !directories.some((dir) => resolve(path, '..') === resolve(root, dir))
        )
          return;
        const module = server.moduleGraph.getModuleById(moduleId);
        if (!module) return;
        server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}
