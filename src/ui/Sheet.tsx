import './sheet.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { panel } from '../game/state';
import { IconButton } from './Button';

interface Props {
  title: string;
  /** Shown next to the title. */
  aside?: ComponentChildren;
  class?: string;
  children: ComponentChildren;
}

/** A large sheet of paper on top of everything else. The drop goes on below it. */
export function Sheet({ title, aside, children, ...rest }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = useRef(true);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Something has to have the focus, and the close button is a poor welcome.
    heading.current!.focus();
    return () => {
      // The dialog reports its end later, when the next sheet may be open already.
      open.current = false;
      dialog.close();
    };
  }, []);
  const close = () => {
    if (open.current) panel.value = null;
  };
  return (
    <dialog
      ref={ref}
      class={`sheet card ${rest.class ?? ''}`}
      aria-label={title}
      onClose={close}
      onPointerDown={(event) => {
        // A press next to the sheet lands on the dialog itself.
        const box = ref.current!.getBoundingClientRect();
        const inside =
          event.clientX > box.left &&
          event.clientX < box.right &&
          event.clientY > box.top &&
          event.clientY < box.bottom;
        if (!inside) close();
      }}
    >
      <header>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        {aside}
        <IconButton icon="close" label="Close" class="plain" tip="left" onClick={close} />
      </header>
      {children}
    </dialog>
  );
}
