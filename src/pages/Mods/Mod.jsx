import { useTranslation } from '../../i18n/Language';
import { Link, useParams } from 'react-router-dom';
import { mods } from '../../lib/mods';
import { GAME_NAMES, videos, youtubeVideoId } from '../../lib/content';
import Video from '../../components/Video/Video';
import VideoCard from '../../components/VideoCard/VideoCard';
import ExternalLink from '../../components/ui/ExternalLink';
import s from './Mods.module.css';
export default function Mod() {
  const { t } = useTranslation();
  const { slug } = useParams();
  const mod = mods.find((item) => item.id === slug);
  if (!mod)
    return (
      <div className="container page empty-state">
        <h1>{t('Разработка не найдена')}</h1>
        <Link to="/mods" className="button">
          {t('К модам и плагинам')}
        </Link>
      </div>
    );
  const related = videos.filter(
    (video) =>
      video.id !== mod.overviewVideoId &&
      (mod.videoIds.includes(video.id) || video.relatedModIds.includes(mod.id)),
  );
  const overview = videos.find((video) => video.id === mod.overviewVideoId);
  return (
    <div className="container page">
      <nav className="breadcrumb" aria-label={t('Хлебные крошки')}>
        <Link to="/">{t('Главная')}</Link>
        <span>/</span>
        <Link to="/mods">{t('Моды и плагины')}</Link>
        <span>/</span>
        <span>{t(mod.title)}</span>
      </nav>
      <div className={s.detailHero}>
        <div>
          <span className="eyebrow">{t('Разработано Quper')}</span>
          <h1>{t(mod.title)}</h1>
          <p>{t(mod.summary)}</p>
          <div className={s.tags}>
            {mod.games.map((id) => (
              <span key={id} className="badge badge-green">
                {t(GAME_NAMES[id] || id)}
              </span>
            ))}
            {mod.version && (
              <span className="badge">
                {t('Версия ')}
                {mod.version}
              </span>
            )}
            {mod.gameVersions?.map((version) => (
              <span className="badge" key={version}>
                {mod.version ? t('Игра ') : t('Версия ')}
                {t(version)}
              </span>
            ))}
          </div>
          <div className="actions">
            {mod.links.map((link, index) => (
              <ExternalLink
                key={link.platform}
                href={link.url}
                className={`button ${index ? 'button-secondary' : ''}`}
              >
                {t(link.label)}
              </ExternalLink>
            ))}
          </div>
        </div>
        {overview ? (
          <section id="overview" className={s.overview} aria-labelledby="overview-title">
            <h2 id="overview-title">{t('Смотреть обзор')}</h2>
            <Video
              videoId={youtubeVideoId(overview.platforms.youtube)}
              title={overview.title}
              thumbnail={mod.cover}
              platforms={overview.platforms}
            />
          </section>
        ) : (
          <img
            className={s.detailCover}
            src={mod.cover}
            alt={t(mod.coverAlt || mod.title)}
            width="640"
            height="360"
          />
        )}
      </div>
      {mod.notice && <aside className={s.notice}>{t(mod.notice)}</aside>}
      <section className={`section prose ${s.description}`}>
        <h2>{t({ mod: 'О модификации', plugin: 'О плагине', app: 'О программе' }[mod.type])}</h2>
        {mod.description.map((entry, index) =>
          typeof entry === 'string' ? (
            <p key={index}>{t(entry)}</p>
          ) : (
            <section key={index}>
              <h3>{t(entry.heading)}</h3>
              {entry.paragraphs.map((paragraph) => (
                <p key={paragraph}>{t(paragraph)}</p>
              ))}
            </section>
          ),
        )}
        {mod.compatibility?.length > 0 && (
          <>
            <h2>{t('Совместимость')}</h2>
            <ul>
              {mod.compatibility.map((build) => (
                <li key={build}>{t(build)}</li>
              ))}
            </ul>
          </>
        )}
        {mod.features.length > 0 && (
          <>
            <h2>
              {t(
                {
                  mod: 'Что меняется в игре',
                  plugin: 'Возможности плагина',
                  app: 'Возможности программы',
                }[mod.type],
              )}
            </h2>
            <ul>
              {mod.features.map((feature) => (
                <li key={feature}>{t(feature)}</li>
              ))}
            </ul>
          </>
        )}
        {mod.installation && (
          <>
            <h2>{t('Установка')}</h2>
            {mod.installation.map((step, index) =>
              typeof step === 'string' ? (
                <p key={index}>{t(step)}</p>
              ) : (
                <div key={index}>
                  <p>{t(step.text)}</p>
                  <p>
                    <ExternalLink href={step.link.url}>{t(step.link.label)}</ExternalLink>
                  </p>
                </div>
              ),
            )}
          </>
        )}
      </section>
      {mod.changelog?.length > 0 && (
        <details className={`section prose ${s.changelog}`}>
          <summary>{t('История изменений')}</summary>
          {mod.changelog.map(({ version, title, changes }) => (
            <div key={version}>
              <h3>{title ? `${version} — ${t(title)}` : version}</h3>
              <ul>
                {changes.map((change) => (
                  <li key={change}>{t(change)}</li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      )}
      {mod.images.length > 0 && (
        <section className="section">
          <h2>{t('Скриншоты')}</h2>
          <div className={mod.id === 'cargo-control' ? s.screenshots : 'card-grid'}>
            {mod.images.map((image, index) => (
              <a href={image.src || image} key={index} target="_blank" rel="noopener noreferrer">
                <img
                  src={image.src || image}
                  alt={t(image.alt || `${mod.title} — скриншот ${index + 1}`)}
                  loading="lazy"
                />
              </a>
            ))}
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section className="section">
          <h2>{t('Видео о разработке')}</h2>
          <div className="card-grid">
            {related.map((video) => (
              <VideoCard video={video} key={video.id} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
