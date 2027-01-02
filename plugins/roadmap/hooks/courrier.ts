// Le message perdu d'une session en pause (#675). Sous pression mémoire, l'app met en pause les sessions au
// repos (`governor_evict`) ; un message vers l'une d'elles la relance à froid (45 s à 5 min), et l'app peut le
// classer « undelivered » sans que le CLI le lise jamais (Splitmybill, 2026-11-27 02:22-02:24 : le gardien n'a rien
// reçu, son Maestro a fusionné lui-même). L'app dit alors « ne le renvoie pas » : elle ne sait pas s'il arrivera.
// Le plugin le sait : un message lu laisse chez le destinataire une ligne `origin: { kind: "peer", from, body }`,
// l'envoyeur et le texte (#718 : son `uuid` n'est jamais le `message_id` de l'envoi, audit #592, 0 sur 2 290).
// Fonctions pures, sans import : `socle.tsx` lit les fichiers, renvoie et prévient l'envoyeur.

/** Ce que suit l'envoyeur, par message classé « undelivered ». */
export type LostMail = {
  to: string
  /** La session qui envoie (#718) : la ligne reçue la nomme dans `origin.from`. */
  from?: string
  title: string
  messageId: string
  body: string
  sentAt: number
  /** L'instant du renvoi, et l'identifiant du message renvoyé : jamais deux renvois. */
  resentAt?: number
  resentId?: string
  /** Les renvois refusés par l'outil d'envoi (F135), et l'instant du dernier : rien n'est parti. */
  refused?: number
  refusedAt?: number
  /** Un message que le panneau porte pour un autre : jamais de réveil de l'envoyeur (#729). */
  carried?: { kind: 'box' } | { kind: 'relay'; root: string; prs: string[] }
}

/** Ce que le plugin a vu chez le destinataire. */
export type LostMailProbe = {
  /** Le transcript porte le message (ou son renvoi). */
  traced: boolean
  /** Un tour tourne chez lui : le message peut attendre dans sa file. */
  running: boolean
  /** Son transcript a bougé depuis l'envoi : son CLI est revenu à la vie. */
  wroteSince: boolean
}

export type LostMailStep = 'wait' | 'arrived' | 'resend' | 'lost' | 'unread'

/** Le délai avant tout renvoi : l'app remet encore des envois différés une à trois minutes après (« drained »). */
export const LOST_MAIL_GRACE_MS = 2 * 60_000
/** Sans trace 30 min après le renvoi : perdu. */
export const LOST_MAIL_AFTER_RESEND_MS = 30 * 60_000
/** Jamais revenue à la vie en deux heures : perdu, sans renvoi. */
export const LOST_MAIL_MAX_MS = 2 * 3_600_000
/** Le pas de la vérification, par message suivi. */
export const LOST_MAIL_EVERY_MS = 30_000
/** Un renvoi refusé se retente au plus toutes les 10 min (F135) : un refus du mode auto se répète au pas suivant. */
export const LOST_MAIL_REFUSED_EVERY_MS = 10 * 60_000
/** Trois renvois refusés : perdu, sans attendre les deux heures. */
export const LOST_MAIL_MAX_REFUSALS = 3
/** La clé du store : par session qui envoie, ses messages suivis. */
export const LOST_MAIL_KEY = 'lost-mail'

/**
 * La réponse de l'outil d'envoi qui dit « undelivered » ou « unconfirmed » (#718) : son destinataire et son message ;
 * sinon rien. `to` : le destinataire connu de l'envoyeur (un envoi du panneau), quand la réponse ne le nomme pas.
 */
export function undeliveredSend(text: string, to?: string): { to: string; messageId: string } | undefined {
  const m = /\(delivery: (?:undelivered|unconfirmed); message_id: ([0-9a-f-]{36})\)/.exec(text)
  if (!m) return undefined
  const named = /\bsession (local_[0-9a-f-]{36})\b/.exec(text)?.[1] ?? to
  return named ? { to: named, messageId: m[1] } : undefined
}

/** Le titre que l'app donne au destinataire, entre guillemets après son identifiant. */
export function undeliveredTitle(text: string, to: string): string {
  const m = new RegExp(`${to} \\(\\\\?"([^"\\\\]+)\\\\?"\\)`).exec(text)
  return m ? m[1] : ''
}

/** Le dossier où Claude Code range les transcripts d'un dossier de travail : chaque signe hors lettre et chiffre devient « - ». */
export function transcriptDirOf(home: string, cwd: string): string {
  return `${home.replace(/\/+$/, '')}/.claude/projects/${cwd.replace(/[^A-Za-z0-9]/g, '-')}`
}

/** Un texte comparé sans ses blancs : l'app peut replier un saut de ligne ou une espace de bout. */
function flat(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

/** Deux identifiants de la même session, avec ou sans leur préfixe (`local_`, `session_`). */
function sameSession(a: string, b: string): boolean {
  const bare = (s: string) => s.replace(/^(?:local|session)_/, '').toLowerCase()
  return bare(a) === bare(b)
}

/**
 * Le transcript porte-t-il ce message, ou son renvoi ? Une ligne reçue d'une autre session porte
 * `origin: { kind: "peer", from, body }` (#718) : le texte envoyé (blancs repliés, ou contenu dans la ligne s'il est
 * assez long pour ne pas se confondre) et, quand la ligne le nomme, le même envoyeur.
 */
export function transcriptHasMail(text: string, mail: LostMail): boolean {
  const bodies = [mail.body, ...(mail.resentAt !== undefined ? [lostMailText('body', mail)] : [])].map(flat).filter(b => b !== '')
  if (bodies.length === 0) return false
  for (const line of text.split('\n')) {
    if (!line.includes('"peer"')) continue
    let origin: { kind?: unknown; from?: unknown; body?: unknown } | undefined
    try {
      origin = (JSON.parse(line) as { origin?: typeof origin }).origin
    } catch {
      continue
    }
    if (origin?.kind !== 'peer' || typeof origin.body !== 'string') continue
    if (typeof origin.from === 'string' && mail.from !== undefined && !sameSession(origin.from, mail.from)) continue
    const got = flat(origin.body)
    if (bodies.some(b => got === b || (b.length >= 40 && got.includes(b)))) return true
  }
  return false
}

/**
 * Le pas suivant pour un message suivi. Sans `probe`, la lecture est en panne : elle ne prouve pas l'absence, donc ni
 * « perdu » ni renvoi ; au bout du délai, « pas vérifié » (`unread`).
 */
export function lostMailStep(mail: LostMail, probe: LostMailProbe | undefined, now: number): LostMailStep {
  if (!probe) {
    const resendDue = mail.resentAt === undefined || now - mail.resentAt >= LOST_MAIL_AFTER_RESEND_MS
    return now - mail.sentAt >= LOST_MAIL_MAX_MS && resendDue ? 'unread' : 'wait'
  }
  if (probe.traced) return 'arrived'
  if (mail.resentAt !== undefined) return now - mail.resentAt >= LOST_MAIL_AFTER_RESEND_MS ? 'lost' : 'wait'
  if ((mail.refused ?? 0) >= LOST_MAIL_MAX_REFUSALS) return 'lost'
  if (now - mail.sentAt >= LOST_MAIL_MAX_MS) return 'lost'
  if (now - mail.sentAt < LOST_MAIL_GRACE_MS) return 'wait'
  if (mail.refusedAt !== undefined && now - mail.refusedAt < LOST_MAIL_REFUSED_EVERY_MS) return 'wait'
  return probe.wroteSince && !probe.running ? 'resend' : 'wait'
}

/** La vraie cause d'un « perdu » : renvoi lu nulle part, renvoi refusé, ou session restée en pause. */
function lostCause(mail: LostMail): string {
  if (mail.resentAt !== undefined) return ', renvoi compris'
  if ((mail.refused ?? 0) > 0) return `, et le renvoi refusé ${mail.refused} fois par l'outil d'envoi (rien n'est reparti)`
  return ", la session n'est pas revenue à la vie"
}

function who(mail: LostMail): string {
  return mail.title !== '' ? `« ${mail.title} » (${mail.to})` : mail.to
}

/** Le message cité dans « perdu » (F372) : assez pour savoir quoi renvoyer, sans noyer le réveil. */
export const LOST_MAIL_QUOTE_MAX = 1_500

function quoted(body: string): string {
  const chars = Array.from(body)
  if (chars.length <= LOST_MAIL_QUOTE_MAX) return `\n\nSon texte :\n${body}`
  return `\n\nSon texte, coupé aux ${LOST_MAIL_QUOTE_MAX} premiers caractères sur ${chars.length} :\n${chars.slice(0, LOST_MAIL_QUOTE_MAX).join('')}…`
}

/**
 * Les textes : `track`, la note jointe à l'envoi refusé ; `resend` et `lost`, le réveil de l'envoyeur ; `body`,
 * le message renvoyé au destinataire. `someone` : la personne, par `person()` (aucun nom en dur, test_neutre).
 */
export function lostMailText(kind: 'track' | 'resend' | 'lost' | 'unread' | 'body', mail: LostMail, someone = "l'utilisateur"): string {
  switch (kind) {
    case 'track':
      return `Plugin roadmap (#675) : ce message à ${who(mail)} n'est pas confirmé (session sans doute en pause). Le plugin suit son transcript : s'il n'y laisse aucune trace, il le renvoie une fois quand la session est de nouveau vivante, et te le dit. Ne le renvoie pas toi-même, et ne fais pas son geste à sa place (une fusion qui revient au gardien attend).`
    case 'resend':
      return `Plugin roadmap (#675) : ton message à ${who(mail)} (${mail.messageId}) n'avait laissé aucune trace dans son transcript ; la session est de nouveau vivante, il lui est renvoyé une fois. Rien à faire de ton côté : sa réponse suivra, et le plugin te dira s'il se perd encore.`
    case 'lost':
      return `Plugin roadmap (#675) : ton message à ${who(mail)} (${mail.messageId}) est perdu : aucune trace dans son transcript${lostCause(mail)}. Relis l'état de la session (get_session), puis renvoie-le toi-même ou dis-le à ${someone} ; ne fusionne pas à la place du gardien.${quoted(mail.body)}`
    case 'unread':
      return `Plugin roadmap (#675) : ton message à ${who(mail)} (${mail.messageId}), pas vérifié : son journal ne se lit pas, le suivi s'arrête. Il est peut-être arrivé : relis l'état de la session (get_session) avant de le renvoyer ou de le dire à ${someone} ; ne fusionne pas à la place du gardien.`
    case 'body':
      return `Renvoi du plugin roadmap (#675) : ce message d'une autre session n'a laissé aucune trace dans ton transcript (tu étais en pause). S'il t'est déjà arrivé, ignore ce double.\n\n${mail.body}`
  }
}

// ---------------------------------------------------------------- Le Mac vers une session cloud (#720)
// Trou 4 de l'audit #592 : une session du Mac (Bypass) qui écrit à une session cloud (Accept edits) peut voir son
// message retenu pour un accord, puis abandonné non lu après environ 5 min (envoi à #682, 2026-12-01). La voie sûre est
// le commentaire de PR, que la session cloud suit. Le hook d'envoi (`register.tsx`) refuse le message direct, PR connue
// ou non (#729 : la commande du commentaire, ou celle qui cherche la PR) ; les modes de la personne ne changent pas.

// Les marques de #721 (`reveil-cloud.ts`), redites ici sans import.
const MAESTRO_MARK_TEXT = '<!-- roadmap:maestro -->'
const GARDIEN_MARK_TEXT = '<!-- roadmap:gardien -->'

/** La session cloud que vise un envoi (`to` de SendMessage, `session_id` de l'outil de l'app) : `session_…` ; sinon rien. */
export function cloudMailTarget(call: unknown): string | undefined {
  if (typeof call !== 'object' || call === null) return undefined
  const { to, session_id } = call as { to?: unknown; session_id?: unknown }
  const id = typeof session_id === 'string' ? session_id : typeof to === 'string' ? to : undefined
  return id !== undefined && /^session_[A-Za-z0-9]+$/.test(id) ? id : undefined
}

/**
 * La PR ouverte d'une session cloud, d'après les PR lues par le panneau (`readCloudPrs` : `session`, le lien
 * `https://claude.ai/code/session_…` de son corps), et son dépôt hors du principal. La plus récente si plusieurs
 * (création, sinon numéro) ; aucune : rien. Jamais la PR d'une copie du dépôt : n'importe qui peut y recopier le lien.
 */
export function cloudMailHit(prs: unknown, session: string): { pr: number; repo?: string } | undefined {
  if (!Array.isArray(prs)) return undefined
  let found: { pr: number; repo?: string; at: number } | undefined
  for (const p of prs) {
    if (typeof p !== 'object' || p === null) continue
    const { number, state, session: link, repo, createdAt, isCrossRepository } = p as { isCrossRepository?: unknown; number?: unknown; state?: unknown; session?: unknown; repo?: unknown; createdAt?: unknown }
    if (typeof number !== 'number' || String(state).toUpperCase() !== 'OPEN' || typeof link !== 'string') continue
    if (isCrossRepository === true || !link.endsWith(`/${session}`)) continue
    const at = Date.parse(String(createdAt ?? '')) || 0
    if (!found || at > found.at || (at === found.at && number > found.pr)) found = { pr: number, at, ...(typeof repo === 'string' && repo ? { repo } : {}) }
  }
  return found && { pr: found.pr, ...(found.repo ? { repo: found.repo } : {}) }
}

/** La réponse de l'app qui retient le message pour un accord, les deux sessions n'ayant pas le même mode (#682). */
export function heldByMode(text: string): boolean {
  return /\bapproval\b|\bheld\b|permission mode differs|bypasses permissions/i.test(text)
}

/** Le délai de lecture d'un projet par le relais (`CLOUD_RELAY_MS` de `reveil-cloud.ts`), redit ici sans import. */
const RELAY_READ_MS = 300_000

/**
 * Le relais d'un réveil de PR est perdu (#729) : ses PR redeviennent à lire et la prise se libère (`at` assez loin pour
 * que `relayRoot` la redonne tout de suite). #772 : leur date vue se vide au lieu de partir, sinon un commentaire de plus
 * de 12 h passerait pour une première vue et se tairait ; et quelqu'un qui a lu depuis (`at` après l'envoi) garde sa
 * prise, mais les PR se rouvrent quand même : il les a trouvées notées vues, il n'a pas reçu le message (PR 992).
 */
export function relayReopen<S extends { at: number; seen: Record<string, string>; by?: unknown; token?: unknown }>(state: S, prs: string[], sentAt: number): S {
  const seen = reopenSeen(state.seen, prs)
  if (state.at > sentAt) return { ...state, seen }
  const { by: _by, token: _token, ...rest } = state
  return { ...rest, seen, at: Math.max(1, sentAt - RELAY_READ_MS) } as unknown as S
}

/** Les PR d'un relais perdu redeviennent à lire : leur date vue se vide. */
export function reopenSeen(seen: Record<string, string>, prs: readonly string[]): Record<string, string> {
  return prs.length === 0 ? seen : { ...seen, ...Object.fromEntries(prs.map(n => [n, ''])) }
}

/** Passé ce délai, le relais suivi par une autre session est orphelin : elle l'aurait déjà tranché, elle dort ou n'est plus (#772). */
export const ORPHAN_RELAY_MS = LOST_MAIL_MAX_MS + 10 * 60_000

/**
 * Les relais de `root` qu'une session suivait et n'a jamais tranchés (#772, PR 992 d'adBricks : endormie douze minutes
 * après son envoi refusé) : `prs`, leurs PR à rouvrir ; `kept`, le reste de son suivi. Un renvoi garde ses 30 min.
 */
export function orphanRelays(mails: unknown, root: string, now: number): { kept: LostMail[]; prs: string[] } {
  const prs: string[] = []
  const kept = (Array.isArray(mails) ? (mails as LostMail[]) : []).filter(m => {
    const carried = m?.carried
    if (carried?.kind !== 'relay' || carried.root !== root || !Array.isArray(carried.prs)) return true
    const last = m.resentAt !== undefined ? m.resentAt + LOST_MAIL_AFTER_RESEND_MS : 0
    if (!(now - m.sentAt >= ORPHAN_RELAY_MS && now >= last)) return true
    prs.push(...carried.prs)
    return false
  })
  return { kept, prs: [...new Set(prs)] }
}

/**
 * Les textes : `refusal`, le refus du message direct quand la PR est connue ; `no-pr`, le refus quand la PR n'est pas
 * encore connue (#729) ; `held`, la note jointe à un envoi que l'app retient pour un accord. `someone` : la personne.
 */
export function cloudMailText(kind: 'refusal' | 'no-pr' | 'held', o: { to: string; pr?: number; repo?: string }, someone = "l'utilisateur"): string {
  const why = "un message direct du Mac vers une session cloud peut y être retenu pour un accord, puis abandonné non lu après environ 5 min (#682 : les deux sessions n'ont pas le même mode de permissions)"
  switch (kind) {
    case 'refusal':
      return `Plugin roadmap (#720) : ${o.to} est une session cloud, et ${why}. Écris-le en commentaire de sa PR, qu'elle suit et qui la réveille : gh pr comment ${o.pr} -R ${o.repo} --body "<ton message>" ; Maestro ou gardien, finis-le par ta marque, \`${MAESTRO_MARK_TEXT}\` ou \`${GARDIEN_MARK_TEXT}\` (#721), sinon il passe pour son compte rendu. Sa réponse viendra en commentaire de la même PR.`
    case 'no-pr':
      return `Plugin roadmap (#720, #729) : ${o.to} est une session cloud, et ${why}. Sa PR n'est pas encore connue du panneau : cherche-la, gh pr list --search "${o.to} in:body" --state open (ajoute -R <dépôt> pour un autre dépôt), puis écris-lui en commentaire de sa PR (gh pr comment <n> --body …), finie par ta marque, \`${MAESTRO_MARK_TEXT}\` ou \`${GARDIEN_MARK_TEXT}\` (#721). Aucune PR : elle l'ouvre à son départ ; sinon dis-le à ${someone}.`
    case 'held':
      return `Plugin roadmap (#720) : l'app retient ce message pour un accord (les deux sessions n'ont pas le même mode de permissions) et peut l'abandonner non lu. Pour une session cloud, redis-le en commentaire de sa PR (gh pr comment <n> --body …) ; sinon dis-le à ${someone}.`
  }
}
