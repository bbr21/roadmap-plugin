// Les couleurs et les dessins du panneau, en SVG pour l'app de bureau (le terminal garde des glyphes).
// Un bouton impose sa couleur de texte : tout ce qui porte une couleur se dessine hors des boutons.
// Couleurs et mesures : tokens.ts (#108) ; dessins du handoff de design (README « Icônes »). Un SVG
// dessiné en image ne connaît pas `currentColor`, d'où la couleur passée à chaque dessin.

import { activityCount, type ActivityMode } from './parse'
import type { Pass } from './parse'
import type { BandGlyph, ContextView, DurationKind, GaugeKind, SisterState, StepSegment, TodoIcon } from './parse'
import { FONT, MIX, PALETTES, veiled, RADIUS, SIZE, STROKE, TEXT, type Palette, type ThemeName } from './tokens'

// Les palettes et les traits sont des tokens du design system (#108) ; on les sert aussi d'ici.
export { PALETTES, veiled, STROKE, type Palette, type ThemeName }

/** Les couleurs d'axe en couleurs du thème, pour le terminal, dans le même ordre. */
export const AXIS_THEME = ['suggestion', 'claude', 'success', 'warning', 'permission', 'ide', 'merged', 'planMode']

/**
 * Le thème du panneau : le réglage du plugin s'il en impose un (`sombre`, `clair`), sinon le thème
 * de Claude Code (`dark`, `light`, `dark-daltonized`, `light-ansi`…). Un thème qui ne dit ni clair
 * ni sombre (« auto », absent, illisible) donne le sombre.
 */
export function resolveTheme(choice: string, configured: unknown, app?: ThemeName): ThemeName {
  if (choice === 'sombre') return 'dark'
  if (choice === 'clair') return 'light'
  // L'apparence de l'app de bureau d'abord (#417) : le thème de Claude Code reste souvent « auto »,
  // qui ne dit rien de l'app.
  if (app) return app
  if (typeof configured === 'string' && configured.toLowerCase().includes('light')) return 'light'
  return 'dark'
}

/**
 * L'apparence de l'app de bureau (#417), d'après son réglage `userThemeMode` (`light`, `dark`, ou
 * l'app qui suit le Mac) et l'apparence du Mac ; undefined quand rien ne la dit.
 */
export function appAppearance(mode: string | undefined, mac: ThemeName | undefined): ThemeName | undefined {
  const m = (mode ?? '').trim().toLowerCase()
  if (!m) return undefined
  if (m.includes('light')) return 'light'
  if (m.includes('dark')) return 'dark'
  return mac
}

/** La couleur d'un axe, par son rang dans l'ordre de déclaration. */
export function axisColor(palette: Palette, index: number): string {
  return palette.axes[(index < 0 ? 0 : index) % palette.axes.length] ?? palette.done
}

/** Rouge, vert, bleu (0 à 255) et opacité (0 à 1) d'un `#RRGGBB` ou d'un `#RRGGBBAA`. */
function channels(hex: string): [r: number, g: number, b: number, a: number] {
  const h = hex.replace('#', '')
  const at = (i: number) => Number.parseInt(h.slice(i, i + 2), 16)
  return [at(0), at(2), at(4), h.length < 8 ? 1 : at(6) / 255]
}

const hexByte = (n: number) => Math.round(n).toString(16).padStart(2, '0')

/**
 * `hex` à `ratio` sur `under` : la couleur obtenue, en hex. Un dessous transparent (`palette.clear` d'une palette en
 * voile, RM-847) laisse le résultat translucide, en `#RRGGBBAA`.
 */
export function mixOver(hex: string, under: string, ratio: number): string {
  const [r, g, b, a] = channels(hex)
  const [ur, ug, ub, ua] = channels(under)
  const top = a * ratio
  const bottom = ua * (1 - ratio)
  const alpha = top + bottom
  const mix = (c: number, u: number) => hexByte(alpha === 0 ? c : (c * top + u * bottom) / alpha)
  return `#${mix(r, ur)}${mix(g, ug)}${mix(b, ub)}${alpha > 0.999 ? '' : hexByte(alpha * 255)}`.toUpperCase()
}

/** Le fond de la pastille d'axe du détail. */
export function axisTint(palette: Palette, hex: string): string {
  return mixOver(hex, palette.clear, palette.axisTintRatio)
}

// --- Dessins ---------------------------------------------------------------------------------

/**
 * Même entrée, même dessin : un dessin se calcule une fois par jeu d'arguments, puis vient de la
 * mémoire (un panneau redessiné à chaque clic en demande des centaines, presque toujours les mêmes).
 */
export function memo<A extends unknown[], R>(fn: (...args: A) => R, max = 4000): (...args: A) => R {
  const cache = new Map<string, R>()
  return (...args: A): R => {
    const key = JSON.stringify(args)
    const hit = cache.get(key)
    if (hit !== undefined) return hit
    const out = fn(...args)
    if (cache.size >= max) cache.clear()
    cache.set(key, out)
    return out
  }
}

/**
 * Une icône posée au milieu d'une case de `height` px de haut : elle fixe seule la hauteur de sa
 * ligne, sans cale à côté (un Svg de moins par ligne de légende et par en-tête de section).
 */
export const rowMark = memo(function rowMark(source: string, size: number = 16, height: number = 24): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" viewBox="0 0 ${size} ${height}">${source.replace('<svg ', `<svg y="${(height - size) / 2}" `)}</svg>`
})

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function svg(size: number, viewBox: number, body: string, title?: string): string {
  const label = title === undefined ? '' : `<title>${escapeXml(title)}</title>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewBox} ${viewBox}">${label}${body}</svg>`
}

/** Une icône de trait en viewBox 24, aux bouts ronds. */
function line(hex: string, size: number, width: number, body: string, title?: string): string {
  return svg(
    size,
    24,
    `<g fill="none" stroke="${hex}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`,
    title,
  )
}


export function clockIcon(hex: string, size = 12, width: number = STROKE.pill): string {
  return line(hex, size, width, '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/>')
}

// Les lignes de « À traiter » (#115, maquette C, version « colorée au trait ») et la roue des
// réglages : des icônes de trait, comme l'horloge, dans la couleur de leur ligne.

/** Ma journée : un soleil. */
export function sunIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>')
}

/** Demain (#268) : le soleil de Ma journée qui se lève sur l'horizon. */
export function sunriseIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 10V3M8 6l4-3 4 3M4.22 10.22l1.42 1.42M2 18h2M20 18h2M18.36 11.64l1.42-1.42M22 22H2"/>')
}

/** Cette semaine : un calendrier. */
export function calendarIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>')
}

/** À relancer : une cloche. */
export function bellIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>')
}

/** Retours, au trait : une bulle de parole. */
export function bubbleLineIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>')
}

/** Trois lignes à puces : le filtre « Toutes » (#160). */
export function listLineIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13"/>')
}

/** La roue des réglages, en haut à droite du panneau. */
export function gearIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(
    hex,
    size,
    width,
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  )
}

export function personIcon(hex: string, size = 12, width: number = STROKE.pill): string {
  return line(hex, size, width, '<circle cx="12" cy="8" r="3.75"/><path d="M4.75 20c1.2-3.6 4-5.5 7.25-5.5s6.05 1.9 7.25 5.5"/>')
}

/** L'icône d'une ligne de « À traiter » (#115), 16 px au trait, dans la couleur de la ligne : le panneau et le design system. */
export function todoIcon(icon: TodoIcon, hex: string): string {
  switch (icon) {
    case 'sun':
      return sunIcon(hex)
    case 'sunrise':
      return sunriseIcon(hex)
    case 'clock':
      return clockIcon(hex, 16, STROKE.base)
    case 'calendar':
      return calendarIcon(hex)
    case 'bell':
      return bellIcon(hex)
    case 'spin':
      return spinnerIcon(hex, 16, undefined, true)
    case 'bubble':
      return bubbleLineIcon(hex)
    case 'list':
      return listLineIcon(hex)
  }
}

/**
 * La marque Roadmap (#127) : trois voies de longueur décroissante aux couleurs des trois premiers axes,
 * celles de la barre du panneau, dans un carré arrondi au fond des boutons.
 */
export function brandMarkIcon(palette: Palette, size = 20): string {
  const lane = (y: number, w: number, hex: string) => `<rect x="4" y="${y}" width="${w}" height="2.4" rx="1.2" fill="${hex}"/>`
  return svg(
    size,
    20,
    `<rect x="0.5" y="0.5" width="19" height="19" rx="5" fill="${palette.btn}" stroke="${palette.border}"/>` +
      lane(5, 12, axisColor(palette, 0)) +
      lane(8.8, 8.5, axisColor(palette, 1)) +
      lane(12.6, 5, axisColor(palette, 2)),
  )
}

/**
 * Les voies de Maestro (#137, style Voies) : le moyeu, la marque en grand, et une courbe vers chaque
 * rangée de la liste qui le suit, à la couleur de l'état de sa tâche (close : en pointillé). Le dessin
 * a la hauteur des rangées (ou du moyeu, s'il est plus haut) : la liste se pose à côté.
 */
export function brandLanesIcon(
  palette: Palette,
  // `finished` : toute finie, violette pointillée (#145) ; `wait` : t'attend, orange ; `merge` : à fusionner, bleu-vert (#191).
  states: readonly ('wait' | 'live' | 'merge' | 'done' | 'finished')[],
  row = 24,
  hub = 32,
): { source: string; width: number; height: number } {
  const height = Math.max(states.length * row, hub)
  const top = (height - states.length * row) / 2
  const cy = height / 2
  const width = hub + 52
  const hex = { wait: palette.block, live: palette.live, merge: palette.wait, done: palette.done, finished: palette.finished }
  const lanes = states
    .map((state, i) => {
      const y = top + i * row + row / 2
      const dash = state === 'done' || state === 'finished' ? ' stroke-dasharray="1 4"' : ''
      return (
        `<path class="lane" d="M${hub} ${cy}C${hub + 26} ${cy} ${hub + 16} ${y} ${hub + 44} ${y}" fill="none" stroke="${hex[state]}" stroke-width="2.4" stroke-linecap="round"${dash}/>` +
        `<circle cx="${hub + 46}" cy="${y}" r="3.2" fill="${hex[state]}"/>`
      )
    })
    .join('')
  const u = hub / 20
  const hy = cy - hub / 2
  const bar = (y: number, w: number, i: number) =>
    `<rect x="${4 * u}" y="${hy + y * u}" width="${w * u}" height="${2.4 * u}" rx="${1.2 * u}" fill="${axisColor(palette, i)}"/>`
  const mark =
    `<rect x="${0.5 * u}" y="${hy + 0.5 * u}" width="${19 * u}" height="${19 * u}" rx="${5 * u}" fill="${palette.btn}" stroke="${palette.border}"/>` +
    bar(5, 12, 0) +
    bar(8.8, 8.5, 1) +
    bar(12.6, 5, 2)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${lanes}${mark}</svg>`,
    width,
    height,
  }
}

/**
 * La voie d'une tâche (#137, style Voies) : la station d'avant (faite : pleine et cochée ; ouverte :
 * creuse, à la couleur du blocage), la sienne en grand à la couleur de l'axe, et celle qu'elle débloque,
 * reliées par la voie (pleine jusqu'à elle, pointillée après). Les mots sont ceux de `brandText`.
 */
export function brandStationsIcon(
  palette: Palette,
  accent: string,
  o: { before?: { text: string; done: boolean }; here: string; next?: string },
  width: number,
): { source: string; width: number; height: number } {
  const height = 52
  const y = 20
  const pad = 14
  const a = pad
  const c = width - pad
  const b = o.before && o.next ? width / 2 : o.before ? c : a
  const label = (x: number, text: string, anchor: string, fill: string, weight: number) =>
    `<text x="${x}" y="${y + 26}" text-anchor="${anchor}" font-family="${FONT}" font-size="${TEXT.pill}" font-weight="${weight}" fill="${fill}">${escapeXml(text)}</text>`
  const anchorOf = (x: number) => (x === a ? 'start' : x === c ? 'end' : 'middle')
  let body = ''
  if (o.before) {
    // Les deux voies s'arrêtent au bord des stations : creuses, elles n'ont plus de disque à la couleur du fond (RM-847).
    body += `<path d="M${o.before.done ? a : a + 7} ${y}H${b - 12}" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`
  }
  if (o.next) {
    body += `<path d="M${b + 12} ${y}H${c - 7}" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 7" stroke-dashoffset="12" stroke-opacity="0.6"/>`
    body += `<circle cx="${c}" cy="${y}" r="6" fill="none" stroke="${accent}" stroke-width="2"/>`
    body += label(c, o.next, 'end', palette.text2, TEXT.weight.soft)
  }
  if (o.before) {
    body += o.before.done
      ? `<circle cx="${a}" cy="${y}" r="6" fill="${palette.done}"/><path d="M${a - 2.6} ${y}l2 2 3.4-3.6" fill="none" stroke="${palette.bg}" stroke-width="1.6"/>`
      : `<circle cx="${a}" cy="${y}" r="6" fill="none" stroke="${palette.block}" stroke-width="2"/>`
    body += label(a, o.before.text, 'start', o.before.done ? palette.text2 : palette.block, TEXT.weight.soft)
  }
  body += `<circle cx="${b}" cy="${y}" r="12" fill="${axisTint(palette, accent)}"/><circle cx="${b}" cy="${y}" r="7" fill="${accent}"/>`
  body += label(b, o.here, anchorOf(b), palette.text, TEXT.weight.strong)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
    width,
    height,
  }
}

/** Lecture, plein. */
export function playIcon(hex: string, size = 14): string {
  return svg(size, 24, `<path d="M7 4.5v15l12.5-7.5z" fill="${hex}"/>`)
}

export function listIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M4 6.5h9M4 12h16M4 17.5h9"/>')
}

export function documentIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M6.5 3.5h7.5l4 4v13H6.5z"/><path d="M14 3.5v4h4M9.5 12.5h5M9.5 16h5"/>')
}

/** La tuile du bloc Brouillon (#236, maquette A1) : l'enveloppe au trait sur un carré arrondi plein. */
export function envelopeTile(bg: string, fg: string, size = 24): string {
  return svg(
    size,
    24,
    `<rect width="24" height="24" rx="6.5" fill="${bg}"/><g fill="none" stroke="${fg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(4 4) scale(0.667)"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></g>`,
  )
}

/** La pastille d'initiales d'un destinataire (#236, maquette A1) : un rond plein, les initiales au centre. */
export function initialsIcon(initials: string, bg: string, fg: string, size = 32): string {
  return svg(
    size,
    32,
    `<circle cx="16" cy="16" r="16" fill="${bg}"/><text x="16" y="16" dy="0.36em" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-size="12" font-weight="700" fill="${fg}">${escapeXml(initials)}</text>`,
  )
}

/** Le filet qui tient le corps d'un brouillon (#236) : 3 px de large, coupé à la hauteur du texte. */
export function stripIcon(hex: string, height: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="3" height="${height}" viewBox="0 0 3 ${height}"><rect width="3" height="${height}" rx="1.5" fill="${hex}"/></svg>`
}

/** Image : une pièce jointe sans aperçu (#204). */
export function imageIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20.5 16l-5-5-8 8.5"/>')
}

export function externalIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M14 4.5h5.5V10M19.5 4.5L11 13"/><path d="M18 14v5.5H4.5V6H10"/>')
}

/** Le côté du signe de priorité (#300, maquette D1) : dans la ligne de tâche, puis dans la fiche, à la hauteur du crayon. */
export const PRIORITY_PX = { row: 16, fiche: 22 } as const

/**
 * La priorité d'une tâche (#300, maquette D1 choisie par BBR) : un drapeau dans un carré aux coins du
 * quart de son côté. Posée : carré `late` plein, drapeau blanc (`onAxis`, le blanc de la flèche du carré
 * d'axe). Ôtée (la fiche seule la montre) : carré `btn`, bord `border`, drapeau `text3` au trait.
 */
export function priorityIcon(on: boolean, palette: Pick<Palette, 'late' | 'onAxis' | 'btn' | 'border' | 'text3'>, size: number = PRIORITY_PX.row): string {
  const box = on
    ? `<rect width="24" height="24" rx="6" fill="${palette.late}"/>`
    : `<rect x="0.75" y="0.75" width="22.5" height="22.5" rx="5.5" fill="${palette.btn}" stroke="${palette.border}" stroke-width="1.5"/>`
  const ink = on ? palette.onAxis : palette.text3
  const flag = `<g transform="translate(5 5) scale(0.5833)" stroke="${ink}" stroke-width="${STROKE.pill / 0.5833}" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4" fill="none"/><path d="M6 4.5h12l-2.5 4 2.5 4H6z" fill="${on ? ink : 'none'}"/></g>`
  return svg(size, 24, box + flag, on ? 'Prioritaire' : 'Sans priorité')
}

/** Fenêtre de navigateur : ouvrir les maquettes d'une tâche dans le volet navigateur (#306). */
export function browserIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17"/><path d="M6.5 6.8h.01M9 6.8h.01"/>')
}

/** Croix : fermer ce que le panneau a ouvert (#306). */
export function closeIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>')
}

/** Crayon : modifier la tâche depuis sa fiche (#161). */
export function pencilIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M15.5 4.5l4 4L8.5 19.5H4.5v-4z"/><path d="M13 7l4 4"/>')
}

/** Boîte d'archive : archiver la session d'une tâche faite. */
export function archiveIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5.5 8.5v10a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-10M10 12.5h4"/>')
}

/** Boîte d'archive à flèche montante : rouvrir la session archivée d'une tâche close (#206). */
export function unarchiveIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5.5 8.5v10a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-10"/><path d="M12 17v-5.5M9.5 14l2.5-2.5 2.5 2.5"/>')
}

/** Nuage : une session de tâche qui tourne dans le cloud (#408) ; sa teinte dit l'état de la PR. Trait 2, bouts ronds. */
export function cloudIcon(hex: string, size = 14, title?: string): string {
  return line(hex, size, 2, '<path d="M17.5 19H7a5 5 0 1 1 1.3-9.84A6 6 0 0 1 19.8 11.4 3.8 3.8 0 0 1 17.5 19z"/>', title)
}

/** Ordinateur : une session qui tourne en local, en face du nuage d'une session cloud (#440, maquette B6). Trait 2, bouts ronds. */
export function computerIcon(hex: string, size = 14, title?: string): string {
  return line(hex, size, 2, '<rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M2 19.5h20"/>', title)
}

/** Bouclier : la ligne du Gardien dans la bande de Maestro (#561), à la place de l'icône de lieu. Trait 2, bouts ronds. */
export function shieldIcon(hex: string, size: number = 14, alt?: string): string {
  return line(hex, size, 2, '<path d="M12 3l7.2 2.7v5.8c0 4.3-2.9 7.4-7.2 9.3-4.3-1.9-7.2-5-7.2-9.3V5.7z"/>', alt)
}

/**
 * Prise débranchée (#566, maquette v4) : une session cloud « sans nouvelles ». Une fiche pleine à gauche (deux broches),
 * une prise vide à droite (deux trous), un vide entre les deux ; viewBox 20x14, donc plus large que haute : `size` est la
 * hauteur, la largeur en suit le rapport. Trait 1,5, bouts ronds.
 */
export function unplugIcon(hex: string, size = 14, alt?: string): string {
  const width = Math.round((size * 20) / 14)
  const label = alt === undefined ? '' : `<title>${escapeXml(alt)}</title>`
  const body =
    `<g fill="none" stroke="${hex}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M0.8 7h1.6"/><rect x="2.4" y="3.5" width="4.2" height="7" rx="1.4" fill="${hex}"/><path d="M6.6 5.3h2.2M6.6 8.7h2.2"/>` +
    `<rect x="12.6" y="2.8" width="4.6" height="8.4" rx="1.4"/>` +
    `<circle cx="14.9" cy="5.6" r="0.6" fill="${hex}" stroke="none"/><circle cx="14.9" cy="8.4" r="0.6" fill="${hex}" stroke="none"/>` +
    `<path d="M17.2 7h1.8"/><path d="M10.4 1.5v2M10.4 10.5v2" stroke-width="1.2" stroke-dasharray="0.1 2.2"/></g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${size}" viewBox="0 0 20 14">${label}${body}</svg>`
}

/** Portable : une tâche qui tourne en local (#436), le pendant du nuage ; même trait 2, bouts ronds. */
export function laptopIcon(hex: string, size = 14, title?: string): string {
  return line(hex, size, 2, '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2.5 19h19"/>', title)
}

/**
 * La teinte du nuage et celle des mots d'après l'état de la PR (maquette A) : gris sans PR, fermée ou inconnue ;
 * bleu en cours ; orange rouge ; vert prête (le nuage seulement : le mot reste à l'encre, le vert fait 4,17:1 sur
 * le fond de survol clair) ; violet fusionnée.
 */
export function cloudTints(palette: Palette, state: 'none' | 'open' | 'red' | 'ready' | 'merged' | 'delivered' | 'closed' | 'unknown'): { cloud: string; word: string } {
  switch (state) {
    case 'open':
      return { cloud: palette.live, word: palette.liveOn }
    case 'red':
      return { cloud: palette.block, word: palette.blockOn }
    case 'ready':
      // #468 (bande v2, BBR) : le mot et la durée au turquoise de la fusion, comme son icône.
      return { cloud: palette.ok, word: palette.waitOn }
    case 'merged':
      // #468 : fusionnée n'est pas faite, le turquoise de « à fusionner » ; seule une livrée passe au violet.
      return { cloud: palette.wait, word: palette.waitOn }
    case 'delivered':
      return { cloud: palette.finished, word: palette.finishedOn }
    default:
      return { cloud: palette.text3, word: palette.text3 }
  }
}

export function checkIcon(hex: string, size = 16, width: number = STROKE.check): string {
  return line(hex, size, width, '<path d="M5 12.5l4.5 4.5L19 7.5"/>')
}

export function alertIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.6" r="0.6" fill="${hex}"/>`)
}

/** Cadenas : tâche bloquée par sa prérequise. `title` en fait une infobulle (Svg interactif). */
/** Main levée : tâche bloquée par sa prérequise (« stop, attends l'autre »). `title` en fait une infobulle. */
export function handIcon(hex: string, size = 14, width: number = STROKE.pill, title?: string): string {
  return line(
    hex,
    size,
    width,
    '<path d="M8 12.5V6a1.5 1.5 0 0 1 3 0v5.5"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V6a1.5 1.5 0 0 1 3 0v7.5c0 3.8-2.6 6.5-6.3 6.5H10c-2 0-3.4-.9-4.5-2.5L3.6 14.6a1.5 1.5 0 0 1 2.5-1.7L8 15"/>',
    title,
  )
}

/** Deux branches qui se rejoignent : la session a fini, sa branche attend sa fusion (#191). */
export function mergeIcon(hex: string, size = 14, width: number = STROKE.pill, title?: string): string {
  return line(hex, size, width, MARK_PATHS.merge, title)
}

export function lockIcon(hex: string, size = 14, width: number = STROKE.pill, title?: string): string {
  return line(hex, size, width, '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', title)
}

/** Dossier : l'écran « aucune roadmap ». */
export function folderIcon(hex: string, size = 24): string {
  return line(hex, size, 1.5, '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>')
}

/** Le chevron : ouvert vers le bas, fermé vers la droite ; `up` (#713) le tourne vers le haut, la languette de la bande. */
export function chevronIcon(hex: string, isOpen: boolean, size = 16, up = false): string {
  return line(hex, size, STROKE.base, up ? '<path d="M6 14.5l6-6 6 6"/>' : isOpen ? '<path d="M6 9.5l6 6 6-6"/>' : '<path d="M9.5 6l6 6-6 6"/>')
}

/**
 * La roue d'une tâche en session : cercle estompé et arc d'un quart. Elle ne tourne que dans un
 * Svg interactif (animation SMIL, 0,9 s par tour) ; dessinée en image, elle reste immobile.
 */
/** Un tour de roue, en millisecondes. */
export const SPIN_MS = 900

/**
 * Sa source est fixe (#611, choix de BBR du 2026-11-14) : un départ calé sur l'heure changeait son texte à chaque dessin,
 * et l'app refaisait chaque roue à chaque dessin. Les roues ne tournent plus en phase.
 */
export function spinnerIcon(hex: string, size = 14, title?: string, still = false): string {
  return svg(
    size,
    24,
    `<circle cx="12" cy="12" r="9" fill="none" stroke="${hex}" stroke-opacity="${MIX.spinnerTrack}" stroke-width="3"/>` +
      `<path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="${hex}" stroke-width="3" stroke-linecap="round">` +
      (still ? '' : `<animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="${SPIN_MS / 1000}s" repeatCount="indefinite"/>`) +
      '</path>',
    title,
  )
}

// --- Le centre de contrôle (#367, maquette jouable docs/plans/feat-centre-controle/interactive.html) ---

/** Pause : deux barres, le bouton « Pause ». */
export function pauseIcon(hex: string, size = 14, width = 2): string {
  return line(hex, size, width, '<path d="M9 6v12M15 6v12"/>')
}

/** En pause : deux barres dans un cercle, la session attend sa place dans la file. */
export function pausedIcon(hex: string, size = 14, width: number = STROKE.pill): string {
  return line(hex, size, width, '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>')
}

/** Se met en pause (fin de tour) : la roue, à la couleur de l'attente. */
export function pausingIcon(hex: string, size = 14, title?: string, still = false): string {
  return spinnerIcon(hex, size, title, still)
}

/** Poignée : six points, pour « prendre » une carte de la file. */
export function gripIcon(hex: string, size = 14): string {
  return svg(size, 24, `<g fill="${hex}"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>`)
}

/** Le centre de contrôle : trois curseurs, l'icône de la ligne des compteurs et du volet. */
export function controlIcon(hex: string, size = 16, width: number = STROKE.base): string {
  return line(hex, size, width, '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><path d="M4 12h5M13 12h7"/><circle cx="11" cy="12" r="2"/>')
}

/**
 * Le nœud de la frise d'une carte : rond numéroté (bleu en cours, orange en attente de pause, bleu-vert t'attend, gris en file),
 * carré rouge à drapeau pour une prioritaire ; une session en pause (#415) : rond orange pâle à deux barres, sans rang.
 */
export function controlNodeIcon(palette: Palette, o: { kind: 'run' | 'wait' | 'pausing' | 'paused' | 'queued' | 'prio' | 'done' | 'cloud'; n: number }): { source: string; width: number; height: number } {
  const size = 24
  const [bg, fg] = { run: [palette.liveTint, palette.liveOn], wait: [palette.waitTint, palette.waitOn], pausing: [palette.blockTint, palette.blockOn], paused: [palette.blockTint, palette.blockOn], queued: [palette.btn, palette.text2], prio: [palette.late, palette.onAxis], done: [palette.finishedTint, palette.finishedOn], cloud: [palette.note, palette.text2] }[o.kind]
  const shape =
    o.kind === 'cloud'
      ? `<rect x="2.5" y="2.5" width="19" height="19" rx="${RADIUS.chip}" fill="${bg}" stroke="${palette.border}" stroke-width="1"/><g transform="translate(6 6) scale(0.5)"><path d="M17.5 19H7a5 5 0 1 1 1.3-9.84A6 6 0 0 1 19.8 11.4 3.8 3.8 0 0 1 17.5 19z" fill="${fg}"/></g>`
      : o.kind === 'paused'
      ? `<circle cx="12" cy="12" r="10" fill="${bg}"/><path d="M10 8v8M14 8v8" fill="none" stroke="${fg}" stroke-width="2.2" stroke-linecap="round"/>`
      : o.kind === 'done'
      ? `<circle cx="12" cy="12" r="10" fill="${bg}"/><path d="M7.5 12.4l3 3 6-6.4" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
      : o.kind === 'prio'
      ? `<rect x="2" y="2" width="20" height="20" rx="${RADIUS.chip}" fill="${bg}"/><g transform="translate(6.5 6.5) scale(0.4583)" stroke="${fg}" stroke-width="${STROKE.pill / 0.4583}" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4" fill="none"/><path d="M6 4.5h12l-2.5 4 2.5 4H6z" fill="${fg}"/></g>`
      : `<circle cx="12" cy="12" r="10" fill="${bg}"/><text x="12" y="12" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="11" font-weight="${TEXT.weight.strong}" fill="${fg}" style="font-variant-numeric:tabular-nums">${o.n}</text>`
  return { source: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${shape}</svg>`, width: size, height: size }
}

export type Corner = 'tl' | 'tr' | 'bl' | 'br'

/**
 * Le masque d'un coin arrondi : une Box n'a pas d'arrondi, alors on peint, dans la couleur de ce qui
 * l'entoure, le petit morceau qui dépasse de l'arc. Posé dans chaque coin, il arrondit la Box.
 */
export function cornerIcon(corner: Corner, radius: number, hex: string): string {
  const r = radius
  const path = {
    tl: `M0 0H${r}A${r} ${r} 0 0 0 0 ${r}Z`,
    tr: `M${r} 0V${r}A${r} ${r} 0 0 0 0 0Z`,
    bl: `M0 ${r}V0A${r} ${r} 0 0 0 ${r} ${r}Z`,
    br: `M${r} ${r}H0A${r} ${r} 0 0 0 ${r} 0Z`,
  }[corner]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${r}" height="${r}" viewBox="0 0 ${r} ${r}"><path d="${path}" fill="${hex}"/></svg>`
}

// --- Pastilles ----------------------------------------------------------------------------
// Une Box n'a pas d'arrondi : les pastilles se dessinent en SVG, texte compris, à la police
// système. Leur largeur s'estime d'après les caractères (le SVG ne mesure pas son texte).


/** Largeur estimée d'un texte, en px, à la police système, `size` px, gras ou non. */
export function textWidth(text: string, size: number, bold = false): number {
  let em = 0
  for (const ch of text) {
    if (/[0-9]/.test(ch)) em += 0.6
    else if (ch === '%') em += 0.92
    else if (/[iljftrI.,:;'’!|/ ]/.test(ch)) em += ch === ' ' ? 0.28 : 0.33
    else if (/[mwMW@]/.test(ch)) em += 0.88
    else if (/[A-ZÀ-ÖØ-Þ]/.test(ch)) em += 0.68
    else em += 0.56
  }
  return Math.ceil(em * size * (bold ? 1.05 : 1))
}

/**
 * La largeur en px d'une colonne de texte `caption` (12 px) d'une ligne de session (#636) : celle de son plus long texte,
 * avec une marge pour l'estimation (`textWidth` ne mesure pas la police), plafonnée à `cap`. Une colonne comptée une
 * cellule par lettre réservait presque le double de son texte (une cellule fait ~11 px dans l'app de BBR, une lettre ~6,5).
 */
export function textColumnPx(texts: readonly string[], cap = Infinity): number {
  const widest = texts.reduce((a, t) => Math.max(a, textWidth(t, 12)), 0)
  if (widest === 0) return 0
  return Math.min(cap, Math.ceil(widest * 1.08) + 2)
}

export type PillMark ='clock' | 'person' | 'spinner' | 'check' | 'merge' | 'cancel' | 'repeat' | 'warn'

/**
 * Une pastille : 18 px de haut (20 au détail), rayon de la moitié, texte de 12 px gras, chiffres
 * tabulaires, une icône de 12 px devant (horloge, personne, roue, coche).
 */
function pillIconRaw(o: {
  text: string
  bg: string
  fg: string
  mark?: PillMark
  height?: number
  weight?: 500 | 600
  /** Taille du texte, 12 px par défaut. */
  size?: number
}): { source: string; width: number; height: number } {
  const height = o.height ?? SIZE.pill.row
  const size = o.size ?? TEXT.pill
  const padX = height <= 18 ? (size < 12 ? 6 : 7) : 8
  const icon = o.mark ? 12 + 4 - 2 : 0
  const width = padX * 2 + icon + textWidth(o.text, size, (o.weight ?? 600) === 600)
  const mid = height / 2
  const x0 = padX - (o.mark ? 2 : 0)
  const mark =
    o.mark === undefined
      ? ''
      : `<g transform="translate(${x0} ${mid - 6}) scale(0.5)" fill="none" stroke="${o.fg}" stroke-width="${STROKE.pill}" stroke-linecap="round" stroke-linejoin="round">${MARK_PATHS[o.mark]}</g>`
  const text = `<text x="${padX + icon}" y="${mid}" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="${o.weight ?? 600}" fill="${o.fg}" style="font-variant-numeric:tabular-nums">${escapeXml(o.text)}</text>`
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="${mid}" fill="${o.bg}"/>${mark}${text}</svg>`,
    width,
    height,
  }
}

export const pillIcon = memo(pillIconRaw)

/**
 * La pastille « N ici » du bloc « En session » avec son compte par lieu (#468, maquette A de maquettes-compte.html,
 * BBR) : mélangées, « 6 ici · ☁ 4 · 🖥 2 », les icônes de la colonne « lieu » des lignes ; toutes au même endroit,
 * son icône devant, « ☁ 3 ici » ; aucune, « 0 ici ». `short` (panneau étroit) : « ici » part. Le texte au poids doux de
 * la pastille d'avant (500), 18 px de haut.
 */
export function herePillIcon(o: { cloud: number; mac: number; bg: string; fg: string; short?: boolean }): { source: string; width: number; height: number; alt: string } {
  const height = SIZE.pill.row
  const size = TEXT.pill
  const padX = 7
  const gap = 4
  const total = o.cloud + o.mac
  const head = o.short ? String(total) : `${total} ici`
  type Part = { text: string } | { icon: 'cloud' | 'mac' }
  const parts: Part[] =
    o.cloud > 0 && o.mac > 0
      ? [{ text: head }, { text: '·' }, { icon: 'cloud' }, { text: String(o.cloud) }, { text: '·' }, { icon: 'mac' }, { text: String(o.mac) }]
      : o.cloud > 0
        ? [{ icon: 'cloud' }, { text: head }]
        : o.mac > 0
          ? [{ icon: 'mac' }, { text: head }]
          : [{ text: head }]
  const mid = height / 2
  let x = padX
  const drawn: string[] = []
  parts.forEach((part, i) => {
    if (i > 0) x += gap
    if ('icon' in part) {
      const svg = part.icon === 'cloud' ? cloudIcon(o.fg, 12) : computerIcon(o.fg, 12)
      drawn.push(svg.replace('<svg ', `<svg x="${x}" y="${mid - 6}" `))
      x += 12
    } else {
      const w = textWidth(part.text, size, false)
      drawn.push(`<text x="${x}" y="${mid}" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="500" fill="${o.fg}"${part.text === '·' ? ' fill-opacity="0.55"' : ''} style="font-variant-numeric:tabular-nums">${escapeXml(part.text)}</text>`)
      x += w
    }
  })
  const width = Math.ceil(x + padX)
  const where = [o.cloud > 0 ? `${o.cloud} dans le cloud` : '', o.mac > 0 ? `${o.mac} en local` : ''].filter(Boolean).join(', ')
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="${mid}" fill="${o.bg}"/>${drawn.join('')}</svg>`,
    width,
    height,
    alt: where ? `${total} ici : ${where}` : `${total} ici`,
  }
}

/**
 * #498 : une pastille qui passe à la ligne, entre deux mots, quand son texte ne tient pas dans `max` px, comme celle de
 * l'aperçu validé (`apercu-472.html` : texte de 12 px, `white-space: normal`). Une ligne : la pastille de `pillIcon`,
 * telle quelle. Plusieurs : 16 px par ligne, la parenthèse (la cause) entière sur la sienne, l'icône devant la
 * première, le rayon d'une pastille d'une ligne. Remplace le texte rétréci jusqu'à 10 px de #472, que le libellé
 * validé dépassait encore (430 px pour 368).
 */
function wrapPillIconRaw(o: Omit<Parameters<typeof pillIconRaw>[0], 'size' | 'height'>, max: number): { source: string; width: number; height: number; lines: string[] } {
  const one = pillIcon(o)
  if (one.width <= max) return { ...one, lines: [o.text] }
  const size = TEXT.pill
  const bold = (o.weight ?? 600) === 600
  const padX = 8
  const icon = o.mark ? 12 + 4 - 2 : 0
  const room = max - padX * 2 - icon
  const fill = (text: string): string[] => {
    const out: string[] = []
    for (const word of text.split(' ')) {
      const last = out[out.length - 1]
      if (last !== undefined && textWidth(`${last} ${word}`, size, bold) <= room) out[out.length - 1] = `${last} ${word}`
      else out.push(word)
    }
    return out
  }
  // La parenthèse (la cause) part entière à la ligne plutôt que coupée en son milieu.
  const paren = o.text.lastIndexOf(' (')
  const lines = paren > 0 ? [...fill(o.text.slice(0, paren)), ...fill(o.text.slice(paren + 1))] : fill(o.text)
  const lineHeight = 16
  const padY = (SIZE.pill.row - lineHeight) / 2
  const width = Math.ceil(padX * 2 + icon + Math.max(...lines.map(line => textWidth(line, size, bold))))
  const height = lines.length * lineHeight + padY * 2
  const x0 = padX - (o.mark ? 2 : 0)
  const mark =
    o.mark === undefined
      ? ''
      : `<g transform="translate(${x0} ${padY + lineHeight / 2 - 6}) scale(0.5)" fill="none" stroke="${o.fg}" stroke-width="${STROKE.pill}" stroke-linecap="round" stroke-linejoin="round">${MARK_PATHS[o.mark]}</g>`
  const text = lines
    .map(
      (line, i) =>
        `<text x="${padX + icon}" y="${padY + lineHeight * (i + 0.5)}" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="${o.weight ?? 600}" fill="${o.fg}" style="font-variant-numeric:tabular-nums">${escapeXml(line)}</text>`,
    )
    .join('')
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="${RADIUS.axisPill}" fill="${o.bg}"/>${mark}${text}</svg>`,
    width,
    height,
    lines,
  }
}

export const wrapPillIcon = memo(wrapPillIconRaw)

/**
 * Une pastille de filtre (#149, maquette C′) : l'icône de trait de sa ligne d'avant, son nom, son compte,
 * sur une rangée qui remplace les lignes de « À traiter ». 20 px de haut comme toute pastille (#254), texte de 13 px.
 */
function filterPillIconRaw(o: {
  icon: TodoIcon
  name: string
  n: number
  /** L'icône et le nom. */
  ink: string
  bg: string
  /** Le compte. */
  countInk: string
  /** Le filtre choisi : nom et compte en gras. */
  strong: boolean
}): { source: string; width: number; height: number } {
  const height = SIZE.pill.axis
  const size = TEXT.axis
  const weight = o.strong ? TEXT.weight.strong : TEXT.weight.soft
  const padX = 9
  const icon = 14
  const gap = 5
  const nameW = textWidth(o.name, size, o.strong)
  const count = String(o.n)
  const width = padX * 2 + icon + gap + nameW + gap + textWidth(count, size, o.strong)
  const mid = height / 2
  // L'icône de ligne, imbriquée à sa place : sa largeur et sa hauteur remplacées, x et y posés.
  const glyph = todoIcon(o.icon, o.ink).replace(/ width="[^"]*" height="[^"]*"/, ` x="${padX}" y="${mid - icon / 2}" width="${icon}" height="${icon}"`)
  const text = (x: number, fill: string, t: string) =>
    `<text x="${x}" y="${mid}" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" style="font-variant-numeric:tabular-nums">${escapeXml(t)}</text>`
  return {
    source:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="${mid}" fill="${o.bg}"/>` +
      glyph +
      text(padX + icon + gap, o.ink, o.name) +
      text(padX + icon + gap + nameW + gap, o.countInk, count) +
      '</svg>',
    width,
    height,
  }
}

export const filterPillIcon = memo(filterPillIconRaw)

// Les tracés des icônes de pastille, en viewBox 24.
const MARK_PATHS: Record<PillMark, string> = {
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/>',
  person: '<circle cx="12" cy="8" r="3.75"/><path d="M4.75 20c1.2-3.6 4-5.5 7.25-5.5s6.05 1.9 7.25 5.5"/>',
  // Deux branches qui se rejoignent (#191, maquette A) : « à fusionner ».
  merge: '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="10" r="2.5"/><path d="M6 7.5v9M18 12.5c0 4-6 3.2-10.4 4.8"/>',
  spinner: `<circle cx="12" cy="12" r="9" stroke-opacity="${MIX.spinnerTrack}"/><path d="M12 3a9 9 0 0 1 9 9"/>`,
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  // Deux flèches en boucle (#280) : une récurrente.
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  // Un cercle barré (#207) : l'étiquette « annulée ».
  cancel: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  // Un triangle d'alerte (#390, maquette C2) : « Remote Control » en tête du panneau de Maestro.
  warn: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5"/><path d="M12 17.25v.01"/>',
}

/** Le grand pourcentage d'avancement : 28 px, gras 600, sur une ligne de 32 (la taille « title » de l'app est plus petite). */
function percentIconRaw(text: string, hex: string): { source: string; width: number; height: number } {
  // Une marge de quelques pixels : le texte est estimé, jamais mesuré, et un caractère coupé se voit.
  const width = textWidth(text, TEXT.percent, true) + 8
  return {
    source:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${SIZE.percent}" viewBox="0 0 ${width} ${SIZE.percent}">` +
      `<text x="0" y="16" dominant-baseline="central" font-family="${FONT}" font-size="${TEXT.percent}" font-weight="${TEXT.weight.strong}" fill="${hex}" style="font-variant-numeric:tabular-nums">${escapeXml(text)}</text></svg>`,
    width,
    height: SIZE.percent,
  }
}

export const percentIcon = memo(percentIconRaw)

/** La pastille d'axe du détail : 20 px, ronde comme les autres (#254), carré de 10, nom de l'axe en gras de 13 px. */
function axisPillIconRaw(o: { name: string; hex: string; bg: string; fg: string }): { source: string; width: number; height: number } {
  const height = SIZE.pill.axis
  const width = 6 + 10 + 6 + textWidth(o.name, TEXT.axis, true) + 8
  return {
    source:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="${width}" height="${height}" rx="${height / 2}" fill="${o.bg}"/>` +
      `<rect x="6" y="6" width="10" height="10" rx="${RADIUS.square}" fill="${o.hex}"/>` +
      `<text x="22" y="11" dominant-baseline="central" font-family="${FONT}" font-size="${TEXT.axis}" font-weight="${TEXT.weight.strong}" fill="${o.fg}">${escapeXml(o.name)}</text></svg>`,
    width,
    height,
  }
}

export const axisPillIcon = memo(axisPillIconRaw)

// Icônes d'état, en viewBox 16.

/** En retard : disque plein. */
export function discIcon(hex: string, size = 16): string {
  return svg(size, 16, `<circle cx="8" cy="8" r="4.5" fill="${hex}"/>`)
}

/** Récentes : une petite étoile à quatre branches, pleine. */
export function sparkIcon(hex: string, size = 16): string {
  return svg(size, 16, `<path d="M8 2.75c.45 2.6 1.65 3.8 4.25 4.25-2.6.45-3.8 1.65-4.25 4.25-.45-2.6-1.65-3.8-4.25-4.25 2.6-.45 3.8-1.65 4.25-4.25z" fill="${hex}"/>`)
}

/** À moi : anneau. */
export function ringIcon(hex: string, size = 16): string {
  return svg(size, 16, `<circle cx="8" cy="8" r="3.75" fill="none" stroke="${hex}" stroke-width="1.5"/>`)
}

/** Attend un tiers : anneau et demi-disque gauche plein. */
export function halfDiscIcon(hex: string, size = 16): string {
  return svg(
    size,
    16,
    `<circle cx="8" cy="8" r="3.75" fill="none" stroke="${hex}" stroke-width="1.5"/><path d="M8 4.25a3.75 3.75 0 0 0 0 7.5z" fill="${hex}"/>`,
  )
}

/** Le carré d'un axe : 10 × 10, rx 2,5, centré dans une case de 16. */
export function squareIcon(hex: string, size = 16): string {
  return svg(size, 16, `<rect x="3" y="3" width="10" height="10" rx="${RADIUS.square}" fill="${hex}"/>`)
}

/**
 * Une pastille du nuancier d'axe (#286, maquette B) : un carré de 14 px à la couleur, sur 20 × 20 ; choisie,
 * un anneau de 1,5 px à l'encre `ring`, séparé du carré par l'air du fond.
 */
export function axisSwatchIcon(hex: string, picked: boolean, ring: string): string {
  const mark = picked ? `<rect x="1" y="1" width="18" height="18" rx="5" fill="none" stroke="${ring}" stroke-width="1.5"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">${mark}<rect x="3" y="3" width="14" height="14" rx="3" fill="${hex}"/></svg>`
}

// Les marques d'une ligne de tâche, dessinées sur 16 × 24 : elles fixent seules la hauteur de la
// ligne, sans cale à côté. Un dessin de moins par ligne compte : « Tout déplier » en pose des
// centaines.

/** Le carré d'axe d'une ligne de tâche, centré sur 24 px de haut. */
export function squareRowIcon(hex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><rect x="3" y="7" width="10" height="10" rx="${RADIUS.square}" fill="${hex}"/></svg>`
}

/**
 * Le carré d'axe d'une tâche close (#180, maquette C) : à pleine couleur, un peu plus grand que celui
 * d'une ouverte (12 au lieu de 10) pour porter sa coche, en `inkHex` (blanc, `onAxis`), centré sur 24.
 */
export function squareCheckRowIcon(hex: string, inkHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><rect x="2" y="6" width="12" height="12" rx="${RADIUS.square}" fill="${hex}"/><path d="M5.2 12.2l1.9 1.9 3.7-3.9" fill="none" stroke="${inkHex}" stroke-width="${STROKE.check}" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

/**
 * La marque d'une tâche annulée (#624, maquette B) : un cercle barré d'une diagonale, en `hex` (`text3`),
 * à la place du carré coché, centré sur les 16 × 24 de la case.
 */
export function cancelRowIcon(hex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><circle cx="8" cy="12" r="5.5" fill="none" stroke="${hex}" stroke-width="1.5"/><path d="M4.2 15.8l7.6-7.6" fill="none" stroke="${hex}" stroke-width="1.5" stroke-linecap="round"/></svg>`
}

/**
 * Le carré d'une ligne armée (#198, maquette A) : celui d'une ouverte (ou, `done`, coché) entouré d'un
 * filet `ringHex` (orange, `block`), qui le relie au tag « Confirmer » au bout de la ligne.
 */
export function squareArmedRowIcon(hex: string, ringHex: string, inkHex: string, done: boolean): string {
  const ring = `<rect x="0.75" y="4.75" width="14.5" height="14.5" rx="4" fill="none" stroke="${ringHex}" stroke-width="1.5"/>`
  const body = done
    ? `<rect x="2" y="6" width="12" height="12" rx="${RADIUS.square}" fill="${hex}"/><path d="M5.2 12.2l1.9 1.9 3.7-3.9" fill="none" stroke="${inkHex}" stroke-width="${STROKE.check}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<rect x="3" y="7" width="10" height="10" rx="${RADIUS.square}" fill="${hex}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24">${ring}${body}</svg>`
}

/**
 * L'anneau fantôme du survol de la case (#351, maquette C ; #364) : le seul anneau de la sélection
 * (`squareArmedRowIcon`), en `ringHex` (`live` pâle), sans carré. Il se dessine dans une Box cachée que
 * le survol de la case montre : au repos, rien ; un filet de Box « transparent » se peignait en blanc.
 */
export function squareGhostRingIcon(ringHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><rect x="0.75" y="4.75" width="14.5" height="14.5" rx="4" fill="none" stroke="${ringHex}" stroke-width="1.5"/></svg>`
}

/**
 * La case qui bouge (#182, maquette A) : le carré coché de `squareCheckRowIcon`, animé en SMIL, figé
 * à la fin sur le dessin fixe. Cocher (`done`) : le carré passe de 10 à 12 avec un petit rebond, puis
 * la coche se trace ; rouvrir : la coche s'efface, puis le carré revient au carré de 10 d'une ouverte.
 * `elapsedMs` recule le début : un redessin reprend le mouvement où il en est.
 * Cocher (#351) : le rebond est plus franc (0,833 → 1,3 → 0,95 → 1) et un éclat part du carré, en `burstHex` :
 * un anneau arrondi et quatre éclats en diagonale, un seul groupe animé (une échelle, une opacité), tenu dans
 * les 16 × 24 de la case. Quatre animations SMIL au plus dans ce dessin (budget du panneau).
 */
export function squareCheckMoveIcon(hex: string, inkHex: string, done: boolean, elapsedMs: number, burstHex: string = hex): string {
  const begin = `begin="-${(elapsedMs / 1000).toFixed(3)}s" fill="freeze"`
  const ease = 'calcMode="spline" keySplines="0.2 0.8 0.3 1;0.2 0.8 0.3 1"'
  const bounce = 'calcMode="spline" keySplines="0.2 0.8 0.3 1;0.4 0 0.6 1;0.3 0 0.3 1"'
  // Le carré se dessine autour de son centre (8, 12) : l'échelle le garde centré sur la ligne.
  const square = done
    ? `<rect x="-6" y="-6" width="12" height="12" rx="${RADIUS.square}" fill="${hex}"><animateTransform attributeName="transform" type="scale" values="0.833;1.3;0.95;1" keyTimes="0;0.4;0.7;1" ${bounce} dur="0.4s" ${begin}/></rect>`
    : `<rect x="-6" y="-6" width="12" height="12" rx="3" fill="${hex}" transform="scale(0.833)"><animateTransform attributeName="transform" type="scale" values="1;1;0.833" keyTimes="0;0.4;1" ${ease} dur="0.25s" ${begin}/></rect>`
  const trace = done
    ? `<animate attributeName="stroke-dashoffset" values="9;9;0" keyTimes="0;0.333;1" calcMode="spline" keySplines="0 0 1 1;0.3 0 0.2 1" dur="0.36s" ${begin}/>`
    : `<animate attributeName="stroke-dashoffset" values="0;9" dur="0.15s" ${begin}/>`
  // L'éclat, sous la coche : ses traits restent à ±6,4 du centre au plus grand (×1,25), donc dans les 16 px.
  const spark = (sx: number, sy: number) => `<line x1="${5.4 * sx}" y1="${5.4 * sy}" x2="${5.8 * sx}" y2="${5.8 * sy}"/>`
  const burst = done
    ? `<g transform="translate(8 12)"><g opacity="0" fill="none" stroke="${burstHex}" stroke-linecap="round"><rect x="-5" y="-5" width="10" height="10" rx="3" stroke-width="2"/><g stroke-width="1.6">${spark(1, 1)}${spark(-1, 1)}${spark(1, -1)}${spark(-1, -1)}</g><animateTransform attributeName="transform" type="scale" values="0.7;1.25" keySplines="0.2 0.8 0.3 1" calcMode="spline" dur="0.6s" ${begin}/><animate attributeName="opacity" values="0.8;0" dur="0.6s" ${begin}/></g></g>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24">${burst}<g transform="translate(8 12)">${square}</g><path d="M5.2 12.2l1.9 1.9 3.7-3.9" fill="none" stroke="${inkHex}" stroke-width="${STROKE.check}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="9" stroke-dashoffset="${done ? 0 : 9}">${trace}</path></svg>`
}

/**
 * Une marque de ligne (le carré d'axe ou la coche, 16 × 24) précédée du trait de sa chaîne
 * (`après:`) et de son étape, en un seul dessin de 32 × 24 : un Svg par ligne, comme une ligne
 * hors chaîne (le poids d'un dessin est compté). Le trait descend de la première tâche, traverse
 * les suivantes et s'arrête sur la dernière ; les lignes d'une section se touchent, les traits se
 * rejoignent d'une ligne à l'autre.
 */
export function chainRowIcon(mark: string, pos: 'first' | 'mid' | 'last', step: number, lineHex: string, textHex: string): string {
  const top = pos === 'first' ? 12 : 0
  const bottom = pos === 'last' ? 12 : 24
  const inner = mark.replace(/^<svg /, '<svg x="16" y="0" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24" viewBox="0 0 32 24"><path d="M4 ${top}V${bottom}M4 12H7" fill="none" stroke="${lineHex}" stroke-width="1.6"/><text x="12.5" y="15.5" text-anchor="middle" font-family="${FONT}" font-size="${TEXT.chainStep}" font-weight="${TEXT.weight.soft}" fill="${textHex}">${step}</text>${inner}</svg>`
}

/**
 * La tête d'un bloc de l'arbre (#125) : le chevron (déplié ou replié) sur 0-16, puis la marque de
 * la ligne (carré d'axe) sur 16-32, en un seul dessin de 32 × 24. Le carré tombe au-dessus de ceux
 * de ses enfants (`chainRowIcon`), et leur trait descend sous le chevron.
 */
export function treeHeadRowIcon(mark: string, open: boolean, chevronHex: string): string {
  const chevron = chevronIcon(chevronHex, open).replace(/^<svg /, '<svg x="0" y="4" ')
  const inner = mark.replace(/^<svg /, '<svg x="16" y="0" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24" viewBox="0 0 32 24">${chevron}${inner}</svg>`
}

// L'arbre par axe (#168, maquettes choisies par Bertrand le 2026-11-01) : la flèche dans le carré,
// pour la section comme pour la mère ; les filles reliées par un coude qui part du carré de la mère.

/** La flèche d'un carré d'axe, en `inkHex` (`onAxis`), centrée en (cx, cy), sur `half` de demi-largeur. */
function innerChevron(cx: number, cy: number, half: number, open: boolean, inkHex: string): string {
  const d = open
    ? `M${cx - half} ${cy - half / 2}L${cx} ${cy + half / 2}L${cx + half} ${cy - half / 2}`
    : `M${cx - half / 2} ${cy - half}L${cx + half / 2} ${cy}L${cx - half / 2} ${cy + half}`
  return `<path d="${d}" fill="none" stroke="${inkHex}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
}

/**
 * La largeur de la marque d'une ligne de l'arbre (#265, retouche de Bertrand sur la maquette B) : le carré
 * (3-13), puis la flèche, à mi-chemin du carré et du #. Hors de l'arbre, une ligne garde 32 px (#259).
 */
export const TREE_MARK_PX = 24

/**
 * Une mère de l'arbre par axe (#168), `TREE_MARK_PX` × 24 : le carré de son axe, seul, puis sa flèche de
 * dépli, grise, hors du carré (#258, vue de référence, maquette A), centrée à 21,5 px : le même écart du
 * carré à la flèche que de la flèche au # (#265).
 */
export function treeMotherRowIcon(hex: string, open: boolean, chevronHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TREE_MARK_PX}" height="24" viewBox="0 0 ${TREE_MARK_PX} 24"><rect x="3" y="7" width="10" height="10" rx="${RADIUS.square}" fill="${hex}"/>${innerChevron(21.5, 12, 3, open, chevronHex)}</svg>`
}

/** La largeur de la marque d'une ligne qui n'est que son carré (#282) : `squareRowIcon` et ses variantes. */
export const MARK_SQUARE_PX = 16

/**
 * Le centre du carré dans la marque d'une ligne, en px depuis son bord gauche (#282) : seul (3-13), après le
 * trait d'une chaîne (`chainRowIcon`, 16 px plus loin), après le coude d'une fille (`treeChildRowIcon`, 29).
 * Le bouton qui coche s'y centre.
 */
export const MARK_SQUARE_CENTER = { mark: 8, chain: 24, child: 37 } as const

/** La largeur du dessin de la flèche de dépli d'une mère (#282). */
export const TREE_FOLD_PX = 12

/**
 * La flèche de dépli d'une mère (#282), son propre dessin de `TREE_FOLD_PX` × 24, grise : la ligne la pose
 * dans une Box qui grandit entre la marque (16 px, le carré seul) et le #, et l'y centre. Le carré finit à
 * 13 px, 3 avant le bord de sa marque : la flèche se dessine 1,5 px à gauche du milieu, pour tomber au
 * milieu du carré et du #, quelle que soit la largeur d'une cellule (~7,8 ou ~9 pt selon l'app).
 */
export function treeFoldIcon(open: boolean, chevronHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TREE_FOLD_PX}" height="24" viewBox="0 0 ${TREE_FOLD_PX} 24">${innerChevron(TREE_FOLD_PX / 2 - 1.5, 12, 3, open, chevronHex)}</svg>`
}

/**
 * Une tâche seule (#258), `width` × 24 : sa marque, puis la place vide de la flèche ; son # s'aligne sur
 * celui des mères. Dans l'arbre, `TREE_MARK_PX` (#265) ; hors de lui, 32, comme une marque de chaîne (#259).
 */
export function treeAloneRowIcon(mark: string, width: number = TREE_MARK_PX): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24" viewBox="0 0 ${width} 24">${mark.replace(/^<svg /, '<svg x="0" y="0" ')}</svg>`
}

/** La largeur d'une fille de l'arbre (#258, #265) : son carré sous le # de sa mère (`TREE_MARK_PX` et un écart d'une cellule). */
export const TREE_CHILD_PX = 45

/**
 * Une fille de l'arbre par axe (#168), `TREE_CHILD_PX` × 24 : le coude (├, └ pour la dernière) part du
 * carré de sa mère, puis sa marque (carré d'axe ou coche) se pose sous le # de la mère (#258, retouche
 * de Bertrand sur la maquette A).
 */
export function treeChildRowIcon(mark: string, last: boolean, lineHex: string): string {
  const inner = mark.replace(/^<svg /, '<svg x="29" y="0" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TREE_CHILD_PX}" height="24" viewBox="0 0 ${TREE_CHILD_PX} 24"><path d="M8 0V${last ? 12 : 24}M8 12H31" fill="none" stroke="${lineHex}" stroke-width="1.2"/>${inner}</svg>`
}

/**
 * La marque d'une tête de section par sujet (#265, maquette B3) : le carré de l'axe, 14 × 14 sur 16 × 24,
 * sans flèche ; la flèche ne reste qu'aux mères.
 */
export function axisHeadIcon(hex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><rect x="1" y="5" width="14" height="14" rx="3" fill="${hex}"/></svg>`
}

/**
 * Le trait sous une tête de section (#265, maquette B3 choisie par Bertrand) : un accent de 56 px et 2 px à
 * la couleur de la section (l'axe, le ton), prolongé d'un filet de 1 px jusqu'au bout. Dessiné pleine
 * largeur, l'app le ramène à celle du panneau.
 */
export function sectionRuleIcon(accentHex: string, lineHex: string, width = BAR_WIDTH): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="2" viewBox="0 0 ${width} 2" preserveAspectRatio="none"><rect x="56" y="1" width="${Math.max(0, width - 56)}" height="1" fill="${lineHex}"/><rect width="56" height="2" rx="1" fill="${accentHex}"/></svg>`
}

/** L'icône du bandeau d'une section hors sujet (#238, maquette C), au trait, centrée sur 16 × 24. */
export function bandGlyphIcon(glyph: BandGlyph, hex: string): string {
  const icon =
    glyph === 'clock'
      ? clockIcon(hex, 16, STROKE.base)
      : glyph === 'sun'
      ? sunIcon(hex)
      : glyph === 'calendar'
      ? calendarIcon(hex)
      : glyph === 'person'
      ? personIcon(hex, 16, STROKE.base)
      : glyph === 'spark'
      ? sparkIcon(hex)
      : listLineIcon(hex)
  return rowMark(icon)
}

/** Le carré d'une section d'axe (#168), 16 × 24 : un peu plus grand que celui des lignes, sa flèche dedans. */
export function axisBandIcon(hex: string, open: boolean, inkHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 0 16 24"><rect x="1" y="5" width="14" height="14" rx="3" fill="${hex}"/>${innerChevron(8, 12, 3.5, open, inkHex)}</svg>`
}

// L'arbre « Le fil » (#163, maquette A choisie par Bertrand le 2026-10-31) : lignes de 30 px. La
// case à cocher est un bouton du kit à côté (un bouton ne porte pas de dessin) ; la marque garde le
// fil et le rang, un seul dessin par étape.

/** La marque d'une étape de l'arbre (#163), 22 × 30 : le fil de sa mère (arrêté à mi-hauteur sur la dernière) et son rang. */
export function treeStepIcon(o: { rank: number; last: boolean; lineHex: string; textHex: string }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="30" viewBox="0 0 22 30"><path d="M4 0V${o.last ? 15 : 30}" fill="none" stroke="${o.lineHex}" stroke-width="1"/><text x="15" y="18.5" text-anchor="middle" font-family="${FONT}" font-size="${TEXT.chainStep}" font-weight="${TEXT.weight.soft}" fill="${o.textHex}">${o.rank}</text></svg>`
}

/** La marque d'une mère de l'arbre (#163), 16 × 30 : son chevron, déplié ou replié. */
export function treeHeadIcon(o: { open: boolean; chevronHex: string }): string {
  const chevron = chevronIcon(o.chevronHex, o.open, 14).replace(/^<svg /, '<svg x="1" y="8" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="30" viewBox="0 0 16 30">${chevron}</svg>`
}

/** La barre d'avancement d'une mère (#163), 34 px de large : la jauge de 6 px du panneau (#256), le fond `trackHex`, la part faite en `okHex`. */
export function progressIcon(done: number, total: number, okHex: string, trackHex: string): string {
  const w = total === 0 ? 0 : Math.round((34 * done * 10) / total) / 10
  const h = SIZE.bar
  return `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="${h}" viewBox="0 0 34 ${h}"><rect width="34" height="${h}" rx="${RADIUS.bar}" fill="${trackHex}"/>${w > 0 ? `<rect width="${w}" height="${h}" rx="${RADIUS.bar}" fill="${okHex}"/>` : ''}</svg>`
}

/**
 * La jauge des sœurs de la carte Chaîne (#246, maquette B) : une case de 8 px de haut par sœur, dans l'ordre
 * reçu, de la couleur de son état ; la case `index` cerclée. Écart de 3 px, de 1 px quand les cases passent
 * sous 4 px ; une case garde au moins 1 px. Hauteur 12, la place du cercle.
 */
export function sisterGaugeIcon(states: readonly SisterState[], index: number, colors: Record<SisterState | 'ring', string>, width: number): string {
  const n = Math.max(1, states.length)
  const pad = 2
  const room = (gap: number) => (width - 2 * pad - gap * (n - 1)) / n
  const gap = room(3) >= 4 ? 3 : 1
  const cell = Math.max(1, Math.floor(room(gap) * 10) / 10)
  const x = (i: number) => Math.round((pad + i * (cell + gap)) * 10) / 10
  const cells = states.map((s, i) => `<rect x="${x(i)}" y="2" width="${cell}" height="8" rx="1.5" fill="${colors[s]}"/>`).join('')
  const ring =
    index >= 0 && index < states.length
      ? `<rect x="${x(index) - 1.25}" y="0.75" width="${cell + 2.5}" height="10.5" rx="2.5" fill="none" stroke="${colors.ring}" stroke-width="1.5"/>`
      : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="12" viewBox="0 0 ${width} 12">${cells}${ring}</svg>`
}

/**
 * Une jauge de la fiche (#291) : un segment de 6 px par entrée, celui de la fiche (`here`) à 10 px, la suivante
 * (`next`) et le vide (`none`) en contour. Écart de 3 px, de 1 px quand les segments passent sous 4 px ; un
 * segment garde au moins 1 px. Hauteur 10, ou `height` (#343 : la mini-jauge de la famille fait 56 × 6, ses
 * segments gardent 1 px de marge au lieu de 2).
 */
export function gaugeIcon(kinds: readonly GaugeKind[], colors: Record<GaugeKind | 'ring', string>, width: number, height = 10): string {
  const n = Math.max(1, kinds.length)
  const room = (gap: number) => (width - gap * (n - 1)) / n
  const gap = room(3) >= 4 ? 3 : 1
  const cell = Math.max(1, Math.floor(room(gap) * 10) / 10)
  const x = (i: number) => Math.round(i * (cell + gap) * 10) / 10
  const pad = height >= 10 ? 2 : 1
  const seg = height - 2 * pad
  const rx = Math.min(3, seg / 2)
  const segs = kinds
    .map((k, i) => {
      if (k === 'here') return `<rect x="${x(i)}" y="0" width="${cell}" height="${height}" rx="${Math.min(3, height / 2)}" fill="${colors.here}"/>`
      if (k === 'next' || k === 'none')
        return `<rect x="${x(i) + 0.75}" y="${pad + 0.75}" width="${Math.max(1, cell - 1.5)}" height="${seg - 1.5}" rx="${(seg - 1.5) / 2}" fill="none" stroke="${colors[k]}" stroke-width="1.5"/>`
      return `<rect x="${x(i)}" y="${pad}" width="${cell}" height="${seg}" rx="${rx}" fill="${colors[k]}"/>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${segs}</svg>`
}

// La famille au pied de la fiche (#343 ; #368, maquette A) : l'arbre de la liste, trait pour trait. La tête et la
// mère ont une marque de 24 px centrée à x 8, comme le carré de la liste ; une fille, le dessin d'une fille de
// l'arbre (`treeChildRowIcon`) : coude et case en UN SEUL dessin, car deux dessins côte à côte dans un groupe sans
// boîte s'empilaient au bureau (le coude une demi-ligne au-dessus de sa case, capture de BBR du 2026-11-06).

/** La largeur de la marque de la tête et de la mère de la famille (#343). */
export const FAMILY_MARK_PX = 24

/** La flèche de dépli d'une section du pied de la fiche (#343), 24 × 24, centrée à x 8 (#368), grise. */
export function familyChevronIcon(hex: string, open: boolean): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FAMILY_MARK_PX}" height="24" viewBox="0 0 ${FAMILY_MARK_PX} 24">${innerChevron(8, 12, 3, open, hex)}</svg>`
}

/** Le carré de la mère (#343 ; #368 : celui de la liste, `squareRowIcon`, 10 px à x 3), 24 × 24 : d'où part le tronc. */
export function familyLeadIcon(hex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FAMILY_MARK_PX}" height="24" viewBox="0 0 ${FAMILY_MARK_PX} 24"><rect x="3" y="7" width="10" height="10" rx="${RADIUS.square}" fill="${hex}"/></svg>`
}

/**
 * La case d'une ligne de la famille (#368, maquette A) : celle de la liste, le carré d'axe pour une ouverte, le
 * carré coché pour une faite ou une annulée (comme `checkedMark` des lignes de la liste).
 */
export function familyCase(hex: string, state: 'done' | 'cancelled' | 'live' | 'blocked' | 'open', inkHex: string): string {
  return state === 'done' || state === 'cancelled' ? squareCheckRowIcon(hex, inkHex) : squareRowIcon(hex)
}

/**
 * La marque d'une fille de la famille (#368, maquette A), `TREE_CHILD_PX` × 24, un seul dessin : dans un arbre,
 * celui d'une fille de la liste (le coude ├, └ pour la dernière, puis sa case sous le titre de la mère) ; hors
 * d'un arbre (« Sa chaîne »), la case à la même place, sans tronc ni coude.
 */
export function familyRowIcon(mark: string, link: 'mid' | 'last' | 'none', lineHex: string): string {
  if (link !== 'none') return treeChildRowIcon(mark, link === 'last', lineHex)
  const inner = mark.replace(/^<svg /, '<svg x="29" y="0" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TREE_CHILD_PX}" height="24" viewBox="0 0 ${TREE_CHILD_PX} 24">${inner}</svg>`
}

/** Les tâches nées d'un retour de l'app (`feedback:`) : une bulle de parole, pleine, sur 16 px. */
export function bubbleIcon(hex: string, size = 16): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 16 16"><path d="M3.5 3h9a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11H3.5A1.5 1.5 0 0 1 2 9.5v-5A1.5 1.5 0 0 1 3.5 3z" fill="${hex}"/></svg>`
}

/** La coche d'une tâche faite, centrée sur 24 px de haut. */
export function checkRowIcon(hex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24" viewBox="0 -6 24 36"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="${hex}" stroke-width="${STROKE.check}" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

/**
 * Un Svg sans largeur prend celle de son dessin, « jusqu'à la place » : dessiné un peu plus large
 * que le panneau et étiré sans garder ses proportions, il remplit toute la largeur. Le panneau ne
 * dit sa largeur qu'en colonnes de police mono ; 9 px par colonne la dépasse toujours un peu.
 */
export function fullWidth(columns: number): number {
  return Math.max(BAR_WIDTH, Math.round(columns * 9))
}

/**
 * Le fondu d'un cadre coupé (#205, maquette A) : un dégradé de la couleur du cadre, transparent en haut,
 * plein en bas, sur une ligne et demie ; posé sur la dernière ligne, il la fait pâlir. Pleine largeur.
 */
export function fadeIcon(hex: string, width = BAR_WIDTH, height = 30): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex}" stop-opacity="0"/><stop offset="1" stop-color="${hex}" stop-opacity="1"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#f)"/></svg>`
}

/**
 * La flèche d'un cadre coupé (#205, choix de BBR : « une fleche qui annonce l'expand », nette sur le fondu) :
 * le chevron vers le bas (ouvrir) ou le haut (replier), à droite d'un aplat de la couleur du cadre qui
 * s'efface vers la gauche, pour qu'aucun mot de la ligne fondue ne passe dessous. 40 × 20.
 */
export function foldArrowIcon(o: { fg: string; bg: string; up: boolean }): string {
  const chevron = o.up ? 'M6 15l6-6 6 6' : 'M6 9.5l6 6 6-6'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${o.bg}" stop-opacity="0"/><stop offset="1" stop-color="${o.bg}" stop-opacity="1"/></linearGradient></defs><rect width="16" height="20" fill="url(#a)"/><rect x="16" width="24" height="20" fill="${o.bg}"/><g transform="translate(22 2)" fill="none" stroke="${o.fg}" stroke-width="${STROKE.base}" stroke-linecap="round" stroke-linejoin="round"><path d="${chevron}" transform="scale(0.667)"/></g></svg>`
}

/**
 * Le compteur de l'encart « Annuler » (#556, #596, maquette A) : « N s » aligné à droite, à chiffres fixes, qui
 * passe d'une seconde à l'autre par SMIL (`<set>` de `visibility`), sans redessiner le panneau. Un texte par
 * valeur : la courante visible d'emblée, les autres cachées jusqu'à leur tour. Sans SMIL (image fixe), il montre
 * ce qui restait au dernier dessin.
 */
export function undoCountIcon(hex: string, remainingMs: number, width = 28, height = 16): string {
  const secs = (ms: number) => `${(ms / 1000).toFixed(3)}s`
  const text = (n: number, hidden: boolean, sets: string) =>
    `<text x="${width}" y="${height - 4}" text-anchor="end" font-size="12" font-family="-apple-system, system-ui, sans-serif" style="font-variant-numeric:tabular-nums" fill="${hex}"${hidden ? ' visibility="hidden"' : ''}>${n} s${sets}</text>`
  const set = (to: 'visible' | 'hidden', at: number) => `<set attributeName="visibility" to="${to}" begin="${secs(at)}" fill="freeze"/>`
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
  if (remainingMs <= 0) return `${open}${text(0, false, '')}</svg>`
  const top = Math.ceil(remainingMs / 1000)
  const parts: string[] = []
  for (let n = top; n >= 1; n--) {
    const hideAt = n === 1 ? remainingMs : remainingMs - (n - 1) * 1000
    if (n === top) parts.push(text(n, false, set('hidden', hideAt)))
    else parts.push(text(n, true, set('visible', remainingMs - n * 1000) + set('hidden', hideAt)))
  }
  return `${open}${parts.join('')}</svg>`
}

/** Le filet au-dessus de la ligne de filtre : 1 px, pleine largeur. */
export function ruleIcon(hex: string, width = BAR_WIDTH): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="1" viewBox="0 0 ${width} 1" preserveAspectRatio="none"><rect width="${width}" height="1" fill="${hex}"/></svg>`
}

/** Largeur de dessin de la barre par défaut : le panneau de 400 px moins ses marges. */
export const BAR_WIDTH = 384

/** #472 : la largeur d'une pastille sur une ligne du panneau de 400 px, sa rangée en retrait d'une cellule de chaque côté. */
export const PANE_PILL_MAX = BAR_WIDTH - 16

type BarSegment = { name?: string; hex: string; n: number; dim?: boolean }

/** La géométrie de la barre : la place de chaque segment non vide, en unités de dessin. */
function barLayout(segments: BarSegment[], width: number): { segment: BarSegment; x: number; w: number }[] {
  const shown = segments.filter(s => s.n > 0)
  const total = shown.reduce((a, s) => a + s.n, 0)
  if (total === 0) return []
  const room = width - BAR_GAP * (shown.length - 1)
  let x = 0
  return shown.map(segment => {
    const w = Math.max((segment.n / total) * room, BAR_MIN)
    const placed = { segment, x, w }
    x += w + BAR_GAP
    return placed
  })
}

const BAR_GAP = 3
const BAR_MIN = 3

/**
 * La barre de composition : segments de 6 px de haut, rx 3, 3 px entre segments, largeur
 * proportionnelle au nombre de tâches, 3 px au moins. Un segment `dim` (filtre sur un autre axe)
 * passe à l'opacité 0,3.
 */
function barIconRaw(segments: BarSegment[], empty: string, width = BAR_WIDTH): string {
  const height = 6
  const frame = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${body}</svg>`
  const layout = barLayout(segments, width)
  if (layout.length === 0) return frame(`<rect width="${width}" height="${height}" rx="${RADIUS.bar}" fill="${empty}" opacity="${MIX.track}"/>`)
  return frame(
    layout
      .map(({ segment, x, w }) => {
        const opacity = segment.dim ? ` opacity="${MIX.track}"` : ''
        return `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${height}" rx="${RADIUS.bar}" fill="${segment.hex}"${opacity}/>`
      })
      .join(''),
  )
}

export const barIcon = memo(barIconRaw)

/** Les zones de clic de la barre : le bord droit de chaque segment, au milieu de l'écart, en part de la largeur. */
export function barCuts(segments: BarSegment[], width = BAR_WIDTH): { cuts: number[]; names: string[] } {
  const layout = barLayout(segments, width)
  return {
    cuts: layout.map(({ x, w }) => Math.min((x + w + BAR_GAP / 2) / width, 1)),
    names: layout.map(({ segment }) => segment.name ?? ''),
  }
}

/**
 * La barre d'étapes d'une session (#143, maquette C + A) : un segment par étape, 1 px entre eux, 2 px
 * au moins chacun (la barre s'élargit au-delà de `width`) ; vert fait, bleu en cours (orange quand la
 * session t'attend, bleu-vert quand sa branche attend sa fusion, #191), `sel` à faire ; toute violette
 * quand la tâche est toute finie (#145).
 */
export function stepsBarIcon(
  palette: Palette,
  segments: readonly StepSegment[],
  opts: { width: number; height?: number; waiting?: boolean; merging?: boolean; finished?: boolean },
): { source: string; width: number; height: number } {
  const height = opts.height ?? 6
  const gap = 1
  const n = Math.max(1, segments.length)
  const width = Math.max(opts.width, n * 2 + (n - 1) * gap)
  const w = (width - (n - 1) * gap) / n
  // Toute finie, toute violette ; la session t'attend, l'étape en cours orange (#145).
  const fill = (s: StepSegment) =>
    opts.finished ? palette.finished : s === 'done' ? palette.ok : s === 'now' ? (opts.waiting ? palette.block : opts.merging ? palette.wait : palette.live) : palette.sel
  const body = segments
    .map((s, i) => `<rect x="${(i * (w + gap)).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${height}" rx="${Math.min(RADIUS.bar, height / 2)}" fill="${fill(s)}"/>`)
    .join('')
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
    width,
    height,
  }
}

/**
 * La jauge fine du contexte d'une session (#157) : le fond gris, la part utilisée à la couleur du seuil
 * (bleu, orange, rouge), pleine au-delà de la fenêtre.
 */
export function contextBarIcon(
  palette: Palette,
  view: ContextView,
  opts: { width: number; height: number; top?: number },
): { source: string; width: number; height: number } {
  const { width, height } = opts
  // `top` : des px transparents au-dessus de la barre, l'écart sous la jauge d'étapes de la bande (#241).
  const top = opts.top ?? 0
  const full = height + top
  const rx = Math.min(RADIUS.bar, height / 2)
  const used = (Math.min(100, Math.max(0, view.percent)) * width) / 100
  const fill = view.tone === 'full' ? palette.late : view.tone === 'high' ? palette.block : palette.live
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${full}" viewBox="0 0 ${width} ${full}"><rect x="0" y="${top}" width="${width}" height="${height}" rx="${rx}" fill="${palette.sel}"/>${used > 0 ? `<rect x="0" y="${top}" width="${used.toFixed(1)}" height="${height}" rx="${rx}" fill="${fill}"/>` : ''}</svg>`,
    width,
    height: full,
  }
}

/**
 * Le rail d'une rangée du fil des étapes de la fiche (#214, maquette A) : 16 px de large, le demi-trait
 * du haut et du bas (vert quand l'étape qu'il suit est faite, gris sinon, absent sans étape), puis le
 * point : disque vert coché, anneau et cœur à la couleur du ton (bleu en cours, orange t'attend,
 * bleu-vert à fusionner), cercle à faire. Sans `node`, le trait seul (la rangée de la question).
 */
export function stepRailIcon(
  palette: Palette,
  o: { node?: StepSegment; top?: StepSegment; bottom?: StepSegment; tone?: string; height?: number },
): { source: string; width: number; height: number } {
  const width = 16
  const height = o.height ?? 28
  const mid = height / 2
  const stroke = (s: StepSegment) => (s === 'done' ? palette.ok : palette.sel)
  // Le trait s'arrête sous l'anneau d'un rond creux : il n'a plus de disque à la couleur du fond pour le cacher (RM-847).
  const gap = o.node === 'now' ? 7 : o.node === 'todo' ? 5.5 : 0
  const top = o.top ? `<rect x="7" y="0" width="2" height="${mid - gap}" fill="${stroke(o.top)}"/>` : ''
  const bottom = o.bottom ? `<rect x="7" y="${mid + gap}" width="2" height="${height - mid - gap}" fill="${stroke(o.bottom)}"/>` : ''
  const tone = o.tone ?? palette.live
  const node =
    o.node === 'done'
      ? `<circle cx="8" cy="${mid}" r="7" fill="${palette.ok}"/><path d="M4.8 ${mid + 0.2}l2.1 2.1 4.3-4.4" fill="none" stroke="${palette.bg}" stroke-width="${STROKE.base}" stroke-linecap="round" stroke-linejoin="round"/>`
      : o.node === 'now'
        ? `<circle cx="8" cy="${mid}" r="7" fill="none" stroke="${tone}" stroke-width="2"/><circle cx="8" cy="${mid}" r="3" fill="${tone}"/>`
        : o.node === 'todo'
          ? `<circle cx="8" cy="${mid}" r="5.5" fill="none" stroke="${palette.text3}" stroke-width="1.4"/>`
          : ''
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${top}${bottom}${node}</svg>`,
    width,
    height,
  }
}

/** La couleur d'une passe de livraison (#480) : les tons des jauges, violet publiée, turquoise fusionnée, bleu au travail. */
const passInk = (tone: Pass['tone'], palette: Palette) => ({ pub: palette.finished, merge: palette.wait, live: palette.live, next: palette.text3 })[tone]

/** Le point d'une passe, centré en (`cx`, `cy`), 8 px : plein à son ton, cercle creux text3 de 1,5 px pour une passe à venir. */
const passDot = (tone: Pass['tone'], cx: number, cy: number, palette: Palette) =>
  tone === 'next'
    ? `<circle cx="${cx}" cy="${cy}" r="3.25" fill="none" stroke="${palette.text3}" stroke-width="1.5"/>`
    : `<circle cx="${cx}" cy="${cy}" r="4" fill="${passInk(tone, palette)}"/>`

/**
 * Les points des livraisons d'une tâche (#480, option A) : une rangée, un point de 8 px par passe, 3 px d'écart,
 * dans un seul dessin ; le nom de chaque passe se lit dans l'`alt` que pose l'appelant.
 */
export function deliveryDotsIcon(passes: readonly Pass[], palette: Palette): { source: string; width: number; height: number } {
  const n = Math.max(1, passes.length)
  const width = n * 8 + (n - 1) * 3
  const body = passes.map((p, i) => passDot(p.tone, i * 11 + 4, 4, palette)).join('')
  return { source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="8" viewBox="0 0 ${width} 8">${body}</svg>`, width, height: 8 }
}

/**
 * Le fil d'une rangée « Livraison N » de la fiche (#480, maquette V2 « le fil »), 16 × 28 px, la hauteur d'une rangée
 * de champ (`SIZE.strut.field`), le filet de 1 px de la carte s'insérant entre deux : le point centré, un trait
 * de 1,5 px vers le haut (sauf `first`) et vers le bas (sauf `last`), à 70 % de text3, qui touche le bord de la rangée
 * pour rejoindre celui de la voisine à travers le filet de la carte ; pointillé vers une passe à venir (le trait du haut
 * d'une passe `next`, celui du bas quand `nextDashed`).
 */
export function deliveryRailIcon(tone: Pass['tone'], link: 'first' | 'mid' | 'last', nextDashed: boolean, palette: Palette): { source: string; width: number; height: number } {
  const width = 16
  const height = SIZE.strut.field
  const mid = height / 2
  const rail = (y1: number, y2: number, dashed: boolean) =>
    `<line x1="8" y1="${y1}" x2="8" y2="${y2}" stroke="${palette.text3}" stroke-width="1.5" stroke-opacity="0.7"${dashed ? ' stroke-dasharray="2 2"' : ''}/>`
  const up = link === 'first' ? '' : rail(0, mid - 4, tone === 'next')
  const down = link === 'last' ? '' : rail(mid + 4, height, nextDashed)
  return { source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${up}${down}${passDot(tone, 8, mid, palette)}</svg>`, width, height }
}

/** La marque d'une étape dans la carte (#143) : disque vert coché, roue bleue immobile, cercle à faire. */
export function stepIcon(palette: Palette, status: StepSegment, size = 16): string {
  if (status === 'done') {
    return svg(size, 16, `<circle cx="8" cy="8" r="7" fill="${palette.ok}"/><path d="M4.8 8.2l2.1 2.1 4.3-4.4" fill="none" stroke="${palette.bg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`)
  }
  if (status === 'now') return spinnerIcon(palette.live, size)
  return svg(size, 16, `<circle cx="8" cy="8" r="6" fill="none" stroke="${palette.text3}" stroke-width="1.4"/>`)
}

/** La taille d'une case du calendrier de l'édition en lot (#316), en px. */
export const DAY_CELL_PX = { width: 26, height: 22 } as const

/**
 * Une case du calendrier de l'édition en lot (#316, maquette C1) : le numéro du jour, centré ;
 * aujourd'hui cerclé (`ring`), un point sous un jour où une tâche choisie est déjà due (`dot`).
 */
export function calendarDayIcon(o: { day: number; ink: string; ring?: string; dot?: string; bold?: boolean }): string {
  const { width: w, height: h } = DAY_CELL_PX
  const ring = o.ring ? `<rect x="1.5" y="0.5" width="${w - 3}" height="${h - 1}" rx="6" fill="none" stroke="${o.ring}" stroke-width="1"/>` : ''
  const dot = o.dot ? `<circle cx="${w / 2}" cy="${h - 3}" r="2" fill="${o.dot}"/>` : ''
  const text = `<text x="${w / 2}" y="${o.dot ? 10 : 11}" dominant-baseline="central" text-anchor="middle" font-family="${FONT}" font-size="${TEXT.pill}" font-weight="${o.bold ? TEXT.weight.strong : 400}" fill="${o.ink}" style="font-variant-numeric:tabular-nums">${o.day}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${ring}${text}${dot}</svg>`
}

/** La couleur d'une part du donut de la durée (#314) : t'attend en orange, fusion en violet, travail en bleu, tests en rouge, repos en gris. */
const DONUT_TONE: Record<DurationKind, keyof Palette> = { bbr: 'block', merge: 'finished', work: 'live', tests: 'late', idle: 'sel' }
/** L'épaisseur de l'anneau, en part du côté. */
const DONUT_RING = 0.22

/**
 * Le petit donut de la durée d'une tâche (#314, maquette A1) : un arc par part, dans le sens horaire depuis midi,
 * séparés d'un fin vide ; `pick`, la part cliquée garde sa couleur et les autres pâlissent.
 */
export function donutIcon(palette: Palette, parts: readonly { kind: DurationKind; ms: number }[], size: number, pick?: number): string {
  const c = size / 2
  const width = size * DONUT_RING
  const r = c - width / 2
  const round = 2 * Math.PI * r
  const sum = parts.reduce((a, p) => a + Math.max(0, p.ms), 0) || 1
  const gap = parts.length > 1 ? 1.5 : 0
  let at = 0
  const arcs = parts.map((p, i) => {
    const length = (Math.max(0, p.ms) / sum) * round
    const drawn = Math.max(0.5, length - gap)
    const dim = pick !== undefined && pick !== i ? ' stroke-opacity="0.35"' : ''
    const arc = `<circle cx="${c}" cy="${c}" r="${r.toFixed(2)}" fill="none" stroke="${palette[DONUT_TONE[p.kind]]}"${dim} stroke-width="${width.toFixed(2)}" stroke-dasharray="${drawn.toFixed(2)} ${(round - drawn).toFixed(2)}" stroke-dashoffset="${(-at).toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>`
    at += length
    return arc
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${arcs.join('')}</svg>`
}

/** La pastille d'une part dans la légende du donut (#314). */
export function donutDotIcon(palette: Palette, kind: DurationKind, size = 8): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${RADIUS.square}" fill="${palette[DONUT_TONE[kind]]}"/></svg>`
}

/** L'écart entre deux cases de la grille d'activité, et leur pas, en px (#335). */
const GRID_GAP = 2
const GRID_PITCH = { min: 7, max: 13 } as const
/** La largeur d'un signe du texte de la grille, au plus juste, pour caler la légende sur le bord droit. */
const GRID_CHAR = 0.56

/**
 * La grille d'activité de l'accueil de Maestro (#335, maquette A retouchée) : un an entier, une colonne par
 * semaine (53), une ligne par jour, du lundi en haut au dimanche en bas, la semaine en cours à droite ; sans
 * noms de mois ni de jours. Dessous, calés sur la première colonne, le total de l'année et, au bout,
 * « moins ■■■■ plus ». Au survol d'une case (dessin interactif, CSS `:hover`), son jour et son chiffre
 * prennent la place du total, et la case se cerne de `ring`. `fills` : rien, puis les trois paliers.
 * `days` part d'un lundi ; la largeur rendue suit le pas entier des cases, au plus `width`.
 */
export function activityGridIcon(o: {
  days: readonly { when: string; done: number; added: number; doneTier: number; addedTier: number }[]
  mode: ActivityMode
  total: string
  fills: readonly [string, string, string, string]
  ink: string
  strong: string
  ring: string
  width: number
}): string {
  const weeks = Math.max(1, Math.ceil(o.days.length / 7))
  const pitch = Math.min(GRID_PITCH.max, Math.max(GRID_PITCH.min, Math.floor((o.width + GRID_GAP) / weeks)))
  const cell = pitch - GRID_GAP
  const width = weeks * pitch - GRID_GAP
  const font = TEXT.pill
  const gridH = 7 * pitch - GRID_GAP
  const base = gridH + 6 + Math.round(font * 0.8)
  const height = gridH + 6 + font + 4
  const radius = Math.min(RADIUS.square, cell / 3).toFixed(1)
  const text = (x: number, label: string, extra = '') =>
    `<text x="${x}" y="${base}"${extra} font-family="${FONT}" font-size="${font}" fill="${o.ink}">${label}</text>`
  const cells = o.days.map((d, i) => {
    const n = o.mode === 'done' ? d.done : d.added
    const tier = o.mode === 'done' ? d.doneTier : d.addedTier
    const tip = `<tspan font-weight="600" fill="${o.strong}">${escapeXml(d.when)}</tspan> : ${escapeXml(activityCount(n, o.mode))}`
    return `<g class="d"><rect x="${Math.floor(i / 7) * pitch}" y="${(i % 7) * pitch}" width="${cell}" height="${cell}" rx="${radius}" fill="${o.fills[tier] ?? o.fills[0]}"/>${text(0, tip, ' class="t"')}</g>`
  })
  // La légende au bout de la ligne : « plus » sur le bord droit, ses quatre cases, puis « moins ».
  const plus = width - Math.ceil(4 * font * GRID_CHAR)
  const swatch = 8
  const swatches = o.fills.map((hex, i) => `<rect x="${plus - 4 - (4 - i) * (swatch + 2) + 2}" y="${base - swatch}" width="${swatch}" height="${swatch}" rx="${RADIUS.square}" fill="${hex}"/>`)
  const less = plus - 4 - 4 * (swatch + 2) - 2
  const style = `<style>.t{visibility:hidden}.d:hover .t{visibility:visible}svg:has(.d:hover) .tot{visibility:hidden}.d:hover rect{stroke:${o.ring};stroke-width:1.2}</style>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${style}${text(0, escapeXml(o.total), ' class="tot"')}${text(less, 'moins', ' text-anchor="end"')}${swatches.join('')}${text(width, 'plus', ' text-anchor="end"')}${cells.join('')}</svg>`
}

/** Les couleurs des paliers de la grille (#335) : rien (`sel`), puis `hex` mêlé au fond aux parts de `MIX.activity`, puis plein. */
export function activityFills(hex: string, p: Pick<Palette, 'sel' | 'clear'>): [string, string, string, string] {
  return [p.sel, mixOver(hex, p.clear, MIX.activity[0]), mixOver(hex, p.clear, MIX.activity[1]), hex]
}
