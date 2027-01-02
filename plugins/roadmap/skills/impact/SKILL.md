---
name: impact
description: "Maps what a code change touches before it is coded and again before it is called done: for each changed file, the files that cite it by name or import it; for each changed symbol (function, type, constant, object key, Swift enum case), the files that name it; tests first, ranked by how many changes hit them. Read-only, no dependency, offline, always fresh (git and a text scan, under a second). Triggers in a code session before the first edit (« avant de coder », « qu'est-ce que ça touche », « carte d'impact », « blast radius », « what does this change affect ») and on the diff before saying a task is finished, as the session brief asks (#305). Not a replacement for running the project's whole test suite, nor a call graph: it does not follow calls through intermediate functions."
---

# Impact map of a change

The person speaks French: report in French. Only this skill is in English.

Why it exists (#305): the changes that shipped half-done were not missed function calls but a
constant read as a property (`tokens.ts` → the render fingerprints of `rendu.test.tsx`), a file
cited by its path from another package (`design/scripts/tokens-css.mjs`), and a renamed enum case
compared in a test (`WidgetLinkTests.swift`, Splitmybill). Graph indexes (GitNexus, trailmark)
found none of them; a systematic text scan found all three. Comparison:
`docs/plans/spike-carte-impact/comparaison.md` in the plugin's repository.

## When

1. **Before the first edit**, with what you plan to touch:

   ```bash
   python3 "<skill folder>/scripts/impact.py" --repo <project> --files <file…> --symbols <name…>
   ```

2. **Before saying the task is done**, on your whole diff: the working tree (untracked files
   included) against the point where your branch left `main`, so that commits `main` gained since
   do not show up as yours:

   ```bash
   python3 "<skill folder>/scripts/impact.py" --repo <worktree> --base "$(git -C <worktree> merge-base main HEAD)"
   ```

   Without `--base`, the map covers only what is not committed yet (against `HEAD`).

`<skill folder>` is the base directory the skill announces when it loads. `--json` gives `{"base", "cut", "heavy", "ranked", "files", "symbols", "controls", "control_problems"}` for a script. Exit 2 outside a git repository.

## How to read it

- **« Tests à lire d'abord »**: tests hit by several changes. Open each one: it is the likeliest to
  break or to need an update (a fingerprint, an expected label, a renamed case).
- **Tests** under each file or symbol are never cut: every test named either runs green or is
  updated in the same change. A symbol whose behaviour changed and that no test names gets a new
  test, red first (`superpowers:test-driven-development`).
- **Code** (cut at 15) is what to re-read: a caller, a generated file, another package that reads
  the changed file by its path. A common word (`points`, `text`) brings noise: skim it, keep what
  really depends on the change.
- **Docs** are only counted: the project's rule « la doc suit le code » says which to update.
- **Symbols** are module-level names read on code files only (not Markdown, HTML, CSS or data
  files, never a test file's), modified files before new ones, 40 at most. A local variable or a
  parameter is not a symbol: the function that holds it is; an object constant gives its keys; a type
  gives its name and the member that changed. When the cap is reached, the report says how many were
  left out: name the ones that matter with `--symbols`. A generic file name (`index.ts`, `utils.py`)
  is looked for with its folder (`a/index`); a doc only by `folder/name`, never by its bare name.
- **« Importent le fichier sans nommer un symbole changé : N »** (JSON: `imports_only`): tests that
  import a modified file but name none of its changed symbols are not listed; the whole suite
  replays them on `main` (#448). A new file keeps all its importers. Up to 8, they are named (JSON: `left_out`): open
  them, one may measure the change without naming it (`lignes-fixes.test.tsx`, PR 473).
  Exception (F417): when a changed line of a JS/TS file calls the engine (`$.fs.stat(`) or hands `$` on, and at
  most 25 tests import it, they are all listed: one may count those calls (`budget-fond.test.tsx`, PR 554).
- **« Écritures retirées »** (JSON: `writes`, `[{via, tests}]`, absent when empty, F417): when the diff removes a `$.fs.write(` line,
  every test that fakes `fs.write` is listed, importer or not: it may still wait for what is no longer written
  (`centre-controle-volet-cloud.test.tsx`, PR 546). Only with `--base`.
- **« Le nomment sans charger son fichier : N »** (JSON: `unreached`): for a symbol of a Python or
  JS/TS file, a test that names it but neither imports nor names that file cannot reach it, and is
  left out (named up to 8 too). A test that imports it from a file that re-exports it (`export * from`,
  `export { x } from`, two levels) does reach it (RM-844). Swift, Kotlin and other languages without file imports keep every test that names it.
- Only real test files are tests (`*.test.*`, `test_*`, `*_test.*`, `*Tests.swift`, `__tests__/`); a
  helper under `tests/` is listed as code, and so are, under `__tests__/`, a data file (a JSON snapshot) and a
  helper that holds no test case (RM-895).
- **« Hooks d'outil atteints »** (JSON: `hooks`, `[{key, via, tests}]`, #762): a tool hook
  (`on('tool.call', { tool: X }, …)`, X a literal or a constant resolved to its string) is reached
  by every test that fires that tool, without naming the file or the function it runs. It is listed
  when the diff touches its body (`via` the file: a guard added before `reportTurn.asked = true` in
  the AskUserQuestion hook, F218), or when its body names a changed symbol that its file imports or
  declares (`via` the symbol: `launchRefusal` in the start_session hook, F219; a local of the same
  name does not count). Its tests are those that quote the tool's name or name its constant. Hooks
  without a tool filter (`turn.start`, `prompt.submit`) reach nearly every test: left to the suite.
- **« dont qui lisent le fichier par un chemin bâti »** (JSON: `read_by`, #768): a Python test that reads
  a file through a path it builds, never writing the file's name (`glob.glob(os.path.join(PLUGIN, "hooks",
  "*.ts*"))` in `tools/test_neutre.py`, `os.path.join(PLUGIN, "skills", skill, "SKILL.md")` in
  `tools/test_langue.py`, with `PLUGIN` imported from a neighbour test: both missed on the diff of #769, and
  the publication was refused). Its `os.path.join` calls are read with `ast`: names through their assignments,
  loops over string lists and `from neighbour import NAME`; `__file__` anchors the path in the repository; an
  unknown part inside the path is `*`. A path not anchored on `__file__` (a temporary folder), a folder
  without a glob, or a path ending on an unknown name names nothing. Never left out by `imports_only`.
  `pathlib` paths and JS tests (`join(__dirname, …)`) are not read.
- **« Textes retirés que des tests citent encore »** (JSON: `texts`, `[{test, path, text}]`, #762):
  a test that cites word for word (a literal of 24 characters or more, with a space) a sentence
  the diff removed from a file, and that no other non-test file still holds: it expects the old text
  (F215: the old line of the fixed rules in `parse.ts`, cited by `roadmap-lecture-lancement.test.tsx`).
  Only with `--base` (it reads the diff).

**Tests the project declares** (#418): a test can reach a file without any name linking them, as
the panel's render fingerprints (`rendu.test.tsx`) reach every render file of `hooks/` by drawing
the panel: on 2026-11-10 a change that only added `alt` texts left them out of the map, and `main`
went red. The project lists such tests in `.claude/roadmap.json`:

```json
"impact": [{"fichiers": ["plugins/roadmap/hooks/*.tsx"], "tests": ["plugins/roadmap/tests/rendu.test.tsx"], "pourquoi": "…"}]
```

A changed file that matches a glob (fnmatch from the project root, `*` crosses `/`) gets those
tests, listed under « dont par règle du projet » (JSON: `declared`, also in `tests`). Tests that reach a file by what
they do rather than by name are chosen by their content (RM-844): a pattern in `tests`, and `contient`, the text (or
one of the texts) they hold. Give it only the files that draw, or every change names them all:

```json
{"fichiers": ["src/ui/*"], "tests": ["tests/*"], "contient": "render(", "pourquoi": "…"}
```

A missing file or a malformed rule is skipped. When a test of this kind is missed, add its rule there rather
than a path in this script.

**Controls the project declares** (RM-623): some checks read the whole project (a security page, the
language of the skills, a name written in the code), so no name links them to a changed file: a
session that ran only the tests of the map went red after the merge. The project lists these commands
in `.claude/roadmap.json`:

```json
"controles": [
  {"commande": "python3 tools/release.py check --avant-prete", "fichiers": ["plugins/*", "tools/*"], "pourquoi": "…"},
  "node scripts/lint.mjs"
]
```

- `commande` (required): run from the project root.
- `fichiers`: patterns (fnmatch from the project root, `*` crosses `/`). Absent or `null`: always.
- `pourquoi` (optional): repeated in the map.
- `tests` (optional): patterns of the test files the command runs (fnmatch from the project root; one that starts
  with `!` takes tests out). Maestro's gardien (`controle_prete.py`) then counts them as run when the session's report
  cites the command.
- A string stands for `{"commande": <the string>}`.

The map lists, under « Contrôles du projet avant « prête » » (JSON: `controls`,
`[{command, why, files}]`), each control that a changed file calls for, deleted files and text-only
changes included: run every one before saying the task is ready. A malformed entry never fails the
map, but is named there as « déclaration ignorée » (JSON: `control_problems`): say it in your report
and fix the declaration.

**Heavy tests** (#434): a test file that takes over a minute in CI (`roadmap.test.tsx`, 312 s before #433 split it by theme) waits
for the Mac's heavy-test queue, then holds it (#416: 42 min of queue and tests for 50 min of work).
The project lists them in `.claude/roadmap.json`, kept up to date from the CI log (here
`python3 tools/tests_lourds.py --ecrire`, from the last green run of `main`):

```json
"lourds": {"seuil_s": 50, "releve": "…", "tests": {"plugins/roadmap/tests/maestro-dose.test.tsx": 108}}
```

Each one the map names is marked « lourd : en dernier » (JSON: `heavy`, `{path: seconds}`): run it
last, with the other tests of the map, through the test queue (#448: the marks keep the order and
the time, not a ban).

**Run them through `tests_lances.py`** (RM-895): the map ends with its exact command. `lancer -- <command>` runs the tests
as usual and notes which files really ran, on which content (vitest and jest hide the green files from an agent);
`prete --rapport <file>` then writes the « Tests lancés » fold of the report and runs the gardien's check. Commit and
push first: a file changed after the tests makes them count no more.

Run only the tests the map names, plus the controls it lists. A task without code (doc, rule,
roadmap line, skill text) runs the project's check script plus the controls the map lists, so the map
is run for it too. The whole suite runs once, on `main`, by Maestro, before each
publication (#448): the map tells what to read and which test to write; a test reaching the change
through intermediate calls is caught there, and a red `main` goes back to the task at fault.

## What it does not do

No call graph (a test reaching the change through an intermediate function is covered by the whole
suite; the only hop it follows is a tool hook that names the changed symbol), no index, no network,
no write.
