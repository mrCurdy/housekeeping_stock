import { useI18n } from '@/context/I18nContext';
import { totalScore, type Button, type Engine } from '@/game/engine';
import { screenOf } from '@/game/screen';
import { DPad, RotateKey, ServiceKeys } from './Keys';
import { Lcd } from './Lcd';
import { SidePanel } from './SidePanel';

/**
 * The pocket game: 100 × 170 in portrait, 2 × 1 on a phone held sideways (arrows, screen over the
 * service keys, Rotate). It takes the biggest size of that shape that fits its box, and everything
 * inside is measured in cqmin of the device: nothing stretches on one axis.
 */
export function Device({
  engine,
  onKey = () => {},
}: {
  engine: Engine;
  /** A key went down (or repeats while held). */
  onKey?: (key: Button) => void;
}) {
  const { t } = useI18n();
  const { run, saved, mode, games } = engine;
  const game = games[engine.game];
  const view = screenOf(engine);

  return (
    <div className="flex h-full w-full items-center justify-center [container-type:size]">
      <div
        data-morph="card"
        data-flow="off"
        className="aspect-[100/170] w-[min(100cqw,calc(100cqh*100/170))] rounded-[8%/4.7%] border border-border bg-surface-2 bg-device-body shadow-device [container-type:size] landscape-phone:aspect-[2/1] landscape-phone:rounded-[4%/8%] landscape-phone:w-[min(100cqw,calc(100cqh*2))]"
      >
        <div className="grid h-full grid-cols-[auto_1fr] content-between p-[4cqmin] [grid-template-areas:'screen_screen'_'service_service'_'dpad_rotate'] landscape-phone:grid-cols-[51cqmin_1fr_51cqmin] landscape-phone:p-[3cqmin] landscape-phone:[grid-template-areas:'dpad_screen_rotate'_'dpad_service_rotate']">
          <div className="flex gap-[3cqmin] justify-self-center rounded-[4cqmin] border-4 border-border bg-lcd-bg p-[2cqmin] [grid-area:screen]">
            <Lcd
              matrix={view.matrix}
              label={t.game.screen}
              className="h-[86cqmin] w-[43cqmin] border border-lcd-on landscape-phone:h-[66cqmin] landscape-phone:w-[33cqmin]"
            />
            <SidePanel
              score={totalScore(engine)}
              record={(game && saved.records[game.id]) || 0}
              speed={run?.speed ?? saved.speed}
              level={run?.level ?? saved.level}
              next={view.next}
              name={
                mode === 'menu' && game
                  ? (t.game.names as Record<string, string | undefined>)[game.id]
                  : undefined
              }
              variant={
                mode === 'menu' && game && game.variants > 1 ? engine.variant + 1 : undefined
              }
              variantName={
                game &&
                (t.game.variants as Record<string, string[] | undefined>)[game.id]?.[engine.variant]
              }
              lives={run?.lives}
              off={mode === 'off'}
              sound={mode !== 'off' && saved.sound}
              paused={mode === 'pause'}
            />
          </div>
          <div className="[grid-area:service]">
            <ServiceKeys onKey={onKey} />
          </div>
          <div className="self-center [grid-area:dpad]">
            <DPad onKey={onKey} once={mode === 'menu' ? undefined : game?.once} />
          </div>
          <div className="self-center justify-self-center [grid-area:rotate]">
            <RotateKey onKey={onKey} />
          </div>
        </div>
      </div>
    </div>
  );
}
