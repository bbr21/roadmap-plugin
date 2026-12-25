// L'accueil (RM-847, lot F, maquette finale) : la vue qu'ouvre la maison, dans tous les projets. Ta journée d'abord, puis
// une carte par thème : son état, une phrase, son compte. Que des calculs : le dessin est dans `panneau.tsx`.
import { attachmentKind, attendWho, clip, commState, daysBetween, draftPreview, isAbandoned, isMine, isThirdParty, matches, stateStale, subjectState, subjectStep, waitDays, whenCell, withoutNumbers } from './lecture'
import type { Task } from './lecture'

/** Les cartes montrées avant « Voir les N autres ». */
export const HOME_CARDS = 6
/** Les lignes de la journée avant « Voir les N autres » ; le retard n'y entre que si tout tient dedans. */
export const HOME_DAY_LINES = 5
/** Les clés de ses sections, et de ce qu'elle replie. */
export const HOME_DAY = 'accueil-jour'
export const HOME_THEMES = 'accueil-themes'
export const HOME_CALM = 'accueil-calmes'
/** Le « thème » des tasks qui n'en ont pas : aucune task ne porte ce numéro. */
export const LOOSE_THEME = '0'
/** Les deux lignes sous les cartes, « Sujets calmes » et « Sans thème », une zone de clic chacune. */
export const HOME_LINES = 2
/** Sans code, un sujet sans rien de daté dans ces jours et sans personne à attendre est calme. */
const CALM_DAYS = 7
/** Les documents d'un sujet montrés avant « Voir les N autres ». */
export const SUBJECT_DOCS = 5

export type Theme = {
  theme: Task
  /** Toutes ses ouvertes, par date, celles d'un thème rangé sous lui comprises : ce que montre un clic sur sa carte. */
  open: Task[]
  /** Celles qui dorment (RM-873, lot E) : hors de `open`. */
  asleep: Task[]
  /** Ses tasks directes, livrées et ouvertes, sans les abandonnées : ce que compte sa carte, comme sa ligne dans la liste. */
  own: Task[]
}

/** Par date, les sans date en dernier ; à date égale, la plus récente d'abord. */
export const near = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || Number(b.id ?? 0) - Number(a.id ?? 0)

/**
 * Range les ouvertes sous leur thème, le plus haut ; `loose`, celles qui n'en ont pas. Les endormies (`asleep`) se
 * séparent après le rangement : un sujet dont tout dort reste un sujet.
 */
export function themesIn(open: readonly Task[], closed: readonly Task[], asleep?: ReadonlySet<Task>): { themes: Theme[]; loose: Task[]; looseAsleep: Task[] } {
  const byId = new Map<string, Task>()
  for (const t of open) if (t.id !== undefined && !byId.has(t.id)) byId.set(t.id, t)
  const kids = new Map<string, Task[]>()
  for (const t of [...open, ...closed]) if (t.parent !== undefined && t.parent !== t.id && !isAbandoned(t)) kids.set(t.parent, [...(kids.get(t.parent) ?? []), t])
  /** La plus haute de sa lignée ; rien dans un cycle de parents, que rien ne coiffe. */
  const topOf = (t: Task): Task | undefined => {
    const path = new Set([t])
    let top = t
    for (let p = byId.get(top.parent ?? ''); p !== undefined && p !== top; p = byId.get(top.parent ?? '')) {
      if (path.has(p)) return undefined
      path.add(p)
      top = p
    }
    return top
  }
  const themes = new Map<Task, Theme>()
  const loose: Task[] = []
  const under: [Task, Task][] = []
  for (const t of open) {
    const top = topOf(t)
    if (top !== undefined && top !== t) under.push([top, t])
    else if (top === t && t.id !== undefined && kids.has(t.id)) themes.set(t, { theme: t, open: [], asleep: [], own: kids.get(t.id) as Task[] })
    else loose.push(t)
  }
  for (const [top, t] of under) themes.get(top)?.open.push(t)
  for (const x of themes.values()) x.open.sort(near)
  return { themes: [...themes.values()].map(x => dozed(x, asleep)), loose: loose.filter(t => !asleep?.has(t)).sort(near), looseAsleep: loose.filter(t => asleep?.has(t)).sort(near) }
}

/** Le thème, ses endormies mises à part. */
function dozed(x: Theme, asleep?: ReadonlySet<Task>): Theme {
  if (!x.open.some(t => asleep?.has(t))) return x
  return { ...x, open: x.open.filter(t => !asleep!.has(t)), asleep: [...x.asleep, ...x.open.filter(t => asleep!.has(t))].sort(near) }
}

/** L'état d'une session, vu de sa task : elle tourne, ou elle attend une réponse. */
export type SessionState = 'run' | 'wait'
/** Ce qui presse dans un thème : on t'attend, on attend quelqu'un, une session y travaille. */
export type CardState = 'you' | 'wait' | 'run'
export type HomeCard = Theme & {
  name: string
  state?: CardState
  pill?: string
  text: string
  /** Sa phrase est celle écrite pour lui (`état:`), pas une phrase calculée. */
  written: boolean
  done: number
  total: number
}
export type HomeInput = {
  open: readonly Task[]
  closed: readonly Task[]
  today: string
  me: readonly string[]
  /** Un projet avec code : ses thèmes se rangent par activité, et disent combien de tasks t'attendent. */
  code: boolean
  sessionOf: (t: Task) => SessionState | undefined
  nameOf: (t: Task) => string
  /** Les tasks en sommeil (RM-873, lot E) ; absent : personne ne dort. */
  asleep?: ReadonlySet<Task>
}
export type Home = { day: Task[]; cards: HomeCard[]; calm: HomeCard[]; loose: Task[]; looseAsleep: number }

const RANK: Record<CardState, number> = { you: 0, wait: 1, run: 2 }

/** La carte d'un thème : son état, sa phrase, son compte. `all` : les ouvertes et les closes. */
export function cardOf(x: Theme, o: HomeInput, all: readonly Task[] = [...o.open, ...o.closed]): HomeCard {
  x = dozed(x, o.asleep)
  const { theme, open, asleep, own } = x
  // Ni l'état ni la phrase ne parlent d'une endormie.
  const live = all.filter(t => !o.asleep?.has(t))
  const states = [theme, ...open].map(t => ({ t, at: o.sessionOf(t) })).filter(s => s.at !== undefined)
  const session = states.find(s => s.at === 'wait') ?? states[0]
  const step = subjectStep(theme, live, o.me)
  const mine = (t: Task) => matches(t, 'all', 'waits', o.me)
  const yours = open.filter(mine).length
  // Sans code, la suite est à toi aussi quand elle n'attend personne et presse.
  const pressing = (t: Task) => isMine(t, o.me) && t.due !== undefined && daysBetween(o.today, t.due) <= CALM_DAYS
  const state: CardState | undefined = session
    ? session.at === 'wait' ? 'you' : 'run'
    : o.code
      ? yours > 0 ? 'you' : step.kind === 'wait' ? 'wait' : undefined
      : step.kind === 'wait' ? 'wait' : step.kind === 'next' && (mine(step.task) || pressing(step.task)) ? 'you' : undefined
  // La phrase écrite se juge sur toutes les tasks : en ôter ne la rajeunit pas.
  const said = subjectState(stateStale(theme, all) ? { ...theme, etat: undefined } : theme, live, o.me, o.nameOf)
  const elsewhere = said.computed && session !== undefined && session.t !== theme
  let text = elsewhere ? `En session : ${o.nameOf(session.t)}` : said.text
  if (!o.code && said.computed && !elsewhere && step.kind === 'wait') {
    const days = waitDays(step.task ?? theme, o.today, o.me)
    const since = days === undefined ? '' : days === 0 ? ' depuis aujourd\'hui' : ` depuis ${days} j`
    text = `On attend ${step.who}${since}${step.task ? ` : ${o.nameOf(step.task)}` : ''}`
  }
  // Tout dort et le sujet n'attend rien lui-même : « Tout est fait » mentirait.
  if (said.computed && !elsewhere && open.length === 0 && asleep.length > 0 && step.kind === 'done') text = `${asleep.length} task${asleep.length > 1 ? 's' : ''} en sommeil`
  return {
    ...x,
    name: o.nameOf(theme),
    ...(state ? { state, pill: state === 'run' ? 'Claude avance' : state === 'wait' ? 'On attend' : o.code && yours > 1 ? `À toi ${yours}` : 'À toi' } : {}),
    text,
    written: !said.computed,
    done: own.filter(t => t.done).length,
    total: own.length,
  }
}

/** Sans date connue : après tout ce qui en a une. */
const LAST = 1e9

export function homeOf(o: HomeInput): Home {
  const { themes, loose, looseAsleep } = themesIn(o.open, o.closed, o.asleep)
  const all = [...o.open, ...o.closed]
  const live = all.filter(t => !o.asleep?.has(t))
  const cards = themes.map(x => cardOf(x, o, all))
  const day = dayOf(o.open.filter(t => !themes.some(x => x.theme === t) && t.isParent !== true && !o.asleep?.has(t)), o.today)
  if (!o.code) {
    const soon = (t: Task) => t.due !== undefined && daysBetween(o.today, t.due) <= CALM_DAYS
    const calm = (c: HomeCard) => c.state === undefined && !c.open.some(soon)
    const rank = (c: HomeCard) => (c.state ? RANK[c.state] : 3)
    // Dans « À toi » : la question d'une session, puis la date la plus proche ; dans « On attend » : la plus vieille attente.
    const urgency = (c: HomeCard): number => {
      if (c.state !== 'you' && c.state !== 'wait') return 0
      const step = subjectStep(c.theme, live, o.me)
      const task = step.kind === 'done' ? undefined : step.task
      if (c.state === 'wait') return -(waitDays(task ?? c.theme, o.today, o.me) ?? -LAST)
      if ([c.theme, ...c.open].some(t => o.sessionOf(t) === 'wait')) return -LAST
      return task?.due === undefined ? LAST : daysBetween(o.today, task.due)
    }
    const at = new Map(cards.map(c => [c, urgency(c)]))
    const mineFirst = [...day.filter(t => !isThirdParty(t.attend, o.me)), ...day.filter(t => isThirdParty(t.attend, o.me))]
    return { day: mineFirst, loose, looseAsleep: looseAsleep.length, cards: cards.filter(c => !calm(c)).sort((a, b) => rank(a) - rank(b) || at.get(a)! - at.get(b)!), calm: cards.filter(calm) }
  }
  // En session, puis le dernier qui a bougé (une task ouverte, livrée, un tiers relancé), le fini à la fin.
  const moved = (c: HomeCard) => [c.theme, ...c.open, ...c.own].flatMap(t => [t.fait, t.ouvert, t.relance]).reduce<string>((top, at) => (at !== undefined && at > top ? at : top), '')
  const rank = (c: HomeCard) => ([c.theme, ...c.open].some(t => o.sessionOf(t) !== undefined) ? 0 : c.open.length > 0 ? 1 : 2)
  return { day, loose, looseAsleep: looseAsleep.length, calm: [], cards: cards.map(c => ({ c, r: rank(c), at: moved(c) })).sort((a, b) => a.r - b.r || b.at.localeCompare(a.at)).map(x => x.c) }
}

/** Le bout d'une ligne qui attend un tiers : qui, et depuis quand si une date le dit. */
export function waitEnd(t: Task, today: string, me: readonly string[]): { who: string; since?: string } | undefined {
  if (!isThirdParty(t.attend, me)) return undefined
  const who = clip(withoutNumbers(attendWho(t.attend!), t.prefix), 18)
  const days = waitDays(t, today, me)
  return days === undefined ? { who } : { who, since: days === 0 ? 'auj.' : `${days} j` }
}

/** Les parties de la page d'un sujet, les vides en moins : à faire, ce qu'on attend (la plus vieille attente d'abord), ce que Claude avance. */
export function subjectParts(tasks: readonly Task[], o: Pick<HomeInput, 'me' | 'today' | 'sessionOf'>): { key: 'todo' | 'wait' | 'run'; name: string; tasks: Task[] }[] {
  const of = (t: Task) => (o.sessionOf(t) === 'run' ? 'run' : isThirdParty(t.attend, o.me) ? 'wait' : 'todo')
  const days = (t: Task) => waitDays(t, o.today, o.me) ?? -1
  return ([['todo', 'À faire'], ['wait', 'On attend'], ['run', 'Claude avance']] as const).flatMap(([key, name]) => {
    const part = tasks.filter(t => of(t) === key)
    if (key === 'wait') part.sort((a, b) => days(b) - days(a))
    return part.length > 0 ? [{ key, name, tasks: part }] : []
  })
}

/** Les chemins des livrables d'un sujet : le sien, ceux de ses ouvertes, puis de ses closes. */
export function subjectDocs(theme: Task, open: readonly Task[], closed: readonly Task[]): string[] {
  return [...new Set([theme, ...open, ...closed.filter(t => !isAbandoned(t))].flatMap(t => t.livrable ?? []))]
}

const DOC_ROLES: readonly (readonly [RegExp, string])[] = [
  [/\.(xlsx|xls|csv|tsv|numbers|ods)$/i, 'Tableur'],
  [/\.pdf$/i, 'PDF'],
  [/\.(pptx|ppt|key|odp)$/i, 'Présentation'],
  [/\.svg$/i, 'Image'],
  [/\.html?$/i, 'Page'],
  [/\.(docx|doc|pages|odt|rtf|md|txt|markdown)$/i, 'Document'],
]

/** Un livrable à l'écran : un nom lisible et son rôle. `text` : son contenu, quand il se lit. */
export function subjectDoc(written: string, text?: string): { name: string; role: string } {
  const preview = text === undefined ? undefined : draftPreview(text)
  const sent = text === undefined ? 'none' : commState(written, text, true)
  let role: string
  if (sent !== 'none') {
    const email = preview?.kind === 'email' || /(?<![a-z])e?mails?(?![a-z])/i.test(written)
    role = `${email ? 'Email' : 'Message'} · ${sent === 'sent' ? 'envoyé' : 'brouillon'}`
  } else role = attachmentKind(written) === 'image' ? 'Image' : (DOC_ROLES.find(([re]) => re.test(written))?.[1] ?? 'Fichier')
  const file = written.split('/').pop()!
  // Le tiret d'une date reste.
  const plain = file.replace(/\.[^.]*$/, '').replace(/(?<!\d)[-_]|[-_](?!\d)/g, ' ').replace(/\s+/g, ' ').trim()
  return { name: preview?.title || (plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : file), role }
}

/** Ta journée : ce qui est dû ce jour, avec le retard s'ils tiennent ensemble ; sinon le retard reste à la frise. */
function dayOf(tasks: readonly Task[], today: string): Task[] {
  const at = (cell: number) => tasks.filter(t => whenCell(t, today) === cell)
  const [late, due] = [at(0), at(1)]
  return (late.length + due.length <= HOME_DAY_LINES ? [...late, ...due] : due).sort(near)
}
