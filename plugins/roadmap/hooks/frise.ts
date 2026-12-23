// La frise du temps (RM-847, lot D, maquette finale) : un carré par task ouverte, de la couleur de son axe, dans dix
// cases. Elle remplace la rangée de pastilles : elle montre la charge, et un clic ou un glisser la choisit.
//
// Ce fichier n'importe rien : le panneau y prend le dessin, et la zone (`frise-hit.tsx`), chargée dans son propre
// cadre par l'app, y prend la case sous le pointeur.

/** Les dix cases : 0 le retard, 1 aujourd'hui, 2 demain, 3 à 8 les six jours suivants, 9 plus tard et sans date. */
export const WHEN_LAST = 9
/** Le choix de la frise : de la première à la dernière case prise ; la même deux fois pour une seule. */
export type When = readonly [number, number]

export function sameWhen(a: When | undefined, b: When | undefined): boolean {
  return a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1]
}

/** Une valeur reçue (la zone, une vue gardée) n'est un choix que si elle en a la forme. */
export function readWhen(value: unknown): When | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined
  const [a, b] = value as unknown[]
  if (!Number.isInteger(a) || !Number.isInteger(b)) return undefined
  const [lo, hi] = [a as number, b as number]
  return lo >= 0 && lo <= hi && hi <= WHEN_LAST ? [lo, hi] : undefined
}

/** Les pastilles d'avant la frise, dans une vue gardée par l'ancienne version de la même session. */
const OLD_PILLS: Record<string, When> = { late: [0, 0], today: [1, 1], tomorrow: [2, 2], soon: [1, 8] }

/** Le choix de temps d'une vue. */
export function whenOf(view: { attend: string; when?: unknown }): When | undefined {
  return readWhen(view.when) ?? OLD_PILLS[view.attend]
}

/** Étroit : « 60 retard », « +82 » et l'initiale des jours, au lieu de « 60 en retard », « 82 plus tard » et « sam ». */
export function isNarrow(width: number): boolean {
  return width < 440
}

export type FriseMark = {
  /** Sa case de temps (`whenCell`). */
  cell: number
  /** La couleur de son axe. */
  hex: string
  /** Le rang de son axe : une case range ses carrés par axe. */
  rank: number
  /** Sans date : un carré creux, au bout de « plus tard ». */
  undated?: boolean
}
export type FriseInk = { text: string; text2: string; border: string; sel: string }
export type Frise = {
  source: string
  width: number
  height: number
  /** Sa hauteur en lignes de l'app : celle de la zone. */
  lines: number
  /** Le bord droit de chaque case, en part de la largeur : ce que lit la zone. */
  cuts: number[]
  /** La largeur de chaque colonne d'étiquettes et des deux creux, en parts : retard, creux, huit jours, creux, plus tard. */
  parts: number[]
}

/** Une ligne de l'app : la hauteur du dessin en est un multiple, pour que la zone de clic, comptée en lignes, le couvre juste. */
const LINE = 20
/** Les tailles essayées, de la plus basse à la plus dense : rangs, pas des carrés, du plus grand au plus petit. */
const FITS: readonly (readonly [rows: number, steps: readonly number[]])[] = [
  [4, [7.5, 7, 6.5, 6]],
  [5, [6]],
  [6, [8.3, 8, 7.5, 7]],
  [7, [7.1, 6.5, 6]],
  [8, [6.2, 5.5]],
  [10, [5]],
]

/**
 * Le dessin, étiquettes comprises : leur place est vide, la zone les écrit. Un seul tracé par axe et par ton : le poids
 * suit le nombre d'axes, presque pas celui des tasks. Rien n'est peint derrière. Un peu plus large que sa place, l'app
 * le réduit sans le déformer, calé en bas, et les parts tombent encore juste.
 */
export function friseSvg(marks: readonly FriseMark[], when: When | undefined, width: number, ink: FriseInk): Frise {
  const counts = Array.from({ length: WHEN_LAST + 1 }, () => 0)
  for (const m of marks) counts[m.cell] = (counts[m.cell] ?? 0) + 1
  const late = counts[0] ?? 0
  const later = counts[WHEN_LAST] ?? 0
  const busiest = Math.max(...counts.slice(1, WHEN_LAST))
  const narrow = isNarrow(width)
  const gap = narrow ? 8 : 14
  const dayMin = narrow ? 24 : 30
  // « auj. » est plus large qu'une initiale : en étroit, sa colonne prend un peu plus.
  const wider = narrow ? 6 : 0
  // La place des étiquettes des deux tas (« ● 60 retard », « 82 plus tard »), un dixième de plus : l'app peut réduire le dessin.
  const digits = (n: number) => 6.7 * String(n).length
  const lateMin = 1.12 * ((narrow ? 50 : 65) + digits(late))
  const laterMin = 1.12 * ((narrow ? 8 : 56) + digits(later))
  const pile = (cols: number, step: number, least: number) => Math.max(cols * step, least)
  const taken = (lateCols: number, laterCols: number, step: number) => pile(lateCols, step, lateMin) + pile(laterCols, step, laterMin) + 2 * gap + 8 * dayMin + wider
  const sizes = FITS.flatMap(([r, steps]) => steps.map(s => [r, s] as const))
  const piles = sizes.filter(([r, s]) => taken(Math.ceil(late / r), Math.ceil(later / r), s) <= width)
  // La première taille où les tas tiennent, le jour le plus plein aussi ; à défaut les tas seuls ; au pire, la plus dense.
  const [rows, step] = piles.find(([r, s]) => Math.floor(dayMin / s) * r >= busiest) ?? piles[0] ?? [10, 5]
  // Un tas qui ne tient plus se coupe : son nombre, écrit dessous, reste juste.
  let lateCols = Math.ceil(late / rows)
  let laterCols = Math.ceil(later / rows)
  const lateCuts = () => lateCols * step > lateMin
  const laterCuts = () => laterCols * step > laterMin
  while (taken(lateCols, laterCols, step) > width && (lateCuts() || laterCuts())) {
    if (laterCuts() && (laterCols >= lateCols || !lateCuts())) laterCols--
    else lateCols--
  }
  const lateW = pile(lateCols, step, lateMin)
  const laterW = pile(laterCols, step, laterMin)
  const dayW = (width - lateW - laterW - 2 * gap - wider) / 8
  const cells: [x: number, w: number][] = [
    [0, lateW],
    ...Array.from({ length: 8 }, (_, i): [number, number] => (i === 0 ? [lateW + gap, dayW + wider] : [lateW + gap + wider + i * dayW, dayW])),
    [width - laterW, laterW],
  ]
  // Les carrés tiennent dans deux lignes ou trois, l'étiquette dans la dernière.
  const lines = rows * step <= 30.5 ? 3 : 4
  const height = lines * LINE
  const floor = height - LINE - 4
  const side = step - (step > 7 ? 2 : 1.4)
  const round = (v: number) => +v.toFixed(1)
  const paths = new Map<string, string>()
  let extra = ''
  cells.forEach(([x, w], cell) => {
    const mine = marks.filter(m => m.cell === cell).sort((a, b) => Number(a.undated ?? false) - Number(b.undated ?? false) || a.rank - b.rank)
    const isPile = cell === 0 || cell === WHEN_LAST
    const cols = cell === 0 ? lateCols : cell === WHEN_LAST ? laterCols : Math.max(1, Math.floor(w / step))
    const room = cols * rows
    const over = !isPile && mine.length > room ? mine.length - room + 1 : 0
    const shown = mine.slice(0, over ? room - 1 : room)
    const used = Math.ceil(shown.length / rows)
    const x0 = isPile ? x : x + (w - used * step + (step - side)) / 2
    // Sous un choix, le reste pâlit ; sans choix, le retard et la suite pèsent un peu moins que les jours.
    const tone = when ? (cell >= when[0] && cell <= when[1] ? 1 : 0.2) : cell === 0 ? 0.55 : cell === WHEN_LAST ? 0.8 : 1
    shown.forEach((m, i) => {
      const key = `${m.hex}|${tone}|${m.undated ? 1 : 0}`
      const at = `M${round(x0 + Math.floor(i / rows) * step + 1)} ${round(floor - ((i % rows) + 1) * step + (step - side) + 1)}`
      const in2 = round(side - 2)
      paths.set(key, `${paths.get(key) ?? ''}${at}h${in2}v${in2}h-${in2}z`)
    })
    if (over) extra += `<text x="${round(x + w / 2)}" y="${round(floor - rows * step + 4)}" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-size="11" font-weight="600" fill="${ink.text2}">+${over}</text>`
  })
  const base = floor + 3.5
  // Le trait d'aujourd'hui, entre le retard et les jours, juste au-dessus des carrés.
  const top = round(Math.max(3, floor - rows * step - 3))
  const now = round((cells[1] as [number, number])[0] - gap / 2)
  const picked = when ? [cells[when[0]] as [number, number], cells[when[1]] as [number, number]] : undefined
  const veil = picked
    ? `<rect x="${round(Math.max(0, picked[0]![0] - 2))}" y="0" width="${round(Math.min(width, picked[1]![0] + picked[1]![1] + 2) - Math.max(0, picked[0]![0] - 2))}" height="${height}" rx="6" fill="${ink.sel}"/>`
    : ''
  const squares = [...paths]
    .map(([key, d]) => {
      const [hex, tone, hollow] = key.split('|')
      // Le contour, de la même couleur, arrondit les coins : un tracé, pas un rectangle par task.
      return `<path d="${d}" fill="${hollow === '1' ? 'none' : hex}" stroke="${hex}" stroke-width="${hollow === '1' ? 1.2 : 2}" stroke-linejoin="round" opacity="${tone}"/>`
    })
    .join('')
  const axis = `<path d="M0 ${base}H${round(lateW)}M${round((cells[1] as [number, number])[0])} ${base}H${width}" stroke="${ink.border}" fill="none"/><path d="M${now} ${top}V${base}" stroke="${ink.text2}" fill="none"/><circle cx="${now}" cy="${top}" r="2.5" fill="${ink.text2}"/>`
  const part = (v: number) => +(v / width).toFixed(4)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMax meet">${veil}${squares}${axis}${extra}</svg>`,
    width,
    height,
    lines,
    cuts: [part(now), ...cells.slice(2, 9).map(c => part(c[0])), part((cells[WHEN_LAST] as [number, number])[0] - gap / 2), 1],
    parts: [lateW, gap, dayW + wider, ...Array.from({ length: 7 }, () => dayW), gap, laterW].map(part),
  }
}

/** La case sous une abscisse, en part de la largeur ; la dernière au-delà du dernier bord. */
export function caseAt(cuts: readonly number[], at: number): number {
  const i = cuts.findIndex(cut => at < cut)
  return i < 0 ? cuts.length - 1 : i
}
