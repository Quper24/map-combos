import {
  createContext,
  startTransition,
  use,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createTranslator,
  LANGUAGE_STORAGE_KEY,
  readLanguage,
  SUPPORTED_LANGUAGES,
} from './locale';

export const LanguageContext = createContext({ language: 'ru', t: (value) => value });
let englishLoad;
const loadEnglish = () => (englishLoad ??= import('./en.json').then((module) => module.default));

export function LanguageProvider({ children }) {
  const [language, updateLanguage] = useState(() => {
    let storage;
    try {
      storage = window.localStorage;
    } catch {}
    return readLanguage(
      storage,
      navigator.languages?.length ? navigator.languages : [navigator.language],
    );
  });
  const english = language === 'en' ? use(loadEnglish()) : undefined;
  const value = useMemo(
    () => ({
      language,
      t: createTranslator(language, english),
      setLanguage(next) {
        if (!SUPPORTED_LANGUAGES.includes(next)) return;
        startTransition(() => updateLanguage(next));
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
        } catch {}
      },
    }),
    [language, english],
  );

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language, value]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useTranslation() {
  return useContext(LanguageContext);
}
