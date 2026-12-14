import { useRef, useState } from 'react';
import { useTranslation } from '../../i18n/Language';
import Icon from '../../components/ui/Icon';
import s from './Mods.module.css';

export default function ScreenshotGallery({ mod }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const touch = useRef(null);
  const [index, setIndex] = useState(null);
  const images = mod.images.map((image, i) => ({
    src: image.src || image,
    alt: image.alt ? t(image.alt) : `${t(mod.title)} ${t('— скриншот')} ${i + 1}`,
  }));
  const multiple = images.length > 1;
  const move = (step) => setIndex((i) => (i + step + images.length) % images.length);

  function swipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) {
      move(dx < 0 ? 1 : -1);
    }
  }

  return (
    <>
      <div className={mod.id === 'cargo-control' ? s.screenshots : 'card-grid'}>
        {images.map(({ src, alt }, i) => (
          <button
            type="button"
            className={s.thumbnail}
            key={i}
            aria-haspopup="dialog"
            onClick={() => {
              setIndex(i);
              dialog.current.showModal();
            }}
          >
            <img src={src} alt={alt} loading="lazy" />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className={s.viewer}
        aria-label={t('Скриншоты')}
        onClose={() => setIndex(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current.close();
        }}
        onKeyDown={(event) => {
          if (!multiple || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key === 'ArrowLeft') move(-1);
          if (event.key === 'ArrowRight') move(1);
        }}
      >
        <button
          type="button"
          className={s.close}
          aria-label={t('Закрыть')}
          onClick={() => dialog.current.close()}
        >
          <Icon name="close" size={24} />
        </button>
        {multiple && (
          <button
            type="button"
            className={s.prev}
            aria-label={t('Предыдущий скриншот')}
            onClick={() => move(-1)}
          >
            <Icon size={24} />
          </button>
        )}
        {index !== null && (
          <img
            key={index}
            {...images[index]}
            onTouchStart={(event) => {
              touch.current = event.touches.length === 1 ? event.touches[0] : null;
            }}
            onTouchEnd={swipe}
          />
        )}
        {multiple && (
          <button
            type="button"
            className={s.next}
            aria-label={t('Следующий скриншот')}
            onClick={() => move(1)}
          >
            <Icon size={24} />
          </button>
        )}
        <div className={s.caption} aria-live="polite">
          {index !== null && (
            <>
              {multiple && (
                <strong>
                  {index + 1} / {images.length}
                </strong>
              )}
              {images[index].alt}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
