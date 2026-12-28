import type { PartName } from '../sim/schema';
import { useGame } from './context';
import { Portrait } from './Portrait';

/** What a part looks like when it grows on a plain heart. */
export function PartPicture({ part, size }: { part: PartName; size: number }) {
  const game = useGame();
  return <Portrait of={part} paint={(pixels) => game.portraits.ofPart(part, pixels)} size={size} />;
}
