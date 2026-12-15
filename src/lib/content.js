import videoRecords from '../../content/videos.json';
import { sortVideos } from './videoCatalog';
export { videoGames, sortVideos, formatVideoDate } from './videoCatalog';
const videos = sortVideos(videoRecords);
export const VIDEO_CATEGORIES = {
  combos: 'Сборки',
  mods: 'Моды и плагины',
  drives: 'Покатушки',
  guides: 'Инструкции',
  games: 'Другие игры',
};
export const GAME_NAMES = { ets2: 'ETS2', ats: 'ATS', 'transport-fever-3': 'Transport Fever 3' };
export function assetUrl(value) {
  return value && !/^(https?:\/\/|\/)/.test(value) ? `/${value}` : value;
}
export function dateValue(value) {
  if (!value) return 0;
  const [day, month, shortYear] = value.split('.');
  const year = shortYear?.length === 2 ? `20${shortYear}` : shortYear;
  const timestamp = Date.parse(`${year}-${month}-${day}T00:00:00`);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}
const december15ReleasePriority = new Map([
  ['mega-map-combo@0.3.0', 0],
  ['quper-map-combo-ets2@0.8', 1],
]);

function comboReleasePriority({ date, presetId, version }) {
  return date === '15.12.2026'
    ? (december15ReleasePriority.get(`${presetId}@${version}`) ?? 2)
    : 2;
}

export function compareCombosByDate(a, b) {
  return dateValue(b.date) - dateValue(a.date) || comboReleasePriority(a) - comboReleasePriority(b);
}

export function comboVideos(combo) {
  return videos.filter((video) => video.relatedComboIds.includes(combo.id));
}
export function youtubeVideoId(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v');
  } catch {
    return null;
  }
}
export { videos };
