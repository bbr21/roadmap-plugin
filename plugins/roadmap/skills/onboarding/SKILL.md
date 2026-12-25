---
name: onboarding
description: "Onboards a project into the roadmap system, with or without code. With code, a repository: CLAUDE.md of rules, numbered roadmap, docs, check.mjs, start hook, a worktree per session; can rebuild the roadmap from history; creates the private GitHub repository once approved. Without code, project management: plain folder, git optional, no worktree, lock or merge; also its work tree (fixed files, per-folder contracts). Checks, runs the doctor; brings an existing project to the format, overwriting nothing. Imports an existing roadmap (Markdown, CSV, Notion) losing no line. Triggers on « onboarding », « onboarde ce projet », « importe ma roadmap », « nouveau projet de code », « initialise ce repo », « mets ce projet au format », « reconstitue la roadmap depuis les PR », « onboarde ce dossier sans code », « crée un projet », « nouveau projet », « projet de zéro », « Maestro dit qu'il n'y a pas de roadmap ». Not for the panel alone (roadmap-panel) nor day-to-day upkeep."
---

# Onboard a project

The person speaks French: talk to them in French, ask the questions in French, and write the
roadmap and task labels in French; the files set up keep the language of their templates and of
the « Langue » answer. Only this skill is in English.

One mode since #176, and since #508 the nature is declared, not guessed. The project says which
work it does by `"travail": "code" | "projet" | "hybride"` in `.claude/roadmap.json`, which this skill
writes (`onboarding.py` answer `travail`; `code: true|false` is still read). Ask for it: code (a
repository with code files, the code structure that follows up to "Without code"), projet (project
management without code, section "Without code" at the end of the file), or hybride (both: each line
says its own work by the declared key `travail:`, so an `hybride` project also gets
`"cles": {"travail": ["code", "projet"]}`). The detection of the folder (a git repository that sees
code files) only proposes the default answer; take the answer from the request when it carries one
(« nouveau projet de code », « initialise ce repo »: `code`; « gestion de projet », « sans code »:
`projet`), else round 0 of `references/questions.md`. The old `mode`, `cloud: "missions"` and
`sessions: "cloud"` settings are older forms: still read when `travail` is missing, never written.

## What the skill guarantees

All code projects share the same structure: the same session rules, the same roadmap read by the
Roadmap panel and Maestro, the same checks. A session that opens one of them knows where
everything is without knowing it beforehand. What is specific to a project (test commands,
deployment, locks, axes, language, secrets) comes from the answers to the questions, and only from
them.

The roadmap lives in the repository, hence on GitHub: a `roadmap/` folder at the root, with
`ROADMAP.md` (open tasks), `ROADMAP-fait.md` (closed tasks), `ROADMAP-bilans.csv` (the bilan of
each closed task) and `ROADMAP-REGLES.md` (#167: what becomes a task, what never does, the
project's rules, where to find proof; set from the template, with or without code, then filled with the
person), which `.claude/roadmap.json` points the panel to. A project onboarded before #167 gets
its rules file with `onboarding.py regles <dossier>`; `onboarding.py regles --outil <dossier>`
(#290) brings its « Règles de l'outil » section up to the template of its mode, that section only
(absent: set before the first `##` heading), the project's own rules kept and nothing written outside the
project folder. The doctor says when it is out of date. A project that already keeps
its roadmap at its root keeps it there: the script sees it and does not set up a second one.

The templates are in `references/modeles/`, the questions and the answer format in
`references/questions.md`, and `scripts/onboarding.py` writes, rebuilds and checks. The script is
run from this skill's folder (the path given when the skill loads):

```bash
python3 "<dossier de la skill>/scripts/onboarding.py" init ~/Projects/Clipping --reponses <réponses.json>
```

Three guarantees, never bypassed:

- **Nothing is overwritten.** `init` refuses a folder that already contains a file of the
  structure; `--manquants` writes only the missing ones.
- **Nothing is written before the plan is approved**, once.
- **The project comes out green** from `node scripts/check.mjs`, from `verifier` and from the
  doctor, or the skill is not done.

## The user's name, first

In every project: read `~/.claude/roadmap-perso.json`. Without a name in `me`, ask for it in free
text (« Quel nom veux-tu dans tes roadmaps ? »), then write it into `me`, keeping the rest of the
file (`{"me": ["Alex"]}` if it does not exist). It is the name Claude uses with the user, the
value of `qui` and the one the panel counts as « À moi ». The plugin setting
« Tes noms dans les roadmaps », when filled in, wins.

## 1. Place the project

- Folder missing or empty: **new project**.
- Folder that already has code or commits: **existing project**. Start with
  `verifier <dossier>`: « Conforme au format. » means there is nothing to set up, go straight to
  the doctor (step 7).

## 2. Scope

Read `references/questions.md` in full. Take from the request what it says (name, folder, summary,
cap) and, for an existing project, from the repository (README, `package.json`, folders,
`.gitignore`): ask only for the rest. Send the multiple-choice question rounds of that file, each
built on the answers to the previous one. For an existing project whose roadmap is born now, the
« Historique » round is one of them. For `hybride`, ask the « Travail » round after the code rounds: its
tree goes under `travail/` and `CLAUDE.md` gets the section « Le travail sans code ».

## 3. Show the plan, once

In one message: the folder, the list of files set up (and, for an existing project, what the
files already there are missing), the roadmap location, the axes, the locks, the test commands,
the deployment, the language rule, GitHub, and the history chosen. One multiple-choice question:
« Je pose cette structure ? » (« Oui (recommandé) » / « Changer quelque chose »). A change: redo
the plan, not the whole scoping.

## 4. Write

1. The answers as JSON in the scratchpad (format: `references/questions.md`, full template from
   `python3 scripts/onboarding.py exemple`).
2. New project: `init <dossier> --reponses <fichier>` creates the git repository on `main` if it
   is missing and writes everything. Existing project: `init <dossier> --reponses <fichier> --manquants`,
   in a worktree of the project if other sessions work in it, otherwise on `main`. Files already
   present are never replaced: a section they lack is added by hand from the rendered template
   (render it into an empty scratchpad folder with `init`, then copy the sections over), keeping
   everything the project had. `CLAUDE.md` stays under 150 lines: the detail goes into `docs/`.
   `init` also enters the project in the directory of projects of this Mac (#683, so that a finding
   for it reaches its Maestro) and says so; a failure there does not fail `init`.
3. An existing roadmap (the project's one without `id:`, or another file: checklist, CSV, Notion
   export, Markdown table) is imported by the script, never by hand: see "Import an existing
   roadmap" below.
4. A project-specific `check.mjs` is kept: compare it with the template and add only what it
   lacks (panel keys, unique `id:`, secrets).

## 5. Rebuild the history, if the answer is yes

1. `historique <dossier> --mois 6` (without `--mois` for 6, a large number for everything) writes
   as JSON what the repository tells: the merged and open PRs if GitHub has any, otherwise the
   merges of the branch, otherwise the commits grouped by day. Store it in the scratchpad.
2. Complete each item, as its `consigne` says: `libelle` (French verb in the infinitive + object,
   short, taken from the title and summary), `axe` (one of the declared axes), `conclusion` (one
   line on what was delivered). Remove an item of no interest (version bump, typo). A day of
   commits that mixes several subjects keeps a label on the main one.
   Without PRs or merges, it takes one task per commit (up to 200 over the period, per day beyond
   that; `--par commit` or `--par jour` forces it): a repository that publishes one version per
   commit keeps one task per version.
3. `historique-ecrire <dossier> --lignes <fichier>` numbers the tasks from oldest to newest,
   writes the done ones at the top of `ROADMAP-fait.md` (`src:` to the PR or the commit), their
   bilan in `ROADMAP-bilans.csv` (souci: « reconstituée, sans bilan »), and the open PRs at the top
   of « Prochain » with their branch. It refuses a roadmap that already holds closed tasks.

## 6. Check and commit

1. In the folder: `node scripts/check.mjs` (must end with « Tout est en ordre. »), then
   `sh scripts/session-start.sh` (the hook shows the next `id:`), then
   `python3 "<dossier de la skill>/scripts/onboarding.py" verifier <dossier>` (« Conforme au
   format. »). A failure is fixed before going further.
2. New project, first commit: `git add -A && git commit -m "chore: project structure (onboarding)"`
   (message in French if the language answer asked for it). It is the only time `git add -A` is
   allowed in the main checkout: there is no other session yet. Existing project: a commit that
   takes only the files set up or touched.

## 7. GitHub and doctor

1. If the answers have a GitHub repository that does not exist yet: one multiple-choice question,
   « Je crée le dépôt privé `<compte>/<nom>` et j'y pousse `main` ? ». On yes only:
   `gh repo create <compte>/<nom> --private --source <dossier> --push`. Without `gh` signed in,
   give the command. A repository that already exists under that name: push nothing, ask. An
   existing project already on GitHub: push the onboarding commit to `main`, as its rules say.
2. An imported or already filled roadmap: the audit (step 7 of "Import an existing roadmap") comes
   before the doctor.
3. **Design system** (#129): every mockup of the project relies on the one declared by `design` in
   `.claude/roadmap.json`. The « Design » answer of round 1 set it at `init`. For a project already
   onboarded, `python3 "<dossier de la skill>/scripts/onboarding.py" design <dossier>` gives the
   declaration and the candidates (a `design/`, a `.design-sync/config.json`, a document template);
   `design <dossier> --poser '<JSON>'` writes the field without touching the rest of the file.
   Neither declared nor refused (`"aucun"`): offer to set one, with a multiple-choice question
   (« Je déclare `design/` ? », « J'ouvre la tâche « Poser le design system » ? », « S'en passer »).
   **Project checks**: the answer `controles` (code only) is written as is into `.claude/roadmap.json`: commands, or `{commande, fichiers?, pourquoi?}`; no `fichiers` means always. The impact map lists those to run before « prête ».
4. **Plugins of the project** (#659): every enabled plugin is loaded in every project and its skill and tool
   lists are re-read at each call. Run `python3 "<dossier de la skill>/scripts/onboarding.py" plugins <folder> --couts`:
   it lists what would be cut (families that do not serve the project: code analysis in a folder without
   code, SwiftUI outside iOS) and the other plugins « à choisir », with their always-on cost in tokens. Show
   both, ask one question (« Je coupe ces plugins pour ce projet ? »), then on yes run the same command with
   `--appliquer` (add `--retirer id,id` for plugins the person also wants off, `--garder id,id` for those they
   keep: the choice is recorded; an id it does not list is refused, nothing written). It writes `enabledPlugins`
   in the project's `.claude/settings.json`, nothing else, and never turns a plugin back on. It takes effect in
   sessions opened afterwards. The account's own plugins, which the app loads per folder without `claude plugin
   list` listing them, come from the skills of the project's last app session and are named `<nom>@inline`
   (#711).
   **Connectors** (#328): the claude.ai connectors of the account reach every session of the app (tool names
   re-read at each call). The project declares, by name, the ones it **keeps**. Run
   `onboarding.py connecteurs <folder>`: it lists the known connectors (every account of this Mac) and, when
   nothing is declared yet, `propose` (families outside code to cut, for a code folder). One question (« Quels
   connecteurs ce projet garde-t-il ? »), then `--garder "Claude Docs,Gmail"`. Later, « ajoute Gmail à ce projet »
   is `--ajouter Gmail`, « enlève Slack » is `--retirer Slack`, and `--appliquer` refreshes the rules (new
   account, new connector). It writes `connecteurs` in `.claude/roadmap.json` and one `mcp__<id>` rule per other
   connector in `permissions.deny` of `.claude/settings.json`: commit both; sessions opened afterwards (once
   merged, for a worktree) no longer get their tools. `--connecteurs <file>` adds the answer of
   `session_connectors_status` when the app's own records cannot be read.
   **Cloud permission list** (#752, #803): `onboarding.py permissions <folder>` shows the allow / ask / deny rules
   the project's `.claude/settings.json` lacks, the old model's deny and ask rules to drop (`a_retirer`) and whether the guard
   is missing (`garde`), and writes nothing. After the person's yes, run it with `--appliquer`: it merges the
   rules, drops only those old rules, and adds the guard `garde-gestes.py` to the project's `scripts/`, with its
   `PreToolUse` hook (an older hook command is updated), which refuses an irreversible gesture (forced push, deleting
   `main`, `reset --hard`…) even inside `python3 -c`, and tells Claude the command to write
   instead: no card for the person, except for a gesture they asked for (`ACCORD_DEMANDE=1`, RM-824). Every
   other rule (the connectors' `mcp__<id>` deny included) and key stays; a project whose Bash hook
   is a guard of its own (« garde » or « guard » in its command) keeps it and its rules, and gets no second guard. The git `pre-push`
   guard (`.githooks/pre-push`) comes with a new project only. Commit `.claude/settings.json` and the script. The list belongs in **every repository
   where the project's cloud sessions run** (#758), not only in its folder: after the doctor (step 5), for each repo
   its « Permissions cloud » line names, run `onboarding.py permissions <that repo's local clone>`, show what it
   lacks, and write it with `--appliquer` only after the person's yes; then commit and push it in that clone. A repo
   with no local clone: say so and give the command for the person's clone. Tell the person that publishing an
   Artifact in the cloud still asks for one click, whatever the list says (trial #758).
   **Common cloud rules** (RM-870): `docs/session-cloud.md` carries the same rules in every code project, a numbered block
   between `<!-- roadmap:regles-cloud v<N> -->` and `<!-- /roadmap:regles-cloud -->`, then the project's own part, which
   wins. A new project gets the file. In an existing one, `onboarding.py cloud <folder>` says its state and writes
   nothing; `--appliquer` writes the whole file when it is missing, adds the block before the first heading of a file the project
   wrote itself, or replaces an outdated or edited block, every other word kept. Never edit the block in place: a rule of the
   project goes outside it. Fill « Propre à ce projet » (installing dependencies in the VM, test commands, what the VM
   cannot do, what a push to `main` triggers), then commit and push in each clone where cloud sessions run.
5. Run the doctor (this plugin's `doctor` skill) on the folder, with `--a-froid --grammaire` (#700): the cold test checks that a fresh session finds its way from `CLAUDE.md` to every contract, and the grammar every line. A KO due to the machine
   (Superpowers missing, `gh` not signed in) is reported with its command; a KO due to the project
   is fixed here. Without code, Superpowers missing is only « À voir »: it is optional there.

## 8. Report

What was set up (folder, roadmap location, number of files, rebuilt tasks, GitHub, doctor
verdict), then how to use it:

- open the folder in Claude Code: the hook shows the chantiers, the locks and the next `id:`; the
  Roadmap panel finds the roadmap and opens by itself;
- say « Maestro » in a session of the project: the progress status and what can be launched;
- the first open task, `id:1`, is to write `docs/vision.md` with the user;
- each chantier: its line in « En cours » on `main`, then `./scripts/new-session.sh feat/<slug> "<titre>"`
  (or `--here` in an app worktree), `--plan` for a spec.

## Without code

For a project without code: tasks go through the session's connectors (mail, calendar,
documents), and neither worktree, nor lock, nor merge makes sense. The panel opens there by due
date, each task carries its required fields, and a session launched by ▶ works in the folder
itself.

1. **Scope**: the « Projet » round of `references/questions.md` (round 0 only for an empty folder). The
   folder may contain spaces; `qui` is the name of the person who leads. Then the « Travail » round
   (same file): its answers go in `travail_arbre`. It needs no other plugin and poses no cowork file.
2. **Show the plan**, once: the folder, the files set up (`CLAUDE.md`, the roadmap and its bilans,
   `.claude/roadmap.json`, `.gitignore` with git), the axes, the required fields, the declared
   keys, git or not, and the work tree folders and files that will be posed (`_fixe/…`, the shelf
   with its `CONTRAT.md` and fiches, `etapes/0N-<slug>/CONTRAT.md`; `passes/` and `livrables/` are
   only announced: no empty folder).
3. **Write**: the answers (template: `python3 scripts/onboarding.py exemple --sans-code`), then
   `init <dossier> --reponses <fichier>`, or `--manquants` for an existing folder (it sets up only
   what is missing, `.claude/roadmap.json` included, and keeps a roadmap kept at the root). A
   roadmap already kept (in the folder or elsewhere) is imported: "Import an existing roadmap".
4. **No history**: `historique` refuses a folder without code.
5. **Check**: `verifier <dossier>` (« Conforme au format. »). With git, a first commit of only the
   files set up. No `check.mjs`: the panel checks each line written.
6. **Templates** (#129): « Modèles » is asked only without a tree (with one, « Ce qui reste fixe » absorbs it); the answer declares the document or deck templates, one per
   task type, in `design`; then `onboarding.py design <dossier> [--poser …]` as with code
   (step 7.3).
7. **Plugins** (#659) **and connectors** (#328): as step 7.4 above: `plugins <dossier> --couts`, one question, then `--appliquer` on yes (code analysis and SwiftUI plugins are the first to cut here); `connecteurs` likewise, nothing cut by default without code: every connector is « à choisir ».
8. **Doctor** (`doctor` skill), with `--a-froid --grammaire` as in step 7.5: it runs the checklist of the declared nature, and the « À froid » line must be OK on a freshly posed tree; its « Travail » line says that nature (KO if `travail` is missing).
9. **Report**: what was set up, then how to use it: open the folder in the Code tab, the panel by
   due date (the button switches to owner and to tree), « Lancer » in a task's card, « Maestro » for what can be
   launched; task `id:1` lists the tasks in progress; day to day, the `tasks` skill adds, updates,
   reschedules, marks done and drops a task (it reads `ROADMAP-REGLES.md` on every pass, and
   `ecriture` and `preuves`, set by the « Règles » answer).

## Import an existing roadmap (« Importer une roadmap existante »)

When the person already has a roadmap: the folder's `ROADMAP.md`, or another file (Markdown
checklist, CSV, Notion export as CSV or Markdown, Markdown table). We start from it, without
losing a line. The original is never modified without its backup copy.

1. **Set up the structure** first (`init … --manquants`): `.claude/roadmap.json` carries `me`
   and the required fields (`requis`, `requis_sur`) the analysis reads.
2. **Analyse**: `analyser <fichier> --dossier <dossier> [--fait <ROADMAP-fait.md>] > <scratchpad>/analyse.json`.
3. **Show the analysis** in one message, then a multiple-choice form on what needs deciding: the
   format recognised, the counts (open, closed, to number), the mapping (column → field, status →
   section or closed, tags → axis or declared key, `prio` in words → `oui` for a high priority, nothing otherwise (#300), subheadings →
   `projet` and `dept`), the unrecognised values, the missing required fields and the default
   values proposed for them. An unreadable line is fixed in the source before going further. A
   visible choice (the roadmap's layout) goes through mockups.
4. **Correct** the JSON's `correspondance` according to the answers (a refused default value is
   removed from it: the line will stay flagged by the panel).
5. **Import**: `importer <dossier> --analyse <scratchpad>/analyse.json`. The script refuses,
   writing nothing, if a line gets lost, if a label changes or if two tasks share an `id:`.
   Otherwise it copies the originals into `sauvegarde-import-…/` next to the roadmap, writes, and
   prints the before/after summary: show it as is.
6. **Check**: `verifier <dossier>` (« Conforme au format. »). The backup is not committed; offer
   to delete it once the roadmap has been reread.
7. **Audit**: the import does not touch labels. One multiple-choice question, « Je lance l'audit
   de la roadmap ? » (« Oui (recommandé) » / « Plus tard »); yes → this plugin's `audit` skill,
   which proposes splitting bundles into subtasks, dependencies, duplicates and gaps, and writes
   only after approval.

## What the skill does not do

- It does not replace the project's rules: once set up, the project lives by its `CLAUDE.md`.
- It does not touch a roadmap declared in `~/.claude/roadmap-perso.json` (`roadmap-panel`).
- It splits no label: that is the audit (`audit` skill), offered at the end of an import.
- It does not keep the roadmap day to day (adding, marking a task done): that is the `tasks` skill.
- It writes no secret: `.env.example` carries only variable names.
- It installs no plugin: the doctor says what is missing and the command to add it.
