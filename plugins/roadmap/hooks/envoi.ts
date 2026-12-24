// RM-873, lot B : l'email part, la task se ferme (docs/plans/feat-email-parti-task-fermee/spec.md). Les règles et
// les textes, purs ; les effets restent dans `socle.tsx`, `rattache.tsx` et `panneau.tsx`. Importe `lecture.ts` et
// `parse.ts`, jamais l'inverse.

import { isSafeMailName } from './lecture'
import { taskLabel } from './parse'
import type { Task } from './parse'

/** Les noms qu'on peut dire à Claude ; les autres comptent sans se nommer. */
function namedMails(paths: readonly string[]): string {
  const safe = paths.filter(isSafeMailName).map(p => `\`${p}\``)
  if (safe.length === 0) return 'un de ses emails'
  return `${safe.join(', ')}${safe.length < paths.length ? ' et un de ses emails' : ''}`
}

/**
 * RM-873 : pourquoi un email parti ne ferme pas sa task, ou rien. `unsent` : ses autres emails pas partis ;
 * `sharedWith` : les autres tasks ouvertes qui portent le même email.
 */
export function sentDoubt(o: { task: Task; open: readonly Task[]; sharedWith: readonly string[]; unsent: readonly string[] }): string | undefined {
  if (o.unsent.length > 0) return `${namedMails(o.unsent)} : pas encore parti`
  const kids = o.task.id === undefined ? [] : o.open.filter(t => !t.done && t.parent === o.task.id && t.id !== o.task.id)
  if (kids.length > 0) return `des sous-tasks restent ouvertes (${kids.map(t => (t.id ? taskLabel(t.id, t.prefix) : 'sans numéro')).join(', ')})`
  const lots = o.task.lots
  if (lots && lots.done < lots.total) return `ses lots ne sont pas finis (${lots.done}/${lots.total})`
  return o.sharedWith.length > 0 ? `le même email est rattaché aussi à ${o.sharedWith.join(', ')}` : undefined
}

/** La demande de fin de tour : un email vient de passer à « envoyé » sur une task ouverte. */
export function sentReminder(o: { task: string; path: string; doubt?: string | undefined; child: boolean }): string {
  const mail = isSafeMailName(o.path) ? `\`${o.path}\`` : 'un de ses emails'
  const head = `Plugin roadmap : ${mail} est marqué envoyé, et ${o.task} est encore ouverte`
  if (o.doubt !== undefined) return `${head} : ne ferme rien, ${o.doubt}. Dis-le en une phrase.`
  return [
    // Une fille de Maestro n'écrit pas la roadmap.
    o.child
      ? `${head}. Écris sous « Pour Maestro » : \`done\` sur ${o.task}, ou dis pourquoi non (s'il reste du travail, nomme-le).`
      : `${head} : ferme-la dans ce tour par la skill tasks (\`done\`, l'envoi pour preuve), ou dis en une phrase pourquoi non (s'il reste du travail, nomme-le).`,
    'Une réponse est attendue : \`handoff\` à la place, la task se ferme et sa suite s\'ouvre.',
  ].join('\n')
}

/** L'encart « #N fermée : email parti » reste dix minutes. */
export const SENT_CLOSED_MS = 600_000

/** La suite d'une task fermée : la ligne neuve qui la nomme par `src:`, `parent:` ou `après:`. */
export function sentNext(added: readonly Task[], id: string): string | undefined {
  const names = (v: string | undefined) => v !== undefined && v.split(/[,\s]+/).some(w => w.replace(/^(?:#|[A-Z]{2,4}-)/, '') === id)
  return added.find(t => t.id !== undefined && t.id !== id && (names(t.src) || names(t.parent) || names(t.apres)))?.id
}

/** Ce que dit l'encart. */
export function sentClosedSay(o: { id: string; next?: string | undefined; prefix?: string | undefined }): string {
  return `${taskLabel(o.id, o.prefix)} fermée : email parti${o.next === undefined ? '' : `, la suite en ${taskLabel(o.next, o.prefix)}`}`
}

/** « Annuler » par Claude : les numéros seuls. */
export function reopenAskText(o: { id: string; next?: string | undefined; prefix?: string | undefined }): string {
  const suite = o.next === undefined ? '' : ` et retire sa suite ${taskLabel(o.next, o.prefix)}`
  return `Rouvre ${taskLabel(o.id, o.prefix)}${suite} par la skill tasks`
}

/** Le statut qu'écrit le panneau quand la personne coche une task dont un email est encore en brouillon. */
export function clickedSentStatus(day: string, person: string): string {
  return `Envoyé le ${day}, dit par ${person} au panneau`
}

/** Ce que la fiche dit avant « Marquer faite » : le clic vaudra envoi. */
export function sentByClickNote(unsent: readonly string[]): string {
  return `« Marquer faite » dira aussi que ${unsent.length > 1 ? 'les emails sont partis' : "l'email est parti"} : ${unsent.join(', ')}.`
}

/** Un champ « Statut » d'en-tête : son étiquette (gras compris), puis sa valeur, jusqu'au « · » suivant. */
const STATUS_FIELD_RE = /^(\s*(?:\*\*|__)?(?:statut|status)\s*:\s*(?:\*\*|__)?[ \t]*)(.*)$/i
/** La même ligne d'en-tête que lit `draftHeaders` (`lecture.ts`). */
const HEADER_RE = /^\s*(?:\*\*|__)?[\p{L}][\p{L}\p{N} ._-]{0,40}?\s*:/u
/** Le « · » qui sépare plusieurs champs sur une ligne. */
const FIELD_SEP_RE = /(\s+·\s+)/

/** La ligne avec `field` à la place de son champ « Statut » ; `undefined` si elle n'en a pas. */
function withStatusField(line: string, field: (label: string) => string): string | undefined {
  const parts = line.split(FIELD_SEP_RE)
  let found = false
  const next = parts.map((part, i) => {
    const m = i % 2 === 0 ? STATUS_FIELD_RE.exec(part) : null
    if (!m) return part
    found = true
    return field(m[1]!)
  })
  return found ? next.join('') : undefined
}

/**
 * Le texte d'un email avec ce statut en tête : sa ligne « Statut » remplacée à sa place (une seule reste), sinon
 * une ligne de plus là où les en-têtes commencent. Le corps et les fins de ligne ne bougent pas d'un octet.
 */
export function withSentStatus(text: string, status: string): string {
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : ''
  // Les lignes aux rangs pairs, leurs fins de ligne aux impairs.
  const parts = text.slice(bom.length).split(/(\r\n|\n|\r)/)
  const lines = parts.filter((_, i) => i % 2 === 0)
  const ends = parts.filter((_, i) => i % 2 === 1)
  const eol = ends[0] ?? '\n'
  const join = () => bom + lines.map((l, i) => l + (ends[i] ?? '')).join('')
  const insert = (at: number, ...added: string[]) => {
    lines.splice(at, 0, ...added)
    ends.splice(at, 0, ...added.map(() => eol))
    return join()
  }
  const blank = (i: number) => (lines[i] ?? '').trim() === ''
  let start = 0
  while (start < lines.length && blank(start)) start++
  if (/^#\s+/.test(lines[start] ?? '')) {
    start++
    while (start < lines.length && blank(start)) start++
  }
  const front = lines[start]?.trim() === '---' ? lines.findIndex((l, k) => k > start && l.trim() === '---') : -1
  let end = front
  if (front < 0) {
    end = start
    while (end < lines.length && (blank(end) || HEADER_RE.test(lines[end]!))) end++
  }
  const from = front < 0 ? start : start + 1
  const line = `**Statut :** ${status}`
  let written = false
  for (let i = from; i < end; i++) {
    // Un front matter garde sa clé ; un en-tête prend la forme « **Statut :** ».
    const next = withStatusField(lines[i]!, label => (front >= 0 ? `${label.trimEnd()} ${status}` : line))
    if (next === undefined) continue
    if (!written) lines[i] = next
    else if (!FIELD_SEP_RE.test(lines[i]!)) {
      lines.splice(i, 1)
      ends.splice(i, 1)
      i--
      end--
    }
    written = true
  }
  if (written) return join()
  if (front >= 0) return insert(from, `statut: ${status}`)
  return end > start ? insert(start, line) : insert(start, line, '')
}

/** Le nom d'une skill de catch-up : `catch-up`, `aafes-catch-up`, `sharp:catch-up`. */
const CATCH_UP_SKILL = /(?:^|[:-])catch-?up$/i
/** Le message qui le demande, en tête : « fais le catch-up », « catch-up AAFES », pas « le catch-up de Rong est prévu lundi ». */
const CATCH_UP_ASK = /^(?:ok[\s,]+)?(?:\/[\w:-]*catch-?up\b|(?:(?:peux-tu|tu peux)\s+)?(?:fais|faire|lance|lancer|relance|refais)(?:-moi)?\s+(?:le|un)\s+catch[- ]?up\b|catch[- ]?up(?:\s+[\p{L}\d]+)?[\s.!]*$)/iu

export function isCatchUp(o: { skill?: string; text?: string }): boolean {
  if (o.skill !== undefined && CATCH_UP_SKILL.test(o.skill)) return true
  if (o.text === undefined) return false
  return CATCH_UP_ASK.test(o.text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim())
}

/** Les emails qu'une liste nomme ; le reste se compte. */
const CATCH_UP_MAX = 20

/** Le filet du catch-up (RM-873) : les emails pas partis des tasks ouvertes, à chercher dans les envoyés ; rien sans email. */
export function catchUpText(o: { mails: readonly { task: string; path: string }[]; boite?: string | undefined }): string | undefined {
  if (o.mails.length === 0) return undefined
  const rest = o.mails.length - CATCH_UP_MAX
  return [
    `Plugin roadmap : pendant ce catch-up, cherche dans les envoyés${o.boite ? ` (boîte du projet : ${o.boite})` : ''} ces emails de tasks ouvertes, pas encore marqués envoyés :`,
    ...o.mails.slice(0, CATCH_UP_MAX).map(m => `- ${m.task} : ${isSafeMailName(m.path) ? `\`${m.path}\`` : 'un de ses emails'}`),
    ...(rest > 0 ? [`et ${rest} autre${rest > 1 ? 's' : ''}`] : []),
    "Trouvé, même destinataire et même objet : écris « Statut : envoyé le <date> » en tête du fichier et ferme sa task par la skill tasks. Ressemblant mais pas identique, ou un doute : n'écris rien, dis-le. Une task qui a un autre email pas parti, des lots ou des sous-tasks ouverts, ou le même email qu'une autre : ne la ferme pas, dis-le. Rien trouvé : n'écris rien.",
    'Si la boîte est injoignable : dis-le en une ligne et ne ferme rien.',
  ].join('\n')
}
