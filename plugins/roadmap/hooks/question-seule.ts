// Une question, un seul endroit (RM-902). BBR, 2026-12-31 : « c'est pas possible d'avoir 2 fois la même question […]
// Maestro, c'est pas là où je réponds aux questions. Ça, je le fais dans les sessions filles. » Ce matin-là, le Maestro
// d'adBricks et la session d'AB-959 lui ont posé les mêmes choix à quatre minutes d'écart, avec des conseils contraires.
// La règle #151 le disait en texte depuis deux mois ; ici, ce qui la tient. Fonctions pures : `question.tsx` lit et refuse.
import { isGardienSession } from './gardien'
import { person, taskLabel, withAsks, type Task } from './lecture'
import { isMaestroSession, nothingAwaited, sessionTitleId } from './parse'

/** Une question posée à la personne : celle d'un formulaire, ou de la boîte de fin. */
export type AskedQuestion = { header: string; question: string; labels: string[] }

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const labelsOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(o => str((o as { label?: unknown } | null)?.label)).filter(l => l !== '') : [])

/** Les questions d'un `AskUserQuestion`. */
export function askedOf(input: unknown): AskedQuestion[] {
  const list = (input as { questions?: unknown } | null | undefined)?.questions
  if (!Array.isArray(list)) return []
  return list.map(raw => {
    const one = (raw ?? {}) as { header?: unknown; question?: unknown; options?: unknown }
    return { header: str(one.header), question: str(one.question), labels: labelsOf(one.options) }
  })
}

/** La question d'une boîte de fin (`wrap_up`) et ses boutons ; aucune sans `ask`. */
export function boxQuestions(box: unknown): AskedQuestion[] {
  const { ask, actions } = (box ?? {}) as { ask?: unknown; actions?: unknown }
  return str(ask).trim() === '' ? [] : [{ header: '', question: str(ask).trim(), labels: labelsOf(actions) }]
}

/** Les réponses d'un formulaire, question par question : l'objet `answers` du résultat, ou son texte `"Q"="R"`. */
export function answersOf(result: unknown): { question: string; answer: string }[] {
  const text = typeof result === 'string' ? result : str((result as { text?: unknown } | null | undefined)?.text)
  const answers = (result as { answers?: unknown } | null | undefined)?.answers
  if (typeof answers === 'object' && answers !== null) {
    return Object.entries(answers).flatMap(([question, answer]) => (typeof answer === 'string' ? [{ question, answer }] : []))
  }
  return [...text.matchAll(/"([^"]+)"="([^"]*)"/g)].map(m => ({ question: m[1]!, answer: m[2]! }))
}

// --- Qui tient quoi -------------------------------------------------------------------------------

/** Une task tenue : sa session ouverte au Mac (`id`), ou sa ligne prise en cloud. `refs` : tous les numéros qui la désignent. */
export type HeldSession = { id?: string; ref: string; refs: string[]; name: string; text: string; alias?: string; pr?: number; cloud?: true; branche?: string }

/**
 * Les tasks tenues par une session du projet. Au Mac, une session ouverte, par le numéro de son titre ou par la branche
 * d'une ligne ouverte (celle d'AB-959 était titrée AB-958), qui a encore quelque chose à demander : sa ligne est ouverte,
 * elle tourne, ou une de ses questions attend (`waiting`). Une routine (`tous:`) au repos ne compte pas. En cloud, une ligne
 * ouverte, `lieu:cloud`, prise. Une rangée illisible s'ignore ; sans roadmap lisible (`open` absent), le titre suffit.
 */
export function heldSessions(o: {
  rows: readonly unknown[]
  open?: readonly Task[]
  done?: ReadonlySet<string>
  match: readonly string[]
  selfId?: string
  maestros?: ReadonlySet<string>
  waiting?: ReadonlySet<string>
  prefix?: string
}): HeldSession[] {
  const open = (o.open ?? []).filter(t => !t.done && t.id !== undefined)
  const out: HeldSession[] = []
  for (const raw of o.rows) {
    const r = (raw ?? {}) as { sessionId?: unknown; title?: unknown; name?: unknown; cwd?: unknown; branch?: unknown; isArchived?: unknown; isRunning?: unknown; prNumber?: unknown }
    if (typeof r.sessionId !== 'string' || typeof r.title !== 'string' || typeof r.cwd !== 'string') continue
    const { sessionId, title, cwd } = r
    if (r.isArchived === true || sessionId === o.selfId || o.maestros?.has(sessionId) || isMaestroSession(title) || isGardienSession(title)) continue
    if (!o.match.some(prefix => cwd.startsWith(prefix))) continue
    const titled = sessionTitleId(title)
    const lines = open.filter(t => t.id === titled || (typeof r.branch === 'string' && r.branch !== '' && (t.branche === r.branch || t.qui === r.branch)))
    if (titled === undefined && lines.length === 0) continue
    const awake = r.isRunning === true || o.waiting?.has(sessionId) === true
    const live = lines.filter(t => t.tous === undefined)
    const unknown = lines.length === 0 && titled !== undefined && o.done?.has(titled) !== true
    if (!awake && live.length === 0 && !unknown) continue
    const main = live.find(t => t.branche === r.branch && r.branch !== undefined) ?? live[0] ?? lines[0]
    out.push({
      id: sessionId,
      ref: taskLabel(main?.id ?? titled!, o.prefix),
      refs: [...new Set([...(titled !== undefined ? [titled] : []), ...lines.map(t => t.id!)])],
      name: title,
      text: [title, ...lines.flatMap(t => [t.nom ?? '', t.label])].join(' '),
      ...(typeof r.name === 'string' ? { alias: r.name } : {}),
      ...(typeof r.prNumber === 'number' ? { pr: r.prNumber } : {}),
    })
  }
  const held = new Set(out.flatMap(h => h.refs))
  for (const t of open) {
    if (t.lieu !== 'cloud' || !t.branche || held.has(t.id!)) continue
    out.push({ ref: taskLabel(t.id!, o.prefix), refs: [t.id!], name: t.nom ?? t.label.slice(0, 60), text: `${t.nom ?? ''} ${t.label}`, cloud: true, branche: t.branche })
  }
  return out
}

// --- À qui est la question ------------------------------------------------------------------------

/** Un texte comparable : sans accents, en minuscules, apostrophes en espace. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘'`]/g, ' ')

const COMMON = new Set('pour dans avec sans cette cela tout tous toute toutes elle elles nous vous leur leurs quel quelle quels quelles mais plus moins bien fait faire etre avoir sont aussi alors donc encore entre chez comme deux trois choix task tache tasks session sessions maestro oui non'.split(' '))

/** Les mots qui portent le sujet, réduits à leurs cinq premières lettres (« reste » et « restent » se valent). */
function subject(text: string): Set<string> {
  return new Set((plain(text).match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter(w => !COMMON.has(w)).map(w => w.slice(0, 5)))
}

const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => [...a].filter(w => b.has(w)).length

/** Deux formulations de la même question ? Les mêmes mots, ou la moitié de ceux de la plus courte, deux au moins. */
export function sameQuestion(a: string, b: string): boolean {
  const flat = (t: string) => plain(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  if (flat(a) === '' || flat(b) === '') return false
  if (flat(a) === flat(b)) return true
  const [x, y] = [subject(a), subject(b)]
  const n = shared(x, y)
  return n >= 2 && n / Math.min(x.size, y.size) >= 0.5
}

/** Les numéros de task d'un texte (« #12 », « RM-12 »), du projet seul ; un numéro de PR à part. */
function numbers(text: string, prefix?: string): { tasks: string[]; prs: number[] } {
  const tasks: string[] = []
  const prs: number[] = []
  for (const m of text.matchAll(/(\b(?:PR|pull request)\s*)?(?<![\p{L}\p{N}/-])(?:#(?:([A-Z]{2,4})-)?|([A-Z]{2,4})-)?([1-9]\d*)(?![\p{L}\p{N}-])/giu)) {
    const own = m[2] ?? m[3]
    if (m[1] !== undefined) prs.push(Number(m[4]))
    else if ((own !== undefined || m[0].includes('#')) && (own === undefined || prefix === undefined || own.toUpperCase() === prefix)) tasks.push(m[4]!)
  }
  return { tasks, prs }
}

const LAUNCH = /\b(?:re)?(?:lance[rsz]?|demarre[rsz]?|commence[rsz]?|start)\b/
/** Ce qu'un lancement de Maestro vise : une task, une session. « Je lance la bascule » est la question d'une session. */
const LAUNCHED = /\b(?:tasks?|taches?|sessions?|gardien|cartes?|file|laquelle|lesquelles|lesquels|par quoi)\b/
const FILING = /\bverser dans\b|\bmettre a jour (?:#|[a-z]{2,4}-\d)|\b(?:task|tache|ligne) a part\b|\bnouvelle (?:task|tache|ligne)\b|\bou (?:la |le |les )?range|\branger\b|\bouvr\w* (?:une|la|sa) (?:nouvelle )?(?:task|tache|ligne)\b|\bquel (?:theme|axe)\b|\bouvre[sz]?\b.*\b(?:tasks?|taches?)\b/
/** Les deux entêtes par lesquelles Maestro dit que la question est à lui. */
const OWN = /^\s*(?:hors session|nouvelle demande)\s*:/

/** Ce que le tour de Maestro a déjà fait : son texte, les sessions à qui il a écrit, ses questions déjà refusées. */
export type MaestroTurn = { said: string; wroteTo: readonly string[]; refused?: readonly string[] }
/** `named` : la question nomme la task ; `linked` : un indice la relie à une session (nom, message, numéro, mot commun). */
export type HeldQuestion = { question: AskedQuestion; sessions: HeldSession[]; named: boolean; linked: boolean }

/**
 * La première question qui appartient à une session, et les sessions qu'elle peut viser, la plus probable d'abord ; rien
 * quand toutes sont à Maestro. Une task tenue nommée : la sienne. Aucun numéro : la question doit se reconnaître comme une
 * question de Maestro (lancer une task, ranger une demande, `OWN`), sinon elle est tenue pour celle d'une session : le
 * formulaire d'AB-959 n'en citait aucun. Reliée à une session par un indice, elle se refuse à chaque fois ; sans aucun
 * indice (« Peux-tu brancher le Mac ? »), une fois, puis passe : 92 des 132 questions de Maestro et de gardiens relues
 * du 20 au 31/12/2026 n'avaient ni numéro ni mot de Maestro. `OWN` sur le sujet d'une session se refuse une fois, puis passe : jamais de boucle.
 */
export function heldQuestion(questions: readonly AskedQuestion[], held: readonly HeldSession[], turn: MaestroTurn, prefix?: string): HeldQuestion | undefined {
  if (held.length === 0) return undefined
  const said = numbers(turn.said, prefix).tasks
  for (const question of questions) {
    const raw = [question.header, question.question, ...question.labels].join('\n')
    const text = plain(raw)
    if (/\barchive[rsz]?\b/.test(plain(question.question)) || FILING.test(text)) continue
    const { tasks, prs } = numbers(raw, prefix)
    // « Tu fusionnes la 1118 ? » : la PR, sans le mot.
    for (const m of plain(question.question).matchAll(/\bfusionn\w*\b[^?]*?\bla (?:pr )?(\d+)\b/g)) prs.push(Number(m[1]))
    const words = subject(raw)
    const score = (h: HeldSession): number =>
      (h.id !== undefined && turn.wroteTo.includes(h.id)) || (h.alias !== undefined && turn.wroteTo.includes(h.alias)) ? 100 : (h.refs.some(r => said.includes(r)) ? 50 : 0) + shared(words, subject(h.text))
    const ranked = () => held.map(h => ({ h, s: score(h) })).sort((a, b) => b.s - a.s)
    if (OWN.test(text.replace(/^\n/, ''))) {
      const near = ranked().filter(x => x.s >= 2)
      if (near.length === 0 || turn.refused?.includes(question.question)) continue
      return { question, sessions: near.map(x => x.h), named: false, linked: true }
    }
    const named = held.filter(h => h.refs.some(r => tasks.includes(r)) || (h.pr !== undefined && prs.includes(h.pr)))
    const free = tasks.some(n => !held.some(h => h.refs.includes(n)))
    if (LAUNCH.test(text) && (free || (named.length === 0 && LAUNCHED.test(text)))) continue
    if (named.length > 0) return { question, sessions: named, named: true, linked: true }
    if (free || prs.length > 0) continue
    const order = ranked()
    const linked = order[0]!.s > 0
    if (!linked && turn.refused?.includes(question.question)) continue
    return { question, sessions: order.map(x => x.h), named: false, linked }
  }
  return undefined
}

const oneLine = (text: string, max = 300): string => {
  const flat = text.replace(/[`\s]+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}
const safeId = (id: string): string => id.replace(/[^\w-]/g, '')
export const quotedQuestion = (q: AskedQuestion): string => `${oneLine(q.question)}${q.labels.length > 0 ? ` (${q.labels.map(l => oneLine(l, 80)).join(' / ')})` : ''}`

function whoHolds(h: HeldSession): string {
  const where = h.cloud ? `en cloud, branche \`${(h.branche ?? '').replace(/[^\w./-]/g, '')}\`` : `\`${safeId(h.id ?? '')}\``
  return `${h.ref}, « ${oneLine(h.name, 80)} » (${where})`
}

/** Le refus : la session, le message prêt à lui envoyer (la question entière, rien n'est perdu), et la sortie si elle est bien à Maestro. */
export function heldRefusal(found: HeldQuestion, kind: 'formulaire' | 'boite', input: unknown): string {
  const all = kind === 'formulaire' ? askedOf(input) : []
  const points = (all.length > 0 ? all : [found.question]).map(quotedQuestion).join(' ; ')
  if (!found.linked) {
    return [
      `Plugin roadmap (RM-902) : ${kind === 'formulaire' ? "ce formulaire n'a pas été affiché" : "cette boîte n'a pas été affichée"}. ${person()} répond dans la session de la task, jamais chez toi, et « ${oneLine(found.question.question)} » ne dit pas à qui elle est.`,
      `Sessions ouvertes : ${found.sessions.slice(0, 6).map(whoHolds).join(' ; ')}.`,
      `Elle touche une de ces tasks : envoie-la à sa session (« Point à trancher avec ${person()}, dans ta session : ${points} »), par SendMessage, ou en commentaire de sa PR en cloud, et ne la pose pas ici. Elle est vraiment à toi : renvoie-la telle quelle, elle passe.`,
    ].join('\n')
  }
  const [first, ...others] = found.sessions as [HeldSession, ...HeldSession[]]
  const send = first.cloud
    ? `Écris-lui en commentaire de sa PR (\`gh pr list --head ${(first.branche ?? '').replace(/[^\w./-]/g, '')}\`, puis \`gh pr comment\`, dernière ligne \`<!-- roadmap:maestro -->\`)`
    : `Écris-lui (SendMessage, \`to\` : \`${safeId(first.id ?? '')}\`)`
  return [
    `Plugin roadmap (RM-902) : ${kind === 'formulaire' ? "ce formulaire n'a pas été affiché" : "cette boîte n'a pas été affichée"}. ${person()} répond dans la session de la task, jamais chez toi.`,
    `« ${oneLine(found.question.question)} » ${found.named || others.length === 0 ? 'appartient à' : 'semble appartenir à'} ${whoHolds(first)}.${!found.named && others.length > 0 ? ` Sinon, choisis parmi : ${others.slice(0, 5).map(whoHolds).join(' ; ')}.` : ''}`,
    `${send} : « Point à trancher avec ${person()}, dans ta session : ${points} ; mon conseil : … ». Elle le pose, ou l'a déjà posé. Ne le repose pas ici, même reformulé, et ne l'écris pas dans ton message : finis ton tour${kind === 'boite' ? ' sur ton message, sans boîte' : ''}.`,
    `Question vraiment à toi (quelle task lancer, où ranger une demande neuve, un geste sans session) : dis-le dans ses mots, « Je lance ${first.ref.replace(/\d+$/, 'N')} ? », « Nouvelle demande : … » ou « Hors session : … », puis repose-la.`,
  ].join('\n')
}

// --- Une réponse donnée à Maestro arrive à la session ----------------------------------------------

const RELAY = /^[>\s*]*Réponse de [^\n(]{1,40}\(donnée à Maestro\)\s*:[\s*]*«\s*([\s\S]*?)\s*»[ \t*]*$/im
const RELAY_QUESTION = /^[>\s*]*Question\s*:[\s*]*«?\s*(.+?)\s*»?[ \t*]*$/im

/** La réponse de la personne qu'un message transmet, et la question qu'il nomme. */
export function relayedIn(body: string): { answer: string; question?: string } | undefined {
  const m = RELAY.exec(body)
  if (!m || m[1] === '') return undefined
  const question = RELAY_QUESTION.exec(body.slice(m.index + m[0].length))?.[1] ?? RELAY_QUESTION.exec(body.slice(0, m.index))?.[1]
  return { answer: m[1]!, ...(question ? { question } : {}) }
}

/** La forme du message qui transmet une réponse. */
export function relayForm(who: string): string {
  return `« Réponse de ${who} (donnée à Maestro) : « ses mots exacts » », puis à la ligne « Question : « … » »`
}

const bare = (text: string): string => plain(text).replace(/[«»"“”*\s]+/g, ' ').trim()

/**
 * Ce qui manque à un message de Maestro vers une session dont des questions attendent ou ont eu leur réponse (`pending`) : des mots que la
 * personne n'a pas écrits ici (`said`), une réponse racontée au lieu d'être citée, ou, à plusieurs questions, laquelle.
 */
export function relayFault(body: string, said: readonly string[], pending: readonly string[], who: string): string | undefined {
  const relayed = relayedIn(body)
  if (!relayed) {
    const told = new RegExp(`(?<![\\p{L}])${who.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&')} (?:a |vient de )?(?:répond|choisi|tranch|préfèr)`, 'iu')
    if (pending.length === 0 || !told.test(body)) return undefined
    return `Plugin roadmap (RM-902) : ce message raconte une réponse de ${who} au lieu de la citer. Rien n'est parti. Renvoie-le avec ${relayForm(who)}.`
  }
  if (!said.some(s => bare(s).includes(bare(relayed.answer)))) {
    return `Plugin roadmap (RM-902) : ${who} n'a pas écrit « ${oneLine(relayed.answer)} » dans cette conversation. Rien n'est parti. Une réponse se transmet mot pour mot : recopie ses mots, sans résumer ni compléter ; ton avis va sur une autre ligne.`
  }
  if (pending.length > 1 && relayed.question === undefined) {
    return `Plugin roadmap (RM-902) : cette session a posé plusieurs questions : ${pending.map(p => `« ${oneLine(p, 160)} »`).join(' ; ')}. Rien n'est parti. Ajoute la ligne « Question : « … » » qui dit à laquelle ${who} répond.`
  }
  return undefined
}

/** Une réponse transmise par Maestro, gardée pour la session ; une réponse donnée dans la session même. */
export type RelayedAnswer = { at: number; answer: string; questions: string[] }
export type GivenAnswer = { at: number; question: string; answer: string }

const sameAnswer = (a: string, b: string): boolean => {
  const strip = (t: string) => bare(t.replace(/\(recommandé\)/gi, '')).replace(/[.!, ]+/g, ' ').trim()
  return strip(a) === strip(b)
}
/** La réponse d'ici à la même question, donnée avant ou pendant l'arrivée de l'autre. */
const givenHere = (r: RelayedAnswer, given: readonly GivenAnswer[]): GivenAnswer | undefined => given.find(g => r.questions.some(q => sameQuestion(q, g.question)))

/** Ce que la session apprend d'une réponse transmise : l'appliquer, ou dire une fois l'écart avec celle qu'elle a reçue. */
export function relayNote(r: RelayedAnswer, given: readonly GivenAnswer[]): string {
  const about = r.questions.length > 0 ? ` à « ${oneLine(r.questions[0]!)} »` : ''
  const here = givenHere(r, given)
  if (here === undefined) {
    return `Plugin roadmap (RM-902) : ${person()} a répondu dans Maestro${about}, mot pour mot : « ${oneLine(r.answer, 1500)} ». C'est sa réponse : applique-la, et ne repose pas la question.`
  }
  if (sameAnswer(here.answer, r.answer)) return `Plugin roadmap (RM-902) : ${person()} a donné la même réponse dans Maestro${about} : « ${oneLine(r.answer)} ». Rien à redire ni à redemander.`
  return `Plugin roadmap (RM-902) : ${person()} a répondu à deux endroits${about}. Ici : « ${oneLine(here.answer)} ». Dans Maestro : « ${oneLine(r.answer)} ». Ne choisis pas à sa place : si elles se contredisent, dis-lui l'écart une seule fois, par un formulaire qui cite les deux et dit « dans Maestro », et n'avance pas sur ce point avant sa réponse.`
}

/**
 * La réponse déjà donnée dans Maestro à une question que la session va poser ; rien si la question est neuve. Une question
 * qui nomme Maestro dit l'écart, ou pourquoi la réponse ne suffit pas : elle passe, une fois.
 */
export function repeatedQuestion(questions: readonly AskedQuestion[], relayed: readonly RelayedAnswer[], given: readonly GivenAnswer[]): RelayedAnswer | undefined {
  for (const q of questions) {
    const said = `${q.header} ${q.question}`
    const r = relayed.find(x => x.questions.some(known => sameQuestion(known, said) || sameQuestion(known, q.question)))
    if (r === undefined) continue
    if (!/\bmaestro\b/i.test(q.question)) return r
    if (given.some(g => g.at > r.at && /\bmaestro\b/i.test(g.question) && sameQuestion(g.question, q.question))) return r
  }
  return undefined
}

/** Le refus d'une question à laquelle la personne a déjà répondu dans Maestro. */
export function repeatedRefusal(r: RelayedAnswer, given: readonly GivenAnswer[]): string {
  return `${relayNote(r, given)}\nTa question n'a pas été affichée. Si cette réponse ne suffit pas, cite-la dans la question (« Tu as répondu … dans Maestro : … »), puis pose-la.`
}

// --- Une question sans réponse garde sa session (#674) ----------------------------------------------

/** Le repère `awaits-person:<session>` : ce qui attend la personne, et ses questions encore sans réponse. */
export type AwaitMark = { why: string; at: number; questions?: string[] }

/** Les questions d'une fin de tour : « Une question : … », « À toi : … ? », la boîte de fin hors archivage. */
export function questionsAsked(answer: string | undefined, box?: string): string[] {
  const out: string[] = []
  for (const raw of withAsks(answer ?? '').split('\n')) {
    const m = /^(à toi|une question)\s*:\s*(.+)$/i.exec(raw.replace(/^[\s>*-]+/, '').replace(/\*\*/g, ''))
    if (m && (/^une/i.test(m[1]!) || /\?/.test(m[2]!)) && !nothingAwaited(m[2]!)) out.push(m[2]!.trim())
  }
  if (box !== undefined && box.trim() !== '' && !/archiv/i.test(box)) out.push(box.trim())
  return [...new Set(out)]
}

/** « Question levée : … », en début de ligne : la session dit elle-même que sa question ne se pose plus. */
export function questionLifted(answer: string | undefined): boolean {
  return /^[>\s*]*Question levée\s*:/im.test(answer ?? '')
}

/** Les questions que porte un repère ; un repère d'avant RM-902 n'en garde que la sorte. */
export function awaitedQuestions(mark: unknown): string[] {
  const m = (typeof mark === 'object' && mark !== null ? mark : {}) as { why?: unknown; questions?: unknown }
  const known = Array.isArray(m.questions) ? m.questions.filter((x): x is string => typeof x === 'string') : []
  return known.length > 0 ? known : typeof m.why === 'string' && /question/.test(m.why) ? [m.why] : []
}

/**
 * Le repère après une fin de tour. Une question reste tant que personne n'y a répondu : le tour suivant, ouvert par une
 * autre session, l'effaçait, et la clôture archivait (RM-897). Un geste (« À toi : clique ») ne vaut, lui, que pour le
 * dernier message, comme avant.
 */
export function awaitedAfterTurn(held: unknown, said: { why?: string; questions: readonly string[]; lifted: boolean }, now: number): AwaitMark | undefined {
  const old = said.lifted ? [] : awaitedQuestions(held)
  // Reposée en d'autres mots, elle ne compte qu'une fois : la dernière forme.
  const questions = [...old.filter(o => !said.questions.some(q => sameQuestion(o, q))), ...said.questions].slice(-10)
  const why = said.why ?? (questions.length > 0 ? 'une question sans réponse' : undefined)
  if (why === undefined) return undefined
  return { why, at: now, ...(questions.length > 0 ? { questions } : {}) }
}

/** Le repère une fois ces questions répondues ; les autres attendent encore. */
export function awaitedAfterAnswer(held: unknown, answered: readonly string[]): AwaitMark | undefined {
  const left = awaitedQuestions(held).filter(x => !answered.some(a => sameQuestion(a, x)))
  if (left.length === 0) return undefined
  const m = held as AwaitMark
  return { why: 'une question sans réponse', at: m.at, questions: left }
}
