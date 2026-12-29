import { X } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { WindowMorph } from './WindowMorph';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Shown below the footer (the cleaning dialog's note history) */
  after?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };

/**
 * Built on native <dialog>: focus trapping, Esc-to-close and top-layer stacking come for free.
 * It grows out of what was pressed and returns into it (`WindowMorph`).
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  after,
  size = 'md',
}: ModalProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  // Before paint, and before a wrapper measures it (`RoomMorph`)
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <WindowMorph open={open} target={ref}>
      <dialog
        ref={ref}
        onClose={onClose}
        onCancel={(e) => {
          // Esc closes through the owner, so the dialog is still open when `WindowMorph` and `RoomMorph` picture it
          if (e.target !== ref.current) return;
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => e.target === ref.current && onClose()}
        className={cn(
          'm-auto w-[calc(100%-2rem)] rounded-lg border border-border bg-surface p-0 text-fg shadow-pop backdrop:bg-scrim backdrop:backdrop-blur-scrim',
          widths[size],
        )}
      >
        {open && (
          <div className="flex flex-col">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <div className="flex flex-col gap-1">
                {title && <h2 className="text-lg font-semibold">{title}</h2>}
                {description && <p className="text-sm text-fg-muted">{description}</p>}
              </div>
              <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={t.common.close}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            {children && <div className="px-5 py-4">{children}</div>}
            {footer && (
              <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
                {footer}
              </div>
            )}
            {after && <div className="border-t border-border px-5 py-4">{after}</div>}
          </div>
        )}
      </dialog>
    </WindowMorph>
  );
}
