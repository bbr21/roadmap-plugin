// Une question, un seul endroit (RM-902) : ce que `register.tsx` branche sur le formulaire, la boîte de fin, l'envoi d'un
// message et le message tapé. Une couche entre `register.tsx` (seul à l'importer) et `socle.tsx`, comme `cloud.tsx` ; les
// règles et les textes, purs, sont dans `question-seule.ts`. Un état illisible laisse passer : jamais de plantage.
import type { EngineInterface } from 'claude-code'
import { isGardienSession } from './gardien'
import { person, type Task } from './lecture'
import { awaitsPersonKey, sessionTitleId } from './parse'
import {
  answersOf, askedOf, awaitedAfterAnswer, awaitedQuestions, boxQuestions, heldQuestion, heldRefusal, heldSessions, quotedQuestion, relayFault,
  relayForm, relayNote, relayedIn, repeatedQuestion, repeatedRefusal, sameQuestion,
  type AskedQuestion, type AwaitMark, type GivenAnswer, type RelayedAnswer,
} from './question-seule'
import { capture, closingTurn, files, lastListRows, loadMaestros, loadParsed, ownSession, readListRows, readOwnSession, sourceNow, storeDelete, storeGet, storeGetKept, storeSet, turnText } from './socle'

/** Les réponses données à Maestro pour une session (écrites par Maestro), et celles données dans la session (par elle). */
const relayedKey = (id: string): string => `relayed-answers:${id}`
const givenKey = (id: string): string => `given-answers:${id}`
/** Au-delà, une réponse n'interdit plus une question qui lui ressemble. */
const ANSWER_MS = 24 * 3_600_000
const KEPT = 20

/** Les sessions à qui ce tour a écrit ; les questions « Hors session » déjà refusées ; les mots de la personne ici. */
let wroteTo: string[] = []
let refused: string[] = []
let said: string[] = []

export function openQuestionTurn(): void {
  wroteTo = []
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
async function relayedFor($: EngineInterface, id: string): Promise<RelayedAnswer[]> {
  return list(await storeGet($, relayedKey(id))).filter((r): r is RelayedAnswer => typeof (r as RelayedAnswer | null)?.answer === 'string' && typeof (r as RelayedAnswer).at === 'number' && Array.isArray((r as RelayedAnswer).questions))
}
type Given = { answers: GivenAnswer[]; told: number }
async function givenIn($: EngineInterface, id: string): Promise<Given> {
  const v = (await storeGet($, givenKey(id))) as { answers?: unknown; told?: unknown } | null | undefined
  return {
    answers: list(v?.answers).filter((g): g is GivenAnswer => typeof (g as GivenAnswer | null)?.question === 'string' && typeof (g as GivenAnswer).answer === 'string'),
    told: typeof v?.told === 'number' ? v.told : 0,
  }
}

const coordinates = (): boolean => closingTurn.maestro || isGardienSession(ownSession?.title ?? '')

/** Les tasks tenues du projet (`heldSessions`), lues de la liste de l'app et de la roadmap ; `kept` : la dernière liste de la minuterie suffit. */
async function heldNow($: EngineInterface, kept = false): Promise<{ held: ReturnType<typeof heldSessions>; prefix?: string }> {
  const source = capture?.source ?? (await sourceNow($))
  if (!source) return { held: [] }
  const [{ rows }, open, done, own, maestros] = await Promise.all([
    kept && lastListRows.length > 0 ? { rows: lastListRows } : readListRows($), loadParsed($, files(source).open, 'ROADMAP.md'), loadParsed($, files(source).done, 'ROADMAP-fait.md'), readOwnSession($), loadMaestros($),
  ])
  const waiting = new Set<string>()
  await Promise.all(
    (rows as { sessionId?: unknown; cwd?: unknown; isArchived?: unknown }[]).map(async r => {
      if (typeof r?.sessionId !== 'string' || typeof r.cwd !== 'string' || r.isArchived === true || !source.match.some(m => (r.cwd as string).startsWith(m))) return
      if (awaitedQuestions(await storeGetKept($, awaitsPersonKey(r.sessionId)).catch(() => undefined)).length > 0) waiting.add(r.sessionId)
    }),
  )
  const tasks = (v: Task[] | string): Task[] => (typeof v === 'string' ? [] : v)
  const held = heldSessions({
    rows,
    open: tasks(open),
    done: new Set(tasks(done).flatMap(t => (t.id === undefined ? [] : [t.id]))),
    match: source.match,
    selfId: own.id,
    maestros: new Set(Object.keys(maestros)),
    waiting,
    prefix: source.prefix,
  })
  return { held, ...(source.prefix ? { prefix: source.prefix } : {}) }
}

/** Lot A : le refus d'un formulaire ou d'une boîte de fin de Maestro (ou du gardien) qui pose la question d'une session. */
export async function heldAsk($: EngineInterface, e: unknown, kind: 'formulaire' | 'boite'): Promise<string | undefined> {
  if (!coordinates()) return undefined
  const questions: AskedQuestion[] = kind === 'formulaire' ? askedOf(e) : boxQuestions(e)
  if (questions.length === 0) return undefined
  try {
    const { held, prefix } = await heldNow($)
    const found = heldQuestion(questions, held, { said: turnText, wroteTo, refused }, prefix)
    if (found === undefined) return undefined
    refused = [...refused.slice(-KEPT), found.question.question]
    return heldRefusal(found, kind, e)
  } catch {
    return undefined
  }
}

// --- Lot B, chez Maestro ---------------------------------------------------------------------------

/** La session que vise un envoi : son identifiant, ou son nom court ou son titre dans la liste. */
async function targetOf($: EngineInterface, to: unknown): Promise<string | undefined> {
  if (typeof to !== 'string' || to === '') return undefined
  if (to.startsWith('local_')) return to
  const row = ((await readListRows($)).rows as { sessionId?: unknown; name?: unknown; title?: unknown }[]).find(r => r?.name === to || r?.title === to)
  return typeof row?.sessionId === 'string' ? row.sessionId : undefined
}

async function pendingOf($: EngineInterface, id: string): Promise<string[]> {
  return awaitedQuestions(await storeGet($, awaitsPersonKey(id)))
}

/** Les mots de la personne dans cette conversation : gardés par le module, ou relus après un rechargement. */
async function saidHere($: EngineInterface): Promise<string[]> {
  const messages = await $.session.messages({ last: 80 }).catch(() => [])
  return [...said, ...(messages as readonly { role?: unknown; text?: unknown }[]).flatMap(m => (m.role === 'user' && typeof m.text === 'string' && !/<cross-session-message|<side-sessions-event/.test(m.text) ? [m.text] : []))]
}

/** Un envoi de Maestro : refusé s'il déforme une réponse de la personne ; sinon la réponse qu'il porte se garde pour la session. */
export async function relayAnswer($: EngineInterface, e: unknown): Promise<{ deny?: string; undo?: () => Promise<void> }> {
  const { to, session_id, message } = e as { to?: unknown; session_id?: unknown; message?: unknown }
  const target = to ?? session_id
  if (typeof target === 'string') wroteTo.push(target)
  if (!coordinates() || typeof message !== 'string') return {}
  try {
    const relayed = relayedIn(message)
    // Un message ordinaire ne coûte aucune lecture.
    if (relayed === undefined && !message.toLowerCase().includes(person().toLowerCase())) return {}
    const id = await targetOf($, target)
    if (id === undefined) return {}
    const pending = await pendingOf($, id)
    const known = [...new Set([...pending, ...(relayed === undefined ? [] : (await givenIn($, id)).answers.slice(-3).map(g => g.question))])]
    const deny = relayFault(message, relayed === undefined ? [] : await saidHere($), relayed === undefined ? pending : known, person())
    if (deny !== undefined || relayed === undefined) return deny === undefined ? {} : { deny }
    const near = relayed.question
    const questions = near === undefined ? known : [near, ...known.filter(k => k !== near && sameQuestion(k, near))]
    const at = await $.clock.now()
    // Gardée avant l'envoi : la session peut lire le message avant que l'outil ne rende la main.
    await storeSet($, relayedKey(id), [...(await relayedFor($, id)), { at, answer: relayed.answer, questions }].slice(-KEPT) as never)
    return { undo: async () => storeSet($, relayedKey(id), (await relayedFor($, id)).filter(r => r.at !== at || r.answer !== relayed.answer) as never) }
  } catch {
    return {}
  }
}

/** La personne vient d'écrire ici : ses mots se gardent (Maestro les transmettra tels quels), et les questions de cette session n'attendent plus. */
export async function personSpoke($: EngineInterface, text: string): Promise<void> {
  if (text.trim() === '') return
  said = [...said.slice(-40), text]
  try {
    // Déjà lue par ce message (`maestroHere`) : la fiche ne se relit pas pour ça.
    const id = ownSession?.id
    if (id !== undefined) await storeDelete($, awaitsPersonKey(id))
  } catch {
    // stockage indisponible : le repère reste, la session se dira « Question levée »
  }
}

/** Chez Maestro, au message de la personne : les questions qui attendent dans les sessions, et la façon de leur transmettre sa réponse. */
export async function waitingForMaestro($: EngineInterface): Promise<string | undefined> {
  try {
    const { held } = await heldNow($, true)
    const lines: string[] = []
    for (const h of held) {
      if (h.id === undefined) continue
      const pending = await pendingOf($, h.id)
      if (pending.length > 0) lines.push(`- ${h.ref} (\`${h.id.replace(/[^\w-]/g, '')}\`) : ${pending.map(p => `« ${quotedQuestion({ header: '', question: p, labels: [] })} »`).join(' ; ')}`)
    }
    if (lines.length === 0) return undefined
    return [
      `Plugin roadmap (RM-902) : ces questions attendent ${person()} dans leur session, ne les repose pas ici :`,
      ...lines.slice(0, 6),
      `Si son message répond à l'une d'elles, transmets sa réponse mot pour mot par SendMessage, sans la lui faire répéter : ${relayForm(person())}.`,
    ].join('\n')
  } catch {
    return undefined
  }
}

// --- Lots B et C, dans la session --------------------------------------------------------------------

/** Les réponses venues de Maestro que la session n'a pas encore lues : dites une fois, leurs questions n'attendent plus. */
export async function relayedNews($: EngineInterface): Promise<string | undefined> {
  if (coordinates()) return undefined
  try {
    const id = ownSession?.id
    if (id === undefined) return undefined
    const relayed = await relayedFor($, id)
    if (relayed.length === 0) return undefined
    const given = await givenIn($, id)
    const fresh = relayed.filter(r => r.at > given.told)
    if (fresh.length === 0) return undefined
    await storeSet($, givenKey(id), { ...given, told: Math.max(...fresh.map(r => r.at)) } as never)
    await answered($, id, fresh.flatMap(r => r.questions))
    return fresh.map(r => relayNote(r, given.answers)).join('\n')
  } catch {
    return undefined
  }
}

async function writeMark($: EngineInterface, id: string, mark: AwaitMark | undefined): Promise<void> {
  if (mark === undefined) await storeDelete($, awaitsPersonKey(id))
  else await storeSet($, awaitsPersonKey(id), mark as never)
}

async function answered($: EngineInterface, id: string, questions: readonly string[]): Promise<void> {
  const mark = await storeGet($, awaitsPersonKey(id))
  if (awaitedQuestions(mark).length > 0) await writeMark($, id, awaitedAfterAnswer(mark, questions))
}

/** Le refus d'une question à laquelle la personne a déjà répondu dans Maestro ; sa réponse est alors dite à la session. */
async function answeredElsewhere($: EngineInterface, id: string, questions: readonly AskedQuestion[], now: number): Promise<string | undefined> {
  const relayed = (await relayedFor($, id)).filter(r => now - r.at < ANSWER_MS)
  if (relayed.length === 0) return undefined
  const { answers } = await givenIn($, id)
  const known = repeatedQuestion(questions, relayed, answers)
  if (known === undefined) return undefined
  await relayedNews($)
  return repeatedRefusal(known, answers)
}

/** Avant la boîte de fin d'une session de task : la même règle que son formulaire. */
export async function beforeBox($: EngineInterface, e: unknown): Promise<string | undefined> {
  const questions = boxQuestions(e)
  if (coordinates() || questions.length === 0) return undefined
  try {
    const own = await readOwnSession($)
    if (own.id === undefined || sessionTitleId(own.title) === undefined) return undefined
    return await answeredElsewhere($, own.id, questions, await $.clock.now())
  } catch {
    return undefined
  }
}

/** Avant le formulaire d'une session de task : le refus d'une question déjà répondue dans Maestro ; sinon le repère d'une question posée. */
export async function beforeForm($: EngineInterface, e: unknown): Promise<string | undefined> {
  const questions = askedOf(e)
  if (coordinates() || questions.length === 0) return undefined
  try {
    const own = await readOwnSession($)
    if (own.id === undefined || sessionTitleId(own.title) === undefined) return undefined
    const now = await $.clock.now()
    const known = await answeredElsewhere($, own.id, questions, now)
    if (known !== undefined) return known
    const held = awaitedQuestions(await storeGet($, awaitsPersonKey(own.id)))
    const asked = questions.map(q => q.question)
    await writeMark($, own.id, { why: 'une question', at: now, questions: [...held.filter(h => !asked.some(a => sameQuestion(a, h))), ...asked].slice(-10) })
  } catch {
    // stockage illisible : le formulaire s'affiche
  }
  return undefined
}

type Ran = { deny?: string; isError?: boolean; result?: unknown; text?: string; context?: readonly string[] }

/** Après un formulaire : les réponses se gardent, leurs questions n'attendent plus, et une réponse venue de Maestro entre-temps se dit. */
export async function afterForm<R extends object>($: EngineInterface, e: unknown, result: R): Promise<R> {
  const ran = result as Ran
  if (ran.deny !== undefined || ran.isError === true) return result
  try {
    const found = answersOf(ran.result)
    const answers = found.length > 0 ? found : answersOf(ran.text)
    if (coordinates()) {
      said = [...said.slice(-40), ...answers.map(a => a.answer)]
      return result
    }
    const own = await readOwnSession($)
    if (own.id === undefined || sessionTitleId(own.title) === undefined) return result
    if (answers.length > 0) {
      const at = await $.clock.now()
      const given = await givenIn($, own.id)
      await storeSet($, givenKey(own.id), { ...given, answers: [...given.answers, ...answers.map(a => ({ at, ...a }))].slice(-KEPT) } as never)
    }
    // Une forme de réponse inconnue vaut une réponse : la personne a fermé le formulaire en répondant.
    await answered($, own.id, answers.length > 0 ? answers.map(a => a.question) : askedOf(e).map(q => q.question))
    const news = await relayedNews($)
    return news === undefined ? result : { ...result, context: [...(ran.context ?? []), news] }
  } catch {
    return result
  }
}

/** Lot C : le refus d'archiver, par le modèle, une session dont la ligne est close et dont une question attend ; une ligne ouverte (mise en sommeil, #678) passe. */
export async function archiveHeld($: EngineInterface, target: unknown): Promise<string | undefined> {
  try {
    const own = await readOwnSession($)
    const id = target === undefined || target === 'self' ? own.id : target
    if (typeof id !== 'string') return undefined
    const pending = await pendingOf($, id)
    if (pending.length === 0) return undefined
    const title = id === own.id ? own.title : ((await readListRows($)).rows as { sessionId?: unknown; title?: unknown }[]).find(r => r?.sessionId === id)?.title
    const task = typeof title === 'string' ? sessionTitleId(title) : undefined
    const source = capture?.source ?? (await sourceNow($))
    if (task === undefined || !source) return undefined
    const open = await loadParsed($, files(source).open, 'ROADMAP.md')
    if (typeof open === 'string' || open.some(t => t.id === task && !t.done)) return undefined
    return `Plugin roadmap (RM-902) : cette session n'est pas archivée. ${person()} n'a pas répondu à : ${pending.map(p => `« ${quotedQuestion({ header: '', question: p, labels: [] })} »`).join(' ; ')}. Elle s'archive après sa réponse, sur sa demande, ou quand la session écrit « Question levée : … » avec la raison.`
  } catch {
    return undefined
  }
}
