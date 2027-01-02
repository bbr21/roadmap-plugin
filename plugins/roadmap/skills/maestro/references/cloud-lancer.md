# Launch in the cloud, and choose cloud or Mac (§ 2 bis, « Mode cloud »)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

**First, is the cloud allowed?** (RM-625) The person has one switch, « Autoriser le cloud » in the Réglages pane, on by
default, the same for all their projects (`cloud: false` at the top of `~/.claude/reglages-session.json` turns it off).
Off, everything starts on the Mac: `reco_cloud.py` always says « local » (`--carte`: `target` « mac »), `brief_cloud.py`,
`mission_cloud.py carte` and `corps`, and `suite_cloud.py brief` print nothing and exit 4 with the reason, and the plugin refuses any
card with `target: "cloud"`. Then post the card without `target`, and never propose the cloud nor ask to turn the switch
back on: it is their choice. A task already in the cloud is followed to its end as `cloud-suivre.md` says; to relaunch one, use `repli_mac.py`.

A project whose roadmap lives outside its code repository (a Cowork folder without git) names that repository with
`"depot": "owner/repo"` in `.claude/roadmap.json` (#444). The cloud card never carries `repository`: the app
refuses an `own_initiative` card that does (« A proposal cannot carry a repository », #454), so the VM starts from
the launching session, which must be open in that repository (its GitHub origin equals `depot`, e.g. adBricks'
Maestro in its code clone); elsewhere, launch from a session opened there. `brief_cloud.py` points the session to that repository's own `docs/session-cloud.md` for its tests,
and `suivi_cloud.py` reads the PRs there (`gh -R`).

A project whose tasks also live in other repositories lists them with `"depots": ["owner/repo", …]` (#722; Roadmap:
`bbr21/cowork-plugins`); `depot` keeps naming the main one. The cloud wake, its relay, `suivi_cloud.py` and the
closing signal of `tasks.py` read the PRs of every listed repository; a PR from one of them is said « PR N de
owner/repo » and carries `depot` in `suivi_cloud.py`'s entries: merge it there (`gh pr merge N -R owner/repo`).

A project whose work is `projet` (declared by `travail`, or by a `travail:projet` line of a `hybride` project) launches
missions instead (#476, #482): this section does not apply to its mission lines, § 2 ter does.

Since #482 (#508) the cloud is open to every project; the nature declared by `travail` in `.claude/roadmap.json`
decides what a cloud card is (a code session with a branch and a PR, or a mission). The old keys `"sessions": "cloud"`
and `"cloud": "missions"` are only older forms that are still read. A task
session may run in a claude.ai cloud VM instead of the Mac (step 3 of `docs/plans/spike-decharger-mac/plan-cloud.md`
in the Roadmap repository). The plugin loads there only through the environment's setup script, and only for settings and reminders: the session gets its rules from the repository
(`docs/session-cloud.md`, which the repository's `SessionStart` hook points to) and from a brief that stands on its
own.

**Each task gets a recommended target, and the person chooses it at every launch (#416).** The aim is to relieve
the Mac, so the recommendation says « cloud » for every task, loaded Mac or not, and « local » only when the task
needs the iOS simulator, the browser pane for a real site, the keychain, launchd or another resource of the Mac. A
task that only needs mockups or a fidelity proof goes to the cloud too (#427): since #409 the cloud session publishes
its mockups as a claude.ai Artifact, the person pastes the capture into it and `fidelite.py --maquette <url>` proves
it, as `docs/session-cloud.md` says. The reason then says so.
The recommendation is judged by the model on the whole task (#430): as soon as an open task appears or changes
(line, note, spec, fiche, the files they name), the panel asks the short-titles model and keeps the verdict in
`<main folder>/.git/roadmap-reco.json`, outside the tracked repository; task size or complexity informs the judgement
but never sends a task to the Mac. Without a fresh verdict (panel closed, model down, line just rewritten) the word
markers answer.
The recommendation is a **profile of needs** (#461), a closed list: `etat_mac` (the state of the Mac: `~/.claude`,
installed plugins, the version the app loads, its logs, launchd), `vrai_rendu` (a real render the session must see
or drive itself: iOS simulator, a real site in the browser pane, the live panel), `ressource_unique` (a lock, a local
database, a device), `secrets` (keychain, keys, tokens), `autre_depot` (reading or trying on a GitHub repository other
than the project's, which the VM cannot reach without a click: RM-443), `maquettes` and `code_seul`. The place follows
from it in code: one need of the Mac is enough, otherwise cloud.
The word markers see `autre_depot` when the line, its spec, its fiche or its summary `fiches/<id>.md` cites an
`owner/repo` outside `depot` (or `origin`) and `depots`, and reads or tries it (or « fini quand » names it). A cloud
session never calls `add_repo`: it works on simulated cases and puts the command to run on the Mac under
« Pour Maestro ». `reco_cloud.py --carte` gives the profile as `besoins`.
**A cloud task that stalled on a need of the Mac becomes an example of the judge**: when you close a `lieu:cloud`
line whose bilan says it stalled for lack of the Mac (#457: reading the Mac's plugin config), open the task
that adds it to `RECO_STALLED_EXAMPLES` of `hooks/parse.ts` (its id, a short label, the need,
what it lacked and when).
`python3 "<skill folder>/scripts/reco_cloud.py" <main folder> <id>` prints `#<id> · cloud · <reason> (<by>)` or
`#<id> · local · <reason> (<by>)`, where `<by>` says « jugée sur la tâche entière » for the model's verdict and
« règle des mots : pas encore jugée » for the markers (the same as the panel). On the markers, read the line, its
spec and its fiche yourself before trusting it: only a real need of the Mac (local database or migration, iOS
simulator, secrets or keychain, a unique locked resource, a real site in the browser pane) says local. **Maestro's card
follows the recommendation** (#458, BBR's request of 2026-11-11: a task recommended for the cloud is proposed in
the cloud, never on the Mac): before posting a task card, run
`python3 "<skill folder>/scripts/reco_cloud.py" <main folder> <id> --carte`. It prints the card as JSON: `target`
« cloud » when the recommendation says cloud, « mac » otherwise; `titre`,
`☁️ #<id> · <nom>` for the cloud or `#<id> · <nom>` for the Mac (only the cloud has a sign, as the panel writes it, RM-858, RM-862; an open session may still carry `⌨️` in front, `(C)` / `(L)` after the number or end in `· cloud` / `· local`, read the same); for a task whose work is `projet` (#643) the axis comes before the number, `☁️ <axis> #<id> · <nom>` (the axis is the line's first field); `branche`, the
cloud session's branch (`feat/<slug>` of the `nom:`, as the panel's), null for the Mac. Post the card on that target
with that title, without asking the target first: the person still chooses by clicking Start, and can switch the
target in the card's options. **The plugin enforces it** (#465): in any project, a
`start_session` card titled `#N · …` whose target contradicts the recommendation of line N (a Mac card, no `target`,
for a task recommended in the cloud, or the reverse) is refused by the plugin's `start_session` hook, and the refusal
gives the right call (`target`, title, branch and `brief_cloud.py`). Post it again that way, never on the other
target. Only the model's verdict imposes a place (RM-860): while a task is « pas encore jugée » (`impose` false in the
card's JSON), its card passes on either target, and you choose from the line. A task is refused once per session at most:
if the verdict changes afterwards, its card is not refused the other way. A cloud card with no reachable repository is
always refused. The recommendation reads the line's words: a leftover to do on the Mac says « au Mac » in its label (#772). A project with no reachable repository (no `depot`, no GitHub `origin`) never gets the cloud reco, in `reco_cloud.py` as in the panel's guard (#614). And when the person launches a task from the fiche on one target while a card of the same task still waits
for Start on the other, the panel withdraws that card (`dismiss_task`) and launches anyway: an old card never holds a
departure back. In the panel, the task's fiche carries a Local | Cloud switch set on the recommendation,
then « Lancer »: on a cloud choice the panel itself posts the cloud card (the same brief as `brief_cloud.py`, twins
tested, #510) and takes nothing yet: one take, at departure, everywhere (#510, C4): when its branch appears on origin
or the app says the person started it, the panel takes the line (`qui:`, `branche:` `feat/<slug>`, `lieu:cloud`,
moved to « En cours ») and pushes `main`; nothing reaches you, and you follow it by its PR (`cloud-suivre.md`). A cloud launch
counts in your places like a Mac one, but never waits for the Mac's load (#510, C2). A local card launched from the panel ends
with « Cible : en local, … » and the recommendation. What changes for Maestro on a cloud launch:

- **Take the line when the person starts the card, never before** (#458): a line taken ahead blocks the panel's ▶,
  and a card left unstarted would leave it held. The app tells Maestro « The user started your suggested background
  task "<titre>" in a separate cloud session »: at once, run `python3 "<skill folder>/scripts/prendre_cloud.py"
  <main folder> "<titre>" <branche>`, with the card's title as the app quotes it and the branch of its brief. It
  writes the panel's take (`takeCloudLine`): `qui:<branche> | branche:<branche> | lieu:cloud`, `ouvert:` and
  `après:-` if missing, the line moved to the bottom of « En cours »; then commit that file alone and push, by the two
  commands it prints. The panel then shows the cloud session from its start, before its PR (#502 and #447 of adBricks,
  started by BBR on 2026-11-11, stayed invisible for want of a line and a PR). The script first gets the task's
  single take (RM-896): a file-less branch `prise/<task>` on origin, shared by the panel, this script and a Mac session,
  that GitHub grants only to the first. Exit 2: someone else holds the task; the message says who, where and since when:
  nothing was written, say it in one line and stop the session that duplicates it. Exit 3: GitHub did not answer, nothing
  is taken: run it again later. A `qui:` naming a session holds the line even without `branche:`; `qui:<person>` does not. The branch alone proves nothing (RM-897): a held take passes again, nothing
  rewritten, only for the same launch, the session that posted the card (its `CLAUDE_CODE_SESSION_ID`), in the same
  place: most often the panel took it first (#474). Anyone else gets exit 2 with the whole `--reprendre` command,
  also a relay Maestro or a resumed task (RM-443): run it only when the take is yours or its session is stopped. The app tells you only at your next wake-up, so the brief makes the session
  push its branch in its first minute, and the panel, which saw your cloud card pass its `start_session` hook,
  watches that branch on origin (once a minute at most, while a card waits) and takes the line itself the same way;
  your take at the app's message stays the safety net. The VM gets
  a `claude/…` branch from the app; the brief makes it switch to the line's branch. A card the person switched to the
  Mac at Start is a Mac session: it takes its own line, by the same script with `--mac`.
- **After a crash** (RM-896): `prendre_cloud.py <main folder> <id> --etat` says who holds the task and whether work exists
  (files on its branch, uncommitted worktree, PR). Work exists: resume on the same branch, `prendre_cloud.py <main folder>
  <id> <branche> --reprendre <prise>` (`--mac` for a Mac session). Nothing: `--liberer <prise>`, then the task is free
  again. No git in the folder, or the code lives in the repo named by `depot`: unpushed work cannot be seen, the state says
  so, only the session that holds the take can release it, and `--reprendre` is the way out. `<prise>` is the commit `--etat` shows: if someone moved first, the gesture is refused. A take never expires on its
  own, and `tasks.py write` removes it when the line closes: never push or delete `prise/…` by hand.
- **Your branch is moved for you** (#426, RM-443): a cloud session starts from the branch of the session that posts
  its card. Just before the card, the plugin brings that branch up to `origin/main` on GitHub (never forced, the local
  branch and files untouched) when it carries no commit of its own. When it does, it stays where it is, and pushing is
  still yours: `git push -u origin <your branch>` before the card, or the card is refused with the reason (a VM would
  die at start on « The requested branch or commit was not found »).
- **Post the card** with `start_session`, `target: "cloud"`, the `titre` of `reco_cloud.py --carte`, and as its
  prompt the output of `python3 "<skill folder>/scripts/brief_cloud.py" <main folder> <id> --branche <branche>`
  (the `branche` of `--carte`), unchanged: on a line not taken yet, it quotes the line as the take will write it, and
  writes nothing. A line already taken (`branche:`) keeps its branch: `--branche` must repeat it, or be left out.
  A task taken then stopped (its branch is pushed, no session carries it) restarts on that branch: add `--reprise`,
  which also accepts a line without `lieu:cloud`; `reco_cloud.py --carte` names the held branch, and the panel's hook
  refuses the card while an open session carries the task, while its cloud PR moved less than 15 minutes ago, or when
  the branch is not on GitHub (RM-443).
  The brief is unchanged otherwise: it opens on the three mission
  lines and points to `docs/session-cloud.md`. No Maestro clause, no tree context: none of the plugin's rules reach
  the VM. The brief carries the person's session settings for the project instead (#449: one line of yes / no
  values, read from `~/.claude/reglages-session.json`; their rules for the VM are in `docs/session-cloud.md`,
  section « La méthode et les réglages »). A document the line cites that GitHub lacks, or holds older than the Mac, goes
  in at the end of the brief, bounded (RM-870); `brief_cloud.py` names it on stderr: repeat it with the card in a few words. A card refused because no cloud target is on screen (`not_on_screen`) is posted again with the person at
  the screen; launching keeps their click on Start.
