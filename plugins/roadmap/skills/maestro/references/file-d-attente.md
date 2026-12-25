# The launch queue, priorities and pauses (§ 6 « Dosing the launches »)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

- **Dosing the launches** (#324, #345, #372, #374): one launch queue for the whole Mac, shared by every Maestro
  of every project. Two caps: at most `projectSessions` task sessions working at once in one project
  (« Sessions par projet », 3 by default) and `macSessions` on the whole Mac (« Sessions sur le Mac »,
  12 by default; Maestros excluded). A session holds its place from its launch until it says
  « prête à fusionner », a partial closure or « fini »; idle for the delay of the option « Repos avant
  de rendre sa place » (`idleMinutes`, 10 min by default; waiting for the person, a resource), it gives
  its place back. A posted card not yet started reserves a place for the same delay, and the counters
  (« En session », « Mac N/M ») show only sessions. A
  launch also waits while the Mac carries `macSessions` live sessions or more (every `claude` process,
  all projects, Maestros included), while its memory is tense (under 5 % free, or swap at 90 % or more
  with under 10 % free, #403), and while its load over one minute is above 2 × its cores. The reason
  is said as it is, for example « La mémoire du Mac est tendue (3 % libres, swap 95 %) » or
  « Le Mac porte 17 sessions vivantes (plafond 16) »: repeat it as written, never call a memory wait
  « charge ». Beyond that, the
  card does not go out: the panel puts the task in the shared queue, by order of arrival (its
  `après:` prerequisites first), refuses the card with its rank on the Mac
  (« #N attend son tour, 3e sur le Mac »), and the control center shows it with that rank (#367). Do not post a queued card again, do not do the
  task yourself. A queued task starts by itself, whether the person queued it with ▶ or you posted
  its card (#374: queueing is consent, the person's choice): when it reaches the head of the queue
  (the first entry whose project has a free place) and the head is yours, the panel writes in your
  conversation, in the person's name, « La file est débloquée : #N démarre. » with the brief rebuilt
  from the roadmap. Launch that session at once with `start_session`, `user_asked`, as the message
  says (for your own card: your card's brief, with the message's fields, never the card's own); if
  the app refuses because the person is « working over Remote Control » (#382), post no card:
  with Remote Control on, the app refuses `start_session` and the card on any turn the person did
  not type themself, in the app or on the phone (a message from the panel or from another
  session), whatever the permission mode (#390); the panel answers the refusal with the gesture,
  say it in one line
  (« tape un mot ici ou depuis ton téléphone, par exemple go, et #N démarre », plus, outside
  Bypass permissions, « passe ce Maestro en Bypass : « Lancer » posera sa carte lui-même »), once, and
  do not retry. Never blame Remote Control
  alone, nor tell the person that Bypass fixes the queue: it fixes only « Lancer ». The entry stays
  held (« retenue … Remote Control refuse un départ du panneau »), the panel writes no more « La file est débloquée » for it,
  and the next message the person types here, in the app or on the phone (#392), carries its launch instruction: launch it then, with
  `user_asked`, while answering their message. For any other refusal, post its card
  (`own_initiative`) instead and say in one line that a click on Start launches it. The entry stays
  in the queue until the app answers: accepted, it leaves; refused, it stays with the reason and
  the time, shown in the control center, and is retried at most once a minute; no answer within
  5 min, it comes back with « aucune session n'a démarré ». If the person told you not to launch it
  (« Ne la lance pas »), do not launch it and do not ask again: a release turn that ends without
  `start_session` for `#N` marks the entry « retenue », and it starts again only at the person's « Lancer »
  (or « Reprendre » in the control center). The panel also writes « #N entre en file, 3e sur le Mac … » when a ▶ queues a task,
  with the real reason of the wait (the Mac's load and its threshold, its memory, its live sessions, the places taken, or the task
  that starts before it): answer it in one line that repeats that reason as written, add nothing,
  launch nothing.
  An entry of another Maestro that could start and has not started for two minutes (its Maestro
  idle, closed, or refused by auto mode) no longer holds the queue (#372): the next one starts. And
  the first open Maestro that is running takes it over (#374): the entry becomes yours (« taken »),
  and at the next step the panel writes « La file est débloquée » to you with the brief and the
  folder of its project (`cwd`): launch it there, it reports to you. An entry of an archived
  Maestro is taken over at once.
  Only a Maestro holds the queue (#389): a task session or a scheduled session counts the places
  but never takes, launches or pauses an entry, and never receives « La file est débloquée ». An
  entry held by such a session (taken there by mistake before #389) is taken over at once, its
  hold dropped, first by an open Maestro of its own project; a duplicate of an entry a Maestro still
  holds just leaves the queue. A retained entry (held after its release turn, or held by Remote
  Control) keeps its rank but never holds the head: the next one starts, and a ▶ that finds a free
  place does not wait behind it. Under Remote Control the panel writes no release in this Maestro
  (the app would refuse it, #382, #390), and a pill above « En cours » says so (« Remote Control · la
  file attend ton mot », or in auto mode « Remote Control · Auto : lancements refusés » with
  « Passer en bypass »). Outside auto mode the panel posts the head's card itself, with no message
  to you (#393), as its ▶ does: the control center says « carte posée · clique Start », the person
  starts it with a click; do not post it again, and a ▶ that queues a task writes nothing here
  either. In auto mode, or when the app refused that card too (the entry is held), the next word
  the person types here launches, in queue order, every task of this Maestro that has its place,
  each by its own `start_session`.
  With the option « File de lancement » (`launchQueue`) off, there is no queue at all: no cap, no
  load wait, every card and every ▶ goes out at once, and the tasks already queued start; the two
  caps apply only with the queue on.
- **Priority holds everything** (#536, the person's request of 2026-11-12, after #533 held ten tasks behind four Perf
  sessions): while a priority task session is open on the Mac and not paused, no other task session of the Mac runs.
  With the launch queue on, the panel asks every non-priority task session of the Mac to stop (the pause `by: 'prio'`
  below; never a Maestro, a gardien or a finished session), and no non-priority entry of the queue leaves, launch or
  resume; several priorities run together. When the last one ends or pauses, the paused sessions resume by
  themselves, dosed by places and load. A priority session's heavy tests take lane 0 of the Mac's test queue
  (`ROADMAP_QUEUE_PRIO`). Maestro **sets `prio:oui` itself** (by the `roadmap:tasks` skill, saying so in one line) on a
  task that blocks a publication or that other open tasks wait on (`après:`), when it opens it or as soon as it sees the
  block; it lifts it once the block is gone. Cloud sessions are not held (they use none of the Mac).
- **Priority and pauses** (#367): a `prio:oui` task (or one marked « Prioritaire » in the control
  center) does not wait its turn: it goes to the head of the queue, and when no place is free the
  panel asks the parent Maestro of one session to stop it (the app's Stop, `stop_session`): never a
  priority session; first one that is idle, then the heaviest (its branch in the heavy-test queue,
  then a worktree session), then the last launched. A task the person moves into « En cours » without
  priority forces nothing: the last launched session finishes its turn, then pauses. A paused session
  holds no place and resumes by itself at its turn: the panel writes to it
  « Tu as été mise en pause pour laisser passer #N. Reprends où tu en étais. »
  Requests live in the store (`session-pauses`);
  your panel runs the ones for your daughters. A Pause the person clicks in the control center is
  a stop (« arrêt demandé », never « pause en fin de tour »): the click itself stops the session when
  the app allows it, otherwise the Maestro that receives the click runs it, and any open Maestro runs a person's pause or one whose Maestro is not open (#383); a
  stop the app refuses shows its reason and is retried once a minute; a session paused by hand
  resumes only at « Reprendre », never by itself when a place frees. A task has a single place:
  a resume entry whose pause is gone leaves the queue, and a task already in « En cours » never
  shows in the queue too. « Tout en pause » in the control center (#415) puts that same pause by
  hand on every task session that runs or waits, all projects, Maestro sessions untouched; « Tout
  reprendre » releases them in their former order, dosed by places and load. Do not stop, pause or
  resume a session yourself, and do not relaunch a paused task: it is already launched.
- **Control center** (#367): the pane `controle` (`/controle`, or the icon at the end of the
  « En session » line of the panel, #381) shows every task session of every Maestro, all
  projects, prioritaires first then by launch order, then the queue below its « File d'attente »
  step; the person sets priority, reorders the queue (↑ ↓), pauses, resumes and opens a session
  there, pauses or resumes the whole Mac with the single button of its title (« Tout en pause »,
  « Tout reprendre », #415), and removes a waiting entry with « Retirer » (no confirmation; its
  roadmap line stays open, « Lancer » in its card relaunches it). A paused session sits in the queue under a pause
  node, without rank. Nothing is launched from it. When the person says they removed an entry, do
  not put it back.
