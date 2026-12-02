---
trigger: glob
globs: "src/utils/fs-safe.mjs, src/utils/exec.mjs, src/core/**/*.mjs, bin/**/*.mjs, src/**/*.mjs"
description: Path traversal, symlink safety, TOCTOU protection, manifest integrity, and consent rules for filesystem and command execution.
---

# Filesystem & Execution Security

- Validate every target directory and relative file path before any read, mkdir, or write operation.
- Reject absolute paths, `..` traversal, empty segments, null bytes (`\0`), drive-relative or NTFS ADS colons (`:`), and Windows reserved device names (`con`, `prn`, `aux`, `nul`, `com1`-`com9`, `lpt1`-`lpt9`).
- Split relative paths on `/[\\/]/` during intermediate-directory symlink walks (`lstatSync`), handle dangling symlinks explicitly, and minimize TOCTOU gaps (`O_NOFOLLOW` / atomic write safeguards where supported).
- Preserve all pre-existing user-managed files (`init`) and modified managed files (`update`), reporting conflicts with exit code `2` rather than overwriting.
- Never install dependencies (`npm install`), run `git init`, commit, push, or publish automatically without explicit opt-in flags/consent.
- Use `spawnSync(..., { shell: false })` with fixed commands/arguments (handle Windows `.cmd` safely without interpolating user input into shell strings).
- Never embed, read, log, or expose secrets, tokens, or real credentials.

