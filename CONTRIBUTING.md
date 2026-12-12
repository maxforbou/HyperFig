# Contributing to HyperFig

## Source and generated files

Edit HyperFig through `src/hyperfig/manifest.mjs` and the source files it lists in order.
The HTML/CSS/KaTeX surroundings live in `src/hyperfig/template/`; classic-script application
code lives in `src/hyperfig/app/`. The canonical shared engines in `src/shared/` are direct
manifest inputs, not copies to fork or edit separately in a generated page.

`hyperfig.html` is a generated, self-contained offline deliverable. Do not hand-edit its
interior, convert the classic script to modules, reorder fragments, or clean up code during
an unrelated change. After a source edit, rebuild and verify from the repository root:

```sh
node scripts/build-hyperfig.mjs
node scripts/build-hyperfig.mjs --check
node scripts/test-hyperfig-build.mjs
```

The builder uses the manifest's explicit order, validates its sentinels and declaration
spans, and compares without writing under `--check`. Every fragment and the assembled app
must pass `node --check`. `hypertrig.html` remains a separately maintained standalone page;
only its existing shared engine/diagram regions are synchronized by the scripts below.

- Edit shared GTRI, diagram, triangle, group-domain, or group-action code in their canonical
  `src/shared/*.js` files. Run the corresponding `node scripts/sync-*.mjs` command, then verify
  it with `--check`. These commands assemble HyperFig from source; the GTRI and diagram
  commands also update HyperTrig's shared block.
- The owner draws icons in `scripts/icons.py`, producing `scripts/icons.json`. Apply them with
  `node scripts/generate-icons.mjs` (or the Python wrapper), which updates their source-owned
  spans and rebuilds. Do not edit icon drawings in other files. Verify with
  `node scripts/generate-icons.mjs --check` and `python3 scripts/icons.py --check`.
- Regenerate documentation with `node scripts/generate-docs.mjs`. It reads the generated app,
  so build first. Confirm an unchanged extraction produces byte-identical `docs.html`.

Run `git diff --check`, all sync/icon checks, and both complete suites before committing.
The ordinary `file://` artifacts remain `hyperfig.html`, `hypertrig.html`, and `docs.html` at
the repository root; the build adds no runtime server, package, fetch, or module requirement.

## Formatting

Install the pinned formatter dependencies after checking out the repository and whenever the
lockfile changes:

```sh
npm install
```

After editing JavaScript source or test files, run `npm run format`. Check formatting without
writing with `npm run format:check`; the main test suite enforces this check. Formatting covers
`src/`, the JavaScript tools in `scripts/`, and `test.mjs`. It excludes the generated triangle
surface data and preserves every generated icon region verbatim, so those generated regions
must still be changed only through their established generators.

## Round workflow

1. Pull `main` and make sure it is current before creating a branch.
2. Start each round from `main` on a new branch named `round-N` (for example, `round-99`).
   Keep the round's changes and its required tests on that branch.
3. Add every user-visible change under `## [Unreleased]` in `CHANGELOG.md`, grouped under
   Added, Changed, or Fixed. Describe what a user can now do, not the implementation details.
   For a release, change `HYPERFIG_VERSION` in its owning `src/hyperfig/app/` fragment,
   rebuild `hyperfig.html`, then regenerate `docs.html`. Do not use a source refactor or other
   non-feature change as grounds for a version bump or feature-release note.
4. Run `node scripts/build-hyperfig.mjs --check`, `node test.mjs`, and
   `node hypertrig.test.mjs`. Preserve asynchronous assertions and await browser tests.
   Each browser test must own a fresh browser or context and its cleanup, without relying on
   storage clearing or another test's ordering. Share a browser's tabs and focus only when a
   test intentionally needs those interactions. Wait for the relevant render schedule, style,
   DOM state or persisted record instead of assuming a fixed delay; never add a retry to turn
   an intermittent failure green. Keep geometric assertions independent of formula
   simplification, but express on-screen behaviour at screen-pixel precision.
   `HF_TEST_CONCURRENCY=2` is the default browser-test limit; on a small machine retain it
   rather than making unrelated timing changes to the tests.
5. Commit and push the `round-N` branch. Open a pull request into `main` titled
   `Round N: …`, with the brief's items and the local test counts in its body.
   The CI workflow runs on pull requests into `main`.
6. Then wait: the outside reviewer or the owner merges the pull request.
   Do not merge your own round from the builder chat.

## Releases

Releases are prepared by the owner or the outside reviewer after merging to `main`.
Use an annotated tag such as `v0.9.0` with message `HyperFig 0.9.0`.
Do not create a GitHub release from the builder chat.

Follow the standing design, verification, icon, and privacy requirements in
`.skill/hyperfig-house-rules/SKILL.md`. That file is project guidance, not a committed
source of application code or release history.
