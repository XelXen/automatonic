# 0019: A tag makes a release

## Context

People should be able to download the app and trust that it is what the source says. Whoever
makes a release should not need three computers, or a list of twelve steps.

## Decision

- Pushing a tag like `v1.2.0` makes the release. Nobody uploads anything by hand.
- A release consists of the files that `check.yml` has built. The same workflow has installed
  each of them on its own system and has let it prove itself ([0018](0018-desktop-app.md)). It
  runs for every push, so a release never tries something for the first time.
- The version stands in `package.json` and nowhere else. `npm version` raises it, commits and
  tags. The first job of a release compares tag, version and changelog.
- `CHANGELOG.md` is written by hand, for players. The release takes its text from there, and
  from `docs/INSTALL.md`.
- Files have no version in their names. So links to the latest one never change.
- Only actions by GitHub itself are used, and only the last job may write anything.

There is no certificate. Those for Windows and macOS cost several hundred a year, and the
game earns nothing. The app for macOS has an ad hoc signature, because Apple's chips refuse to
run anything without one. GitHub attests where every file was built, which is a better promise
than a name, but one that systems do not look at.

## Consequences

- Windows and macOS warn about the app. `docs/INSTALL.md` tells what to do.
- A release takes as long as the slowest of three builds, about a quarter of an hour.
- The app for Linux is built on Ubuntu 24.04. It runs there and on everything newer. When that
  runner retires, older systems lose the app.
- With a certificate one day, only the bundling step changes.
