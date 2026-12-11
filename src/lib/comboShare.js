import { isSelectable } from './comboBuilder.js';
import { catalogKey } from './presetCombos.js';

export const comboBuilderPath = '/combos/builder';

const encodeBase64Url = (bytes) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const decodeBase64Url = (value) => {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  if (!value) return new Uint8Array();
  const base64 =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
};

const maxShareBytes = 65535;
const stableId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// s2 encodes ASCII IDs separated by commas. A zero byte introduces a
// backreference: two bytes of distance (big endian), then one byte of length.
function encodeIds(source) {
  const bytes = [];
  const previous = new Map();
  for (let index = 0; index < source.length; ) {
    const token = source.slice(index, index + 4);
    const start = previous.get(token);
    let length = 0;
    if (start !== undefined && token.length === 4) {
      while (length < 255 && index + length < source.length &&
        source[start + length] === source[index + length]) length++;
    }
    if (length > 4) {
      const distance = index - start;
      bytes.push(0, distance >> 8, distance & 255, length);
    } else {
      length = 1;
      bytes.push(source.charCodeAt(index));
    }
    for (let end = index + length; index < end; index++) {
      previous.set(source.slice(index, index + 4), index);
    }
  }
  return encodeBase64Url(bytes);
}

function decodeIds(code) {
  if (code.length > Math.ceil(maxShareBytes * 4 / 3)) return null;
  const bytes = decodeBase64Url(code);
  if (!bytes) return null;
  let source = '';
  for (let index = 0; index < bytes.length; index++) {
    const byte = bytes[index];
    if (byte) {
      source += String.fromCharCode(byte);
    } else {
      if (index + 3 >= bytes.length) return null;
      const distance = (bytes[++index] << 8) | bytes[++index];
      const length = bytes[++index];
      if (!distance || distance > source.length || length < 5 ||
        source.length + length > maxShareBytes) return null;
      for (let count = 0; count < length; count++) source += source[source.length - distance];
    }
    if (source.length > maxShareBytes) return null;
  }
  const ids = source ? source.split(',') : [];
  return ids.every((id) => stableId.test(id)) ? [...new Set(ids)] : null;
}

function decodeIndexes(value) {
  const bytes = decodeBase64Url(value);
  if (!bytes) return null;
  const indexes = [];
  let previous = 0;
  let delta = 0;
  let shift = 0;
  for (const byte of bytes) {
    delta |= (byte & 0x7f) << shift;
    if (byte & 0x80) {
      shift += 7;
      if (shift > 28) return null;
      continue;
    }
    previous += delta;
    indexes.push(previous);
    delta = 0;
    shift = 0;
  }
  return shift === 0 ? indexes : null;
}

export function comboSharePath(catalog, selection, { withoutCoaches = false } = {}) {
  const query = new URLSearchParams({ release: catalogKey(catalog) });
  if (withoutCoaches) query.set('withoutCoaches', '1');
  const ids = [...new Set(selection)];
  const mods = ids.map(encodeURIComponent).join(',');
  const compressed =
    mods.length <= maxShareBytes && ids.every((id) => stableId.test(id)) ? encodeIds(mods) : null;
  const hash = compressed !== null && compressed.length + 3 < mods.length + 5
    ? `s2=${compressed}`
    : `mods=${mods}`;
  return `${comboBuilderPath}?${query}#${hash}`;
}

export function readSharedSelection(hash, catalog) {
  const params = new URLSearchParams(hash.slice(1));
  const stable = params.get('s2');
  if (stable !== null) return decodeIds(stable) ?? ['invalid-share-code'];
  const code = params.get('s1');
  if (code !== null) {
    const indexes = decodeIndexes(code);
    if (!indexes) return ['invalid-share-code'];
    if (!catalog) return indexes.length ? ['catalog-unavailable'] : [];
    const entries = new Map(catalog.entries.map(({ id, shareIndex }) => [shareIndex, id]));
    return [
      ...new Set(indexes.map((index) => entries.get(index) || `unknown-share-index-${index}`)),
    ];
  }
  const mods = params.get('mods');
  return mods === null ? null : [...new Set(mods.split(',').filter(Boolean))];
}

export async function compactSharePath(catalog, selection, options) {
  const fallback = comboSharePath(catalog, selection, options);
  const ids = [...new Set(selection)];
  const source = ids.join(',');
  if (source.length < 128 || source.length > maxShareBytes || !ids.every((id) => stableId.test(id)))
    return fallback;
  try {
    const stream = new Blob([ids.sort().join(',')]).stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const code = encodeBase64Url(new Uint8Array(await new Response(stream).arrayBuffer()));
    const path = fallback.split('#')[0] + '#s3=' + code;
    return path.length < fallback.length ? path : fallback;
  } catch {
    return fallback;
  }
}

export async function readCompactSelection(code) {
  const invalid = ['invalid-share-code'];
  if (!code || code.length > Math.ceil(maxShareBytes * 4 / 3)) return invalid;
  const bytes = decodeBase64Url(code);
  if (!bytes) return invalid;
  try {
    const reader = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    let source = '';
    const decoder = new TextDecoder('utf-8', { fatal: true });
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      source += decoder.decode(value, { stream: true });
      if (source.length > maxShareBytes) {
        await reader.cancel();
        return invalid;
      }
    }
    source += decoder.decode();
    const ids = source.split(',');
    return ids.every((id) => stableId.test(id)) ? [...new Set(ids)] : invalid;
  } catch {
    return invalid;
  }
}

export function restoreSharedSelection(catalog, ids) {
  const selectable = new Set(catalog.entries.filter(isSelectable).map(({ id }) => id));
  const selection = ids.filter((id) => selectable.has(id));
  return { selection, missing: ids.length - selection.length };
}
