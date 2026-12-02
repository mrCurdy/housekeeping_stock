import { DateSwitcher } from '@/components/layout/DateSwitcher';
import { Board } from './Board';
import { Library } from './Library';

/**
 * The Plan tab for the selected day: task library → the day's pool → the member columns
 * (`Board`). Drag and drop, with card menus as the keyboard/touch fallback.
 */
export function PlanBoard() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <DateSwitcher />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
        <Library />
        <Board />
      </div>
    </div>
  );
}
