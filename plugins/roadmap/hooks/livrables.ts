// Le fichier qu'une session écrit pour sa task (RM-299) : le reconnaître et écrire les rappels. Module pur, sans
// appel au moteur ; les règles sont dans docs/plans/feat-brouillon-rattache-a-sa-task/spec.md (« Quels fichiers »).

import { draftPreview, isDocumentPath, isMockupPage, isPreviewable } from './parse'
import type { Task } from './parse'

/** Où un chemin relatif peut compter : dossier de livrables, documentation, ailleurs (un email possible), ou jamais. */
export type OutputPlace = 'deliverable' | 'doc' | 'other' | 'never'

const NEVER_NAMES = /^(readme.*|contrat|claude|agents|changelog)$/
const NEVER_WORDS = new Set(['modele', 'modeles', 'template', 'templates', 'fixture', 'fixtures', 'test', 'tests', 'exemple', 'exemples', 'example', 'examples', 'essai', 'essais', 'source', 'sources', 'archive', 'archives'])
const DELIVERABLE_WORDS = new Set(['livrable', 'livrables', 'deliverable', 'deliverables'])
const DOC_DIRS = new Set(['docs', 'doc', 'documentation'])

/** Les mots d'un nom de dossier, sans casse ni accent (les accents ôtés avant la coupe, sinon ils couperaient). */
const words = (segment: string) => segment.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean)

export function outputPlace(rel: string): OutputPlace {
  // Absolu : hors du projet.
  if (rel.startsWith('/') || !isDocumentPath(rel) || isMockupPage(rel)) return 'never'
  const parts = rel.split('/').filter(p => p !== '' && p !== '.')
  const file = (parts.at(-1) ?? '').toLowerCase()
  const dirs = parts.slice(0, -1)
  if (parts.some(p => p.startsWith('.'))) return 'never'
  if (file === 'plan.md' || NEVER_NAMES.test(file.replace(/\.[^.]*$/, ''))) return 'never'
  if (dirs[0] === 'roadmap' || `${dirs.join('/')}/`.startsWith('docs/plans/inbox/')) return 'never'
  // Une décision n'est pas un livrable (RM-856).
  if (`${dirs.join('/')}/`.startsWith('docs/decisions/')) return 'never'
  if (dirs.some(d => d === '_fixe' || words(d).some(w => NEVER_WORDS.has(w)))) return 'never'
  if (dirs.some(d => words(d).some(w => DELIVERABLE_WORDS.has(w)))) return 'deliverable'
  return dirs.some(d => DOC_DIRS.has(d.toLowerCase())) ? 'doc' : 'other'
}

/** Un email à envoyer : destinataire et objet, sans expéditeur (un email reçu et recopié porte le sien, #242). */
function isOutgoingEmail(rel: string, text: string | undefined): boolean {
  if (!text || !isPreviewable(rel)) return false
  const { fields, title } = draftPreview(text)
  return fields.to !== undefined && title !== undefined && fields.from === undefined
}

/** Un fichier écrit est-il une sortie de la task ? `text` : son contenu s'il se lit ; `fresh` : créé par la session ; `code` : task de code. */
export function isOutput(o: { rel: string; text?: string; fresh: boolean; code: boolean }): boolean {
  const place = outputPlace(o.rel)
  if (place === 'never') return false
  if (place === 'deliverable' || isOutgoingEmail(o.rel, o.text)) return true
  return place === 'doc' && o.code && o.fresh
}

/** Le chemin à écrire sur la ligne : relatif au worktree, sinon à la racine du projet, sinon au dossier de la roadmap ; absolu ailleurs. */
export function writtenPath(abs: string, o: { root: string; base: string; dir: string }): string {
  for (const folder of [o.root, o.base, o.dir]) {
    const head = folder.replace(/\/+$/, '')
    if (head !== '' && abs.startsWith(`${head}/`)) return abs.slice(head.length + 1)
  }
  return abs
}

/** Un chemin sans `./`, `..` résolus ni barre finale ; absolu s'il l'était. */
function normalPath(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..' && out.length > 0 && out.at(-1) !== '..') out.pop()
    else out.push(part)
  }
  return `${path.startsWith('/') ? '/' : ''}${out.join('/')}`
}

/** Déjà cité par une ligne (livrable, pj, fiche, ou sous spec), ouverte ou close ; `dir` : le dossier de la roadmap, d'où un chemin peut aussi partir. */
export function isListed(tasks: readonly Task[], rel: string, abs: string, dir: string): boolean {
  const a = normalPath(abs)
  // Dans un worktree, la même place dans le dossier principal, où vit la roadmap.
  const main = a.replace(/\/\.claude\/worktrees\/[^/]+/, '')
  const here = [normalPath(rel), a, writtenPath(main, { root: '', base: '', dir })]
  const same = (value: string) => here.includes(normalPath(value))
  const under = (spec: string) => {
    // `…/<chantier>/spec.md` couvre aussi son dossier ; à même `docs/`, elle ne couvre qu'elle.
    const v = normalPath(spec).replace(/(\/[^/]+)\/spec\.md$/, '$1')
    return v !== '' && here.some(p => p.startsWith(`${v}/`))
  }
  return tasks.some(t =>
    [...(t.livrable ?? []), ...(t.pj ?? []), ...(t.fiche ? [t.fiche] : [])].some(same) ||
    (t.spec !== undefined && (same(t.spec) || under(t.spec))))
}

/** `<<EOF`, `<<-EOF`, `<<'EOF'` ; pas `<<<`. */
const HEREDOC = /^<<(-?)\s*(['"\\]?)([\w.-]+)['"]?/

/** Les mots d'une commande : guillemets et `\` honorés, coupés aussi aux opérateurs du shell. */
function shellWords(command: string): { word: string; first: boolean }[] {
  const out: { word: string; first: boolean }[] = []
  let word = ''
  let first = true
  // Les heredocs ouverts sur la ligne : leur corps, du texte, se saute à la fin de celle-ci.
  const bodies: { delim: string; strip: boolean }[] = []
  const end = () => {
    if (word === '') return
    out.push({ word, first })
    word = ''
    first = false
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!
    const opened = c === '<' && command[i - 1] !== '<' ? HEREDOC.exec(command.slice(i, i + 200)) : null
    if (opened) {
      end()
      bodies.push({ delim: opened[3]!, strip: opened[1] === '-' })
      i += opened[0].length - 1
      continue
    }
    if (c === '\n' && bodies.length > 0) {
      for (const { delim, strip } of bodies.splice(0)) {
        for (let at = i, line: string | undefined; at < command.length && line !== delim; ) {
          const stop = command.indexOf('\n', at + 1)
          line = command.slice(at + 1, stop < 0 ? command.length : stop)
          if (strip) line = line.replace(/^\t+/, '')
          at = stop < 0 ? command.length : stop
          // Sans sa fin, ce `<<` n'ouvrait rien (décalage, commentaire) : la suite se lit.
          if (line === delim) i = at
        }
      }
      end()
      first = true
      continue
    }
    // Un guillemet sans fin reste une lettre : il n'avale pas la suite.
    const close = c === "'" || c === '"' ? command.indexOf(c, i + 1) : -1
    if (close > i) {
      const quoted = command.slice(i + 1, close)
      word += c === '"' ? quoted.replace(/\\(["\\])/g, '$1') : quoted
      i = close
    } else if (c === '\\') {
      const next = command[++i] ?? ''
      if (next !== '\n') word += next
    } else if (/[;|&<>()=\n]/.test(c)) {
      end()
      first = true
    } else if (/\s/.test(c)) end()
    else word += c
  }
  end()
  return out
}

const COMMAND_PATHS_MAX = 20

/** Les chemins de documents que nomme une commande Bash, absolus, sans doublon, 20 au plus ; `cwd` : le dossier de la session. */
export function commandPaths(command: string, cwd: string): string[] {
  // Variables, motifs et adresses ne désignent pas un fichier qu'on puisse nommer ; `~` reste dehors.
  const readable = (w: string) => !/[$*`]|:\/\//.test(w) && !w.startsWith('~')
  const tokens = shellWords(command).filter(t => readable(t.word))
  const resolve = (base: string, path: string) => normalPath(path.startsWith('/') ? path : `${base}/${path}`)
  const bases = new Set([cwd])
  tokens.forEach((t, i) => {
    const target = tokens[i + 1]
    if (t.first && t.word === 'cd' && target && !target.first && target.word !== '-') bases.add(resolve(cwd, target.word))
  })
  const found = new Set<string>()
  for (const { word } of tokens) {
    if (!isDocumentPath(word)) continue
    for (const base of bases) {
      if (found.size < COMMAND_PATHS_MAX) found.add(resolve(base, word))
    }
  }
  return [...found]
}

/** La grammaire d'une ligne porte-t-elle ce chemin ? */
export const isWritable = (path: string) => !/[,|`\r\n]/.test(path)

/** La valeur de livrable: avec ces chemins au bout ; undefined quand la grammaire ne porte pas l'un d'eux (`,` `|` accent grave, retour à la ligne). */
export function withOutputs(current: readonly string[] | undefined, added: readonly string[]): string | undefined {
  if (!added.every(isWritable)) return undefined
  return [...new Set([...(current ?? []), ...added])].join(',')
}

export const MAX_OUTPUTS = 5

const bullets = (paths: readonly string[]) => paths.map(p => `- \`${p}\``)

export function outputsReminder(o: { task: string; paths: readonly string[]; child: boolean; why?: string }): string {
  const many = o.paths.length > 1
  return [
    `Plugin roadmap : ${o.task} a ${many ? 'des fichiers' : 'un fichier'} que sa ligne ne liste pas${o.why ? ` (${o.why})` : ''} :`,
    ...bullets(o.paths),
    // Une fille de Maestro n'écrit pas la roadmap.
    o.child
      ? `Écris sous « Pour Maestro » : \`livrable:${o.paths.join(',')}\` sur ${o.task}, pour que la fiche ${many ? 'les' : 'le'} montre.`
      : `Ajoute-${many ? 'les' : 'le'} à \`livrable:\` de sa ligne, par la skill tasks, pour que la fiche ${many ? 'les' : 'le'} montre.`,
    `Un fichier qui n'est pas pour cette task : dis-le et ignore-le.`,
  ].join('\n')
}

/** Des fichiers que leur nom empêche d'entrer sur une ligne. */
export function renameReminder(o: { task: string; paths: readonly string[] }): string {
  const many = o.paths.length > 1
  return [
    `Plugin roadmap : ${o.task} a ${many ? 'des fichiers que leur nom empêche' : 'un fichier que son nom empêche'} d'entrer dans \`livrable:\` (virgule, barre verticale ou accent grave) :`,
    ...o.paths.map(p => `- ${p}`),
    `Si ${many ? 'ils sont' : 'il est'} pour cette task, renomme-${many ? 'les' : 'le'} : le plugin ${many ? 'les' : 'le'} rattachera à la fin du tour. Sinon, ignore-${many ? 'les' : 'le'}.`,
  ].join('\n')
}

/** La ligne est écrite, mais son commit ou son envoi a échoué : laissée là, elle bloque les écritures suivantes. */
export function unsavedReminder(o: { task: string; note: string }): string {
  return `Plugin roadmap : la ligne de ${o.task} a reçu son \`livrable:\`, mais ROADMAP.md n'est pas parti. ${o.note}. Committe cette seule ligne (\`tasks.py commit --ids\`, skill tasks), puis pousse ; déjà fait, termine.`
}

const PATH_BEFORE = '(?<=^|[\\s`\'":,(\\[«*]|\\./)'
const PATH_AFTER = '(?=$|[\\s`\'",;|)\\]»*]|\\.(?:\\s|$))'

/** Une ligne nomme-t-elle ce fichier, ou un dossier qui le contient ? */
function names(line: string, file: string): boolean {
  const has = (path: string) => new RegExp(`${PATH_BEFORE}${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${PATH_AFTER}`).test(line)
  if (has(file)) return true
  const parts = file.split('/')
  return parts.slice(1).some((_, i) => {
    const folder = parts.slice(0, i + 1).join('/')
    // Un dossier d'un seul nom ne vaut qu'avec sa barre : « docs » seul est un mot.
    return has(`${folder}/`) || (i > 0 && has(folder))
  })
}

/** Cloud : les documents neufs de la branche que ni `livrable:` ni `spec:` du message ne nomment ; sans `code`, les livrables seuls. */
export function unnamedOutputs(files: readonly string[], last: string | undefined, code = true): string[] {
  const lines = (last ?? '').split('\n').filter(l => /livrable:|spec:/.test(l))
  const places: readonly OutputPlace[] = code ? ['doc', 'deliverable'] : ['deliverable']
  return files.filter(f => places.includes(outputPlace(f)) && !lines.some(l => names(l, f)))
}

export function cloudOutputsReminder(paths: readonly string[], code = true): string {
  const many = paths.length > 1
  return [
    `Plugin roadmap (cloud) : ${code ? 'ta branche ajoute' : 'tu as ajouté'} ${many ? 'des documents' : 'un document'} que ton message ne nomme ni en \`livrable:\` ni en \`spec:\` :`,
    ...bullets(paths),
    `Écris sous « Pour Maestro » : \`livrable:${paths.join(',')}\` (ou \`spec:<dossier>\` pour une spec) ; Maestro le pose sur la ligne de la task.`,
    `Un fichier qui n'est pas pour cette task : dis-le et termine.`,
  ].join('\n')
}
