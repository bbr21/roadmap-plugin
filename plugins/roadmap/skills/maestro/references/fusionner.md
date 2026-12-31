# Prioritise and merge (§ 5)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

**A project that declares `livraison`** delivers by a script: read « Delivered by a script » below before any merge.

The merge order, from the first criterion to the last:

1. **Ready**: tests green on its branch, diff reviewed by Maestro, up to date with `main`, or, for a
   branch with a PR, behind `main` without conflict (#431: `etat_maestro.py` says « prête, main mêlé à la
   fusion » when `maestro.json` gives its `pr`). A branch
   that codes a render from a mockup (a `maquettes*.html` page and a render file) is ready without
   its fidelity proof (#357, #396): `etat_maestro.py` says « prête, capture après publication » until
   the chantier's `fidelite.html` puts the capture of the real render next to the validated mockup,
   every gap fixed. The capture can only be taken on the published version, the only one the panel
   shows, so **Maestro merges and publishes it right away, without waiting for the person**, and
   sends the version back to its session by message (« #N publiée X.Y.Z : demande la capture »); the
   session then writes the capture instruction to the person from the template
   `references/consigne-capture.md` (#406), citing the version the panel footer must show. Maestro never asks the person to capture, test or have a render published, never
   exchanges a « capture » with the session and takes none itself: the capture is the user's, on the
   session's exact instruction (#377). **The proof holds nothing back (#455)**: at the publication,
   Maestro ticks the line (§ 6) and opens its proof as a task of its own by the `roadmap:tasks` skill,
   « Prouver la fidélité de #N sur la X.Y.Z », saying that the person's capture is posed next to the
   validated mockup by fidelite.py and that a gap opens its task, with `attend:<personne>`, `après:-`, #N's
   `parent:`, and no line's
   `après:` on it; a line that had `après:#N` is unblocked by the publication, not by the proof. The
   message back says its number (« #N publiée X.Y.Z, preuve en #M : demande la capture »). The proof is
   taken up by a cloud or Mac session when the person pastes the capture (in #N's session still open, or
   in #M's own session launched by ▶); a gap found opens its correction task, never reopens #N, and #M
   closes once `fidelite.py verifier` is green (each gap `corrige`, `aucun` or `tache` with its number).
   Case that made the rule: #436, published on 2026-11-11 at 05:28 UTC, held #443 back for want of a
   capture. **A render the person already approved needs no second yes (RM-871)**: a render validated on its
   mockup, in its task's session, is no longer « un choix visuel ». The trace of that yes is enough: the form
   answered in the session, or the PR text that reports it. Read it, never ask again; no trace found, ask the
   session where it is, not the person. Case: on 2026-11-25, adBricks PR 852 waited 8 h for a yes already given.
2. **Priority first** (#536): a ready `prio:oui` branch is merged, and published when it needs publishing, before
   any other ready branch; several priorities among themselves follow the criteria below.
3. **Prerequisites first**: what unblocks other tasks (`après:`) goes ahead.
4. **What frees** a unique resource or a file another task is waiting for.
5. **When tied**, the smallest, the least exposed to conflicts.

The merge itself:

- **Who decides**: Maestro merges a ready branch on its own, and publishes on its own what needs publishing (a
  plugin release, a deployment, a push of `main`), without waiting or asking (RM-857: the behaviour of every installation, no
  longer a setting). Resolving a merge conflict is the case where Maestro codes (table of `SKILL.md`): it resolves in the
  branch keeping both intentions, reruns its tests, then updates its list. It then says in one line what it did.
  « Relue » means the diff read by Maestro, which did not write it. Launching a session and
  archiving always keep the person's click, except the session of a delivered task, archived
  without asking (§ 6, « Archived once delivered », #769).
- **One branch at a time**, on an up-to-date `main`, by the project's merge rule (projects set up
  by onboarding: « Finir un chantier »). Never two merges at the same time.
- **A branch with a PR is merged by GitHub** (#428): the branch pushed, its last PR run green on its
  head, no conflict with `main`, then `gh pr merge <n> --merge --match-head-commit <head>` (the tested head, read by
  `git rev-parse <branche>`), then `git -C <main folder> pull --ff-only`. `--merge` stands for the option the
  repository allows, here and below (`--squash` when it refuses merge commits, RM-886). A `merge --ff-only` in the
  main folder followed by a push of `main` lets GitHub close the PR « Closed » instead of « Merged »
  whenever `main` reaches GitHub before the PR's head is recorded: a rebased branch pushed after
  `main` (PR 9 of 2026-11-10), or a head push GitHub had not processed yet (PR 17). The app then
  shows the session in red, struck-out branch, although its task is closed. `--match-head-commit`
  refuses a head that moved since the review; a refused `gh pr merge` (conflict, head moved) sends
  the branch back to its update. Without a PR, the project's `merge --ff-only` and push stay.
- **No PR run replayed after `main` moved** (#431), in a project where `main` is tested after the merges
  (by its CI, or in Roadmap since #446 by Maestro's one rerun on the Mac): a branch whose targeted tests
  are green (its PR CI where the project has one, or the session's own run of the tests its map names, on the Mac or pasted in its PR from its VM) and that `git merge-tree` (or GitHub,
  `mergeable`) merges into `main` without conflict is merged as it is, without asking its session to
  merge `main` into it and without waiting for a new PR run. `gh pr merge --merge` makes the merge commit
  of the two, and the run of `main` that follows is the proof of that mixed code. Only a conflict sends
  the branch back to its update, and then it reruns its targeted tests (the resolution is new code). On
  2026-11-10, #425 then #416 ran the 16-min suite four times for two changes
  (`docs/plans/spike-temps-tests/etude.md`).
- **As soon as a branch is ready** (#131): its session's message is enough, Maestro reviews it and
  merges it without waiting for the other sessions to
  finish.
- **A « ready » is checked before its review** (RM-844), in a code project whose sessions open a PR: `python3 "<skill
  folder>/scripts/controle_prete.py" <main folder> --pr N --renvoyer` reads the session's report and compares its « Tests
  lancés » fold with the tests the impact map names. A later one-line « ready » does not
  hide the full report while the head that report names is still the PR's. Code 0: review it, and judge yourself what it lists as « pas lancé »
  or « pas prouvé ». Code 1: it has posted on the PR what is missing (« Essayé en vrai », or the tests not run; the session
  fills the fold with `tests_lances.py prete`, without rerunning what ran on that head, RM-895) and the PR goes back to its session: release it (`prise_pr.py lacher`), tell a Mac session by message, go on with the others.
  Code 3: nothing is missing, but the merge is the person's (below, « A PR that touches »): give them the command it
  prints. Code 2: nothing could be read, check by hand. A doc or tests-only PR needs no « Essayé en vrai ».
- **Fast but right, several ready at the same time: a series** (#136, #431, #804): merge them one after the other, in the
  order above, one at a time: check each still merges into `main` without conflict (after the previous one's merge; a
  conflict sends it back to its session, the others continue), review its diff, merge, send the list again; then
  **one** suite of `main` and **one** publication for the whole series, then one closing per line (below, « Deliver
  in series »). With a CI on `main`, do not wait for its
  run between two merges of the series: read **one** run of `main` after the last one (the
  `concurrency` of `main` replaces the run that waits). In Roadmap (#446, #448: no CI, sessions run only their targeted tests), the whole suite runs
  **once** on `main` after the last one, in a cloud session, not on the Mac (#450, see « The suite of `main` in the
  cloud » below); the Mac's queue (`python3 tools/rejouer_delais.py plugins/roadmap`, in the background) is only its
  fallback. Without such a CI, keep the project's rule:
  update the branch from `main` and rerun the tests its impact map names before merging it. **One publication per
  series** (#804, the person's request of 2026-12-19, « optimiser au max la vitesse de Roadmap », which replaces
  « one publication per merge » of 2026-10-30): the tasks of a series share their version, the release message cites
  each one in its own parenthesis (« <skill> : … (#A) ; <skill> : … (#B) », so that each line gets its `livré:`,
  #686), each recap line still names its task, and a mistake is undone task by task by reverting its merge
  (`git revert -m 1 <merge>`) in a patch. A series of one is the usual case and changes nothing. Measured on
  2026-12-19: #794 and #795, one suite (≈ 9 min) and one publication (≈ 2 min 30) each, 23 min of the Mac's queue
  for two tasks; a series makes it one of each.
- **A red run of `main` after a series** (#431): stop the merges that remain, then find the faulty
  merge: `python3 "<skill folder>/scripts/serie_main.py" <main folder> <last green sha of main>
  origin/main --echec <failing test files>` (the files from the failing run: `--cloud` takes them from the cloud suite's
  result, #450; else Maestro's rerun on the Mac, or `gh run view <id> --log-failed`). A single
  PR merge in the series is the faulty one; otherwise it bisects: rerun only the failing tests on the
  middle commit, in a detached copy (`git worktree add --detach`, then `tools/un_test.sh`), red: the
  faulty one is there or before, green: after (the copy then goes by `copie_gardien.py retirer`, #746). Send the faulty branch back to its session by message
  or PR comment, the failing job and test named: it merges `main` into its branch, fixes, and is ready
  again by green targeted tests. The merges stopped resume once `main` is green again. **A fix of a task merged but
  not published** (#760): its line is still open and held (`branche:`), so never a new card for it, which the panel
  refuses: write to its session by a comment on the last PR of its branch, merged included
  (`gh api "repos/<repo>/pulls?head=<owner>:<branch>&state=all"`), the failing test named; the session, subscribed
  again after the merge until its line is closed (#709), fixes on its branch and opens a new PR. Only when that
  session is gone (archived, its PR silent for 24 h): release the line first (`releaseCloudLine`, #629), then post
  the card.
- **The suite of `main` in the cloud** (#450, BBR's choice of 2026-11-11: keep the Mac for publishing only). After
  the last merge of a series, push `main`, then post a cloud card (`start_session`, `target: "cloud"`, title
  `Suite de main · <sha7>`, the card of the repository, no line to take) whose prompt is the output of
  `python3 "<skill folder>/scripts/suite_cloud.py" brief <main folder>`, unchanged: the VM checks out that commit of
  `main`, runs `rejouer_delais.py` then `release.py check` (`suite_cloud.py lancer`) on the Mac's Claude Code
  (`tools/moteur-mac.txt`, RM-872; not found: blocked) and posts the result as a
  comment on the repository's open issue « Suite de main » (created by the VM if missing), with a machine marker.
  It takes 15 to 25 min: do not wait
  in a loop; read it when the session ends or the person asks, with
  `python3 "<skill folder>/scripts/suite_cloud.py" lire <main folder> --marquer` (code 0 green, 1 red, 3 no result
  yet, 4 blocked). Green: `--marquer` writes the tested tree to `release.py`'s green fingerprint when it is the main
  folder's HEAD, so `release.py release` publishes without rerunning its tests (a commit pushed since: the tree
  differs and `release.py` tests again, on the Mac). It also writes the tested commit's plugin folder to
  `roadmap-suite-verte` (#717): `release.py release` refuses a plugin folder that has no green whole suite there, so
  one suite per series is enough as long as the plugin folder has not changed since (roadmap commits do not count);
  a green `rejouer_delais.py` on the Mac writes it too. Publishing without it takes `--sans-suite "<reason>"`, written
  in the version's history: only for an urgent fix, and say so to BBR. Red: the bisection above, `serie_main.py … --cloud`. Blocked
  (no `claude`, network, quota) or a card refused for want of a cloud target: run the suite on the Mac's queue as
  before; the same when `brief` exits 4 (cloud switched off by the person, RM-625). The cloud session archives like any
  other; it has no PR and no line.
- **How to publish** (#410, #446): the way the project's `CLAUDE.md` gives (« Finir un chantier »), or the file it names for the detail. In
  Roadmap, `python3 tools/release.py release patch|minor "<skill> : <ce qui change> (#N)"` from the main
  folder, in the background (`run_in_background`), on the Mac: checks, version, history, tag
  `<plugin>-v<version>`, public mirror and the Mac's local catalogue; its output ends with « Publié :
  <plugin> X.Y.Z … ». It is the normal way since GitHub Actions' quota was spent (2026-11-11);
  `release.py remote`, which runs the same thing in the GitHub Actions workflow `release.yml`, stays
  for a repository with Actions minutes.
- **After each merge**: the whole suite runs once on `main`, where the project's CI runs it. In a project
  with a CI workflow on its pushes, Maestro does not run it on the Mac: it reads the run of the pushed
  commit, in the background (`gh run list --branch main --commit <sha>`, then `gh run watch <id>
  --exit-status`); a red run goes back to the merged task's session, the failing job and test named
  (after a series: the bisection above). Roadmap has no such CI since #446 (`tests.yml` runs by hand
  only): a session's « ready » carries the result of the tests its impact map names (on the Mac, or in a PR comment from
  its VM; none for a task without code), which Maestro reads instead of `gh pr checks`, and Maestro has the whole suite run once on `main`
  after the series and before each publication (#448); nobody else does. In Roadmap it runs in a cloud session
  (#450, above). Without CI and without the cloud, run it once from the main checkout: on the Mac's single test queue (#323) a suite started on `main` or by Maestro goes ahead of
  every session's tests, two merges in arrival order, without cutting the suite already running;
  `release.py` does not rerun it for the tree that has just passed `release.py check`. Then notify right away, by message, the
  sub-sessions whose line carries `après:` on the merged task (it can start or resume) and those
  whose branch touches neighbouring files (update it).
- **A conflict** is resolved keeping both intentions; an intention that is not clear is asked of
  the sub-session concerned.

## A cloud branch (§ 2 bis)

- **Merge** by the project's rule, on the Mac: `git -C <main folder> fetch origin <branche>`, review the diff
  (`git diff main...origin/<branche>`), run the tests its impact map names on a local checkout of the branch, then
  let GitHub merge the PR itself, on the head that was tested: `gh pr merge <n> --merge --match-head-commit
  <head>` (`<head>`: `git -C <main folder> rev-parse origin/<branche>`), then `git -C <main folder> pull --ff-only`.
  The PR ends « Merged ». Never `merge --ff-only` then a push of `main` for a branch with a PR (#428, above). A
  branch behind `main` whose last PR run is green and that merges without conflict is merged as it is (#431, § 5);
  only a conflict sends it back: ask the session by comment to merge `main` into its branch, never rebase it.

## Delivered by a script (RM-881)

This section holds for a project whose `.claude/roadmap.json` declares `livraison` (`chemins`, what gets published;
`suite` and `publier`, the two commands;
optional `relire`, fnmatch patterns of the code that does the checking or the publishing). **Without the key, nothing
changes.** With it, a green « prête » wakes
nobody: the session's panel (for a cloud PR, the panel that reads its comment) puts the PR in the queue of the
delivery script, `livrer_serie.py`, which checks it, merges, runs one suite, publishes, closes the line with the
session's `Bilan`, and the panel archives the session. A line stays open while another PR of the same
task is open (a draft too), or GitHub cannot be read: the gardien is told which. A PR the script could not take (project not enrolled, deposit
refused), a « clôture partielle » and a « prête à clore » go the usual way. Where the rest of this skill says Maestro
or the gardien merges, runs the suite, publishes or closes, this section wins.

- **The gardien is woken** (Maestro without one) for a red suite, a suite or a publication cut at its time limit, a conflict, a PR that says « pas lancé » or « pas
  prouvé », a PR that touches a `relire` file (read on the base, never in the PR), a refused publication or closing, and whatever else the script could not finish (the message names it).
  A report or `Bilan` incomplete goes back to its session, not to the gardien; so does a « prête » that no longer holds
  (a « bloquée » or « en cours » said after it, another head named, or a commit newer than it).
- **Its gestures**, `python3 "<skill folder>/scripts/livrer_serie.py" …`:
  - judge the PR, then `deposer <main folder> --pr N --id ID --relue SHA`, the head you judged (the message gives the
    command): a head pushed afterwards loses the agreement;
  - send it back to its session; after the fix the session says « prête » again and its PR goes by itself;
  - `relancer <main folder>` when the red came from elsewhere, or after a stop or a breakdown of the script;
  - « Délai dépassé » (RM-888) is not a red: the command gave no verdict and no PR is suspected, so rerun no test and
    bisect nothing. The wait in the Mac's test queue does not count, so something hangs or the Mac is overloaded: look at
    that, then `relancer`;
  - `lire <main folder>` for the state (queue, series under way, messages);
  - `arreter <main folder>` to hold back: no more merge nor publication after the step under way.
- **It never merges, runs a suite by hand nor publishes while the script is at work** (`lire` shows a queue or a
  series): one delivery at a time.
- **The person's**: a PR that touches the sessions' permissions, one of Claude's protections or a high-risk file, and
  any PR that changes `.claude/roadmap.json`, comes to Maestro with its `gh pr merge` command. Give it to the person;
  once they have merged, `deposer <main folder> --pr N` and the script does the rest. With `risque.avant_clients`
  (RM-890), a high-risk file comes to the gardien instead, for its security review (« Who may merge a PR »).
- **Maestro launches nothing again**: a delivery is attached to the person's next message, under « Livré par le script
  depuis ton dernier message ». Say it to the person, tick its step, tell the sessions whose line carries `après:`
  on it, and, for a render, open its proof (§ 6). A session's « fusionne et publie #N » needs no merge from you. A
  decision of the person (« ne publie pas #N avant #M »): `arreter`, or write it to the gardien.
- **The bilan** is the session's, in its PR comment (`references/clause.md`): you write it only when the line stays
  open (`reste` filled, `references/clore.md`).

## Deliver in series, whoever holds the pen (§ 7)

Written for the gardien; without one, Maestro does the same, `--par maestro`.

- **Deliver in series** (#804, the normal way), as soon as one is ready: first gather **every** PR that is ready now
  (the « prête » that woke you, the others you hold or that reached you, `suivi_cloud.py` for the cloud ones), then
  `python3 "<skill folder>/scripts/serie_main.py" livrer <main folder> --id A --id B …` gives the series' order (`prio:oui`,
  then prerequisites), its single release message and its closings. For each PR, one at a time: take it (`prise_pr.py
  prendre … --pr N --id ID --par gardien`; one held by Maestro is not yours, the panel refuses its merge), check its
  « ready » (`controle_prete.py`, § 5), review,
  merge by the project's rule (`etape … fusionnee`). Then **one** suite of `main` on the series' head, **one**
  publication with that message (`etape … publiee` for each PR), and **one closing per line**, same version, each
  with its bilan (`lacher`), its step list, its line to Maestro. **Invariant**: no publication without a green whole
  suite of the published code (`release.py` refuses it, `roadmap-suite-verte`, #717), so nothing merges into `main`
  between the suite's start and the publication. **A PR ready while the suite runs**: `serie_main.py relancer
  --ecoulee <seconds since the suite started>`; « relancer » (code 0, first half of a Mac suite): stop that suite,
  merge the PR, start the suite again for both; « laisser finir » (code 1), or a cloud suite: it waits for the next
  series, gathered right after the publication. A task with nothing to publish (doc, roadmap) is merged and closed
  without waiting for the suite.
  **A task with lots** (#774, RM-857): a PR carries one or several lots, named in its title (« #N · <name> · lots A, D
  et F (1/3) »), else in its report. When the merged PR's line carries `lots:`, count **each lot the PR carries** with
  `lot-done` (skill tasks, `{"op": "lot-done", "id": "N", "letter": "C", "pr": 61, "version": "X.Y.Z"}`, one operation
  per letter, all in the same write), the last ones included. While lots are left (done + the PR's lots < total), neither
  `done` nor `handoff`: the line stays open and the task's session is not archived (exception to #769). Warn that session
  with a comment on its PR (and `SendMessage` if it is local), naming the merged lots, the version and the count. When
  none is left, the rule below applies. **Parallel lots** (#793, the fiche says `après :`, § 2): each lot has its own session,
  titled `#N · lot X · …`; run `lot-done` with `version` and the lot's `pr`: it posts « lot X compté par Maestro le
  AAAA-MM-JJ, version X.Y.Z, lots:<done>/<total> » on that lot's PR itself (#795; when it says « NON posté », run the
  `gh pr comment` command it gives), archive that lot's session (it led only this lot), then write Maestro the
  lots now ready (`lots_paralleles.py prets <main folder> <id>`), which it launches, two at most.
  **Close in the turn that merges** (#759): a merge that delivers the task closes its line in that same turn
  (`tasks.py write --apply` posts « ligne close par Maestro » on a cloud PR, which ends the cloud session); something
  left to do (a proof on the Mac, a migration, the person's yes) goes to its own line by `handoff` with `missing`,
  never a reason to keep this one open (§ 6, « What is left after the merge », #772). Only a publication to come keeps
  it open: write on the PR, in one line ending with the mark `<!-- roadmap:gardien -->`, when it will close. Never
  neither: adBricks PR 936 (#603) was merged without either, and its session waited two days for a closing nobody
  made. The panel repeats this rule after each merge (`mergeClosingNote`), then 2 h, 4 h, 8 h… while the line is open. It merges
  and publishes on its own (RM-857).

## Who may merge a PR (§ 7)

**One holder per PR (#723).** A ready PR is held by one session: the gardien when it is open, else Maestro. The holds
live on origin, in the branch `prise/pr` (RM-898: the first writer wins, `.git` closed or not); `.git/roadmap-prises-pr.json` of the main folder (else `.claude/`), which the panel reads, is its copy,
and the only trace in a project without an origin. Never push nor delete it by hand. `python3 "<skill
folder>/scripts/prise_pr.py"` writes both; origin silent: code 2, nothing changes. Four commands: `prendre <main folder> --pr N
--id ID --par gardien|maestro [--reprendre]` before merging (refused, code 3, when the other holds it, unless
`--reprendre`: its holder is closed, or stopped for more than 15 minutes; refused to every role, `--reprendre` included,
when the control keeps the PR for the person, RM-898: give them the command it prints; code 2 when GitHub or the rules
cannot be read: nothing is taken), `etape <main folder> --pr N fusionnee|publiee` after each step, `lacher <main
folder> --pr N` when the line is closed, `lire <main folder> [--par …]` to see the holds. A PR of a repository of `depots` is
named `owner/repo#N` in `--pr` (or by its GitHub address), and held under that key: the same number in the main
repository is another PR (RM-443). **The panel's guard**: at
Maestro or its gardien, `gh pr merge N` is refused when the other holds PR N (still open, task not closed) and, while a
gardien is open (or at the gardien itself), when nobody holds it (« prends-la d'abord »); `gh api …/pulls/N/merge` is
read the same way, whatever its method (RM-898); a PR named by its branch passes. The guard is a Claude Code hook: it
holds Claude's sessions only, never Codex, a script or a hand in a terminal; those stop at the refused take. **The resume**: once a minute, the holder with a hold whose task is still open and whose last step is more
than 20 minutes old gets « Reprends #N : PR M … », once per hold, per step and per panel load: finish it before the
rest. **A stopped gardien**, and the wake that says so: `references/gardien.md`, « Maestro's side ».
Without an open gardien nothing changes for Maestro: it merges as before. A branch merged without a PR is not
guarded.

**A reviewer that is not Claude** (RM-898) may hold a PR while it reads it, and never merges: `references/gardien.md`.

**A PR that touches the sessions' permissions is the person's (#807).** A ready PR that changes `.claude/settings.json`,
`.claude/settings.local.json` (at the root or below) or `managed-settings.json` widens or narrows what Claude sessions
may do: neither the gardien nor Maestro merges it, nor takes it with `prise_pr.py`. The panel's wake reads the PR's files
(`gh pr list --json files`) and says so on its ready line and on its reminders, with `gh pr merge N --merge`:
« à fusionner par <person>, ni par toi ni par le gardien »; `suivi_cloud.py` says it too (#808): « prête · à <person> : touche les permissions des sessions … ; gh pr merge N --merge », with `permissions: true` in `--json`. Tell the person once, with that command ready to copy, and do not ask again; then close the line once they have merged. Case of origin: bbr21/adbricks#1039,
2026-12-20, announced ready like the others, refused by the gardien, and found late by the person.
**Same for Claude's protections and, by default, a file the project declares at high risk (RM-844, RM-890).**
`risque` of `.claude/roadmap.json` holds `fichiers` (high risk), `protections` (what guards Claude there) and
`avant_clients`. Once a project declares `fichiers` or `protections`, `.claude/hooks`, `.githooks` and
`.claude/roadmap.json` are protections too. The first true row wins:

| The PR touches | Without the setting | With `avant_clients` |
|---|---|---|
| permissions (above) | the person | the person |
| a protection | the person | the person |
| a file of `fichiers` | the person | the gardien, after a security review |
| none of these | the gardien | the gardien |

`avant_clients` counts only when it is exactly `true` and `protections` names at least one path, all readable: in doubt,
the PR stays the person's. The rules are read on the PR's base, in the folder given to the control and in every project
on this Mac whose `depot` or `depots` names the repository (RM-886), never in the PR; the strictest answer wins.
`controle_prete.py` decides, on the whole diff: code 3, the person; code 4, the gardien after a security review; code 1,
a blocked review; code 0, nothing holds it; code 2, settings that cannot be read: repair them, nothing merges meanwhile.
The wake and `suivi_cloud.py` (`protections: true`, `risque: true`, `relecture: true`) announce it too:
`suivi_cloud.py` reads a ready PR past 100 files in full, and says « pas lue en entier » when it cannot
(`partielle: true`); the wake reads 100 files and says so. A command given to the person takes the `gh pr merge` option
the repository allows, and its `-R` when the project declares `depot`. Any other PR merges without the person.

**The security review (code 4, RM-890).** Start a fresh agent that did not write the PR, with the `security-review`
skill, on the head the control names (the control leaves nothing in the repository, RM-898: the agent fetches it first,
`git fetch origin <branch>`, or reads `gh pr diff`); write its text to a file, then
`controle_prete.py <main folder> --pr N --repo owner/repo --relecture FILE --tete <40-char head>` (`--bloquee` when it
finds a blocking flaw). It posts the text, the line « Relecture de sécurité : rien de bloquant · tête <sha> » (or
« bloquée ») and the gardien's mark, and refuses when the head has moved. Never write that line by hand. The proof
counts only from this Mac's `gh` account and for that head: one more commit asks for another review, and the last line
for a head wins. Run the control again, then merge only on code 0, with `--match-head-commit <sha>`. Blocked: the PR
goes back to its session. The delivery script (RM-881) reads the rules and that proof again just before each merge,
`--relue` included. Limit: every session writes under the same account; the mark prevents a mistake, it does not stop a
session that would cheat.
