---
name: reglages-session
description: "Reads and changes the session settings the roadmap plugin injects at each session start: questions through the AskUserQuestion form, ADHD mode (almost nothing during the work, then one end message: verdict, state table, what was checked, what is left and who does it) and answers in French. Turns them on or off for the session's project, each project its own, in ~/.claude/reglages-session.json, and repairs that file when unreadable. Also opens the Réglages pane (/roadmap settings). Triggers on « mes réglages de session », « coupe le mode ADHD », « arrête les questions en formulaire », « réponds en anglais », « quels réglages sont allumés », « mes réglages sont illisibles », « coupe le cloud », « autorise le cloud ». Not for the panel options (me, autoOpen, theme, launchBypass…), changed in that pane or the plugin menu, nor for a project's rules, which live in its CLAUDE.md."
---

# Session settings

The person speaks French: talk to them in French, and keep the setting names and the pane's
labels in French, as the plugin shows them. Only this skill is in English.

The `roadmap` plugin reads `~/.claude/reglages-session.json` and gives its text to the model at
the start of every session, after `/clear` and after a compaction. On a Team or Enterprise
account, where its start hook is skipped (#116), the text goes with the first message, and with
the message that follows a compaction, which the plugin detects from the shrinking context (#119).
A setting changed during a session (the pane, this skill, another session of the project) comes
back at the next message of every open session of the project: the block given again replaces the
previous one (#119). Since RM-879 the start block states each rule once, some in short; when the
full form of a rule is needed, it is below, or in the `roadmap:mockups` skill for the mockups. One line of ADHD mode comes with every message. Three settings,
all on when the file does not exist. The old `autonome` setting is gone (RM-857): its behaviour is everyone's, its value
in a file is ignored.

| Key | What it asks for |
|---|---|
| `questions` | Every question to the user through the AskUserQuestion tool, never in free text: two to four mutually exclusive options, each with its trade-off, the recommendation first, marked « (recommandé) », four questions at most per send. Except when the request comes from the user (a question, « je ne comprends pas », « explique-moi »): the explanation is written as text, the turn stops without a form, and the question comes back only after their answer. Never a question for a gesture a tool does: an app pane that is closed or hidden (browser, file, diff, terminal) is opened by the session itself (`preview_start`, `mcp__ccd_view__show_pane`). When off, Maestro's menu (« Je lance lesquelles ? ») is also asked in text (#119). |
| `adhd` | The only rule on the shape of messages (RM-906, validated by the user on 2027-01-02; it replaced #275's verdict-and-quotes layout and #778's simple recap; its text: `messageRule`, `hooks/parse.ts`). Almost nothing is written during the work: the « Cadrage : … » line and a question that blocks; a turn the user did not start and that brings them nothing ends without any text. Then **one end message**, after the last tool call (end box included), nothing after it: 1. the verdict, two sentences at most, the first in bold; 2. a state table, one row per subject, 🟢, 🟠 or 🔴; 3. `**Ce que j'ai vérifié**`, bullets with their numbers; 4. `**Ce qu'il reste à faire**`, a numbered list where each item says who does it (`1. **Toi** : …`, `2. **Maestro** : …`); 5. the recommendation in one sentence, then the link. An empty part is skipped; a short answer stays a few sentences; a table or an explanation the user asks for is given whole. Ready: two sentences, `**C'est prêt : <ce qui change>.**` then who does the next step. What Maestro and the scripts read (state, `**Compte rendu**`, tests, `Pour Maestro : …`, findings) is never in it: it goes first in a comment of the PR, or without a PR through Bash, `cat <<'ROADMAP'`. The line closed (read in ROADMAP-fait), the ✅ recap is the only end message: `---`, `### ✅ #<id> · <la task> : c'est livré`, `**Ce qu'on a fait.**` and three plain sentences, then the rows `Livré` (when and where, in everyday words), `À essayer`, `En route`, `Reste à faire` (who: what); blocked: `### ⛔ … : bloquée`, one sentence, `Fait`, `Bloque`, `Reste à faire`. Before it, without Maestro, the end box « Archiver cette session ? » with « Oui, archiver ». Maestro follows the same rule: its table has one row per task, a need of the user is said once, its lot delivered ends on `### ✅ Maestro · <le lot> : tout est livré` and the table `| Task | Ce qui change | Version |`. No check sends Claude back after its message: what a posted report lacks is said with that post's result, before the end message, and any other reminder waits for the next message. When off, nothing limits the length of answers. |
| `francais` | Answers in French, recaps and end box included. |

**After the framing** (« Après le cadrage », RM-857; the old `autonome` setting, now stated in every session, not a setting):
the person answers the real choices at the start, in the task's session, then the session goes alone until the publication.
A technical question, a tool or a reasonable default follows Claude's recommendation, said in one line; a read or a check the work makes useful, with no outside effect
(nothing sent, spent, deleted or written in production), and a small fix in the task's own files are done in the turn, never
offered (« réponds X et je commence »); how the task is split is Claude's call, said in one line (one PR by default whatever its size, any cut with its written reason; same files, same PR), and « plus simple ? »
is answered and applied in the same turn; an architecture choice
with no effect on what was framed is settled too and written in the decision log, the way the head of `docs/decisions.md` says
(one file per decision in `docs/decisions/`, or a dated entry); a real structural choice found on the way,
the vision or a non-goal touched, is asked and holds back only the piece it touches. What always waits for the person: removing what they asked for or validated, a visual choice not validated yet (a render validated on its mockup merges and publishes
without a second yes: the session's form or the PR text is the trace, RM-871), a spend or a campaign,
a message in their name, a secret, a deletion with no way back, Claude's permissions. Merging and publishing (a plugin release,
a deployment, a push of `main`) are allowed in advance: no session asks « je fusionne ? » or « je publie ? »; it does it, by the
project's rule, then says so in one line. In a code project, Maestro launches on its own the ready tasks, as many as there are free places
(« Départ seul »). Launching an idea a session proposes, and archiving outside Maestro's closing rule, still need the person's click.

The plugin also states, in every session, the rule **« Maquettes avant un choix visuel »**: 2 or 3
mockups on the project's design system, the person chooses, only the validated version is coded
(#96, #322); mockups are interactive pages served over http, and a split choice ends with a final
clickable mockup (#369). In a code project, the coded render is then compared to the validated mockup on the
published version (#357, #396): the capture of the real render next to it, taken by the user on the session's exact instruction
and posed by `fidelite.py poser --capture` (skill `roadmap:maestro`, in the chantier's folder; #377), each gap opening its
correction task, `fidelite.py verifier` green. The proof holds nothing back (#455): the task closes at its publication and
its proof is a task apart, « Prouver la fidélité de #N » (`attend:`, `après:-`). A session that says « prête à
fusionner » without it gets a reminder at the end of its turn.

The plugin also states, in every session, the **starting framing** (« Cadrage de départ », #303):
at the start of each task (▶, Maestro card, request in the conversation), before the first gesture
that codes or executes, the session rereads the line, its fiche and its folder, then decides.
Nothing ambiguous: it says so in one line and goes. Otherwise one AskUserQuestion form of one to
four short questions, only those whose answer changes what it will do (rendering and style,
architecture, scope, what is already in place), the recommendation first, a `preview` when an
option is visual (a layout, never a text to review: that goes in the message, #756); then the agreement in one line, and only then the work. A brief that already
carries a framing (Maestro's) is not framed again: only what is missing is asked. It is not a
setting and never goes away: an obvious question is not asked, a real structural choice is, in the task's session, and
a point left open (« à trancher ») always takes the form (RM-857).

The plugin also states, in every session, the rule **« Le modèle simple d'abord »** (#647), and
repeats it in one line with every message the person types (`simpleModelReminder`), ADHD mode or
not: before any question to the person about an anomaly (a line, an ID, a setting, a figure that
does not fit), the session writes the simple model of the subject as a small table, in the
person's own words, and checks the anomaly against it; what does not fit is first an error, an
omission or a copy leftover, checked before asking; a question about an anomaly states the fact in
one sentence, without tool jargon, then yes or no, with no « recommended » option that assumes an
intention (on an anomaly it wins over the `questions` rule: the form keeps two options, « Oui » and
« Non »); three complications in a row on a simple subject send the session back to its starting
point, said in one line; at the second « je ne comprends pas », back to the table; a decision is
written in a lasting file only once the person has seen the simple model. Origin: AAFES #794, on
2026-11-25 (a Black Friday tab copied from Holiday kept 92 lines of campaign 2690; the right answer
was « non, reste de copie, je retire »). It is not a setting: it cannot be turned off.

The plugin also states, in every session, the rule **« Lire la source, jamais la mémoire »** (#680),
repeated with every message the person types (`sourceFirstReminder`): what was sent, said, set or
spent is read at its source (Slack, the sent email, the platform, the file on disk) before it is
asserted, never from a draft, a note, memory, a summary or a brief; a source read in part does not
prove an absence; what was not read is written « pas vérifié ». At the end of a turn whose message
asserts a send or a state (« envoyé », « est parti », « en pause », « actif », « dépensé ») with no
tool reading a source during the turn, the plugin reminds it once (`sourceClaimReminder`). Origin:
Sharp Cowork #608, on 2026-11-30. It is not a setting: it cannot be turned off.

The plugin also states, in every session, the rule **« Un défaut bloquant livre son plan »** (#811),
repeated with every message the person types (`blockingPlanReminder`) and in the Maestro clause of
briefs: a session that marks a blocking defect, or ends on « ne marche pas », reads in the code or
the source what is missing, writes its plan in the same turn in the project folder (a table maillon /
aujourd'hui / à faire, what is reused, what « fini » means), links it in its message and tells
Maestro « Pour Maestro : lance #N, plan ici, ordre avec les autres tasks »; « ne rien corriger »
forbids coding the fix, not writing this plan. At the end of a turn whose message says « bloquant »
(not quoted, negated or in code) or whose verdict says « ne marche pas », without a plan link or that
line, the plugin reminds it once (`blockingPlanNote`, not in Maestro). Origin: adBricks #804, on
2026-12-21. It is not a setting: it cannot be turned off.

The plugin also states, in every session, the rule of **gestures outside the code** (#82): a
gesture a task requires outside the repo (scheduled task, setting of a service, form) is done by
the session, first through an MCP connector or an API, otherwise in the browser pane, never as a
text to paste. It is not a setting: it cannot be turned off. It is done without
confirmation (RM-857), under the model's safety rules.

## The Réglages pane

`/roadmap settings` (old name `/reglages`), the « Réglages » button of the Roadmap panel, and this skill when it is launched open
the plugin's pane: the « Claude et toi » section holds the session settings of the current
project (its scope names it: « ce projet (Roadmap) · au prochain message »), On and Off side by
side; then the plugin's options, in three sections (« Sessions lancées », « Roadmap »,
« Panneau »). A line's ⓘ opens its explanation below it (#118). The user changes a setting there
with one click; the pane also follows the file when this skill writes it. After a change made
here, tell them the pane shows it. Typed alone, `/roadmap:reglages-session` opens the pane, in one
line, without running through the skill.

## The file

```json
{
  "francais": true,
  "projets": {
    "~/Projects/Roadmap": { "adhd": false },
    "~/Projects/Splitmybill": { "questions": false }
  }
}
```

- Each project has its own settings (#102, 2026-10-29): its block under `projets`, keyed by the
  repo's main checkout written with `~/` (a worktree counts for its project: take the first
  `worktree` of `git worktree list --porcelain`). A block only holds the settings changed in that
  project.
- A setting missing from the block takes the key at the top of the file, otherwise its default:
  `true`. A value that is not `true` or `false` is ignored.
- Outside a git repo, the project is the session's folder. The home folder or `/` is not a
  project: only the top keys count, and they also apply to projects without a block.
- Two blocks for the same folder (`~/…` and absolute): the last one wins; do not create a second.
- Unreadable file (broken JSON): the defaults apply and the session says so.

## The cloud switch

« Autoriser le cloud » (RM-625) lives in the same file, as the key `cloud` at the top, never in a block of `projets`: it
holds for the person, in all their projects. On by default; only `false` turns it off. Off, nothing of the cloud shows nor
starts (no Cloud | Local switch in the task card, no recommendation, no cloud card); a task already in the cloud is followed to
its end. « coupe le cloud », « autorise le cloud »: write that one key, keep the rest, and say that it applies right away.
It is not a session setting: it never appears in the injected text, nor among the three lines below.

## Read

Read the file (`cat ~/.claude/reglages-session.json`); if it is missing, everything is
on. Show the state of the session's project in three lines, one per setting, its name
first.

## Change

1. What to change is clear (« coupe le mode ADHD »): do it without asking. Otherwise, ask through
   AskUserQuestion, following the `questions` setting above: a multiple-choice question
   « Quels réglages garder allumés ? ». The change applies to the session's project; a request
   for another project: its block; « partout »: the top key and the same key in every block that
   holds it.
2. Write the file as valid JSON, in the project's block, keeping what is not touched.
3. Read it back: `python3 -c "import json,os;print(json.load(open(os.path.expanduser('~/.claude/reglages-session.json'))))"`.
4. Say that the change applies from the next message, in every open session of the project (the
   plugin gives the block again there), and in sessions opened afterwards. Apply it right away in
   the current conversation.

## Repair

The start said « illisible »: show the faulty line, rewrite the file as valid JSON with the values
it held, read it back.
