---
name: entretien
description: "The weekly upkeep of a code project: a script finds flaky tests, dead code, stale docs and repeated errors, then one session checks each candidate, fixes what is real and hands over a single PR. Opt-in, project by project: nothing runs until the project has its docs/entretien.json and its own weekly routine. Triggers on « active l'entretien du code sur ce projet », « entretien du code », « passage d'entretien », « code mort », « tests instables », « doc périmée », « weekly maintenance », and when the brief of a scheduled routine names this skill. Not for a project without code, nor for one failing test (superpowers:systematic-debugging)."
---

# Weekly upkeep of a code project

The person speaks French: report in French. Only this skill is in English.

Two uses: **turn it on** for a project (once), and **the weekly pass** (each run of the routine). The plugin
never starts a pass by itself and no hook calls this skill: a project that has not turned it on sees no change.

`<script>` below is `<skill folder>/scripts/entretien.py`, run from the project's root. `--help` gives every command
and every key of the settings.

## Turn it on for a project

1. Read the project's `CLAUDE.md`, its test command and its roadmap rules. Without code, say so and stop.
2. Write `docs/entretien.json`. `tests` is the one key to fill: the command that runs the tests and prints the JSON
   report of vitest or jest. Another runner needs a small script that prints that shape.

   ```json
   {"tests": "npx vitest run --reporter=json", "mort": {}, "doc": {}}
   ```

3. Run `mort`, then `doc`, and read ten candidates of each. A folder of generated files or of files a tool loads by
   itself goes to `entrees`, a folder of past notes to `historique`. Tune until most candidates are real.
4. Run `tests --passages 2` once on one quick test file, to prove that the report is read.
5. Write `docs/entretien.md` only for what is special to the project: the files a pass never touches, the name of its PR,
   the line of the roadmap that carries the passes, a control to run.
6. All this goes in one normal PR of the project. No dead code is removed in it.
7. Once it is merged, the routine, with the person's agreement on the day, the hour and the model (it spends their
   quota each week): one claude.ai routine per project, a new session at each run, **the project's repository
   attached**, no connector. Read it back: a routine created from a cloud session has no repository, and its
   session then has nothing to read. Its brief stays short:

   ```
   Passage hebdomadaire d'entretien du code de <projet>. Personne n'est devant l'écran : ne pose aucune question.
   Lis CLAUDE.md sur origin/main, puis suis la skill roadmap:entretien, « The weekly pass », et docs/entretien.md s'il existe.
   Si le dépôt, la skill ou docs/entretien.json manque, dis-le en une phrase et arrête-toi.
   Une PR au plus. Tu ne fusionnes pas, tu ne publies pas, tu ne lances aucune autre session.
   ```

To turn it off: disable the routine.

## The weekly pass

Nobody is at the screen: ask nothing, settle what is technical, leave the rest as findings. The project's own rules
(`CLAUDE.md`, its cloud session page, `docs/entretien.md`) win over this page.

**Before.** If the PR of an earlier pass is still open, open nothing: answer what its comments ask, and stop. Otherwise
one branch from `origin/main`, one draft PR, « Entretien du code du <AAAA-MM-JJ> » in its title.

**Survey**, a script without AI. Each line is a candidate, not a verdict.

```bash
git fetch -q --unshallow origin main   # a cloud clone holds the last commits only; history says why a name stayed
python3 <script> tests --json > /tmp/tests.json   # two runs of the suite, in the background, alone on the machine
python3 <script> mort
python3 <script> doc
python3 <script> erreurs   # needs the findings register of the roadmap; exit 2 without one: skip it
```

**Fix, in this order:**

1. **A test red in every run**: `main` is broken. It is the first line of the report; fix it only if the fault is in
   the test.
2. **A flaky test**: find why (order, clock, load, shared state) with `superpowers:systematic-debugging`, fix the cause,
   then run it ten times (`tests --passages 10 <file>`). A timeout is fixed by a lighter test. Never skip, weaken or
   remove a test to get green.
3. **An error that comes back** (three times or more): read every case, then choose in this order: make it impossible in
   the code; else an automatic check whose message says what to do instead, proven by a red test first; else a written
   rule. A check replaces the rule it covers. One new check per pass at most.
4. **Dead code**: search the name, then a piece of it (a name can be built at run time), read the commit that left it,
   then remove it with what it alone used. « seulement testé »: the code was replaced and goes with its test; or a call
   is missing, and that is a finding. A checked false positive goes to `docs/entretien.json` with its reason.
5. **A stale doc**: find what the name became (`git log -S<name>`), rewrite the sentence from today's code, or remove it.

**Limits.** One PR, 400 written lines at most, removals aside; the rest waits for next week. Never: what protects Claude
(permissions, guards, hooks of `.claude/`), a database migration, a feature or a text people see, a dependency, a
version, a secret. What is found there is a finding. In doubt, leave it and say so.

**End** like any PR of the project: impact map (`roadmap:impact`), its tests, the project's controls, its report. Add a
table « Erreurs répétées » (the error, its cases, what it became) and the cost of the pass
(`<skill folder>/../tasks/scripts/mesures.py session`). Nothing to fix: close the PR with « rien à faire » and the survey
in one line per command. That is a successful pass.
