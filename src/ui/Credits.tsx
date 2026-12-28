import { useEffect, useState } from 'preact/hooks';
import { shell } from '../game/shell';
import { Sheet } from './Sheet';

async function read(list: string) {
  const answer = await fetch(list);
  // Servers for development answer everything with the page itself.
  const isText = answer.headers.get('content-type')?.startsWith('text/plain');
  if (!answer.ok || !isText) return '';
  const text = await answer.text();
  // Sheets have a width of their own. So lines that were only broken because the file is
  // narrow run on, and rows of dashes are not needed.
  return text.replaceAll(/^-{9,}\n/gm, '').replaceAll(/(.{60})\n(?=[A-Za-z"(])/g, '$1 ');
}

/** Who made what, and what that allows. */
export function Credits() {
  const [everywhere, setEverywhere] = useState('');
  const [inTheApp, setInTheApp] = useState('');
  useEffect(() => {
    void read('credits.txt').then(setEverywhere);
    // The desktop app contains more of other people's work than the page does.
    if (shell) void read('licences.txt').then(setInTheApp);
  }, []);
  return (
    <Sheet title="Credits" class="credits">
      <Text text={everywhere} />
      {inTheApp && (
        <details>
          <summary>And in the desktop app</summary>
          <Text text={inTheApp} />
        </details>
      )}
    </Sheet>
  );
}

function Text({ text }: { text: string }) {
  return (
    <pre>
      {text.split(/(https?:\/\/[^\s<>()"]*[^\s<>()".,;:])/).map((part, i) =>
        // Every second part is what the brackets caught.
        i % 2 ? (
          <a key={part + i} href={part} target="_blank" rel="noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </pre>
  );
}
