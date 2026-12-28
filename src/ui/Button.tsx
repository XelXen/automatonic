import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from './icons';

interface Props {
  icon: IconName;
  /** Read out by screen readers, and shown as a tip. */
  label: string;
  /** Key that does the same. */
  hotkey?: string;
  onClick: () => void;
  pressed?: boolean;
  tip?: 'above' | 'below' | 'left';
  class?: string;
  children?: ComponentChildren;
}

/** A round button with a picture on it. */
export function IconButton({
  icon,
  label,
  hotkey,
  onClick,
  pressed,
  tip = 'above',
  ...rest
}: Props) {
  return (
    <button
      type="button"
      class={`icon-button ${rest.class ?? ''}`}
      aria-label={label}
      aria-pressed={pressed}
      data-tip={hotkey ? `${label}  ·  ${hotkey}` : label}
      data-side={tip}
      onClick={(event) => {
        onClick();
        // Otherwise the space bar would press it again instead of pausing.
        if (event.detail > 0) event.currentTarget.blur();
      }}
    >
      <Icon name={icon} />
      {rest.children}
    </button>
  );
}
