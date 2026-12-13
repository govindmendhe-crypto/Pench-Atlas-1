import React from 'react';
import { Info } from 'lucide-react';
import { Language } from '../types';
import { PenchTigerReserveLogo } from './PenchTigerReserveLogo';

interface NavbarProps {
  currentLang: Language;
  onLanguageChange: (lang: Language) => void;
  onGoHome?: () => void;
  onOpenAbout?: () => void;
}

/**
 * Compact Translucent Dark Forest Top App Bar (Always Dark Mode):
 * Left: App Logo + Title
 * Right: Info (माहिती) button and compact Language Pill (मराठी | हिंदी | Eng)
 */
export const Navbar: React.FC<NavbarProps> = React.memo(({
  currentLang,
  onLanguageChange,
  onGoHome,
  onOpenAbout
}) => {
  const [optimisticLang, setOptimisticLang] = React.useState<Language>(currentLang);

  React.useEffect(() => {
    setOptimisticLang(currentLang);
  }, [currentLang]);

  const handleSelectLanguage = (lang: Language) => {
    if (lang === optimisticLang && lang === currentLang) return;
    // 1. Instant visual pill feedback on the very first frame
    setOptimisticLang(lang);
    // 2. Persist preferences & trigger full-app language update without blocking tap paint
    requestAnimationFrame(() => {
      onLanguageChange(lang);
      try {
        localStorage.setItem('app_language', lang);
        if (lang === 'mr') {
          localStorage.setItem('offline_marathi_saved', 'true');
          localStorage.setItem('offline_marathi_timestamp', Date.now().toString());
        }
      } catch {}
    });
  };

  return (
    <header className="shrink-0 w-full max-w-full z-40 print:hidden bg-[#061810] text-white border-b border-white/12 shadow-[0_2px_8px_rgba(0,0,0,0.28)] app-top-navbar">
      <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-5 h-13 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
        {/* Left: App Logo + Title */}
        <button
          type="button"
          onClick={onGoHome}
          data-no-dom-translate="true"
          className="flex items-center gap-1.5 sm:gap-2 min-w-0 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-xl py-1 active:scale-[0.98] transition-transform"
        >
          <PenchTigerReserveLogo
            size={28}
            className="shrink-0"
          />
          <span className="font-display-atlas text-[13px] sm:text-[15px] font-bold tracking-tight text-white truncate leading-tight">
            Flora &amp; Grassland (Pench)
          </span>
        </button>

        {/* Right: Info Button + Compact Language Pill */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {onOpenAbout && (
            <button
              type="button"
              onClick={onOpenAbout}
              aria-label={optimisticLang === 'mr' ? 'माहिती' : optimisticLang === 'hi' ? 'परिचय' : 'About'}
              title={optimisticLang === 'mr' ? 'अ‍ॅप माहिती' : optimisticLang === 'hi' ? 'ऐप परिचय' : 'About'}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-full bg-white/10 hover:bg-white/18 active:scale-95 border border-white/15 text-white inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Info className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="hidden sm:inline">
                {optimisticLang === 'mr' ? 'माहिती' : optimisticLang === 'hi' ? 'परिचय' : 'Info'}
              </span>
            </button>
          )}

          <div
            data-no-dom-translate="true"
            role="group"
            aria-label="Language"
            className="flex items-center bg-black/40 rounded-full p-0.5 border border-white/15 text-[11px] sm:text-xs font-semibold shrink-0"
          >
            {(['mr', 'hi', 'en'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleSelectLanguage(lang)}
                className={`min-h-[30px] px-2 sm:px-2.5 rounded-full transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                  optimisticLang === lang
                    ? 'bg-emerald-500 text-[#051B10] font-bold'
                    : 'text-emerald-100/80 hover:text-white'
                }`}
              >
                {lang === 'mr' ? 'मराठी' : lang === 'hi' ? 'हिंदी' : 'Eng'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
});

Navbar.displayName = 'Navbar';
