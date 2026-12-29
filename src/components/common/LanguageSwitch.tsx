import { useAppStore } from '../../application/store/appStore';
import { LANGUAGES, LANGUAGE_NAMES } from '../../localization';
import { useT } from '../../localization/useT';

export function LanguageSwitch() {
  const { t, language } = useT();
  const setLanguage = useAppStore((state) => state.setLanguage);

  return (
    <div role="group" aria-label={t.common.language} className="inline-flex overflow-hidden rounded-full ring-1 ring-neon-cyan/40">
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
          className={`min-h-10 px-4 text-sm font-semibold transition ${
            language === code ? 'bg-neon-cyan text-ink' : 'bg-panel/80 text-slate-200 hover:bg-neon-cyan/15'
          }`}
        >
          {LANGUAGE_NAMES[code]}
        </button>
      ))}
    </div>
  );
}
