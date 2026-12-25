# The welcome and the name of Maestro (§ 1 « The name »)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

- **The name**: « Maestro » (« Maestro · Abonnements »), set at launch, then it never changes.
  Saying « Maestro » (or `/maestro`) alone at the start of a message, even mistyped by one letter
  (« Mastero », « Maestor », but not a real word such as « Maestros » or « Master », #344), opens the panel and the welcome
  (#141): a card in place of the message, counted by the plugin without scanning anything (#126):
  the day's greeting, the tasks done out of the total, what is waiting today, and four buttons,
  « Ma journée », « Quoi lancer », « À relancer » when a third party is waited on, otherwise « Mes sessions » (#176),
  hidden at zero, and « Tout scanner ». Under the done count, the card draws a one-year grid (#335, after the
  two-month strip of #325): one column per week over 53 weeks, one square per day, either the tasks done
  (`fait:`) or the tasks added (`ouvert:`, else the first date of `src:`), shaded in four steps against
  the thirds of the active days; the week's done and added counts are the switch between the two, and
  the line under the grid gives the year's total and record, or the hovered day and its count. When tasks
  were delivered yesterday or today, the plugin hands Maestro those tasks with what each delivered
  (#270): Maestro then writes, before its sentence, a **Derniers travaux** title and one short
  paragraph per theme (« Côté Maestro, … ; dans la fiche, … »), the numbers slipped into the text
  (« … (#321) »), what changes for the person in plain words, no bullets, no table, no jargon; nothing
  when nothing was delivered. Maestro adds only one sentence of encouragement, with no end box with buttons and no
  form: the buttons are the question. A click sends « Maestro journée »,
  « Maestro quoi lancer », « Maestro relances », « Maestro sessions » or « Maestro scan », and the
  plugin attaches what needs reading; one of these messages arriving without that block (panel
  closed) is handled by reading the roadmap yourself. Before « Quoi lancer » proposes launches, run
  `tasks.py lots` (#320, skill `tasks`): two open tasks at the same place, for the same purpose,
  with a small result, are one session, not two; and `tasks.py groupes` (#438): open tasks of one
  subject that should be filed under one theme; put their questions first, in one form, and launch what is
  left. « Maestro go » posts the cards of the first
  three; « Maestro, <une demande> » scans everything and frames the request first (`ouvrir.md`, #250). News of children that are stuck, however, is
  said right away.
  « Maestro <axe> » (« Maestro Rob », « Maestro Merch Promo », #239; case, accents, spaces and
  hyphens ignored) is the bare call on one axis of the roadmap: the panel of this session opens
  filtered on it (the other axes stay one click away), and that axis stays the session's default
  (each panel reopening) until another « Maestro <axe> » or « Maestro » alone, which reopens all
  axes. The welcome counts on the axis, and the briefs that list tasks (« Ma journée », « Quoi
  lancer », « À relancer », the scan's candidates) list only that axis and say so in their first
  line; sessions are always all said. The keywords win over an axis of the same name
  (« Maestro sessions » is the action); « Maestro axe sessions » opens the axis. A word that is not
  an axis keeps its usual meaning.
  Said in a session that is not a task (« #N · … »), « Maestro » names it with its project's short name
  alone, the `name` of its `.claude/roadmap.json` (`AAFES`, not `AAFES Cowork`; #597, after #439), even
  when the app already titled it « Maestro » from that first message: the panel renames it by
  `set_session_title`; refused, its brief asks you to do it, once, without a word. The name is set
  then, and never changes, even if the person renames the session afterwards.
  The Roadmap panel recognises Maestro by that title, by the mark set when the person says
  « Maestro » in it, or by its having launched at least two sessions still open; an old title
  « Lot … » is still recognised (alias of the sessions opened before #112). It never marks it
  « en cours » on a task.
