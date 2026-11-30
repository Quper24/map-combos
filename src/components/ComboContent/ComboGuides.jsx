import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/Language';
import Video from '../Video/Video';
import ExternalLink from '../ui/ExternalLink';
import { videos, youtubeVideoId } from '../../lib/content';
import s from './ComboContent.module.css';

export function ServerGuideCallout() {
  const { t } = useTranslation();
  return (
    <aside className={s.serverGuide}>
      <span className={s.guideLabel}>{t('Планируешь играть на наших серверах?')}</span>
      <strong>{t('Подготовься к первому рейсу')}</strong>
      <p>{t('Параметры сессий, подготовка модов и порядок подключения — в одном гайде.')}</p>
      <Link className="button" to="/server-guide">
        {t('Как подключиться к серверу →')}
      </Link>
    </aside>
  );
}

export function ComboDisclosure({ title, name, id, ref, className = '', children }) {
  const { t } = useTranslation();
  return (
    <details className={`${s.disclosure} ${className}`} name={name} id={id} ref={ref}>
      <summary>{t(title)}</summary>
      <div className={s.detailBody}>{children}</div>
    </details>
  );
}

const installationGuide = videos.find(({ id }) => id === 'install-map-combo-162');

export function BeforeLaunchDetails({ game, gameVersion, dlcs }) {
  const { t } = useTranslation();
  const ats = game === 'ats';
  const directory = ats ? 'American Truck Simulator' : 'Euro Truck Simulator 2';
  const [major, minor] = (gameVersion ?? '').split('.').map(Number);
  const guide = major > 1 || (major === 1 && minor >= 62) ? installationGuide : undefined;
  return (
    <>
      <ComboDisclosure title="Видеоинструкция по установке">
        <Video
          videoId={guide ? youtubeVideoId(guide.platforms.youtube) : '6UWd6wJa7s8'}
          title={guide?.title ?? 'Подробная инструкция по установке сборки карт'}
          thumbnail={guide?.thumbnail}
          platforms={guide?.platforms}
        />
      </ComboDisclosure>
      <ComboDisclosure title="Настройка config.cfg">
        <p>{t('Для корректной работы модов открой файл:')}</p>
        <code>
          {t('Документы/')}
          {t(directory)}/config.cfg
        </code>
        <p>
          {t('Найди параметр ')}
          <code>uset r_buffer_page_size</code>
          {t(' и установи значение')} <code>30</code>.
        </p>
      </ComboDisclosure>
      <ComboDisclosure title="Параметры запуска Steam">
        <p>{t('Добавь параметры запуска:')}</p>
        <pre>-nointro -unlimitedlog</pre>
        <img
          src="/img/combos/steam-params.jpg"
          alt={t('Пример параметров запуска Steam')}
          loading="lazy"
        />
      </ComboDisclosure>
      <ComboDisclosure title="Обязательные DLC карт">
        {dlcs?.length ? (
          <ul>
            {dlcs.map((dlc) => (
              <li key={dlc}>{dlc}</li>
            ))}
          </ul>
        ) : (
          <p>
            {t(
              dlcs
                ? 'Проверь требования к DLC на страницах выбранных карт.'
                : 'Для работы сборки должны быть установлены все DLC карт.',
            )}
          </p>
        )}
        <ExternalLink
          className="text-link"
          href={
            ats
              ? 'https://store.steampowered.com/dlc/270880/American_Truck_Simulator/'
              : 'https://store.steampowered.com/dlc/227300/Euro_Truck_Simulator_2/list/43330'
          }
        >
          {t('DLC в Steam')}
        </ExternalLink>
      </ComboDisclosure>
    </>
  );
}

export function LauncherDetails() {
  const { t } = useTranslation();
  return (
    <ComboDisclosure title="Как пользоваться лаунчером">
      <p>{t('Для использования нужна подписка «Сапфир DQ» или выше на Boosty.')}</p>
      <Video videoId="ey10boQxLRQ" title={t('Инструкция для лаунчера')} />
    </ComboDisclosure>
  );
}
