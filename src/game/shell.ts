/**
 * Where the game is. In a browser it has a tab, in the desktop app a window of its own, and
 * in somebody else's page it is a guest without many rights.
 */

/** What the window of the desktop app does for the game. `crates/app` puts it there. */
export interface Shell {
  /** Fill the whole screen, or stop doing so. Without a wish it is the other way round. */
  fillScreen(on?: boolean): Promise<boolean>;
  /** Put a picture to all the others, and tell where that is. */
  keepPicture(name: string, picture: Blob): Promise<string>;
  /** Give the title bar the colour of the paper, such as #f4ebda. */
  matchPaper(colour: string): Promise<void>;
}

declare global {
  interface Window {
    shell?: Shell;
  }
}

export const shell = window.shell;
export const guest = window.top !== window;
/** Whether others can open what stands in the address bar. */
export const hasAddress = !shell && !guest;
