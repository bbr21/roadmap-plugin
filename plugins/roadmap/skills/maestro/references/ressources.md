# Unique resources, the iOS simulator first (§ 4)

Read this file whole before the gesture, and again after a compaction. It is one part of the `roadmap:maestro` skill: « § N » cites
another part, and the table of `SKILL.md` says which file holds it. `<skill folder>` is the skill's folder.

iOS simulator, device, database, deployment, publishing a plugin, test account: only one
sub-session at a time, and Maestro is the one that hands it over. It
hands it over on its own, without asking the person, publishing included, and the sub-session
publishes without asking again (#105, RM-857).

1. The sub-session that needs it says so at the top of its report and ends its turn.
2. Maestro hands it to only one, by message
   (« À toi le simulateur ; rends-le quand tu as fini »), in the priority order of § 5, and says so in the task's step (« · a le simulateur »).
3. The sub-session tests its branch, fixes by itself what the test finds, then hands it back.
4. Maestro hands it to the next one.

In a project with locks (`verrou:` set by onboarding), Maestro is the one that sets the lock on the
designated sub-session's line, and removes it when the sub-session hands back. A sub-session never
takes a resource without Maestro's go-ahead, even if it is free.
