// Les fichiers d'une task, rangés par rôle (RM-411, lot C) : ce que montre le bloc « Fichiers » de sa fiche. Pur : le dessin
// est dans `panneau.tsx`, les lectures dans `socle.tsx`.

import { fileTitle } from './lecture'

/** Ce que lit la fiche d'une pièce jointe ou d'un livrable (`Attachment`, socle.tsx). */
type FileIn = { name: string; written: string; kind: 'image' | 'pdf' | 'file'; path?: string; thumb?: string }

/** Comment s'ouvre un fichier : son chemin, un document du dossier de la task (`docs[index]`, lu sur sa branche s'il le faut), la page de maquettes servie. */
export type FileOpen = { by: 'path'; path: string } | { by: 'doc'; index: number } | { by: 'mockup' }

/** Un fichier de la fiche : sa clé de clic, son nom lisible, son icône, ce qu'on en dit à droite, sa vignette ; sans `open`, il manque. */
export type FileItem = { key: string; name: string; icon: 'document' | 'image' | 'browser'; side?: string; thumb?: string; open?: FileOpen }

export type FileRole = { role: 'donnes' | 'comprendre' | 'produits'; title: string; files: FileItem[] }

/** La vignette d'une image dans la fiche (#204 ; RM-411), en px. */
export const THUMB = { width: 80, height: 56 }

/** Le même document, écrit par son chemin dans le projet ou lu ailleurs (la branche de la task) ; un nom sans dossier ne suffit pas. */
const sameFile = (path: string, other: string) => path === other || (other.includes('/') && path.endsWith(`/${other}`)) || (path.includes('/') && other.endsWith(`/${path}`))

/** Son nom sans date ni extension ; un nom qui ne serait qu'un nombre garde son nom de fichier. */
function titled(file: string): { name: string; side?: string } {
  const base = file.split('/').pop() ?? file
  const { name, date } = fileTitle(base)
  if (/^[\d\s]*$/.test(name)) return { name: base.replace(/\.[A-Za-z0-9]+$/, '') }
  return { name, ...(date ? { side: date } : {}) }
}

/**
 * Tous les fichiers d'une task, par rôle : « Donnés au départ » (`pj:`, et `src:` quand c'est un fichier), « Pour comprendre »
 * (sa fiche, sa spec, son plan, ses maquettes), « Produits » (`livrable:`). Un rôle vide ne paraît pas. Un même fichier ne
 * paraît qu'une fois : « Pour comprendre » l'emporte, puis « Donnés ». Deux noms lisibles égaux gardent leur nom de fichier.
 * `join` (lot D) : la task reçoit une capture, « Donnés au départ » paraît même vide, pour porter la case.
 */
export function filesByRole(o: {
  attachments: readonly FileIn[]
  deliverables: readonly FileIn[]
  docs: readonly { label: string; path: string }[]
  /** Les chemins entiers de `fiche:` et de `src:`. */
  fiche?: string
  source?: string
  /** La page de maquettes que sert le plugin : « Maquettes » l'ouvre, à la place du document. */
  mockup?: { path: string }
  join?: boolean
}): FileRole[] {
  const taken: string[] = []
  const free = (path: string, written = path) => {
    if (taken.some(t => sameFile(t, path) || sameFile(t, written))) return false
    taken.push(path)
    return true
  }
  const understand: FileItem[] = []
  if (o.fiche && free(o.fiche)) understand.push({ key: `open:document:${o.fiche}`, name: 'Fiche', icon: 'document', open: { by: 'path', path: o.fiche } })
  o.docs.forEach((d, index) => {
    const page = d.label === 'Maquettes'
    if ((page && o.mockup) || !free(d.path)) return
    understand.push({ key: `focus-doc:${d.label}`, name: d.label, icon: page ? 'browser' : 'document', open: { by: 'doc', index } })
  })
  if (o.mockup && free(o.mockup.path)) understand.push({ key: 'mockup', name: 'Maquettes', icon: 'browser', open: { by: 'mockup' } })

  const listed = (list: readonly FileIn[], prefix: string, missing: string) =>
    list
      .filter(a => free(a.path ?? a.written, a.written))
      .map(a => ({
        file: a.name,
        item: {
          key: `${prefix}:${a.path ?? a.written}`,
          ...titled(a.name),
          icon: a.kind === 'image' ? 'image' : 'document',
          ...(a.path ? { open: { by: 'path', path: a.path } } : { side: missing }),
          ...(a.path && a.thumb ? { thumb: a.thumb } : {}),
        } as FileItem,
      }))
  const given = listed(o.attachments, 'pj', 'introuvable')
  if (o.source && free(o.source)) {
    given.push({ file: o.source.split('/').pop() ?? o.source, item: { key: `open:external:${o.source}`, ...titled(o.source), icon: 'document', open: { by: 'path', path: o.source } } })
  }
  const made = listed(o.deliverables, 'livrable', 'pas encore écrit')
  const named = (list: typeof given) => list.map(({ file, item }) => (list.some(x => x.item !== item && x.item.name === item.name) ? { ...item, name: file } : item))

  return (
    [
      { role: 'donnes', title: 'Donnés au départ', files: named(given) },
      { role: 'comprendre', title: 'Pour comprendre', files: understand },
      { role: 'produits', title: 'Produits', files: named(made) },
    ] as FileRole[]
  ).filter(r => r.files.length > 0 || (o.join === true && r.role === 'donnes'))
}
