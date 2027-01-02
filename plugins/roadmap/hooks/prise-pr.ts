// Qui tient la PR (#723, trou 8 de l'audit du gardien #592) : Maestro et son gardien ne fusionnent pas la même PR.
// `prise_pr.py` (skill maestro) écrit `.git/roadmap-prises-pr.json` dans le dossier principal ; ce module le lit.
// Fonctions pures, sans appel au moteur : le garde `gh pr merge`, les lignes du réveil et la reprise passent par
// elles. Il n'importe que `lecture.ts` (qui n'importe rien) : `reveil-cloud.ts` l'importe, jamais l'inverse.

import { NO_RISK, taskLabel, type RiskRules } from './lecture'

export const PRISES_PR_FILE = 'roadmap-prises-pr.json' // écrit par prise_pr.py (FICHIER)

/**
 * Le dossier git commun d'un worktree ou d'un sous-module, où prise_pr.py écrit alors sa copie (RM-903) : la ligne
 * `gitdir:` du fichier `.git`, prise depuis `root` si relative, sans `/worktrees/<nom>`. Autre texte ou absent : undefined.
 */
export function commonGitDir(root: string, gitFile: string | undefined): string | undefined {
  const dir = /^gitdir:[ \t]*(\S.*?)\s*$/m.exec(gitFile ?? '')?.[1]
  if (dir === undefined) return undefined
  const parts: string[] = []
  for (const part of (dir.startsWith('/') ? dir : `${root}/${dir}`).split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '' && part !== '.') parts.push(part)
  }
  if (parts.at(-2) === 'worktrees') parts.splice(-2)
  return `/${parts.join('/')}`
}

/**
 * `script` : le livreur (`livrer_serie.py`, RM-881), qui fusionne, publie et clôt seul la PR qu'il tient. `relecteur` : un
 * autre modèle qui la lit (`relecteur.py`, RM-898), sous sa `session` ; il ne fusionne jamais.
 */
export type HoldRole = 'gardien' | 'maestro' | 'script' | 'relecteur'
export type HoldStep = 'prise' | 'fusionnee' | 'publiee'
export type PrHold = { id: string; par: HoldRole; depuis: string; etape: HoldStep; maj: string; reprise?: HoldRole; session?: string }

/** Une prise sans nouvelle étape depuis ce délai se redit à sa tenante (« Reprends »). */
export const RESUME_MS = 20 * 60_000

const isRole = (v: unknown): v is HoldRole => v === 'gardien' || v === 'maestro' || v === 'script' || v === 'relecteur'
const isStep = (v: unknown): v is HoldStep => v === 'prise' || v === 'fusionnee' || v === 'publiee'
const HOLDER = { gardien: 'le gardien', maestro: 'Maestro', script: 'le livreur', relecteur: 'un relecteur' } as const
const nameOf = (r: HoldRole): string => HOLDER[r]

// RM-443 : la clé d'une prise est `N` pour le dépôt principal, `owner/repo#N` pour un autre, comparée sans la casse.
const HOLD_KEY = /^(?:[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*#)?[1-9]\d*$/
const holdKey = (pr: number, repo?: string): number | string => (repo ? `${repo}#${pr}` : pr)

function holdOf(prises: Record<string, PrHold>, key: number | string): PrHold | undefined {
  const wanted = String(key).toLowerCase()
  return Object.entries(prises).find(([k]) => k.toLowerCase() === wanted)?.[1]
}

/** « 3 » ou, hors du dépôt principal, « 3 de owner/repo ». */
const numberOfKey = (key: number | string): string => {
  const [repo, pr] = String(key).split('#')
  return pr === undefined ? String(repo) : `${pr} de ${repo}`
}

/** `--pr <clé>` dans une commande proposée, pour un dépôt secondaire seulement. */
const prOption = (key: number | string): string => (String(key).includes('#') ? ` --pr ${key}` : '')

/** Le fichier des prises : `{ "prises": { "<N ou owner/repo#N>": {...} } }`. Illisible : `{}` ; une entrée invalide est sautée. */
export function parsePrises(text: unknown): Record<string, PrHold> {
  let data: unknown = text
  if (typeof text === 'string') {
    try {
      data = JSON.parse(text)
    } catch {
      return {}
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
  const raw = (data as { prises?: unknown }).prises
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, PrHold> = {}
  for (const [pr, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!HOLD_KEY.test(pr) || !v || typeof v !== 'object') continue
    const e = v as Record<string, unknown>
    if (typeof e.id !== 'string' || !/^\d+$/.test(e.id)) continue
    if (!isRole(e.par) || !isStep(e.etape)) continue
    if (typeof e.depuis !== 'string') continue
    if (e.maj !== undefined && typeof e.maj !== 'string') continue
    const hold: PrHold = { id: e.id, par: e.par, depuis: e.depuis, etape: e.etape, maj: (e.maj as string | undefined) ?? e.depuis }
    if (isRole(e.reprise)) hold.reprise = e.reprise
    if (typeof e.session === 'string' && /^[\w.-]{1,60}$/.test(e.session)) hold.session = e.session
    out[pr] = hold
  }
  return out
}

/** Les prises dont la tâche (`id`) est encore ouverte : une tâche close ne tient plus rien. */
export function livePrises(prises: Record<string, PrHold>, openIds: ReadonlySet<string>): Record<string, PrHold> {
  const out: Record<string, PrHold> = {}
  for (const [pr, h] of Object.entries(prises)) if (openIds.has(h.id)) out[pr] = h
  return out
}

// Un shell quelque part sur la ligne : un here-doc lui est peut-être donné (`cat <<EOF | bash`, `env bash <<EOF`).
const SOME_SHELL = /\b(?:ba|z|da|k)?sh\b/
const baseName = (w: string | undefined): string => w?.split('/').pop() ?? ''

/**
 * Découpe une ligne shell en étapes (`;`, `&&`, `||`, `|`, `&`, parenthèses, fin de ligne hors guillemets), chacune en mots
 * sans guillemets. Une commande dans `$(…)` ou entre accents graves est une étape de plus, et vaut `$(…)` dans la sienne
 * (RM-898). Les redirections et les commentaires sortent ; le corps d'un here-doc est un texte, sauf au moindre shell sur la
 * ligne, ou sans fin trouvée : dans le doute, ses lignes se lisent comme des commandes. La garde évite une erreur, elle
 * n'arrête pas qui la contourne (un `case` dans `$(…)` ne se lit pas ; `bash -c` et `eval` se lisent dans `scanMerges`).
 * `text` : la source est un tel texte, où seules les substitutions lancent quelque chose.
 */
function shellSteps(source: string, text = false): string[][] {
  const shell = SOME_SHELL.test(source)
  const steps: string[][] = []
  let words: string[] = []
  let word = ''
  let has = false
  let quote = text ? 'text' : ''
  let operand = false // le mot qui vient est la cible d'une redirection
  // Ce qui attend la fin d'un `$(…)`, d'un accent grave ou d'une parenthèse ouverte.
  const outer: { close: string; words: string[]; word: string; has: boolean; quote: string; operand: boolean; group: boolean }[] = []
  let docs: { end: string; dash: boolean; quoted: boolean }[] = []
  const endWord = (): void => {
    if (has && !operand) words.push(word)
    if (has && operand && shell) steps.push(...shellSteps(word)) // `bash <<<'…'`
    if (has) operand = false
    word = ''
    has = false
  }
  const endStep = (): void => {
    endWord()
    operand = false
    if (words.length) steps.push(words)
    words = []
  }
  const open = (close: string, group: boolean): void => {
    if (group) endStep()
    outer.push({ close, words, word, has, quote, operand, group })
    words = []
    word = ''
    has = operand = false
    quote = ''
  }
  const close = (): void => {
    endStep()
    const o = outer.pop()!
    ;({ words, word, has, quote, operand } = o)
    if (o.group) return
    word += '$(…)'
    has = true
  }
  for (let at = 0; at < source.length; at++) {
    const c = source[at]!
    const next = source[at + 1]
    if (quote === "'" || quote === "$'") {
      if (quote === "$'" && c === '\\') {
        const e = source[++at] ?? ''
        // `\n` sépare deux commandes ; un code (`\x33`, `\063`) reste illisible, donc refusé.
        word += e === 'n' ? '\n' : e === 't' ? '\t' : /[\\'"?]/.test(e) ? e : '$'
      }
      else if (c === "'") quote = ''
      else word += c
      continue
    }
    if (c === '\\') {
      if (next === '\r' && source[at + 2] === '\n') at += 2
      else if (next === '\n') at++
      else if (next !== undefined && (!quote || /["$`\\]/.test(next))) {
        word += next
        has = true
        at++
      } else word += c
      continue
    }
    if (c === '`' && outer[outer.length - 1]?.close === '`' && !quote) close()
    else if (c === '`') open('`', false)
    else if (c === '$' && next === '(') {
      open(')', false)
      at++
    } else if (quote) {
      if (c === quote) quote = ''
      else word += c
    } else if (c === '"' || c === "'") {
      quote = c
      has = true
    } else if (c === '$' && next === "'") {
      quote = "$'"
      has = true
      at++
    } else if (c === '&' && next === '>') {
      endWord() // `&>` : une redirection, l'étape continue
    } else if (c === '#' && !has && !/\d/.test(next ?? '')) {
      while (at + 1 < source.length && source[at + 1] !== '\n') at++
    } else if ((c === '<' || c === '>') && next === '(') {
      open(')', false)
      at++
    } else if (c === '<' || c === '>') {
      if (/^\d+$/.test(word)) has = false // `2>` : le numéro d'un flux, pas un mot
      endWord()
      const doc = /^<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|(\\?)([\w.-]+))/.exec(source.slice(at, at + 200))
      if (doc && next === '<' && source[at + 2] !== '<') {
        docs.push({ end: doc[2] ?? doc[3] ?? doc[5]!, dash: doc[1] === '-', quoted: doc[5] === undefined || doc[4] !== '' })
        at += doc[0].length - 1
        continue
      }
      while (/[<>|&]/.test(source[at + 1] ?? '')) at++
      operand = true
    } else if (c === '\n' && docs.length > 0) {
      endStep()
      for (const d of docs) {
        const body: string[] = []
        let ended = false
        while (at < source.length - 1) {
          const end = source.indexOf('\n', at + 1)
          const line = source.slice(at + 1, end < 0 ? source.length : end)
          at = end < 0 ? source.length - 1 : end
          if ((d.dash ? line.replace(/^\t+/, '') : line).replace(/\r$/, '') === d.end) {
            ended = true
            break
          }
          body.push(line)
        }
        if (shell || !ended) steps.push(...shellSteps(body.join('\n')))
        if (!d.quoted) steps.push(...shellSteps(body.join('\n'), true))
      }
      docs = []
    } else if (c === '(') open(')', true)
    else if (c === ')' && outer[outer.length - 1]?.close === ')') close()
    else if (/[;&|\n\r)]/.test(c)) endStep()
    else if (/\s/.test(c)) endWord()
    else {
      word += c
      has = true
    }
  }
  // Une substitution jamais refermée : son étape, puis celles qui l'attendaient.
  while (outer.length > 0) close()
  if (text) return steps
  endStep()
  return steps
}

// Les options de `gh pr merge` qui prennent une valeur (sauf sous la forme `--opt=valeur`, un seul mot).
const VALUE_OPTIONS = new Set(['--match-head-commit', '-R', '--repo', '-t', '--subject', '-b', '--body', '-F', '--body-file', '-A', '--author-email'])
// Les options globales de `gh` qui peuvent précéder `pr` : `gh -R o/r pr merge 3` vise bien la PR 3.
const GLOBAL_VALUE_OPTIONS = new Set(['-R', '--repo'])

/** `unread` : ce qui ne se lit pas dans la fusion (`$N`, un dépôt par son numéro) ; `pr` vaut alors 0. */
export type MergeTarget = { pr: number; repo?: string; unread?: string; disarm?: true }
/** Une fusion qui nomme sa PR par une branche ; `''` : ni numéro ni branche, la PR de la branche courante. */
export type BranchMerge = { branch: string; repo?: string }

/** `[HOST/]owner/repo` ou une adresse GitHub (https, ssh, git), ramené à `owner/repo` ; autre chose reste tel quel (`unreadRepo`). */
const repoName = (value: string): string => value.replace(/^(?:[a-z]+:\/\/)?(?:[\w.-]+@)?(?:www\.)?github\.com[:/]/i, '').replace(/(?:\.git)?\/?$/, '')
const PLAIN_REPO = /^[A-Za-z0-9][\w-]*\/[\w.-]+$/

/** Le premier dépôt, ou la première PR, qui ne se lit pas (`$REPO`, `$N`, un autre hôte) : jamais pris pour étranger au projet. */
export function unreadRepo(targets: readonly MergeTarget[]): string | undefined {
  const t = targets.find(x => x.unread !== undefined || (x.repo !== undefined && !PLAIN_REPO.test(x.repo)))
  return t?.unread ?? t?.repo
}

// L'adresse REST d'une fusion : `repos/o/r/pulls/3/merge`, entière ou non, `{owner}/{repo}` valant le dépôt courant.
const MERGE_ENDPOINT = /^(?:https?:\/\/[^/]+\/(?:api\/v3\/)?|\/)?repos\/([^/]+(?:\/[^/]+)?)\/pulls\/(\d+)\/merge\/?(?:[?#].*)?$/i
// Les autres adresses qui fusionnent : la PR ou le dépôt par une variable, le dépôt par son numéro, une branche (`merges`).
const OTHER_MERGE = /^(?:https?:\/\/[^/]+\/(?:api\/v3\/)?|\/)?(?:repos|repositories)\/\S+?\/(?:pulls\/[^/\s]+\/merge|merges)\/?(?:[?#].*)?$/i
// Ce qui peut précéder `gh` dans une étape.
const LEADS = new Set(['then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', '{', 'env', 'command', 'builtin', 'exec', 'time', 'nohup', 'nice', 'timeout', 'gtimeout', 'sudo', 'xargs'])
const isGh = (w: string): boolean => baseName(w) === 'gh'
const SHELL_NAME = /^(?:ba|z|da|k)?sh$/
// Les commandes qui peuvent porter une fusion.
// Une affectation (`SHELL=/bin/bash`) n'est pas le programme.
const isRun = (w: string): boolean => !/^[A-Za-z_]\w*=/.test(w) && (isGh(w) || ['curl', 'eval'].includes(baseName(w)) || SHELL_NAME.test(baseName(w)))
// F413 : les mutations GraphQL qui fusionnent, dont la PR est un identifiant qu'aucun numéro ne dit.
const MERGE_MUTATION = /\b(mergePullRequest|enablePullRequestAutoMerge|enqueuePullRequest|mergeBranch)\b/
const GRAPHQL_PATH = /^(?:(?:https?:\/\/)?[^/\s]+\/(?:api\/)?|\/)?graphql\/?$/
const API_HOST = /^(?:https?:\/\/)?(?:[^/@]*@)?api\.github\.com(?::443)?\//i
const CURRENT_REPO = /^(?:\{owner\}\/\{repo\}|:owner\/:repo)$/

/**
 * La PR et le dépôt visés par chaque `gh pr merge`, ou `gh api …/pulls/N/merge` et `curl` sur la même adresse quelle que
 * soit la méthode (RM-898), d'une ligne shell, `bash -c` et `eval` compris (`-R`, `--repo`, `-Ro/r`, avant ou après `pr`,
 * ou l'adresse de la PR, sinon `GH_REPO=` ; sans dépôt nommé, `repo` manque), sans doublon, dans l'ordre. Une variable ou
 * une mutation GraphQL qui fusionne donne `unread` ; un nom de branche va à `prMergeBranches`.
 */
export function prMergeTargets(command: unknown): MergeTarget[] {
  return scanMerges(command).targets
}

/** Les fusions qui ne nomment pas leur PR par un numéro (F413), sans doublon. */
export function prMergeBranches(command: unknown): BranchMerge[] {
  return scanMerges(command).branches
}

function scanMerges(command: unknown): { targets: MergeTarget[]; branches: BranchMerge[] } {
  const out: MergeTarget[] = []
  const branches: BranchMerge[] = []
  const seen = new Set<string>()
  if (typeof command === 'string') scanLine(command, undefined, 0)
  return { targets: out, branches }

  function scanLine(command: string, inherited: string | undefined, depth: number): void {
    if (depth > 4) return
    const envRepo = (w: string | undefined): string | undefined => /^GH_REPO=(.+)$/.exec(w ?? '')?.[1]
    let exported = inherited
    for (const words of shellSteps(command)) {
      if (words[0] === 'export') for (const w of words) exported = envRepo(w) ?? exported
      let i = 0
      let repo = exported
      for (; i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]); i++) repo = envRepo(words[i]) ?? repo
      if (LEADS.has(words[i] ?? '')) for (; i < words.length && !isRun(words[i]!); i++) repo = envRepo(words[i]) ?? repo
      if (i >= words.length || !isRun(words[i]!)) continue
      const program = baseName(words[i])
      if (SHELL_NAME.test(program)) {
        // Les options d'avant le texte ; un script nommé d'abord, ses arguments ne sont pas des commandes.
        for (let k = i + 1; k < words.length && words[k]!.startsWith('-'); k++) {
          if (/^-[A-Za-z]*c$/.test(words[k]!)) {
            scanLine(words[k + 1] ?? '', repo, depth + 1)
            break
          }
          // `-o pipefail` : le nom de l'option suit.
          if (/^-[A-Za-z]*o$/.test(words[k]!)) k++
        }
        continue
      }
      if (program === 'eval') {
        scanLine(words.slice(i + 1).join(' '), repo, depth + 1)
        continue
      }
      // Rend le nombre de mots que prend l'option de dépôt placée en `at` ; 0 : ce n'en est pas une.
      const repoAt = (at: number): number => {
        const w = words[at]!
        if (GLOBAL_VALUE_OPTIONS.has(w)) {
          repo = words[at + 1]
          return 2
        }
        const m = /^(?:--repo=|-R=?)(.+)$/.exec(w)
        if (m) repo = m[1]
        return m ? 1 : 0
      }
      i++
      const add = (pr: number, named: string | undefined, disarm = false): void => {
        const key = `${named ?? ''}#${pr}`.toLowerCase()
        if (!(pr > 0)) return
        if (seen.has(key)) {
          // La vraie fusion l'emporte sur le désarmement de la même PR.
          if (!disarm) delete out.find(t => `${t.repo ?? ''}#${t.pr}`.toLowerCase() === key)?.disarm
          return
        }
        seen.add(key)
        out.push({ pr, ...(named ? { repo: named } : {}), ...(disarm ? { disarm: true as const } : {}) })
      }
      const unreadable = (what: string): void => {
        if (!seen.has(what)) out.push({ pr: 0, unread: what })
        seen.add(what)
      }
      const graphql = (): void => {
        const mutation = MERGE_MUTATION.exec(command)?.[1]
        if (mutation && words.some(w => GRAPHQL_PATH.test(w))) unreadable(`GraphQL ${mutation}`)
      }
      if (program === 'curl') {
        for (const w of words.slice(i)) {
          const url = w.replace(/^--url=/, '')
          const m = MERGE_ENDPOINT.exec(url.replace(API_HOST, ''))
          if (m) add(Number(m[2]), m[1])
          else if (OTHER_MERGE.test(url.replace(API_HOST, ''))) unreadable(url)
        }
        graphql()
        continue
      }
      while (i < words.length && words[i].startsWith('-')) i += repoAt(i) || 1
      if (words[i] !== 'pr' && words.includes('api', i)) {
        graphql()
        for (const w of words.slice(i + 1)) {
          const m = MERGE_ENDPOINT.exec(w)
          if (m) add(Number(m[2]), !CURRENT_REPO.test(m[1]!) ? m[1] : repo ? repoName(repo) : undefined)
          else if (OTHER_MERGE.test(w)) unreadable(w)
        }
        continue
      }
      if (words[i] !== 'pr' || words[i + 1] !== 'merge') continue
      let target: string | undefined
      let disarm = false
      let help = false
      for (i += 2; i < words.length; i++) {
        const w = words[i]
        if (w.startsWith('-')) {
          disarm ||= w === '--disable-auto'
          help ||= w === '--help' || w === '-h'
          const taken = repoAt(i)
          if (taken) i += taken - 1
          else if (VALUE_OPTIONS.has(w)) i++
          continue
        }
        target ??= w // le premier argument positionnel seul
      }
      const named = repo ? repoName(repo) : undefined
      const branch = (name: string): void => {
        if (!disarm && !help && !branches.some(b => b.branch === name && b.repo === named)) branches.push({ branch: name, ...(named ? { repo: named } : {}) })
      }
      if (target === undefined) {
        branch('')
        continue
      }
      if (target.includes('$')) {
        unreadable(target)
        continue
      }
      const url = /github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)(?:[/?#]|$)/i.exec(target)
      const m = url ? undefined : (/^#?(\d+)$/.exec(target) ?? /\/pull\/(\d+)(?:[/?#]|$)/.exec(target))
      if (!url && !m) branch(target)
      else add(Number(url?.[2] ?? m?.[1]), url?.[1] ?? named, disarm)
    }
  }
}

/**
 * La clé de prise de chaque PR visée : le dépôt principal nommé revient à `N`, un dépôt de `depots` à `owner/repo#N`,
 * un dépôt étranger au projet sort (aucune prise d'ici ne le retient ; un dépôt illisible se refuse avant, `unread`).
 * `main` inconnu : le numéro seul.
 */
export function holdKeys(targets: readonly MergeTarget[], main: string | undefined, depots: readonly string[] = []): (number | string)[] {
  return targets.flatMap(t => {
    if (t.unread !== undefined) return []
    if (!t.repo || t.repo.toLowerCase() === main?.toLowerCase()) return [t.pr]
    const own = depots.find(d => d.toLowerCase() === t.repo!.toLowerCase())
    return own !== undefined ? [holdKey(t.pr, own)] : main ? [] : [t.pr]
  })
}

/**
 * Le refus d'un `gh pr merge` quand la PR n'est pas tenue par la session qui fusionne (#723), ou `undefined`.
 * `prises` est le fichier entier, sans `livePrises` (#773) : la prise d'une PR qui reprend le reste d'une tâche close
 * compte encore. Sa propre prise passe, ligne close ou non ; celle de l'autre sur une ligne close (`openIds` ne la
 * porte pas) est un reste, que le refus nomme avec la commande qui la reprend. Maestro sans gardien ouvert fusionne
 * comme avant.
 */
export function mergeHoldRefusal(o: {
  /** Les clés de prise des PR à fusionner (`holdKeys`). */
  prs: readonly (number | string)[]
  /** Un dépôt visé qui ne se lit pas (`unreadRepo`) : sa prise ne se cherche pas, la fusion attend un nom en clair. */
  unread?: string
  me: HoldRole
  prises: Record<string, PrHold>
  openIds: ReadonlySet<string>
  otherOpen: boolean
  gardienOpen: boolean
  /** RM-857 : l'autre est ouvert mais arrêté depuis tant de minutes (`sessionStopped`) : sa prise se reprend, comme fermé. */
  stopped?: number
  script: string
  dossier: string
  /** Le préfixe du projet (#813) : la task se nomme `RM-700` dans le refus ; la commande garde le numéro. */
  prefix?: string
}): string | undefined {
  // RM-881 : la PR que tient le livreur n'est à personne d'autre, gardien ouvert ou non ; elle ne se reprend pas.
  for (const pr of o.prs) {
    const h = holdOf(o.prises, pr)
    if (h?.par === 'script') {
      return `Refusé (RM-881) : la PR ${numberOfKey(pr)} (${taskLabel(h.id, o.prefix)}) est tenue par le livreur depuis ${h.depuis} (étape ${h.etape}) : il la fusionne, la publie et clôt sa ligne seul. Ne la fusionne pas, ne fais rien.`
    }
  }
  // RM-898 : un relecteur la lit ; son avis d'abord. Arrêté, sa prise se reprend, gardien ouvert ou non.
  for (const pr of o.prs) {
    const h = holdOf(o.prises, pr)
    if (h?.par === 'relecteur') {
      return `Refusé (RM-898) : la PR ${numberOfKey(pr)} (${taskLabel(h.id, o.prefix)}) est lue par un relecteur${h.session ? ` (${h.session})` : ''} depuis ${h.depuis}. Attends son avis, posté sur la PR. S'il est arrêté : \`python3 "${o.script}" prendre "${o.dossier}" --pr ${pr} --id ${h.id} --par ${o.me} --reprendre\`, puis relance la fusion.`
    }
  }
  const free = o.me === 'maestro' && !o.gardienOpen
  if (o.unread !== undefined && (!free || Object.values(o.prises).some(h => h.par === 'script' || h.par === 'relecteur'))) {
    return `Refusé (RM-443) : « ${o.unread.slice(0, 80)} » dans cette fusion ne se lit pas, la prise de sa PR ne peut pas se vérifier. Relance avec le numéro de la PR et le nom du dépôt en clair : \`gh pr merge N -R owner/repo\`.`
  }
  if (free) return undefined
  const other: HoldRole = o.me === 'maestro' ? 'gardien' : 'maestro'
  const take = (pr: number | string, id: string, reprendre: boolean): string =>
    `python3 "${o.script}" prendre "${o.dossier}" --pr ${pr} --id ${id} --par ${o.me}${reprendre ? ' --reprendre' : ''}`
  for (const pr of o.prs) {
    const h = holdOf(o.prises, pr)
    const named = numberOfKey(pr)
    if (h && h.par === o.me) continue
    if (h && !o.openIds.has(h.id)) {
      return `Refusé (#723) : la PR ${named} est tenue par ${nameOf(h.par)} pour ${taskLabel(h.id, o.prefix)} depuis ${h.depuis} (étape ${h.etape}), mais la ligne ${taskLabel(h.id, o.prefix)} est close : cette prise est un reste. Reprends-la avec \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    if (h && o.otherOpen && o.stopped === undefined) {
      const ask = o.me === 'maestro' ? 'écris-la au gardien en une ligne (SendMessage)' : 'écris à Maestro en une ligne (SendMessage)'
      return `Refusé (#723) : la PR ${named} (${taskLabel(h.id, o.prefix)}) est tenue par ${nameOf(other)} depuis ${h.depuis} (étape ${h.etape}). Ne la fusionne pas : ${ask}. S'il est fermé : \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    if (h) {
      return `Refusé (#723) : la PR ${named} (${taskLabel(h.id, o.prefix)}) est tenue par ${nameOf(other)} depuis ${h.depuis} (étape ${h.etape}), mais il est ${o.stopped === undefined ? 'fermé' : `arrêté depuis ${o.stopped} min`} : prends-la d'abord avec \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    return `Refusé (#723) : prends d'abord la PR ${named}, pour qu'une seule session la tienne : \`${take(pr, '<N>', false)}\` (N : le numéro de sa tâche), puis relance la fusion. Après elle, \`etape … fusionnee\` ; après la publication, \`publiee\` ; à la clôture, \`lacher\`.`
  }
  return undefined
}

/** Le suffixe d'une ligne de réveil « prête » : qui tient la PR. */
export function holdNote(pr: number, prises: Record<string, PrHold>, me: HoldRole, gardienOpen: boolean, repo?: string): string {
  const key = holdKey(pr, repo)
  const h = holdOf(prises, key)
  if (h) {
    const since = `depuis ${h.depuis} (étape ${h.etape})`
    if (h.par === me) return ` ; tenue par toi ${since}`
    if (h.par === 'script') return ` ; tenue par le livreur ${since} : il la livre, n'en fais rien`
    if (h.par === 'relecteur') return ` ; lue par un relecteur ${since} : attends son avis sur la PR`
    // Chez Maestro, le gardien qui la tient est fermé : la PR lui revient, par une reprise notée.
    if (me === 'maestro' && !gardienOpen) return ` ; tenue par le gardien ${since}, fermé ou arrêté : reprends-la (prise_pr.py prendre${prOption(key)} --reprendre) avant de fusionner`
    return ` ; tenue par ${nameOf(h.par)} ${since} : ne la fusionne pas`
  }
  if (me === 'maestro' && gardienOpen) return " ; libre : écris-la au gardien, ne la prends que s'il est fermé ou arrêté depuis 15 min"
  return ` ; libre : prends-la (prise_pr.py prendre${prOption(key)}) avant de fusionner`
}

// --- #807 : une PR qui touche les permissions des sessions revient à la personne -----------------------------------------

/**
 * Le chemin sans sa casse : sur un disque de Mac, `.claude/Settings.json` écrase `.claude/settings.json` (RM-881). L'aller
 * par les majuscules plie aussi une lettre comme « ſ ». Jumelle de `plie` (`prise_pr.py`).
 */
const foldPath = (path: string): string => path.toUpperCase().toLowerCase()

/**
 * Un fichier qui règle ce que les sessions Claude ont le droit de faire : `.claude/settings.json` ou
 * `.claude/settings.local.json`, à la racine comme dans un sous-dossier, et `managed-settings.json`. Le gardien refuse
 * d'en fusionner un changement (on n'élargit pas seul les permissions des sessions) : cas de la PR bbr21/adbricks#1039.
 */
export function permissionFile(path: unknown): boolean {
  return typeof path === 'string' && /(?:^|\/)(?:\.claude\/settings(?:\.local)?\.json|managed-settings\.json)$/.test(foldPath(path))
}

/** La PR (`gh pr list --json files` : `files: [{ path }]`) touche-t-elle un fichier de permissions ? Illisible : non. */
export function touchesPermissions(pr: unknown): boolean {
  const files = pr && typeof pr === 'object' ? (pr as { files?: unknown }).files : undefined
  return Array.isArray(files) && files.some(f => !!f && typeof f === 'object' && permissionFile((f as { path?: unknown }).path))
}

/**
 * Ce qui retient la fusion d'une PR : les permissions (#807), une protection de Claude ou un fichier à haut risque
 * (RM-844) sont à la personne ; `review`, un fichier à haut risque avant les premiers clients, au gardien après une
 * relecture de sécurité (RM-890).
 */
export type PersonGate = 'permissions' | 'guards' | 'risk' | 'review'

/** Le fichier suit-il un motif ? `*` traverse les dossiers, un dossier vaut tout ce qu'il contient. */
function matchesRisk(path: string, patterns: readonly string[]): boolean {
  const rule = (p: string) =>
    p.split(/(\*+|\?)/).map(m => (m.startsWith('*') ? '[\\s\\S]*' : m === '?' ? '[\\s\\S]' : m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')
  return patterns.some(p => new RegExp(`^${rule(foldPath(p))}(?:/[\\s\\S]*)?$`).test(foldPath(path)))
}

/** RM-880 : les hooks de Claude d'un sous-dossier valent ceux de la racine. Jumelle de `HOOKS_DE_CLAUDE` (`prise_pr.py`). */
const claudeHook = (path: unknown): boolean => typeof path === 'string' && /(?:^|\/)\.claude\/hooks(?:\/|$)/.test(foldPath(path))

/** `risk` : `riskRules` des réglages du dossier principal. Jumelle de `qui_fusionne` (`prise_pr.py`), mêmes cas (`tests/risque-cas.ts`). */
export function personGate(pr: unknown, risk: RiskRules = NO_RISK): PersonGate | undefined {
  if (touchesPermissions(pr)) return 'permissions'
  const files = pr && typeof pr === 'object' ? (pr as { files?: unknown }).files : undefined
  const paths = Array.isArray(files) ? files.map(f => (f && typeof f === 'object' ? (f as { path?: unknown }).path : undefined)) : []
  const touches = (patterns: readonly string[]) => paths.some(p => typeof p === 'string' && matchesRisk(p, patterns))
  if (touches(risk.guards) || (risk.guards.length > 0 && paths.some(claudeHook))) return 'guards'
  return touches(risk.files) ? (risk.early ? 'review' : 'risk') : undefined
}

/** RM-886 : `gh pr list` s'arrête à 100 fichiers ; la PR en a-t-elle plus que lus (`changedFiles`) ? Illisible : non. */
export function cutFiles(pr: unknown): boolean {
  const o = (pr && typeof pr === 'object' ? pr : {}) as { files?: unknown; changedFiles?: unknown }
  return typeof o.changedFiles === 'number' && o.changedFiles > (Array.isArray(o.files) ? o.files.length : 0)
}

/** Le suffixe d'une « prête » coupée sans raison connue (RM-886) : le panneau ne lit pas la suite. */
export function partialNote(): string {
  return ' ; pas lue en entier (plus de 100 fichiers) : controle_prete.py dit à qui revient la fusion'
}

/** L'option de `gh pr merge` que le dépôt permet, lue de `gh api repos/<repo>` (RM-886). Jumelle de `option_de_fusion` (`prise_pr.py`). */
export function mergeOption(repo: unknown): string {
  const o = (repo && typeof repo === 'object' ? repo : {}) as Record<string, unknown>
  if (o.allow_merge_commit === true) return '--merge'
  if (o.allow_squash_merge === true) return '--squash'
  return o.allow_rebase_merge === true ? '--rebase' : '--merge'
}

/**
 * Le suffixe d'une ligne de réveil « prête » d'une PR qui revient à la personne (`gate`) : ni Maestro ni le gardien ne la
 * prennent, elle est à `who`, avec la commande prête à copier. Jamais un nom de fichier lu dans la PR : un libellé fixe.
 */
export function bbrMergeNote(pr: number, repo: string | undefined, who: string, gate: PersonGate = 'permissions', option = '--merge'): string {
  const cmd = `gh pr merge ${pr}${repo ? ` -R ${repo}` : ''} ${option}`
  const why = gate === 'risk' ? 'un fichier que le projet déclare à haut risque (risque, .claude/roadmap.json)' : gate === 'guards' ? 'les protections de Claude (hooks, .claude/roadmap.json, risque.protections)' : 'les permissions des sessions (.claude/settings.json)'
  return ` ; touche ${why} : à fusionner par ${who}, ni par toi ni par le gardien (${gate === 'risk' ? 'RM-844' : gate === 'guards' ? 'RM-890' : '#807'}) ; ne la prends pas (prise_pr.py) et donne-lui la commande \`${cmd}\``
}

/** Le suffixe d'une « prête » qui attend sa relecture de sécurité (RM-890) : ni commande ni nom de fichier. */
export function reviewNote(): string {
  return ' ; touche un fichier à haut risque : au gardien, après une relecture de sécurité (RM-890), controle_prete.py dit comment'
}

/** Les prises de `me` sans nouvelle étape depuis `RESUME_MS`, pas encore redites (`told` : clés `${pr}:${etape}`), par numéro de PR. */
export function resumeDue(prises: Record<string, PrHold>, me: HoldRole, now: number, told: ReadonlySet<string>, prefix?: string): { key: string; line: string }[] {
  const out: { pr: number; key: string; line: string }[] = []
  for (const [prKey, h] of Object.entries(prises)) {
    if (h.par !== me) continue
    const age = now - Date.parse(h.maj)
    if (!Number.isFinite(age) || age < RESUME_MS) continue
    const key = `${prKey}:${h.etape}`
    if (told.has(key)) continue
    const minutes = Math.floor(age / 60_000)
    out.push({
      pr: Number(prKey.split('#').pop()),
      key,
      line: `Reprends ${taskLabel(h.id, prefix)} : PR ${numberOfKey(prKey)}, tenue par toi depuis ${h.depuis}, dernière étape « ${h.etape} » il y a ${minutes} min : finis-la avant le reste (fusion, publication, clôture, puis prise_pr.py lacher${prOption(prKey)}), ou lâche-la si elle n'est plus à toi.`,
    })
  }
  return out.sort((a, b) => a.pr - b.pr).map(({ key, line }) => ({ key, line }))
}

/** L'en-tête du message de reprise. */
export function resumeHead(): string {
  return 'Reprise du panneau roadmap (#723) : tu tiens ces PR et leur ligne est encore ouverte.'
}
