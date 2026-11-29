import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import site from '../../content/site.json';
import { metadataForPath, metadataTags, sectionMetadata } from '../lib/pageMetadata';
import { useTranslation } from '../i18n/Language';

export default function PageMetadata() {
  const { pathname } = useLocation();
  const { t, language } = useTranslation();
  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/';
    let active = true;
    function update(metadata) {
      if (!active) return;
      metadata.title = t(metadata.title);
      metadata.description = t(metadata.description);
      document.title = metadata.title;
      const tags = metadataTags(metadata, site.domain);
      tags['og:locale'] = language === 'en' ? 'en_US' : 'ru_RU';
      for (const [key, value] of Object.entries(tags)) {
        const attribute = key.startsWith('og:') ? 'property' : 'name';
        let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
        if (!tag) {
          tag = document.createElement('meta');
          tag.setAttribute(attribute, key);
          document.head.append(tag);
        }
        tag.content = value;
      }
      let canonical = document.head.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.append(canonical);
      }
      canonical.href = tags['og:url'];
    }
    const updateDefault = () => update(metadataForPath(path));
    if (/^\/mods\/[^/]+$/.test(path)) {
      import('../lib/mods').then(
        ({ mods }) => update(metadataForPath(path, [], mods)),
        updateDefault,
      );
    } else if (
      path !== '/' &&
      !Object.hasOwn(sectionMetadata, path) &&
      /^\/(?:combos\/)?[^/]+$/.test(path)
    ) {
      import('../data/comboIndex').then(
        ({ allCombos }) => update(metadataForPath(path, allCombos)),
        updateDefault,
      );
    } else {
      updateDefault();
    }
    return () => {
      active = false;
    };
  }, [pathname, t, language]);
  return null;
}
