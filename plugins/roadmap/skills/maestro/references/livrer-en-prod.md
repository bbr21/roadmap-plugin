# Delivered by a script: any author, and a project where merging puts online (RM-894)

Follows « Delivered by a script » of `references/fusionner.md`, whose rules and gestures hold here too.

## Whoever wrote the PR

The script does not look at the model. A PR written by another one (Codex…) goes the
same way, with no call to a model, when it carries the same things, posted from the PR's own account: a comment that
opens on « prête à fusionner », the **Compte rendu**, the « Tests lancés » fold when the impact map names tests, the `Bilan`
fold. Its author gets no right from it: the script merges.
Sent back, the reason is a comment on the PR; no message wakes an author that is not Claude, so Maestro reads it under
« Livré par le script… » and the person resumes it.

## When merging puts online

For a project where a merge is a deployment: nothing red may reach `main`. The roadmap's folder declares, in `livraison`:

| Key | What it says | Without it |
|---|---|---|
| `avant` | the complete check, run **before** the merge; it excludes `chemins`, `suite` and `publier` | the form of `fusionner.md` |
| `code` | the clone of the code, an absolute path, when the roadmap lives in another repository | the same folder |
| `en_ligne` | the command that waits for the deployment's answer, `{sha}` in it | the line closes after the merge |
| `en_ligne_bons` | its good exit codes | `[0]` |
| `sans_en_ligne` | fnmatch patterns: a PR that changes only these files deploys nothing | every PR is watched |

`<main folder>` in the gestures of `fusionner.md` is then the roadmap's. What differs:

- **One PR at a time.** The script builds the tree the merge would make (`main` read at that instant), puts it in the
  gardien's test copy (`Gardien-<code>`), runs `avant` there, reads `main` and the PR again, and merges only if that tree is
  still the one it tested. Leave it that copy while it is at work; uncommitted work in it stops the script, nothing is lost.
- **A red check** merges nothing and goes back to its session; the next PR goes on. Cut at its time limit, it wakes you.
  The message names each step the check prints as `FAIL <duration> <step>` (`FAIL 2 s check:lint`), never the waiting
  messages of the Mac's test queue; failures printed another way are only quoted by the last three lines (RM-907).
- **A bad or missing answer of the deployment** wakes you, the line stays open and nothing else goes out: a fix PR of the same
  task (it goes alone), a revert (the gesture is in the message; the reverted PR's line stays open and the PR that reverts
  closes nothing), or `relancer`, which checks again. You saw yourself that it is good: `relancer <main folder>
  --en-ligne-bonne`. The script never rolls production back: that stays the project's own gesture.
