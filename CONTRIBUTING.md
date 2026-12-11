# Contributing to HyperFig

## Round workflow

1. Pull `main` and make sure it is current before creating a branch.
2. Start each round from `main` on a new branch named `round-N` (for example, `round-99`).
   Keep the round's changes and its required tests on that branch.
3. Add every user-visible change under `## [Unreleased]` in `CHANGELOG.md`, grouped under
   Added, Changed, or Fixed. Describe what a user can now do, not the implementation details.
   Change the single `HYPERFIG_VERSION` declaration in `hyperfig.html` only for a release,
   then regenerate `docs.html` with `node scripts/generate-docs.mjs`.
4. Run `node test.mjs` and `node hypertrig.test.mjs`. Preserve asynchronous assertions and
   await browser tests. On a small machine, `HF_TEST_CONCURRENCY=2 node test.mjs` limits
   simultaneous Chromium instances without changing the tests.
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
