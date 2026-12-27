# Contributing to HyperFig

## Outside contributions

Bug reports and ideas are welcome as [issues](https://github.com/maxforbou/HyperFig/issues).
Please include the steps to reproduce a problem, the browser, and, where it helps, the scene
file (File → Save) or an exported figure.

For a code change, please open an issue first so we can agree on the approach. Then fork the
repository, make the change on a branch of your fork, and open a pull request into `main`.
Keep it to one topic, follow the source and formatting rules below, and run both test suites
(`node test.mjs` and `node tests/hypertrig.test.mjs`). CI runs on the pull request; the owner
reviews it and decides whether to merge.

The source and formatting rules below apply to every change; the round workflow at the end is
for the project's own development rounds.

## Source and generated files

Edit HyperFig through `src/hyperfig/manifest.mjs` and the source files it lists in order.
The HTML/CSS surroundings live in `src/hyperfig/template/`; classic-script application
code lives in `src/hyperfig/app/`. The canonical shared engines, offline KaTeX bundle and
KaTeX figure-label helpers in `src/shared/` are direct manifest inputs, not copies to fork
or edit separately in a generated page.

Edit HyperTrig likewise through `src/hypertrig/manifest.mjs`: its HTML/CSS surroundings are in
`src/hypertrig/template/`, and its classic-script application code is in `src/hypertrig/app/`.
Shared code stays in `src/shared/`; neither app owns or imports the other app's fragments.

`hyperfig.html` and `hypertrig.html` are generated, self-contained offline deliverables. Do not
hand-edit them, convert their classic scripts to modules, reorder fragments, or clean up code
during an unrelated change. After a source edit, rebuild and verify from the repository root:

```sh
node scripts/build-hyperfig.mjs
node scripts/build-hypertrig.mjs
node scripts/build-hyperfig.mjs --check
node scripts/build-hypertrig.mjs --check
node scripts/test-hyperfig-build.mjs
node scripts/test-hypertrig-build.mjs
```

Each builder uses its manifest's explicit order, validates sentinels and declaration spans,
and compares without writing under `--check`. Every fragment and assembled app must pass
`node --check`. The shared engine/diagram synchronization scripts below use both builders.

- Edit shared GTRI, diagram, triangle, group-domain, or group-action code in their canonical
  `src/shared/*.js` files. Run the corresponding `node scripts/sync-*.mjs` command, then verify
  it with `--check`. These commands assemble HyperFig from source; the GTRI and diagram
  commands also update HyperTrig's shared block.
- The owner draws icons in `scripts/icons.py`, producing `scripts/icons.json`. Apply them with
  `node scripts/generate-icons.mjs` (or the Python wrapper), which updates their source-owned
  spans and rebuilds. Do not edit icon drawings in other files. Verify with
  `node scripts/generate-icons.mjs --check` and `python3 scripts/icons.py --check`.
- Regenerate HyperTrig after editing its template, app fragments or exported labels with
  `node scripts/build-hypertrig.mjs`, then verify `node scripts/build-hypertrig.mjs --check`.
  The single KaTeX 0.16.25 source is `src/shared/katex-0.16.25.html`; never make or fetch a
  second copy for either application.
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
`src/`, the JavaScript tools in `scripts/`, `test.mjs`, and `tests/hypertrig*`. It excludes the
generated triangle surface data. Generated icons and HyperTrig's byte-preserved legacy
template/app fragments stay verbatim; their generators or builders validate them.

The root `hypertrig.test.mjs` is a one-line compatibility entry point. Either HyperTrig test
command runs the split suite and its generated-build check.

## Round workflow (project rounds)

The project builder works in numbered rounds, from a brief, directly in this repository.

1. Pull `main` and make sure it is current before creating a branch.
2. Start each round from `main` on a new branch named `round-N` (for example, `round-99`).
   Keep the round's changes and its required tests on that branch.
3. Add every user-visible change under `## [Unreleased]` in `CHANGELOG.md`, grouped under
   Added, Changed, or Fixed. Describe what a user can now do, not the implementation details.
   For a release, change `HYPERFIG_VERSION` in its owning `src/hyperfig/app/` fragment,
   rebuild `hyperfig.html`, then regenerate `docs.html`. Do not use a source refactor or other
   non-feature change as grounds for a version bump or feature-release note.
4. Run `node scripts/build-hyperfig.mjs --check`, `node scripts/build-hypertrig.mjs --check`,
   `node test.mjs`, and `node tests/hypertrig.test.mjs`. Preserve asynchronous assertions and
   await browser tests.
   Each browser test must own a fresh browser or context and its cleanup, without relying on
   storage clearing or another test's ordering. Share a browser's tabs and focus only when a
   test intentionally needs those interactions. Wait for the relevant render schedule, style,
   DOM state or persisted record instead of assuming a fixed delay; never add a retry to turn
   an intermittent failure green. Keep geometric assertions independent of formula
   simplification, but express on-screen behaviour at screen-pixel precision.
   `HF_TEST_CONCURRENCY=2` is the default browser-test limit; on a small machine retain it
   rather than making unrelated timing changes to the tests.
5. Commit as `Round N: …` and push the `round-N` branch; do not open a pull request. The CI
   workflow runs on every push to a `round-*` branch. Report the commit hash, the CI run and its
   result, the local test counts, and anything not done.
6. Then wait: the outside reviewer checks the round and, with the owner's approval, merges the
   branch into `main` with a merge commit. Do not merge your own round from the builder chat,
   and never push to `main`.

## Releases

Releases are prepared by the owner or the outside reviewer after merging to `main`; the
steps are in [WORKFLOW.md](WORKFLOW.md#releases). Use an annotated tag such as `v1.0.0` with
message `HyperFig 1.0.0`, on a commit whose CI passed.
Do not create a GitHub release from the builder chat.

Follow the standing design, verification, icon, and privacy requirements in
`.skill/hyperfig-house-rules/SKILL.md`. That file is project guidance, not a committed
source of application code or release history.
