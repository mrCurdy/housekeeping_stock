import { useState, type DragEvent } from 'react';

/** Whether a drag carries one of these data types (readable during dragover, unlike the data). */
export const carriesAny = (e: DragEvent, types: readonly string[]) =>
  types.some((t) => e.dataTransfer.types.includes(t));

/**
 * A native HTML5 drop target for the given drag data types: spread `props` on the element and
 * highlight it while `over`. The innermost target takes the drop (it stops propagation).
 */
export function useDropTarget(types: readonly string[], onDrop: (e: DragEvent) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!carriesAny(e, types)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setOver(false);
      },
      onDrop: (e: DragEvent) => {
        setOver(false);
        if (!carriesAny(e, types)) return;
        e.preventDefault();
        e.stopPropagation();
        onDrop(e);
      },
    },
  };
}
