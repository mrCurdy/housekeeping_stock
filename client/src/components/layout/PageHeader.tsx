import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PageTitleContext } from './PageTitleContext';

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  /** A small first line above the title (a greeting); each line truncates on its own. */
  kicker?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  const slot = useContext(PageTitleContext);
  const heading = kicker ? (
    <h1 className="min-w-0 max-w-full font-semibold tracking-tight md:text-center">
      <span className="block truncate text-xs font-normal leading-4 text-fg-muted md:text-sm md:leading-5">
        {kicker}
        {/* Read as "greeting, name", not shown */}
        <span className="sr-only">,</span>
      </span>{' '}
      <span className="block truncate text-base leading-5 md:text-lg md:leading-6">{title}</span>
    </h1>
  ) : (
    <h1
      className={
        slot
          ? 'truncate font-semibold tracking-tight max-md:line-clamp-2 max-md:text-sm max-md:leading-tight max-md:whitespace-normal'
          : 'text-2xl font-semibold tracking-tight'
      }
    >
      {title}
    </h1>
  );
  const h1 = slot ? createPortal(heading, slot) : heading;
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
