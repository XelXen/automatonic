// Names on the command line, for the tools that can do only a part of their work.

/** Those of `all` that were asked for, or all of them. Whoever misspells one is told so. */
export function choose(all, wanted = []) {
  const unknown = wanted.filter((name) => !all.includes(name));
  if (unknown.length > 0) {
    console.error(`There is no "${unknown.join('", "')}". There are: ${all.join(', ')}.`);
    process.exit(1);
  }
  return wanted.length > 0 ? all.filter((name) => wanted.includes(name)) : all;
}
