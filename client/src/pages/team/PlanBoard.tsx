import { Board } from './Board';
import { Library } from './Library';

/**
 * The Plan tab for the selected day: task library (with search) · the day's pool · the Employees
 * tabs (`Board`). On desktop three fixed columns, each the full board height with its own vertical
 * scroll. Drag and drop, with card menus as the keyboard/touch fallback.
 */
export function PlanBoard() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-9.5rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
      <Library />
      <Board />
    </div>
  );
}
