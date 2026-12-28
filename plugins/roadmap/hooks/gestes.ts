// Les gestes laissés à la personne (RM-890, lot B, maquette A validée par BBR le 2026-12-27) : une commande à copier, une
// fusion, une page à ouvrir, lues sous « À toi » dans la fin de tour de chaque session et réunies en tête du panneau. Une
// question n'en est pas un : elle reste là où elle est posée. Que des calculs : le disque et l'horloge sont dans
// `socle.tsx`, le dessin dans `panneau.tsx`. Rien ici ne lance une commande.
import { clip } from './lecture'

export type GestureKind = 'commande' | 'fusion' | 'page'
/** Un geste lu dans un message. `key` le reconnaît d'une session à l'autre ; `copy` ou `open`, jamais aucun des deux. */
export type Asked = { key: string; kind: GestureKind; say: string; copy?: string; open?: string }
/** Un geste gardé : la session et le projet qui le demandent, sa première et sa dernière demande. */
export type Gesture = Asked & { session: string; project: string; at: number; last: number }

const DAY_MS = 24 * 3600 * 1000
/** Un geste jamais redemandé tombe après ce temps. */
export const GESTURE_KEEP_MS = 14 * DAY_MS
/** Un geste coché ne revient pas avant ce temps, même redit : la session ne sait pas toujours qu'il est fait. */
const DONE_HOLD_MS = DAY_MS
/** Les gestes gardés par session ; au-delà, les plus anciens tombent. */
const PER_SESSION = 20
const SAY_MAX = 110
const COPY_MAX = 4000

/** Les programmes qu'une personne lance dans un terminal : un mot de code qui n'en est pas un ne fait pas un geste. */
const PROGRAMS = new Set(
  ('gh git npm npx pnpm yarn bun bunx node deno python python3 uv uvx pip pip3 pipx brew ssh scp rsync curl wget cd open sudo bash sh zsh source export ' +
    'chmod chown mkdir cp mv rm ln touch tar unzip launchctl crontab defaults killall pkill kill docker vercel supabase psql claude make cargo go swift xcodebuild xcrun ' +
    'fastlane pod osascript gcloud aws firebase stripe wrangler fly heroku netlify').split(' '),
)
/** Les dossiers par lesquels un vrai chemin commence : une clé peut commencer par « / » elle aussi. */
const ROOTS = '(?:Users|Applications|Library|Volumes|private|etc|tmp|var|opt|usr|home|run|dev)'
/** Une valeur écrite en clair : ni une variable, ni un exemple à remplir, ni un chemin, ni un oui ou non. */
const VALUE = String.raw`["']?(?!["'$<{-]|\.\.\.|\.{1,2}\/|~\/|\/${ROOTS}\/|(?:true|false|null|none|auto)\b)[^\s"'&]{4,}`
const SECRET_NAME = String.raw`(?:token|secret|password|passwd|passphrase|credentials?|api[_-]?key|access[_-]?key|private[_-]?key|_key|signature|(?<![a-z])(?:pass|pwd)(?![a-z]))`
/** Ce qui ressemble à un secret : le geste ne se garde ni ne se montre. Dans le doute, il ne se garde pas. */
const SECRETS: readonly RegExp[] = [
  // Les formes des services connus.
  /\b(?:sk|pk|rk)[-_][\w-]{16,}|\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}|\bglpat-[\w-]{16,}|\bnpm_\w{20,}|\bxox[a-z]-[\w-]{10,}|\b(?:AKIA|ASIA)[0-9A-Z]{12,}|\bAIza[\w-]{30,}|\bya29\.[\w-]{10,}|\bwhsec_\w{16,}|\bsbp_\w{20,}|\bhf_\w{20,}|\bSG\.[\w-]{16,}|\beyJ[\w-]{10,}\.|-----BEGIN /,
  // `NOM_SECRET=…`, `?token=…`, `"password":"…"`, `--token …`.
  new RegExp(String.raw`${SECRET_NAME}[\w-]*(?:=|["']\s*:\s*)${VALUE}`, 'i'),
  new RegExp(String.raw`[?&](?:code|key|sig)=${VALUE}`, 'i'),
  new RegExp(String.raw`\s--?[\w-]*${SECRET_NAME}\s+${VALUE}`, 'i'),
  // Les en-têtes, puis « utilisateur:mot de passe ».
  new RegExp(String.raw`\bauthorization["']?\s*:\s*(?:(?:basic|bearer|token|digest|apikey)\s+)?(?!(?:basic|bearer|token|digest|apikey)\s)${VALUE}`, 'i'),
  new RegExp(String.raw`\bx-[\w-]*(?:key|token|secret|auth)["']?\s*:\s*${VALUE}`, 'i'),
  /\bBearer\s+[\w.~+/-]{12,}|\/\/[^\s/:@]+:[^\s/@$<{][^\s/@]*@|\bsshpass\s+-p|\bcurl\b[^\n]*\s(?:-u|--user)[\s=]*["']?[^\s:]+:[^\s$<{"']/i,
  // Une valeur donnée à un coffre de secrets.
  new RegExp(String.raw`\bsecrets?\s+(?:set|put|add)\b[^\n]*(?:\s(?:-b|--body|--value)[\s=]+|\s\w+=)${VALUE}`, 'i'),
  new RegExp(String.raw`\b(?:echo|printf)\s+(?:-\w+\s+)*${VALUE}[^|\n]*\|[^\n]*\b(?:env\s+add|secrets?|login)\b`, 'i'),
]
const isSecret = (text: string) => SECRETS.some(r => r.test(text))
/** Un caractère qui ne se voit pas, ou qui retourne le texte : la commande lue ne serait pas celle collée. */
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/
/** Une adresse dont l'hôte se lit tel qu'il est : en https, sans compte devant l'hôte, sans lettre qui en imite une autre. */
const PLAIN_URL = /^https:\/\/([a-z0-9.-]+)(?::\d+)?(?:[/?#]\S*)?$/i

const LEAD = /^à toi(?:\s*,?\s*\d+)?\s*:\s*(.*)$/i
/** « Rien », ou ce qu'il ne faut pas faire. */
const NOTHING = /^(?:rien|aucune?|ne|n['’])(?![\p{L}])|^n['’]/iu
const LINK = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>)\]]+)/

const unquoted = (line: string) => line.replace(/^\s*(?:>\s?)+/, '')
const plain = (text: string) => text.replace(/\*\*|__/g, '')

/** Une ligne lancée au terminal, ou une commande de Claude (« /reload-plugins »). `alone` : un seul mot suffit. */
function isCommand(text: string, alone: boolean): boolean {
  if (/^\/[a-z][\w-]*(?::[\w-]+)?(?:\s|$)/.test(text)) return true
  const words = text.split(/\s+/)
  let i = 0
  while (/^[A-Za-z_]\w*=/.test(words[i] ?? '')) i++
  const first = words[i] ?? ''
  if (/^(?:\.{1,2}|~)\/\S/.test(first) || /^\S+\/\S+\.(?:sh|py|mjs)$/.test(first)) return true
  return PROGRAMS.has(first) && (alone || words.length > i + 1)
}

/** Le bloc de code d'un geste : ses lignes sans invite (`$ `) ni commentaire avant la première vraie, si celle-ci est une
 *  commande. Ce qui est rendu ici est ce qui se contrôle, se montre et se copie. */
function blockCommand(lines: readonly string[]): string | undefined {
  const kept = lines.map(l => l.replace(/^\s*\$\s+/, '').replace(/\s+$/, '')).filter(l => l !== '')
  const start = kept.findIndex(l => !l.trimStart().startsWith('#'))
  return start >= 0 && isCommand(kept[start]!.trim(), true) ? kept.slice(start).join('\n').trim() : undefined
}

/** `aside` : une puce hors de la citation du « À toi » ; elle raconte souvent la suite, seule sa commande compte (RM-892). */
type Item = { text: string[]; blocks: string[][]; aside?: boolean }

/** Les demandes d'un message : le texte et les blocs de code de chaque « À toi », une par puce quand il en a. */
function itemsOf(answer: string): Item[] {
  const items: Item[] = []
  let at: Item | undefined
  let fence: string[] | undefined
  let mark = ''
  let gap = false
  let quoted = false
  for (const raw of answer.split('\n')) {
    const line = unquoted(raw)
    const fenced = /^\s*(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (fenced && fenced[1]!.startsWith(mark)) {
        fence = undefined
        gap = true
      } else fence.push(line)
      continue
    }
    if (fenced) {
      mark = fenced[1]!
      fence = []
      at?.blocks.push(fence)
      continue
    }
    const lead = LEAD.exec(plain(line.replace(/^[\s*-]+/, '')).trim())
    if (lead) {
      at = undefined
      gap = false
      quoted = /^\s*>/.test(raw)
      if (NOTHING.test(lead[1]!)) continue
      at = { text: [lead[1]!], blocks: [] }
      items.push(at)
      continue
    }
    if (!at) continue
    if (line.trim() === '') {
      gap = true
      continue
    }
    const bullet = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line)
    if (bullet) {
      at = { text: [bullet[1]!], blocks: [], aside: quoted && !/^\s*>/.test(raw) }
      items.push(at)
      gap = false
    } else if ((gap && !/^\s*>/.test(raw) && !/^\s{2,}/.test(line)) || /^\s*(?:#|\*\*[^*]+:\s*\*\*|\|)/.test(line)) at = undefined
    else at.text.push(line.trim())
  }
  return items
}

/** La phrase d'un geste : sans sa commande ni sa mise en forme, un lien dit par son nom, une majuscule. */
function sayOf(text: string, code: string | undefined): string {
  const said = plain(code === undefined ? text : text.replace(`\`${code}\``, ''))
    // Un nom de lien écrit comme une adresse cède la place à la vraie.
    .replace(/\[(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/:?#][^\]]*)?\]\((https:\/\/[^)\s]+)\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/https:\/\/(\S+?)\/?(?=[\s).,;]|$)/g, '$1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.)])/g, '$1')
    .replace(/(?:[\s:;,.–—-]|\s(?:avec|par|via|puis|et))+$/i, '')
    .trim()
  const first = /^(.{12,}?[^\s.]{2})[.!?]\s+(?=\p{Lu})/u.exec(said)?.[1] ?? said
  return first === '' ? '' : clip(first.charAt(0).toUpperCase() + first.slice(1), SAY_MAX)
}

/** Une commande sans le `cd <dossier> &&` qui la précède : la même, dite de deux façons. */
const withoutFolder = (command: string) => command.replace(/^cd[ \t]+(?:"[^"`(]*"|'[^']*'|[^\s"'`();&|<>]+)[ \t]*(?:&&|;|\n)\s*/, '')

/** Plus d'une commande, le `cd` du début mis à part : la ligne le dit avant qu'on la copie. Seul un `\` simple en fin de
 *  ligne continue la commande ; tout autre retour à la ligne, commentaire compris, compte pour une suite. */
export const manyCommands = (command: string): boolean =>
  /[\n;&|`]|\$\(|[<>]\(/.test(withoutFolder(command.replace(/(?<!\\)\\\n[ \t]*/g, ' ')).trim())

const REPO = /^[\w.-]+\/[\w.-]+$/
const PULL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)\/?$/
/** Les options sans valeur d'une fusion ordinaire ; `--admin`, `--auto` et toute autre n'en font pas une. */
const MERGE_FLAGS = new Set(['--squash', '--merge', '--rebase', '--delete-branch', '-s', '-m', '-r', '-d'])

/** La fusion que lance une commande, si elle ne fait que ça et ne vise qu'une PR, nommée par elle-même : son numéro, et
 *  son dépôt (`-R`, l'adresse de la PR, sinon le lien de la même PR à côté). Un argument inconnu ou en trop : aucune. */
function mergeOf(command: string, link: string | undefined): string | undefined {
  const args = /^gh[ \t]+pr[ \t]+merge((?:[ \t]+[\w.:/=@-]+)+)$/.exec(withoutFolder(command).trim())?.[1]
  const words = args?.trim().split(/[ \t]+/) ?? []
  const prs: string[] = []
  const repos: string[] = []
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!
    const url = PULL.exec(word)
    if (word === '-R' || word === '--repo') repos.push(words[++i] ?? '')
    else if (word.startsWith('--repo=')) repos.push(word.slice(7))
    else if (word === '--match-head-commit') {
      if (!/^[0-9a-f]{7,40}$/i.test(words[++i] ?? '')) return undefined
    } else if (url) {
      repos.push(url[1]!)
      prs.push(url[2]!)
    } else if (/^\d+$/.test(word)) prs.push(word)
    else if (!MERGE_FLAGS.has(word)) return undefined
  }
  if (prs.length !== 1) return undefined
  const near = PULL.exec(link ?? '')
  if (repos.length === 0 && near && near[2] === prs[0]) repos.push(near[1]!)
  const same = repos.length > 0 && repos.every(r => REPO.test(r) && r.toLowerCase() === repos[0]!.toLowerCase())
  return same ? `pr:${repos[0]}#${prs[0]}` : undefined
}

/** Le dépôt et le numéro d'une clé de fusion, pour demander à GitHub si elle est faite. */
export function mergeRef(key: string): { repo: string; n: string } | undefined {
  const m = /^pr:([\w.-]+\/[\w.-]+)#(\d+)$/.exec(key)
  return m ? { repo: m[1]!, n: m[2]! } : undefined
}

/** La PR dont la fin enlève un geste : celle d'une fusion, ou d'une page qui n'est que cette PR (RM-892). */
export function pullOf(g: Asked): { repo: string; n: string } | undefined {
  const page = g.kind === 'page' ? PULL.exec(g.open ?? '') : null
  return page ? { repo: page[1]!, n: page[2]! } : g.kind === 'fusion' ? mergeRef(g.key) : undefined
}

const prUrl = (key: string): string | undefined => {
  const ref = mergeRef(key)
  return ref && `https://github.com/${ref.repo}/pull/${ref.n}`
}

/** L'hôte qu'ouvre un geste, dit sur sa ligne. */
export const openHost = (url: string): string | undefined => PLAIN_URL.exec(url)?.[1]?.toLowerCase()

/** Ce qu'un geste a le droit de porter : rien de secret ni de caché, une adresse lisible, une fusion qui n'est que ça. */
function isSafe(g: Asked): boolean {
  if ([g.say, g.copy, g.open].some(t => t !== undefined && (isSecret(t) || HIDDEN.test(t)))) return false
  if (g.open !== undefined && openHost(g.open) === undefined) return false
  return g.kind !== 'fusion' || (g.open === prUrl(g.key) && g.open !== undefined && (g.copy === undefined || mergeOf(g.copy, g.open) === g.key))
}

/** Les gestes qu'un message demande, dans l'ordre ; vide quand « À toi » ne porte rien à copier ni à ouvrir. */
export function askedIn(answer: string): Asked[] {
  const found = new Map<string, Asked>()
  for (const item of itemsOf(answer)) {
    const text = item.text.join(' ')
    // Une commande citée dans une demande d'autorisation se lance dans sa session, pas ici.
    const inline = /\bautoris/i.test(text) ? undefined : [...text.matchAll(/`([^`]+)`/g)].map(m => m[1]!.trim()).find(c => isCommand(c, false))
    const blocks = item.blocks.map(blockCommand).filter((c): c is string => c !== undefined)
    const link = LINK.exec(text)
    const url = (link?.[2] ?? link?.[3])?.replace(/[.,;:]+$/, '')
    const say = sayOf(text, blocks.length > 0 ? undefined : inline)
    const commands = blocks.length > 0 ? blocks : inline !== undefined ? [inline] : []
    commands.forEach((copy, i) => {
      if (copy.length > COPY_MAX) return
      const merge = mergeOf(copy, url)
      const key = merge ?? `cmd:${withoutFolder(copy).replace(/\s+/g, ' ')}`
      const open = merge && prUrl(merge)
      const own = i === 0 && say !== '' ? say : merge ? `Fusionner la PR ${mergeRef(merge)!.n}` : `Lancer ${clip(copy.split('\n')[0]!, 60)}`
      found.set(key, { key, kind: merge ? 'fusion' : 'commande', say: own, copy, ...(open ? { open } : {}) })
    })
    if (commands.length === 0 && url !== undefined && !item.aside) {
      // Une PR à fusionner donnée par son lien : sa fin se lit sur GitHub, comme celle d'une commande de fusion.
      const pr = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/.exec(url)
      const merge = pr && /fusionn|\bmerge/i.test(text)
      const key = merge ? `pr:${pr[1]}#${pr[2]}` : `url:${url.replace(/\/+$/, '')}`
      found.set(key, { key, kind: merge ? 'fusion' : 'page', say, open: merge ? prUrl(key)! : url })
    }
  }
  return [...found.values()].filter(isSafe)
}

/** Les gestes d'une session, les nouveaux joints : un geste redit garde sa première heure et prend sa dernière forme. */
export function joinAsked(list: readonly Gesture[], asked: readonly Asked[], from: { session: string; project: string; at: number }): Gesture[] {
  const out = new Map(list.map(g => [g.key, g]))
  for (const a of asked) {
    // La même commande dans deux projets fait deux gestes.
    const key = a.kind === 'commande' ? `${a.key} @${from.project}` : a.key
    const held = out.get(key)
    const copy = held?.copy !== undefined && a.copy !== undefined && a.kind === 'commande' && withoutFolder(a.copy) === a.copy ? held.copy : a.copy
    out.set(key, { ...a, key, ...(copy === undefined ? {} : { copy }), session: from.session, project: from.project, at: held?.at ?? from.at, last: from.at })
  }
  return [...out.values()].filter(g => from.at - g.last <= GESTURE_KEEP_MS).slice(-PER_SESSION)
}

/** Ce qui reste à faire, toutes sessions réunies, le plus ancien d'abord ; le même geste une seule fois. */
export function leftOf(lists: readonly (readonly Gesture[])[], done: Readonly<Record<string, number>>, now: number): Gesture[] {
  const out = new Map<string, Gesture>()
  for (const g of lists.flat()) {
    const at = done[g.key]
    if (now - g.last > GESTURE_KEEP_MS || (at !== undefined && g.last < at + DONE_HOLD_MS)) continue
    const held = out.get(g.key)
    out.set(g.key, held ? { ...(held.last >= g.last ? held : g), at: Math.min(held.at, g.at) } : g)
  }
  return [...out.values()].sort((a, b) => a.at - b.at)
}

/** L'âge d'un geste, court. */
export function agoOf(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return "à l'instant"
  return `il y a ${min < 60 ? `${min} min` : min < 48 * 60 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} j`}`
}

/** Les gestes d'un fichier d'état ; une entrée abîmée se saute, une entrée que `askedIn` aurait refusée aussi. */
export function gesturesOf(value: unknown): Gesture[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is Gesture => {
    const g = v as Partial<Gesture> | null
    if (!g || typeof g !== 'object') return false
    const texts = [g.key, g.say, g.session, g.project].every(x => typeof x === 'string')
    const times = [g.at, g.last].every(x => typeof x === 'number' && Number.isFinite(x))
    const acts = (typeof g.copy === 'string' || g.copy === undefined) && (typeof g.open === 'string' || g.open === undefined)
    return texts && times && acts && (g.copy ?? g.open) !== undefined && (g.kind === 'commande' || g.kind === 'fusion' || g.kind === 'page') && isSafe(g as Gesture)
  })
}

/** Les gestes faits : leur clé et l'heure de la coche. */
export function doneOf(value: unknown): Record<string, number> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])))
}
