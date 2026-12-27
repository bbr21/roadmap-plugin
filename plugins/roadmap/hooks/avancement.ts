// La section « Avancement » de la fiche (RM-398, maquette validée de feat-fil-des-taches-nees-d-une-session) : les étapes
// de la session vivent dans leur lot. Fonctions pures : `panneau.tsx` dessine.
import { durationLabel, normalizeTitle } from './lecture'
import type { ChildStep } from './lecture'

/** La marque d'une ligne : livrée ou faite, en cours, à venir. */
export type Mark = 'ok' | 'now' | 'next'
/** Celle d'un lot, qui peut aussi être codé et attendre sa fusion (RM-887). */
export type LotMark = Mark | 'coded'
export type StepRow = { mark: Mark; text: string; time: string }
/**
 * Un lot montré : sa lettre, son nom, et les étapes qui le nomment avec leur temps ensemble (vide sans mesure). Des lots menés
 * ensemble (RM-887) font une seule ligne : `group`, les lots ; `name`, leur titre (« PR 1 ») ; `letter`, la première. `word` : son
 * état, en mots, quand il se dit.
 */
export type LotRow = { letter: string; name: string; time: string; steps?: StepsView; group?: LotIn[]; word?: string }
/** Des lots montrés, et ceux que garde un repli sous son `label` (vide sans repli). */
export type Fold = { shown: LotRow[]; hidden: LotRow[]; label: string }
/** Ce qu'`avancementOf` lit d'un lot (`FicheLot`). */
export type LotIn = { letter: string; name: string; done: boolean }
/** La session d'un seul lot (« #N · lot X · … », RM-411, lot F) : ses étapes, leurs minutes, et `since`, son lancement, à défaut d'étapes minutées. */
export type LotRun = { letter: string; session: string; steps?: readonly ChildStep[]; minutes?: readonly (number | undefined)[]; since?: number }
/** Un lot en cours : son temps et son étape (vides sans mesure), et sa session quand il en a une à lui. */
export type LotNow = { letter: string; name: string; time: string; step: string; session?: string; group?: LotIn[]; word?: string }
/** `at` : le rang de l'étape en cours, −1 sans elle ; `now` : son nom, et « depuis … » si son début est connu. */
export type StepsView = { rows: StepRow[]; at: number; count: string; now?: { text: string; since: string } }
export type Avancement = {
  count: string
  done: Fold
  /** Les lots codés, qui attendent leur fusion (RM-887) : jamais repliés. */
  coded: LotRow[]
  current: LotNow[]
  next: Fold
  steps?: StepsView & { folded: boolean; label: string }
}

/** Jusqu'à deux lots livrés se montrent ; au-delà, tous se replient. */
const DONE_SHOWN = 2
/** Les lots à venir montrés sous celui en cours, ou quand rien ne tourne. */
const NEXT_SHOWN = { running: 2, idle: 3 }

/** Au-delà de quatre lots, un bloc en montre trois (RM-887). */
const GROUP_SHOWN = 3

/** Les lots d'un bloc à dessiner, et le mot de son repli (vide sans repli). */
export function groupLots(group: readonly LotIn[], opened: boolean): { shown: readonly LotIn[]; label: string } {
  if (group.length <= GROUP_SHOWN + 1) return { shown: group, label: '' }
  return { shown: opened ? group : group.slice(0, GROUP_SHOWN), label: `Voir les ${group.length - GROUP_SHOWN} autres` }
}

const some = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const open = (shown: LotRow[]): Fold => ({ shown, hidden: [], label: '' })

const LOTS_NAMED = /(?<![\p{L}\d])lots?\s+([A-Z](?![\p{L}\d])(?:\s*(?:,|\+|&|et|à)\s*[A-Z](?![\p{L}\d]))*)/iu

/**
 * Les lots que nomme une étape (RM-411, lot G), et son texte sans eux : « Lot H, code et tests » → H, « Code et tests » ;
 * « Lots A, G et B » → les trois, sans texte ; « Lots A à C » → la plage ; un lot seul → son nom. Le nom exact d'un lot
 * vaut sa lettre. Une lettre qui n'est pas un lot de la fiche ne compte pas : le texte reste entier.
 */
export function lotsNamed(text: string, lots: readonly LotIn[]): { letters: string[]; text: string } {
  const same = lots.find(l => normalizeTitle(l.name) === normalizeTitle(text))
  if (same) return { letters: [same.letter], text }
  const m = LOTS_NAMED.exec(text)
  // Le drapeau `i` sert au mot « Lot » : une lettre de lot est une capitale (« lot à refaire » n'en nomme aucun).
  const list = m?.[1] ?? ''
  if (!m || !/^[A-Z]/.test(list)) return { letters: [], text }
  const letters: string[] = []
  for (const part of list.matchAll(/(à\s*)?([A-Z])(?![\p{L}\d])/gu)) {
    const to = (part[2] as string).charCodeAt(0)
    const from = part[1] && letters.length > 0 ? (letters.at(-1) as string).charCodeAt(0) + 1 : to
    for (let c = from; c <= to; c++) letters.push(String.fromCharCode(c))
  }
  const known = letters.filter(l => lots.some(x => x.letter === l))
  if (known.length === 0) return { letters: [], text }
  if (m.index > 0) return { letters: known, text }
  const rest = text.slice(m[0].length).replace(/^[\s,:;·•–—-]+/, '')
  if (rest === '' && known.length === 1) return { letters: known, text: lots.find(l => l.letter === known[0])?.name ?? text }
  return { letters: known, text: rest.charAt(0).toUpperCase() + rest.slice(1) }
}

function stepsView(steps: readonly ChildStep[], times: readonly string[], closed: boolean, now: number, still = false): StepsView {
  const at = closed || still ? -1 : steps.findIndex(s => s.status === 'in_progress')
  const rows = steps.map((s, i): StepRow => ({
    mark: closed || s.status === 'completed' ? 'ok' : i === at ? 'now' : 'next',
    text: s.content,
    time: (times[i] ?? '').replace(/…$/, ''),
  }))
  const n = rows.length
  const made = rows.filter(r => r.mark === 'ok').length
  const count = at >= 0 ? `étape ${at + 1} sur ${n}` : made === n ? some(n, 'étape faite', 'étapes faites') : made === 0 ? `${some(n, 'étape', 'étapes')} à faire` : `${some(made, 'étape faite', 'étapes faites')} sur ${n}`
  const cur = steps[at]
  const start = cur?.start
  const since = typeof start === 'number' && Number.isFinite(start) ? `depuis ${durationLabel(now - start)}` : ''
  return { rows, at, count, ...(cur ? { now: { text: cur.content, since } } : {}) }
}

/** Le lot d'une session à lui : l'étape en cours sans sa lettre, le temps de ses étapes, sinon depuis son lancement. */
function lotRun(run: LotRun, lot: LotIn, lots: readonly LotIn[], now: number): LotNow {
  const doing = run.steps?.find(s => s.status === 'in_progress')
  const minutes = (run.minutes ?? []).reduce<number>((n, m) => n + (m ?? 0), 0)
  const time = minutes > 0 ? durationLabel(minutes * 60_000) : run.since !== undefined ? durationLabel(now - run.since) : ''
  return { letter: lot.letter, name: lot.name, time, step: doing ? stepOf(lotsNamed(doing.content, lots).text, lot) : '', session: run.session }
}
/** Une étape qui ne dit que le nom de son lot ne le répète pas. */
const stepOf = (text: string, lot: LotIn) => (normalizeTitle(text) === normalizeTitle(lot.name) ? '' : text)

/** Un lot mené seul, ou des lots menés ensemble sous leur titre (RM-887). */
type Unit = { letter: string; name: string; lots: LotIn[] }
type Named = { letters: string[]; text: string; title?: string }

/** Ce que nomme une étape, et le titre qu'elle donne à ses lots : « PR 1 : lots I, C, E » → « PR 1 », sans autre texte. */
function namedOf(content: string, lots: readonly LotIn[]): Named {
  const named = lotsNamed(content, lots)
  const m = named.letters.length > 1 ? LOTS_NAMED.exec(content) : null
  const title = m && /^(.*\S)\s*[:·,(–—-]\s*$/u.exec(content.slice(0, m.index))?.[1]
  if (!m || !title) return named
  const rest = content.slice(m.index + m[0].length).replace(/^[\s,:;·•)–—-]+/, '')
  return { ...named, title, text: rest.charAt(0).toUpperCase() + rest.slice(1) }
}

/**
 * Les lots en unités : un bloc par étape qui en nomme plusieurs, les autres seuls, dans l'ordre de la fiche. Un lot n'est que dans
 * un bloc : l'étape à titre l'emporte, puis la première écrite. Une étape sans titre qui nomme tous les lots n'en fait pas
 * un si une autre en nomme un plus précis (« Lots A à H, écrire le plan »).
 */
function unitsOf(lots: readonly LotIn[], named: readonly Named[]): Unit[] {
  const sets = named.map(n => ({ title: n.title, letters: [...new Set(n.letters)] })).filter(n => n.letters.length > 0)
  const narrow = sets.some(n => n.letters.length < lots.length)
  const several = sets.filter(n => n.letters.length > 1 && (n.title !== undefined || n.letters.length < lots.length || !narrow))
  const blocks: Unit[] = []
  for (const n of [...several.filter(x => x.title !== undefined), ...several.filter(x => x.title === undefined)]) {
    if (blocks.some(b => b.lots.some(l => n.letters.includes(l.letter)))) continue
    const own = lots.filter(l => n.letters.includes(l.letter))
    if (own.length > 1) blocks.push({ letter: (own[0] as LotIn).letter, name: n.title ?? `${own.length} lots ensemble`, lots: own })
  }
  return lots.flatMap(l => {
    const block = blocks.find(b => b.lots.includes(l))
    return block ? (block.letter === l.letter ? [block] : []) : [{ letter: l.letter, name: l.name, lots: [l] }]
  })
}

const MERGES = /^fusion/iu

/** Toutes les étapes d'une unité sont faites, hors « Fusionner » et ce qui la suit : elle attend sa fusion. */
function isCoded(steps: readonly ChildStep[]): boolean {
  const at = steps.findIndex(s => s.status !== 'completed' && MERGES.test(s.content))
  const work = at < 0 ? steps : steps.slice(0, at)
  return work.length > 0 && work.every(s => s.status === 'completed')
}

/**
 * Ce que montre « Avancement ». Chaque étape vit à un seul endroit, sous le lot qu'elle nomme ou le bloc des lots qu'elle nomme
 * ensemble (RM-887), livré compris (RM-411) ; sans lot nommé, elle suit la dernière qui en nomme un, ou va au premier nommé
 * ensuite. En cours : les lots que mènent des sessions à eux (`runs`), et, tant que la session de la task travaille (`running`),
 * celui où vit son étape en cours ; sans `runs`, sans étape en cours et sans lot nommé, le premier à faire. Codé : ses étapes
 * faites, pas encore coché. Sans lots, ou tous cochés, les étapes se montrent seules. Ni lots ni étapes : rien.
 */
export function avancementOf(o: { lots?: readonly LotIn[]; steps: readonly ChildStep[]; times: readonly string[]; minutes?: readonly (number | undefined)[]; runs?: readonly LotRun[]; running: boolean; closed: boolean; now: number }): Avancement | undefined {
  const lots = o.lots ?? []
  if (lots.length === 0) {
    const steps = o.steps.length > 0 ? stepsView(o.steps, o.times, o.closed, o.now) : undefined
    return steps && { count: steps.count, done: open([]), coded: [], current: [], next: open([]), steps: { ...steps, folded: o.closed, label: 'Voir les étapes' } }
  }
  const working = o.running && !o.closed
  const named = o.steps.map(s => namedOf(s.content, lots))
  const runs = o.closed ? [] : (o.runs ?? []).filter(r => lots.some(l => !l.done && l.letter === r.letter))
  const led = (letter: string) => runs.some(r => r.letter === letter)
  const units = unitsOf(lots, named.map(n => ({ ...n, letters: n.letters.filter(l => n.letters.length === 1 || !led(l)) })))
  const unitOf = (letter: string | undefined) => units.find(u => u.lots.some(l => l.letter === letter))
  const isDone = (u: Unit) => u.lots.every(l => l.done)
  // L'unité de chaque étape ; aucune : celle en cours, plus bas.
  const homes: (Unit | undefined)[] = []
  let last = unitOf(named.find(n => n.letters.length > 0)?.letters[0])
  o.steps.forEach((s, i) => {
    const letters = (named[i] as Named).letters
    if (letters.length > 0) last = unitOf(letters.find(l => !led(l)) ?? letters[0])
    homes.push(letters.length === 0 && last && isDone(last) && s.status !== 'completed' ? undefined : last)
  })
  const own = (u: Unit | undefined) => o.steps.filter((_, i) => homes[i] === u)
  const coded = (u: Unit) => !o.closed && !isDone(u) && isCoded(own(u))
  const doing = o.steps.findIndex(s => s.status === 'in_progress')
  const free = units.filter(u => !isDone(u) && !led(u.letter) && !coded(u))
  const waits = doing >= 0 ? homes[doing] === undefined : !named.some(n => n.letters.length > 0)
  const cur = !working ? undefined : free.find(u => u === homes[doing]) ?? (runs.length === 0 && waits ? free[0] : undefined)
  // Les étapes de chaque unité ; sous '' celles qui n'en ont pas.
  const under = new Map<string, { step: ChildStep; i: number }[]>()
  o.steps.forEach((s, i) => {
    const { letters, text } = named[i] as Named
    const home = homes[i] ?? cur
    // Le texte ne s'abrège que sous les lots exacts qu'il nomme : ailleurs, l'étape garde ses lettres.
    const exact = letters.length === 0 || (home?.lots.length === new Set(letters).size && home.lots.every(l => letters.includes(l.letter)))
    const letter = home?.letter ?? ''
    under.set(letter, [...(under.get(letter) ?? []), { step: { ...s, content: exact ? text : s.content }, i }])
  })
  const viewOf = (letter: string, over: boolean) => {
    const all = under.get(letter) ?? []
    // Une étape qui ne dit que ses lots est déjà la tête de son bloc : seule, elle n'a rien à déplier.
    if (all.every(x => x.step.content === '')) return undefined
    return stepsView(all.map(x => (x.step.content === '' ? { ...x.step, content: (o.steps[x.i] as ChildStep).content } : x.step)), all.map(x => o.times[x.i] ?? ''), over, o.now, !o.running)
  }
  const minutesOf = (letter: string) => (under.get(letter) ?? []).reduce((n, x) => n + (o.minutes?.[x.i] ?? 0), 0)
  const timeOf = (letter: string) => (minutesOf(letter) > 0 ? durationLabel(minutesOf(letter) * 60_000) : '')
  const wordOf = (u: Unit): string | undefined => {
    const n = u.lots.length
    const made = u.lots.filter(l => l.done).length
    if (n === 1) return coded(u) ? 'codé, à fusionner' : undefined
    if (made === n) return 'livrés'
    if (u === cur) return 'en cours'
    if (made > 0) return `${some(made, 'livré', 'livrés')} sur ${n}${coded(u) ? ', à fusionner' : ''}`
    return coded(u) ? 'codés, à fusionner' : 'à faire'
  }
  const extra = (u: Unit) => {
    const word = wordOf(u)
    return { ...(u.lots.length > 1 ? { group: u.lots } : {}), ...(word !== undefined ? { word } : {}) }
  }
  const row = (u: Unit): LotRow => {
    const steps = viewOf(u.letter, isDone(u) || o.closed)
    return { letter: u.letter, name: u.name, time: timeOf(u.letter), ...(steps ? { steps } : {}), ...extra(u) }
  }
  const current = units.flatMap((u): LotNow[] => {
    const lot = u.lots[0] as LotIn
    const run = u.lots.length === 1 ? runs.find(r => r.letter === u.letter) : undefined
    if (run) return [lotRun({ ...run, minutes: [...(run.minutes ?? []), minutesOf(u.letter)] }, lot, lots, o.now)]
    if (u !== cur) return []
    const doingNow = (under.get(u.letter) ?? []).find(x => x.step.status === 'in_progress')?.step.content ?? ''
    return [{ letter: u.letter, name: u.name, time: timeOf(u.letter), step: u.lots.length > 1 ? doingNow : stepOf(doingNow, lot), ...extra(u) }]
  })
  const doneUnits = units.filter(isDone)
  const codedUnits = units.filter(u => u !== cur && !led(u.letter) && coded(u))
  const done = doneUnits.map(row)
  const next = units.filter(u => !isDone(u) && !codedUnits.includes(u) && !current.some(c => c.letter === u.letter)).map(row)
  const n = lots.length
  const made = lots.filter(l => l.done).length
  const waiting = codedUnits.reduce((k, u) => k + u.lots.filter(l => !l.done).length, 0)
  const fold = done.length > (o.closed && next.length === 0 ? 1 : DONE_SHOWN)
  const limit = current.length === 0 ? NEXT_SHOWN.idle : NEXT_SHOWN.running
  const more = next.length - limit
  const alone = working && current.length === 0 ? viewOf('', false) : undefined
  const livres = some(made, 'lot livré', 'lots livrés')
  return {
    count:
      made === n
        ? livres
        : waiting > 0
          ? `${made > 0 ? `${livres}, ${some(waiting, 'codé', 'codés')}` : some(waiting, 'lot codé', 'lots codés')} sur ${n}`
          : made === 0 && current.length === 0
            ? `${some(n, 'lot', 'lots')} à faire`
            : `${livres} sur ${n}`,
    done: fold ? { shown: [], hidden: done, label: made === n ? 'Voir les lots' : livres } : open(done),
    coded: codedUnits.map(row),
    current,
    next: more > 1 ? { shown: next.slice(0, limit), hidden: next.slice(limit), label: `Voir les ${next.slice(limit).reduce((k, r) => k + (r.group?.length ?? 1), 0)} autres` } : open(next),
    ...(alone ? { steps: { ...alone, folded: false, label: 'Voir les étapes' } } : {}),
  }
}
