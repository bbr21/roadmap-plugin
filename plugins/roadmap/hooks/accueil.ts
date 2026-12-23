// L'accueil (RM-847, lot F, maquette finale) : la vue qu'ouvre la maison, dans tous les projets. Ta journée d'abord, puis
// une carte par thème : son état, une phrase, son compte. Que des calculs : le dessin est dans `panneau.tsx`.
import { daysBetween, isAbandoned, matches, subjectState, subjectStep, whenCell } from './lecture'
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

export type Theme = {
  theme: Task
  /** Toutes ses ouvertes, par date, celles d'un thème rangé sous lui comprises : ce que montre un clic sur sa carte. */
  open: Task[]
  /** Ses tasks directes, livrées et ouvertes, sans les abandonnées : ce que compte sa carte, comme sa ligne dans la liste. */
  own: Task[]
}

/** Par date, les sans date en dernier ; à date égale, la plus récente d'abord. */
export const near = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || Number(b.id ?? 0) - Number(a.id ?? 0)

/** Range les ouvertes sous leur thème, le plus haut ; `loose`, celles qui n'en ont pas. */
export function themesIn(open: readonly Task[], closed: readonly Task[]): { themes: Theme[]; loose: Task[] } {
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
    else if (top === t && t.id !== undefined && kids.has(t.id)) themes.set(t, { theme: t, open: [], own: kids.get(t.id) as Task[] })
    else loose.push(t)
  }
  for (const [top, t] of under) themes.get(top)?.open.push(t)
  for (const x of themes.values()) x.open.sort(near)
  return { themes: [...themes.values()], loose: loose.sort(near) }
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
}
export type Home = { day: Task[]; cards: HomeCard[]; calm: HomeCard[]; loose: Task[] }

const RANK: Record<CardState, number> = { you: 0, wait: 1, run: 2 }

export function homeOf(o: HomeInput): Home {
  const { themes, loose } = themesIn(o.open, o.closed)
  const all = [...o.open, ...o.closed]
  const mine = (t: Task) => matches(t, 'all', 'waits', o.me)
  const cards = themes.map((x): HomeCard => {
    const { theme, open, own } = x
    const states = [theme, ...open].map(t => ({ t, at: o.sessionOf(t) })).filter(s => s.at !== undefined)
    const session = states.find(s => s.at === 'wait') ?? states[0]
    const step = subjectStep(theme, all, o.me)
    const yours = open.filter(mine).length
    const state: CardState | undefined = session
      ? session.at === 'wait' ? 'you' : 'run'
      : (o.code ? yours > 0 : step.kind === 'next' && mine(step.task)) ? 'you' : step.kind === 'wait' ? 'wait' : undefined
    const said = subjectState(theme, all, o.me, o.nameOf)
    return {
      ...x,
      name: o.nameOf(theme),
      ...(state ? { state, pill: state === 'run' ? 'Claude avance' : state === 'wait' ? 'On attend' : o.code && yours > 1 ? `À toi ${yours}` : 'À toi' } : {}),
      text: said.computed && session && session.t !== theme ? `En session : ${o.nameOf(session.t)}` : said.text,
      written: !said.computed,
      done: own.filter(t => t.done).length,
      total: own.length,
    }
  })
  const day = dayOf(o.open.filter(t => !themes.some(x => x.theme === t) && t.isParent !== true), o.today)
  if (!o.code) {
    const soon = (t: Task) => t.due !== undefined && daysBetween(o.today, t.due) <= CALM_DAYS
    const calm = (c: HomeCard) => c.state === undefined && !c.open.some(soon)
    const rank = (c: HomeCard) => (c.state ? RANK[c.state] : 3)
    return { day, loose, cards: cards.filter(c => !calm(c)).sort((a, b) => rank(a) - rank(b)), calm: cards.filter(calm) }
  }
  // En session, puis le dernier qui a bougé (une task ouverte, livrée, un tiers relancé), le fini à la fin.
  const moved = (c: HomeCard) => [c.theme, ...c.open, ...c.own].flatMap(t => [t.fait, t.ouvert, t.relance]).reduce<string>((top, at) => (at !== undefined && at > top ? at : top), '')
  const rank = (c: HomeCard) => ([c.theme, ...c.open].some(t => o.sessionOf(t) !== undefined) ? 0 : c.open.length > 0 ? 1 : 2)
  return { day, loose, calm: [], cards: cards.map(c => ({ c, r: rank(c), at: moved(c) })).sort((a, b) => a.r - b.r || b.at.localeCompare(a.at)).map(x => x.c) }
}

/** Ta journée : ce qui est dû ce jour, avec le retard s'ils tiennent ensemble ; sinon le retard reste à la frise. */
function dayOf(tasks: readonly Task[], today: string): Task[] {
  const at = (cell: number) => tasks.filter(t => whenCell(t, today) === cell)
  const [late, due] = [at(0), at(1)]
  return (late.length + due.length <= HOME_DAY_LINES ? [...late, ...due] : due).sort(near)
}
