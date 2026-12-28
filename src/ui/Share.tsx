import { useState } from 'preact/hooks';
import { encode } from '../game/recipe';
import { notify, recipeName, seed } from '../game/state';
import { useGame } from './context';
import { Icon } from './icons';
import { Sheet } from './Sheet';

/** A link to this very drop, and a picture of it. */
export function Share() {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  const link = `${location.origin}${location.pathname}#${encode(game.recipe)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      notify('Copied. Whoever opens it gets the same drop');
    } catch {
      notify('The browser would not let me copy. Please copy it by hand');
    }
  };
  const develop = async () => {
    setBusy(true);
    const picture = await game.photo();
    setBusy(false);
    if (!picture) return notify('That did not work');
    const url = URL.createObjectURL(picture);
    const name = (recipeName.value || 'drop').toLowerCase().replaceAll(' ', '-');
    Object.assign(document.createElement('a'), {
      href: url,
      download: `automatonic-${name}-${seed.value}.png`,
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Sheet title="Share this drop" class="share">
      <p>
        The link holds the whole recipe. The same recipe always grows into the same world, down to
        the last creature, for as long as nobody touches it.
      </p>
      <div class="link">
        <input
          readOnly
          value={link}
          aria-label="Link"
          onFocus={(event) => event.currentTarget.select()}
        />
        <button type="button" class="text-button main" onClick={copy}>
          <Icon name="link" size={19} /> Copy
        </button>
      </div>
      <button type="button" class="text-button" disabled={busy} onClick={develop}>
        <Icon name="camera" size={20} /> Save a picture
      </button>
    </Sheet>
  );
}
