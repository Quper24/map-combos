import { useState } from 'react';
import { useTranslation } from '../../i18n/Language';
import { Link } from 'react-router-dom';
import { combosByVersion, currentComboVersion } from '../../data/comboIndex';
import site from '../../../content/site.json';
import dqLauncher from '../../../content/mods/dqlauncher.json';
import ComboCard from '../../components/ComboCard/ComboCard';
import VideoCard from '../../components/VideoCard/VideoCard';
import Icon from '../../components/ui/Icon';
import ExternalLink from '../../components/ui/ExternalLink';
import { assetUrl, compareCombosByDate, videos } from '../../lib/content';
import { comboPath, isCatalogCombo } from '../../lib/presetCombos';
import winter from '../../components/WinterSnow/WinterSnow.module.css';
import s from './Home.module.css';
const directions = [
  {
    to: '/combos',
    number: '01',
    icon: 'map',
    title: 'Сборки ETS2 и ATS',
    subtitle: 'Больше дорог в ETS2 и ATS',
    text: 'Порядок карт, ссылки и готовые профили для твоего следующего путешествия.',
    label: 'Выбрать сборку',
  },
  {
    to: '/mods',
    number: '02',
    icon: 'grid',
    title: 'Моды и плагины',
    subtitle: 'Больше возможностей',
    text: 'Собственные моды и плагины, которые делают игру интереснее.',
    label: 'Смотреть разработки',
  },
  {
    to: '/vtc',
    number: '03',
    icon: 'truck',
    title: 'Наша VTC',
    subtitle: 'Больше, чем рейсы',
    text: 'Наша VTC, совместные конвои и люди, с которыми по пути.',
    label: 'Познакомиться с VTC',
  },
];
export default function Home() {
  const { t } = useTranslation();
  const boosty = site.socialLinks.find((link) => link.platform === 'boosty');
  const currentCombos = (combosByVersion[currentComboVersion] || []).filter(isCatalogCombo);
  const [featured] = useState(
    () => currentCombos[Math.floor(Math.random() * currentCombos.length)],
  );
  const latest = [...currentCombos].sort(compareCombosByDate).slice(0, 3);
  return (
    <div className="container">
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <span className="eyebrow">{t('Сборки ETS2 и ATS')}</span>
          <h1>
            {t('Весь мир')}
            <br />
            {t('у наших ')}
            <span>{t('колёс.')}</span>
          </h1>
          <p>
            {t(
              'Сборки карт и модов для ETS2 и ATS: готовые сочетания, порядок загрузки и всё необходимое для установки.',
            )}
          </p>
          <div className="actions">
            <Link to="/combos" className="button">
              {t('Готовые сборки')} <Icon name="arrow" size={18} />
            </Link>
            <Link to="/combos/builder" className="button button-secondary">
              {t('Конструктор сборок')} <Icon name="arrow" size={18} />
            </Link>
            {boosty && (
              <ExternalLink href={boosty.url} className="button button-boosty">
                {t('Сборки на Boosty')}
              </ExternalLink>
            )}
          </div>
          <Link to="/faq" className="text-link">
            {t('Частые вопросы')} →
          </Link>
          <div className={s.heroNote}>
            <span />
            {t(' Карты. Моды. Конвои. Одна любовь к дороге.')}
          </div>
        </div>
        {featured ? (
          <Link to={comboPath(featured)} className={`${s.featured} ${winter.cap}`}>
            <span aria-hidden="true" className={`${winter.icicles} ${winter.largeIce}`} />
            <div className={s.featuredImage}>
              <img
                src={assetUrl(featured.preview)}
                width="960"
                height="540"
                alt={t(featured.title)}
                fetchPriority="high"
              />
            </div>
            <div className={s.featuredBottom}>
              <div>
                <span className={s.smallLabel}>
                  {t('Сборка')} · {featured.tags.includes('ats') ? 'ATS' : 'ETS2'}{' '}
                  {featured.version_game}
                </span>
                <h2>{t(featured.title)}</h2>
              </div>
              <span className={s.featuredArrow}>
                <Icon name="arrow" />
              </span>
            </div>
          </Link>
        ) : null}
      </section>
      <section className={s.directions} aria-label={t('Разделы проекта')}>
        {directions.map((item) => (
          <Link className={`${s.direction} ${winter.cap}`} key={item.to} to={item.to}>
            <span aria-hidden="true" className={winter.icicles} />
            <div className={s.directionTop}>
              <Icon name={item.icon} size={25} />
              <span>{item.number}</span>
            </div>
            <h2>{t(item.title)}</h2>
            <span className={s.directionSubtitle}>{t(item.subtitle)}</span>
            <p>{t(item.text)}</p>
            <span className={s.directionLink}>
              {t(item.label)}
              <Icon name="arrow" size={17} />
            </span>
          </Link>
        ))}
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t('Выбирай свой маршрут')}</span>
            <h2>{t('Актуальные сборки')}</h2>
            <p>{t('Порядок карт, ссылки и инструкции — в одном месте.')}</p>
          </div>
          <Link to="/combos" className="text-link">
            {t('Все сборки ')}
            <Icon name="arrow" size={17} />
          </Link>
        </div>
        <div className="card-grid">
          {latest.map((combo) => (
            <ComboCard key={combo.id} combo={combo} />
          ))}
        </div>
      </section>
      {boosty && (
        <section className={`${s.boostyBanner} ${winter.cap}`} aria-label={t('Сборки на Boosty')}>
          <span aria-hidden="true" className={winter.icicles} />
          <div>
            <span className="eyebrow">{t('Поддержи проект — открой больше')}</span>
            <h2>{t('Сборки одним архивом — на Boosty')}</h2>
            <p>
              {t(
                'Ранний доступ к сборкам и скачивание одним архивом. Твоя подписка помогает развивать Quper Simulator.',
              )}
            </p>
          </div>
          <ExternalLink href={boosty.url} className="button button-boosty">
            {t('Перейти на Boosty')}
          </ExternalLink>
        </section>
      )}
      <section
        className={`${s.launcherBanner} ${winter.cap}`}
        aria-labelledby="dq-launcher-heading"
      >
        <span aria-hidden="true" className={winter.icicles} />
        <div>
          <h2 id="dq-launcher-heading">{dqLauncher.title}</h2>
          <p>{t(dqLauncher.summary)}</p>
          <p className={s.launcherNotice}>{t(dqLauncher.notice)}</p>
        </div>
        <Link to={`/mods/${dqLauncher.id}`} className="button button-secondary">
          {t('Подробнее о DQ Launcher')} <Icon name="arrow" size={17} />
        </Link>
      </section>
      <section className={`${s.vtcBanner} ${winter.cap}`}>
        <span aria-hidden="true" className={winter.icicles} />
        <div className={s.vtcIdentity}>
          <img
            src="/img/logo-280.jpg"
            loading="lazy"
            width="140"
            height="140"
            alt={t('Логотип VTC Quper Simulator')}
          />
          <span>VIRTUAL TRUCKING COMPANY</span>
        </div>
        <div className={s.vtcCopy}>
          <span className="eyebrow">{t('Хорошая дорога начинается с компании')}</span>
          <h2>{t('Вместе интереснее.')}</h2>
          <p>
            {t(
              'Без обязательных пробегов, перекрасок и строгих графиков. Только удовольствие от дороги и общения.',
            )}
          </p>
          <Link className="text-link" to="/vtc">
            {t('Присоединиться к Quper Simulator ')}
            <Icon name="arrow" size={18} />
          </Link>
        </div>
        <div className={s.roadMarkClip} aria-hidden="true">
          <span className={s.roadMark} />
        </div>
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t('По ту сторону руля')}</span>
            <h2>{t('Смотри. Вдохновляйся. Поехали.')}</h2>
          </div>
          <Link className="text-link" to="/videos">
            {t('Все видео ')}
            <Icon name="arrow" size={17} />
          </Link>
        </div>
        <div className="card-grid">
          {videos.slice(0, 3).map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      </section>
      <section className={s.socialSection}>
        <div>
          <span className="eyebrow">{t('Остаёмся на связи')}</span>
          <h2>{t('Встречаемся не только в игре.')}</h2>
          <p>{t('Новые видео, обновления сборок и общение — на наших площадках.')}</p>
        </div>
        <div className={s.socialLinks}>
          {site.socialLinks.map((link) => (
            <ExternalLink key={link.platform} href={link.url} className={s.socialLink}>
              {t(link.label)}
            </ExternalLink>
          ))}
        </div>
      </section>
    </div>
  );
}
