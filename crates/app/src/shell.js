// Runs in the page before the game does, and puts everything there that the window can do
// for it. The game knows it as `Shell` (src/game/shell.ts) and never hears about Tauri.
{
  const ask = (command, details, options) =>
    window.__TAURI_INTERNALS__.invoke(command, details, options);

  window.shell = {
    fillScreen: (on) => ask('fill_screen', { on }),
    matchPaper: (colour) => ask('match_paper', { colour }),
    keepPicture: async (name, picture) =>
      ask('keep_picture', await picture.arrayBuffer(), { headers: { name } }),
    // The window has closed. The drop is written down, and then the program ends.
    goodbye: async () => {
      try {
        await window.automatonic?.save();
      } finally {
        await ask('leave');
      }
    },
  };
}
