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

/**
 * Étroit : « 60 retard », « +82 » et l'initiale des jours, au lieu de « 60 en retard », « 82 plus tard » et « sam ».
 * `shrink` : ce que l'app fait d'une unité du dessin, en px ; le seuil est sur la place vue (RM-864). */
export function isNarrow(width: number, shrink = 0.87): boolean {
  return width * shrink < 435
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
/** Le pied que la case choisie ajoute sous les étiquettes, en px de l'app (RM-864). */
export const CASE_FOOT = 4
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
 * `shrink`, cette réduction, divise toute mesure voulue en px, pour que 8 px restent 8 px (RM-864).
 */
export function friseSvg(marks: readonly FriseMark[], when: When | undefined, width: number, ink: FriseInk, shrink = 0.87): Frise {
  const counts = Array.from({ length: WHEN_LAST + 1 }, () => 0)
  for (const m of marks) counts[m.cell] = (counts[m.cell] ?? 0) + 1
  const late = counts[0] ?? 0
  const later = counts[WHEN_LAST] ?? 0
  const busiest = Math.max(...counts.slice(1, WHEN_LAST))
  const narrow = isNarrow(width, shrink)
  /** Des px de l'app en unités du dessin. */
  const px = (v: number) => v / shrink
  // La marge d'un tas, de chaque côté : ses carrés et son texte ne touchent pas le bord de sa case (RM-864).
  const pad = px(8)
  const gap = px(narrow ? 10 : 18)
  const dayMin = px(narrow ? 21 : 26)
  // « auj. » est plus large qu'une initiale : en étroit, sa colonne prend un peu plus, et jamais moins de 27 px.
  const todayMore = px(narrow ? 5 : 0)
  const todayMin = narrow ? Math.max(dayMin + todayMore, px(27)) : dayMin
  // La place des étiquettes des deux tas (« ● 60 retard », « 82 plus tard ») ; les 13 px sont le point et son écart.
  const digits = (n: number) => 7.5 * String(n).length
  const lateMin = 2 * pad + px(13 + (narrow ? 38 : 55) + digits(late))
  const laterMin = 2 * pad + px((narrow ? 8 : 55) + digits(later))
  const pile = (cols: number, step: number, least: number) => Math.max(cols * step + 2 * pad, least)
  const taken = (lateCols: number, laterCols: number, step: number) => pile(lateCols, step, lateMin) + pile(laterCols, step, laterMin) + 2 * gap + 7 * dayMin + todayMin
  // Quand les seuls minimums dépassent la largeur, les jours rétrécissent : les tas ne passent pas pour autant au plus dense.
  const room = Math.max(width, taken(0, 0, 0))
  const sizes = FITS.flatMap(([r, steps]) => steps.map(s => [r, s] as const))
  const piles = sizes.filter(([r, s]) => taken(Math.ceil(late / r), Math.ceil(later / r), s) <= room)
  // La première taille où les tas tiennent, le jour le plus plein aussi ; à défaut les tas seuls ; au pire, la plus dense.
  const [rows, step] = piles.find(([r, s]) => Math.floor(dayMin / s) * r >= busiest) ?? piles[0] ?? [10, 5]
  // Un tas qui ne tient plus se coupe : son nombre, écrit dessous, reste juste.
  let lateCols = Math.ceil(late / rows)
  let laterCols = Math.ceil(later / rows)
  const lateCuts = () => lateCols * step + 2 * pad > lateMin
  const laterCuts = () => laterCols * step + 2 * pad > laterMin
  while (taken(lateCols, laterCols, step) > room && (lateCuts() || laterCuts())) {
    if (laterCuts() && (laterCols >= lateCols || !lateCuts())) laterCols--
    else lateCols--
  }
  const lateW = pile(lateCols, step, lateMin)
  const laterW = pile(laterCols, step, laterMin)
  const days = width - lateW - laterW - 2 * gap
  const even = (days - todayMore) / 8
  const todayW = Math.max(even + todayMore, todayMin)
  const dayW = (days - todayW) / 7
  const cells: [x: number, w: number][] = [
    [0, lateW],
    [lateW + gap, todayW],
    ...Array.from({ length: 7 }, (_, i): [number, number] => [lateW + gap + todayW + i * dayW, dayW]),
    [width - laterW, laterW],
  ]
  // Les carrés tiennent dans deux lignes ou trois, l'étiquette dans la dernière.
  const lines = rows * step <= 30.5 ? 3 : 4
  const floor = lines * LINE - LINE - 4
  // Le dessin s'allonge au pied seulement : les lignes et le sol des carrés ne bougent pas.
  const boxH = +(lines * LINE + px(CASE_FOOT)).toFixed(4)
  const side = step - (step > 7 ? 2 : 1.4)
  const round = (v: number) => +v.toFixed(1)
  const paths = new Map<string, string>()
  let extra = ''
  cells.forEach(([x, w], cell) => {
    const mine = marks.filter(m => m.cell === cell).sort((a, b) => Number(a.undated ?? false) - Number(b.undated ?? false) || a.rank - b.rank)
    const isPile = cell === 0 || cell === WHEN_LAST
    const cols = cell === 0 ? lateCols : cell === WHEN_LAST ? laterCols : Math.max(1, Math.floor(w / step))
    const holds = cols * rows
    const over = !isPile && mine.length > holds ? mine.length - holds + 1 : 0
    const shown = mine.slice(0, over ? holds - 1 : holds)
    const used = Math.ceil(shown.length / rows)
    const x0 = isPile ? x + pad : x + (w - used * step + (step - side)) / 2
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
    ? `<rect x="${round(picked[0]![0])}" y="0" width="${round(picked[1]![0] + picked[1]![1] - picked[0]![0])}" height="${boxH}" rx="6" fill="${ink.sel}"/>`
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
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${boxH}" viewBox="0 0 ${width} ${boxH}" preserveAspectRatio="xMidYMax meet">${veil}${squares}${axis}${extra}</svg>`,
    width,
    height: lines * LINE + CASE_FOOT,
    lines,
    cuts: [part(now), ...cells.slice(2, 9).map(c => part(c[0])), part((cells[WHEN_LAST] as [number, number])[0] - gap / 2), 1],
    parts: [lateW, gap, todayW, ...Array.from({ length: 7 }, () => dayW), gap, laterW].map(part),
  }
}

/** La case sous une abscisse, en part de la largeur ; la dernière au-delà du dernier bord. */
export function caseAt(cuts: readonly number[], at: number): number {
  const i = cuts.findIndex(cut => at < cut)
  return i < 0 ? cuts.length - 1 : i
}
