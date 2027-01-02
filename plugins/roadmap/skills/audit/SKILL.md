---
name: audit
description: "Audits a roadmap-plugin project's roadmap, with or without code: structure (bundles split into a theme and tasks, après: links, groupings, duplicates, gaps, lines made lots of one task, a waited-on lot made a task), every rule read, every open task checked, one question per late or undated task and misplaced priority, done on proof (preuves). Writes through the tasks skill; unattended, only what is clear is written, the rest waits in ROADMAP-questions.json. Triggers on « audite ma roadmap », « fais le ménage dans ma roadmap », « nettoie ma roadmap », « fais le doctor de ma roadmap », « découpe mes tâches », « cherche les doublons », « regroupe mes tâches par sujet », « regroupe ma roadmap en thème, task, lot », « fais-en les lots d'une task », « qu'est-ce qui est en retard », « vérifie mes tâches selon les règles », and at the end of onboarding. Not for the project's structure (doctor), importing a roadmap (onboarding), nor one named task (tasks)."
---

# Audit the roadmap

The person speaks French: talk to them in French, and write task labels, notes, questions and
proofs in French, as the roadmap does. Only this skill is in English.

## What the skill guarantees

The doctor says whether the project is **wired**. The audit says whether its roadmap is
**steerable**: one task per action, dated, with its owner and dependencies, one copy of each
subject, every delay settled by a question, every task done on proof marked done.

- **Nothing is written without validation**, except, unattended, a done on clear proof.
- **No word is lost.** A split is refused if a fragment of the original label is not found, word
  for word (stop words aside), in the task that receives it or in its theme.
- **All or nothing, with a backup.** Files are prepared in memory, checked, backed up, then written
  in one go. The backup (`sauvegarde-audit-…/`) goes in the folder's `_to_delete/` when it has one,
  else next to the roadmap (#262).
  After each backup, older ones of the same kind in the same place are deleted when they are both
  more than 7 days old (date read from the name) and not among the 20 most recent (#413).
- **The project's rules win.** `ROADMAP-REGLES.md` (#167, next to `ROADMAP.md`, or the file the
  `regles` key declares) and what `.claude/roadmap.json` declares (`ecriture`, `preuves`,
  `requis`, `cles`) are read on every pass, never copied here. Read the rules file **in full**
  before proposing anything: a task it says should never exist is proposed for dropping. Its
  « Règles de l'outil » section (#276) is the plugin's own: no project rule overrides it.
- **No rule skipped, no task skipped** (#567). The survey numbers every rule of the rules file
  (`regles`, `R1`…`Rn`) and checks every open task (`conformite`); the final report (`report`) is
  refused while one rule has no verdict, and lists what each task lacks.

**The model** (#125, #774): a line is a **task** (standalone, or a step under a theme: it carries
`parent:`) or a **theme** (a subject: other tasks name it in `parent:`), two levels at most. A theme carries a subject
name, not an action; its tasks are work steps (2 to 6), not gestures. `après:` links two
sibling tasks, or two themes; never one subject's task to another's. A theme's date is the date of
its next open task: never propose one (a `due:` set on it stays the subject's final deadline).
Priority is yes or no (`prio:oui`, #300), on any task, a task under a theme included, and is never proposed where
there is none (#130).

**Lots** (#774, #792): a task may carry **lots**, pieces of one result named by a letter (A, B, C…), led by one
session one after the other. They are not lines: they are listed in the « Lots » section of the task's fiche
(`fiche:`, one `- [ ] B · Nom — fini quand : …` per lot, ticked at each merge), and the line only counts them
(`lots:<ticked>/<total>`). A lot is a result, not a PR: the session decides how many PRs carry them (RM-857). **Task or lot?** Same goal and same « fini quand »: lots of one task. If one could want one
without the other: two tasks. A task that needs only one lot of another is the sign that this lot is a task of its own.
The audit proposes the three moves, never writes them without an answer: lines become the lots of one task, tasks go
under a theme (`groups`), a lot waited on elsewhere gets its line back.

The script is `scripts/audit.py`, run from this skill's folder (the path given when the skill
loads). It reads the grammar through the `onboarding` skill's importer; answers are written by
the `tasks` skill's `tasks.py`. With code both read and write the roadmap of the main
checkout, on `main`. The survey alone, which only reads, also runs off `main` (#570, a cloud
session lives on its branch): it then carries `lu_sur`, the branch it read. Say so before the
first finding (« Relevé lu sur la branche `<lu_sur>`, pas sur main : rien ne s'écrira d'ici »),
and write nothing from there: `apply`, `pending --add` or `--resolve` and `tasks.py` still refuse off `main`. `pending`
alone only reads (RM-412): it runs from any branch, carries `lu_sur` off `main`, leaves out the questions of closed
tasks (`retirees`) and leaves the file as it is; the next `--add` or `--resolve` clears them.

## 1. Survey

```bash
python3 "<skill folder>/scripts/audit.py" survey <project folder> > <scratchpad>/survey.json
```

A roadmap where a task has no `id:` is refused: run the import first (`onboarding` skill,
« Importer une roadmap existante »).

Then read the project's rules file in full (`tasks.py context` gives its path under
`declarations.regles`). Missing: as in the `tasks` skill, set it from the template
(`onboarding.py regles <project folder>`) and say so, unless a declared `regles` path is missing:
then stop.

It returns (French keys, shared with `tasks`): each open task with its `fragments` (the label cut
at « ; » outside parentheses: the pieces a split is built from, never a reason to split, #566), `paquets` (two fragments or more), `trous` by type (a theme with
an open task is never `sans_due`), `doublons_possibles` (pairs with close words or subject,
threshold 0.3: a lead, not a verdict; each says which one to keep, `garder`, and the other's words
it lacks, `a_reprendre`), `axes_a_plat`, `regroupements` and `seules` (#284, below), `heritage`
(the keys a task takes from its theme), `pistes_preuve`, `questions`, `en_attente` (below),
`frictions` (#462, below), `mesures` (RM-732, below), `regles`, `grain` and `conformite` (#567, below), `noms_confondus`
(#598, below), in a project without code `sujets` (RM-833, below), and `lots_possibles`, `lots_attendus` (#792) and `lots_dans_le_libelle` (RM-412; step 3, « Lots »), and `resumes` (RM-412; step 3, « Missing summaries »).

**Rules and conformity** (#567):

- `regles` is the rules file cut into its rules: `liste` holds one entry per bullet, numbered `R1`…`Rn`
  in file order, with its `section`, `sous_section` and `texte`; `total` counts them. This list is the
  reading: go through it rule by rule, none skipped.
- `grain` is the project's grain (#566), read from the « Grain » section of its rules file: `niveau`
  (`regroupé`, `équilibré`, `découpé`), `etape`, `regroupement`, `sessions`, `filles_min` and `filles_max`
  (tasks per theme), `exceptions` (settings written besides the level), `erreurs` (bullets skipped
  because faulty: say them, and offer to fix the file), and `source`: « tronc » while the project sets none
  (`équilibré`), « projet » once it does; `message` is the sentence for the report. Never apply another
  grain than the one the survey gives: one project wants more split, another fewer, better grouped tasks.
  The `tasks` skill, « The project's grain », says what each setting means.
- **Splitting is a reading, never a count** (BBR, 2026-11-13). A « ; » in a label decides nothing: the
  survey no longer reports a bundle as a lack. To judge whether an open task should be split, read its
  content, the mission (the whole label), its fiche, the files and attachments it names, its plan folder,
  then apply the level's criterion: **regroupé**, split only when the parts go to different people or
  dates; **équilibré**, when a part is delivered and proven on its own; **découpé**, as soon as a part can
  be done and proven on its own. `paquets` only lists the labels that hold several pieces: candidates to
  read, in that order, not a to-do list.
- `conformite` is the check of **every** open task: `taches` maps an id to what it lacks, each lack with
  its `controle`, its `niveau` and what it says (`dit`); `par_controle` gives the ids per check, `controles`
  what each check looks at; `total`, `conformes`, `avec_ecart`, `avec_piste_seule` count the tasks. An
  **`ecart`** breaks a rule as written (a required field missing, a taken line outside « En cours », an
  unknown axis, a `nom:` over 40 characters, a `parent:` unknown, closed or three levels deep, a task on
  another axis than its theme (with code only, RM-833), an `après:` unknown, looping or between two families, a theme
  with more open tasks than `filles_max`). A **`piste`** is a lead to read before calling it a lack (a label over 1500 characters, to read in
  full before judging its split; a theme with a single
  task or without `nom:`, without code a theme with no state sentence or an outdated one, a task whose source is said nowhere: no `src:`, `feedback:` nor attribution in
  its label).

For each rule of `regles.liste`, write its verdict in `<scratchpad>/verdicts.json`
(`{"R1": {"verdict": "tenue", "note": ""}, …}`):

| `verdict` | When | `note` |
|---|---|---|
| `tenue` | no open task breaks it: no `ecart` of the checks that cover it, and none found by reading | free |
| `ecarts` | open tasks break it | required: the task ids, and what each lacks |
| `sans_objet` | the rule is not about open tasks (how to close, how to number a new line) | free |
| `non_verifiee` | it could not be checked here (a missing connector, a file out of reach) | required: why |

The checks cover the rules a script can read; a rule in the project's own words (« une tâche prise porte
sa spec ») is checked by reading every open task against it. A `piste` you confirm becomes an `ecarts`
note; one you dismiss is not reported as a lack. Each `ecart` then feeds the next steps: a theme with too many tasks a group to rethink, a missing value a `values` entry or a per-task
question, a misplaced `après:` an `after` entry.

## 2. Pending questions first

`en_attente` lists the questions left by an earlier unattended run (`ROADMAP-questions.json`,
next to `ROADMAP.md`; those whose task is no longer open are dropped). Ask them first (step 5),
then mark them answered:

```bash
python3 "<skill folder>/scripts/audit.py" pending <project folder> --resolve <key> [<key> …]
```

## 3. Structure proposals

Claude reads **all** the tasks of the survey, not only the computed pairs, and writes
`<scratchpad>/proposals.json`:

```json
{
  "survey": "<scratchpad>/survey.json",
  "inherit": ["fiche", "projet", "dept"],
  "splits": [{
    "id": "30",
    "parent": {"label": "Vendor agreement de Little Zoo", "note": "(regroupement validé par Caroline, 27/10)", "fields": {}},
    "parent_fragments": [],
    "children": [
      {"key": "n1", "label": "Plan envoyé à Jason", "fragments": [0], "resume": "Jason a besoin du plan pour chiffrer son offre."},
      {"key": "n2", "label": "Attendre leur bid et les payment milestones", "fragments": [1], "resume": "On attend leur prix et leurs dates de paiement.", "fields": {"attend": "Little Zoo"}},
      {"key": "n3", "label": "Puis envoyer la Deal Request à Linda et le vendor agreement", "fragments": [2], "resume": "Une fois le prix reçu, on envoie les deux papiers à signer."}
    ]
  }],
  "groups": [{"parent": "20", "children": ["21", "23"]}],
  "merges": [{"keep": "12", "drop": "31", "label": null, "reason": "même garde-fou sous deux noms"}],
  "closures": [{"id": "7"}],
  "after": [{"id": "n3", "after": ["n2"]}, {"id": "40", "after": [], "drop": ["38"]}],
  "values": [{"id": "18", "field": "resp", "value": "Caroline"}],
  "lots": [{"task": "50", "fiche": "fiches/50-chat-unique.md",
            "lots": [{"id": "49"}, {"id": "51", "name": "Écran du chat", "done_when": "le chat s'ouvre"}, {"id": "52"}]}],
  "unlots": [{"task": "60", "letter": "D", "key": "n4", "resume": "On relit la documentation du chat avant de l'ouvrir à tous.", "fields": {"due": "2026-12-28"}}]
}
```

They are applied in this order: splits, groups, merges, closures, unlots, after, values, lots (it redirects the
`après:` already set), then the state sentences (RM-833).

An existing task is named by its `id:`, a task created by the audit by its `key` (`n1`, `n2`…,
unique in the file). An unknown key is refused, as is a wrong type (`"after": "12"` instead of
`["12"]`). A task merged or closed by the audit can no longer be targeted: target the kept one.

Every new line carries its `resume` (RM-412, optional `notes`): each child of `splits`, a new `groups.parent`, a new
`lots.task`, each `unlots`. `apply` writes it to `fiches/<id>.md`, in the form the tasks skill gives, and refuses a new
line without it as soon as the project has a `fiches/` folder.

`fields` are checked as the panel checks them: dates as YYYY-MM-DD, `prio` oui, keys of the
grammar or declared in `roadmap.json`. They never carry `id`, `qui`, `branche`, `verrou`, `fait`,
`parent` or `après`: the audit sets `parent:` itself (split, group) and `après:` goes through
`after`. One exception (#346): a new group theme may carry `qui` set to the person (`me`), as
`tasks` allows on a new line (#255); left out in a project that requires `qui:`, it gets the
person. A new group theme never requires `due:`: it is dated by its tasks (#125).

**Splitting a bundle**, once its reading says the project's grain wants it split (step 1; never because of
its « ; » alone, and under `regroupé` almost never):

- **One task per work step**, 2 to 6 per theme: a step one ticks
  (« Analyser la data et checker l'EFC »), not each gesture. The common subject (often the text before the first « : ») becomes
  the theme's label: a subject name, without an action.
- **Announcing the result is not a task** (#330): « Contrôler X ; envoyer le résultat à Rong »
  stays one task, the email being its last step. Tasks only when different sessions carry the
  parts, or when a part waits on a third party.
- **A task is not split**: its pieces become sibling tasks under its theme (no third level).
- **Each fragment has one target**: a task (`fragments`) or the theme (`parent_fragments`). Its
  words stay: rephrase (order, infinitive verb added), never cut. A word may move into a field
  (« Thierry : envoyer… » → `attend:Thierry`), but a weekday moved into `due:` stays in the label
  (« lundi » is not in `2026-11-02`).
- **A date in parentheses with a name** (« (Caroline, 28/10) ») says who spoke and when: not a
  deadline. A task gets its own `due:` only if its fragment names a real deadline (« lundi
  02/11 », « d'ici le 05/11 », « la semaine du 09/11 » → that Monday); otherwise it inherits its
  theme's `due:`.
- **Context** (an attribution, « (regroupement validé par Caroline, 27/10) ») goes into the
  theme's note or label; a fragment that is only a state (« accès ShotGrid confirmé ») goes into
  the note of the task it explains.
- Tasks take from their theme `ouvert:`, the axis, the required fields they lack (`après:-`
  otherwise) and the `inherit` keys; never `ref:`.

**Dependencies**: those the text states (« puis », « après », « une fois… », « attendre … avant »),
between sibling tasks (two sibling tasks without `après:` run in parallel) or between themes.

**Groupings and duplicates**: two open tasks on the same subject → a **merge**: keep the more
precise one (`garder`), enrich its label with what the other brings (`label`, the words of
`a_reprendre` that matter), and give the reason the other is dropped (`reason`, required: it
closes « (fusionnée dans #N : raison) » and goes into its bilan); the bilan names the words not
taken over (`non_repris`). Distinct tasks of one piece of work → a **group** under a theme,
existing or new (`{"key", "label", "axis", "fields"}`). Two parallel tasks of different projects
(ROB and DET) are not duplicates.

**Grouping a flat axis** (#284): an axis listed in `axes_a_plat` has many tasks that are neither
theme nor task: nobody sees its subjects. Read **every** task of that axis, then propose one
theme per subject, with its tasks:

- Start from `regroupements`: each lead has its subject (`sujet`, `nom`: the expression as
  written), its `enfants`, and a `mere` when a task is cited by the others (« (id:213) »: it
  becomes the theme) or an existing theme carries the subject. These are leads (on the original
  case, 3 of 4 proposed pairs were right, a third of the subjects were found): rename, merge two
  leads that are one subject, split one that mixes two, and place the `seules` (tasks without a
  shared expression) by reading them.
- **Name the theme by its subject, never by an action**: « Carte de setup », « Pages d'arrivée »,
  « Garde-fous des écritures MCP », not « Corriger la carte ». 2 to 8 tasks (the doctor flags
  more than 8); a task that fits no subject stays standalone.
- **The theme's axis is its tasks'**, with code: never one group across two axes. `apply` gives a new
  theme its tasks' axis and refuses a task of another axis. Without code: « Arranging the subjects », below.
- **`après:` stays between sibling tasks**: a lead's `apres_hors_groupe` lists the tasks whose
  `après:` points at an open task outside the group. Bring that task into the same group, or link
  the two themes instead and drop the task's link (`after` with `drop`); `apply` refuses an
  `après:` it leaves between two open tasks of different themes.
- **Look for duplicates inside each group**: two tasks of one subject that say the same thing under
  two names (« kill switch par catégorie d'écriture » and « bouton Tout arrêter ») → a merge with
  its reason, even when `doublons_possibles` missed the pair.
- Validate one question per proposed theme (step 5), the message above the form listing the theme's
  name and each task's label (never the form's `preview`, #756), then the merges.

**Arranging the subjects** (RM-833, `mode` « projet » only). In a project without code a theme gathers one subject's
tasks whatever their axes, each task keeping its own, and says where it stands in one sentence.

- The survey helps: `sujets` lists each theme with an open task (`nom`, `axes`, `taches`, `etat`, the sentence or null,
  and `perime`, true when a task was closed or opened since); `regroupements` compares the tasks of all axes in one pass
  (key `tous`, each lead with its `axes`). A new theme takes the most frequent axis of its tasks.
- Read every open task, then propose the **whole** arrangement at once: `groups` (an existing theme, or a new one
  named by its subject), each with its `state`; `states` for the themes you do not touch but whose sentence is missing
  or outdated. A task that fits no subject stays alone. A sentence follows the `tasks` skill's rules: plain French,
  140 characters at most, no task number, nothing the tasks or a source do not say.

  ```json
  {"survey": "<scratchpad>/survey.json",
   "groups": [{"parent": {"key": "n1", "label": "Devis du client", "fields": {"nom": "Devis du client"}},
               "children": ["21", "23"], "state": "Le devis est prêt, il reste à l'envoyer."}],
   "states": [{"id": "20", "text": "Le budget est validé, les archives suivent."}]}
  ```

- Show it, nothing written:

  ```bash
  python3 "<skill folder>/scripts/audit.py" arrange <project folder> --proposals <scratchpad>/proposals.json
  ```

  It prints each subject with its sentence and its tasks by name, then « Sans sujet », without a number. It refuses a
  subject left without a true sentence, and any section other than `groups`, `after`, `states` and `inherit`: splits,
  merges and closures keep their own questions.
- **One question for the whole**: that text as is in the message above the form (a private Artifact and its link when it
  is over 40 lines), then « Ranger ainsi (recommandé) », « Laisser tel quel ». What the person corrects in writing is
  fixed and shown again. On a yes, `apply`, the same file. From then on the `tasks` skill files each new task alone.

**Lots** (#792): read every theme and every task that names a lot, starting from three leads.

- `lots_possibles`: one per open theme (not already carrying `lots:`) whose open, free tasks (`taches`, two at
  least) look like the steps of one result: chained by `après:` among themselves (`raisons`: `chaine`), or under one
  `spec:`, the theme's or shared by two of them (`spec`). `prises` lists its tasks held by a session, `closes` its done
  tasks. A lead, not a verdict: apply « Task or lot? » (the model, above). Same goal and « fini quand »: propose
  `lots`. Each could be wanted alone: they stay tasks under their theme.
- `lots_attendus`: one per open task whose label or note names a lot not yet ticked of another task with lots
  (« lot D de #774 », or « lot D » with `après:` on that task), read in that task's fiche (`attend`, `lettre`, `nom`,
  `fini_quand`). Propose `unlots`: the lot becomes a task of its own, and the waiting task waits on it (`after`, the new
  `key`, and `drop` of the task with lots).
- `lots_dans_le_libelle` (RM-412): one per open task whose label lists its own lots (`lettres`) while no fiche shows them, so
  the panel shows none. Propose to write them, from the label and nothing else: `tasks.py write`, op `update` with `lots`
  (`name` and `done_when` of each, `resume` when the task has none). `prise: true`: a session holds the line, tell it.

**`lots`**: one lot per result, never one per old task (RM-857). Lines with the same goal or the same files are first
joined (`merges`, one kept line per result, its « fini quand » covering the others), then the few kept lines become the
lots. `task` is an open line (a theme that becomes a task with lots, or a task) or a new task (`{"key",
"label", "axis", "note", "fields"}`, as in `groups`); `lots` lists the lines that become its lots, in order: an open
line is a lot to do, a done line (its id in `ROADMAP-fait.md`) a ticked lot. `name` (else the line's `nom:`, else its
label) and `done_when` are optional. Letters follow those already in the fiche's « Lots » section. The fiche is the
task's `fiche:`, else the proposal's `fiche` (a path from the project folder), set on the line and created when
missing (« # <label> », then « ## Lots »). `apply` writes the section, sets `lots:<ticked>/<total>` on the line, closes
each open line poured in « (devenue le lot B de #N) » with its bilan, points every `après:` that named it at the task,
and moves its own `après:` outside the lots onto the task. A line that waited on someone keeps it (RM-412): its lot is
written « <name> (attend Linda) », plus a line « À toi · lot B : <name> » when that person is `me`; when every open lot
waits on the same person, the task gets `attend:` too, unless it already has one. Refused: a line held by a session, a line with tasks under
it, the task itself among its lots, a theme that would keep an open task outside its lots (pour it in too, or move it
with `values` `parent`), a task without fiche and no `fiche`, more than 26 lots.

**`unlots`**: the lot `letter` (not ticked) of the task `task`'s fiche becomes a new line `key`: `label` (else the
lot's name and its « fini quand »), `note`, `fields`, under the task's theme, on its axis, the required fields it lacks
taken from the task. Its lot line becomes « - Lot D sorti en task #N : <nom> » and `lots:` is counted again (removed
when no lot is left). A lot « (attend Linda) » gives its task `attend:Linda`, and its « À toi » line goes. The tasks that waited on it are linked through `after`.

**Missing summaries** (RM-412): `resumes.manquent` lists every open task without a plain summary (`task`, `nom`, `prise`),
`resumes.tenus` says whether the project already has its `fiches/` folder. Propose the pass in one question:
« N tasks n'ont pas de résumé : je les écris ? ». On a yes, read each task (its line, its fiche, what it names) and
write them all in one `tasks.py write`, one `update` with `resume` alone per task, in the form the tasks skill gives (« resume »): two or
three everyday sentences, never the label shortened. A task you cannot explain simply is asked about, never guessed. A
line held by a session (`prise: true`) takes its first summary too: only its file is written. **The first summary
creates `fiches/`, and from then on `check.mjs` and `tasks.py` require one of every open task**: when `tenus` is false,
write them all in the same pass, or none.

**Other gaps** (`sans_resp`, `a_relancer`, `parent_introuvable`): one value per task, taken from
the text, in `values`. A theme whose tasks are all done goes in `closures`. Dates are not
values any more: they are per-task questions (step 4).

## 4. Per-task questions and proofs

The survey's `questions` hold one question per task, already sorted by priority (the `prio:oui` tasks first;
a task counts its theme's), each with its `options`, the recommended one first, each option
carrying its `operations` for `tasks.py write`:

| `kind` | When | Options |
|---|---|---|
| `late` | `due:` before today | reschedule to next Monday, done, pause, drop |
| `undated` | no `due:` (a theme with an open task never is) | date to next Monday, done, pause, drop |
| `name` (key `noms-<parent>`, #598) | open tasks whose `nom:` repeats their theme's name | rename them to the proposed names (`update` of `nom`), keep the names |

The recommendation: a proof lead → « Faite » at the lead's date; more than 30 days late → « En
pause »; otherwise the date. A line taken by a session only offers reschedule and done; a theme
with an open task only offers two dates. **Pause** (#159): `due:` becomes the resume date (the
Monday after four weeks), the task moves to « Plus tard », its note says « (en pause depuis le
JJ/MM : raison) ».

**Names that blur** (#598): `noms_confondus` lists, per open theme, its open tasks whose `nom:`
repeats a subject word of the theme's name (`repris`) or equals it (`egal`), with the proposed name
(`propose`: the task's name without the theme's words, « Fichiers de la fiche » → « Fichiers » under
« Fiche d'une tâche »; `null` when nothing of its own is left, to name by hand). Its `name` question
renames them through `tasks.py write`, which refuses a new confusing name.

**Look for proof** where `preuves` says, before asking about a late task:

- a **path**: the survey's `pistes_preuve` lists files dated between the task's opening and today
  that carry most of its words. Read each lead;
- a **source** `<source>:<query>` (`gmail:in:sent`): through the session's matching connector;
  without one, say so;
- `#<title>`: the section of the `regles` file, which says where to look;
- nothing declared: with code, `git log` and PRs.

A **clear** proof (the email sent, the deliverable filed) → the `done` option, `date` = the date
of the proof, `proof` = what proves it and where; adjust the option if you found it elsewhere. A
**partial** proof → a `partial_proof` question: « Cocher », « Laisser ouverte », « Réécrire sur ce
qui reste ». Correct an option when the context says better (a closer call day, the project's
`regles`), and say so.

**Frictions** (#462): the survey's `frictions` is the reading of the bilans (`scripts/frictions.py`, the
journal `tasks.py` writes at each closure): each cause of the closed list crossed with the bilan's `lieu`
and `type`, over the last 28 days. `tableau` counts them; `propositions` holds one question (`kind`
« friction ») per crossing that came back three times since its last proposal, three at most, the rest
in `a_suivre`; the recommendation « Ouvrir la tâche » carries its `add` operation (its label ends with the
friction's mark, « (friction <cause> · <lieu> · <type> : #a, #b, #c) », which restarts the count), and
« Pas maintenant » has no operation: after it, run `python3 "<skill folder>/scripts/frictions.py" <project
folder> ecarter <key>`. A journal not yet sorted (no `lieu` nor `type` columns) is read anyway: its
`message` says so, and causes are counted alone (`tous`); `hors_liste` shows the causes outside the list,
never proposed. Say the `message` in the report.

**One version of each rule** (RM-913): `scripts/memoire.py`, for a project that has `docs/memoire.json`. Before writing a
decision, `voisines <project folder> <file>` lists the decisions and rules on the same subject; `controle` refuses one that
does not say what it replaces, who took it and from where, and the project's `check.mjs` runs it. The weekly rereading of the
memories belongs to Maestro (`clore.md`). Not part of the survey.

**Measures** (RM-732): the survey's `mesures` reads `ROADMAP-mesures.csv` (one row per session and per day, Mac and
cloud, written by the `mesures.py` script of the `tasks` skill) over the last 28 days: `roles` (sessions, calls, tokens
read and their share, compactions, refusals, reminders and tool errors, by role and place), `sans_methode` (tasks led
without a single method skill) and `essais` (what the sessions say they really tried). It carries no question: say in
the report the two or three figures that stand out, and open nothing for them on your own.

## 5. Validate

Through the multiple-choice form, the recommendation first, **four questions at most per round**,
each readable on its own (the task's label in it, never « the previous one »); the person may
answer in writing, and their answer corrects the proposal:

1. Pending questions (step 2), in priority order.
2. **Inheritance**, one question: « Les tasks reprennent de leur thème : fiche, projet, dept ? ».
3. **One bundle per question**: the message just above the form shows the theme and its tasks, one
   line each with `due:`, `resp:`, `attend:` and its `après:`. « Découper ainsi (recommandé) », « Laisser tel quel ».
4. **One question per merge and per group**, both labels in the message above the form; without code, one single
   question for all the groups (« Arranging the subjects »).
5. **One question per task with lots and per lot given back its line** (#792): the message above the form shows the
   task, then each lot (letter, name, « fini quand », the line it comes from), or the lot and the task that waits on it.
   « En faire les lots de #N (recommandé) », « Les garder en tasks » ; « Sortir le lot D en task (recommandé) », « Le
   laisser lot de #N ».
6. **Dependencies** outside bundles, by group; the **other gaps** and the **conformity lacks** (step 1)
   that no earlier question settled, one question per type.
7. **The per-task questions** (step 4), in the survey's order.
8. **The frictions** (step 4), each question's `soucis` in the message above the form.

What the person reviews (a bundle, labels, `soucis`) is written in the message, just above the form;
the form carries only the choice, never a text to review in an option's `preview`: the plugin refuses
such a form (#756).

On a large roadmap (more than 40 bundles or 60 tasks), offer a scope first (an axis, a flat axis
to group, the longest bundles, the late tasks); the scope the person names wins. Drop from the JSON what is refused,
fix what is changed.

## 6. Write

**Structure** first:

```bash
python3 "<skill folder>/scripts/audit.py" apply <project folder> --proposals <scratchpad>/proposals.json
```

A refusal (« Refusé : … ») leaves nothing written and names the problem: a fragment without a
target, a lost word, the roadmap changed since the survey (run the survey again and redo the
proposals), a line taken by a session, an unknown id, a loop, a wrong date, a task on another
axis than its theme (with code), a state sentence out of rule, an `après:` between two families, a merge without its reason, a lot out of rule (« Lots » above). Fix and run again.
Otherwise it shows the bilan as is: bundles split and tasks created, fragments found (n of n),
groups, merges, closures, dependencies, values, tasks with lots and lots given back their line (with the fiches
written), counts before and after, ids created, backup (the fiches included).
When the project declares `ecriture`, it writes nothing and prints the lines: hand them to the
project's tool, as `ecriture.consigne` says. The fiche lines of `lots` and `unlots` are printed too (under the fiche's path):
the project's tool writes the roadmap, the fiche is written by hand, in the same pass.

**Answers** next, through the `tasks` skill (it follows `ecriture` itself): run `tasks.py context`
again (the structure changed the roadmap), put the chosen options' `operations` into
`<scratchpad>/operations.json` (`{"context": …, "operations": […]}`), then `tasks.py write`, dry
run first, then `--apply` or the project's tool, as the `tasks` skill says. Never write those
lines another way.

## 7. Check and report

1. `python3 "<onboarding skill folder>/scripts/onboarding.py" verifier <folder>`
   (« Conforme au format. »).
2. In a repository: a commit of the roadmap files only (`ROADMAP.md`, `ROADMAP-fait.md`,
   `ROADMAP-bilans.csv`, `ROADMAP-questions.json`, `fiches/`), on `main` in the main checkout with code,
   then push. Backups are not committed; offer to delete them once the roadmap is read in the panel.
3. The report of what is missing (#567). Run the survey again (the roadmap changed), update the verdicts,
   then:

   ```bash
   python3 "<skill folder>/scripts/audit.py" report --survey <scratchpad>/survey.json --verdicts <scratchpad>/verdicts.json
   ```

   It is refused (« Refusé : … ») while a rule has no verdict, a verdict is unknown or a required note is
   missing: fix `verdicts.json`, never drop a rule. It prints, in French: the rules read out of the total,
   the grain applied, the open tasks counted (conforming, with a gap, with a lead only), what each task
   lacks, the leads, and the table of rules with their verdicts. Give it to the person as is.
4. A short report, in French: what was written (the bilans), what was refused and stays a gap,
   and the pending questions' summary line (« Questions en attente : 3 (prioritaires : 1, sans
   priorité : 2) »).

## Unattended (scheduled task)

When a scheduled task runs the audit (the prompt says so) or nobody can answer, show no form:

1. Survey; look for proofs (step 4). Write only the `done` operations whose proof is **clear**,
   through `tasks.py write` (step 6). Apply no structure change.
   Missing summaries (RM-412): with `tenus`, write those that are clear from the task's own text; without it, only when
   every one of them is clear, otherwise none. What is left waits as one `structure` question, key `resumes`, whose
   options carry the `operations` already drafted, or none.
2. Every other question waits: the survey's `questions` you did not settle, the `partial_proof`
   ones, the `frictions` propositions as they are, and each structure proposal as a `structure` question (a `lots` or `unlots` one included; the arrangement of the subjects as a single question, RM-833; its options carry `proposals`, a
   piece of proposals.json, instead of `operations`). Write them to a JSON list and add them:

   ```bash
   python3 "<skill folder>/scripts/audit.py" pending <project folder> --add <scratchpad>/questions.json
   ```

   A key already waiting is replaced, so the next run asks the latest version. When the `regles`
   file names another place for pending questions (at Blur, the `_inbox/` sas), put them there,
   as it says, instead.
3. The verdicts are written all the same, and `report` run (step 7): its output opens the report. A rule
   that needs the person to be checked is `non_verifiee`, with why.
4. The report ends with the `resume` line `pending` prints: how many questions wait, by priority.
   The next attended audit asks them first (step 2).

## What the skill does not do

- It never reopens, renumbers or rewrites a closed task.
- It does not touch a line taken by a session, except its values, dependencies, reschedule and
  done.
- It does not carry over a recurring task (`tous:`): the panel does (« Marquer faite »).
- It never writes next to the project's tool when `ecriture` is declared.
