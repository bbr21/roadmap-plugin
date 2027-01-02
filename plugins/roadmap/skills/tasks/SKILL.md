---
name: tasks
description: "Keeps the roadmap of a roadmap-plugin project up to date day to day, with or without code: adds, updates, reschedules, marks done on proof (or partially: follow-up at the third party it waits on) or drops a task, after matching it against the tasks on the same subject (one task per subject). Reads what the project declares in .claude/roadmap.json: its own rules (regles), which win, its writing tool (ecriture) and where proof is found (preuves). Writes all or nothing, dry run first. Triggers on « ajoute ça à la roadmap », « rappelle-moi de… », « mets une tâche pour… », « coche », « c'est fait », « marque #12 faite », « redate », « décale à lundi », « abandonne cette tâche », add this to the roadmap, mark it done, and on its own when a new idea or action comes out (#216). Not for auditing the roadmap (audit), setting up a project (onboarding), checking it is wired (doctor), nor a folder keeping its roadmap by its own skill without .claude/roadmap.json."
---

# Keep the roadmap

The person speaks French: talk to them in French, and write task labels, notes and proofs in
French, as the roadmap does. Only this skill is in English.

## What the skill guarantees

- **One subject, one task.** Before writing, every action is matched against the open and closed
  tasks on the same subject; an action already covered never creates another task.
- **Three places, three jobs** (#167): this skill says *how* to write a task; the project's
  `ROADMAP-REGLES.md`, next to `ROADMAP.md`, says *what* becomes a task and what never does; the
  roadmap says *where* each task stands.
- **The project's rules win.** `ROADMAP-REGLES.md` and what `.claude/roadmap.json` declares
  (`regles`, `ecriture`, `preuves`, `requis`, `cles`) are read on every pass, never copied here.
  Except its « Règles de l'outil » section (#276): the plugin's own rules, the same in every
  project, which no project rule overrides.
- **The project sets its grain** (#566): how much to split, group and pour is read from the
  « Grain » section of `ROADMAP-REGLES.md` (below), never assumed; a « ; » in a label never splits.
- **All or nothing.** The script prepares in memory, checks, shows (dry run), then writes in one go
  after a backup, or hands the lines to the project's tool.
- **A task is marked done on proof**, at the date of the proof, with its bilan row.
- **The same report after every write** (#232): the script prints it as plain lines (#275),
  one `- Roadmap :` bullet per task, each question in its own quote; they go as is under the
  verdict of the answer, then one form
  settles what waits. With the roadmap plugin (#244), the plugin computes those lines itself from
  what the turn wrote, whatever wrote it, and hands them with the write's result: put the plugin's
  lines then, not the script's as well, and never in a second message.

**The model** (#125, #774): a line is a **task** (standalone, or a step under a theme by `parent:N`) or a
**theme** (a subject: short title, keys, rhythm, no action), two levels at most. `après:` links two
sibling tasks, or two tasks without a theme; never the task of one subject to the task of another.
A theme's date is the date of its next open task: the panel computes it, never write it (a
`due:` set on a theme stays the subject's final deadline). Priority is yes or no, on any task,
a task under a theme included (#300): `prio:oui`, or no `prio:` at all; the old scale `prio:1`, `2`, `3` is no
longer written (see « Migrating the old priorities »). Marking the last open task done closes its theme too, except
a recurring theme (`tous:`), which stays open for the next period's steps. With code
(nature `code` or `hybride`), a task has no axis of its own (#190): it takes its theme's, and the roadmap
check refuses a task whose axis differs from its theme's; a theme whose axis changes in the panel takes its
open tasks with it. **In a project without code** (`mode` « projet » in the context, RM-833), a theme is a
subject that may span several axes: each task keeps its own.

**Sleeping tasks** (RM-873, project without code only). The panel tucks away an open task that nothing has
moved for 30 days; it wakes when its line changes. When an email speaks of one, append what it says, with
its date, to that line.

**A subject and its state sentence** (RM-833, project without code only). Each open theme says in one
sentence where its subject stands, on its own line: `état:AAAA-MM-JJ HH:MM <sentence>`.
- **File a new task in its subject yourself**: give the `add` its `parent` when an open theme covers its
  subject, whatever its axis, without asking, and say it in the reply (« Rangée dans « Devis du client » »).
  Ask only when two themes fit; no theme fits: leave it on its own. This holds once the person has
  accepted the first arrangement (`audit` skill, « Arranging the subjects »); before it, offer that one.
- **Rewrite the sentence in the same `write`** that touches one of the theme's tasks (added, updated,
  rescheduled, done, dropped, paused, moved): op `state`. One plain French sentence, 140 characters at most,
  what is done and what comes next, understood without opening the tasks, and no task number:
  « Deux scénarios sont prêts, il faut en choisir un. » Only what the tasks or a source say, never a guess.
- **Never a false sentence**: without a `state`, `write` removes the old one and prints « Phrase d'état à
  écrire (op state) : … » for each theme concerned. It never refuses for that; write them in a second `write`
  before you report. Meanwhile the panel computes a sentence from the theme's tasks.
Announcing a task's result (the email that passes it on) is the last step of that task, never a
task of its own (#330, AAFES #598 split into #599 for the work and #600 for the email to the
client, both carried by one session): split into tasks only when different sessions carry the
parts, or when a part waits on a third party.

**Words (#774).** When talking to the person, say « thème » for a task that only groups others (`parent:`
points to it), « task » for a line, « lot » for a piece of a task (`lots:`), and never « mère », « fille »,
« parent » or « enfant ». The `parent:` key keeps its name: it files a task under its theme. The
sessions' own words (« session enfant », a sub-session of Maestro) are about sessions, not tasks, and stay.

The script is `scripts/tasks.py`, run from this skill's folder (the path given when the skill
loads). It inherits the `audit` skill's writing engine and reads the grammar through the
`onboarding` skill's importer. With code it reads and writes the roadmap of the main checkout,
on `main`.

## 1. Context

```bash
python3 "<skill folder>/scripts/tasks.py" context <project folder> > <scratchpad>/context.json
```

It returns (French keys, shared with the audit): `prochain_id`, `requis`, `cles` and
`cles_valeurs`, `axes`, `sections`, the open tasks (`taches`, with `parent` and `enfants`), the
closed ones (`closes`), `parents` (each one's date) and `declarations`:

- **`regles`**: the project's rules file, always there (#167): `ROADMAP-REGLES.md` next to
  `ROADMAP.md` (`defaut: true`), or the file the `regles` key declares. Read it **in full**, on
  every pass, before anything else: what becomes a task, what never does, the project's rules.
  They win over this skill's (a filter on what becomes a task, key prefixes, a call day). An
  action it says never becomes a task is not written; say so in one line.
  Missing with `defaut: true`: set it from the template with
  `python3 "<skill folder>/../onboarding/scripts/onboarding.py" regles <project folder>`, say so
  in one line (to fill with the person, committed with the roadmap), read it, go on. Missing with
  `defaut: false` (a declared path): stop and say so; writing without them would go against the
  project.
- **`ecriture`** set: you will not write yourself (step 4). `ecriture_illisible`: nothing gets
  written; ask to fix `.claude/roadmap.json` (the `doctor` skill names the problem).
- **`preuves`**: where to look for proof that a task is done (step 3).

A roadmap where a task has no `id:` is refused: run the import first (`onboarding` skill,
« Importer une roadmap existante »).

## The project's grain (#566)

How finely a project cuts its tasks is its own choice, not the plugin's: one project wants every step on
its own line, another wants few lines, well grouped. It says so in the « Grain » section of its rules file
(`ROADMAP-REGLES.md`), one bullet per setting, `- <réglage> : <valeur>`. `tasks.py context` reads it into
`grain` (`audit.grain_du_projet`); `write`, `lots` and `groupes` follow it. Without the section: `équilibré`.

| Setting (as written) | `grain` key | regroupé | équilibré | découpé |
|---|---|---|---|---|
| `niveau` | `niveau` | sets the lines below in one word | | |
| `étape d'un sujet suivi` : `versée`, `fille` | `etape` | versée | versée | fille |
| `regroupement` : `strict`, `large` | `regroupement` | large | strict | strict |
| `sessions` : `regroupées`, `une par tâche` | `sessions` | regroupées | regroupées | une par tâche |
| `filles au plus` : a number | `filles_max` | 8 | 8 | 8 |

A bullet other than `niveau` is an exception to the level (`grain.exceptions`). A faulty bullet (unknown
setting, value off the list) is skipped, not fatal: `grain.erreurs` names it, the write's report says it
(« Grain : … puce ignorée … »), and the project's `check.mjs` refuses it at commit.

- **Splitting is a reading, never a count.** A « ; » in a label decides nothing (the person, 2026-11-13: a
  semicolon must never split, the context must). Before proposing to split a
  task or to write a request as a theme and tasks, read its content: the mission (the whole label), its
  fiche, the files and attachments it names, its plan folder. Then apply the level's criterion:
  **regroupé**, split only when the parts go to different people or different dates; **équilibré**, when a
  part is delivered and proven on its own; **découpé**, as soon as a part can be done and proven on its
  own, even a small one. No script proposes a split.
- **`etape`**: a new action on the subject of an open task. `versée`: added to that task's label (the
  table of § 2). `fille`: never poured silently into a free task that is not a theme; the `subject`
  question offers the task first, « Regrouper #N et l'ajout sous un nouveau thème « … » (recommandé) »
  for a standalone task (#552), « Sous #P (recommandé) » for a task (one more sibling task), then « Mettre à
  jour #N », « Tâche à part », « Ne rien ajouter ». An action already covered is still not a new task.
- **`regroupement`**: what makes two tasks one theme, so one theme. Two tasks that can be grouped always
  get a theme (the trunk rule, not a setting). `strict`: § 2's rule, a rare place plus a second sign;
  it suits code. `large`: same axis (any, without code) and one sign is enough, a rare place, a rare mark of the project (same
  client, same awaited person, #538) or the words; it suits a project without files, where `strict` almost
  never groups. A pair (one `add`, one open task) then gets the `group` question too. The theme is always
  proposed, never written alone: « Tâche à part » stays.
- **`sessions`**: an action at the place of an open task. `regroupées`: § 2's `merge` question, pouring
  recommended. `une par tâche`: the same question, but « Tâche à part, suite de #N (recommandé) » comes
  first (the `add` with the note « suite de #N », and `après:N` when the task has no theme), pouring
  stays offered; the same-files question of #366 is still asked, with that recommendation; `lots` no longer
  proposes to pour two tasks at the same place, only the same-subject pairs of #538.
- **`filles_max`**: a place carried by more open tasks does not make a theme; the audit reports a theme
  with more open tasks.

## 2. Match by subject, before writing

```bash
python3 "<skill folder>/scripts/tasks.py" match <project folder> --text "<action 1>" --text "<action 2>" \
  --field client=Martin --field attend=Martin
```

For each action: the nearby open and closed tasks (`score`: the share of the action's words they
carry, each word weighed by its rarity in the roadmap; a task also counts its theme's label), the
words they share (`communs`), their `role` and a `cas_probable` (`couverte_ou_a_etoffer`,
`deja_faite`, `nouvelle`). A word's weight is ln(1 + N/df)², over the open and closed labels (#255):
a name, a code or a supplier that few tasks carry weighs much more than « point », « envoyer » or
« message », and a word no task carries weighs as a frequent one. A task covers the action from a
score of 0.5 with at least two shared words (one, for a one-word action): a rare name alone shows
the task, without calling the action covered.

**Words are not enough: match by what structures the project (#538).** Two tasks on one subject
said with different words share no telling word (« Relancer Martin pour le devis », « Obtenir le
chiffrage de Martin »), above all in a project without files. So `match` also compares **marks**:
the keys the project declares (`cles`: `client`, `type`…), `attend` (without its parenthesis,
never a `#N` nor yourself) and `resp` (never yourself). A task carries a mark by its field (its
theme's for an inherited key) or because its label says a known value in whole words; the action
carries its own by `--field key=value` (repeat it; give every field the `add` will have) and by
the known values its text says. A mark carried by more than 3 open tasks and more than a quarter
of them says nothing. `match` gives `meme_structure`: the open tasks on the **same subject** (the
word rule above, or two shared marks, or one mark and a shared word outside the shared values),
each with its `marques`, its words `hors` the values, and `net`: the word rule, or two marks and
a shared word, or one mark and two shared words worth 0.25 of the action's, and no candidate of
another family (a theme and its tasks). `closes_meme_structure` gives the closed ones.
`cas_probable` says `couverte_ou_a_etoffer` as soon as an open task is on the same subject.

**Update before creating.** When an open task is on the same subject, the action goes into it: an
`update` with `append` (and the new facts in `fields`), a `reschedule`, or a task under it when
it is a theme. An `add` is the exception, and it says why in `distinct`, naming the nearest task
(« #12 is the quote, this is the invoice »). The score and the marks are leads: read the labels of
the five nearest tasks and judge the meaning, then put each action in **exactly one case**:

| Case | What happens |
|---|---|
| Already covered | nothing, except a more precise date (`reschedule`) |
| To expand | one more task under the existing theme; a standalone task never becomes a theme: an empty theme is created and both go under it (#552) |
| Already done | nothing |
| New | a task, with its date (and `prio:oui` when it is said to be a priority) |
| Contrary to an open task, with no reason given | a question |

**Never a new task for a subject that already has one.** Two actions of the same batch on one
subject: the second goes under the first (`parent` set to its `key`).

`write` holds this rule (#288, #538), in both kinds of project: an `add` without `parent` whose
subject an open task already has (`meme_structure` above) is not written as a new line.

| The match | What `write` does |
|---|---|
| Clear (`net`), the task is a free leaf (grain `etape: versée`; `fille`: the question above, § grain) | pours the action into it without a question: `append` to its label, the `add`'s new marks set as fields, its `src:` joined; the report says « complétée d'office (même sujet : …) » and the bilan lists it in `versees` |
| Clear, the task is a theme | writes the `add` under it, without a question |
| Clear, the task is taken by a session (`qui:` and `branche:`) | a `subject` question, never a silent write (the task may be tested already): « Tâche à part, suite de #N (recommandé) », « Verser dans #N, tenue par la session de … » (a relay, as in #320), « Ne rien ajouter » |
| Same subject, not clear | a `subject` question: « Mettre à jour #N (recommandé) » (two candidates at most; « Sous #M » for a theme), « Tâche à part » (the same `add`, with `distinct`), « Ne rien ajouter » |

An `add` that other operations of the batch point to (its `key` as their `parent` or `après:`)
is never poured silently: it and they become the question (an `add` with tasks of its own
leaves its place to them, two levels at most). A task the batch closes covers nothing. The rest
of the batch is written. `distinct` skips the rule only when it names the nearest task (`#N`) or
is the person's choice (« Tâche à part »): any other `distinct` gets the question. Tell the person
in one line what was poured where; if they say it was a task of its own, undo the `append` and
write the `add` with `distinct`.

**A closed task on the same subject (#538).** With no open task on the subject, a closed one (by
words or by marks) gives a `followup` question: « Suite de #N (recommandé) », « Déjà fait par #N :
ne rien ajouter », « Tâche à part ». Nothing is reopened or re-created silently.

**A theme is an empty shell (#552).** A standalone task (no theme, no open task, it carries an
action) never becomes the theme of a linked task. An `add` whose `parent` is a standalone task, or
an `update` whose `fields.parent` is one (several such operations on the same task make one
question), is not written: `write` returns one `group` question, key `group-<id of the standalone
task>`: « Regrouper #N et « … » sous un nouveau thème « … » (recommandé) » (an `add` of an empty
theme, key `mere-<id>`, with the latest `due:` of its tasks and an `après:` outside the group,
then the standalone task and the new task under it, the `update`s keeping what else they change),
« Tâche à part » (the `add`s without `parent`, the `update`s without the `parent` field), « Ne rien
ajouter ». A standalone task taken by a session (`qui:` and `branche:`) does not move: the theme is
created with the new task only and the question says #N goes under it at its closing. The same
holds in the same-subject case of #288 (an `add` of the same subject as a standalone task that has
tasks of its own in the batch): the option is « Regrouper #N et l'ajout sous un nouveau thème »,
the `add`'s tasks go under the new theme, two levels at most. An existing theme still takes
its new tasks without a question. Before asking, replace the proposed theme name with a subject
name of 2 to 5 words, as for #438. Case of #546 and #550: #550 added under #546 made #546 the
theme although it had its own work; now both go under a new empty theme.

**A task is named by what sets it apart (#598).** A theme is named by its subject; each task by
what distinguishes it, without repeating the theme's subject: under #411 « Fiche d'une tâche », not
« Fichiers de la fiche » but « Fichiers ». `write` refuses (nothing written) a batch that gives a
task a `nom:` repeating a subject word of its theme's name (its `nom:`, or its first five words),
or equal or nearly equal to it (nothing of its own left once those words are removed): an `add`
under a theme with `fields.nom`, an `update` that renames a task or moves a named task under a
theme, an `update` that renames a theme one of whose open tasks would then repeat it. The
message names the repeated words and the proposed name (`audit.nom_distinct`): use it, or name the
task yourself. A family already confused that the batch does not touch passes; the audit raises it.
The groupings of #438 and #552 already put the distinct `nom` on each task they move.

**One theme per subject (#438).** `write` first looks for a **theme**: the open tasks and the other
`add`s of the batch that share a rare place (a file, function, command or area carried by `filles_max` open
tasks at most, 8 unless the grain says otherwise) plus a second sign (another place, a chain link, a `#N` or a `src:` they both cite,
such as the same study, or a quarter of the shorter label's weighted words), same axis (any axis in a project without code, RM-833). When the
theme has several sibling tasks (two `add`s, two open tasks, or a task already under its theme), its
`add`s are not written as lines of their own: they become one `group` question: « Regrouper sous un
nouveau thème « … » (recommandé) » (an `add` of the theme, key `mere-<key>`, with the latest `due:`
of its tasks, then the tasks: the `add`s and the free open tasks without a theme, by
`update` with `parent`; an `après:` outside the group moves to the theme) or « Ranger sous #P
(recommandé) » when one of them is already under P; « Verser dans #T » for a single `add`; « Tâche à
part » (« Tâches à part »); « Ne rien ajouter ». A task taken by a session is never moved: the
question says it goes under the theme at its closing. **A `distinct` set by the writer does not
skip it**, only « Tâche à part », the person's choice: on 2026-11-10, Maestro wrote #433 and #434
with `distinct` while #419 and #423 (tests and CI) were open, and BBR had to create the theme #437
by hand. Before asking, replace the proposed theme name (the option's label, the `add`'s `label`
and `nom`) with a subject name of 2 to 5 words (« Tests et CI plus légers »). A pair (one `add`, one
open task) stays with the rules below.

**Pour into an open task what touches the same place (#320).** Words miss it when two tasks act at
the same place for the same purpose: on 2026-11-04, #313 (delete a closed task's branch) shared no
telling word with #287 (`release.py` commits only its files, no more `git add -A` in the main
folder), though both are the git clean-up of the main folder and Maestro gave them one session.
So, before writing an `add`, say where it acts: `zone`, a list of places (files, functions,
commands, or an area in words: `"git branch -d"`, `"pruneBranches"`, `"dossier principal"`), and
`--zone` on `match` (repeated; it applies to every `--text`). `match` then reads each open task's
context: its label and `nom:`, its `fiche:` and `spec:` (`spec.md` and `plan.md` of the folder),
the places they name, its chain and its session, and gives `a_verser`: at most two tasks, each with
its reasons (`lieux_communs`, `fichiers_communs`, `chaine`, `score_contexte`, `branche`, `fiche`,
`spec`). A task is listed only when the three hold:

- **same place**: a shared place that is a function, a command or an area, carried by 3 open tasks
  at most (or a quarter of them): a shared file alone never counts, since almost everything touches
  `register.tsx`;
- **same purpose or direct follow-up**: two shared places, or a chain link (the action cites `#N`
  or follows it by `après:`), or 0.5 of the action's weighted words found in the task's context with
  two shared words;
- **a small result**: the task is not a theme with open tasks, and both labels hold in 1,200 characters.

**A task in progress on the same files (#366).** `match` also gives `en_cours_memes_fichiers`: the
open tasks held by a session (`qui:` and `branche:`) whose branch changes a file of the action
(`git diff --name-only main...<branche>`), or whose context names it; here a single shared file is
enough, since two sessions on the same file collide (#365 opened apart on 2026-11-06 while #355, in
progress, changed the same selection in `register.tsx`). Each entry: `id`, `libelle`, `branche`,
`fichiers_communs`, `meme_but` (a chain link, or the context's words). Give `--zone` the files, not
only words. When `a_verser` finds nothing, `write` turns the first entry into the same `merge`
question: « Verser dans #N, tenue par la session de <branch> » (recommended when `meme_but`), or
« Tâche à part » (recommended otherwise). Say it to the person before writing.

Read their context before writing (the purpose is yours to judge, the script only shows where).
`write` holds it as a question, never a refusal: an `add` without `parent`, without `distinct`,
that the subject rule did not hold and that nothing else in the batch points to, becomes a `merge`
question: « Verser dans #N (recommandé) » (`{"op": "update", "id": N, "append": "<the action>"}`,
its `src` joined to the task's), or, for a task taken by a session,
« Verser dans #N, tenue par la session de <branch> »
with no operation and a `relay` (`id`, `branche`, `action`): Maestro checks
that the session is open and sends it the action instead of opening a session; then the second
task if any, then « Tâche à part » (the same `add`, with `distinct`). Without `zone`, and with no
code named in its label, an `add` is matched by words only, as before.

**What was done counts too.** `match` also gives `faites_au_meme_endroit`: the closed tasks at the
same place and for the same purpose (same rules, no size limit), read in their label, their bilan
(`fait` of `ROADMAP-bilans.csv`, in `livre`) and their fiche or spec. When no open task receives
the action, `write` asks a `followup` question: « Suite de #N (recommandé) » (the same `add`, with
the note « suite de #N » and `distinct`), « Déjà fait par #N : ne rien ajouter », « Tâche à part ».

**An outside look at all the open tasks.** `python3 "<skill folder>/scripts/tasks.py" lots <project
folder>` replays each open leaf as an action, with the places its context names for zone, and
returns `{"questions": [...]}` (the audit's format, kind `merge`, on the task to pour): two tasks at
the same place, for the same purpose, with a small result. The one poured in is the newer of two
free tasks, or the free one when the other is taken; two taken tasks give nothing. Two leaves
clearly on the same subject (#538) that share a mark of their own give the same question, which
names the marks instead of the places: the same `parent` counts as one more mark, but the theme,
its marks and shared words alone never do (sibling tasks written on one template, « Prouver la fidélité
de #N », are not duplicates). Options:
« Verser #V dans #R » (`update` with `append` on R, `drop` of V with its bilan), or for a taken R
the same with `relay` and only the `drop`, then « Les garder à part ». Ask them with the batch's
other questions; the chosen option's operations go to `write`.

**The same on written lines (#438).** `python3 "<skill folder>/scripts/tasks.py" groupes <project
folder>` returns `{"questions": [...]}`, kind `group`, one per theme that has a free task without a
theme to put away: « Ranger #a sous #P » or « Regrouper #a, #b sous un nouveau thème « … » »
(recommended, the theme's name to replace as above), then « Les laisser à part ». Ask them with
`lots`'s; the chosen option's operations go to `write`. The audit groups a whole flat axis by its
expressions (#284).

## 3. Mark done on proof

A task is done when clear proof says so: an email sent, a deliverable filed, a commit, a note. Look
for it where `preuves` says:

- a **path** (`_inbox/_traite/`, `40-deliverables/emails/`): read what is dated after the task
  was opened;
- a **source** `<source>:<query>` (`gmail:in:sent`): through the matching connector of the
  session; without a connector, say so and ask;
- `#<title>`: the section of that name in the `regles` file, which says where to look;
- nothing declared: the conversation and the action's source; with code, `git log` and PRs.

The `date` is **the date of the proof**, not today. A partial proof is asked about.

**A communication not sent yet is never done** (#242). A deliverable of the line (`livrable:`) that
is an email (« À : » or « Objet : » headers), or whose path names a message, an invitation, a letter,
Slack or SMS (`emails/`, `message-martial.md`), keeps the task open until its « Statut : » header says
it left: `Statut : envoyé le AAAA-MM-JJ (par où)`. That line, in the file itself, is the proof of
sending that the panel, the end-of-turn hooks and `write` read. Sending is always asked of the person
first; once it is sent, write the `Statut :` line, then mark the task done. `write` refuses `done` and
`handoff` on such a task (« pas encore parti »), the panel's « Marquer faite » says so, and the session
does not offer « Archiver cette session ? ». `drop` is never held back.
The exception is the person's own click: « Marquer faite » in the panel counts as sent (RM-873),
the panel writes `Statut : envoyé le D, dit par P au panneau` itself, or its request asks you to write it
first. A session never takes that for itself: without that request, the rule above holds.

## 4. Write

The operations file is one JSON object with two keys: `context`, the **path** of the file step 1 wrote
(never its content), and `operations`, a list, even for a single operation. A whole small one, to copy (#545):

```json
{
  "context": "<scratchpad>/context.json",
  "operations": [
    {"op": "add", "key": "n1", "label": "Réserver la salle de projection", "axis": "rob", "resume": "Il nous faut une salle pour montrer le film au client. On la réserve avant d'envoyer les invitations.", "fields": {"due": "2026-11-20", "resp": "Caroline"}},
    {"op": "reschedule", "id": "18", "due": "2026-11-24"}
  ]
}
```

From start to dry run: `tasks.py context <project folder> > <scratchpad>/context.json`, write
`<scratchpad>/operations.json`, then `tasks.py write <project folder> --operations <scratchpad>/operations.json`.
After any change to the roadmap, run `context` again. The axes, ids and required fields are the project's own
(`axes`, `taches`, `requis` of the context).

Every operation, and a question (the keys of each are below):

```json
{
  "context": "<scratchpad>/context.json",
  "operations": [
    {"op": "add", "key": "n1", "label": "Vendor agreement de Little Zoo", "axis": "rob", "section": "Prochain", "resume": "Little Zoo ne peut pas nous facturer tant que le contrat n'est pas signé. On le fait relire, puis signer, avant le tournage.", "fields": {"due": "2026-11-06", "resp": "Caroline", "prio": "oui"}},
    {"op": "add", "key": "n2", "parent": "n1", "label": "Envoyer le plan à Jason", "resume": "Jason attend le plan de tournage pour bloquer son équipe. On le lui envoie.", "fields": {"due": "2026-11-03", "resp": "Caroline"}},
    {"op": "add", "key": "n3", "parent": "n1", "label": "Envoyer la Deal Request à Linda", "resume": "Linda prépare le contrat à partir de ce formulaire. On le remplit une fois le plan parti.", "fields": {"due": "2026-11-05", "resp": "Caroline", "après": ["n2"]}},
    {"op": "update", "id": "41", "fields": {"attend": "Jason", "dept": "Bidding"}},
    {"op": "reschedule", "id": "18", "due": "2026-11-05"},
    {"op": "done", "id": "12", "date": "2026-10-30", "proof": "email envoyé à Jason le 30/10 (40-deliverables/emails/…)", "bilan": {"fait": "Plan envoyé à Jason", "souci": "", "ressenti": "fluide", "cause": "aucune", "corrections": 0, "note": "Envoyé du premier coup.", "type": "sans-code"}},
    {"op": "drop", "id": "7", "reason": "remplacée par le vendor agreement"},
    {"op": "pause", "id": "22", "until": "2026-11-30", "reason": "budget gelé jusqu'à la clôture"},
    {"op": "handoff", "id": "529", "date": "2026-11-02", "proof": "récap envoyé à DaVinci le 02/11 (40-deliverables/emails/…)", "delivered": "preview contrôlée, récap envoyé à DaVinci", "key": "s1", "label": "Recevoir de DaVinci l'activation du qualifier et la correction du 300x250", "waiting": "Navneet", "src": "40-deliverables/emails/2026-11-02-…-navneet.md", "resume": "DaVinci doit encore activer le ciblage et corriger une bannière. On attend sa réponse avant de lancer.", "fields": {"due": "2026-11-06"}},
    {"op": "verify", "id": "3", "date": "2026-11-10"},
    {"op": "lot-done", "id": "35", "letter": "A"},
    {"op": "state", "id": "20", "text": "Le devis est parti : on attend le client."},
    {"op": "handoff", "id": "684", "date": "2026-11-11", "proof": "plan envoyé, interface TTD non ouverte", "delivered": "plan envoyé", "key": "r1", "missing": "ouvrir l'interface TTD (connexion)", "resume": "Le plan est parti. Il reste à se connecter à la plateforme pour vérifier que tout y est."}
  ],
  "questions": [
    {"key": "conflict-18", "task": "18", "kind": "conflict",
     "question": "« Deck du call mensuel » (#18) : Jason dit le 06/11, la roadmap le 05/11 : quelle date ?",
     "options": [{"label": "Le 06/11 (recommandé)", "operations": [{"op": "reschedule", "id": "18", "due": "2026-11-06"}]},
                 {"label": "Garder le 05/11", "operations": []}]}
  ]
}
```

- **resume** and **notes** (#790, on `add`, `update` and `handoff`): the task's plain summary and its free notes, written to
  the task's own file, `fiches/<id>.md` next to the roadmap (`## Résumé`, then `## Notes`), which the panel shows
  in the task's card instead of the long label. **Write `resume` on every `add` and `handoff`** (RM-412: refused without it as soon as the project
  has a `fiches/` folder; an `add` proposed by a question, such as a theme `mere-<key>`, gets its own before `write`): two or three everyday
  sentences, in the person's language, that say what we want to do and why, from the context the request came
  from, understood at once by someone who just arrived; said to the person (« ton clic », never « BBR cadre et
  valide »); no task number, file name, field, branch or house word left unexplained. The long label and the
  spec keep the detail. `notes` is optional extra context, shown under the summary and never mixed with it
  (most useful in a project without specs). As soon as the project has its `fiches/` folder, `write` refuses an
  `add` without `resume`, and the project's `check.mjs` refuses an open task without one. `update` with `resume`
  or `notes` rewrites that part and keeps the other; `tasks.py commit --ids N` takes `fiches/N.md` along with
  the lines of #N.
- **lots** (RM-412, on `add` and `update`): the lots of a task, never written in its label:
  `"lots": [{"name": "Bouton qui dit vrai", "done_when": "le bouton dit ce qu'il fait"}, …]`, both keys required. `write`
  puts them in the « Lots » section of the task's fiche, after the lots already there, and sets `fiche:` and
  `lots:<ticked>/<total>` on the line; the panel shows lots from there only. The fiche is the line's `fiche:` (or
  `fields.fiche`), else the task's own `fiches/<id>.md`, which needs its `resume` (given in the same operation when
  missing) and leaves with `commit --ids`; another fiche is committed by its path. A label that lists at least two lots
  of its own task (« lot A … ; lot B … ») that no fiche shows is refused, on `add`, `update` (`append`) and `handoff`. Another
  task's lot passes: name it with its number (« attend le lot D de #774 »). An `add` poured into another task, or
  relayed to its session (`relay.lots`), keeps its lots. A lot is a result to deliver with its « fini quand », not a PR:
  the task's session decides how many PRs carry them (RM-857). When old tasks are gathered into one, write a few results
  regrouped by goal and by files, never one lot per old task.
- **questions** (#232, optional): every question of « What gets asked » below, in the audit's
  format (`ROADMAP-questions.json`, #159), so the report lists them under « T'attendent ».
  `key` (unique), `kind` (`conflict`, `undated`, `partial_proof`, `rhythm`, `reopen`, or one of
  the audit's: `late`, `structure`), `question` (readable on its own: the task's
  label in it), `options` (the recommendation first, marked « (recommandé) », each with the
  `operations` that answer it, `[]` for « change nothing »), and `task` (an open id, the `key` of
  an `add` of this batch, or a closed id for `reopen`) or, for an action with no task, `about`
  (its text). Nothing is written for a question: its answer goes through a new `write`.
  `write` adds its own (#288), kinds `subject` and `name` (« What gets asked »): the `questions` of
  its output (printed under « Questions du lot », or in `--json`), with their options' `operations`
  ready for the next `write`; ask them in the same form as yours.

- **add**: `key` (unique, not a number), `label` (in French: an infinitive verb and its object; a
  theme carries a subject name), `axis` (under a theme, left out: the theme's; another one is refused with code, kept without
  code, RM-833), `parent` (an `id`
  or a `key`), `section` (default « Prochain », else the first open section), `distinct` (#288: why this action
  is a task of its own though an open task looks like the same subject, naming that task (`#N`,
  #538: without its number the subject question is still asked); never written in the
  line; it skips #288 and #320, never the theme of #438: only « Tâche à part » does), `zone` (#320: the places the action touches, files, functions, commands or an area in
  words, used to match it with the open tasks; never written), `note` (written in the label,
  between parentheses: « Réserver le studio son (demandé par Linda) », never after the field block,
  where the grammar allows no text, #285), `fields`.
  The id is the next free one. A task is written under its theme, after its other tasks, and
  takes the required fields it lacks (`après:-` otherwise) and the theme's category keys. When the
  project requires `qui:` (a code project, #255), a new line gets the person, the first `me` name
  of `.claude/roadmap.json`; `fields.qui` only takes one of the `me` names: a new line is never
  taken, a session takes it by hand (`qui:<branch>` and `branche:<branch>`).
  In a project without code, a dated check (a label that starts with a reading verb, or with a gesture
  verb and says a date, and a future `due:`) comes back from the write with a scheduled task to create
  in the same turn (RM-873): post it as given, keep one that already carries the number, and post
  nothing when the date is only a deadline (say so in one sentence).
- **update**: `fields` (never `id`, `qui`, `branche`, `verrou`, `fait`); `append` (#320: text
  added to the label after « ; », the action poured into the task; refused on a taken task like any
  update, unless its take is dead, below; the one change a live take allows is `fields` with `après` and nothing else, RM-412,
  made by the session that holds the line or by Maestro: the take stays, a loop is refused; and a first `resume` (with
  `notes`, nothing else) when its file has none: it only writes `fiches/<id>.md`); `parent` and `après` are
  allowed, and checked; a task given a `parent` takes that theme's axis (it keeps its own without code, RM-833). `null` removes an optional key (a `prio:`, an `attend:` lifted); a required key
  is never removed.
  `pj` (attachments, #204) is a field like the others: project file paths (screenshots, PDFs,
  photos), comma-separated, relative to the project root; copy the file into the project first.
  `livrable` (deliverables, #234) has the same format and holds what the task produces (a drafted
  email, a deck, an export), while `pj` holds its sources. When a session writes a draft for a
  task, set `livrable` to its file: the panel shows a preview of a text or Markdown deliverable
  (#236). A deliverable not written yet is allowed. At the end of a turn the plugin adds by itself
  the email, deliverable or new document its session wrote (RM-299); when it cannot write the
  roadmap it says so, and the update is yours to make here.
  `nom` (the task's short name, #235) is the name the panel shows in its list, the task's card and
  the title of the sessions it launches, instead of the one it draws from the label. When the
  person asks to rename a task (« change le nom », « appelle-la … », « renomme »), set `nom` and
  never rewrite the label, which keeps the whole mission. 40 characters at most, clear: 2 to 5
  words that say what the task is about (« DCO Veterans Prospects »); `null` removes it and the
  panel draws its own again. It is written right after `id:` and stays when the label changes.
- **reschedule**: `due`.
- **state** (RM-833, project without code): `id` (an open theme, or the `key` of one added in this batch), `text`
  (the sentence alone: `write` dates it). Played after every other operation. Refused, with the whole batch: an
  empty sentence, over 140 characters, or naming a task number; a line without an open task under it, so none for a
  theme this batch closes.
- **done**: `date` (the date of the proof, `AAAA-MM-JJ` or `AAAA-MM-JJ HH:MM`), `proof` (what
  proves it, and where), `bilan` (#262). The line moves to the top of `ROADMAP-fait.md` with
  `fait:AAAA-MM-JJ HH:MM` (the time of the write when the date is today; a past date gets no
  invented time), its bilan row to the bilan journal. Optional `version` (X.Y.Z): for a `lieu:cloud` line or one tied
  to a PR, `--apply` also posts on that PR « ligne close par Maestro le AAAA-MM-JJ, version X.Y.Z » (« sans version »
  without one; not reposted when a comment already opens with that phrase, a mere quote of it does not count, #719; a failure never blocks and prints the `gh pr comment` command, #588). #776: every closure looks for its PR, the most recent of the findings registry and the proof (« PR 147 », « PR owner/repo#147 »), then the line's branch, then a PR titled « #<id> »; one with no PR found says so in the output, never silently. #775: an « owner/repo#N » of the proof counts only for the main repository (`depot`, else the `origin` URL) or one of `depots`; any other is ignored with its number, and the output says so; the search by branch or title keeps only the repository's own PRs (not a fork's), open or merged; once `depot` is declared every `gh` call targets it with `-R`, so a project folder without git still posts its signal (also `_etat_prise`, #750). A handoff leaves a GitHub reference « repo#N » or « owner/repo#N » untouched in the other open lines, and still replaces a bare « #N », except inside a parenthesis of references only, « (#801, #806) », whose clause (between two « ; ») has such a parenthesis naming a PR, « (PR owner/repo#749) »: those are PRs (#806); the output shows each replaced passage, before and after, and each parenthesis kept. On a line held by a session (`qui:` and `branche:`, which `update` refuses to touch), `version` also adds `X.Y.Z@AAAA-MM-JJ` (`#<PR>` when the proof names « PR #n ») to its `livré:`, once per version, so the line closes as published and `check` is required (#692); a version not shaped X.Y.Z is refused. A recurring standalone task (`tous:`) is
  marked done with the panel's « Marquer faite » button, which carries it over. **A task whose
  requested step could not be done is never done (#487)** (no connection, the person absent, a
  tool or connector unavailable): `done` is refused when the bilan's `manque` says so, or, without
  `manque`, when the bilan's `souci` or `note`, or the `proof`, match the words of
  `ETAPE_MANQUEE` (« n'a pas pu », « faute de connexion », « non ouverte », « BBR absent »,
  « outil indisponible »…). If everything requested is in fact done, set `manque: "aucun"` in the
  bilan; otherwise close in part with `handoff` and `missing`, or leave the task open. The refusal
  holds with or without a bilan. **A line with a cloud PR closes only once its PR's findings are
  collected (#558)**: on a line that carries `lieu:cloud` and `branche:`, `done` and `handoff` are
  refused until the findings ledger (`ROADMAP-findings.json`, next to the roadmap) holds the trace
  that `findings.py relever <folder> --pr <n°>` of the `maestro` skill leaves, written with the PR
  merged or closed; zero finding found counts as collected, and the refusal gives the command. The same
  holds for a line without `branche:` that a PR claims by its title (« #N · … », « N · … », « (id:N) »; not a fork's,
  nor the branch of another line; open, or created within 7 days), searched with `gh` in the main repository
  (`depot`, else `origin`), the one `findings.py relever` reads; if `gh` fails, the closure goes through and the output says the findings were not
  checked. Once one PR of a task is
  collected, every other PR known to be its own must be too (RM-880): those the `proof` names (« PR 147 et 152 »,
  « owner/repo#3 »), those in `livré:`, and those collected before their merge; the refusal names each missing PR and
  its command, with no network call. A PR already collected under another task counts. A **routine**
  (#280) is a recurring task that carries its instructions: `skill:<name>` (or `plugin:name`), the
  skill its session loads first, and/or `fiche:<path>`, the detail; the panel's blue ▶ ticks the
  occurrence, moves the line to its next date and launches the session. Never write « tick the
  task at the end » in a routine's fiche: the panel does it.
- **bilan** (#262, on `done`, `drop` and `handoff`): `fait` (one line, 140 characters at most: what was done), `souci` (one line: the
  problem met, empty with `fluide` and only with it; a problem told always has its cause, so a `souci` written with
  `aucune` is refused, RM-732; « aucun », « rien », « - » count as empty), `ressenti` (`fluide`, `accroché`, `bloqué`), `cause`
  (`aucune` with `fluide` and only with it, else `spec-floue`, `attente-tiers`, `bug-outil`,
  `refait`, `périmètre-élargi`, `charge-mac` (load of the Mac, timeouts, test queue),
  `conflit-parallèle` (parallel sessions on the same files, merge conflicts), `environnement`
  (what the machine lacks: cloud VM, shim, missing plugin); a closed list, no « autre », #460),
  `corrections` (the number of rework requests, the person's or Maestro's, 0 or more; the « <N> reprise(s) » that a cloud
  session wrote in its PRs, once `findings.py relever --pr` read them, wins over a lower number, RM-732), `note` (one sentence),
  `manque` (#487, one line, 140 characters at most, optional: the requested step that could not
  be done; `aucun`, `rien` or `-` say that nothing is missing; **not a journal column**, it only
  decides `done` and `handoff`), and in a **countable journal** (#460: its header carries `type`; `ROADMAP-bilans.csv` without the columns
  `lieu` and `type` gets them at the first bilan given, which must then say its `type`, and is countable from then on,
  RM-732) `type` (`code`, `doc`, `rendu`, `sans-code`) and optionally `lieu` (`cloud`, `mac`;
  default: `cloud` when the line carries `lieu:cloud`, else `mac`), and `fiche` (RM-732: where the
  tool's lesson is filed, a file of the project folder, relative, `#anchor` allowed, or « rien à
  ranger »; **required** with `bug-outil` and `environnement`, checked whenever given). The journal
  is `ROADMAP-bilans.csv` next to the roadmap, written by its own columns. **Required** in a
  countable journal, with its `type`. Elsewhere optional: without it, the row says the label and
  « Faite : <proof> ».
  A theme closed with its last task gets the task's bilan, its `fait` naming that task.
- **done, published task** (#634): when the open line's `livré:` carries a version (`X.Y.Z@AAAA-MM-JJ`), `done`
  requires `check` (the « À vérifier : where to look → what to see » line of the report; no `|`, backtick or `]`) and the
  closed line carries `vérifié:non | essai:<check>` right after `fait:`. Without a version in `livré:` (no code, or a
  date-only `livré:`), no label is written and `check` is refused. The theme closed with its last task gets none.
- **verify** (#634): `id`, `date`. On a line already in `ROADMAP-fait.md` that carries `vérifié:non`, writes
  `vérifié:<date>` in place (the day BBR saw it work). Refused: id not in `ROADMAP-fait.md`, line without `vérifié:`,
  line already verified, date in the future.
- **lot-done** (#774): `id`, `letter` (one capital letter). Ticks the box of lot `letter` in the sheet named by the open
  line's `fiche:` (relative to the project folder, else to the roadmap's) and rewrites `lots:<ticked>/<total>` on the line
  (added when missing), in the same all-or-nothing write. It never closes the line, even at the last lot (`lots:6/6`):
  closing stays `done` or `handoff`. It works on a line taken by a session (that session ticks its own lot). Refused,
  nothing written: unknown or closed id, `letter` not a single capital, line without `fiche:`, sheet not found, sheet
  without a « Lots » section, letter absent from it, lot already ticked.
  Optional `pr` (the lot's PR number, a positive integer), `branch` (the lot's branch, never the line's `branche:`,
  which is the task's) and `version` (the published version). After the write, never in a dry run, it posts on the
  lot's PR « lot C compté par Maestro le AAAA-MM-JJ, version X.Y.Z, lots:3/6 » (« sans version » without `version`),
  ending with the invisible mark `<!-- roadmap:maestro -->` (#795): the lot's cloud session waits for it to finish.
  One PR may carry several lots (RM-857): one `lot-done` per letter, in the same write, each with that `pr`.
  The PR is `pr`, else the PR of `branch`, else the newest PR whose title carries « #N » and lot C, alone or among
  others (`#N · <name> · lot C`, `#N · lot C · …`, `#N · <name> · lots A, C et F (1/3)`, `… · lots A à C`). Not posted again when a comment already opens with « lot C compté par
  Maestro ». Never blocking: when it fails or finds no PR, the output says « Mot du lot C NON posté (<reason>) » with
  the exact `gh pr comment` command to run.
  The sheet's section is a Markdown heading `Lots` (any level `#` to `######`) up to the next heading. A lot line is
  `- [ ] C · Name`, or `- [x] C · Name — fini quand : <done when>` (box `x` or `X`, one capital letter, « · », the name,
  the « — fini quand : … » part optional); nothing else counts as a lot. An optional « — après : A, C » part, before or
  after « fini quand » (`après : -` for none), says which lots it waits for (#793): one such part in the section puts
  the task in parallel lots, launched lot by lot by Maestro (skill `maestro`, `lots_paralleles.py`). An optional line
  `À toi · lot C : <what waits for the person>` (the panel shows the first) says the gesture that waits for them. A lot
  the audit poured from a line that waited on someone is named « Name (attend Linda) » (RM-412), and `lot-done` removes the
  « À toi » line written with it, never one written by hand; the sheet is the
  source for the list, `lots:` is only the count. The current lot is the first one not ticked.
- **drop**: `reason`, `bilan`; the reason goes into the label after « ; », then « (abandonné) » at
  its end (« Préparer le budget mocap ; budget repris par Linda (abandonné) », #285), like the panel's « Annuler la tâche »;
  it also writes `annulée:oui` right after `fait:` (#624), the mark that sets a cancelled task apart from a done one.
- **pause** (#159): `until` (the resume date), `reason`. `due:` becomes `until`, the label gets
  « (en pause depuis le JJ/MM : <reason>) » (#285), and a task without a theme moves to « Plus tard »; a
  task stays under its theme. Refused on a line taken by a session (unless its take is dead, below) and on a
  theme with an open task.
- **A dead take** (#750): `update`, `pause` and `drop` of a line taken by a session (`qui:` and `branche:`) ask
  GitHub and git about its branch (`ETAT_PRISE`, `_etat_prise`). Every PR of the branch closed without merge, or no
  PR and the branch neither in the folder nor on origin: the take is dead, the line loses `qui:`, `branche:` and
  `lieu:` (an open line gets `qui:` back to the person when the project requires it), the result lists it under
  `prises_levees` and the operation goes on. An open PR, a live branch without PR, a merged PR (mark the line done
  instead) or GitHub or origin unreachable: still refused, the reason in the message. `done` never asks.
- **handoff** (#245, « Partial closure » below): `date`, `proof` and the optional `version` (closure signal on the PR, #588) as for `done`, `delivered`
  (what was delivered, added at the end of the closed label: « ; livré : … »), and the follow-up:
  `key`, `resume` (the plain summary of what remains), `label` (only what remains with the third party), `waiting` (the third party: its
  `attend:`), `src` (the message that asked the third party), `fields` (`due`, `nom`…; never
  `après`, `parent`, `attend`, `src`, `fiche`, which the operation sets). With **`missing`**
  (#487, what remains to be redone: the « à relancer » variant, no third party needed), `waiting`,
  `src` and `label` become optional (`label` defaults to « Relancer : <missing> »; `missing`
  defaults to the bilan's `manque`); `proof` and `delivered` stay required. A `waiting` that is a
  third party still puts `attend:` (and `src:`) on the follow-up; one of our names too (#772: the
  person's gesture then shows in what waits on them); absent, the follow-up has no `attend:`.
  **`holds`** (#772, only with `missing`): `false` for a proof still to be made (the lines that were `après:` the
  closed task stay so, hence free), `true` (the default) for a gesture they depend on, such as a migration. The closed label ends « ; à relancer : <missing> en #B ; livré : … ».
  In one write: the task
  moves to `ROADMAP-fait.md` with its bilan row (« Faite : <proof> ; suite chez <tiers> en #B »),
  the follow-up opens in its place (same theme, same axis, `après:` the closed task, same
  `fiche:`, the project's inherited keys), and in every other **open** line `après:`, `parent:` and
  « #A » in the label or note point to the follow-up; closed lines are never touched. Refused when
  `waiting` is not a third party, on a theme with an open task, and on a recurring task.

Then the **dry run**, always:

```bash
python3 "<skill folder>/scripts/tasks.py" write <project folder> --operations <scratchpad>/operations.json
```

It shows the rendered lines, then the report (step 5), and writes nothing. A refusal (« Refusé : … ») leaves nothing written
and names the problem: missing required field, undeclared key or value outside its list, unknown
axis or section, a task's axis other than its theme's, wrong date, third level, `prio:` other than `oui`, `après:` to another theme's task
or in a loop, a line taken by a session (`qui:` and `branche:`, which can only be rescheduled, reordered (`update`, `après` alone) or
marked done while its take lives; a dead take is lifted, #750), a theme with an open task, a communication deliverable not sent yet (#242), the roadmap changed since the context (run `context`
again). Fix the operations, or ask the missing question, and run it again.

Then:

- **without `ecriture`**: run again with `--apply`. It backs the files up in
  `sauvegarde-tasks-…/` (in the folder's `_to_delete/` when it has one, else next to the roadmap,
  #262; older `sauvegarde-tasks-…/` there are deleted when both more than
  7 days old and not among the 20 most recent, #413), then writes everything in one go;
- **with `ecriture`**: `--apply` is refused. Hand the dry run's lines to the project's tool
  (`ecriture.outil`), as `ecriture.consigne` says (at Blur: `patch.py <spec>`, dry run then
  `--apply`, the note, the fiches and the roadmap in one go).

## 5. Check and report

1. `python3 "<onboarding skill folder>/scripts/onboarding.py" verifier <folder>`
   (« Conforme au format. »).
2. In a repository: a commit of the lines this write changed only, on `main` in the main checkout
   with code, and its push: `python3 <this skill folder>/scripts/tasks.py commit <folder> --ids <the
   numbers of the report> -m "roadmap: …" --pousser` (#684; several `-m` follow each other as paragraphs, title
   then body, as in `git commit`, RM-830). It commits, in the `ROADMAP.md`, `ROADMAP-fait.md` and
   `ROADMAP-bilans.csv` that sit directly in the roadmap folder (never a `sauvegarde-*/` backup, tracked or
   not, #738), only the added or removed lines whose own `id:N` field (in the line's `[… | id:N | …]` block,
   not an `id:` cited in its text, #738) is one of those numbers, and leaves on disk,
   uncommitted, what another session changed and has not committed yet (it names them). The task's findings, PR traces and
   measures (`ROADMAP-findings.json`, `ROADMAP-mesures.csv`) leave with it the same way, entry by entry (RM-898). With none of
   its lines changed, or another file already staged, it stops and says so. Never `git commit` the
   whole file: it carries the other sessions' changes, and the plugin's guard refuses it as soon as it
   touches two task numbers. The backup is not committed. `--pousser` (RM-897) sends it through the plugin's single write gate
   (`porte.py`), which replays local commits task by task on the online version and never leaves a merge open.
   Exit 2: the same task changed on both sides, the online version stays, redo your change on the line it prints;
   3: committed here, not pushed yet, the reason is printed; 1: refused, nothing sent, a commit it
   printed stays here, do what the message says. Never `git pull --rebase` there by hand.
   Two sessions that touched two tasks of one theme both pass: only the latest `état:` sentence stays (RM-901).
3. **The report, under the verdict** (#232, #275). The last block `write` prints, after the
   changed lines, is the report: one bullet per task, `- Roadmap :` first, no glyph, and it goes
   into the answer (ADHD mode, after the verdict) **without rewriting, reordering or summing it
   up**, with no title and no table:

   - `- Roadmap : #N ajoutée — <short label> (sous #P, due JJ/MM)`;
   - `- Roadmap : #N cochée le JJ/MM … — <short label>` (closed), `- Roadmap : #N annulée … — …`
     (dropped or removed), `- Roadmap : #N <what changed> — …` (completed, rescheduled, paused,
     recurring theme left open); « complétée » names the keys only (`complétée : qui, branche`),
     never their raw values;
   - `> **Une question :** #N <question> (<reason>) — recommandé : <option>`, each its own quote
     after the lines, for what waits (« T'attendent »: conflict, missing date, partial proof,
     rhythm, reopening; no `#N` for an action with no task).

   Nothing changed: « Roadmap : rien ne change. ». A dry run starts with « Essai à blanc, rien
   n'est écrit : », a project tool with « À passer à <outil> : » (with `ecriture`: give the lines
   once the project's tool has written them). A caller that keeps a conclusion file (a catch-up, a
   dispatch) writes that same block in it, or the `--json` output (`compte_rendu`, `markdown`)
   when it wants the data. When the roadmap plugin hands its own lines (#244, computed from every
   write of the turn, the script's questions included), use those instead, once. Before them, in
   one line each, what they cannot say: an action written nowhere (« rien : déjà couverte par
   #M », « déjà faite », excluded by the `regles` file).
4. **Then one form for « T'attendent »**, and nothing else (« What gets asked » below): one
   multiple-choice form (`AskUserQuestion`), one question per row, the row's own `question` and
   `options` (the recommendation first), four questions at most per round; more than four, the
   next round right after the answers. The chosen options' `operations` go into a new
   `operations.json`, then `write` again (dry run, then `--apply`), which prints a new report.
   No `- ?` line: no form. The roadmap plugin refuses the end-of-turn box once while questions
   wait and no form was asked (#244).
5. **The plain summary** (#790, replaces the « Ce qu'on va lancer » block of #341). Each task this run adds
   carries its `resume` in its `add` (see `resume` above); an open task this run updates and whose file
   `fiches/<id>.md` has no summary yet gets one by `update`. The panel shows it in the task's « À lancer » and
   « Ce que fait la session » card, the roadmap line folded under « ▸ Mission », the notes in their own block
   below. Nothing to write in the answer for it.

## Partial closure (#245)

When our part of a task is done but its label still waits on a **third party** (a validation, an
activation, an answer, a fix at a vendor or a client), the line does not stay open: close it on
what is done and open, in the same turn, a follow-up that carries only the wait (`handoff`).

- **A third party**: `attend:` names someone who is neither one of the project's `me` names
  (`.claude/roadmap.json`, then `~/.claude/roadmap-perso.json`) nor a task (`id:N`). `attend:BBR`
  is not a third party: the task is ours, it stays open or is marked done.
- **Triggers**: a session that reports its task finished while its line still has `attend:` to a
  third party; or the panel, which reminds Maestro of a finished session whose line stays open
  after 15 min, and reminds the session at the end of its turn.
- **Proof**: the message sent to the third party (it is often the proof itself). A communication
  not sent yet is not a proof: no partial closure before it leaves.
- **Under Maestro**, a session does not tick its line: its report says « clôture partielle
  proposée : #A, suite chez <tiers> », with the proof and the request's message; Maestro writes
  both lines (at the merge with code, right away without code). Outside Maestro, the session
  writes them itself.
- **Said in one line**, which the report prints under its title: « #A close, la suite chez
  <tiers> passe en #B ». The plugin's report (#244) prints it too, from the turn's changes.
- **To relaunch (#487)**: when a requested step could not be done on our side (no connection, the
  person absent, a tool unavailable), no third party is waiting but the task is not done either.
  Close in part with `handoff` and `missing`: the done part closes (« ; à relancer : <missing>
  en #B ; livré : … »), the follow-up « Relancer : <missing> » opens in its place, without
  `attend:` unless `waiting` names a third party or the person. The line printed is « #A close en partie, à relancer
  en #B : <missing> ».

## What gets asked, and nothing else

Each question goes into `operations.json` (`questions`, step 4), so the report lists it under
« T'attendent »; then it is asked through the one form of step 5: four questions at most per
round, the recommendation first, each question readable on its own (the task's label in it, not
« the previous one »):

- an action **contrary** to an open task, with no reason given;
- the **date** of a new task that the source does not give (recommendation: the next occasion,
  for instance the next call);
- a **partial proof** (« Cocher », « Laisser ouverte », « Réécrire sur ce qui reste »);
- the **rhythm** of an ongoing subject (`tous:jour`, `tous:ouvré` Monday to Friday, `tous:semaine`,
  `tous:mois`…);
- **reopening** a closed task;
- **the same subject** (`subject`, #288, set by `write`): an action an open task covers;
- **the same theme** (`group`, #438, set by `write` and `groupes`): sibling tasks to put under one theme; and, #552, a task linked to a standalone task, to put with it under a new empty theme;
- **a theme's short title** (`name`, #288, set by `write`): a task without `nom:` that gets its
  first task. `write` proposes its first five words; before asking, replace that proposal (the
  option's label and its `nom`) with a short title of 2 to 5 words in the label's language, which
  says what the subject is (« Vendor agreement Little Zoo »). Better still, give `nom` in the same
  batch (an `update` of the theme, or `fields.nom` of a new one): no question then.

Everything else is done without a question and said in one line: the case of a clear match, what
a task inherits, the id, the default section.

## Propose a task (#216)

A rule of the plugin, not only of this skill: the plugin states it in full with every message of
a project that has a roadmap, because the skill is not always loaded when the idea goes by.

- **When**: a new idea that needs work (tool, rule, document, setting), or an action to do outside
  the scope of the task in progress, whoever says it, the person or Claude. In the turn where it
  appears, without waiting to be asked.
- **Not**: a reflection, an answered question, an explanation; a fix within the scope of the
  task in progress (it is done there); the direct continuation of the task in progress (#330):
  passing its result on to whom it is for (the email that announces a check's result, the recap
  to the client) and whatever the person asks in the session to finish it are done in that
  session, even once its line is closed; under Maestro, the session says it in its report
  (« suite faite dans #N : … ») and Maestro adds it to the line's bilan; a decision without an action (it goes into the project's
  memory); a subject that already has its task (§ 2: enrich it, and say so in one line).
- **The project's rules win** (`regles`): what they exclude never becomes a task (at Blur, an
  action that is not Caroline's becomes a follow-up « qui doit parler à qui »).
- **How**: write the line (§ 2 to 5) with its short name in `nom:`, then post the session card
  (`start_session`, `own_initiative`), titled `#<id> · <nom>` as reread from the written line (for a `projet` task, `<axis> #<id> · <nom>`, #643)
  (never a number foreseen before writing: the panel refuses it, #263), its brief opened by Mission, Fichiers,
  Fini quand. Under Maestro, a sub-session posts its card only, without writing the line: the panel
  sends it up to Maestro, who opens the line and posts it again. Work done elsewhere (another
  repository, another person): the line alone, said in one line.
- **A study's steps** (#293): a study, a spike or an audit that ends on a recommendation in steps
  proposes one task per step that has none (its line, then its card; under Maestro, the card only;
  never `distinct` to keep the steps apart: steps of one study are a theme, `write` offers them one
  theme, #438),
  attaches each other step to its existing task (said in one line) and says why a step is set
  aside. The plugin's end-of-turn reminder catches a numbered list of steps announced as
  recommended (« je recommande », « prochaines étapes », « next steps ») when no card was posted.
- **One card per idea, no duplicate**: reread the roadmap and the linked sessions
  (`list_sessions` with `linked: true`) first. The app shows three cards per turn at most: beyond
  that, the lines are written and the answer says so. Launching keeps the person's click on Start: the card is the proposal.

## Unattended (scheduled task)

Nobody answers: write only what is clear, show no form. The questions still go into
`operations.json`, so the report keeps them under « T'attendent ». Each one also waits where the
`regles` file says; otherwise the report is where it waits. The report ends with the number of
pending questions, by priority (prioritaires, then sans priorité; a task counts its theme's).

## Migrating the old priorities

The old scale (`prio:1` urgent, `2` important, `3` when there is time, #130) becomes yes or no
(#300): `prio:1` becomes `prio:oui`, `prio:2` and `prio:3` are removed. The doctor reports a roadmap
that still carries them. `python3 scripts/tasks.py prio-oui <folder>` prints, as JSON, the
`operations` that do it (`update` with `prio: "oui"` or `prio: null`) and the `skipped` lines (no
`id:`, or taken by a session); pass the operations to `write` like any others, dry run first, and
say which lines were skipped. The grammar written at the top of the roadmap (`prio:1` in its
example, the `**prio**` bullet) is edited by hand in the same go: `prio:oui`, yes or no, any task.
Once the grammar says `prio:oui`, the roadmap is migrated and the old scale is refused (#308): the
panel's write check refuses a line whose priority becomes `1`, `2` or `3`, `check.mjs` refuses one on
an open task, and the doctor reports it as KO; a line that keeps its earlier value is let through.

## What the skill does not do

- It does not audit the whole roadmap (bundles to split, duplicates, gaps): `audit` skill.
- It does not recompute or carry over a recurring task: the panel does (« Marquer faite »).
- It never reopens, renumbers or rewrites a closed task without a question.
- It never writes next to the project's tool when `ecriture` is declared.
