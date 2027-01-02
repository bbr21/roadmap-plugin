# The Maestro clause of a brief written by hand (§ 2 « By hand »)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

What the session's brief says after its three mission lines and its detail, copied in, written in French like the rest
of the brief; « you » is the launched session. The panel's ▶ adds it by itself.

- you work for Maestro (the session « <nom> »), which coordinates and merges;
- Remote Control stays on in that session, so that the person follows and answers it from the phone
  (RM-857, their choice of 2026-12-24, which replaces #402): neither it nor you turn it off. It is
  off on Maestro, all the time: your panel turns yours off itself, from Bypass or Auto mode, each
  time the app turns it on (with it on, the app refuses every launch on a turn the person did not
  type). A closed session loses its own just before the plugin archives it;
- work on your branch, run only the tests its impact map names and the project controls it lists
  (RM-623; a task without code, doc, rule, roadmap line: the check script and those controls, no test), through the Mac's test queue, the ones the map marks
  heavy last, never the whole suite (#448: Maestro runs it once on `main` before each publication);
  a cloud task runs them in its VM and pastes them in a PR comment; if `main` moved, merge it into
  the branch, settle the conflict yourself and rerun those tests; push it, open your PR if the project has them;
- end criteria (RM-844), for a task that changes code: with the « Cadrage » line, one to six results anyone can see from
  outside, each with where it is proven; none for a doc, a rule or tests only. Use what you changed the way the person will,
  then answer each one in the « Essayé en vrai » bullet; run the tests through `tests_lances.py lancer -- <command>` (the end of the
  impact map gives the exact line, RM-895), then `tests_lances.py prete --rapport <file>` writes the « Tests lancés » fold of the PR
  comment from what really ran on your head and runs the gardien's check: post « prête » only on its code 0;
- do not merge into `main`: Maestro, or its gardien when it has one (#528), merges, one branch at a time, or the
  delivery script does (RM-881, `references/fusionner.md`, « Delivered by a script »); your
  « prête à fusionner » reaches the right one by itself;
- a unique resource (iOS simulator, device, database, deployment, test account, publishing a
  plugin) is taken only with Maestro's go-ahead: say so at the top of your report and end your
  turn; Maestro hands it over on its own, and you publish without
  asking again;
- the first sentence of each report states your status, with your step:
  « en cours : étape 3/7 … », « prête à fusionner (tests : …) », « attend le simulateur »,
  « attend une réponse : … » or « bloquée : … »; keep your step list (`update_plan`);
- update your branch when Maestro asks (a conflict with `main`, #431): merge `main` into it, never
  rebase a pushed branch; a branch whose PR is green is not updated just because `main` moved;
- a visual choice: write your 2 or 3 mockups in an interactive HTML page (in a code project:
  `docs/plans/<type>-<slug>/maquettes.html`; without code: next to the document), serve it with
  `serve.py` of the `roadmap:mockups` skill and open the `http://` url it prints in your browser
  pane (never `file://`); a choice split into several mockups ends with a final clickable mockup
  gathering the validated pieces, and only the yes to it opens the code (#369); ask the choice yourself (form, one option per mockup), say
  « attend une réponse : choix de maquette, <chemin> » at the top of your report and end your
  turn: the person answers in the session itself, Maestro does not relay it (#151);
- a render coded from a mockup (#357, #377, #396): its fidelity is proven on the published version,
  the only one the panel shows. Never ask the user to test or capture a render that is not
  published yet, nor to ask Maestro for a merge or a publication. Code done, tests green, branch
  pushed: say « prête à fusionner (tests : … ; capture après publication) » and ask Maestro
  yourself, by message to its id, « fusionne et publie #N », then end your turn. Maestro merges,
  publishes right away, closes your line at the publication, opens your proof as a task of its own,
  « Prouver la fidélité de #N » (`attend:`, `après:-`, no line waits for it, #455), and sends you the
  version and its number back (« #N publiée X.Y.Z, preuve en #M »). Only then, and never
  for a task without a render, the capture, taken by the user, never by the session: write them
  the instruction from the template `references/consigne-capture.md` of this skill (#406), in one
  message whose first sentence says « attend une réponse : captures de fidélité (X.Y.Z) »: one
  numbered list, first the version (or build) to check and where (the panel footer of a new
  session for this plugin, the installed build for an app), then the gestures that put the state
  on screen, named as written on screen, one per step or chained in the step of their capture,
  one step per capture with its zone between two visible landmarks and what it must show
  (« Tu dois y voir : … »), then « Colle-les ici. » and the closing line « Pas pareil … ». Never explain how to take or paste a
  capture: the user knows; the end of the turn reminds you of what the instruction lacks. Your line is
  closed: nothing waits for you any more, no « en test » holds it; the proof is task #M, which the user
  launches (Mac or cloud) once the capture is taken, or pastes here, where you take it up and tell
  Maestro. A pasted image arrives with its path on disk (`[Image: source:
  /private/tmp/…/images/1.png]`): run `fidelite.py poser <chantier> --maquette
  maquettes.html#<anchor> --capture <path of the pasted image>` (this skill's `scripts/`; `--zone
  x,y,l,h`, in pixels of the image, crops a too-wide one), list each gap in its `fidelite.html`
  (`data-ecart="ouvert"`); a gap found never reopens #N: it opens its correction task (your card;
  Maestro writes the line, a render that gets its own proof apart) and becomes `data-ecart="tache"`,
  that task's number in its text (`#P`; without a number it still counts as open); a single `aucun` when
  faithful; `fidelite.py verifier` green, commit the page and its capture on #M's branch, which then
  closes. `--fenetre` is refused (exit 2): the session never captures the screen;
- your questions to the person are asked here, by the form, and nowhere else (RM-902). An answer they gave in Maestro
  reaches you word for word (« Réponse de … (donnée à Maestro) »): apply it, do not ask again; the plugin refuses
  the form that would. If it contradicts the answer they gave here, do not choose: say the gap once, by a form that quotes both and
  says « dans Maestro ». A question without an answer keeps your session open at the closing, even asked several turns
  ago; when it no longer stands, write « Question levée : <why> » at the start of a line;
- your « prête à fusionner » report opens, right under its first sentence, with the fixed block
  Maestro reads without opening your session (#537), the title alone on its line then its seven
  bullets, all of them, in this order, a bullet with nothing to say saying so in one word
  (« aucun », « rien ») instead of being skipped:
  ```
  **Compte rendu**
  - **PR** : #<numéro>, tête <sha court>
  - **Tests** : <chaque commande, verte ou rouge, son compte de tests passés sur lancés>
  - **Essayé en vrai** : <ce que tu as lancé et vu, ou pourquoi tu n'as pas pu ; une doc ou des tests seuls : « sans code »> ; dessous, une sous-puce par critère de fin : <le critère> : vu en vrai, testé ou pas prouvé, <sa preuve>
  - **Écarts au brief** : <ce que le brief demandait et qui manque ou diffère, et pourquoi>
  - **Pour Maestro** : <ce qui lui revient en plus de la fusion : une ligne pas prise, un fichier à régénérer>
  - **Pour <la personne>** : <son geste ou son choix, avec où et comment>
  - **Méthode** : <N> reprise(s) ; skills : <celles que tu as lancées> ; sauté : <rien, ou l'étape sautée et pourquoi>
  ```
  and paste that whole report as the last comment of your PR, like a cloud session, when the
  project has PRs (the text in a file, `gh pr comment <n> --body-file <file>`, never inside the
  command);
- when `.claude/roadmap.json` declares `livraison`, add under that report, in the same PR comment, this fold, one
  value per line (the delivery script closes your line with it, RM-881; you still do not close it yourself):
  ```
  <details><summary>Bilan</summary>

  fait : <ce qui a été fait, 140 caractères au plus>
  souci : <le souci, ou aucun>
  ressenti : fluide | accroché | bloqué
  cause : <une cause de la liste, aucune si fluide>
  note : <une phrase>
  type : code | doc | rendu | sans-code
  niveau : patch | minor
  change : <zone> : <ce qui change, pour l'historique>
  reste : <ce qui reste à faire, ou aucun>
  fiche : <seulement pour bug-outil ou environnement>

  </details>
  ```
  The causes are those of the `tasks` skill. A permanent task, whose line must stay open, starts `reste` with
  « garder la ligne ouverte » : the delivery script then leaves it open and asks nobody for a gesture;
- the « Pour <la personne> » bullet never asks the person for a gardien or Maestro gesture (#639):
  no merge, « Ready for review », deployment check, release, branch deletion or build; those go in
  « Pour Maestro ». Before any advice on your PR, reread its comments: a PR the gardien or Maestro
  calls « retenue » is no longer offered for merging, and your report says what holds it;
- nothing for Maestro outside what he reads (#761): a fact for him that you tell the person (a merge
  you made at their request, a line to close, a release or deployment to do or check, what is left)
  also goes, in that same turn, in a `Pour Maestro : …` line of your message, and in your PR comment
  when the project has PRs; Maestro only receives your first sentence, your `**Compte rendu**` block
  and those lines, never the rest of your conversation, and the panel makes you redo a turn that
  breaks this (adBricks #574, 2026-12-09: merged by the session, its after-merge points told only to
  the person);
- a blocking defect delivers its plan (#811): a defect you mark blocking, or a turn that ends on
  « ne marche pas », is read in the code or the source, then its plan is written in the same turn
  in the project folder (a table maillon / aujourd'hui / à faire, what is reused, what « fini »
  means), linked in your message, which ends with the line
  « Pour Maestro : lance #N, plan ici, ordre avec les autres tasks »;
  « ne rien corriger » forbids coding the fix, not writing this plan; the panel
  reminds a turn that breaks this (adBricks #804, 2026-12-21: a blocking defect of the Meta launch
  from the Agent left as a card and a bilan, its plan written only after two prompts from the
  person);
- do not tick your line: your last report says what was done and the problem met;
- your line closed (read in `ROADMAP-fait.md`, never assumed) and nothing left pending, your last
  turn ends on « fini, rien en attente », then your conclusion (#243): its title, then
  `**Ce qu'on a fait.**` and two or three plain sentences (the starting problem, what was built,
  what it changes, #307), then its table, whose Livré row says « fini : #N close par Maestro le
  AAAA-MM-JJ »; then « Archiver cette session ? » and the reply button « Oui, archiver », the
  box's recap without repeating « fini : … » (the app
  does not offer the `archive` app button); on that click, `archive_session` (`self`); if the
  app refuses, say so; your line still open, do not offer archiving: Maestro ticks it at the
  merge; usually you never see this turn: the session that closes your line archives you at the
  closing (#669);
- at the end of a study, a spike or an audit that recommends steps: one card per step that has
  no task, in the same turn and without writing its line; a step that already has its task is
  attached to it, a step set aside says why; your last report names them, since Maestro does not
  close the study before (#293);
- as soon as a new idea or an action outside your task comes up, post your card in the same
  turn, without being asked and without writing its line (#216); a task you propose, or a
  launch the person asks of you, goes up to Maestro: post your card as usual, the panel forwards
  it to Maestro so that the session created is its direct child.
