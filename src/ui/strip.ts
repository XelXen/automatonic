/** Lets a mouse wheel move a row that scrolls to the side, as fingers do by swiping. */
export function sideways(event: WheelEvent & { currentTarget: HTMLElement }) {
  event.currentTarget.scrollLeft += event.deltaY;
}
