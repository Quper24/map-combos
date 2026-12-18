import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { restorePublishedPresetMetadata } from '../src/lib/builderDraft.js';
import {
  addToCombo,
  catalogWithoutDlc,
  catalogDate,
  entryBadge,
  fileDownloadLink,
  isSelectable,
  mergeModOrders,
  moveMod,
  parseModOrder,
  reconcilePresetSelections,
  removeFromCombo,
  removePaidEntries,
  replaceEntryFiles,
  resolveCombo,
  serializeModOrder,
  validateCatalog,
} from '../src/lib/comboBuilder.js';
import { replaceActiveMods } from '../src/lib/profileMods.js';
import {
  attachPresetFiles,
  comboPath,
  presetCombo,
  presetFileName,
  isCatalogCombo,
  combinedPresetPairs,
} from '../src/lib/presetCombos.js';
import { diffPresetEntries, preparePresetRelease, recentPresetUpdates } from '../src/lib/presetReleases.js';

test('only the two latest release changes are highlighted, with the newest taking priority', () => {
  const entry = (id, version) => ({ id, version });
  const releases = [
    { date: '2026-12-01', entries: [entry('unchanged', '1'), entry('twice', '1')] },
    { date: '2026-12-08', entries: [entry('unchanged', '1'), entry('twice', '2'), entry('added', '1')] },
    { date: '2026-12-15', entries: [entry('unchanged', '1'), entry('twice', '3'), entry('added', '1')] },
  ];
  assert.deepEqual(recentPresetUpdates(releases), new Map([
    ['added', { date: '2026-12-08', latest: false, badge: 'NEW' }],
    ['twice', { date: '2026-12-15', latest: true, badge: 'UPDATE' }],
  ]));
  assert.equal(recentPresetUpdates(releases.slice(0, 1)).size, 0);
});
import {
  comboSharePath,
  readSharedSelection,
  restoreSharedSelection,
} from '../src/lib/comboShare.js';
import { fileImage } from '../src/pages/ComboBuilder/downloads.js';

const filesFor = (id) =>
  readFileSync(new URL(`../public/profiles/1.61/${id}-map-161.txt`, import.meta.url), 'utf8')
    .replaceAll('\r\n', '\n')
    .trimEnd();

test('merging Mega Boosty and Mega preserves both orders and the saved file names', () => {
  const sources = ['mega-boosty', 'mega'].map(filesFor);
  const lists = sources.map(parseModOrder);
  const savedByKey = new Map(lists[0].map((file) => [file.key, file]));
  const { order, orderConflict } = mergeModOrders(...lists);
  assert.equal(orderConflict, false);
  const keys = new Set(lists.flat().map(({ key }) => key));
  assert.equal(order.length, keys.size);
  for (const [i, files] of lists.entries()) {
    assert.equal(serializeModOrder(files), sources[i]);
    const wanted = new Set(files.map(({ key }) => key));
    assert.deepEqual(
      order.filter(({ key }) => wanted.has(key)),
      files.map((file) => savedByKey.get(file.key) ?? file),
    );
  }
});

test('when shared files disagree, the chosen order wins and saved file metadata survives', () => {
  const saved = [
    { key: 'a', name: 'A', filename: 'a.scs' },
    { key: 'b', name: 'B' },
  ];
  const incoming = [
    { key: 'b', name: 'B' },
    { key: 'c', name: 'C' },
    { key: 'a', name: 'A from import' },
  ];
  assert.deepEqual(mergeModOrders(saved, incoming), {
    order: [incoming[1], ...saved],
    orderConflict: true,
  });
  assert.deepEqual(mergeModOrders(saved, incoming, true).order, [saved[1], incoming[1], saved[0]]);
  assert.deepEqual(moveMod(saved, 'a', 'b', true), [saved[1], saved[0]]);
  assert.deepEqual(moveMod(saved, 'b', 'a', false), [saved[1], saved[0]]);
});

test('a new file takes the old slot and inherits the image and link, while the same preset and dependencies still resolve', () => {
  const old = {
    key: 'sibir-fv',
    name: 'Old FV',
    filename: 'old.scs',
    image: '/img/fv.webp',
    link: 'https://example.org/fv',
  };
  const other = { key: 'kazakhstan', name: 'Kazakhstan' };
  const updated = { key: 'fv-v2', name: 'New FV', filename: 'fv-v2.scs' };
  const { order, files } = replaceEntryFiles(
    [old, other, updated],
    [old.key, updated.key],
    new Map([[old.key, updated.key]]),
  );
  assert.deepEqual(order, [{ ...updated, image: old.image, link: old.link }, other]);
  assert.deepEqual(files, [updated.key]);
  const next = {
    ...catalog,
    order: catalog.order.map((file) => (file.key === old.key ? order[0] : file)),
    entries: catalog.entries.map((entry) =>
      entry.id === 'sibir-fv' ? { ...entry, files } : entry,
    ),
  };
  validateCatalog(next);
  const result = resolveCombo(next, next.presets[0].selection);
  assert.ok(result.active.has('fv-connector'));
  assert.ok(result.files.some((file) => file.key === updated.key));
  assert.throws(
    () =>
      replaceEntryFiles(
        [old, other, updated],
        [old.key, other.key],
        new Map([
          [old.key, updated.key],
          [other.key, updated.key],
        ]),
      ),
    /отдельный новый файл/,
  );
});

test('badges do not expire and only updates after the added date take precedence', () => {
  const entry = { addedAt: '2026-11-08', updatedAt: '2026-11-10' };
  assert.equal(catalogDate(new Date('2026-11-08T21:00:00Z')), '2026-11-09');
  assert.equal(entryBadge(entry, '2026-11-07'), '');
  assert.equal(entryBadge(entry, '2026-11-09'), 'NEW');
  assert.equal(entryBadge(entry, '2026-11-10'), 'UPDATE');
  assert.equal(entryBadge(entry, '2026-11-12'), 'UPDATE');
  assert.equal(entryBadge(entry, '2026-11-13'), 'UPDATE');
  assert.equal(entryBadge({ addedAt: entry.addedAt }, '2026-11-10'), 'NEW');
  assert.equal(entryBadge({ addedAt: entry.addedAt }, '2026-11-11'), 'NEW');
  const sameDay = { addedAt: entry.addedAt, updatedAt: entry.addedAt };
  assert.equal(entryBadge(sameDay, '2026-11-08'), 'NEW');
  assert.equal(entryBadge(sameDay, '2026-11-10'), 'NEW');
  assert.equal(entryBadge(sameDay, '2026-11-11'), 'NEW');
  assert.equal(entryBadge({ updatedAt: entry.updatedAt }, '2026-11-10'), 'UPDATE');
  assert.equal(entryBadge({}, '2026-11-08'), '');
  for (const dates of [
    { addedAt: '2026-02-30' },
    { addedAt: '2026-11-08', updatedAt: '2026-11-07' },
  ]) {
    assert.throws(
      () =>
        validateCatalog({
          ...catalog,
          entries: [{ ...entries[0], ...dates }, ...entries.slice(1)],
        }),
      /entry dates/,
    );
  }
});

let nextTestShareIndex = 0;
const makeEntry = (id, type = 'map', options = {}) => ({
  id,
  shareIndex: nextTestShareIndex++,
  type,
  title: id,
  files: [id],
  link: 'https://example.org',
  ...options,
});

test('a combined garage fix replaces the individual fixes when both maps are active', () => {
  const entries = [
    makeEntry('alaska'),
    makeEntry('expansion'),
    makeEntry('alaska-garage', 'fix', { requires: ['alaska'] }),
    makeEntry('expansion-garage', 'fix', { requires: ['expansion'] }),
    makeEntry('combined-garage', 'fix', {
      requires: ['alaska', 'expansion'],
      replaces: ['alaska-garage', 'expansion-garage'],
    }),
  ];
  const catalog = {
    game: 'ats',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
    presets: [],
  };
  validateCatalog(catalog);

  for (const [selection, expected] of [
    [[], []],
    [['alaska'], ['alaska', 'alaska-garage']],
    [['expansion'], ['expansion', 'expansion-garage']],
    [
      ['alaska', 'expansion'],
      ['alaska', 'expansion', 'combined-garage'],
    ],
  ]) {
    assert.deepEqual(
      resolveCombo(catalog, selection).files.map(({ key }) => key),
      expected,
    );
  }
});

test('an active map disables its optional fix and fixes that depend on it', () => {
  const entries = [
    makeEntry('reforma'),
    makeEntry('baja', 'map', { requires: ['reforma'] }),
    makeEntry('punta-prieta', 'fix', { requires: ['reforma'], disabledByMaps: ['baja'] }),
    makeEntry('garage', 'fix', { requires: ['punta-prieta'] }),
  ];
  const catalog = {
    game: 'ats',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
    presets: [],
  };
  validateCatalog(catalog);
  assert.deepEqual(
    resolveCombo(catalog, ['reforma']).files.map(({ key }) => key),
    ['reforma', 'punta-prieta', 'garage'],
  );
  assert.deepEqual(
    resolveCombo(catalog, ['baja']).files.map(({ key }) => key),
    ['reforma', 'baja'],
  );
});

test('download links prefer the shared link for a single file and individual links for multiple files', () => {
  const sharedLink = 'https://example.test/mod';
  const individualLink = 'https://example.test/file';
  const single = { link: sharedLink, files: ['part1'] };
  const multipart = { ...single, files: ['part1', 'part2'] };
  assert.equal(fileDownloadLink({ link: individualLink, entry: single }), sharedLink);
  assert.equal(
    fileDownloadLink({ link: individualLink, entry: { ...single, link: undefined } }),
    individualLink,
  );
  assert.equal(fileDownloadLink({ link: individualLink, entry: multipart }), individualLink);
  assert.equal(fileDownloadLink({ entry: multipart }), sharedLink);
});

test('a multipart mod uses distinct load-order images and shares one entry and download link', () => {
  const parts = ['Definition', 'Map', 'Assets', 'Models'];
  const order = parts.map((part) => ({
    key: part.toLowerCase(),
    name: `ProMods Canada ${part} Package`,
    image: `/img/canada-${part.toLowerCase()}.webp`,
  }));
  const canada = makeEntry('promods-canada', 'map', {
    title: 'ProMods Canada',
    image: '/img/canada-cover.webp',
    files: order.map(({ key }) => key),
  });
  const { files } = resolveCombo({ order, entries: [canada], conflicts: [] }, [canada.id]);
  assert.deepEqual(
    files.map(fileImage),
    order.map(({ image }) => image),
  );
  assert.deepEqual(
    files.map(({ name }) => name),
    order.map(({ name }) => name),
  );
  assert.ok(files.every((file) => !file.link && file.entry.link === canada.link));
  assert.equal(fileImage({ ...files[0], image: undefined }), undefined);
  assert.equal(fileImage({ entry: { ...canada, files: ['definition'] } }), canada.image);
});
const entries = [
  makeEntry('eurafrica', 'map', { files: ['eurafrica-base', 'eurafrica-models'] }),
  makeEntry('maghreb'),
  makeEntry('sibir-fv', 'map', { family: 'SibirMap', variant: 'FV' }),
  makeEntry('sibir-sv', 'map', { family: 'SibirMap', variant: 'SV', paid: true }),
  makeEntry('kazakhstan'),
  makeEntry('fv-connector', 'connector', { requires: ['sibir-fv', 'kazakhstan'] }),
  makeEntry('sv-connector', 'connector', { requires: ['sibir-sv', 'kazakhstan'] }),
  makeEntry('sv-fix', 'fix', { requires: ['sv-connector'] }),
];
const catalog = {
  game: 'ets2',
  version: '1.62',
  entries,
  order: entries.flatMap(({ files }) => files.map((key) => ({ key, name: key }))),
  conflicts: [{ entries: ['eurafrica', 'maghreb'], reason: 'Overlapping map sectors' }],
  presets: [
    {
      id: 'mega',
      title: 'Mega',
      boosty: 'https://boosty.to/example',
      profile: 'https://example.org/profile.zip',
      selection: ['eurafrica', 'sibir-fv', 'kazakhstan'],
    },
  ],
};

test('published presets produce unique catalog cards with game tags, cover and ready profile', () => {
  const preset = {
    ...catalog.presets[0],
    tags: ['server', 'convoy', 'boosty'],
    video: 'https://youtu.be/6UWd6wJa7s8',
    image: '/img/cover.webp',
    updatedAt: '2026-11-08',
  };
  const ats = { ...catalog, game: 'ats', presets: [preset] };
  validateCatalog(ats);
  const card = presetCombo(ats, preset);
  assert.equal(card.id, 'ats-1-62-mega');
  assert.notEqual(card.id, presetCombo(catalog, preset).id);
  assert.notEqual(card.id, presetCombo({ ...ats, version: '1.63' }, preset).id);
  assert.deepEqual(card.tags, ['ats', 'server', 'convoy', 'boosty']);
  assert.equal(card.version_game, '1.62');
  assert.equal(card.date, '08.11.2026');
  assert.equal(card.preview, preset.image);
  assert.equal(card.profile, preset.profile);
  assert.equal(card.boosty, preset.boosty);
  const draft = { ...ats, presets: [{ ...preset, profile: undefined }] };
  assert.doesNotThrow(() => validateCatalog(draft, true));
  assert.doesNotThrow(() => validateCatalog(draft));
  assert.throws(
    () => validateCatalog({ ...ats, presets: [{ ...preset, video: 'http://example.org/video' }] }),
    /HTTPS-ссылку на видеообзор/,
  );
  assert.throws(
    () => validateCatalog({ ...ats, presets: [{ ...preset, tags: ['ats'] }] }),
    /metadata/,
  );
});

test('catalog visibility survives JSON export and keeps hidden presets available to the builder', () => {
  const hidden = { ...catalog.presets[0], hiddenFromCatalog: true };
  const exported = JSON.parse(JSON.stringify({ ...catalog, presets: [hidden] }));
  validateCatalog(exported);
  validateCatalog(exported, true);
  const record = presetCombo(exported, exported.presets[0]);
  assert.equal(record.hiddenFromCatalog, true);
  assert.deepEqual([record].filter(isCatalogCombo), []);
  assert.equal(record.builder.preset.id, hidden.id);
  assert.ok(resolveCombo(exported, hidden.selection).files.length);
  assert.equal(comboPath(record), `/${record.slug}`);
  assert.equal(isCatalogCombo(presetCombo(catalog, catalog.presets[0])), true);
  assert.equal(isCatalogCombo(presetCombo(catalog, { ...hidden, hiddenFromCatalog: false })), true);
  assert.throws(
    () => validateCatalog({ ...catalog, presets: [{ ...hidden, hiddenFromCatalog: 'true' }] }),
    /metadata/,
  );
});

test('named map and mod combo files use the same release catalog and preserve their card IDs', () => {
  const { version, presets, ...shared } = catalog;
  const game = 'ats';
  const mod = makeEntry('graphics', 'mod');
  const base = {
    ...shared,
    game,
    version,
    entries: [...shared.entries, mod],
    order: [...shared.order, { key: mod.id, name: mod.title }],
    presets: [],
  };
  const mapPreset = {
    ...presets[0],
    id: 'ats-quper-map-combo-1-62',
    fileSlug: 'quper-map',
    version: '1.2',
  };
  const modPreset = { ...presets[0], id: 'mods', fileSlug: 'quper-mods', selection: [mod.id] };
  const files = [mapPreset, modPreset].map((preset) => ({ game, version, preset }));
  assert.equal(presetFileName(base, mapPreset), 'ats-quper-map-1.62.json');
  assert.equal(presetFileName(base, modPreset), 'ats-quper-mods-1.62.json');
  const [combined] = attachPresetFiles([base], files);
  validateCatalog(combined);
  assert.deepEqual(base.presets, []);
  const mapCard = presetCombo(combined, mapPreset);
  assert.equal(mapCard.version, '1.2');
  assert.equal(mapCard.version_game, version);
  assert.equal(presetCombo(combined, modPreset).version, undefined);
  assert.equal(mapCard.id, 'ats-1-62-ats-quper-map-combo-1-62');
  assert.equal(presetCombo(combined, { ...mapPreset, fileSlug: undefined }).id, mapCard.id);
  assert.equal(comboPath(mapCard), '/ats-quper-map-162');
  assert.equal(comboPath(presetCombo(combined, modPreset)), '/ats-quper-mods-162');
  assert.equal(comboPath({ ...mapCard, draft: true }), '/combos/ats-1-62-ats-quper-map-combo-1-62');
  assert.equal(comboPath({ id: 'quper-map-161' }), '/combos/quper-map-161');
  assert.deepEqual(
    resolveCombo(combined, modPreset.selection).files.map(({ key }) => key),
    [mod.id],
  );
  assert.throws(() => attachPresetFiles([base], [...files, files[0]]), /нескольких файлах/);
  assert.throws(
    () => attachPresetFiles([base], [{ ...files[0], version: '1.63' }]),
    /каталог для сборки не найден/,
  );
  assert.throws(
    () =>
      validateCatalog({
        ...combined,
        presets: [mapPreset, { ...modPreset, fileSlug: mapPreset.fileSlug }],
      }),
    /Имя файла сборки уже используется/,
  );
  assert.throws(
    () => validateCatalog({ ...combined, presets: [{ ...mapPreset, version: 1.2 }] }),
    /Invalid combo version/,
  );
});

test('additional hidden mod packs get distinct combined URLs without changing the main pack URL', () => {
  const entries = [makeEntry('map'), makeEntry('graphics', 'mod')];
  const map = { id: 'map', fileSlug: 'quper-map', title: 'Map', selection: ['map'] };
  const mods = { id: 'mods', title: 'Mods', selection: ['graphics'] };
  const hidden = { ...mods, id: 'extra-mods', hiddenFromCatalog: true };
  const base = {
    game: 'ets2',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
  };
  for (const presets of [
    [map, mods, hidden],
    [hidden, map, mods],
  ]) {
    const release = {
      ...base,
      presets: presets.map((preset) => ({
        ...preset,
        boosty: 'https://boosty.to/qupersimulator',
        profile: 'https://example.org/profile.zip',
      })),
    };
    validateCatalog(release);
    const pairs = combinedPresetPairs(release);
    assert.equal(new Set(pairs.map(({ preset }) => preset.slug)).size, 2);
    assert.equal(
      pairs.find(({ modPreset }) => modPreset.id === mods.id).preset.slug,
      'ets2-quper-map-mods-162',
    );
    assert.equal(
      pairs.find(({ modPreset }) => modPreset.id === hidden.id).preset.slug,
      'ets2-quper-map-mods-extra-mods-162',
    );
  }
});

test('an older editor draft recovers its published filename and releases without losing local edits', () => {
  const id = 'ats-quper-map-combo-1-62';
  const edited = { ...catalog.presets[0], id, title: 'Local changes' };
  const draft = { ...catalog, game: 'ats', presets: [edited] };
  const releases = [{ version: '1.2.1', date: '2026-11-11', entries: [] }];
  const published = {
    ...draft,
    presets: [{ ...catalog.presets[0], id, fileSlug: 'quper-map', releases }],
  };

  const [restored] = restorePublishedPresetMetadata(draft, [published]).presets;
  assert.deepEqual(restored, { ...edited, fileSlug: 'quper-map', releases });
  assert.equal(presetFileName(draft, restored), 'ats-quper-map-1.62.json');
  assert.equal(restorePublishedPresetMetadata(draft, [{ ...published, version: '1.63' }]), draft);

  const newer = { version: '1.3', date: '2026-11-12', entries: [] };
  const custom = { ...edited, fileSlug: 'custom', releases: [...releases, newer] };
  const conflicting = { ...edited, id: 'other', fileSlug: 'quper-map' };
  assert.deepEqual(
    restorePublishedPresetMetadata({ ...draft, presets: [custom] }, [published]).presets,
    [custom],
  );
  assert.deepEqual(
    restorePublishedPresetMetadata({ ...draft, presets: [edited, conflicting] }, [published])
      .presets,
    [{ ...edited, releases }, conflicting],
  );
});

test('an ETS2 export records one entry per mod and compares releases by stable ID', () => {
  const draft = { ...catalog.presets[0], version: '1.0' };
  const { preset: first } = preparePresetRelease(catalog, draft, '2026-11-12');
  assert.deepEqual(
    first.releases[0].entries.map(({ id }) => id),
    ['eurafrica', 'sibir-fv', 'kazakhstan', 'fv-connector'],
  );
  validateCatalog({ ...catalog, presets: [first] });

  const updatedCatalog = {
    ...catalog,
    entries: entries.map((entry) =>
      entry.id === 'kazakhstan' ? { ...entry, version: '2.0' } : entry,
    ),
  };
  const changed = { ...first, selection: ['sibir-sv', 'kazakhstan'] };
  assert.deepEqual(preparePresetRelease(updatedCatalog, changed, '2026-11-13'), {
    preset: changed,
    needsVersion: true,
  });
  const { preset: second } = preparePresetRelease(
    updatedCatalog,
    { ...changed, version: '1.1' },
    '2026-11-13',
  );
  const diff = diffPresetEntries(first.releases[0].entries, second.releases[1].entries);
  assert.deepEqual(
    diff.added.map(({ id }) => id),
    ['sibir-sv', 'sv-connector', 'sv-fix'],
  );
  assert.deepEqual(
    diff.removed.map(({ id }) => id),
    ['eurafrica', 'sibir-fv', 'fv-connector'],
  );
  assert.deepEqual(diff.versionChanges, [
    {
      entry: { id: 'kazakhstan', title: 'kazakhstan', version: '2.0' },
      previousVersion: undefined,
    },
  ]);
  assert.deepEqual(preparePresetRelease(updatedCatalog, second, '2026-11-14'), {
    preset: second,
    needsVersion: false,
  });
  assert.throws(
    () => preparePresetRelease(updatedCatalog, { ...second, version: '1.0' }),
    /Эта версия уже есть/,
  );
  validateCatalog({ ...updatedCatalog, presets: [second] });
  assert.throws(
    () =>
      validateCatalog({
        ...updatedCatalog,
        presets: [{ ...second, releases: [...second.releases, second.releases[0]] }],
      }),
    /Invalid release history/,
  );
});

test('the ATS history preserves the original four releases and the 1.2.1 fix updates', () => {
  const { preset } = JSON.parse(
    readFileSync(
      new URL('../content/combo-builder/presets/ats-quper-map-1.62.json', import.meta.url),
    ),
  );
  assert.deepEqual(
    preset.releases.slice(0, 4).map(({ version, date }) => [version, date]),
    [
      ['1.0', '2026-11-09'],
      ['1.1', '2026-11-09'],
      ['1.2', '2026-11-10'],
      ['1.2.1', '2026-11-11'],
    ],
  );
  const [, , before, current] = preset.releases;
  const { added, removed, versionChanges } = diffPresetEntries(before.entries, current.entries);
  assert.deepEqual(added, []);
  assert.deepEqual(removed, []);
  assert.deepEqual(
    versionChanges.map(({ entry, previousVersion }) => [entry.id, previousVersion, entry.version]),
    [
      ['qs-ats-map-final-fix', '0.3.1', '0.3.2'],
      ['qs-ats-alaska-nttf-traffic-fix', '0.2.0', '0.2.1'],
      ['qs-ats-alaska-promods-sign-fix', '0.2.0', '0.2.1'],
    ],
  );
});

test('a shared selection keeps its release and recalculates dependencies, even with unavailable IDs', () => {
  const release = { ...catalog, game: 'ats' };
  const url = new URL(comboSharePath(release, ['sibir-fv', 'kazakhstan']), 'https://example.org');
  assert.equal(url.pathname, '/combos/builder');
  assert.equal(url.searchParams.get('release'), 'ats-1.62');
  const ids = readSharedSelection(url.hash, release);
  assert.deepEqual(ids, ['sibir-fv', 'kazakhstan']);
  assert.deepEqual(restoreSharedSelection(release, ids), { selection: ids, missing: 0 });
  assert.ok(resolveCombo(release, ids).active.has('fv-connector'));
  const changed = readSharedSelection('#mods=sibir-fv,deleted,fv-connector,sibir-fv');
  assert.deepEqual(restoreSharedSelection(release, changed), {
    selection: ['sibir-fv'],
    missing: 2,
  });
  assert.equal(readSharedSelection('#map-order'), null);
  const longSelection = Array.from({ length: 200 }, (_, index) => `map-entry-number-${index}`);
  const large = new URL(comboSharePath(release, longSelection), 'https://example.org');
  assert.ok(large.hash.startsWith('#s2='));
  assert.deepEqual(readSharedSelection(large.hash), longSelection);
  const updated = {
    ...release,
    entries: longSelection.slice(1).reverse().map((id, shareIndex) => ({
      id, shareIndex, type: 'mod', title: 'Updated', version: '2', link: 'https://example.org/mod',
    })),
  };
  assert.deepEqual(restoreSharedSelection(updated, readSharedSelection(large.hash, updated)), {
    selection: longSelection.slice(1),
    missing: 1,
  });
});

test('a retired mod ID cannot be assigned to an entry again', () => {
  const retiredIds = [catalog.entries[0].id];
  assert.throws(() => validateCatalog({ ...catalog, retiredIds }, true), /reused retired mod ID/);
});

test('stable share survives catalog edits and keeps legacy links readable', () => {
  for (const game of ['ets2', 'ats']) {
    const release = {
      ...catalog,
      game,
      entries: catalog.entries.map((entry, shareIndex) => ({ ...entry, shareIndex })),
    };
    const selected = ['sibir-fv', 'kazakhstan'];
    const withoutCoaches = game === 'ets2';
    const url = new URL(comboSharePath(release, selected, { withoutCoaches }), 'https://example.org');
    assert.equal(url.searchParams.get('release'), game + '-1.62');
    assert.equal(url.searchParams.has('withoutCoaches'), withoutCoaches);
    const changed = {
      ...release,
      entries: release.entries.slice().reverse().map((entry) => ({
        ...entry,
        shareIndex: entry.shareIndex + 700,
        title: 'Updated ' + entry.title,
        version: '2.0',
        link: 'https://example.org/download',
      })),
      order: release.order.slice().reverse(),
    };
    const ids = readSharedSelection(url.hash, changed);
    assert.deepEqual(restoreSharedSelection(changed, ids), { selection: selected, missing: 0 });
    assert.deepEqual(restoreSharedSelection({
      ...changed, entries: changed.entries.filter(({ id }) => id !== selected[0]),
    }, ids), { selection: [selected[1]], missing: 1 });
    assert.deepEqual(readSharedSelection('#s1=AA', release), [release.entries[0].id]);
    assert.deepEqual(readSharedSelection('#mods=sibir-fv,kazakhstan', release), selected);
    assert.deepEqual(readSharedSelection('#s2=AAAA'), ['invalid-share-code']);
  }
});

test('common mods and fixes are hidden from selection and activate with any map in the template order', () => {
  const commonMod = makeEntry('common-mod', 'mod', { autoWithMaps: true });
  const commonFix = makeEntry('common-fix', 'fix', { autoWithMaps: true });
  const standalone = makeEntry('standalone', 'mod');
  const combined = {
    ...catalog,
    entries: [...catalog.entries, commonMod, commonFix, standalone],
    order: [
      { key: commonMod.id, name: 'Common Mod' },
      ...catalog.order,
      { key: commonFix.id, name: 'Common Fix' },
      { key: standalone.id, name: 'Standalone Mod' },
    ],
  };
  validateCatalog(combined);
  assert.equal(isSelectable(commonMod), false);
  assert.equal(isSelectable(commonFix), false);
  assert.deepEqual(addToCombo(combined, [], commonMod.id).selection, []);
  assert.deepEqual(resolveCombo(combined, []).files, []);
  assert.deepEqual(
    resolveCombo(combined, [standalone.id]).files.map(({ key }) => key),
    [standalone.id],
  );
  for (const map of ['maghreb', 'kazakhstan']) {
    const { files } = resolveCombo(combined, [map]);
    assert.deepEqual(
      files.map(({ key }) => key),
      [commonMod.id, map, commonFix.id],
    );
  }
  const { active } = resolveCombo(combined, combined.presets[0].selection);
  assert.ok(active.has(commonFix.id) && active.has('fv-connector'));
  assert.throws(
    () =>
      validateCatalog({
        ...combined,
        entries: [{ ...combined.entries[0], autoWithMaps: true }, ...combined.entries.slice(1)],
      }),
    /automatic map rule/,
  );
  assert.throws(
    () =>
      validateCatalog({
        ...combined,
        entries: combined.entries.map((entry) =>
          entry.id === commonFix.id ? { ...entry, requires: ['kazakhstan'] } : entry,
        ),
      }),
    /dependencies/,
  );
});

test('a shared resource pack is added once when any map that requires it is selected', () => {
  const base = makeEntry('base-assets', 'mod');
  const resource = makeEntry('reforma-megaresources', 'resource', { requires: [base.id] });
  const maps = [
    makeEntry('reforma', 'map', { requires: [resource.id] }),
    makeEntry('dependent-map', 'map', { requires: [resource.id] }),
    makeEntry('unrelated-map'),
  ];
  const entries = [base, resource, ...maps];
  const catalog = {
    game: 'ats',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
    presets: [],
  };
  validateCatalog(catalog);
  const keys = (selection) => resolveCombo(catalog, selection).files.map(({ key }) => key);
  assert.equal(isSelectable(resource), false);
  assert.deepEqual(keys([base.id]), [base.id]);
  assert.deepEqual(keys(['unrelated-map']), ['unrelated-map']);
  assert.deepEqual(keys(['reforma']), [base.id, resource.id, 'reforma']);
  assert.deepEqual(keys(['dependent-map']), [base.id, resource.id, 'dependent-map']);
  assert.deepEqual(keys(['dependent-map', 'reforma']), [
    base.id,
    resource.id,
    'reforma',
    'dependent-map',
  ]);
  assert.throws(
    () =>
      validateCatalog(
        {
          ...catalog,
          entries: [base, { ...resource, requires: ['reforma'] }, ...maps],
        },
        true,
      ),
    /Циклическая зависимость — reforma-megaresources → reforma → reforma-megaresources/,
  );

  const emptyFix = {
    ...catalog,
    entries: entries.map((entry) =>
      entry.id === resource.id ? { ...entry, type: 'fix', requires: [] } : entry,
    ),
  };
  assert.doesNotThrow(() => validateCatalog(emptyFix, true));
  assert.throws(() => validateCatalog(emptyFix), /Для фикса или коннектора.*reforma-megaresources/);
});

test('conflicts block adding in both directions without clearing the selected map', () => {
  validateCatalog(catalog);
  for (const [a, b] of [
    ['eurafrica', 'maghreb'],
    ['maghreb', 'eurafrica'],
  ]) {
    const selection = [a];
    assert.deepEqual(addToCombo(catalog, selection, b), {
      selection,
      conflicts: catalog.conflicts,
    });
  }
  assert.deepEqual(
    resolveCombo(catalog, ['eurafrica']).files.map(({ key }) => key),
    ['eurafrica-base', 'eurafrica-models'],
  );
});

test('a shared combo without Coaches preserves mixed fixes and excludes dependent stops', () => {
  const load = (file) =>
    JSON.parse(readFileSync(new URL(`../content/combo-builder/${file}`, import.meta.url), 'utf8'));
  const catalog = load('ets2-1.62.json');
  const { preset } = load('presets/ets2-big-russia-combo-1.62.json');
  const filtered = catalogWithoutDlc(catalog, 'Coaches');
  const { selection } = restoreSharedSelection(filtered, preset.selection);
  const base = resolveCombo(catalog, preset.selection);
  const result = resolveCombo(filtered, selection);
  assert.ok(base.dlcs.includes('Coaches'));
  assert.ok(!result.dlcs.includes('Coaches'));
  assert.ok(!result.active.has('qs-coaches-timetable'));
  assert.ok(!result.active.has('qs-volgamap-tgs-coaches-fix'));
  assert.ok(base.active.has('qs-rfex-sibirmap-coaches-fix'));
  assert.ok(result.active.has('qs-rfex-sibirmap-coaches-fix'));
  assert.ok(base.active.has('qs-kirovmap-ruscentry-coaches-fix'));
  assert.ok(result.active.has('qs-kirovmap-ruscentry-coaches-fix'));
  const shared = new URL(
    comboSharePath(filtered, selection, { withoutCoaches: true }),
    'https://example.test',
  );
  assert.equal(shared.searchParams.get('withoutCoaches'), '1');
  assert.deepEqual(new Set(readSharedSelection(shared.hash, catalog)), new Set(selection));
});

test('the 4 in 1 Northern Open Spaces Connector stays in the combo with either SibirMap edition', () => {
  const load = (file) =>
    JSON.parse(readFileSync(new URL(`../content/combo-builder/${file}`, import.meta.url), 'utf8'));
  const catalog = load('ets2-1.62.json');
  const { preset } = load('presets/ets2-quper-map-combo-ets2-1.62.json');
  const free = 'sibirmap2132fv-for162';
  const support = 'sibirmap2132sv-for162';
  const connector = '4-in-1-northern-open-spaces-connector';
  const converted = addToCombo(catalog, preset.selection, support, { replaceConflicts: true });
  assert.deepEqual(converted.conflicts, []);

  for (const [selection, edition, other] of [
    [preset.selection, free, support],
    [converted.selection, support, free],
  ]) {
    const result = resolveCombo(catalog, selection);
    assert.ok(result.active.has(edition));
    assert.ok(!result.active.has(other));
    assert.ok(result.active.has('hmaomap1-0'));
    assert.ok(result.files.some(({ entry }) => entry.id === connector));
    const withoutUral = removeFromCombo(catalog, selection, 'uralmap-18', result.active);
    const reduced = resolveCombo(catalog, withoutUral.selection);
    assert.ok(!reduced.active.has('uralmap-18'));
    assert.ok(!reduced.active.has(connector));
  }
});

test('BXP Tunisia can coexist with Road into Wilderness when Maghreb is active', () => {
  const catalog = JSON.parse(
    readFileSync(new URL('../content/combo-builder/ets2-1.62.json', import.meta.url), 'utf8'),
  );
  const bxp = 'bxpscstunisia162';
  const riw = 'road-into-wilderness';
  const maghreb = 'maghreb';
  const connector = 'eurafrica-bxp-tunisia-rc';
  for (const [maps, expected] of [
    [[], true],
    [[riw], false],
    [[maghreb], true],
    [[riw, maghreb], true],
  ]) {
    const result = resolveCombo(catalog, [bxp, ...maps]);
    assert.equal(result.active.has(bxp), expected);
    assert.equal(result.active.has(connector), maps.includes(maghreb));
    for (const id of maps) assert.ok(result.active.has(id));
  }
  const selection = [bxp, riw, maghreb];
  const { active } = resolveCombo(catalog, selection);
  const free = resolveCombo(catalog, removePaidEntries(catalog, selection, active));
  assert.ok(free.active.has(riw));
  assert.ok(!free.active.has(bxp));
  assert.ok(!free.active.has(connector));
});

test('Donbass extensions pull in dependencies with either ROEX edition', () => {
  const release = JSON.parse(
    readFileSync(new URL('../content/combo-builder/ets2-1.62.json', import.meta.url), 'utf8'),
  );
  const basic = 'qs-donbass-roex-rc';
  const extended = 'qs-pm-rusmap-roex-donbass-rc';
  const regional = 'qs-donbass-projectrussia-chernozemye-rc';
  const europe = 'promods-eu-def-v285';
  const rusmap = 'rusmap-def-v2-55-unofficial';
  const donbass = 'donbassmap-159';
  const chernozemye = 'project-chernozemye-2-1-3';
  const projectRussia = 'projectrussia';
  const rfex = 'rfex';
  const regionalTriggers = [chernozemye, rfex, projectRussia];
  const connect = (selection, id) => {
    const next = addToCombo(release, selection, id, { replaceConflicts: true });
    assert.deepEqual(next.conflicts, []);
    return resolveCombo(release, next.selection);
  };
  for (const roex of ['roex-54-free', 'roex54core']) {
    const base = [donbass, roex];
    const { active } = resolveCombo(release, base);
    assert.ok(active.has(basic));
    assert.ok(!active.has(extended) && !active.has(regional));
    for (const id of [europe, rusmap]) {
      const { active } = connect(base, id);
      assert.ok(
        [roex, basic, extended, europe, rusmap, 'srmod-v13-1'].every((key) => active.has(key)),
      );
      assert.ok(!active.has(regional));
      const withoutDonbass = resolveCombo(release, [roex, id]);
      assert.ok(!withoutDonbass.active.has(extended));
    }
    for (const id of regionalTriggers) {
      const { active } = connect(base, id);
      assert.ok([roex, extended, regional, ...regionalTriggers].every((key) => active.has(key)));
      const withoutRoex = resolveCombo(release, [donbass, id]);
      assert.ok(!withoutRoex.active.has(regional));
    }
  }
});

test('adding ProMods to Gold replaces the Gold fixes with QS Map Final Fix', () => {
  const load = (file) =>
    JSON.parse(readFileSync(new URL(`../content/combo-builder/${file}`, import.meta.url), 'utf8'));
  const release = load('ets2-1.62.json');
  const { preset } = load('presets/ets2-gold-russia-combo-1.62.json');
  const europe = 'promods-eu-def-v285';
  const middleEast = 'promods-me-defmap-v285';
  const rusmap = 'rusmap-def-v2-55-unofficial';
  const finalFix = 'qs-map-final-fix';
  assert.equal(release.entries.find(({ id }) => id === finalFix).type, 'fix');
  const gold = ['qs-gold-russia-combo-fix', 'qs-gold-russia-final-fix'];
  const goldComboFix = release.entries.find(({ id }) => id === gold[0]);

  assert.equal(goldComboFix.type, 'fix');
  assert.ok(gold.every((id) => resolveCombo(release, preset.selection).active.has(id)));
  const custom = resolveCombo(
    release,
    preset.selection.filter((id) => id !== goldComboFix.id),
  );
  assert.ok(gold.every((id) => !custom.active.has(id)));
  for (const selection of [[], [europe], [rusmap]]) {
    assert.ok(!resolveCombo(release, selection).active.has(finalFix));
  }
  assert.ok(resolveCombo(release, [finalFix]).manual.has(finalFix));
  assert.ok(resolveCombo(release, [europe, rusmap]).active.has(finalFix));
  const withoutEurope = removeFromCombo(release, [europe, rusmap], europe).selection;
  assert.ok(!resolveCombo(release, withoutEurope).active.has(finalFix));

  for (const [id, dependencies] of [
    [europe, []],
    [middleEast, [europe]],
  ]) {
    const next = addToCombo(release, preset.selection, id, { replaceConflicts: true });
    const result = resolveCombo(release, next.selection);
    assert.deepEqual(next.conflicts, []);
    assert.deepEqual(result.conflicts, []);
    assert.ok([id, ...dependencies, rusmap, finalFix].every((item) => result.active.has(item)));
    assert.deepEqual(result.reasons.get(finalFix), [rusmap, europe]);
    assert.ok(gold.every((item) => next.alsoDisabled.includes(item)));
  }
});

test('Red Sea fix activates when both ProMods packages and Beyond are active', () => {
  const load = (file) =>
    JSON.parse(readFileSync(new URL(`../content/combo-builder/${file}`, import.meta.url), 'utf8'));
  const release = load('ets2-1.62.json');
  const redSea = 'gmc-red-sea-map-beyond-pmme-rc-beyond-pm-rc-fix';
  const europe = 'promods-eu-def-v285';
  const middleEast = 'promods-me-defmap-v285';
  const beyond = 'beyond-by-terramaps-1';
  const entry = release.entries.find(({ id }) => id === redSea);
  assert.equal(entry.type, 'fix');
  assert.ok(!isSelectable(entry));
  assert.ok(!resolveCombo(release, [europe, beyond]).active.has(redSea));
  assert.ok(!resolveCombo(release, [europe, middleEast]).active.has(redSea));
  assert.ok(resolveCombo(release, [middleEast, beyond]).active.has(redSea));
  for (const name of ['quper-map-combo-ets2', 'quper-and-mods']) {
    const { preset } = load(`presets/ets2-${name}-1.62.json`);
    assert.ok(!preset.selection.includes(redSea));
    assert.ok(resolveCombo(release, preset.selection).active.has(redSea));
  }
});

test('replacing a conflict preserves the original selection when the requested map needs both sides', () => {
  const selection = ['eurafrica'];
  const requested = {
    id: 'requested-map',
    type: 'map',
    files: [],
    requires: ['eurafrica', 'maghreb'],
  };
  const next = addToCombo(
    { ...catalog, entries: [...catalog.entries, requested] },
    selection,
    requested.id,
    { replaceConflicts: true },
  );
  assert.deepEqual(next, { selection, conflicts: catalog.conflicts });
});

test('SibirMap variants switch atomically and recalculate only their matching connectors and fixes', () => {
  assert.deepEqual(
    resolveCombo(catalog, ['sibir-fv']).files.map(({ key }) => key),
    ['sibir-fv'],
  );
  const original = catalog.presets[0].selection;
  assert.ok(resolveCombo(catalog, original).active.has('fv-connector'));
  const next = addToCombo(catalog, original, 'sibir-sv');
  const { files, reasons } = resolveCombo(catalog, next.selection);
  assert.deepEqual(next.conflicts, []);
  assert.deepEqual(
    files.map(({ key }) => key),
    ['eurafrica-base', 'eurafrica-models', 'sibir-sv', 'kazakhstan', 'sv-connector', 'sv-fix'],
  );
  assert.deepEqual(reasons.get('sv-connector'), ['sibir-sv', 'kazakhstan']);
  assert.deepEqual(catalog.presets[0].selection, ['eurafrica', 'sibir-fv', 'kazakhstan']);
});

test('disabling a map recalculates connectors without reporting them as selected mods', () => {
  const original = catalog.presets[0].selection;
  const removed = removeFromCombo(catalog, original, 'kazakhstan');
  assert.deepEqual(removed, { selection: ['eurafrica', 'sibir-fv'], alsoDisabled: [] });
  assert.equal(resolveCombo(catalog, removed.selection).active.has('fv-connector'), false);
  const added = addToCombo(catalog, removed.selection, 'kazakhstan');
  assert.equal(resolveCombo(catalog, added.selection).active.has('fv-connector'), true);
});

test('a map with alternative dependencies stays enabled when switching editions', () => {
  const fv = makeEntry('fv', 'map', { family: 'siberia', variant: 'free' });
  const sv = makeEntry('sv', 'map', {
    family: 'siberia',
    variant: 'support',
    paid: true,
    freeReplacement: fv.id,
  });
  const extension = makeEntry('extension', 'map', { requiresAny: [fv.id, sv.id] });
  const entries = [fv, sv, extension];
  const release = {
    game: 'ets2',
    version: '1.62',
    entries,
    presets: [],
    conflicts: [],
    order: entries.map(({ id }) => ({ key: id, name: id })),
  };
  validateCatalog(release, true);
  const implicit = resolveCombo(release, [extension.id]);
  assert.deepEqual([...implicit.active], [extension.id, fv.id]);

  const support = addToCombo(release, [fv.id, extension.id], sv.id);
  assert.deepEqual(support.conflicts, []);
  const active = resolveCombo(release, support.selection).active;
  assert.deepEqual([...active], [extension.id, sv.id]);
  assert.deepEqual(removePaidEntries(release, support.selection, active), [extension.id, fv.id]);
  assert.deepEqual(removeFromCombo(release, [extension.id], fv.id).selection, []);
});

test('disabling an explicitly or implicitly enabled map also disables its dependent maps and mods', () => {
  const reforma = makeEntry('reforma');
  const sierra = makeEntry('sierra-nevada', 'map', { requires: [reforma.id] });
  const extension = makeEntry('extension', 'mod', { requires: [sierra.id] });
  const coast = makeEntry('coast-to-coast');
  const patch = makeEntry('patch', 'fix', { requires: [reforma.id], requiresAny: [coast.id] });
  const entries = [reforma, sierra, extension, coast, patch];
  const next = {
    game: 'ats',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
    presets: [],
  };
  validateCatalog(next);
  for (const selection of [
    [reforma.id, sierra.id, extension.id, coast.id],
    [extension.id, coast.id],
  ]) {
    const result = resolveCombo(next, selection);
    assert.ok(result.active.has(patch.id));
    const removal = removeFromCombo(next, selection, reforma.id, result.active);
    assert.deepEqual(removal, { selection: [coast.id], alsoDisabled: [sierra.id, extension.id] });
    assert.deepEqual(
      resolveCombo(next, removal.selection).files.map(({ key }) => key),
      [coast.id],
    );
  }
  assert.deepEqual(removeFromCombo(next, [reforma.id, sierra.id, coast.id], coast.id), {
    selection: [reforma.id, sierra.id],
    alsoDisabled: [],
  });
});

test('reclassifying a selected map as a fix updates presets and keeps conditional activation', () => {
  const patch = makeEntry('reforma-othermaps-patch');
  const original = {
    ...catalog.presets[0],
    id: 'ats-quper-map-combo-1-62',
    selection: ['eurafrica', 'kazakhstan', patch.id],
  };
  const before = {
    ...catalog,
    entries: [...catalog.entries, patch],
    order: [...catalog.order, { key: patch.id, name: patch.title }],
    presets: [original, catalog.presets[0]],
  };
  validateCatalog(before);
  assert.equal(reconcilePresetSelections(before.presets, patch), before.presets);

  const fix = { ...patch, type: 'fix', requires: ['eurafrica', 'kazakhstan'] };
  const presets = reconcilePresetSelections(before.presets, fix);
  const after = { ...before, entries: [...catalog.entries, fix], presets };
  validateCatalog(after);
  assert.deepEqual(presets[0], { ...original, selection: ['eurafrica', 'kazakhstan'] });
  assert.equal(presets[1], before.presets[1]);
  assert.ok(resolveCombo(after, presets[0].selection).active.has(fix.id));
  assert.equal(resolveCombo(after, ['eurafrica']).active.has(fix.id), false);
});

test('an OtherMaps patch needs Reforma and at least one compatible map', () => {
  const reforma = makeEntry('reforma');
  const coast = makeEntry('coast-to-coast');
  const promods = makeEntry('promods-canada');
  const patch = makeEntry('reforma-othermaps-patch', 'fix', {
    requires: [reforma.id],
    requiresAny: [coast.id, promods.id],
  });
  const entries = [reforma, coast, promods, patch];
  const next = {
    game: 'ats',
    version: '1.62',
    entries,
    order: entries.map(({ id }) => ({ key: id, name: id })),
    conflicts: [],
    presets: [],
  };
  validateCatalog(next);
  const active = (selection) => resolveCombo(next, selection).active.has(patch.id);
  assert.equal(active([reforma.id]), false);
  assert.equal(active([coast.id, promods.id]), false);
  assert.equal(active([reforma.id, coast.id]), true);
  assert.equal(active([reforma.id, promods.id]), true);
  const withBoth = resolveCombo(next, [reforma.id, coast.id, promods.id]);
  assert.equal(withBoth.files.filter(({ key }) => key === patch.id).length, 1);
  assert.deepEqual(withBoth.reasons.get(patch.id), [reforma.id, coast.id, promods.id]);
  assert.throws(
    () =>
      validateCatalog({
        ...next,
        entries: [...entries.slice(0, 3), { ...patch, requiresAny: [reforma.id] }],
      }),
    /альтернативных зависимостей/,
  );
  assert.throws(
    () =>
      validateCatalog({
        ...next,
        entries: [{ ...reforma, requires: [patch.id] }, ...entries.slice(1)],
      }),
    /Циклическая зависимость/,
  );
});

test('generated profile blocks safely escape names and replace all original active mods', () => {
  const files = [{ key: 'example', name: 'SibirMap "SV" \\ Česko' }];
  const block = serializeModOrder(files);
  const original =
    'SiiNunit\n{\n active_mods: 2\n active_mods[0]: "old|Old"\n active_mods[1]: "older|Older"\n name: "Driver"\n}';
  const result = replaceActiveMods(original, block);
  assert.deepEqual(parseModOrder(result), files);
  assert.ok(result.endsWith(' name: "Driver"\n}'));
  assert.throws(() => parseModOrder(block.replace('[0]', '[1]')), /Invalid active_mods/);
  assert.throws(
    () => parseModOrder(block.replace('active_mods: 1', 'active_mods: 2')),
    /Invalid active_mods/,
  );
});

test('publication rejects archive versions, unsafe links, unassigned files and invalid dependencies', () => {
  assert.throws(() => validateCatalog({ ...catalog, version: '1.61' }), /start at 1.62/);
  assert.throws(() => validateCatalog({ ...catalog, version: '1.61' }, true), /start at 1.62/);
  assert.throws(
    () =>
      validateCatalog({ ...catalog, order: [...catalog.order, { key: 'extra', name: 'Extra' }] }),
    /unassigned/,
  );
  assert.throws(
    () =>
      validateCatalog({
        ...catalog,
        entries: [{ ...entries[0], link: 'javascript:alert(1)' }, ...entries.slice(1)],
      }),
    /link/,
  );
  assert.throws(
    () =>
      validateCatalog({
        ...catalog,
        entries: [{ ...entries[0], requires: ['not-found'] }, ...entries.slice(1)],
      }),
    /dependencies/,
  );
});
