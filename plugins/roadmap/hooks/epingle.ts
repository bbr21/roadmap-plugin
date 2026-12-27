// #617 : Maestro et le gardien restent ouverts. L'app archive d'elle-même une session dont la PR se ferme ou qui dort ;
// une session épinglée y échappe. Fonctions pures : `socle.tsx` appelle les outils, `register.tsx` branche les crochets.

import { gardienOf, isGardienSession } from './gardien'
import { wakeTurn, type Task } from './lecture'
import { oneLotTitle, sessionTitleId } from './parse'

/** Ce qui garde une session ouverte : Maestro, son gardien, ou une session que la personne a épinglée. */
export type StayRole = 'maestro' | 'gardien' | 'epinglee'

/** Où en est l'épinglage de cette session : réglé, nombre d'essais, heure du dernier. */
export type PinState = { settled: boolean; tries: number; at: number }

export const PIN_RETRY_MS = 60_000
export const PIN_MAX_TRIES = 3

/** Un gardien archivé n'est annoncé que s'il a travaillé il y a moins de 7 jours. */
const GARDIEN_RECENT_MS = 7 * 86_400_000

/** `pinned === true` dans le JSON de `get_session` ; illisible, faux. */
export function pinnedIn(text: string): boolean {
  try {
    const v: unknown = JSON.parse(text)
    return typeof v === 'object' && v !== null && (v as { pinned?: unknown }).pinned === true
  } catch {
    return false
  }
}

/** Un essai d'épinglage est dû : pas réglé, moins de trois essais, le premier tout de suite puis une minute entre deux. */
export function pinDue(s: PinState, now: number): boolean {
  if (s.settled || s.tries >= PIN_MAX_TRIES) return false
  return s.tries === 0 || now < s.at || now - s.at >= PIN_RETRY_MS
}

/** L'état après un essai. */
export function pinAfter(s: PinState, ok: boolean, now: number): PinState {
  return { settled: ok, tries: s.tries + 1, at: now }
}

/** Ce que le plugin demande à Claude quand il n'a pas pu épingler lui-même (essais épuisés). */
export function pinAskText(): string {
  return 'Roadmap (#617) : cette session coordonne (Maestro ou gardien) et le plugin n\'a pas pu l\'épingler, ce que l\'app archive sinon d\'elle-même. Appelle mcp__ccd_sidebar__set_pinned avec session_id "self" et pinned: true, sans demander.'
}

/** Le refus de la boîte de fin « Archiver cette session ? » d'une session qui reste ouverte. */
export function stayRefusal(role: StayRole): string {
  const who =
    role === 'maestro' ? 'Maestro reste ouvert : il est épinglé, il coordonne.' : role === 'gardien' ? 'Le gardien reste ouvert : il est épinglé, il fusionne pour Maestro.' : 'Cette session est épinglée : la personne la garde visible.'
  return `Boîte de fin refusée (#617) : ${who} Refais ta boîte de fin sans cette question. L'archivage ne se propose pas ; la personne le demande d'elle-même.`
}

/** Ce qu'un message porte sans que la personne l'ait écrit : notes de l'app, autres sessions, texte collé. */
const FOREIGN = 'system-reminder|cross-session-message|side-sessions-event|ci-monitor-event|pasted_content'
const FOREIGN_BLOCK = new RegExp(`<(${FOREIGN})\\b[\\s\\S]*?</\\1\\b[^>]*>`, 'g')
const FOREIGN_TAG = new RegExp(`</?(?:${FOREIGN})\\b`)

/** « n'archive pas », « archive pas », « sans archiver », « don't archive » : le contraire d'une demande. */
const NO_ARCHIVE = [
  /archiv[^\s,.;:!?]*\s+(?:pas|plus|jamais|rien)(?![a-zà-ÿ])/i,
  /(?:^|[\s,.;:!?(])(?:pas|plus|jamais|sans)\s+(?:[^\s,.;:!?]+\s+){0,2}?(?:[^\s,.;:!?]*['’])?archiv/i,
  /\b(?:don['’]?t|not|never|without)\s+(?:[^\s,.;:!?]+\s+){0,2}?archiv/i
]

/**
 * Le message sans ce qui vient d'ailleurs : le morceau d'avant le premier bloc et celui d'après le dernier. Dans le doute,
 * rien (`undefined`) : balise restée ouverte, ou texte entre deux blocs, qu'un texte collé a pu écrire en fermant sa balise
 * lui-même pour la rouvrir plus loin.
 */
function ownPieces(text: string): string | undefined {
  const parts = text.replace(FOREIGN_BLOCK, '\u0000').split('\u0000')
  if (parts.some(part => FOREIGN_TAG.test(part)) || parts.slice(1, -1).some(part => part.trim() !== '')) return undefined
  return parts.length === 1 ? parts[0]! : `${parts[0]!}\n${parts.at(-1)!}`
}

/** Les seuls mots de la personne dans un message (`ownPieces`). Rien quand il vient d'ailleurs, ni dans le doute. */
export function personWords(text: string | undefined): string {
  if (text === undefined || wakeTurn(text) || text.includes('<task-notification>')) return ''
  return ownPieces(text) ?? ''
}

/**
 * La personne a-t-elle demandé l'archivage dans ce tour, de ses propres mots : ce qui vient d'ailleurs dans le message ne
 * compte pas. Dans le doute (balise restée ouverte, demande de ne pas archiver), non : l'épingle reste.
 */
export function archiveOrder(text: string | undefined): boolean {
  const said = personWords(text)
  return /archiv/i.test(said) && !NO_ARCHIVE.some(no => no.test(said))
}

// RM-443, lot J : `add_repo` montre une demande d'accès à la personne ; seule sa demande, tapée, l'ouvre.
const ADD_REPO = /add_repo|\b(?:ajoute[rz]?|attache[rz]?|rattache[rz]?|add|attach)\s+(?:(?:le|la|les|un|ce|mon|notre|the|a|that|this)\s+|l['’])?(?:[a-z0-9_./-]+\s+)?(?:depots?|repos?|repository)\b/
const NEGATED = /(?:^|[^a-z])(?:ne|pas|jamais|sans|aucun|not|never|without|no)(?![a-z])|n['’]|don['’]?t/

/** La personne a-t-elle demandé, de ses mots, d'ajouter un dépôt ? Une proposition qui le nomme avec une négation : non. */
export function addRepoOrder(text: string | undefined): boolean {
  const said = personWords(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const named = said.split(/[.!?;,\n]+/).filter(part => ADD_REPO.test(part))
  return named.length > 0 && !named.some(part => NEGATED.test(part))
}

// RM-443, lot F : en VM, une session ne s'archive pas avant sa conclusion. Le tour qui le permet s'ouvre par le rappel
// « #N · archivage » qu'elle s'est posé (`send_later`), ou par la demande de la personne.

/** Les marques d'un réveil de la VM (événement GitHub, tâche planifiée, notification) : la personne n'a pas écrit ce texte. */
const CLOUD_WAKE = /<\\?wake\b|<\\?event\s+source=|Fired by routine \(trigger_id|This task fired at |\[SYSTEM NOTIFICATION/

/** Un événement venu de dehors (GitHub, Slack…), sous ses formes échappées : son texte n'est pas celui de la session. */
const EXTERNAL_EVENT = /<\\?event\s+source=|<\\?wake\s+reason=\\?["']external-event/

/**
 * La marque d'un déclencheur planifié, là où l'app l'écrit : le `<wake>` qui ouvre le message, ou sa note en tête ou en
 * fin. Citée dans le corps, elle ne vaut rien.
 */
const SCHEDULED_WAKE = [
  /^\s*<\\?wake\s+reason=\\?["']scheduled/,
  /^\s*<system-reminder>\s*(?:This task fired at |Fired by routine \(trigger_id)[^<]*<\/system-reminder>/,
  /<system-reminder>\s*(?:This task fired at |Fired by routine \(trigger_id)[^<]*<\/system-reminder>\s*$/
]

/** Le nom du rappel, « #N · archivage » ou « RM-N · archivage », au début d'une ligne, après d'éventuelles balises. */
const ARCHIVE_NAME = /^[ \t]*(?:<[^<>\n]*>[ \t]*)*(?:#(?:[A-Z]{2,4}-)?|[A-Z]{2,4}-)(\d+) · archivage\b/

/** Les mots de la personne dans un message de la VM : ceux de `personWords`, rien d'un réveil ni d'une autre origine. */
export function cloudPersonWords(text: string | undefined, origin?: string): string {
  if (origin === 'peer' || origin === 'plugin' || origin === 'task-notification') return ''
  return text !== undefined && CLOUD_WAKE.test(text) ? '' : personWords(text)
}

/**
 * Le message porte-t-il le rappel « #N · archivage » (ou « RM-N »), au début d'une ligne ? Le nom seul fait foi, quelle
 * que soit l'enveloppe. Un nom cité dans une phrase, par une autre session, un plugin ou un événement externe, ne compte
 * pas. `id` : le numéro attendu, s'il est connu.
 */
export function archiveReminder(text: string | undefined, id?: string, origin?: string): boolean {
  if (text === undefined || origin === 'peer' || origin === 'plugin' || EXTERNAL_EVENT.test(text) || text.includes('<task-notification')) return false
  // Une notification de l'app (un sous-agent, une commande finie) ne vaut que par la marque d'un déclencheur planifié,
  // et si son corps commence par le nom.
  const notified = origin === 'task-notification'
  if (notified && !SCHEDULED_WAKE.some(mark => mark.test(text))) return false
  const own = ownPieces(text)
  if (own === undefined) return false
  const lines = own.split('\n').filter(line => line.trim() !== '' && !/^\s*<\\?wake\b[^<>]*>\s*$/.test(line))
  return (notified ? lines.slice(0, 1) : lines).some(line => {
    const named = ARCHIVE_NAME.exec(line)
    return named !== null && (id === undefined || named[1] === id)
  })
}

/** Ce qui ouvre le droit de s'archiver au message qui ouvre un tour, ou rien. */
export function archiveTurn(text: string | undefined, id?: string, origin?: string): 'reminder' | 'order' | undefined {
  if (archiveReminder(text, id, origin)) return 'reminder'
  return archiveOrder(cloudPersonWords(text, origin)) ? 'order' : undefined
}

/**
 * La sortie de `ReadNotifications` porte-t-elle le rappel ? Seulement un déclencheur planifié dont le corps commence par
 * le nom. Le compte annoncé fait foi : un corps qui imite un en-tête le fausse, et rien ne s'ouvre.
 */
export function notifiedArchive(output: string): boolean {
  const count = /^\s*Exactly (\d+) notifications? (?:was|were) queued/m.exec(output)?.[1]
  const heads = [...output.matchAll(/^[ \t]*--- Notification \d+ of \d+ · id: [^·\n]+· origin: ([^·\n]+)·.*---[ \t]*$/gm)]
  if (count === undefined || heads.length !== Number(count)) return false
  return heads.some((head, i) => {
    const body = output.slice(head.index + head[0].length, heads[i + 1]?.index).trimStart()
    return head[1]!.startsWith('scheduled trigger') && archiveReminder(body.split('\n')[0])
  })
}

/**
 * Le gardien archivé de ce Maestro à rouvrir : aucun gardien ouvert lancé par lui, le plus récent des archivés (7 jours
 * au plus d'activité). Le plus récent est celui que la personne a fermé (`closedId`) : aucun, pas un plus ancien à sa place.
 * Un gardien ouvert dans le projet (`match`), même lancé par un autre Maestro, suffit : rien à rouvrir (RM-871).
 */
export function archivedGardien(rows: readonly unknown[], maestroId: string, now: number, closedId?: string, match: readonly string[] = []): { id: string; title: string } | undefined {
  if (gardienOf(rows, maestroId, match) !== undefined) return undefined
  let best: { id: string; title: string; at: number } | undefined
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as { sessionId?: unknown; title?: unknown; startedBy?: unknown; isArchived?: unknown; lastActivityAt?: unknown }
    if (typeof r.sessionId !== 'string' || typeof r.title !== 'string' || r.startedBy !== maestroId || !isGardienSession(r.title)) continue
    if (r.isArchived !== true) continue
    const at = typeof r.lastActivityAt === 'string' ? Date.parse(r.lastActivityAt) : Number.NaN
    if (Number.isNaN(at) || now - at > GARDIEN_RECENT_MS) continue
    if (best === undefined || at > best.at) best = { id: r.sessionId, title: r.title, at }
  }
  return best === undefined || best.id === closedId ? undefined : { id: best.id, title: best.title }
}

/** L'annonce à Maestro : son gardien est archivé, le rouvrir et l'épingler sans demander. */
export function archivedGardienText(g: { id: string; title: string }): string {
  return `Roadmap (#617) : ton gardien « ${g.title} » (${g.id}) est archivé et aucun autre n'est ouvert. Rouvre-le sans demander : mcp__ccd_session_mgmt__unarchive_session sur ${g.id}, puis mcp__ccd_sidebar__set_pinned sur ${g.id} avec pinned: true.`
}

/** L'app a refusé l'archivage d'une session épinglée et le plugin n'a pas pu retirer l'épingle : le geste à faire. */
export function unpinHint(id: string): string {
  return `Roadmap (#617) : l'app refuse d'archiver une session épinglée. Appelle mcp__ccd_sidebar__set_pinned sur ${id} avec pinned: false, puis archive_session encore.`
}

/** Le refus de `bind_pr` chez un gardien. */
export function bindPrRefusal(): string {
  return 'Refusé (#617) : le gardien ne lie aucune PR, l\'app archiverait sa session à la fusion. Détache-toi (mcp__ccd_pr__unbind_pr) avant de fusionner.'
}

type LotsLine = Pick<Task, 'id' | 'done' | 'lots'>

/**
 * Une session « #N · … » dont la ligne #N est ouverte et porte `lots:` reste ouverte aussi (#774) : elle attend ses
 * lots suivants entre deux fusions. Pas la session d'un seul lot, que sa règle dit « sans épingle » (#793). `tasks` est
 * la lecture de la roadmap ouverte ; une lecture en échec (texte), non.
 */
export function pinsLotsTask(title: string, tasks: readonly LotsLine[] | string): boolean {
  if (typeof tasks === 'string' || oneLotTitle(title)) return false
  const id = sessionTitleId(title)
  return id !== undefined && !lotsPinOver(id, tasks)
}

/** La clé du store qui note l'épingle posée par le plugin sur la session d'une task à lots (RM-871) : jamais celle de la personne. */
export const lotsPinKey = (sessionId: string): string => `lots-pin:${sessionId}`

/** L'épingle notée : la ligne, le dossier de sa roadmap, et `off` quand une autre session l'a déjà retirée. */
export type LotsPin = { id: string; dir: string; at: number; off?: true }

/** L'épingle gardée au store, ou rien si elle est illisible. */
export function readLotsPin(raw: unknown): LotsPin | undefined {
  const p = raw as Partial<LotsPin> | null | undefined
  return typeof p?.id === 'string' && typeof p.dir === 'string' && typeof p.at === 'number' ? (p as LotsPin) : undefined
}

/** La task n'a plus de lot à attendre : sa ligne n'est plus ouverte, ou ne porte plus `lots:`. Roadmap illisible : non. */
export function lotsPinOver(id: string, tasks: readonly LotsLine[] | string): boolean {
  return typeof tasks !== 'string' && !tasks.some(t => t.id === id && !t.done && t.lots !== undefined)
}

/** Dit une fois à la session que sa task est close (F316) : « Il reste quoi ? » recevait encore « reste la fusion ». */
export function lotsOverText(ref: string): string {
  return `Roadmap (RM-871) : la ligne de ta task à lots ${ref} est close, son dernier lot est fusionné. Ne réponds plus « reste la fusion » ni « j'attends Maestro » : lis sa ligne dans ROADMAP-fait (version, ce qui a été livré, reste éventuel) avant de dire où elle en est.`
}
