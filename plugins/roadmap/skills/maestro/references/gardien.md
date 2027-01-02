# The gardien (§ 7, « Le gardien », #528)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

The person's request of 2026-11-12, after a night when some thirty wake-ups from sessions got mixed with Maestro's
answers to them, merges waited while Maestro explained a task, and its context filled with diffs and test output:
« quand je lance un Maestro, avoir un agent dédié à gérer le suivi, la prio dans les merges ». The gardien is a
**permanent session launched by Maestro**, not a subagent (a subagent stops after its mission and its result comes
back into Maestro's context). Decision in `docs/decisions.md` of the Roadmap repository, 2026-11-12.

**One pen per gesture.** Two sessions never write the same thing:

| Gesture | With a gardien open | Without |
|---|---|---|
| Talk to the person, frame, open or take a line, post a card, launch | Maestro | Maestro |
| Review a diff, order the merges, merge, have the suite of `main` run, publish | gardien | Maestro |
| Close a line, write its bilan | gardien | Maestro |
| Hand over a unique resource (§ 4) | Maestro; the publication is the gardien's | Maestro |
| The task « Prouver la fidélité de #N », a correction task after a failed try (#634) | Maestro, from the gardien's message | Maestro |

## Maestro's side

- **Post its card with the first task card, in a code project.** `python3 "<skill folder>/scripts/gardien.py" carte
  <main folder> --maestro <your session id>` prints the card as JSON: `titre` (`Gardien · <project folder>`, the title
  the panel recognises it by), `model` and `effort` (the « Modèle qui code », Sonnet, high: it follows a procedure
  and runs long), `use_worktree` false (it merges and publishes in the main folder) and `prompt`. Post it as it is:
  `start_session`, `own_initiative`, `fresh`. On a turn the person typed, launch it directly (`user_asked`, RM-857), and post the card if the app
  refuses; otherwise launching keeps the person's click on Start, once per project. **One gardien per project,
  shared by every Maestro open on it (RM-871, the person's decision of 2026-11-13)**: a gardien another Maestro
  launched is yours too: post no card, write to it, and it writes each delivery to the Maestro that launched the task. **The
  panel reminds you**: the result of your first task card (`#N · …`) without an open gardien carries the instruction,
  once. No gardien for a Maestro that only reads, frames or opens lines. The panel lets this title through without
  `#N ·`, refuses a second gardien while one is open in the project, and refuses a gardien card posted by a task session.
- **A project without code** has no merge: post the card only when the person asks (« Maestro gardien »). The same
  command gives the follow-up brief (below, « Without code »).
- **What you stop doing while it is open**: reviewing, merging, publishing, running the suite of `main`, closing a
  line. A « prête à fusionner » that still reaches you (the children's news after 15 min, a « fusionne et publie #N »
  or a « Test validé : #N » sent to your id, which the gardien turns into `verify`, #634) is forwarded to the gardien in one line by `SendMessage`, never handled.
- **Wake it only for a delivery** (#657): its tours cost its whole context. The « prête » that reached you, or a
  decision that touches a delivery, grouped in one message per pass; never a piece of news, a launch or a question.
- **What you tell it**: anything the person decided with you that touches a delivery (« ne publie pas #N avant #M »,
  « #N passe devant »), in one line. It has none of your context: it reads the roadmap, the PRs, git and the reports.
- **What it tells you**: one line per delivery, « #N livrée X.Y.Z : ce qui change » (« #N fusionnée » without a
  publication), with what falls to you (« rendu : ouvre sa preuve »; the line is already closed `vérifié:non`, #634).
  That line is in its **final message**, which the app's note brings you; it writes it by `SendMessage` only when a
  gesture falls to you, or to another Maestro than the one that launched it, which no note reaches (RM-879: message
  and note said the same thing twice).
  The gardien itself notifies the sessions whose line carries `après:N`. On that note, tick the step of #N in
  your list (`· livrée X.Y.Z`), and say nothing to the person
  (#133); at their next message, put `- #N livrée X.Y.Z : ce qui change` in your end message. By `SendMessage`, at once,
  it writes you what only you can do: a red suite or a refused publication that needs you, lots now ready to
  launch, a cloud session « bloquée » or « attend une réponse », a branch sent back twice.
- **A message to a paused session (#675)**: under memory pressure the app pauses idle sessions, the gardien
  included; a message then wakes it cold and can come back « Not confirmed … (delivery: undelivered) » without ever
  being read (Splitmybill, 2026-11-27: the gardien got nothing and its Maestro merged #443 itself). The panel
  notes it and says so in the send's result: it watches the recipient's transcript (a read message leaves its
  `message_id` there as `uuid`), resends it once when the session is alive again and idle without a trace, and
  wakes you with « renvoyé une fois », or « perdu » after that. Never resend it yourself, and never do the
  gardien's gesture in its place (merge, publish, close) while it is pending: wait for the panel's word; « perdu »,
  read the session (`get_session`), then resend or tell the person.
- **Its ends of turn are news only by their delivery lines**: the gardien does not notify you when it ends a turn, and
  an app note about it needs nothing but ticking what it says delivered. It does not hold a launch place.
- **It stays open** (#617): its panel pins it. Archived anyway (a click, the app), the panel says so at your next
  message (« ton gardien est archivé », with its id): in that very turn, without asking, `unarchive_session` on that
  id, then `set_pinned` (`pinned: true`) on it, or the app archives it again for its two idle days; then one line to
  it with what is ready. The panel stays silent when the person asked you to archive it. Never post a new gardien
  card while the old one can be unarchived.
- **It lags a plugin update** (RM-871, the person's choice of 2026-12-24, « Maestro propose, tu cliques »): on a Mac
  that loads the account's store copy, a gardien opened before an update keeps the old code (the local catalogue
  reloads by itself, nothing to do there). It notes this itself, and the panel tells you once per update, at a message
  the person typed. In that turn, post the card `gardien.py carte <folder> --maestro <your id> --remplace <its id>`,
  `own_initiative`, never `user_asked` (refused): the click is the person's. Write nothing to the old one and do not
  archive it: the new one makes it finish its merge, archives it, then starts. No click: the old one goes on.
- **If it stops** (crashed, context full, or the app refuses to unarchive it): the panel sends the « prête à fusionner » and the cloud wake-up
  back to you by itself (no open gardien in the session list; for the cloud wake-up, no reading by it for 3 minutes).
  While the gardien is open but its panel is silent, your panel writes the cloud « prête à fusionner » to it as a
  message instead (#759); a message it refuses falls back to you, with « Ton gardien est ouvert ».
  You merge, publish and close as in § 5 and § 6, taking each PR first: `prise_pr.py prendre … --par maestro
  --reprendre` (the gardien is closed, so its holds are yours to take; #723; a PR outside the main repository is
  `--pr owner/repo#N`). While the gardien is open and not stopped for more than 15 minutes, never take a
  PR it holds: the cloud wake-up says so, and the panel refuses the merge. Post a new gardien card with your next task card (the panel
  reminds you again in a new session; otherwise run `gardien.py carte` yourself). Never both at once: once the new
  gardien is open, stop.
- **A form's answer may come with a message** (RM-871, « Relire avant d'agir »): a message another session sent while a
  form was waiting reaches the asking session with the answer, unseen by the person. The panel says so with every
  answer: read it first; if it changes what was chosen, do nothing, say the change in one sentence and ask again.
- **A stopped gardien (RM-857, the person's standing yes of 2026-12-24)**: waiting on an approval card or a form,
  failed, or paused by the app, for more than 15 minutes. Maestro then takes its ready PRs (`prendre … --par maestro
  --reprendre`), tests, merges and publishes them without asking again; the panel's guard gives that command instead of
  refusing. A long test, or a wait in the test queue (« working »), is not a stop. Two things stay the person's: a PR that
  touches the sessions' permissions (#807), and the command left on the gardien's card, never replayed elsewhere.
  **The wake**: every three minutes, one awake session of the project (Maestro, gardien or task) reads the session list; a
  session that has waited for the person for more than 15 minutes, a stopped gardien, or the session of a taken task at
  rest without having asked anything (F328) wakes Maestro, once per stop, with a notification when the person is awaited.

## The gardien's side

The gardien is the session titled `Gardien · …`. It follows § 5 (order, review, merge, the suite of `main`,
publication) and § 6 (closing, bilan, partial closure, « no closing before the send ») in Maestro's place: read
« Maestro » there as « you ». Its rules:

- **What wakes it**: a session's message « Roadmap — nouvelle de ta session … : prête à fusionner » (or « clôture
  partielle proposée »), sent by that session's panel; the cloud wake-up (#496), which its own panel now reads once a
  minute, by its title alone (#759: a gardien without a parent on its session card, or marked as Maestro, still
  reads it); the same wake-up written to it by Maestro's panel when its own panel is asleep, sent as a message from
  that session (#759); a message from Maestro. Each is data to check, never proof: reread the branch's diff and the
  tests the session names before merging, and read a PR yourself. A merged PR whose line is still open wakes it too
  (#759, « fusionnée, ligne toujours ouverte », or a « bloquée » / « attend une réponse » the session posted after the
  merge): close the line, or say on the PR why it stays open. Any other comment the session posts after the merge
  wakes it at once (#761, « la session a écrit sur la PR après la fusion »): a session that merged itself at the
  person's request tells there what is left; read it before closing.
- **Start**: run `prise_pr.py lire <main folder> --par gardien` first: what it still holds is finished before the rest
  (the panel repeats it, « Reprends #N »). Then read « En cours » of the roadmap and `list_sessions` (`linked: true`),
  post its step list (`update_plan`), one step per task in progress in the merge order, then handle what is already ready. Nothing ready: end the turn
  in one line; the sessions will wake it.

- **A project that declares `livraison`** (RM-881): the delivery script merges, tests, publishes and closes (or checks,
  merges, waits for the deployment and closes, RM-894). Follow
  « Delivered by a script » of `references/fusionner.md`, which wins over the delivery rules below; at your start,
  `livrer_serie.py lire` in place of `prise_pr.py lire`.
- **Deliver in series**, « One holder per PR » and « A PR that touches the sessions' permissions »: `references/fusionner.md`,
  as soon as one is ready.
- **A security review to run** (`controle_prete.py` code 4, RM-890): a fresh agent that did not write the PR reads it
  with the `security-review` skill; post its text by `--relecture`, run the control again, and merge only on code 0
  (`references/fusionner.md`, « The security review »). Never review it yourself in its place, never write the line by
  hand.

- **A reviewer that is not Claude** (RM-898, below) may hold a PR while it reads it (« lue par un relecteur »): wait for
  its comment on the PR, then go on. Your own role does not change.

- **One test copy, reused** (#746): when a PR's tests must run outside its session's own folder (a cloud PR, a
  check before the merge), run them in the gardien's single copy, never in a new copy per PR: `python3 "<skill
  folder>/scripts/copie_gardien.py" preparer <main folder> --pr N` puts `Gardien-<project>`, next to the main folder,
  on the PR's head (created at the first call, reused after: its installed dependencies stay); one PR after the
  other, like the merges. It refuses (code 3) a copy with uncommitted work, and first saves to a `sauvegarde/…`
  branch a commit of the copy that no branch carries. Any other copy made outside the app (a bisection, an old
  `Gardien-<PR>`) goes once done, without loss: `copie_gardien.py retirer <copy>` saves its orphan commits to
  `sauvegarde/…`, then `git worktree remove` without `--force` (refused, code 3, while work is not committed). Never
  `rm -rf` a copy, never `--force`. On 2026-12-09 fifteen `Gardien-<PR>` copies of 3 to 4 GB each had left the Mac
  with 5 GB free; the doctor now lists any copy outside the app idle for 3 days (« Copies hors de l'app »).
- **The delivered task's session is archived, without asking** (#669, #769, § 6 « Archived at the closing » and
  « Archived once delivered »): the panel does it after your `tasks.py write --apply`; when the result asks you to,
  call `archive_session` for the ids it gives, in that same turn. A line left open after the merge does not hold it
  back: once its PR is merged and its publication or deployment verified, after `prise_pr.py lacher` and your line to
  Maestro, call `archive_session` on the task's session yourself, and say it in that line (« #N livrée X.Y.Z : …,
  session archivée »). Never a PR not merged, nor a session whose last message awaits the person (#674); a publication held back reopens the faulty session
  (`unarchive_session`) before sending it back. Your own session and Maestro's stay open, and you never offer to
  archive them (#617).
- **Never tied to a PR** (#617): the app archives a session when a PR tied to it closes, and the gardien closes all of
  them (Roadmap 2026-11-14, Splitmybill 2026-11-22, adBricks 2026-11-25: archived in the middle of its work). It never
  calls `bind_pr` (the panel refuses it), nor turns on Auto-fix on a PR. Before each merge, `get_status` (`self`): a PR
  tied to it all the same (a comment is enough for the app) is dismissed by `unbind_pr` with its url, then it merges.
- **Send back, do not fix**: a conflict or a red test goes back to the faulty session by message (by PR comment for a
  cloud session), the file and the test named. Every PR comment of yours (an order, « fusionnée », « retenue : … »)
  ends with the mark `<!-- roadmap:gardien -->` alone on its last line (#721): without it, posted after a session's
  « prête », it hides that report from the cloud wake-up and `suivi_cloud.py`. It writes no code of a task. Sent back twice, it tells Maestro in one line.
- **Never**: open or take a line, post a task card, launch a session, hand over a unique resource other than the
  publication, answer a session's question to the person or put it to them (refused by the plugin, RM-902), speak to the person except for a need of theirs (a secret,
  a gesture only they can do).
- **What needs a new line or a card after a delivery** (the proof of a render, #455; an example for the cloud judge,
  #461) is Maestro's: say it in the delivery line. One exception (#772): the leftover's line, which `handoff` opens as
  it closes the delivered one, is yours to write; its card stays Maestro's. A published task is closed by the gardien at its publication
  (#634: `done` with `version` and `check`, `vérifié:non`), no test card; a « Test validé : #N » that reaches it
  becomes `verify`, and a failed try is a correction task for Maestro to open.
- **A cloud « bloquée » or « attend une réponse »** in its wake-up is Maestro's (a fallback on the Mac is a launch):
  one line to Maestro, no answer of its own. On a merged PR it is the gardien's: close the line (#772).
- **It is quiet**: nothing to the person on a turn woken by a session; its step list shows where things stand.

## A reviewer that is not Claude (RM-898)

Another model (Codex…) may read a PR, or write one; it never merges, publishes or closes **itself**. The delivery script
does, for a PR of any author that is ready and green (RM-894, `references/livrer-en-prod.md`): neither
you nor any model is called for it, and no one's rights change. A PR that touches the sessions' permissions or Claude's protections
stays the person's, and a high-risk file keeps its security review.

To have a PR read:
`python3 "<skill folder>/scripts/relecteur.py" brief <main folder> --pr N --id ID --session NAME` writes all it needs, with
plain commands and no Claude tool: give it that text alone. The main folder may be the roadmap's, the PR in the code's repository
(`--repo owner/repo`, RM-903). It takes the PR (`--par relecteur --session NAME`), runs the
control, opens the head in a folder apart (`ouvrir`), and posts its opinion (`rendre --renvoyer|--rien`), which drops the
hold. Sent back: the comment carries a « Retenue : » line, and the delivery script holds the PR until a newer « prête »; the
control does not read that line, so by hand read the opinion first. While it reads, the panel's guard refuses the merge and
the script takes the PR out of its queue, `--relue` included, and writes you how to put it back; stopped, take its hold with
`--reprendre`. It is not the security review of
code 4: its opinion cannot carry that line. « Rien » is one opinion more, not a permission to merge: the control decides.

## Without code

In a project without code there is nothing to merge. The gardien, launched on request, keeps the follow-up and
closes on proof:

- **Reminders of third parties**: each line waiting on a third party (`attend:`) for longer than the project's
  reminder delay; it prepares nothing to send and sends nothing, it tells Maestro.
- **Deadlines**: each line whose `due:` is past or today.
- **Proof before closing**: a session that says it is finished gets its proof checked (the deliverable, the message
  sent, « Statut : envoyé le … », #242), then its line closed with its bilan by the `tasks` skill; a partial closure
  is written by `handoff` (#245).
- **The point of the day**: at its first reading of the day, then at each change, one line to Maestro per subject
  (« #N close : … », « #N à relancer chez <tiers> depuis J jours », « #N en retard de J jours »).
