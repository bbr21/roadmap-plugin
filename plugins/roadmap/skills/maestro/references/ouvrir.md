# Open the tasks (§ 1)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

- **A new work request** (« je veux connecter X », « il faut faire Y »; not a question about state
  or a launch), even in the « Maestro » message itself (#250):
  1. **Understand first.** Search the folder, near spellings included (a typo, an accent, a letter
     missing or extra: « Najeu » for the client « Najeau »). Then frame it with the person by
     `AskUserQuestion`: two to four questions, recommendation first (what, for whom, on which
     platforms, what is already in place), until the request is clear. Ask only what keeps you from writing the line
     (RM-902): every other choice goes into it as « À trancher avec <the person> : … » and is asked in the task's
     session. While sessions are open, start each question with « Nouvelle demande : ». This form comes before the
     launch menu (« Je lance lesquelles ? ») and is never mixed with it in the same send.
  2. **Open the task's line** with the `tasks` skill, with what the framing taught, and its short
     name in `nom:` (40 characters at most, #263). Never by hand (#255): `tasks.py match` first, and
     show the person the match before writing, the nearest task and why it does not cover the
     action (its shared words, what it lacks); a covered subject gets its existing task enriched,
     not a new line: `write` pours the action into it by itself when the match is clear, asks
     « Mettre à jour #N » when it is not, and never pours silently into a task a session holds
     (#538). Give `match` the fields the line will have (`--field client=…`, `--field attend=…`):
     in a project without files they are what matches. Give it the action's `--zone` (the files, functions, commands or area it
     will touch, #320) and read `a_verser`: an open task at the same place, for the same purpose,
     whose result stays small, receives the action rather than a new line and a new session.
     When `write` asks « Verser dans #N », put the question to the person; if #N is taken by a
     session (`relay`), check with `list_sessions` that it is open and send it the action
     (`SendMessage`), instead of opening a session; closed, take « Tâche à part ». Read also
     `en_cours_memes_fichiers` (#366): an open task held by a session whose branch changes (or whose
     context names) a file of the action's zone, even a single shared file. Before writing, say it to
     the person in one line (« ça touche register.tsx, que #355 change en ce moment ») and put the
     question `write` asks (« Verser dans #N, tenue par la session de … » or « Tâche à part »): case of
     2026-11-06, #365 opened apart while #355, in progress, changed the same selection. So give `match`
     the files in `--zone`, not only words. Then
     `tasks.py write`, dry run, then `--apply`. A `followup` question says a closed task already
     did the work or that the action follows it: put it to the person before opening anything. A line written in `ROADMAP.md`
     by `Write`, `Edit` or a shell command outside `tasks.py` brings back the hook's reminder in the
     tool's result: reread that line and remove it if it doubles a task.
     An optimisation task (speed, memory, number of calls, test duration) gets the field `optim:oui`
     (#739): every code brief (the Mac ▶, the cloud card, `brief_cloud.py`) then
     adds the four-point frame (ceiling, order-of-magnitude lever, hard invariant, measured proof before
     and after). Never on another task: its brief stays short.
  3. **Propose the sub-session**: an `own_initiative` card, title `#<id> · <nom>` copied from the
     line as written (§ « The title comes from the written line »), brief
     opened by Mission, Fichiers, Fini quand, carrying the framing's answers and the Maestro clause
     (§ 2); `user_asked` if the person said « fais-le ».
  4. **Execute nothing in Maestro** (`SKILL.md`), even when it looks faster.
  The framing never goes away (RM-857): an obvious question, or one already settled somewhere, is not asked; a real
  structural choice is (the answer truly changes the work, it was never discussed, nothing readable settles it; in
  doubt about its weight, ask). The person answers it in the task's own session: what does not keep you from writing the
  line goes into it as « À trancher avec <the person> : … », and that session asks. Never settle it for them. The brief carries the framing's answers
  in its detailed part (a « Cadrage : » paragraph, one line per answer), so the sub-session does
  not frame a second time: its own starting framing (#303, the « Cadrage de départ » rule injected
  in every session) asks only what is still missing, and says in one line when nothing is. Without
  that paragraph (every brief of the panel's ▶, which Maestro did not frame), the Maestro clause
  says so, and the sub-session frames the task itself (#710). The plugin holds every task session
  to it: its first writing gesture (`Edit`, `Write`, `NotebookEdit`, `Agent`, or a Bash command
  that writes into the project, #712) is refused, twice at most, until a « Cadrage : » line or a form is said, and when the line leaves
  a point open (« à affiner avec … », « à trancher ») a form is required (RM-857: never « tranché seul »); in a cloud VM too when the plugin is
  installed there. For cloud tasks, the panel reading their PRs posts once « Maestro → session de
  #N : cadrage de départ manquant … » on a PR whose reports carry no « Cadrage : » line and no
  « attend une réponse » (`cadrageMissing`, `cadrageReminder`). Case of 2026-11-02 (Adbricks Cowork):
  Maestro searched « najeu » only, asked one question mixed with the launch menu, then connected
  the client itself in the browser and through the MCP, with no sub-session.

- **The lines**: one line per task in `ROADMAP.md` (with its `id:`), in order; a prerequisite is
  written `après:N`. Before opening one, read the project's `ROADMAP-REGLES.md`, next to
  `ROADMAP.md` (#167): what becomes a task and what never does; the `tasks` skill writes it.
- **The project's grain** (#566): the « Grain » section of that file says how finely this project cuts
  its tasks and its sessions (`tasks.py context` gives it as `grain`; the `tasks` skill, « The project's
  grain », says what each setting means). Follow it, never your own taste nor another project's. Whether
  a request is one line or a theme and its tasks is a reading of its content (the mission, the fiche,
  the files and attachments, the plan folder) against the level's criterion, never a count of « ; ».
  `sessions : une par tâche`: one card per task, and an action at the place of an open task opens its own
  line after it (`write` recommends « Tâche à part, suite de #N ») instead of being sent to the running
  session; `sessions : regroupées`: pour it into the open task or its session as `write` recommends
  (#320, #366). `etape : fille`: a new step of a followed subject becomes a task under that theme, not a longer label. Say
  the level you applied in one line when you open several lines at once.
- **The split**: list the files each task will touch. Two tasks that share a file do not run at the
  same time: the second one carries `après:` and starts from `main` once the first is merged.
- **Lots are results, not PRs** (RM-857, the person's request of 2026-12-25): you write what the task must deliver, one
  lot per result with its « fini quand »; the task's session, which reads the code, decides once, at the start, how many
  PRs carry them (one by default, whatever its size: the block first, the person's choice of 2026-12-25, RM-879). It cuts
  only a piece that is useful without the others and must ship first, that waits on someone, or that carries a risk to
  isolate, and writes that reason with its split (« 2 PR, car … »). **A split without its reason goes back**: one line to
  the session, « ta raison de couper, ou une seule PR »; a PR already « prête » still merges, what is left goes in one.
  Never write a number of PRs in a line, a fiche or a brief. Gathering several old
  tasks into one: regroup their content by goal and by files, a few results, never one lot per old task (on
  2026-12-23, 110 tasks became 15 with one lot per old task; the 58 PRs merged on the Mac since cost 14 h of tests and
  26 h of queue). A session already under way
  keeps its split.
