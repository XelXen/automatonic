import { useEffect, useState } from 'preact/hooks';
import { encode, findRecipe } from '../game/recipe';
import { guest, hasAddress, shell } from '../game/shell';
import { notify, panel, recipeName, seed } from '../game/state';
import { useGame } from './context';
import { Icon } from './icons';
import { Sheet } from './Sheet';

/**
 * A link to this very drop, and a picture of it. Takes recipes from others, too. Where the
 * address is not one that others can open, there is no link, only the recipe itself.
 */
export function Share() {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState('');
  useEffect(() => () => URL.revokeObjectURL(photo), [photo]);
  const recipe = encode(game.recipe);
  const link = hasAddress ? `${location.origin}${location.pathname}#${recipe}` : recipe;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      notify(`Copied. Whoever ${hasAddress ? 'opens it' : 'pastes it here'} gets the same drop`);
    } catch {
      notify('The browser would not let me copy. Please copy it by hand');
    }
  };
  const pour = (text: string) => {
    const found = findRecipe(text);
    if (!found) return notify('There is no recipe in that');
    if (encode(found) === recipe) return;
    game.create(found);
    panel.value = null;
  };
  const develop = async () => {
    setBusy(true);
    const picture = await game.photo();
    setBusy(false);
    if (!picture) return notify('That did not work');
    const url = URL.createObjectURL(picture);
    setPhoto(url);
    // Guests may not save files. They get to see it, and can do the rest by hand.
    if (guest) return;
    const name = `${(recipeName.value || 'drop').toLowerCase().replaceAll(' ', '-')}-${seed.value}`;
    if (shell) {
      const place = await shell.keepPicture(name, picture).catch(() => '');
      return notify(place ? `Saved as ${place}` : 'The picture could not be saved');
    }
    const download = `automatonic-${name}.png`;
    Object.assign(document.createElement('a'), { href: url, download }).click();
  };
  return (
    <Sheet title="Share this drop" class="share">
      <p>
        {hasAddress
          ? 'The link holds the whole recipe. The same recipe'
          : 'This is the whole recipe. It'}{' '}
        always grows into the same world, down to the last creature, for as long as nobody touches
        it. Got one from somebody else? Paste it here.
      </p>
      <div class="link">
        <input
          value={link}
          aria-label={hasAddress ? 'Link' : 'Recipe'}
          spellcheck={false}
          autocomplete="off"
          onFocus={(event) => event.currentTarget.select()}
          onPaste={(event) => pour(event.clipboardData?.getData('text') ?? '')}
          onKeyDown={(event) => {
            if (event.key === 'Enter') pour(event.currentTarget.value);
          }}
        />
        <button type="button" class="text-button main" onClick={copy}>
          <Icon name="link" size={19} /> Copy
        </button>
      </div>
      <button type="button" class="text-button" disabled={busy} onClick={develop}>
        <Icon name="camera" size={20} /> {guest ? 'Take' : 'Save'} a picture
      </button>
      {photo && <img class="photo" src={photo} alt="The drop, as it looks right now" />}
    </Sheet>
  );
}
