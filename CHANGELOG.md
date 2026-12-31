# Changelog

What changed for people who use the action. Versions follow
[semantic versioning](https://semver.org), and `v1` always is the newest 1.x.

## Unreleased

The first version:

- Installs DOOM on Linux, macOS, and Windows, and checks the download
- Takes the version from `doom.toml`, or from the input `version`
- Loads and saves compiled files and packages with the cache of GitHub
- Installs Clang on Windows if it is missing
- Shows errors of the compiler next to the code in pull requests
