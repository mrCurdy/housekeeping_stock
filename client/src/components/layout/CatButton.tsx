import { Cat } from 'lucide-react';
import { useState } from 'react';
import { Alert, Button, Modal, Spinner } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

/** The app's only third-party request (`img-src` in the server's CSP). */
const CAT_URL = 'https://cataas.com/cat';

/** A new address each time, so the browser can't answer with the last picture. */
const newCat = () => ({ src: `${CAT_URL}?t=${Date.now()}-${Math.random()}`, status: 'loading' });

/** The header's cat button: a window with a random cat. Nothing is asked of cataas.com before it. */
export function CatButton() {
  const { t } = useI18n();
  const [cat, setCat] = useState<{ src: string; status: string } | null>(null);
  const failed = cat?.status === 'error';
  const next = () => setCat(newCat());

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="max-md:w-8"
        title={t.nav.showCat}
        aria-label={t.nav.showCat}
        onClick={next}
      >
        <Cat className="h-5 w-5" />
      </Button>
      <Modal
        open={!!cat}
        onClose={() => setCat(null)}
        title={t.nav.catAlt}
        footer={!failed && <Button onClick={next}>{t.nav.anotherCat}</Button>}
      >
        {cat && (
          <div className="relative flex h-[min(24rem,55dvh)] flex-col items-center justify-center gap-3">
            {failed ? (
              <>
                <Alert tone="warning">{t.nav.catFailed}</Alert>
                <Button onClick={next}>{t.common.tryAgain}</Button>
              </>
            ) : (
              <>
                {cat.status === 'loading' && <Spinner />}
                <img
                  key={cat.src}
                  src={cat.src}
                  alt={t.nav.catAlt}
                  // No cookies and no referrer (page URLs can hold the QR key) go to cataas
                  crossOrigin="anonymous"
                  referrerPolicy="no-referrer"
                  onLoad={() => setCat({ src: cat.src, status: 'ok' })}
                  onError={() => setCat({ src: cat.src, status: 'error' })}
                  className={cn(
                    'absolute inset-0 size-full object-contain',
                    cat.status === 'loading' && 'invisible',
                  )}
                />
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
