"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, useCallback, ReactNode } from "react";
import { usePathname } from "next/navigation";
import { translations, Locale, Dict } from "@/lib/i18n";

const STORAGE_KEY = "photobrelok_lang";
// Кастомное событие нужно, чтобы переключение языка отражалось в этой же вкладке —
// нативное 'storage' событие срабатывает только в ДРУГИХ вкладках.
const LANG_CHANGE_EVENT = "photobrelok_lang_change";

/** У румынской главной свой адрес (/ro): так её видит Google и на неё можно вести рекламу. */
const RO_PATH = "/ro";

function getSnapshot(): Locale {
  if (window.location.pathname === RO_PATH) return "ro";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "ru" || saved === "ro") return saved;
    if (navigator.language?.toLowerCase().startsWith("ro")) return "ro";
  } catch {
    // localStorage недоступен (приватный режим и т.п.) — используем русский по умолчанию
  }
  return "ru";
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(LANG_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(LANG_CHANGE_EVENT, callback);
  };
}

interface LanguageContextValue {
  lang: Locale;
  setLang: (l: Locale) => void;
  dict: Dict;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Сервер знает только адрес: /ro отдаём на румынском, остальное на русском. Клиент при гидратации
  // начинает с того же значения, поэтому расхождения нет.
  const getServerSnapshot = (): Locale => (pathname === RO_PATH ? "ro" : "ru");
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Пришли сразу на /ro: запоминаем язык, чтобы политика и «Спасибо» тоже открылись на румынском
  useEffect(() => {
    if (pathname !== RO_PATH) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, "ro");
    } catch {
      // localStorage недоступен: язык всё равно задаёт адрес
    }
  }, [pathname]);

  // Язык документа должен совпадать с языком интерфейса (WCAG 3.1.1)
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // язык не сохранится между визитами, но переключение в этой сессии всё равно сработает
    }
    // На главной меняем адрес без перезагрузки: загруженные в конструктор фото остаются на месте
    const { pathname: path, search, hash } = window.location;
    if (path === "/" || path === RO_PATH) {
      window.history.replaceState(window.history.state, "", (l === "ro" ? RO_PATH : "/") + search + hash);
    }
    window.dispatchEvent(new Event(LANG_CHANGE_EVENT));
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang, dict: translations[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage должен использоваться внутри LanguageProvider");
  return ctx;
}
