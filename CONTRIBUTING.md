# Contributing

Thank you for helping. Everyone here follows the
[code of conduct](.github/CODE_OF_CONDUCT.md). For anything larger than a fix, please
open an issue first, so that nobody works on something that does not fit.

## Setting up

You need Node.js 24 or newer.

```sh
npm ci
npm run check
npm run build
npm test
```

GitHub runs `dist/index.js` and never installs packages. So **run `npm run build` and
commit `dist` with every change in `src`**. CI fails if they do not match.

| Path | |
|---|---|
| `action.yml` | inputs, outputs, and what GitHub starts |
| `src/index.ts` | runs before the steps of a job, and again after them |
| `src/version.ts` `src/releases.ts` | choose a version |
| `src/install.ts` | download, check, and unpack it |
| `src/compiler.ts` | find a C compiler |
| `src/cache.ts` `src/files.ts` | load, clean up, and save the cache |
| `matcher/` | how GitHub recognizes errors of DOOM |
| `dist/` | the finished action, made from `src` |

`npm test` runs the finished action with a made-up release on your computer. Only CI
tests the cache of GitHub and Windows. It builds DOOM from its newest source, so
changes there cannot break this action without anybody noticing.

## Pull requests

- Add a test that fails without your change.
- Describe the change under "Unreleased" in the [changelog](CHANGELOG.md), and in the
  README if there is a new setting.
- Use a title such as `fix: keep packages of git in the cache`. It becomes the commit.

You may use AI tools. You are responsible for what you send, so read it and test it.

## Releasing

For maintainers:

1. Rename "Unreleased" in the changelog to the version and date, set `version` in
   `package.json`, and merge that.
2. Create a release with a new tag such as `v1.0.1` on `main`, with the part of the
   changelog as its text. Choose *Publish this Action to the GitHub Marketplace*.
3. The workflow `release` moves `v1` to it. From then on, everybody who uses `v1` has
   it.

If something is broken, create a new version. Do not move or replace a tag with three
numbers.
