# 0018: The desktop app is the same page in a thin shell

## Context

A page needs a tab, an address and a browser that is not doing something else. Something that
people leave running all day should have a window, an icon and a place on the disk.

Considered: Electron, which brings a whole browser of 150 MB that somebody has to keep up to
date; a native program around `crates/sim`, which would need a second painter and a second
interface; an installable web page, which cannot colour its title bar, needs a server, and is
hard to hand to somebody; and [Tauri](https://tauri.app), which puts a page into the web view
that the system already has.

## Decision

- `crates/app` is a Tauri program that contains `dist/` as it is. An installer has 3 MB.
- The world stays WebAssembly in a worker. In native code a tick would be faster, but every
  frame would have to cross a bridge that was built for small messages, and there would be two
  ways for things to happen instead of one.
- The page knows the app only as `window.shell` (`src/game/shell.ts`), which `shell.js` puts
  there before anything else runs. The word Tauri does not occur in `src/`.
- The shell does what a page cannot do: fill the screen, colour the title bar like the paper,
  put pictures into the picture folder, open links in the browser, keep a second copy from
  starting, remember where the window was, and wait until the drop is saved before it ends.
- It asks for the strong graphics chip only while the machine is plugged in.
- It never goes online. The content security policy forbids it to the page, and there is no
  updater; the help sheet links to the list of releases instead. WebView2 would call Microsoft
  by itself at every start, so `system.rs` does not let it find any address.
- `Automatonic --check folder` starts a new drop, waits until it lives, takes a picture, writes
  down what it saw and tells by its exit code whether all is well.

## Consequences

- The game has to run in three engines: Chromium on Windows, WebKit on macOS, WebKitGTK on
  Linux. The check runs in all of them for every push.
- The core still has no dependencies, but the app stands on more than two hundred crates.
  They are not among the default members of the workspace, so `cargo test` never sees them.
  `scripts/licences.mjs` collects their licences, and the credits show them.
- How new the web view is depends on the system. WebAssembly with SIMD sets the limit: macOS
  13.3, and any Windows and Linux that gets updates.
- Drops in the app and drops in a browser do not know each other. A recipe can be copied from
  one to the other.
