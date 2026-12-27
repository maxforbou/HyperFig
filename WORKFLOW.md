# How HyperFig was built: a workflow for research software with AI agents

HyperFig and HyperTrig were written almost entirely by AI agents, directed by a mathematician. This file
describes the process we converged on, including the mistakes that shaped it, so that others (or we, on the
next project) can start from it. It is not specific to hyperbolic geometry.

**To use it:** give this file to your AI assistant and say "Set up my project following WORKFLOW.md". The next
section is written for the assistant. The rest explains the process to both of you. We used Open Math OS for the
agents that build and test, and Claude Code for the reviewer. Any platform that runs coding agents with shell
access and a git remote can play the first part, and any capable coding assistant the second. The roles matter
more than the tools.

## If you are an AI assistant setting up a project with this file

Work through these steps with the owner (the researcher). Do one step at a time, and do not move on until the
owner confirms.

1. **Interview the owner** before creating anything. Ask, one question at a time:
   - what the software should do, for whom, and in what form (web page, library, command-line tool);
   - which tools they have: a code host (e.g. GitHub), an agent platform for builders and testers, a reviewer
     assistant (possibly you), and how much usage each allows;
   - what is **private**: unpublished methods, data, results, names. Get an exact list, and also what is
     explicitly allowed (e.g. published methods);
   - standing preferences: spelling variety, notation, licence, how they want to be asked questions;
   - whether they want to follow from a phone (then every message to them must stand on its own).
   - where the reviewer assistant should run (see "Where the reviewer runs" below): explain the choice and let them pick.
2. **Record the answers** in a decisions file the reviewer keeps (not in the public repository), and in a
   house-rules file for the agents (template below), leaving out private details that agents do not need.
3. **Set up the repository** as in "Setting up → GitHub": private, noreply identity, ignore rules, CI, one branch.
   Confirm with the owner before creating any account, project or key; never handle passwords or keys yourself:
   the owner creates them and stores keys in files you read.
4. **Set up the agents** as in "Setting up → Open Math OS" (or the owner's platform): a private project, training
   off, bound to the repository; one builder chat; the house rules installed; fresh chats for reviews.
5. **Set up a backup reviewer** on a second computer, as in "Setting up → A backup reviewer", and test it once.
6. **Agree the cycle** ("The cycle" below) with the owner, including who verifies, and run a first small round
   end to end before anything large.
7. **Keep the lessons** ("Lessons" below) as rules from the start, and set up the code-health checks ("Code health
   from day one") before the first feature. Each one cost us at least a round. Then make sure they are checked, not
   just written ("Making sure the rules are followed").
8. Before the repository goes public, work through "Before making the repository public" with the owner.

Never publish, push to a public place, create accounts or spend money without the owner's explicit yes for that action.

## Roles

| Role | Who | Does |
|---|---|---|
| **Owner** | the researcher | Decides what the software should do and how it should look; answers design questions; certifies the mathematics. |
| **Builder** | an agent on [Open Math OS](https://os.openmathmodel.org) | Writes the code, runs the tests, commits and pushes each round. |
| **Reviewer** | Claude Code (Anthropic), on the owner's machine | Briefs the builder, verifies every round independently, triages reviews, draws the icons, keeps the owner's decisions, and protects private material. |
| **Testers** | separate agents on Open Math OS | Independent passes: functional (beta) and usability (UX). They report; they never fix. |
| **Independent beta tester** | an agent outside the builder's platform (e.g. a Claude Code agent started by the reviewer) | A functional pass by a different model on a different platform, checking every number against its own closed-form computation. |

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
4. Add a CI workflow that runs the test suites on every pull request and on `main`. It catches what a single agent
   run misses. From the first commit it should also check formatting and the build (see "Code health from day one").
5. One branch per round (`round-N`), merged into `main` by pull request after review. Long-lived side branches by
   different tools diverged and had to be merged by hand. Branch protection (require a pull request and green CI)
   is free on public repositories; on a private one it needs a paid plan, so until then it is a convention.
   A project with a single owner and one builder can skip the pull request: the builder pushes `round-N`, CI runs on
   the branch, and the reviewer merges it into `main` after the owner approves (HyperFig works this way).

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
   histories). Keep them in a durable folder, not a temporary one, and mirror them as described in the next section.
4. Serve the app locally (`python -m http.server`) and let the reviewer test it in a real browser.

### Where the reviewer runs
Ask the owner at the start; the assistant is the same in each place.
- **The assistant's desktop app** (what we used): remote control from a phone, a built-in browser to verify the
  app, side sessions with their notes, and a task list and next-step box the owner sees. Best when the owner
  follows from a phone and the reviewer tests a web app.
- **An editor such as VS Code** with the assistant's extension (the setup of the
  [LAURA agents](https://mathgrrl.com/hacktastic/laura-agents)): the savepoint, to-do list and briefs sit in the file tree
  beside the chat, and edits appear as diffs. Best when the owner works at the computer and edits files alongside, e.g.
  LaTeX with a live PDF or a language's REPL and plots. Check whether remote control and a browser for testing are
  available there before choosing it.
- Either way the owner can open the same folder in an editor next to the desktop app, for editing only.

### A backup reviewer
The reviewer runs on one machine. If that machine goes offline (a reboot, a forced password reset, travel), the
work stops and the owner cannot even see where it stood. Plan a second place to resume from on day one.
1. **Keep the reviewer's state in a folder the owner's devices already sync** (a cloud drive), not only in the
   assistant's private folders. The folder holds:
   - a handover note: the state of every round, the builder's status, what comes next, and briefs written but not yet sent;
   - the briefs themselves;
   - the decisions file;
   - the workflow skill with its scripts;
   - a short resume guide.

   The reviewer updates this copy whenever its notes change.
2. **No secrets in that folder.** Platform keys and tokens go to the second computer through the owner's password
   manager. If a key must pass through the synced folder, move it out at once on the other side, then empty the
   cloud drive's recycle bin: deleted files linger there.
3. **One-time setup on the second computer:**
   - install git, the project's runtimes and the reviewer assistant;
   - clone the repository **outside** the synced folder: sync clients can corrupt a `.git` folder that two machines touch;
   - set the noreply identity;
   - install the workflow skill;
   - put the key file in place.

   A readiness check that prints ok or missing for each piece, and never the key itself, confirms the setup.
4. **To resume:** open the assistant in that clone and tell it to read the handover note and continue as reviewer.
   Only one reviewer may be active at a time; when the first machine returns, stop one of them.
5. **Without any setup:** a cloud coding session on the repository can still review, run the tests, merge and push
   from any browser. It has no platform key, so it cannot drive the builder.

Rehearse the switch once before you need it.

### Long-running reviewer sessions
A reviewer session that runs for days fills its context; the assistant then compacts it into a summary, and
details get lost or slightly wrong. Treat sessions as a chain instead (the approach of Laura Taalman's
[LAURA agents](https://mathgrrl.com/hacktastic/laura-agents)):
1. **Two small files in the synced folder carry everything forward**: a *savepoint* (where things stand: the
   main commit, the builder's status, open work, rules the owner set) and a *to-do list* (the queue of rounds in
   order, and tasks waiting on the owner). The reviewer rewrites the savepoint rather than appending to it.
2. **Start each session by grounding**: read the two files, report where things stand, and continue.
3. **Hand off before compaction, at a quiet point** (a round just merged, nothing in flight): update both files,
   end the session, and start a fresh one from them. Old context also costs on every message.
4. Standing rules from the owner stay in the assistant's memory or the decisions file, where every session sees them.

## The cycle

1. **Owner asks** for a feature or reports a problem, in plain words.
2. **Reviewer clarifies.** Design choices go back to the owner as a few options with a recommendation, one question at a time. Technical bugs need no question.
3. **Reviewer writes the round brief** (see Templates): numbered, with exact reproduction steps, expected
   behaviour, constraints, tests to add, and the commit message.
4. **Builder implements**, runs the tests, commits "Round N: …", pushes, and reports the hash and test counts.
5. **Reviewer verifies in the real app**: pull, reload, click through the feature, measure. Problems become the next round.
   The reviewer also **reads the diff**, not only the behaviour: long lines, duplicated code, a file growing past its
   budget or logic in the wrong place are review findings too.
6. **Testers** run independent passes at milestones: functional passes, and usability passes with fixed tasks
   whose click counts are compared from pass to pass. Before each release, add one **independent beta tester**
   outside the builder's platform (see Lessons): it tests the app as a mathematician would,
   computes the expected values itself, and reports with exact steps and screenshots, without fixing anything.
7. **Reviewer triages** the testers' findings: reproduces each, discards taste where the owner did not ask for it,
   and turns the rest into a round.

Rounds queue: the reviewer sends the next brief when the builder's current turn has ended, so the builder is never interrupted mid-task.

## Releases

Releases are milestones, not rounds: the reviewer prepares one when the owner asks, never the builder.
1. **Start from green.** All planned rounds and beta findings are merged, and CI on `main` passes.
2. **Bump the version in one place.** `HYPERFIG_VERSION` (`src/hyperfig/app/04-tikz-names-macros.js`) feeds the built app,
   the documentation footer and the SVG and TikZ headers. Update with it: the version test in `test.mjs`,
   `CITATION.cff` (`version`, `date-released`), and `CHANGELOG.md`, whose **Unreleased** entries become the dated
   release (one Added, Changed and Fixed section, with a two-line summary) under an empty Unreleased. Rebuild,
   regenerate the docs, run the formatter and static checks.
3. **Push, then wait for CI.** The bump is a code change like any other and can break tests.
4. **Tag the commit CI tested:** an annotated tag `vX.Y.Z` with message `HyperFig X.Y.Z`, then push the tag.
   Never tag before CI is green; a failure means a fix commit and a new run, and the tag goes on the green one.
5. **The owner publishes** the GitHub release from the tag, titled `HyperFig X.Y.Z`, with the changelog section as
   its notes (the reviewer extracts it into a file). If the repository is linked to Zenodo, publishing the release
   is what archives it and mints a DOI.

## Variant: everything on one agent platform

We kept the reviewer outside the agent platform, but it may also work entirely inside it. We have not tried this yet. A sketch:
- An **orchestrator chat** that the owner talks to directly. It holds the decisions in project files and the
  workflow in a skill (this file can be the starting point), writes the round briefs, and triages reviews.
- A **builder chat**, as above.
- A **reviewer chat running a different model** from the builder. Its house rule: re-check every reported success
  in the real app before the round counts as done. Self-review missed most of the problems that mattered here.
- **Fresh tester chats** for each review pass.

What to watch for:
- Visual work (icons, layout) needs many images, and chats have size limits, so plan more fresh chats or rely on
  measurements.
- Coordination over time (waiting for one chat and then messaging another) needs an agent that can use the
  platform's own interface across chats, which may mean storing a platform key inside the project: a security
  trade-off.
- Private data should not be uploaded just because it is convenient: give agents only what a task needs, then delete it.
A good test is one real feature run fully this way, checked by an outside reviewer: did the in-platform reviewer catch what the outside one caught?

## Lessons (each cost at least one round)

- **Use a beta tester independent of the builder's platform.** After the 1.1.0 release, a tutorial video showed
  wrong angle arcs and a wrong drawing of the Bolza systoles that several beta passes on the builder's platform had
  missed. One pass by a Claude Code agent, which computed every expected value in Python, then found eight more bugs,
  four of them wrong mathematics (a perpendicular bisector that missed the midpoint, infinite sides shown as finite
  lengths). Testers that share the builder's platform and model tend to share its blind spots.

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
- **A release bump goes through CI too.** The 1.0.0 bump failed a test that checks TikZ numbers for trailing
  zeros: it read "1.0" in the new version comment. Tag only the commit CI passed.
- **Tests must run from a clean clone.** Tests that wrote to or read from the builder's local scratch folder
  passed on its machine and failed on CI. Builders now prove a round from a fresh clone in an empty folder.
- **Make CI failures readable without a login.** Job logs needed the owner's login; the test runner now prints
  one GitHub annotation per failing test, which the public API returns, so the reviewer can name the failure.
- **One tool per repository.** A few fixes made with another assistant used the owner's personal email and a side
  branch; they had to be rewritten and merged.

## Code health from day one

HyperFig grew for a hundred rounds as one hand-edited 1.4 MB HTML file, in a near-minified style (lines up to
2,500 characters, many statements per line). Every round's behaviour was checked; nobody read the code as code. Two
refactoring rounds were then needed before the project could be opened to others. This would have avoided them:

- **Sources and a build step from round 1.** Even if the product is one offline file, keep small source files by
  topic (`src/…`) and generate it with a build script. This applies to both HyperFig and HyperTrig. Commit the
  product if users download it, and let CI fail when it differs from a fresh build. Never let agents edit the
  generated file.
- **A formatter and a linter in CI from the first commit** (for JavaScript, Prettier and ESLint, pinned as dev
  dependencies). Agents then cannot write code no one can read, and formatting never shows up in a review.
- **Budgets the tests enforce**: a maximum line length, and a maximum size per source file (e.g. 1,000 lines). When
  a file reaches it, the next round splits it before adding to it.
- **Write the structure into the house rules**: where each kind of code lives, how files are named, one topic per
  file, shared code in one place, readable names. Agents follow written rules well and invent their own otherwise.
- **The reviewer reads the diff every round** (see "The cycle"), and every ten rounds or so a fresh agent does a
  **code-health pass**: duplication, dead code, files over budget, unclear names. Its findings become a round like
  any other.
- **Reliable tests from the start**: each browser test on a fresh page, waiting for conditions rather than fixed
  delays. Tests that fail at random get ignored, and then they stop protecting anything.

Doing this at the start costs about one round; doing it after a hundred rounds cost two, plus merge conflicts with
every branch in flight.

## Making sure the rules are followed

Rules that live only in a document slip. Agents (the reviewer included) lose earlier context when a conversation is
summarized, and nothing reminds them of a rule that applies only every few rounds. HyperFig's code-health pass,
meant for every ten rounds, went 46 rounds without one, and eight source files grew past the size budget without
anyone noticing. Put each rule where something checks it, from strongest to weakest:

1. **CI enforces whatever can be measured.** File and line length, formatting, the build being up to date, no fixed
   delays in tests. When a budget is introduced late, list the files already over it at their current size: they may
   shrink, never grow, and each entry goes when its file is split. A rule CI checks cannot be forgotten.
2. **A script runs at every merge and prints what is due.** The reviewer runs it after each merge into `main` and acts
   on every line: rounds since the last code-health pass and workflow audit (it warns when one is due), files over
   budget, recent CI failures on `main` and the round branch (a failure on code that passed elsewhere is a flaky
   test, to be fixed in a round), and the open decisions that belong to the owner. The reminder then comes from the
   script's output, not from anyone's memory. Keep the "last pass" round numbers in a small state file the script
   reads.
3. **Judgement rules go at the top of the reviewer's skill** (or whatever instructions it loads at the start of every
   session): privacy boundaries, what needs the owner's approval, what stays separate, which model does what. Keep
   the list short, and tell the reviewer to reread "Lessons" and "Code health from day one" before each brief.
4. **A periodic audit catches the rest.** With each code-health pass, a fresh agent (strongest model, read-only)
   compares the recent rounds with this file and the reviewer's skill and lists where practice drifted from a written
   rule. For each drift, decide: enforce it with a check (1 or 2), change the rule, or drop it.

When a rule slips, do not only apologise and promise: move it one level up this list.

## Spending model usage where it matters

The reviewer's usage is the scarce resource; the builders run on cheaper models and are checked from outside.
- **Strongest model for review and design**: checking the mathematics, reading the builder's diff, catching a
  "done" that is not, privacy judgements, and turning the owner's one-line ideas into briefs complete enough to work
  the first time. A brief that misses costs a whole round, far more than the price difference between models.
- **A cheaper model for stretches of waiting and relaying** (queued briefs already decided, status questions, routine
  merges with green tests, small documentation edits): switch the session's model for those stretches.
- **Choose the subagent's model by its task.** Mechanical subagents (downloading and listing evidence, sampling video
  frames and describing contact sheets, format and CI checks, watching a chat) run on a mid-size model such as Sonnet.
  Reviews, mathematical checks, merge decisions and the independent beta tester keep the strongest model.
- **Scripts do the watching.** A background script waiting for a chat's turn to end costs nothing; each reviewer turn
  re-reads the whole conversation. Fewer, larger check-ins save more than a cheaper model.
- **Start a fresh reviewer session at quiet points** (e.g. after a merge, with nothing in flight). Keep the queue,
  the decisions and the state of each chat in a notes file, so a new session starts from that file and this one
  instead of a long history. The notes file also makes a crash or restart cheap.
- **Keep the reviewer's machine up.** Automatic operating-system updates restarted the computer overnight and stopped
  every watcher for hours, while the agents kept working unwatched; pause or defer restarts during long runs.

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
Branch round-N from main; commit as "Round N: <title>"; open a pull request; report the hash, the PR link, the test
counts and anything not done.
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
- Repository: one branch per round from the latest main, pull request into main, never push to main or force-push;
  report hash, PR link and test counts.
- Code: edit the sources under src/, never the generated product; run the formatter and the build; keep files under
  their size budget and split them before they pass it; one topic per file; readable names; no new dependency
  without asking.
- Owned by others: <icons, data files, …>; never edit them.
- Owner's decisions: <spelling, notation, layout rules, scope limits>.
- Privacy: <exact list of private methods and data>; never commit them; credit <sources>.
- When unsure, stop and ask in the report.
```
