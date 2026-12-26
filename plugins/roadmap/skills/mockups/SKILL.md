---
name: mockups
description: "Designs the mockups of a visual choice from the project's own design system, before the first mockup is drawn: reads the system that .claude/roadmap.json declares (design), takes stock of its tokens, components and patterns, composes each option from them, draws a plate of 8 to 20 numbered versions when the form itself is open (#671), reuses an existing pattern before inventing one, names what it adds as a proposed addition to the system, then critiques the result and has web-design-guidelines review it. Launched by the « Maquettes avant un choix visuel » rule when the project declares a design system. Triggers on « fais les maquettes », « propose 2 ou 3 maquettes », « maquette de l'écran », « refais les maquettes », « fais une planche », and before any mockup page or mockup widget in a project with a design system. Not for a project without a design system (frontend-design gives the direction there), nor for coding the chosen option."
---

# Mockups from the design system

The person speaks French: talk to them in French, write the mockup page in French. Only this
skill is in English.

The roadmap plugin's « Maquettes avant un choix visuel » rule launches this skill before the first
mockup when the project declares a design system (`design` in `.claude/roadmap.json`, #294). It
replaces `frontend-design` there: that skill pushes toward a distinct brand identity and aesthetic
risk, which a tool that already has its system must refuse (#291, #294). This skill gives the way
to compose; the system gives the colors, the type and the components.

Chosen by the user on 2026-11-04 from three series of mockups of the same card, one per skill
(`docs/plans/spike-skills-design/maquettes.html` in the Roadmap repository). It draws on Anthropic's
`design-system` (mode `extend`: a new pattern that fits the existing system) and `design-critique`,
and on impeccable's `normalize`.

## 1. Read the system

Read every entry of `design` (`chemin`, `pour`, `skill`): its README, its tokens (colors, type
scale, spacing, radii, icon sizes), its components and their variants, and its model page if it has
one. When `.design-sync/config.json` names a claude.ai project, that is the published copy. An
entry's `skill` is the project's own charter: launch it too, after this one.

Then read the screen being changed, as it renders today, and its neighbours: the cards, rows and
bands it sits among.

**The renderer's limits (RM-868).** When a constrained kit draws the screen (a Claude Code mod panel,
a native widget set), read what the project writes about it: the « limits » part of the system's
guide (`conventions.md` next to its `config.json`, or its README), else the project's rules on that
screen. Note its units, the margins it adds on its own, and what it cannot do.

## 2. Take stock

Write down, for this screen, before drawing:

- the tokens it may use (by name, never a raw value),
- the patterns its neighbours already use (a card with its head, a row of label and value, a
  band, a pill, a list with rules),
- the kit's units (cells, lines, named steps) and the margins it adds to a button or a framed box,
- what the screen must show: its real content, short and long, empty and full.

## 3. Compose

Two or three options for a whole screen or a flow, each a clear stance with its trade-off, the recommendation first; a plate of numbered versions when the form itself is open (below).

- **Reuse before inventing.** Each option starts from a pattern of the inventory. An option that
  needs something the system lacks says so, and that piece is named as a proposed addition to the
  system, never slipped in as a one-off.
- **One move per option.** What differs between options is one decision (reuse the sibling card,
  borrow a table, cut by typography). The rest of the screen stays as it is, rendered by the
  system's own components.
- **Density is the system's.** Spacing, type sizes and radii come from its scale. No size below
  its smallest step, no new font, no colour outside its tokens.
- **Real content.** The longest real case and the shortest, from the project's own data.
- **Within the renderer's limits.** When the screen is drawn by a constrained kit (a Claude Code
  mod panel, a native widget set), an option it cannot render is not an option: name the limit.
- **In the renderer's units (RM-868).** Every width, gap and margin is a whole number of the kit's
  units or one of its named steps, and the margins the kit adds on its own are drawn: a free pixel
  value makes a mockup nobody can code. Use the system's own bricks when it has them: they are what
  the screen draws.
- **The whole screen around the novelty (RM-868).** Draw the new piece in its place, in the whole
  screen at its real width: header, neighbours above and below, footer. A piece shown alone hides
  its alignment, its weight and the room it takes from the rest.

**A plate of numbered versions (#671).** When the form itself is open (a chart, a card, a component, the layout of a block), do not draw two or three options: draw a plate. One page, everything visible without a click, 8 to 20 versions. Before drawing, restate the brief in three lines (what the form must say, what is forbidden, the reference the person likes) and have it confirmed. Each version is a `<figure data-version="N">` with its number and a title, so the person can answer « la 4 » or « la 11 avec les points de la 2 ». Same data in every version, one thing changes from one to the next, versions grouped in named families. One sentence under each: what it brings, what it costs. Never iterate one version at a time in the final screen: it only receives the version chosen with an explicit yes. After a refusal, ask what displeases, then widen the plate; after two refusals on the same subject, stop and ask for a reference screenshot, or start again from a wide plate. The plate lives at `docs/plans/<type>-<slug>/planche-<sujet>.html`, committed as the record of the choice, and is published, its link given in the message that asks for the choice. Two or three mockups stay for a whole screen or a flow; the chosen version then goes into the final clickable mockup (#369).

The page itself follows the plugin rule (#369): an interactive HTML page in the task's folder
(`docs/plans/<type>-<slug>/maquettes.html`). It clicks (hover, tabs, folds, empty and full states)
and may carry its script inline or next to it, with the system's tokens copied in. Serve it with
`python3 scripts/serve.py <page>` (the script of this skill, which prints an
`http://127.0.0.1:<port>/…` url), open that url with `preview_start`, never `file://` (the pane
shows a frozen copy there: no linked file, no reload), and check it by clicking through it, then on
a screenshot. The « Maquettes » line of the task's sheet does the same at each click: it runs
`serve.py <page> --root <the page's folder>`, which reuses that folder's server or starts it, and
opens the url it prints: the button's server serves the page's folder only, so keep a page's linked
files next to it (`file://` when the script fails or the page lies outside the project).

**Without a browser pane** (a claude.ai cloud session, #409: no `preview_start`, and a server in the VM is out
of the person's reach), publish the same page as a claude.ai Artifact with `publish_version` and give the person its link:
it opens and clicks on the Mac and on the phone (trial #404). Publish each new version onto the same artifact
(its `slug`), so the link stays the same; the page file stays committed in the task's folder. The Artifact url, with the option's anchor, is
what `fidelite.py poser --maquette` takes later. Through the claude-artifacts server (#758): `edit_version` to
change a published page, `publish_version` for a one-file page, `publish_files` only as a last resort (several
files, an image). In the cloud each publish waits for one click of the person, whatever the repository's allow
list says (trial #758): publish once the page is ready, not after every touch. The call freezes the session until
that click, so first comment on the PR, starting with « attend une réponse : accord pour publier <la page> », then
« en cours : … » with the link once it is published (RM-857).

## 4. Critique, then review

For each option, before showing it:

- **Hierarchy**: what the eye reads first, second, third; is that the right order.
- **Consistency**: every value is a token, every element a component or a named addition, and
  similar things look and behave alike.
- **Accessibility**: contrast of every text against its background (4.5:1 under 18 px), hit sizes,
  focus and hover states, truncation of long text.

Then launch `web-design-guidelines` on the page and apply what it finds. Write in the page what the
critique and the review changed, and what they flagged that the system itself would have to change
(a token too pale, a missing size): that goes to the user as a proposal, not as a silent fix.

## 5. Ask

The user chooses on the page, through the question form (AskUserQuestion), the recommendation
first. Nothing is coded before their choice.

Only the exact version the user approved with a yes is coded (#322). A correction (« plutôt X »,
« plus petit », « oui mais… ») is not a yes: redraw the mockup with it, show the new version, ask
« Je code cette version ? », and code only after the yes. The plugin reminds, in the result of the
edit itself, any edit of a render file made without a yes since the last mockup drawn.

When the choice was split into several mockups (one element chosen after the other), end with a
final mockup (#369): one clickable page that gathers the validated pieces into the whole screen.
The user tries it in the pane, and only their yes to « Je code cette version ? » on it opens the
code; a correction redraws the final mockup.
