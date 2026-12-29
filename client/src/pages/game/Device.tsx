import { useI18n } from '@/context/I18nContext';
import { totalScore, type Engine } from '@/game/engine';
import { createMatrix } from '@/game/matrix';
import { DPad, RotateKey, ServiceKeys } from './Keys';
import { Lcd } from './Lcd';
import { SidePanel } from './SidePanel';

/**
 * The pocket game in portrait, 100 × 170. It takes the biggest size of that shape that fits its
 * box, and everything inside is measured in cqw of the device: nothing stretches on one axis.
 */
export function Device({ engine }: { engine: Engine }) {
  const { t } = useI18n();
  const { run, saved, mode, games } = engine;
  const game = games[engine.game];
  const view = run && game ? game.view(run.state) : undefined;

  return (
    <div className="flex h-full w-full items-center justify-center [container-type:size]">
      <div
        data-morph="card"
        data-flow="off"
        className="@container aspect-[100/170] w-[min(100cqw,calc(100cqh*100/170))] rounded-[8%] border border-border bg-surface-2 shadow-card"
      >
        <div className="flex h-full flex-col justify-between p-[4cqw]">
          <div className="mx-auto flex gap-[3cqw] rounded-[4cqw] border-4 border-border bg-lcd-bg p-[2cqw]">
            <Lcd
              matrix={view?.matrix ?? createMatrix()}
              label={t.game.screen}
              className="h-[86cqw] w-[43cqw] border border-lcd-on"
            />
            <SidePanel
              score={totalScore(engine)}
              record={(game && saved.records[game.id]) || 0}
              speed={run?.speed ?? saved.speed}
              level={run?.level ?? saved.level}
              next={view?.next}
              lives={run?.lives}
              sound={mode !== 'off' && saved.sound}
              paused={mode === 'pause'}
            />
          </div>
          <ServiceKeys />
          <div className="flex items-center justify-between">
            <DPad />
            <div className="flex flex-1 justify-center">
              <RotateKey />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
