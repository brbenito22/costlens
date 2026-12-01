import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { STRINGS, type Lang, type StringKey } from "../i18n/strings";

interface LanguageState {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Translate an explanatory string; supports {var} interpolation. */
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageState>({
  lang: "en",
  setLang: () => {},
  t: (key) => String(key),
});


export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // English only — the language toggle was removed by request.
  const [lang, setLangState] = useState<Lang>("en");

  const setLang = useCallback((_l: Lang) => setLangState("en"), []);

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      const entry = STRINGS[key];
      let s = (entry?.[lang] ?? entry?.en ?? String(key)) as string;
      if (vars) {
        for (const k of Object.keys(vars)) {
          s = s.replace(new RegExp(`\\{${k}\\}`, "g"), String(vars[k]));
        }
      }
      return s;
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLang = (): LanguageState => useContext(LanguageContext);
