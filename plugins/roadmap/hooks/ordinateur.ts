import { durationLabel, queueCommand, toneOf, type HeavyEntry, type HeavyQueue } from './parse'

// L'écran « Ordinateur » (RM-874, maquette finale docs/plans/feat-file-d-attente-repensee/maquette-finale.html, validée
// par BBR le 2026-12-24) : ce qui occupe le Mac, en groupes. Fonctions pures : `socle.tsx` lit le Mac, `controle.tsx` dessine.
// Une seule règle : une couleur, un groupe ; la barre et la liste ont les mêmes groupes, dans le même ordre.

/** Un programme du Mac : sa mémoire en octets, son processeur en % d'un cœur. */
export type Proc = { pid: number; ppid: number; rss: number; cpu: number; name: string }
/** Un relevé du Mac : `cpu` en % de tous les cœurs, la mémoire en octets. */
export type Machine = { procs: Proc[]; cores: number; total: number; used: number; cpu: number }

/**
 * Le relevé, lu de `ps -Ao pid=,ppid=,rss=,pcpu=,comm=`, `vm_stat` et `sysctl -n hw.ncpu hw.memsize`. La mémoire prise est la
 * réservée, l'anonyme et la compressée, comme le Moniteur d'activité. Une des trois sorties illisible : rien.
 */
export function parseMachine(ps: string, vm: string, sys: string): Machine | undefined {
  const [cores, total] = sys.trim().split(/\s+/).map(Number)
  const page = Number(/page size of (\d+) bytes/.exec(vm)?.[1])
  const pages = ['Pages wired down', 'Anonymous pages', 'Pages occupied by compressor'].map(name => Number(new RegExp(`${name}:\\s+(\\d+)`).exec(vm)?.[1]))
  const procs = ps.split('\n').flatMap(line => {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.,]+)(?:\s+(.*\S))?/.exec(line)
    return m ? [{ pid: Number(m[1]), ppid: Number(m[2]), rss: Number(m[3]) * 1024, cpu: Number(m[4].replace(',', '.')), name: (m[5] ?? '').split('/').pop() ?? '' }] : []
  })
  if (procs.length === 0 || !(cores > 0) || !(total > 0) || !(page > 0) || pages.some(n => !Number.isFinite(n))) return undefined
  const used = Math.min(total, pages.reduce((a, n) => a + n, 0) * page)
  return { procs, cores, total, used, cpu: Math.min(100, procs.reduce((a, p) => a + p.cpu, 0) / cores) }
}

/**
 * Le programme de cette session, que la liste de l'app ne donne pas : le parent du `ps` qui a fait ce relevé. Un `ps` lancé
 * par une autre session ne compte pas ; deux candidats : rien, plutôt que le programme d'une autre.
 */
export function ownPid(m: Machine, others: ReadonlySet<number>): number | undefined {
  const names = new Map(m.procs.map(p => [p.pid, p.name]))
  const found = new Set(m.procs.filter(p => p.name === 'ps' && !others.has(p.ppid) && /claude/i.test(names.get(p.ppid) ?? '')).map(p => p.ppid))
  return found.size === 1 ? [...found][0] : undefined
}

export type Level = 'lourd' | 'moyen' | 'léger'
export const LEVELS: readonly Level[] = ['lourd', 'moyen', 'léger']

/** Le mot d'un poids : la plus grande part du Mac, mémoire ou processeur, en %. */
export function levelOf(weight: number): Level {
  return weight >= 8 ? 'lourd' : weight >= 3 ? 'moyen' : 'léger'
}

/** Une session ouverte : `short`, son nom court (« RM-867 », « Gardien ») ; `pid`, son programme. */
export type OpenSession = { sessionId: string; title: string; short?: string; project: string; pid?: number; running: boolean }
/** Ce qui occupe le Mac : un test, une session au travail, une au repos, ou les sessions au repos d'un projet (`members`). */
export type Work = { key: string; kind: 'test' | 'run' | 'rest' | 'resting'; title: string; short?: string; sub: string; project: string; weight: number; level?: Level; count: number; opener?: string; members?: string[] }
export type Waiting = { key: string; title: string; sub: string; project: string; opener?: string }
export type Occupancy = { measured: boolean; works: Work[]; waiting: Waiting[]; rest: number }

/** Le nom d'un test, en mots ; une commande inconnue reste telle quelle, coupée. */
export function testName(label: string): string {
  const command = queueCommand(label)
  if (/release$/.test(command)) return 'Publication du plugin'
  if (/^(un test|plugin test|rejouer_delais\.py)$/.test(command)) return 'Test du plugin'
  if (/^release\.py/.test(command)) return 'Contrôles du plugin'
  if (/^xcodebuild/.test(command)) return "Test de l'app iPhone"
  if (/build$/.test(command)) return "Construction de l'application"
  if (/typecheck$|^tsc$/.test(command)) return 'Contrôle des types'
  if (/^(npm|pnpm|yarn|swift|playwright) test$|^(vitest|jest|test\.sh)$/.test(command)) return `Tests (${command})`
  return command
}

/**
 * Tout ce qui occupe le Mac. Un test est l'enfant du programme de la session qui l'a lancé : ses programmes comptent dans
 * le test et sont retirés de la session. Le reste du Mac est tout programme d'aucune session ni d'aucun test.
 */
export function occupancy(o: { sessions: readonly OpenSession[]; queue?: HeavyQueue; machine?: Machine; now: number }): Occupancy {
  const m = o.machine
  const byPid = new Map((m?.procs ?? []).map(p => [p.pid, p]))
  const children = new Map<number, Proc[]>()
  for (const p of m?.procs ?? []) children.set(p.ppid, [...(children.get(p.ppid) ?? []), p])
  const taken = new Set<number>()
  // Le poids de `root` et de ses descendants pas encore comptés ailleurs.
  const weigh = (root: number | undefined): number => {
    if (!m || root === undefined) return 0
    let [rss, cpu] = [0, 0]
    const stack = [byPid.get(root)]
    while (stack.length > 0) {
      const p = stack.pop()
      if (!p || taken.has(p.pid)) continue
      taken.add(p.pid)
      rss += p.rss
      cpu += p.cpu
      stack.push(...(children.get(p.pid) ?? []))
    }
    return Math.max((rss * 100) / m.total, cpu / m.cores)
  }
  const level = (weight: number) => (m ? { level: levelOf(weight) } : {})
  // La session qui a lancé ce test : la première dont le programme est un ancêtre du sien.
  const openerOf = (pid: number): OpenSession | undefined => {
    const seen = new Set<number>()
    for (let at = byPid.get(pid); at && !seen.has(at.pid); at = byPid.get(at.ppid)) {
      seen.add(at.pid)
      const found = o.sessions.find(s => s.pid === at!.pid)
      if (found) return found
    }
    return undefined
  }
  const since = (s: number) => `depuis ${durationLabel(o.now - s * 1000)}`
  const works: Work[] = []
  const waiting: Waiting[] = []
  const wait = (e: HeavyEntry, text: string) => {
    const opener = openerOf(e.pid)
    waiting.push({ key: `test:${e.pid}`, title: testName(e.label), sub: `${opener?.short ? `${opener.short}, ` : ''}${text}`, project: opener?.project ?? e.project, ...(opener ? { opener: opener.sessionId } : {}) })
  }
  // Les tests d'abord : leurs programmes ne comptent plus dans la session qui les a lancés.
  for (const t of o.queue?.owners ?? []) {
    if (t.load) {
      wait(t, `attend que le Mac se calme ${since(t.load.since)}`)
      continue
    }
    const opener = openerOf(t.pid)
    const weight = weigh(t.pid)
    works.push({ key: `test:${t.pid}`, kind: 'test', title: testName(t.label), sub: `test, ${since(t.run)}`, project: opener?.project ?? t.project, weight, ...level(weight), count: 1, ...(opener ? { opener: opener.sessionId } : {}) })
  }
  for (const w of o.queue?.waiting ?? []) wait(w, `attend ${since(w.since)}`)
  for (const s of o.sessions) {
    const weight = weigh(s.pid)
    works.push({ key: s.sessionId, kind: s.running ? 'run' : 'rest', title: s.title, ...(s.short ? { short: s.short } : {}), sub: s.running ? 'session au travail' : 'session au repos', project: s.project, weight, ...level(weight), count: 1, opener: s.sessionId })
  }
  const left = (m?.procs ?? []).filter(p => !taken.has(p.pid))
  const rest = m ? Math.max((left.reduce((a, p) => a + p.rss, 0) * 100) / m.total, left.reduce((a, p) => a + p.cpu, 0) / m.cores) : 0
  return { measured: m !== undefined, works, waiting, rest }
}

/** Le nombre de relevés dont l'écran montre la moyenne : un chiffre seul saute d'un relevé à l'autre. */
const SAMPLES = 5

/** La moyenne des derniers relevés de chaque clé ; une clé absente du dernier relevé s'oublie. */
export function smoother(): { push: (sample: ReadonlyMap<string, number>) => void; mean: (key: string) => number | undefined } {
  const kept = new Map<string, number[]>()
  return {
    push: sample => {
      for (const key of [...kept.keys()]) if (!sample.has(key)) kept.delete(key)
      for (const [key, value] of sample) kept.set(key, [...(kept.get(key) ?? []), value].slice(-SAMPLES))
    },
    mean: key => {
      const values = kept.get(key)
      return values ? values.reduce((a, v) => a + v, 0) / values.length : undefined
    },
  }
}

/**
 * Les sessions légères au repos d'un même projet en une ligne, à partir de deux ; les autres travaux d'abord, du plus lourd
 * au plus léger. `spread` : les projets dont la ligne est dépliée (« Voir les N sessions »).
 */
export function restingGroups(works: readonly Work[], spread: ReadonlySet<string> = new Set()): Work[] {
  const quiet = (w: Work) => w.kind === 'rest' && (w.level === undefined || w.level === 'léger')
  const heavyFirst = (a: Work, b: Work) => b.weight - a.weight
  const out = works.filter(w => !quiet(w)).sort(heavyFirst)
  const byProject = new Map<string, Work[]>()
  for (const w of works.filter(quiet)) byProject.set(w.project, [...(byProject.get(w.project) ?? []), w])
  for (const [project, group] of byProject) {
    if (group.length < 2 || spread.has(project)) out.push(...group.sort(heavyFirst))
    else out.push({ key: `resting:${project}`, kind: 'resting', title: `${group.length} sessions au repos`, sub: group.map(w => w.short ?? w.title).join(', '), project, weight: group.reduce((a, w) => a + w.weight, 0), ...(group[0].level ? { level: group[0].level } : {}), count: group.length, members: group.map(w => w.key) })
  }
  return out
}

export type WorkGroup = { key: string; works: Work[]; count: number; share: number }

/**
 * Les groupes de la barre et de la liste, dans le même ordre : par poids (lourd, moyen, léger), ou par projet, le plus
 * gros d'abord. Les parts se partagent la mémoire prise (`used`, en %) selon les poids, le reste du Mac compris.
 */
export function groupWork(works: readonly Work[], rest: number, by: 'weight' | 'project', used: number): { groups: WorkGroup[]; rest: number; free: number } {
  const total = works.reduce((a, w) => a + w.weight, 0) + rest
  const share = (weight: number) => (total > 0 ? (weight / total) * used : 0)
  const keys = by === 'weight' ? LEVELS : [...new Set(works.map(w => w.project))]
  const groups = keys.flatMap(key => {
    const own = works.filter(w => (by === 'weight' ? (w.level ?? 'léger') : w.project) === key)
    return own.length === 0 ? [] : [{ key, works: own, count: own.reduce((a, w) => a + w.count, 0), share: share(own.reduce((a, w) => a + w.weight, 0)) }]
  })
  if (by === 'project') groups.sort((a, b) => b.share - a.share)
  return { groups, rest: total > 0 ? share(rest) : used, free: 100 - used }
}

/** La couleur d'axe de chaque projet : celle de son nom, la suivante libre quand un autre l'a déjà. Huit projets au plus sans doublon. */
export function projectTones(projects: readonly string[]): Map<string, number> {
  const out = new Map<string, number>()
  const used = new Set<number>()
  for (const project of [...new Set(projects)].sort()) {
    let tone = toneOf(project)
    for (let i = 0; i < 8 && used.has(tone); i++) tone = (tone + 1) % 8
    used.add(tone)
    out.set(project, tone)
  }
  return out
}

export type Verdict = 'plein' | 'de la place' | 'libre'

/**
 * Le mot de l'état du Mac. Plein : 92 % de mémoire ou 85 % de processeur ; une fois plein, il ne se quitte que sous 90 %
 * et sous 75 %, pour ne pas clignoter près d'un seuil (`previous`, le dernier mot partagé). Libre : rien ne tourne,
 * aucune session au travail ni test (`busy`), des sessions au repos ou pas.
 */
export function verdictOf(o: { memory: number; cpu: number; busy: number }, previous?: Verdict): Verdict {
  if (o.memory >= 92 || o.cpu >= 85 || (previous === 'plein' && (o.memory >= 90 || o.cpu >= 75))) return 'plein'
  return o.busy === 0 ? 'libre' : 'de la place'
}

/** Ce qui tourne : les tests et les sessions au travail. */
export const busyCount = (works: readonly { kind: string }[]): number => works.filter(w => w.kind === 'test' || w.kind === 'run').length

/** Le verdict partagé par les sessions, tel que le garde le store : quand il a été lu (ou réservé), et le mot ; relevé illisible : pas de mot. */
export type ComputerReading = { at: number; verdict?: Verdict }

/** Au-delà, le verdict gardé se relit. */
const READING_MS = 60_000

/** Périmé : plus de 60 s, ou horodaté dans le futur. */
export const readingStale = (at: number, now: number): boolean => now - at > READING_MS || at > now

/** La valeur du store, relue ; illisible : rien. */
export function computerReading(value: unknown): ComputerReading | undefined {
  const { at, verdict } = (value ?? {}) as { at?: unknown; verdict?: unknown }
  if (typeof at !== 'number') return undefined
  return verdict === 'plein' || verdict === 'de la place' || verdict === 'libre' ? { at, verdict } : { at }
}

/** Ce que fait un clic sur l'accès à l'écran : le fermer s'il est montré, sinon l'ouvrir (ouvert derrière un autre : le ramener devant). */
export const paneToggle = (panes: readonly { id: string; isShown?: boolean }[], id: string): 'open' | 'close' =>
  panes.some(p => p.id === id && p.isShown !== false) ? 'close' : 'open'

/** La phrase sous le titre : ce qui tourne de gros, puis ce qui attend. */
export function sentenceOf(o: { heavy: number; tests: number; open: number; waitingTests: number; waitingTasks: number }): string {
  const n = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`
  const what = [...(o.waitingTests > 0 ? [n(o.waitingTests, 'test', 'tests')] : []), ...(o.waitingTasks > 0 ? [n(o.waitingTasks, 'task', 'tasks')] : [])]
  const waits = what.length > 0 ? `, ${what.join(' et ')} ${o.waitingTests + o.waitingTasks > 1 ? 'attendent' : 'attend'}` : ''
  const now = o.heavy > 0 ? n(o.heavy, 'gros travail tourne', 'gros travaux tournent') : o.tests > 0 ? n(o.tests, 'test tourne', 'tests tournent') : o.open === 0 ? 'Aucune session, aucun test' : 'Aucun test ne tourne'
  return `${now}${waits}.`
}

/** Les largeurs des zones de clic de la barre, en % entiers : 1 au moins chacune, 100 au plus ensemble (la plus large cède). */
export function barWidths(shares: readonly number[]): number[] {
  const widths = shares.map(share => Math.max(1, Math.round(share)))
  for (let over = widths.reduce((a, w) => a + w, 0) - 100; over > 0; over--) widths[widths.indexOf(Math.max(...widths))]--
  return widths
}

export const shareLabel = (share: number): string => (share < 1 ? '<1 %' : `${Math.round(share)} %`)
