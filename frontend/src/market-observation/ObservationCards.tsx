import { QuoteCarousel } from './QuoteCarousel';
import { EtfCard, type Ask } from './EtfCard';
import { SectorCard, TurnoverCard } from './MarketCards';
import type { Snapshot } from './data';
import './market.css';
export function ObservationCards({
  s,
  ask,
  active = true,
}: {
  s: Snapshot;
  ask: Ask;
  active?: boolean;
}) {
  return (
    <>
      <QuoteCarousel quotes={s.quotes} active={active} />
      <EtfCard s={s} ask={ask} />
      <div className="mo-pair">
        <TurnoverCard s={s} ask={ask} />
        <SectorCard s={s} ask={ask} />
      </div>
    </>
  );
}
