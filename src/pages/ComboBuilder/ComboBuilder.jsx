import { use, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from '../../i18n/Language';
import ExternalLink from '../../components/ui/ExternalLink';
import AutoProfileInstall from '../../components/AutoProfileInstall/AutoProfileInstall';
import { ImageBlock } from '../../components/ImageBlock/ImageBlock';
import { combosByVersion, releases } from '../../data/comboIndex';
import { loadBuilderCatalog, loadBuilderPreset } from '../../data/comboDetails';
import { comboSize, formatComboSize } from '../../lib/comboSize';
import {
  addToCombo,
  catalogWithoutDlc,
  entryBadge,
  entryTypeLabels,
  entriesByLoadOrder,
  fileDownloadLink,
  isAutoWithAllMaps,
  isSelectable,
  removeFromCombo,
  removePaidEntries,
  resolveCombo,
  serializeModOrder,
} from '../../lib/comboBuilder';
import {
  comboBuilderPath,
  readCompactSelection,
  readSharedSelection,
  restoreSharedSelection,
} from '../../lib/comboShare';
import { catalogKey, showsModPlacementGuide } from '../../lib/presetCombos';
import { download, fileImage, orderImage, previewSize } from './downloads';
import ShareCombo from './ShareCombo';
import s from './ComboBuilder.module.css';

let compactLink;
function compactSelection(code) {
  if (compactLink?.code !== code) compactLink = { code, result: readCompactSelection(code) };
  return compactLink.result;
}

export default function ComboBuilder() {
  const { t } = useTranslation();
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const releaseParam = new URLSearchParams(search).get('release');
  const requestedRelease = releases.find((catalog) => catalogKey(catalog) === releaseParam);
  const selectedRelease = requestedRelease || releases[0];
  const release = selectedRelease && use(loadBuilderCatalog(catalogKey(selectedRelease)));
  const withoutCoaches =
    release?.game === 'ets2' && new URLSearchParams(search).get('withoutCoaches') === '1';
  const playable = useMemo(
    () => (withoutCoaches ? catalogWithoutDlc(release, 'Coaches') : release),
    [release, withoutCoaches],
  );
  const presetOptions = release
    ? (combosByVersion[release.version] || [])
        .filter((card) => card.release === catalogKey(release))
        .map(({ presetId, title, tags, presetFile }) => ({
          id: presetId,
          title,
          tags,
          file: presetFile,
        }))
    : [];
  const compactCode = new URLSearchParams(hash.slice(1)).get('s3');
  const shared =
    compactCode !== null
      ? use(compactSelection(compactCode))
      : readSharedSelection(hash, requestedRelease ? release : undefined);
  const initial =
    shared && requestedRelease
      ? restoreSharedSelection(playable, shared)
      : { selection: [], missing: 0 };
  return (
    <div className="container page">
      <div className="page-heading">
        <span className="eyebrow">ETS2 / ATS · 1.62+</span>
        <h1>{t('Конструктор сборок')}</h1>
        <p>
          {t(
            'Выбери карты или возьми готовый пресет. Фиксы, коннекторы и порядок файлов подберутся автоматически.',
          )}
        </p>
        {import.meta.env.DEV && import.meta.env.MODE === 'editor' && (
          <Link className="text-link" to="/combos/builder/editor">
            {t('Редактор каталога')}
          </Link>
        )}
      </div>
      {shared && !requestedRelease && (
        <p role="alert" className={s.reason}>
          {t('Версия каталога из ссылки недоступна.')}
        </p>
      )}
      {initial.missing > 0 && (
        <p role="alert" className={s.reason}>
          {t('Позиций из ссылки больше нет в выборе — ')}
          {initial.missing}
        </p>
      )}
      {release ? (
        <>
          <label className={s.field}>
            {t('Версия игры')}
            <select
              value={catalogKey(release)}
              onChange={(event) =>
                navigate(
                  `${comboBuilderPath}?${new URLSearchParams({ release: event.target.value })}`,
                  { replace: true },
                )
              }
            >
              {releases.map((item) => (
                <option key={catalogKey(item)} value={catalogKey(item)}>
                  {item.game.toUpperCase()} · {item.version}
                </option>
              ))}
            </select>
          </label>
          <Builder
            key={`${catalogKey(release)}:${withoutCoaches}:${hash}`}
            catalog={playable}
            presetOptions={presetOptions}
            loadPreset={(option) => loadBuilderPreset(release, option)}
            initialSelection={initial.selection}
            withoutCoaches={withoutCoaches}
            share
          />
        </>
      ) : (
        <div className="empty-state">
          <h2>{t('Каталог для конструктора готовится')}</h2>
          <Link className="button button-secondary" to="/combos">
            {t('Открыть готовые сборки')}
          </Link>
        </div>
      )}
    </div>
  );
}

export function RemovePaidEntriesButton({ catalog, selection, active, onRemove, description }) {
  const { t } = useTranslation();
  const hintId = useId();
  const next = removePaidEntries(catalog, selection, active);
  if (next === selection) return null;
  const button = (
    <button
      type="button"
      className="button button-secondary"
      aria-describedby={description ? hintId : undefined}
      onClick={() => onRemove(next)}
    >
      {t('Убрать платные карты и моды')}
    </button>
  );
  return description ? (
    <div className={s.selectionAction}>
      {button}
      <p id={hintId}>{t(description)}</p>
    </div>
  ) : (
    button
  );
}

export function Builder({
  catalog,
  initialSelection = [],
  withoutCoaches = false,
  share = false,
  presetOptions = catalog.presets,
  loadPreset,
}) {
  const { t } = useTranslation();
  const [preset, setPreset] = useState(null);
  const [pendingPresetId, setPendingPresetId] = useState('');
  const [presetError, setPresetError] = useState(false);
  const presetRequest = useRef(0);
  const [selection, setSelection] = useState(initialSelection);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const descriptionGroup = useId();
  const result = useMemo(() => resolveCombo(catalog, selection), [catalog, selection]);
  const byId = new Map(catalog.entries.map((entry) => [entry.id, entry]));
  const groups = new Map();
  for (const entry of entriesByLoadOrder(catalog).filter(isSelectable)) {
    if (entry.type !== 'map' && entry.type !== 'mod') continue;
    if (filter === 'enabled' && !result.active.has(entry.id)) continue;
    if ((filter === 'map' || filter === 'mod') && entry.type !== filter) continue;
    const name = `${entry.title} ${t(entry.title)} ${entry.family || ''} ${entry.variant || ''} ${entry.id}`;
    if (!name.toLowerCase().includes(query.trim().toLowerCase())) continue;
    const key = entry.family ? `family:${entry.family}` : entry.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const conflictText = ({ entries, reason }) => {
    const names = entries.map((id) => t(byId.get(id).title)).join(' + ');
    return `${t('Несовместимые позиции')} — ${names}${reason ? ` · ${t(reason)}` : ''}`;
  };
  const isPreset =
    preset &&
    selection.length === preset.selection.length &&
    preset.selection.every((id) => selection.includes(id));
  const orderTitle = isPreset ? preset.title : 'Своя сборка';

  async function choosePreset(id) {
    const request = ++presetRequest.current;
    setPresetError(false);
    setPendingPresetId(id);
    const option = presetOptions.find((item) => item.id === id);
    try {
      const next = option && (loadPreset ? await loadPreset(option) : option);
      if (request !== presetRequest.current) return;
      setPreset(next || null);
      setSelection(restoreSharedSelection(catalog, next?.selection || []).selection);
    } catch {
      if (request === presetRequest.current) setPresetError(true);
    } finally {
      if (request === presetRequest.current) setPendingPresetId('');
    }
  }

  return (
    <>
      {withoutCoaches && (
        <p className={s.selectionStatus}>{t('Состав без DLC Coaches применён.')}</p>
      )}
      <div className={s.toolbar}>
        <label className={s.field}>
          {t('Готовая сборка')}
          <select
            value={pendingPresetId || preset?.id || ''}
            onChange={(event) => choosePreset(event.target.value)}
          >
            <option value="">{t('Своя сборка')}</option>
            {presetOptions
              .filter((item) => !item.tags?.includes('server'))
              .map(({ id, title }) => (
                <option key={id} value={id}>
                  {t(title)}
                </option>
              ))}
          </select>
        </label>
        {pendingPresetId && <p role="status">{t('Загружаем состав сборки…')}</p>}
        {presetError && (
          <p role="alert" className={s.reason}>
            {t('Не удалось загрузить список модов сборки. Попробуй ещё раз.')}
          </p>
        )}
        {preset?.boosty && (
          <ExternalLink className="button button-boosty" href={preset.boosty}>
            {t(isPreset ? 'Сборка на Boosty' : 'Исходная сборка на Boosty')}
          </ExternalLink>
        )}
        {isPreset && preset.profile && (
          <ExternalLink className="button button-secondary" href={preset.profile}>
            {t('Готовый профиль')}
          </ExternalLink>
        )}
        <RemovePaidEntriesButton
          catalog={catalog}
          selection={selection}
          active={result.active}
          onRemove={setSelection}
        />
        <label className={s.field}>
          {t('Поиск карт и модов')}
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className={s.field}>
          {t('Показать в списке')}
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">{t('Все карты и моды')}</option>
            <option value="map">{t('Только карты')}</option>
            <option value="mod">{t('Только моды')}</option>
            <option value="enabled">{t('Подключённые')}</option>
          </select>
        </label>
      </div>
      <div className={s.columns}>
        <section aria-label={t('Доступные карты и моды')}>
          <h2>{t('Доступные карты и моды')}</h2>
          <div
            className={s.cards}
            tabIndex={0}
            role="group"
            aria-label={t('Доступные карты и моды')}
          >
            {!groups.size && <p>{t('По этому запросу моды не найдены.')}</p>}
            {[...groups].map(([key, items]) => (
              <article className={items[0].family ? s.cardGroup : undefined} key={key}>
                {items[0].family && <h3>{t(items[0].family)}</h3>}
                {items.map((entry) => {
                  const enabled = result.active.has(entry.id);
                  const next = enabled
                    ? removeFromCombo(catalog, selection, entry.id, result.active)
                    : addToCombo(catalog, selection, entry.id, { replaceConflicts: true });
                  return (
                    <BuilderEntry
                      key={entry.id}
                      entry={entry}
                      enabled={enabled}
                      conflicts={next.conflicts?.map(conflictText) ?? []}
                      automatic={enabled && isAutoWithAllMaps(entry, result.active)}
                      warning={removalHint(next.alsoDisabled, byId, t)}
                      descriptionGroup={descriptionGroup}
                      onToggle={(button) => {
                        if (enabled && filter === 'enabled')
                          button.closest('[role="group"]')?.focus();
                        setSelection(next.selection);
                      }}
                    />
                  );
                })}
              </article>
            ))}
          </div>
        </section>
        <section aria-label={t('Порядок загрузки')}>
          <h2>{t('Порядок загрузки')}</h2>
          {result.conflicts.map((rule) => (
            <p className={s.reason} role="alert" key={rule.entries.join('/')}>
              {conflictText(rule)}
            </p>
          ))}
          {result.files.length ? (
            <>
              <p role="status">
                {t(isPreset ? 'Готовая сборка' : 'Своя сборка')} · {t('Файлов — ')}
                {result.files.length}
                {' · '}
                {formatComboSize(comboSize(result.files), t)}
              </p>
              {share && selection.length > 0 && !result.conflicts.length && (
                <ShareCombo
                  catalog={catalog}
                  selection={selection}
                  withoutCoaches={withoutCoaches}
                />
              )}
              {result.dlcs.length > 0 && (
                <p>
                  {t('Требуемые DLC')} · {result.dlcs.join(', ')}
                </p>
              )}
              <OrderList
                result={result}
                byId={byId}
                modPlacementGuide={showsModPlacementGuide(catalog.version, preset, byId)}
                modPlacementBefore={preset?.modPlacementBefore}
              />
              {!result.conflicts.length && (
                <OrderDownloads catalog={catalog} files={result.files} title={orderTitle}>
                  <h3>{t('Автоматическая расстановка')}</h3>
                  <OrderProfileInstall catalog={catalog} files={result.files} title={orderTitle} />
                </OrderDownloads>
              )}
            </>
          ) : (
            <p>{t('Выбери карты, чтобы увидеть порядок.')}</p>
          )}
        </section>
      </div>
    </>
  );
}

function BuilderEntry({
  entry,
  enabled,
  conflicts,
  automatic,
  warning,
  descriptionGroup,
  onToggle,
}) {
  const { t } = useTranslation();
  const hintId = useId();
  const blocked = automatic || conflicts.length > 0;
  const name = t(entry.variant || entry.title);
  return (
    <div className={s.card} data-enabled={enabled}>
      <button
        type="button"
        className={s.cardToggle}
        aria-label={entry.family ? `${t(entry.family)} · ${name}` : name}
        aria-pressed={enabled}
        aria-disabled={blocked || undefined}
        aria-describedby={`${hintId}-meta${blocked || warning ? ` ${hintId}` : ''}`}
        onClick={(event) => {
          if (!blocked) onToggle(event.currentTarget);
        }}
      >
        <span className={s.cardName}>
          <strong>{name}</strong>
          <EntryBadge entry={entry} />
          {enabled && (
            <span className={s.enabledMark} aria-hidden="true">
              ✓
            </span>
          )}
        </span>
        <span id={`${hintId}-meta`} className={s.cardMeta}>
          {entry.image && <img className={s.thumb} src={entry.image} alt="" loading="lazy" />}
          <ModVersion entry={entry} />
          {entry.paid && <span className={s.paid}>{t('Платная')}</span>}
        </span>
      </button>
      {(blocked || warning) && (
        <div id={hintId} className={s.cardHint}>
          {automatic && <p className={s.reason}>{t('Подключено автоматически')}</p>}
          {warning && <p className={s.reason}>{warning}</p>}
          {conflicts.map((conflict) => (
            <p key={conflict} className={s.reason}>
              {conflict}
            </p>
          ))}
        </div>
      )}
      {entry.description && (
        <details className={s.entryDescription} name={descriptionGroup}>
          <summary>{t('Описание')}</summary>
          <p className={s.description}>{t(entry.description)}</p>
        </details>
      )}
    </div>
  );
}

export function EntryBadge({ entry, badge = entryBadge(entry) }) {
  return badge ? (
    <span className={badge === 'NEW' ? s.newBadge : s.updateBadge}>{badge}</span>
  ) : null;
}

export function ModVersion({ entry }) {
  const { t } = useTranslation();
  return <small className={s.modVersion}>{entry.version || t('Версия неизвестна')}</small>;
}

export function removalHint(ids, byId, t) {
  if (!ids?.length) return '';
  const names = ids.map((id) => t(byId.get(id).title)).join(', ');
  return `${t(ids.length === 1 ? 'Также отключится' : 'Также отключатся')} · ${names}`;
}

function RemoveEntryButton({ entry, removal, byId, onRemove }) {
  const { t } = useTranslation();
  const hintId = useId();
  const label = t(entry.type === 'map' ? 'Отключить карту' : 'Отключить мод');
  const hint = removalHint(removal.alsoDisabled, byId, t);
  return (
    <span className={s.removeControl}>
      <button
        type="button"
        className="button button-secondary"
        aria-label={`${label} — ${t(entry.title)}`}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => onRemove(removal.selection)}
      >
        {label}
        {hint && (
          <span className={s.removeWarning} aria-hidden="true">
            !
          </span>
        )}
      </button>
      {hint && (
        <span id={hintId} className={s.removeHint}>
          {hint}
        </span>
      )}
    </span>
  );
}

export function OrderList({
  result: { files, manual, reasons },
  updates,
  byId,
  showLinks = true,
  compact = false,
  modPlacementGuide = false,
  modPlacementBefore,
  removals,
  onRemove,
}) {
  const { t, language } = useTranslation();
  const updateDate = useMemo(
    () =>
      new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    [language],
  );
  const descriptionGroup = useId();
  const [openDescription, setOpenDescription] = useState(null);
  const topFile = new Map(files.map((file) => [file.entry.id, file.key]));
  const loadOrder = [...files].reverse();
  const configuredIndex = modPlacementBefore
    ? loadOrder.findIndex(({ entry }) => entry.id === modPlacementBefore)
    : -1;
  const guideIndex =
    modPlacementGuide && files.some(({ entry }) => entry.type === 'map')
      ? configuredIndex >= 0
        ? configuredIndex
        : loadOrder.findIndex(({ entry }) => {
            if (entry.type === 'map' || entry.type === 'connector') return true;
            if (entry.type !== 'fix') return false;
            return (
              entry.autoWithMaps ||
              [
                ...(entry.requires || []),
                ...(entry.requiresAny || []),
                ...(entry.autoWithAllMaps || []),
              ].some((id) => ['map', 'connector'].includes(byId.get(id)?.type))
            );
          })
      : -1;
  return (
    <ol className={s.order}>
      {loadOrder.map((file, index) => {
        const because = !manual.has(file.entry.id) && reasons.get(file.entry.id);
        const update = updates?.get(file.entry.id);
        const image = fileImage(file);
        const link = fileDownloadLink(file);
        const linkVisible = typeof showLinks === 'function' ? showLinks(file.entry) : showLinks;
        const removal =
          topFile.get(file.entry.id) === file.key ? removals?.get(file.entry.id) : undefined;
        const row = (
          <li
            key={file.key}
            className={update && (update.latest ? s.latestRelease : s.previousRelease)}
            value={index === guideIndex ? index + 1 : undefined}
          >
            <div className={s.orderRow}>
              {image && (
                <div className={s.orderCover}>
                  <img src={image} alt="" loading="lazy" />
                </div>
              )}
              <div className={s.orderTitle}>
                <div className={s.orderNameRow}>
                  <strong>{file.name}</strong>
                  {file.entry.description && topFile.get(file.entry.id) === file.key && (
                    <button
                      type="button"
                      className={s.orderInfoButton}
                      aria-label={`${t('Информация о моде')}: ${t(file.entry.title)}`}
                      aria-expanded={openDescription === file.key}
                      aria-controls={`${descriptionGroup}-${file.key}`}
                      onClick={() =>
                        setOpenDescription((current) => (current === file.key ? null : file.key))
                      }
                    >
                      i
                    </button>
                  )}
                </div>
                {update && (
                  <time className={s.releaseDate} dateTime={update.date}>
                    {updateDate.format(new Date(update.date))}
                  </time>
                )}
                <div className={s.orderBadges}>
                  <ModVersion entry={file.entry} />
                  <EntryBadge
                    entry={file.entry}
                    badge={updates ? (update?.badge ?? '') : undefined}
                  />
                  {file.entry.paid && <span className={s.paid}>{t('Платная')}</span>}
                </div>
                <code className={s.orderFilename}>{file.filename || file.key}</code>
                {!compact && (
                  <>
                    <small>
                      {t(entryTypeLabels[file.entry.type])} · {t(file.entry.title)}
                    </small>
                    {because?.length > 0 && (
                      <small>
                        {t('Нужно для ')}
                        {because.map((id) => t(byId.get(id).title)).join(' + ')}
                      </small>
                    )}
                    {file.entry.autoWithMaps && !because?.length && (
                      <small>{t('Подключается при выборе любой карты')}</small>
                    )}
                  </>
                )}
                {file.entry.description && topFile.get(file.entry.id) === file.key && (
                  <p
                    id={`${descriptionGroup}-${file.key}`}
                    className={s.orderDescription}
                    hidden={openDescription !== file.key}
                  >
                    {t(file.entry.description)}
                  </p>
                )}
              </div>
              {(removal || (linkVisible && link)) && (
                <div className={s.orderActions}>
                  {linkVisible && link && <DownloadModLink href={link} />}
                  {removal && (
                    <RemoveEntryButton
                      entry={file.entry}
                      removal={removal}
                      byId={byId}
                      onRemove={onRemove}
                    />
                  )}
                </div>
              )}
            </div>
          </li>
        );
        if (index !== guideIndex) return row;
        return [
          <li key="mod-placement-guide" className={s.modPlacementGuide} role="presentation">
            <ImageBlock />
          </li>,
          row,
        ];
      })}
    </ol>
  );
}

function DownloadModLink({ href }) {
  const { t } = useTranslation();
  const [downloaded, setDownloaded] = useState(false);
  return (
    <ExternalLink
      className={`button ${downloaded ? s.downloadedButton : ''}`}
      href={href}
      aria-label={t(downloaded ? 'Скачивание уже запускалось' : 'Скачать')}
      onClick={() => setDownloaded(true)}
    >
      {t(downloaded ? 'Скачано' : 'Скачать')}
    </ExternalLink>
  );
}

export function OrderDownloads({ catalog, files, title, children }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const modBlock = serializeModOrder(files);
  const prefix = catalogKey(catalog);
  const count = Math.ceil(files.length / previewSize);
  async function saveImage(part) {
    setBusy(true);
    setFailed(false);
    try {
      const offset = part * previewSize;
      const page = [...files].reverse().slice(offset, offset + previewSize);
      const blob = await orderImage(
        page,
        offset,
        `${t(title)} · ${catalog.game.toUpperCase()} ${catalog.version} · ${part + 1}/${count}`,
        t('Платная'),
      );
      download(blob, `${prefix}-order-${part + 1}.png`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.downloads}>
      <div className={s.actions}>
        <button
          className="button button-secondary"
          onClick={() =>
            download(
              new Blob([modBlock], { type: 'text/plain;charset=utf-8' }),
              `${prefix}-active-mods.txt`,
            )
          }
        >
          {t('Скачать список')}
        </button>
        {Array.from({ length: count }, (_, part) => (
          <button
            key={part}
            className="button button-secondary"
            disabled={busy}
            onClick={() => saveImage(part)}
          >
            {t('Скачать PNG')}
            {count > 1 && ` ${part + 1}/${count}`}
          </button>
        ))}
      </div>
      {failed && <p role="alert">{t('Не удалось создать картинку порядка.')}</p>}
      {children}
    </div>
  );
}

export function OrderProfileInstall({ catalog, files, title }) {
  const { t } = useTranslation();
  return (
    <>
      <p>{t('Авторасстановка полностью заменит список активных модов в скачанном профиле.')}</p>
      <AutoProfileInstall
        combo={{
          id: catalogKey(catalog),
          tags: [catalog.game],
          title,
          version_game: catalog.version,
        }}
        modBlock={serializeModOrder(files)}
      />
    </>
  );
}
