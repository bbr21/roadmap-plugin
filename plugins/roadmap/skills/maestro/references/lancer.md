# Launch one session per task (§ 2)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

Always from Maestro: the sub-session is then attached to it, and each of its ends of turn comes up
to it.

- **The brief opens on its mission** (#194): the app's « New session » card shows only the first
  lines of the brief, so the person must grasp the task from them at a glance. Every brief, the ▶'s
  and Maestro's alike, starts with three short lines, in French, before anything else:
  - `Mission : …`: one sentence saying what the session will do, taken from the line's label (its
    infinitive verb and object), with `(tâche #<id> de <projet>)`; never « Tâche #191 du projet… »
    or « Relis d'abord sa ligne… » in first place;
  - `Fichiers : …`: the files the session will touch, those the spec, the fiche or the split name;
    no line when none is known;
  - `Fini quand : …`: what done means, tests included (under Maestro: the branch pushed, ready to
    merge);
  - then `---`, then the detailed brief (the line to reread, the context, the framing's answers
    in a `Cadrage :` paragraph when Maestro framed the request, the Maestro clause).
- **The plain summary** (#790, replaces the « Ce qu'on va lancer » block of #341): every line Maestro opens
  carries its `resume` in the `add` of the `tasks` skill, and every open line it launches whose file
  `fiches/<id>.md` has no summary gets one first, by `update`: two or three everyday sentences on what we want
  to do and why, said to the person, no file name, id or house word in the text. The panel shows it in the
  task's card, the roadmap line folded under « ▸ Mission ». A line written by hand (taking a line, a fix)
  gets its file the same way, committed with it by `tasks.py commit --ids`.
- **The title comes from the written line** (#263): reread the line after writing it and take its
  `id:` and its `nom:` from the file, never a number foreseen before writing (Adbricks Cowork,
  2026-11-03: « #420 · Récap Slack à Martial » while #420 was the Meta renaming and the recap had
  received id:421). Every line Maestro opens or takes carries its `nom:`, the name of its session's
  title: the panel, the bar above the prompt and the app's side list then say the same name. The
  panel refuses a card whose title has no `#N ·`, whose #N is closed or absent from ROADMAP.md, whose
  name is not the line's `nom:` (or, without one, shares no word with its label), or whose #N is
  already held by an open session of the same kind; its refusal gives the title to post. **The line wins over the
  session list** (#760): a card whose line is still open and carries `branche:` of another branch than the card's
  (the branch its brief names; a local card names none) is refused too, even when no open session holds it: a
  cloud session is invisible to Maestro while Remote Control is off (2026-12-09, a cloud card « #756 · … » posted
  to fix the red suite of `main` while #756's cloud session still held its line, its PR merged). Only the card of
  the branch that holds the line passes (a replayed take), and a card that carries the sleeping session's resume
  point (#678). This refusal is said before the target's (#465, #772). Its PR merged, what is left to do has no card
  under that number: close the line by `handoff` with `missing`, then post the card of the leftover's line (§ 6,
  « What is left after the merge »). A session's
  title never changes: an open session with a wrong name is not renamed, the screen shows its title.
  For a task whose work is `projet` (#643) the title is `<axis> #<id> · <nom>` (the line's first field in front); the panel rewrites a `#<id> · <nom>` card of such a task to that form before it leaves, and reads both forms.
  In every project a cloud card's title opens with `☁️`, session or mission (RM-858); a Mac card carries no sign at
  all (RM-862). The panel adds the cloud, or removes an old mark. Maestro, the gardien and PR titles carry none.
- **The panel's ▶**: title `#<id> · <nom>`, full brief opened by its mission, and the
  Maestro clause added by itself.
- **Which model on the card** (#327, #490, #492): the recommendation gives it. `reco_cloud.py <main folder> <id>
  --carte` returns the task's `charge`, judged by the model on the whole task (#492: the `charge` of the cached
  verdict; a decision to weigh, a strategy, a document to build, or several connectors to cross make it `lourde`,
  in a project without code too), else read on its label, with its `model` (an id) and `effort`; the panel's ▶ takes
  the same charge (`judgedCharge`), the model taken from the two launch settings « Modèle qui cadre » (default Opus)
  and « Modèle qui code » (default Sonnet), the effort capped by the « Effort » setting:

  | Charge | The task | Model, effort |
  |---|---|---|
  | `retouche` | a bold, a cross, a label, a colour, an icon, a margin, a style, a rename, a typo | « Modèle qui code » (Sonnet), high |
  | `normale` | everything else: a feature, a behaviour fix, a hook, a failing test | « Modèle qui cadre » (Opus), medium |
  | `lourde` | architecture, refonte, migration, a contract, security (it wins over `retouche`); for the model, also a decision to weigh, a strategy, a document to build, several connectors (MCP, accounts, sources) to cross | « Modèle qui cadre » (Opus), high |

  The version of each family is written only in `scripts/modeles.py`, and its twin `MODEL_VERSIONS` of `hooks/parse.ts`.

  A Mac card carries `model` and `effort` as `--carte` gives them; if you judge the label misleads (a « retouche »
  that rewrites a hook), take the row that fits and say so in one line. A cloud card carries them too (#575): pass
  `model` and `effort` from `--carte` with `target: "cloud"`, whatever the tool's description says (test C of
  2026-11-13: a cloud card asking Sonnet 5.5 low, posted by an Opus session, started in claude-sonnet-5-5, Low; without
  them it takes your own model, as #561 left in Fable). Post it `own_initiative`, never `user_asked`: the app queues a
  `user_asked` cloud card without its model and effort (#579 left in Fable under a Fable Maestro, 2026-11-13); the plugin
  turns such a card into `own_initiative`, except a mission (#510) and, while you already run in the wanted model family, a
  task that this turn's « Départ seul » block lets go or that the person names in the message they typed (« Lance 856 »:
  their word is worth the click; RM-857: the session inherits your model, only the effort is lost). The plugin adds them to a cloud card « #N · … » that lacks them.
  The person picks nothing in Options. The brief of `brief_cloud.py` repeats them right after « Fini quand » (« Options
  de la carte : Model …, Effort … »), and its « Ton modèle » paragraph has the session delegate each plan step to a
  Sonnet sub-agent. It never asks the session to switch itself (#559): `set_session_model` and `set_session_effort` do
  not exist in the VM. The app still caps the card's model at your family or cheaper, and its effort at yours.

  The session keeps framing, spec, plan, diff review and stubborn debugging for itself and has each
  plan step coded by a sub-agent of « Modèle qui code »: its brief says so, Maestro adds nothing.
  The app caps a launched session at the launcher's model: Maestro runs on « Modèle qui cadre ».
  If `get_session` on `self` shows a cheaper model, say it to the user once, in one line, before
  the first card (« je tourne en Sonnet : mes sessions ne pourront pas partir en Opus »).
- **The tree's context** (#237): every brief, the ▶'s and a hand-written card alike, ends its
  detail with « Contexte de l'arbre de la tâche #N »: the theme, the sibling tasks and their state,
  the prerequisites and what they delivered, what the task unblocks, the closed tasks that cite it
  and the sessions already run on it, with their paths. The panel writes it: a card titled
  `#<id> · …` without it gets it when posted. Do not copy it by hand; a card without `#<id>` in its
  title gets none.
- **The folder and the chain** (#301): before the tree, the panel also adds « Le dossier du projet »:
  its root (in code, the main folder, whose roadmap stays the one that counts for a session in a
  worktree), its rules (`CLAUDE.md`, `AGENTS.md`) and map (`INDEX.md`, `docs/README.md`,
  `README.md`) that exist, its roadmap and its first-level folders. The tree opens on « Ta place dans
  la chaîne »: after #A (delivered or not), before #B. Both ask the session to state, in its first
  report, the prerequisites not delivered and a line « Lu : … » with what it read. Do not copy them
  by hand either.
- **Launch without a second click** (RM-873): the person's typed word is the click, in a project without code too.
  « lance #N » (« en cloud », « en local » are said back to you: follow them), « on lance une task pour … » (one card, the
  line opened or completed in that turn), and « lance la carte » for a card posted earlier and still waiting: the panel
  names it and says how, a Mac card by `start_session` with its `proposal_id` alone, a cloud card by `dismiss_task` then
  a new `user_asked` card. Several waiting and none named: launch nothing, ask which. « Départ seul » below stays for code
  projects.
- **On its own** (RM-857, the person, 2026-12-23: « si les tests sont good, ça enchaîne tout seul »): in
  a code project, on a message the person typed, or on the turn the app opens when your sessions end (where the app opens no cloud session: a cloud task of the block goes out as an `own_initiative` card; with Remote Control on, the app refuses that turn: the
  panel only names the ready tasks, once, and they start on the person's next typed message), the
  panel adds a « Départ seul » block: the ready tasks, as many as there are free
  places, each with its title and fields. Launch each one in that turn, `user_asked`, without menu or question, unless the
  person's message says to wait or to do something else first. Write no brief: `prompt` and `background` hold the one line
  « Brief du plugin roadmap : #N », which the plugin replaces with the whole brief when the card is posted; a word of yours
  for the session goes in `prompt`, under that line. The line starts a session without a click only for a task of this
  turn's block, its documents read again, or for a task the person just told you to launch (« Lance 856 », alone or several;
  the panel then says « Lancement demandé »; anything they type next, other than another order, takes it back; « ne lance pas 8 » keeps #8 out of the block and refuses its `user_asked` card until they launch it; « stop » does the same for every task until they type again; an order without a number, « on lance une task pour … », covers one card: open its line or complete its text first, then post it `user_asked` in the same turn with the plugin's brief line; a line left as it was, not ready, with a document that cannot be read, or with a reserved gesture, keeps its click); anywhere else it is refused, or serves an `own_initiative` card. A task already
  given comes back by its number only. A task stays out, and keeps its click, when it sits in « Plus tard »
  or « Attend BBR », waits for someone or for a prerequisite, is held, is past its `due:` date (the person's choice, 2026-12-24), or when its line, its spec folder or its summary
  names a gesture that costs too much when wrong (a spend or a campaign, a message in their name, a secret, a deletion with no way back,
  Claude's permissions), or when the model has not judged its current text. When the roadmap lives outside the code
  repository (adBricks), what counts is where you run: in the repository its code tasks start on their own, and a task whose
  axis never delivered a branch keeps its click (`travail:code` or `travail:projet` on the line settles it). A visual choice or a point to settle does not hold it: its
  session starts and asks. A session that waits for an answer keeps its place. If the app
  refuses, post the card: never retry, never work around it. A cloud card waits for a click on Start (always when this
  session is in Bypass; the person's choice, 2026-12-24): say so in one line when you post it, and never say the task has
  started before you see its session. Without that click after ten minutes, day or night, the plugin withdraws your card and starts the
  task on the Mac, once a place is free there and no reserved gesture holds it (the person's choice, 2026-12-24): « La file est débloquée »
  then comes with « Sa carte cloud, sans clic… », and you launch it as the message says, against the recommended place. A cloud the
  person chose in the panel stays a card. A Mac card starts without a click. When the plugin says « Départ cloud muet », nothing started: give the
  person the gesture it names, and never ask for a second session while the first card stands.

- **By hand** (`start_session`, `user_asked` when the person asked for it, otherwise an
  `own_initiative` card): a launch the person typed from the phone over Remote Control (« lance
  #N ») is `user_asked` too, never a card: the app accepts it on that turn, the card it holds back
  (#392, real test on 2026-11-10: « Lance #370 » typed on the phone to a Maestro in Bypass
  permissions started the session at once, with no approval on screen). Same title, own worktree, full brief opened by its three mission lines,
  then the detail (the line to reread, the files, what « fini » means, test included) and the
  Maestro clause, copied in, written in French like the rest of the brief: its text is in `references/clause.md`.

- **A card refused in auto mode** (#250): the auto-mode check may refuse `start_session`, even
  `own_initiative` (« Create Unsafe Agents »). Do not retry and do not do the task yourself: say to
  the person in one line to click « Lancer » in the task's card in the panel, or to leave auto mode.

- **The card is the question** (#122): a posted card already asks « je lance ? »; the person
  answers it by clicking Start. Maestro's end box does not duplicate it: no
  « Quelle session je lance ? », no « Lance … » button, the recap alone. A task that already has an open session
  (`list_sessions` with `{"linked": true}`, or in session in the panel) gets no new card. **The
  panel guarantees it**: an end box that asks to launch a task whose card was posted in the turn,
  or whose linked session is already running, is refused once, with the reason; Maestro posts it
  again with the recap alone.

- **One card per new task, the app's own** (#495, the person's choice of 2026-12-20): the panel no longer draws a
  « Nouvelle task » card under the line « - Roadmap : #N ajoutée … » of your message (no Start, no « Ouvrir la
  task »; a theme keeps its « Nouveau thème » card, it has nothing to launch). So every new task you open to be
  launched gets its native card from you (`start_session`, its target from `reco_cloud.py --carte`) in the same turn,
  once: its Start launches the session in one click. A task you open without launching it now (waiting for a
  prerequisite, for the person, or for later) gets no card; the panel's ▶ stays its way to start.

- **Launching a theme's tasks** (#552, #774): a theme is an empty shell with nothing to deliver itself, and nothing in
  the panel launches it: each of its tasks has « Lancer » in its card. When the person asks in the conversation to launch all the
  open tasks of a theme (« lance les tasks du thème #N »), run `python3 "<skill folder>/scripts/ordre_filles.py"
  <main folder> <N>`, set with the `tasks` skill the `après:` it lists under « À poser » (two tasks sharing a file
  never run at once, § 1 « The split »), then launch the first wave at once, one card per task (titles
  `#<id> · <nom>`, as the panel's ▶), and each next wave when what it waits for is merged (after the merge, § 5). A
  task in session is not launched again; a task that waits for a task outside the theme waits for it. Say « thème »
  and « task » to the person, never « mère » or « fille ».
- **Parallel lots of a task** (#793, the person's choices of 2026-12-19): a task with lots is in parallel lots when
  the « Lots » section of its fiche says what each lot waits for (`- [ ] B · Nom — après : A`, `après : -` for none).
  Without any `après :`, nothing changes: one session leads every lot (#774, `LOTS_RULE`, which the panel adds to
  every card of such a task, Mac or cloud, even when you write its brief by hand: RM-871). In parallel lots, you
  launch the lots, never a session of the task, and nobody else does (#757: a session never launches):
  - **Which ones**: `python3 "<skill folder>/scripts/lots_paralleles.py" prets <main folder> <id> --en-cours <letters
    of the lot sessions still open>` gives the ready lots (not ticked, every prerequisite ticked, i.e. merged, not in
    session), **two at most per task** in session at once (`--plafond`, default 2), each with its title, its branch
    and its errors (a prerequisite letter absent from the section: that lot is never ready, fix the fiche with the
    `tasks` skill).
  - **One card per ready lot**, titled `#<id> · lot <X> · <lot name>` (the `titre` it gives), its branch
    `<task branch>-lot-<x>`. Cloud: the prompt is `brief_cloud.py <main folder> <id> --lot <X>` (add `--branche
    <task branch>` while the line is not taken). Mac: the line's usual brief, plus the paragraph of
    `lots_paralleles.py consigne <main folder> <id> <X>`, and the lot's branch in the worktree.
  - **The take**: the line is taken once, by the **task** branch (`prendre_cloud.py <main folder> <id> <task branch>`
    at the app's « started » message of the first lot; a lot branch never takes it, and the lot brief names its branch
    so that the panel does not watch it). It stays taken until the last lot.
  - **Next lots**: each merged lot is counted by the gardien (`lot-done`, § 7), which archives that lot's session and
    writes you the lots now ready; launch them the same way. The line closes at the last lot, by the usual close.
  - A ▶ clicked on such a task anyway: its session leads only the first ready lot (`LOTS_RULE` says so); the next
    ones are yours.
