import { Binoculars } from '@phosphor-icons/react/dist/csr/Binoculars';
import { ReadingHeader, ReadingPage } from '../../ui/ReadingPage';
import { QuoteCarousel } from './QuoteCarousel';
import { EtfCard, type Ask } from './EtfCard';
import { SectorCard } from './MarketCards';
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
    <ReadingPage className="mo">
      <ReadingHeader title="市场观察" icon={<Binoculars weight="light" aria-hidden="true" />} />
      <QuoteCarousel s={s} ask={ask} active={active} />
      <EtfCard s={s} ask={ask} />
      <SectorCard s={s} ask={ask} />
    </ReadingPage>
  );
}
