import { DEFAULT_TEAM_LEVELS, teamLevels, teamLevelsSchema } from '@app/shared';
import { Paintbrush } from 'lucide-react';
import { useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';

/** The daily level thresholds of My day: Silver % and Gold % (silver < gold; defaults = reset). */
export function TeamLevelsCard() {
  const { t } = useI18n();
  const tx = t.settings.teamLevels;
  const { data, updateSettings } = useStock();
  const stored = teamLevels(data.settings);
  const [silver, setSilver] = useState(String(stored.silver));
  const [gold, setGold] = useState(String(stored.gold));
  // A stored change (save, poll, another admin) resets the fields.
  const [seen, setSeen] = useState(stored);
  if (seen.silver !== stored.silver || seen.gold !== stored.gold) {
    setSeen(stored);
    setSilver(String(stored.silver));
    setGold(String(stored.gold));
  }

  const parsed = teamLevelsSchema.safeParse({ silver: Number(silver), gold: Number(gold) });
  const changed = Number(silver) !== stored.silver || Number(gold) !== stored.gold;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Paintbrush className="h-4 w-4 text-fg-muted" />
          {tx.title}
        </CardTitle>
        <CardDescription>{tx.description}</CardDescription>
      </CardHeader>
      <CardBody>
        <form
          className="flex flex-wrap items-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (parsed.success && changed) updateSettings({ teamLevels: parsed.data });
          }}
        >
          <FormField
            label={tx.silver}
            error={parsed.success ? undefined : tx.invalid}
            hint={tx.hint(DEFAULT_TEAM_LEVELS.silver, DEFAULT_TEAM_LEVELS.gold)}
            className="w-full sm:w-48"
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={silver}
              onChange={(e) => setSilver(e.target.value)}
            />
          </FormField>
          <FormField label={tx.gold} className="w-full sm:w-48">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={gold}
              onChange={(e) => setGold(e.target.value)}
            />
          </FormField>
          <Button type="submit" disabled={!parsed.success || !changed} className="sm:mt-6">
            {tx.save}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
