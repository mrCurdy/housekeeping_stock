import { useEffect, useRef, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { WindowMorph } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { POPOVER_MORPH_MS } from '@/lib/morph';

/** The app's only external image (`img-src` in the server's CSP). */
const CAT_URL = 'https://cataas.com/cat';
const SHOW_MS = 5000;

/**
 * The app name. A click brings a random cat down into the top-left corner for 5 s; nothing is asked
 * of cataas.com before that. It grows out of the name once loaded and returns into it; a load error
 * shows nothing.
 * `titleRef` (phone): the slot for the page's h1; a title there hides the name and the button covers it.
 */
export function CatButton({ titleRef }: { titleRef?: Ref<HTMLDivElement> }) {
  const { t } = useI18n();
  const [cat, setCat] = useState<{ src: string; shown: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const shown = cat?.shown ?? false;
  const src = cat?.src;

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setCat((c) => c && { ...c, shown: false }), SHOW_MS);
    return () => clearTimeout(timer);
  }, [shown, src]);

  return (
    <>
      <div className="group/title relative flex w-fit max-w-full items-center">
        {titleRef && <div ref={titleRef} className="min-w-0" />}
        <button
          ref={button}
          type="button"
          aria-label={t.nav.showCat}
          className="focus-ring cursor-pointer rounded-md font-semibold group-has-[h1]/title:absolute group-has-[h1]/title:inset-0"
          onClick={() => setCat({ src: `${CAT_URL}?t=${Date.now()}`, shown: false })}
        >
          <span className="group-has-[h1]/title:hidden">{t.appName}</span>
        </button>
      </div>
      {cat &&
        createPortal(
          <WindowMorph open={shown} target={box} door={button} ms={POPOVER_MORPH_MS}>
            <div
              ref={box}
              className={cn(
                'pointer-events-none fixed top-2 left-2 z-50 size-32 overflow-hidden rounded-lg border border-border bg-surface shadow-lg sm:size-40',
                !shown && 'invisible',
              )}
            >
              <img
                key={cat.src}
                src={cat.src}
                alt={t.nav.catAlt}
                // No cookies and no referrer go to cataas
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
                onLoad={() => setCat((c) => c && { ...c, shown: true })}
                onError={() => setCat(null)}
                className={cn('size-full object-cover', !shown && 'invisible')}
              />
            </div>
          </WindowMorph>,
          document.body,
        )}
    </>
  );
}
