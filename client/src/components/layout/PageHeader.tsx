import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PageTitleContext } from './PageTitleContext';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  const slot = useContext(PageTitleContext);
  const h1 = slot ? (
    createPortal(<h1 className="truncate font-semibold tracking-tight max-md:line-clamp-2 max-md:text-sm max-md:leading-tight max-md:whitespace-normal">{title}</h1>, slot)
  ) : (
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
  );
  if (slot && !description && !actions) return h1;
  return (
    <>
      {slot && h1}
      <div className="mb-6 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-end sm:justify-between sm:text-left">
        <div>
          {!slot && h1}
          {description && (
            <p className={slot ? 'text-sm text-fg-muted' : 'mt-1 text-sm text-fg-muted'}>
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex shrink-0 justify-center gap-2">{actions}</div>}
      </div>
    </>
  );
}
