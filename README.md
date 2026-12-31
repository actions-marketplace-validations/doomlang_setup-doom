# setup-doom

Installs the [DOOM programming language](https://doom-lang.org) in GitHub Actions.
It also keeps compiled files and downloaded packages in the cache of GitHub, so that
later runs only build what changed.

```yaml
# .github/workflows/ci.yml
name: ci
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7
      - uses: doomlang/setup-doom@v1
      - run: doom fmt --check
      - run: doom check --locked
      - run: doom test
```

It works on the Linux, macOS, and Windows runners of GitHub, and on your own runners.
Errors of the compiler appear next to the code in pull requests.

## Which version you get

Without further settings, you get the newest version that your `doom.toml` allows:

```toml
[package]
name = "app"
doom = "^0.3"
```

If it does not say, you get the latest release. You can also ask for a version:

```yaml
- uses: doomlang/setup-doom@v1
  with:
    version: "0.3"
```

| `version` | |
|---|---|
| `"0.3.0"` | exactly this one |
| `"0.3"` | the newest 0.3.x |
| `"^0.3.2"`, `">=0.3 <0.5"` | the newest one that fits |
| `latest` | the newest release |

Write numbers in quotes. Otherwise YAML turns `0.10` into `0.1`.

## Settings

| Input | Default | |
|---|---|---|
| `version` | from `doom.toml` | see above |
| `version-file` | `doom.toml` | where the `doom.toml` is, if it is not at the top of the repository |
| `cache` | `true` | load the files of earlier runs |
| `save-cache` | `true` | save them at the end. With `false`, the job only loads them |
| `cache-key` | | any text that separates this cache from others |
| `c-compiler` | Clang | the C compiler, for example `gcc` or `zig cc` |
| `problem-matcher` | `true` | show errors next to the code |
| `token` | the one of the job | lists the versions of DOOM, only needed for older ones |

| Output | |
|---|---|
| `version` | the installed version |
| `path` | the directory of the installation |
| `cache-hit` | `true` if files of an earlier run were loaded |

The action needs no permissions of its own.

## The cache

The cache contains compiled files, results of the linker, and packages from the
registry and from Git. DOOM finds compiled files by a hash of everything that affects
them. So an old cache can never lead to a wrong program, and it helps even after big
changes.

- **Every job has its own cache**, also every job of a matrix. A job that has none yet
  starts with one from another job with the same system and version of DOOM.
- **It does not grow forever.** What a run did not use is left out when it saves.
- **It is only saved when there is something new**, and only if the job succeeds.
- **Pull requests** can load the cache of the main branch, but not change it. That is
  how GitHub protects caches.

To let only the main branch save, which leaves more room for other caches:

```yaml
- uses: doomlang/setup-doom@v1
  with:
    save-cache: ${{ github.ref == 'refs/heads/main' }}
```

You can see and delete caches under *Actions > Caches* in your repository.

## Examples

### Several systems

```yaml
jobs:
  test:
    strategy:
      matrix:
        os: [ubuntu-24.04, ubuntu-24.04-arm, macos-15, windows-2025]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v7
      - uses: doomlang/setup-doom@v1
      - run: doom test
```

On Windows, the action installs Clang with MSYS2, because DOOM does not support the
Microsoft compiler. It sets `DOOM_CC` and changes nothing else.

### Publish a package

This publishes to [doompkg.org](https://doompkg.org) without a password, after you
allowed it in the [settings of the package](https://doom-lang.org/guides/publish-package).

```yaml
on:
  push:
    tags: ["v*"]
permissions:
  contents: read
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7
      - uses: doomlang/setup-doom@v1
        with:
          cache: false
      - run: doom test
      - run: doom publish
```

Do not use a cache where you publish. Then nothing from another run can end up in a
release.

### Build for other systems

```yaml
- uses: mlugg/setup-zig@v2
- uses: doomlang/setup-doom@v1
- run: doom build --release --target aarch64-linux-musl --cc "zig cc" -o app
```

## Security

Every download is compared with the checksum of the release. To be sure that the
action itself does not change, use the hash of a commit instead of `v1`, and let
Dependabot update it. Please report problems [in private](.github/SECURITY.md).

## Getting involved

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to change the action. For questions
about DOOM, there are the
[Discussions](https://github.com/doomlang/doom/discussions).

The name stands for Data-Oriented Optimizing Machine and has nothing to do with the
video game. This action is available under the [MIT license](LICENSE).
