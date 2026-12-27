// Qui tient la PR (#723, trou 8 de l'audit du gardien #592) : Maestro et son gardien ne fusionnent pas la même PR.
// `prise_pr.py` (skill maestro) écrit `.git/roadmap-prises-pr.json` dans le dossier principal ; ce module le lit.
// Fonctions pures, sans appel au moteur : le garde `gh pr merge`, les lignes du réveil et la reprise passent par
// elles. Il n'importe que `lecture.ts` (qui n'importe rien) : `reveil-cloud.ts` l'importe, jamais l'inverse.

import { taskLabel } from './lecture'

export const PRISES_PR_FILE = 'roadmap-prises-pr.json' // écrit par prise_pr.py (FICHIER)

/** `script` : le livreur (`livrer_serie.py`, RM-881), qui fusionne, publie et clôt seul la PR qu'il tient. */
export type HoldRole = 'gardien' | 'maestro' | 'script'
export type HoldStep = 'prise' | 'fusionnee' | 'publiee'
export type PrHold = { id: string; par: HoldRole; depuis: string; etape: HoldStep; maj: string; reprise?: HoldRole }

/** Une prise sans nouvelle étape depuis ce délai se redit à sa tenante (« Reprends »). */
export const RESUME_MS = 20 * 60_000

const isRole = (v: unknown): v is HoldRole => v === 'gardien' || v === 'maestro' || v === 'script'
const isStep = (v: unknown): v is HoldStep => v === 'prise' || v === 'fusionnee' || v === 'publiee'
const nameOf = (r: HoldRole): string => (r === 'gardien' ? 'le gardien' : r === 'script' ? 'le livreur' : 'Maestro')

/** Le fichier des prises : `{ "prises": { "<pr>": {...} } }`. Illisible : `{}` ; une entrée invalide est sautée. */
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
    if (!/^[1-9]\d*$/.test(pr) || !v || typeof v !== 'object') continue
    const e = v as Record<string, unknown>
    if (typeof e.id !== 'string' || !/^\d+$/.test(e.id)) continue
    if (!isRole(e.par) || !isStep(e.etape)) continue
    if (typeof e.depuis !== 'string') continue
    if (e.maj !== undefined && typeof e.maj !== 'string') continue
    const hold: PrHold = { id: e.id, par: e.par, depuis: e.depuis, etape: e.etape, maj: (e.maj as string | undefined) ?? e.depuis }
    if (isRole(e.reprise)) hold.reprise = e.reprise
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

/** Découpe une ligne shell en étapes (`;`, `&&`, `||`, `|`, `&`, fin de ligne hors guillemets), chacune en mots sans guillemets. */
function shellSteps(command: string): string[][] {
  const steps: string[][] = []
  let words: string[] = []
  let word = ''
  let has = false
  let quote = ''
  const endWord = (): void => {
    if (has) words.push(word)
    word = ''
    has = false
  }
  const endStep = (): void => {
    endWord()
    if (words.length) steps.push(words)
    words = []
  }
  for (const c of command) {
    if (quote) {
      if (c === quote) quote = ''
      else word += c
    } else if (c === '"' || c === "'") {
      quote = c
      has = true
    } else if (c === ';' || c === '&' || c === '|' || c === '\n' || c === '\r') endStep()
    else if (/\s/.test(c)) endWord()
    else {
      word += c
      has = true
    }
  }
  endStep()
  return steps
}

// Les options de `gh pr merge` qui prennent une valeur (sauf sous la forme `--opt=valeur`, un seul mot).
const VALUE_OPTIONS = new Set(['--match-head-commit', '-R', '--repo', '-t', '--subject', '-b', '--body', '-F', '--body-file', '-A', '--author-email'])
// Les options globales de `gh` qui peuvent précéder `pr` : `gh -R o/r pr merge 3` vise bien la PR 3.
const GLOBAL_VALUE_OPTIONS = new Set(['-R', '--repo'])

/** Les numéros de PR de chaque `gh pr merge` d'une ligne shell, sans doublon, dans l'ordre. Un nom de branche ne donne rien. */
export function prMergeNumbers(command: unknown): number[] {
  if (typeof command !== 'string') return []
  const out: number[] = []
  for (const words of shellSteps(command)) {
    let i = 0
    while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) i++
    if (i >= words.length || words[i].split('/').pop() !== 'gh') continue
    i++
    while (i < words.length && words[i].startsWith('-')) i += GLOBAL_VALUE_OPTIONS.has(words[i]) ? 2 : 1
    if (words[i] !== 'pr' || words[i + 1] !== 'merge') continue
    for (i += 2; i < words.length; i++) {
      const w = words[i]
      if (w.startsWith('-')) {
        if (VALUE_OPTIONS.has(w)) i++
        continue
      }
      const m = /^#?(\d+)$/.exec(w) ?? /\/pull\/(\d+)(?:[/?#]|$)/.exec(w)
      if (m) {
        const n = Number(m[1])
        if (n > 0 && !out.includes(n)) out.push(n)
      }
      break // le premier argument positionnel seul
    }
  }
  return out
}

/**
 * Le refus d'un `gh pr merge` quand la PR n'est pas tenue par la session qui fusionne (#723), ou `undefined`.
 * `prises` est le fichier entier, sans `livePrises` (#773) : la prise d'une PR qui reprend le reste d'une tâche close
 * compte encore. Sa propre prise passe, ligne close ou non ; celle de l'autre sur une ligne close (`openIds` ne la
 * porte pas) est un reste, que le refus nomme avec la commande qui la reprend. Maestro sans gardien ouvert fusionne
 * comme avant.
 */
export function mergeHoldRefusal(o: {
  prs: readonly number[]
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
    const h = o.prises[String(pr)]
    if (h?.par === 'script') {
      return `Refusé (RM-881) : la PR ${pr} (${taskLabel(h.id, o.prefix)}) est tenue par le livreur depuis ${h.depuis} (étape ${h.etape}) : il la fusionne, la publie et clôt sa ligne seul. Ne la fusionne pas, ne fais rien.`
    }
  }
  if (o.me === 'maestro' && !o.gardienOpen) return undefined
  const other: HoldRole = o.me === 'maestro' ? 'gardien' : 'maestro'
  const take = (pr: number, id: string, reprendre: boolean): string =>
    `python3 "${o.script}" prendre "${o.dossier}" --pr ${pr} --id ${id} --par ${o.me}${reprendre ? ' --reprendre' : ''}`
  for (const pr of o.prs) {
    const h = o.prises[String(pr)]
    if (h && h.par === o.me) continue
    if (h && !o.openIds.has(h.id)) {
      return `Refusé (#723) : la PR ${pr} est tenue par ${nameOf(other)} pour ${taskLabel(h.id, o.prefix)} depuis ${h.depuis} (étape ${h.etape}), mais la ligne ${taskLabel(h.id, o.prefix)} est close : cette prise est un reste. Reprends-la avec \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    if (h && o.otherOpen && o.stopped === undefined) {
      const ask = o.me === 'maestro' ? 'écris-la au gardien en une ligne (SendMessage)' : 'écris à Maestro en une ligne (SendMessage)'
      return `Refusé (#723) : la PR ${pr} (${taskLabel(h.id, o.prefix)}) est tenue par ${nameOf(other)} depuis ${h.depuis} (étape ${h.etape}). Ne la fusionne pas : ${ask}. S'il est fermé : \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    if (h) {
      return `Refusé (#723) : la PR ${pr} (${taskLabel(h.id, o.prefix)}) est tenue par ${nameOf(other)} depuis ${h.depuis} (étape ${h.etape}), mais il est ${o.stopped === undefined ? 'fermé' : `arrêté depuis ${o.stopped} min`} : prends-la d'abord avec \`${take(pr, h.id, true)}\`, puis relance la fusion.`
    }
    return `Refusé (#723) : prends d'abord la PR ${pr}, pour qu'une seule session la tienne : \`${take(pr, '<N>', false)}\` (N : le numéro de sa tâche), puis relance la fusion. Après elle, \`etape … fusionnee\` ; après la publication, \`publiee\` ; à la clôture, \`lacher\`.`
  }
  return undefined
}

/** Le suffixe d'une ligne de réveil « prête » : qui tient la PR. */
export function holdNote(pr: number, prises: Record<string, PrHold>, me: HoldRole, gardienOpen: boolean): string {
  const h = prises[String(pr)]
  if (h) {
    const since = `depuis ${h.depuis} (étape ${h.etape})`
    if (h.par === me) return ` ; tenue par toi ${since}`
    if (h.par === 'script') return ` ; tenue par le livreur ${since} : il la livre, n'en fais rien`
    // Chez Maestro, le gardien qui la tient est fermé : la PR lui revient, par une reprise notée.
    if (me === 'maestro' && !gardienOpen) return ` ; tenue par le gardien ${since}, fermé ou arrêté : reprends-la (prise_pr.py prendre --reprendre) avant de fusionner`
    return ` ; tenue par ${nameOf(h.par)} ${since} : ne la fusionne pas`
  }
  if (me === 'maestro' && gardienOpen) return " ; libre : écris-la au gardien, ne la prends que s'il est fermé ou arrêté depuis 15 min"
  return ' ; libre : prends-la (prise_pr.py prendre) avant de fusionner'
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

/** Pourquoi la fusion d'une PR revient à la personne : les permissions (#807), ou un fichier que le projet déclare à haut risque (RM-844). */
export type PersonGate = 'permissions' | 'risk'

/** Le fichier suit-il un motif ? `*` traverse les dossiers, un dossier vaut tout ce qu'il contient. */
function matchesRisk(path: string, patterns: readonly string[]): boolean {
  const rule = (p: string) =>
    p.split(/(\*+|\?)/).map(m => (m.startsWith('*') ? '[\\s\\S]*' : m === '?' ? '[\\s\\S]' : m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')
  return patterns.some(p => new RegExp(`^${rule(foldPath(p))}(?:/[\\s\\S]*)?$`).test(foldPath(path)))
}

/** `risk` : `riskPatterns` des réglages du dossier principal. Jumelle de `revient_a_la_personne` (`prise_pr.py`), mêmes cas (`tests/risque-cas.ts`). */
export function personGate(pr: unknown, risk: readonly string[] = []): PersonGate | undefined {
  if (touchesPermissions(pr)) return 'permissions'
  const files = pr && typeof pr === 'object' ? (pr as { files?: unknown }).files : undefined
  const paths = Array.isArray(files) ? files.map(f => (f && typeof f === 'object' ? (f as { path?: unknown }).path : undefined)) : []
  return paths.some(p => typeof p === 'string' && matchesRisk(p, risk)) ? 'risk' : undefined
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
  const why = gate === 'risk' ? 'un fichier que le projet déclare à haut risque (risque, .claude/roadmap.json)' : 'les permissions des sessions (.claude/settings.json)'
  return ` ; touche ${why} : à fusionner par ${who}, ni par toi ni par le gardien (${gate === 'risk' ? 'RM-844' : '#807'}) ; ne la prends pas (prise_pr.py) et donne-lui la commande \`${cmd}\``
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
      pr: Number(prKey),
      key,
      line: `Reprends ${taskLabel(h.id, prefix)} : PR ${prKey}, tenue par toi depuis ${h.depuis}, dernière étape « ${h.etape} » il y a ${minutes} min : finis-la avant le reste (fusion, publication, clôture, puis prise_pr.py lacher), ou lâche-la si elle n'est plus à toi.`,
    })
  }
  return out.sort((a, b) => a.pr - b.pr).map(({ key, line }) => ({ key, line }))
}

/** L'en-tête du message de reprise. */
export function resumeHead(): string {
  return 'Reprise du panneau roadmap (#723) : tu tiens ces PR et leur ligne est encore ouverte.'
}
