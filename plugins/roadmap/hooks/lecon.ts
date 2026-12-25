// RM-732, lot D : la leçon d'un outil en défaut. Un compte rendu « prête à fusionner » qui cite un défaut d'outil ou de
// plateforme sans dire où la leçon est rangée reçoit un rappel : elle se perdrait à la clôture. Fonctions pures ;
// l'appelant (socle.tsx au Mac, cloud.tsx en VM) juge que le message est « prête » et lit les fichiers de la branche.
import { RANGEMENT_LIGNE, RIEN_A_RANGER } from './lecture'

const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, 'iu')

const TOOL = word("app|moteur|kit|claude code|github|api|connecteurs?|vm|outils?|macos")
const DEFECT = word("bugs?|bogues?|défauts?|défaillances?|pannes?|refus|refus(?:e|é|ée|és|ées|ent|er|ait)|plant(?:e|é|ée|és|ées|ent|er|ait|age)s?|contourn\\p{L}*|écueils?|pièges?|limites?")
/** « par défaut », « à défaut » : un réglage, pas un défaut. */
const SET_BY_DEFAULT = /(?<![\p{L}])(?:par|à) défaut(?![\p{L}])/giu
const NOTHING = word('aucune?|rien')

/** Sans gras, puce, casse ni accents : de quoi reconnaître le début d'une ligne. */
const plain = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[*_`>]/g, '').replace(/^\s*(?:[-+•]|#+|\d+[.)])\s+/, '').trim().toLowerCase()

const BULLET = /^\s*(?:[-*+•]|\d+[.)])\s+/

/** Les unités lues : chaque puce entière, chaque phrase du reste ; sans bloc de code ni « Hors de ma tâche ». */
function units(text: string): string[] {
  const out: string[] = []
  let paragraph: string[] = []
  let bullet: string[] = []
  let fenced = false
  let outOfTask = false
  const flush = () => {
    if (bullet.length > 0) out.push(bullet.join(' '))
    if (paragraph.length > 0) out.push(...paragraph.join(' ').split(/(?<=[.!?…])\s+/))
    bullet = []
    paragraph = []
  }
  for (const raw of text.split('\n')) {
    if (/^\s*(?:```|~~~)/.test(raw)) {
      flush()
      fenced = !fenced
      continue
    }
    if (fenced) continue
    const line = raw.trim()
    if (line === '') {
      flush()
      outOfTask = false
      continue
    }
    const head = plain(line)
    if (head.startsWith('hors de ma tache')) {
      flush()
      // Un titre seul emporte les puces qui le suivent.
      outOfTask = /^hors de ma tache\s*:?$/.test(head)
      continue
    }
    if (BULLET.test(raw)) {
      flush()
      if (!outOfTask) bullet = [line.replace(BULLET, '')]
      continue
    }
    if (outOfTask) continue
    if (bullet.length > 0 && /^\s/.test(raw)) bullet.push(line)
    else {
      if (bullet.length > 0) flush()
      paragraph.push(line)
    }
  }
  flush()
  return out
}

/** La leçon dite : une ligne « Rangé dans … » (ou celle du projet) ou « Rien à ranger », un « Leçon : » devant ou non. */
function said(text: string, line: string | undefined): boolean {
  const starts = [RANGEMENT_LIGNE, line, RIEN_A_RANGER].flatMap(s => (s ? [plain(s)] : []))
  return text.split('\n').map(plain).some(l => starts.some(s => l.startsWith(s) || [': ', '. ', '; '].some(sep => l.includes(`${sep}${s}`))))
}

/** Un fichier où la prochaine session lit la leçon ; l'architecture, les plans et les décisions n'en sont pas. */
function isLessonFile(path: string): boolean {
  if (/(^|\/)docs\/(plans|decisions)\/|(^|\/)docs\/architecture\.md$/.test(path)) return false
  return /(^|\/)CLAUDE\.md$|(^|\/)fiches\/|(^|\/)docs\/guides\/|(^|\/)(?:regles|rules)\/|(^|\/)[^/]*(pi[eè]ge|[eé]cueil|m[eé]moire|memory)[^/]*$/iu.test(path.normalize('NFC'))
}

/**
 * La phrase du compte rendu qui cite un défaut d'outil, quand rien ne dit sa leçon rangée : ni ligne (`line` : celle du
 * projet), ni fichier de leçon parmi les fichiers de la branche.
 */
export function lessonGap(o: { text: string; files: readonly string[]; line?: string }): string | undefined {
  if (o.files.some(isLessonFile) || said(o.text, o.line)) return undefined
  return units(o.text).find(unit => {
    // Un nom de fichier ou de test entre accents graves ne nomme ni outil ni défaut.
    const read = unit.replace(/`[^`]*`/g, ' ').replace(/[’]/g, "'").replace(SET_BY_DEFAULT, ' ')
    return TOOL.test(read) && DEFECT.test(read) && !NOTHING.test(read)
  })?.trim()
}

export function lessonReminder(phrase: string, line: string = RANGEMENT_LIGNE): string {
  const short = phrase.length > 200 ? `${phrase.slice(0, 199)}…` : phrase
  return [
    `Plugin roadmap (RM-732) : ton compte rendu cite un défaut d'outil, « ${short} », sans dire où sa leçon est rangée : elle se perdrait à la clôture.`,
    `Range-la là où la prochaine session la lira (le fichier de « Pièges » que nomme CLAUDE.md, ou une fiche), puis dis-le en une ligne de ton compte rendu (en cloud, dans un commentaire de ta PR) : « ${line} <chemin> » ou « ${RIEN_A_RANGER} ». Maestro la recopie dans \`fiche\` du bilan.`,
    `Si ce n'est pas un défaut d'outil, écris « ${RIEN_A_RANGER} » et termine.`,
  ].join('\n')
}
