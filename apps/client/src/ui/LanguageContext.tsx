import type { Language } from "@sim/contracts";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { UI, type UiCopy } from "../i18n/ui.ts";

interface LanguageValue {
  language: Language;
  setLanguage: (l: Language) => void;
  t: UiCopy;
}

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("es");
  const value = useMemo(() => ({ language, setLanguage, t: UI[language] }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageValue {
  const v = useContext(LanguageContext);
  if (!v) throw new Error("useLanguage must be used inside LanguageProvider");
  return v;
}
