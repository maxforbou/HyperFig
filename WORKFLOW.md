# How HyperFig was built: a workflow for research software with AI agents

HyperFig and HyperTrig were written almost entirely by AI agents, directed by a mathematician. This file
describes the process we converged on, including the mistakes that shaped it, so that others (or we, on the
next project) can start from it. It is not specific to hyperbolic geometry.

## Roles

| Role | Who | Does |
|---|---|---|
| **Owner** | the researcher | Decides what the software should do and how it should look; answers design questions; certifies the mathematics. |
| **Builder** | an agent on [Open Math OS](https://os.openmathmodel.org) | Writes the code, runs the tests, commits and pushes each round. |
| **Reviewer** | Claude Code (Anthropic), on the owner's machine | Briefs the builder, verifies every round independently, triages reviews, draws the icons, keeps the owner's decisions, and protects private material. |
| **Testers** | separate agents on Open Math OS | Independent passes: functional (beta) and usability (UX). They report; they never fix. |

The split matters: the agent that wrote a feature is a poor judge of whether it works. Every claim of success was
re-checked by someone else, and that caught most of the real problems.

## Setting up

### GitHub
1. Create the repository **private**. Keep it private until the pre-publication checklist below is done.
2. Set the git identity to your GitHub **noreply address** (Settings → Emails on GitHub shows it) in every clone
   and every tool that commits for you: `git config user.email "<id>+<user>@users.noreply.github.com"`.
   Agents commit under their own identity (e.g. `agent@localhost`). Otherwise your personal email ends up in the
   history, and removing it later means rewriting the history.
3. Add a `.gitignore` for agents' scratch folders and skills (`.scratch/`, `.skill/`) from day one.
4. Add a CI workflow that runs the test suites on `main`. It catches what a single agent run misses.
5. Work on one branch (`main`). Side branches by different tools diverged and had to be merged by hand.

### Open Math OS
1. Create a team and one **project** for the software, private, with model training **off**.
2. Bind the project to the GitHub repository so its agents can pull and push. A review-only project can be bound
   read-only.
3. Create an API key and store it in a file only your account can read (e.g. `~/.openmathos/platform_key`).
   Never paste it into a chat; tools read it from the file.
4. One chat per role: one for the builder, and a **fresh chat for each review pass**. Chats have a size limit
   (see Lessons), and a fresh chat also gives an unbiased reviewer.
5. Put the standing rules in a project skill (`.skill/<project>-house-rules/SKILL.md`, see Templates) and tell
   every new chat to read it first. Briefs then stay short.

### Claude Code (the reviewer)
1. Run it on the owner's machine, in the local clone of the repository (the desktop app works well; Remote
   Control lets the owner follow and answer from a phone).
2. Give it the Open Math OS key file and the API endpoint. It drives the builder through the API: `chat_say`
   sends a brief, `session_history` reads progress, `files_upload` and `files_download` move data and skills, and
   `wake` restarts a sleeping machine.
3. Let it keep two things: a **decisions file** (every choice the owner made, so it is never asked twice) and a
   **workflow skill** with its scripts (send a brief, queue briefs behind the builder's current turn, read
   histories). Keep them in a durable folder, not a temporary one.
4. Serve the app locally (`python -m http.server`) and let the reviewer test it in a real browser.

## The cycle

1. **Owner asks** for a feature or reports a problem, in plain words.
2. **Reviewer clarifies.** Design choices go back to the owner as a few options with a recommendation, one question at a time. Technical bugs need no question.
3. **Reviewer writes the round brief** (see Templates): numbered, with exact reproduction steps, expected
   behaviour, constraints, tests to add, and the commit message.
4. **Builder implements**, runs the tests, commits "Round N: …", pushes, and reports the hash and test counts.
5. **Reviewer verifies in the real app**: pull, reload, click through the feature, measure. Problems become the next round.
6. **Testers** run independent passes at milestones: functional passes, and usability passes with fixed tasks
   whose click counts are compared from pass to pass.
7. **Reviewer triages** the testers' findings: reproduces each, discards taste where the owner did not ask for it,
   and turns the rest into a round.

Rounds queue: the reviewer sends the next brief when the builder's current turn has ended, so the builder is never interrupted mid-task.

## Lessons (each cost at least one round)

- **Keep agent chats small.** A builder chat died when its history passed the platform's 8 MB message limit,
  after it had looked at many screenshots. Since then: agents never load images into the conversation; reviewers
  may use at most ~20 small JPEGs per pass; one fresh chat per review pass.
- **Wait for the end of a turn, not for a text match.** A watcher that looked for its own previous message in the
  last 200 records never fired once a long turn pushed it out. Wait for "the latest record is a turn end, later than my send".
- **Check every number in a brief.** One brief gave piece counts that were really counts of tiles crossed; the
  builder spent a turn chasing closures that could not exist.
- **Verify, do not trust "done".** Reports of success missed an instruction line hidden below the window, a tiling
  rotated against its domain, and duplicate entries. A two-minute check in the browser found each.
- **Check the mathematics independently.** Fundamental domains were checked against area, genus and known systoles;
  tilings against invariance under the side pairings; duplicate removal against an external database (LMFDB).
- **Icons by one hand.** Icons drawn by successive agents drifted into an inconsistent mess. One owner of the
  icons (here the reviewer, from a generator script) fixed that.
- **Do not rewrite history while an agent is working.** When history must change (e.g. to remove an email), wait
  until the builder is idle, then tell it to reset to the remote.
- **Background loops survive their parent.** Stopping a shell task did not kill the script it was running; old
  senders went on sending. Check the process list after stopping one.
- **One tool per repository.** A few fixes made with another assistant used the owner's personal email and a side
  branch; they had to be rewritten and merged.

## Protecting unpublished research

Software written next to active research can leak it: data in tests, a method in a helper, a sentence in a comment.
- **Say exactly what is private.** Give the agents a precise list of methods and data that must not appear. A vague
  "keep the research private" is not enough. Say also what is allowed (e.g. published methods), so agents do not
  over-correct.
- **Data for agents goes in ignored folders** (`.scratch/`), is deleted after use, and the agent confirms deletion.
- **Tests compare against recomputed values**, or against values that may be published, never against private data.
- **Search the whole history before publishing**: pick values that occur only in the private data and grep every commit for them.
- Comments and docs should not mention "the owner's private data" either; that alone tells readers it exists.

## Before making the repository public

- Personal email in the history (rewrite to the noreply address if needed, while the repository is still private).
- Search every commit for keys, tokens, local paths and private data.
- Remove development leftovers (specification prompts, screenshots).
- Licence (we chose MIT), credits for bundled libraries and data, and a references section.
- A note on how it was made, naming the AI tools used.
- The test suite green in CI.

## Templates

### Round brief
```
Round N: <title>. Pull main first; follow .skill/<project>-house-rules/SKILL.md.

<One paragraph: why (what the owner asked or what a review found).>

1. <Change>. Repro: <exact steps>. Expected: <behaviour>. Actual: <behaviour>.
   Constraints: <what must not change>.
2. …

Tests: <what each test checks>.
Commit as "Round N: <title>", push, and report the hash, the test counts and anything not done.
```

### Review pass
```
<Kind> review pass K of <app>, independent of the builder. Read the house-rules and review skills first.
Work in your own fresh clone in <folder>; never commit or push.
First re-check every finding of the previous pass (fixed / partly / not fixed), then a fresh sweep.
Findings as you go, at most 8 per message, each with an id, severity, what you saw, why it matters, a suggestion.
Separate taste from clear problems. End with "PASS K DONE" and the five changes that would help most.
```

### House rules (project skill)
```
---
name: <project>-house-rules
description: Rules every agent must follow in this project. Read before any work here.
---
- Keep this chat small: no images or base64 in the conversation; short command output; long jobs in the background.
- Repository: branch main only; pull before committing; never force-push; report hash and test counts.
- Owned by others: <icons, data files, …>; never edit them.
- Owner's decisions: <spelling, notation, layout rules, scope limits>.
- Privacy: <exact list of private methods and data>; never commit them; credit <sources>.
- When unsure, stop and ask in the report.
```
