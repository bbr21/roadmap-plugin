# What the Roadmap panel does for Maestro

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

- It keeps the findings a sub-session writes in its report (#531) and hands them to Maestro with
  every message until they are in the ledger, then repeats the ledger's findings without a fate
  (§ 3, « Findings »).
- The gardien (#528, § 7): a session's « prête à fusionner » and « clôture partielle proposée » go to the open
  gardien of its Maestro (a session Maestro launched, titled `Gardien …`, not archived), or of the project when
  another Maestro launched it (RM-871); otherwise, or if that
  message is refused, to Maestro; the gardien's own ends of turn notify nobody. The cloud wake-up (#496) is read by
  the gardien, and by Maestro again once the gardien has read nothing for 3 minutes. A Maestro's first task card in a
  code project without an open gardien gets the reminder to post the gardien's card; a gardien card passes without
  `#N ·`, a second one is refused. After a merge or a publication in the gardien, the command's result reminds it
  to write its line to Maestro.

- It recognises Maestro by its title « Maestro … » (or by the alias « Lot … » of old titles), by
  the mark set when the person says « Maestro » in it, or by its launched sessions still open (at
  least two).
- « Maestro » said in a session that is not a task renames it with the project's short name (#597,
  `maestroProjectTitle`), once; refused, it hands you the `set_session_title` to make. Named so, the
  session is recognised by its mark, which no longer expires.
- Its message at a sub-session's end of turn carries the fixed block of a « prête » report (#537),
  read in the session's own answer, sub-bullets included, and says what is missing from it (§ 3,
  « Read the fixed block »); its « Pour <la personne> » is handed back at the person's next turns
  until said (#640).
- « Maestro, <une demande> » that is neither a keyword, nor an axis, nor a state word (`scan`,
  `état`, `on en est où`…) is a request (#250): its brief quotes it first and gives the path of § 1
  (search with near spellings, frame by form, line, card, execute nothing, the ▶ on a refused card),
  without the launch menu nor the ready cards.
- On the person's turns in a Maestro session (never in a sub-session, nor on a woken turn), a turn
  that acted in the browser, wrote through a platform MCP or wrote a file outside the roadmap, its
  bilans and the temporary folders (scratchpad, `/tmp`) gets a one-sentence reminder at its end: propose the sub-session instead (#250).
- Its brief (« Maestro ») counts only its own sessions: those of another open Maestro fit on a
  separate line, with nothing to remind. « Attendent la réponse » means idle with an open
  question (form, end-box question, « attend une réponse : … » at the top of the recap), quoted in
  full; idle without a question, the session is « au repos, aucune question » (#121).
- It never marks it « en cours » on a task, and does not offer it archiving when the number in its
  title gets ticked.
- A line opened by Maestro reminds it to launch its session instead of coding it.
- The ▶ launched from Maestro puts the Maestro clause into the sub-session's brief.
- Any session creation asked for in a sub-session or further down (New task card, `offer`,
  `user_asked` launch) does not stay there: it goes up to the root Maestro (§ 3); an `offer`
  without a brief or a `fork` card goes back to the sub-session, to be posted again as
  `own_initiative` `fresh`.
- Each sub-session records its step list, its pending question and its last recap; at each of the
  person's messages, Maestro receives the children stuck for 15 min and those to archive (§ 3,
  "Check in").
- Partial closure (#245, § 6): in the children's news, a finished sub-session whose line still
  waits on a third party comes at once (« clôture partielle »), and one ready for 15 min whose line
  is still open recalls the rule; the state « clôture partielle proposée » of a sub-session's
  message asks Maestro to write both lines; the Maestro clause gives the rule to the sub-session,
  and its end-of-turn reminder recalls it when it says its task finished while its line waits on
  a third party.
- Each sub-session notifies Maestro by message of the status in which it ends its turn, when it calls for a gesture
  of Maestro (RM-879), and of its form question, once per status, even while others are still running (§ 3,
  "Act on its message", #131).
- It recognises a Maestro turn woken by a session (§ 3, #133): it reminds it to write nothing
  except a need of the person, does not ask for the block, does not send its end-of-turn reminder
  as a message, and refuses once the box that asks a pending question again. It also refuses the
  end box without a question while Maestro's step list has an open step (it would tick all of it).
  On the person's turns, its ADHD-mode reminder asks for the stable marker
  « Maestro · N en cours · N t'attend ».
- It refuses any end box that asks to archive other sessions (« Archiver #A ? »): the panel archives them (§ 6, #267).
- It does not restart a sub-session with the reminder « la roadmap n'a pas bougé »: Maestro keeps
  its line (#124). It refuses its end box « Archiver cette session ? » while its line is open, and
  gives it the « close » sentence for its conclusion once closed; it flags to Maestro a sub-session archived before its
  line was closed (§ 6).
- It refuses once the end box that asks again to launch a card posted in the turn or a linked
  session already running (§ 2, #122).
- Maestro's brief and the children's news remind it to keep its step list (§ 3); it no longer asks
  for a card (#97 removed by #104).
- After a publication whose message cites `#N` open (#634), it adds to the command's result the
  closing instruction (§ 6: `done` with `version` and `check`, `vérifié:non`, no test card) and refuses a
  `Tester #N · X.Y.Z` card; in a test session still open from #366, each of the person's messages gets the relay
  rule, its « c'est bon » going to Maestro for `verify`.
- After a merge into `main` or a publication, it reminds Maestro to send its step list again and
  say its recap line (in the command's result), then says it again at the end of the turn if the
  list has not moved (§ 3, #136); it refuses its « à archiver » end without the table of its tasks
  (§ 6).
- Any session, Maestro included, that works (at least two tools in the turn) without having posted
  a step list gets a reminder at the end of the turn, with or without code (#98, #104).
