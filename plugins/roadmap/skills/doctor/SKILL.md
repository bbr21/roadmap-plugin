---
name: doctor
description: "Read-only checklist of a project wired to the roadmap system; first the declared nature, `travail`. With code: tools (git, node, python3, gh signed in), repo on main, pushed, roadmap found and valid, check.mjs, roadmap plugin enabled, its fingerprints, Superpowers, the skills sessions cite, swiftui-pro on iOS, no hook failing often, no idle git copy. Without code: python3, roadmap, its settings, required fields of open tasks, roadmap plugin, and Superpowers (optional there). On demand: each roadmap line's grammar (`--grammaire`); the cold test, entry and contracts (`--a-froid`). One OK, KO or « À voir » line per item, with its fix. Triggers on « doctor », « lance le doctor sur ce projet », « tout est branché ? », « checklist du projet », « le projet est prêt pour Maestro ? », « pourquoi Maestro ne voit rien », « les lignes de la roadmap sont valides ? », « test à froid ». Not for a Cowork folder, nor for fixing, nor for the content of tasks (audit)."
---

# Doctor of a project

The person speaks French: talk to them in French, and report the checklist in French, with the
script's labels (OK, KO, « À voir ») as they come. Only this skill is in English.

## What it checks

Everything the roadmap, the panel and Maestro need to work in a project, and nothing more. It
changes nothing: neither the project nor the machine, except with `--reparer` (the directory of
projects, below). Its only network read is the plugin's
published fingerprints (`CHECKSUMS.txt` of the public repo `bbr21/roadmap-plugin`, by `curl`).

| Item | OK when |
|---|---|
| Tools | `git`, `node`, `python3` and `gh` are there, and `gh` is logged in to an account |
| Python | no plugin puts a `python3` shim at the head of the PATH: `modern-python` (trailofbits) enabled, or the `python3` found inside `~/.claude/plugins/`, is KO (#279): its shim refuses `python3 <script>`, the form of every skill of this plugin, and loops forever with pyenv set to « system ». No line when there is none |
| Git repo | the main checkout is on `main` |
| GitHub | `origin` points to GitHub, and `main` has nothing more and nothing less than `origin/main` (as of the last fetch) |
| Roadmap | the panel finds it (`.claude/roadmap.json`, otherwise `ROADMAP.md` at the root), in the repo and therefore on GitHub |
| Structure | the onboarding layout is complete (CLAUDE.md, roadmap, start hook, scripts) |
| Project check | the project's `node scripts/check.mjs` passes |
| Backups | git repo with a roadmap: `git check-ignore` says the copies `sauvegarde-*/` that `tasks`, the audit and the import leave next to the roadmap are ignored (RM-740); otherwise « À voir », with the exact line to add to `.gitignore`. No line outside git, without a roadmap, or when git fails |
| Rules of the roadmap | `ROADMAP-REGLES.md` next to `ROADMAP.md` (or the file `regles` declares) is there (#167); missing: KO, with the `onboarding.py regles` command that sets it from the template. Also lists `ecriture` and `preuves` when declared; an unreadable `ecriture` is KO, a missing place « À voir » |
| Rules of the tool | the « Règles de l'outil » section of that rules file matches the template of the folder's mode, Code or Projet (#290), trailing blanks aside: « à jour », OK; absent or different: « À voir », with `onboarding.py regles --outil <dossier>`, which replaces that section only and keeps the project's own rules. No line when the rules file is missing (« Rules of the roadmap » is KO) |
| Axes | the chosen colour and name of axes (`axes` of `.claude/roadmap.json`, or of the project's entry in `roadmap-perso.json`, #286), which the panel otherwise ignores silently: a key that is not an axis slug, a `couleur` other than `bleu`, `orange`, `vert`, `jaune`, `violet`, `turquoise`, `rose`, `gris`, an empty `nom` or one over 40 characters (cut), an axis no line of the roadmap carries: « À voir ». No line without `axes` |
| Work | first line, the nature declared by `travail` in `.claude/roadmap.json` (`code`, `projet` or `hybride`, #508): OK « X (déclaré) », with the note « sessions:cloud, ancienne forme sans effet, à retirer » when `sessions` is still there. KO without `travail`, the gesture being the value the folder suggests (git repository with code files: `code`; otherwise `projet`; the old `mode` and `cloud: "missions"` forms are quoted and still read meanwhile); KO for an unknown value; KO for an `hybride` whose `cles.travail` does not admit `code` and `projet` (each line then says its own work by the declared key `travail:`). The folder detection only proposes |
| Settings | a `requis_sur` (other than `ouvertes`, `lancees`), or `mission` (other than `phrase`, `puces`), or an `a_preuve` that is not a list of `ref:` (#277), or a `risque` the panel cannot read (RM-844), or `avant_clients` with no readable `protections` (RM-890): « À voir » |
| Required fields | every launched task (`qui:` or `branche:`) carries `ouvert`, `due`, `qui` and `après`, or the fields of `requis` in `.claude/roadmap.json` (`[]`: no line), on every open task when `requis_sur` is `ouvertes`; otherwise « À voir », with the count |
| Roadmap plugin | installed and enabled, in the version the app loads |
| Roadmap plugin twice | one enabled copy only; two (the account's store and the local catalog `roadmap@roadmap`), « À voir » (#229): keep the local copy (RM-412: the account's one goes first and hides its updates), otherwise the most recent, with the exact gestures: update the kept one when it is behind, remove the other |
| Plugin options | no line unless the Settings pane noted, for this project, that `/config` listed none of the plugin's options (store key `options-absentes`, RM-412): « À voir », with when, the cause (two enabled copies, no enabled copy, a loaded copy that is not the enabled one, or not found) and the gesture; the note goes away when the pane finds the options again |
| Plugin fingerprints | one line per installed copy of the roadmap plugin (account's store, local catalog `~/.claude/plugins/cache/roadmap/roadmap/<version>`): its files match the SHA-256 published for its version in `CHECKSUMS.txt` of the public repo `bbr21/roadmap-plugin` (#274), read from `main`, otherwise from the mirror commit « roadmap <version> »; only the Finder's `.DS_Store` and `._*`, the app's `.in_use` at the root, and Python's own `__pycache__/<module>.*.pyc` next to a published `<module>.py` are left out: a test, a `node_modules` or any other cache counts as extra, and a symbolic link is always KO. Identical: OK. Changed, extra or missing files, or a link: KO, naming them, with the gesture that reinstalls the copy. No fingerprints for that version (before 0.176.0), or the public repo unreachable: « À voir » |
| Superpowers | installed and enabled |
| Method skills | every skill the launched sessions cite exists in the installed version: a skill renamed by Superpowers shows up here |
| Superpowers updates | installed by the app: tracked by the app, with the date of the last one; installed from the terminal: automatic, otherwise the date of the last one and how to turn it on |
| Plugins of the project | `claude plugin list --json` run from the project: no enabled plugin of a family that does not serve it (code analysis without code, SwiftUI outside iOS), and none left undecided in the project's `enabledPlugins` (#659); otherwise « À voir » with `onboarding.py plugins <dossier> --appliquer`; nothing without `claude` |
| Connectors of the project | what the last session of the desktop app opened in the project really loaded (its log, #328), never the rules alone: « À voir » when a connector neither kept (`connecteurs` of `.claude/roadmap.json`) nor denied was loaded, with its tool count and `onboarding.py connecteurs <dossier> --appliquer` (`--garder …` when no list is declared); when a denied one was still loaded (session older than the rule: open a new one; newer: the rule has no effect); when no session can be read (« pas vérifié »). OK otherwise |
| swiftui-pro skill | only in a Swift project: installed |
| Review skills | one line per review skill that the brief and the end-of-turn reminder require by changed file (#737): `web-design-guidelines` and `security-review` always, `vercel-react-best-practices` only if the root `package.json` declares React (`react`, `react-dom`, `next`, `preact`), `supabase-postgres-best-practices` only if it declares a database (`pg`, `@prisma/client`, `@supabase/supabase-js`…), as `projectStack` of `hooks/lecture.ts` does. OK when installed (`~/.claude/skills`, the project's `.claude/skills`, or an enabled plugin); `security-review` is built into Claude Code, always OK. « À voir », never KO (the session falls back on a manual review), when missing (with the gesture that adds it), disabled, cut by the project's `.claude/settings.json` (`enabledPlugins` set to `false`: the case of a Cowork folder), or not verified (plugin list unreadable) |
| Plugin hooks | no `cc-plugin-sec-default`, or the plugin set by the admin in `appendPlugins`; on a Team or Enterprise account, or with managed settings, « À voir » (the plugin goes through its fallbacks) |
| Method in Codex | only on a Mac where Codex is installed (`~/.codex`, or `CODEX_HOME`): its personal `SessionStart` hook runs the plugin's published `methode.sh`, which gives Codex the same session rules as Claude, message rule included (RM-910, RM-911), and that script is there. « À voir », never KO, when the hook is missing or from another version (`codex_hook.py poser`, only with the person's consent: the folder is theirs, and they approve the hook in the Codex app), when `hooks.json` is unreadable (never rewritten), or when the script is missing. Whether the hook is approved is not read here. No line without Codex |
| Skills in Codex | with the line above (RM-911): one link, `~/.agents/skills/roadmap`, gives Codex every published skill, new ones included. « À voir » when it is missing, when older one-per-skill links remain (Codex then lists each skill twice), or when it leads elsewhere; the line gives the exact command, which the person runs: never create or remove these links yourself |
| Failing hooks | no hook fails again and again in the project's recent session logs (#660): the doctor reads the `hook_non_blocking_error` attachments of `~/.claude/projects/<project folder>/*.jsonl` (the project's own folder, its app worktrees `--claude-worktrees-…` and its git worktrees, never a neighbour project), over the last 7 days (`--jours N`), groups them by event and script (copies of one script under different temporary paths count as one hook; an entry copied by a resumed session counts once), and gives one « À voir » line per hook at 10 failures or more (`--seuil N`), worst first: event, hook name, count, date of the last failure, command. It keeps the hook's name, command and date only, never the hook's output nor any message content; a log untouched since the window is not opened. No line when none |
| Copies outside the app | the project's git copies (`git worktree list`) made outside the app (#746): neither under `.claude/worktrees` (the app removes those when their session is archived) nor the gardien's single copy `Gardien-<project>`. One « À voir » line per copy where no open (not archived) app session works (its `cwd` or `worktreePath`, from the app's session records) and where nothing moved for 3 days (BBR's choice of 2026-12-09): last commit, the copy's `HEAD`, `index` and `logs/HEAD`, its folder and first-level entries, never a walk of its files. The line gives its path, its size (`du -sk`) and the command that removes it without loss, `copie_gardien.py retirer` of the maestro skill (orphan commits saved to a `sauvegarde/…` branch, then `git worktree remove` without `--force`). Read-only: nothing is deleted. No line when none |
| User name | `me` in `~/.claude/roadmap-perso.json` holds a name (otherwise « À voir »: Claude says « l'utilisateur ») |
| Grammar (on demand) | only with `--grammaire` (#694): every task line of `ROADMAP.md` and `ROADMAP-fait.md` passes the grammar rule of the panel, `lintRoadmap` of the plugin's `hooks/lecture.ts`, run by `node` (the same rule the panel and `tasks` apply when they write; the doctor writes no second one), with the project's settings: axes declared in the header, `requis`, `requis_sur`, `cles`, today's local date, the numbers of closed tasks. None refused: OK. A refused line: KO, each one listed under the line with its file, line number and reason. Only warnings (a child's `due:` after its parent's): « À voir ». No `node`, or one too old to load a `.ts` file (before 22.6): « À voir » |
| Cold test (on demand) | only with `--a-froid` (#700): a session that arrives with no memory finds its way from the entry alone. One « À froid » line, each defect listed under it with its file (and line). KO: no `CLAUDE.md`; an entry over its cap (60 lines without code, 150 with code or hybrid); a project without code whose entry has no « Où vit quoi »; a work folder (each folder of `etapes/`, and each folder an entry table names in its first column, between backticks, unless reserved or announced « naît ») without `CONTRAT.md`, or a contract missing one of `Lit`, `Fait`, `Produit`, `Vérifié par` or with one empty; a relative Markdown link that does not resolve (a path between backticks is not a link); a folder an entry table names, missing and not announced; a contract out of reach in two reads (the entry names neither it, nor its folder, nor the folder above). « À voir »: a paragraph of 80 characters or more written in two work files (a template of `_fixe/modeles/` never counts); a contract and the fixed files its `Lit` names over 32 KB (~8,000 tokens). It reads the entry, `_fixe/`, `etapes/`, the work folders and every `CONTRAT.md` under the work root (the folder without code; `travail/` with code), never the roadmap, `passes/`, `livrables/` nor `docs/`. An entry of the old form (before #699: the five sections `Démarrer une session` … `Carte`) is « À voir », never KO, every defect soft: it still works, it just does not route. Rules and why: `docs/plans/feat-test-a-froid/spec.md` |
| Cloud | switched off by the person (« Autoriser le cloud » in the Réglages pane, RM-625): OK, « coupé par la personne », and no « Permissions cloud » line. Otherwise the cloud is open to every project (#508): the Cloud \| Mac switch of the task card, the model's recommendation and Maestro's card work everywhere, with no setting. The line follows the declared nature. `projet`: the gateway repo (`depot`, otherwise the GitHub `origin`) is there, OK (missions start from it, with no branch and no PR, #467, #476); without it, « À voir » (the ▶ Cloud will refuse). `code` or `hybride`: without a GitHub repo, « local seulement », OK; with one, a missing local clone of the `depot` repo, a missing `docs/session-cloud.md`, or its common rules (RM-870) absent, late (« en retard (v1, le plugin a la v2) »), edited in place or with broken markers, « À voir » with `onboarding.py cloud <clone> --appliquer`; otherwise OK, saying that the repo does not load the plugin in the VM (RM-443: it comes from the environment's setup script or the claude.ai account, not checked; without it, no compaction at the threshold). A `projet` whose gateway clone holds that file gets the same check. The settings are read in the panel's order (`.claude/roadmap.json`, otherwise the longest-prefix entry of `roadmap-perso.json`). `sessions: "cloud"` and `cloud: "missions"` are older forms with no effect when `travail` is declared. Each line gives the gesture, written where the session reads its settings |
| Contrôles | code or hybrid project only (RM-870): « À voir » when `.claude/roadmap.json` has no `controles` key, so neither the impact map nor a cloud session knows which check to run before « prête ». An explicit empty list is an answer: no line |
| Permissions cloud | (#758) for a code or hybrid project with a GitHub repo, each repo where its cloud sessions run (`depot`, otherwise the origin, then `depots`): its local clone must hold the cloud permission list of the onboarding template; a rule missing, « À voir » with `onboarding.py permissions <clone> --appliquer`; no local clone, « À voir », not checked. A project without code: no line. Publishing an Artifact still asks for one click in the cloud, whatever the list says (trial #758) |
| Masked settings | a key of `.claude/roadmap.json` that the entry of the same project in `roadmap-perso.json` masks: sessions opened in one of that entry's folders outside the project read the entry, not the file (adBricks, 2026-11-11: `sessions` set in the folder, no effect): « À voir », naming the keys and the values to copy into the entry. No line when the entry carries them or covers only the project |
| Design system | `design` in `.claude/roadmap.json` declares the one every mockup relies on (#129), each local path present, or `"aucun"`; not declared: « À voir », with what is already there (a `design/`, a deck template) or the proposal to set one up, and the `onboarding.py design` command that declares it |
| Directory | every project wired on this Mac (this one, the sources of `roadmap-perso.json`, the neighbours that have a `.claude/roadmap.json`) is in the directory of projects, `~/.claude/roadmap-annuaire/` (#683): a finding for another project reaches its Maestro through it. OK « N projet(s) inscrit(s) »; a project missing, or an entry whose folder is gone: « À voir », naming them, with the `--reparer` command |

### Without code

In a project that declares `"travail": "projet"` (#76, #176, #508; no code, git optional), the checklist changes: no git repo, no GitHub, no `check.mjs`, no `swiftui-pro`, no review skills.

| Item | OK when |
|---|---|
| Tools | `python3`; `git` only if the folder is a repo |
| Python | as with code |
| Roadmap | the panel finds it |
| Work | as with code |
| Backups | as with code, only if the folder is a repo |
| Structure | a `CLAUDE.md` with the rules of a folder without code, the roadmap, `ROADMAP-fait.md` and `ROADMAP-REGLES.md`, `id:` on every line |
| Rules of the roadmap | `ROADMAP-REGLES.md` next to `ROADMAP.md` (or the file `regles` declares) is there (#167); missing: KO, with the `onboarding.py regles` command that sets it from the template. Also lists `ecriture` and `preuves` when declared; an unreadable `ecriture` is KO, a missing place « À voir » |
| Rules of the tool | the « Règles de l'outil » section of that rules file matches the template of the folder's mode, Code or Projet (#290), trailing blanks aside: « à jour », OK; absent or different: « À voir », with `onboarding.py regles --outil <dossier>`, which replaces that section only and keeps the project's own rules. No line when the rules file is missing (« Rules of the roadmap » is KO) |
| Axes | as with code |
| Settings | `travail`, `requis_sur`, `cles`, `requis`, `cles_visibles`, `ranger_par`, `mission`, `a_preuve` and `risque` in `.claude/roadmap.json` understood by the panel; a leftover `vue` (ignored since #238) or anything else: « À voir » |
| Required fields | the fields of `requis` on every open task (`requis_sur: "ouvertes"`, written by the onboarding; an old `mode: "projet"` form too), else on every launched task; otherwise « À voir », with the count (a line written outside Claude Code is flagged only here) |
| Roadmap plugin | as with code |
| Roadmap plugin twice | as with code |
| Plugin options | as with code |
| Plugin fingerprints | as with code |
| Superpowers, its updates | optional (#94): missing or disabled, « À voir » with the command, never KO |
| Plugin hooks | as with code |
| Method and skills in Codex | as with code |
| Failing hooks | as with code |
| Copies outside the app | as with code, in a git folder only |
| User name | as with code |
| Grammar (on demand) | as with code |
| Cold test (on demand) | as with code, the entry capped at 60 lines; its « Où vit quoi » is required |
| Design system | as with code: its document or deck templates, one per task type |
| Cloud, masked settings | the Cloud line above (a mission starts from the gateway repo, not from a project without one); masked settings as with code |
| Directory | as with code |
| Method skills | those the Projet brief suggests without requiring them: `brainstorming`, `writing-plans`; a missing one is « À voir » |

The list of what is required is in `references/requis.json` (`projet` for a folder without code); `relecture` for the review skills, their install gesture and the React and database packages, which a test keeps equal to `REVIEW_SKILLS`, `REACT_DEPS` and `DB_DEPS` of `hooks/lecture.ts`). The method
skills there follow those the plugin cites in the sessions' brief (`hooks/parse.ts` of the
plugin): a plugin test refuses the release if the two lists diverge.

## Running it

From this skill's folder (the path given when the skill loads):

```bash
python3 "<dossier de la skill>/scripts/doctor.py" <dossier du projet>
```

Without a folder, it takes the current folder; from a worktree, it goes up to the main checkout.
`--json` gives the same diagnosis in JSON. `--jours N` and `--seuil N` set the window (7 days) and the
threshold (10 failures) of the failing hooks line; a wide window reads every log of the project and
can take ten seconds or more. `--grammaire` adds the Grammar line (#694): run it when the person asks whether the roadmap's lines are valid, after lines were written by hand or by another tool, or when the panel or `tasks` refuses a write because of an older line. `--a-froid` adds the Cold test line (#700): run it at the end of an onboarding (with `--grammaire`), after the work tree or the entry changed by hand, or when the person asks whether a fresh session finds its way. The walk of an agent with no memory is not scripted: after a green line, open the entry yourself and follow it to one contract, as a fresh session would, and say where it got stuck if it did. `--reparer` (#683) writes the directory entries of the projects the Directory line found missing, nothing else: run it when that line is « À voir » for a missing project. Exit code 1 if there is a KO. The script is in
`scripts/doctor.py`; within one diagnosis, the git reads that do not change on the way (`rev-parse --git-dir`, `worktree list`, `remote get-url origin`, `branch --show-current`) run once per folder (#724, `lectures_git_gardees` of `onboarding.py`). It runs on the user's machine (terminal, Claude Code, or the
« Control your Mac » tool), not in a container.

If `python3` answers « Use `uv run python …` » or hangs, a plugin shim stands in front of it (#279):
run the script with the first real interpreter of `which -a python3` (one outside `/shims/`, such as
`/opt/homebrew/bin/python3` or `/usr/bin/python3`), and report that shim as the first KO.

The plugins it judges are those the app loads: first its store
(`~/Library/Application Support/Claude/local-agent-mode-sessions/<compte>/<org>/rpm/`, the one of
the session's account, otherwise the most recent), then `claude plugin list --json` for the
plugins installed from the terminal. The terminal's `synced` copy is read only when there is no
store: it is refreshed only when `claude` starts in a terminal and can lag behind the app.

## Reporting

A short table: one line per item, the emoji and the detail; under each KO or « À voir », the
command that fixes it, as the script gives it. Then the verdict in one sentence.

- A KO due to the project (roadmap missing, incomplete structure, `check.mjs` failing): offer the
  `onboarding` skill, which completes without overwriting anything.
- A KO due to the machine (Superpowers missing, `gh` not logged in): the command, which the user
  runs themselves; a plugin is never installed without them.
- A method skill not found: Superpowers may have renamed it. After `claude plugin update`, if it
  is still not found, the roadmap plugin's list needs updating, in `hooks/parse.ts` and in
  `references/requis.json`, through an update of the plugin's repo.
- Plugin hooks « À voir »: the account (Team or Enterprise) or the machine (managed settings) has
  `cc-plugin-sec-default`, which skips the plugin's classic hooks. Nothing is broken: the plugin
  goes through its fallbacks, and only the full settings after a compaction are missing. To get
  everything back, the fix is a gesture of the organisation's admin, not of the user; never
  suggest setting `appendPlugins` in the user's settings.
- Roadmap plugin twice « À voir »: the engine renames both copies' options
  `roadmap@<source>.<champ>` (#227), so a setting written by one is not read by the other. Give
  the copy to keep and the script's gesture for the other one, which the user does themselves:
  the doctor never uninstalls a plugin.
- Plugin fingerprints KO: the installed copy is not the published version (edited by hand, damaged,
  or tampered with). Name the files, and give the reinstall gesture, which the user does
  themselves; never edit or delete the copy. « À voir » for an old version: updating the plugin
  is enough.
- Cloud KO or « À voir »: the gesture is a line of settings (`depot`) or `onboarding.py cloud <clone> --appliquer` (RM-870),
  which the user approves; a code project without any GitHub repo stays local, but Maestro's connectors-only missions (#467) need none: say so.
  A code project without `docs/session-cloud.md` is not closed to the cloud: the ▶ follows the recommendation and may start there (#508), hence the « À voir ».
- Failing hooks « À voir »: every failure of a hook puts its error into the session's context, at
  each tool call, and nobody sees it (a broken `lego-gitnexus-guard` did so for weeks on adBricks,
  7 % of what its sessions re-read, #656). Name the hook, its command and the count, and say where
  such a hook is declared (`hooks` of `~/.claude/settings.json`, of the project's
  `.claude/settings.json`, or of the plugin that sets it): the user repairs or removes it
  themselves; the doctor never edits a hook. A last failure several days old may mean the hook is
  already fixed: say the date.
- Everything green: say so in one sentence, and that « Maestro » works in this project.
- Grammar KO (`--grammaire`): list every refused line as the script gives it (file, line, reason). The doctor
  fixes nothing: offer the `tasks` skill to rewrite the lines, or a fix by hand for a line written outside Claude
  Code; then run `--grammaire` again.
- Cold test KO or « À voir » (`--a-froid`): list every defect as the script gives it (file, line, reason). The doctor fixes nothing: a missing contract or rubric is written with the person (the onboarding's `CONTRAT.md` template), a dead link or a missing folder is fixed or removed, an entry over its cap moves its detail into `_fixe/` or a contract, a copied paragraph keeps one home and the other file points to it. An old-form entry: offer to rewrite it with the person into the three parts of the onboarding's template (`modeles-projet/CLAUDE.md`), never alone. Then run `--a-froid` again.
- The doctor does not read the content of tasks, only their grammar on demand. Tasks bundled together, duplicated
  or without a deadline: offer the `audit` skill, which splits, merges and completes after validation.
