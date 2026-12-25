// Les marques de méthode d'une session (RM-732) : les skills lancées, la maquette montrée, les rappels déjà donnés.
// Le rechargement du module les effaçait ; elles se gardent dans un fichier d'état par session (`etat.ts`, sorte
// `method-marks`). Fonctions pures : `socle.tsx` lit et écrit, `cloud.tsx` s'en sert.

export type MethodMarks = {
  methodUsed: boolean
  swiftUIUsed: boolean
  mockupShown: boolean
  designUsed: boolean
  reviewUsed: string[]
  reviewAsked: string[]
  methodAsked: string[]
  /** Cloud : les noms des skills et commandes lancées. */
  skills: string[]
}

export function noMarks(): MethodMarks {
  return { methodUsed: false, swiftUIUsed: false, mockupShown: false, designUsed: false, reviewUsed: [], reviewAsked: [], methodAsked: [], skills: [] }
}

/** Les marques d'une valeur inconnue : ce qui n'a pas la forme attendue vaut vide. */
export function marksOf(value: unknown): MethodMarks {
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const flag = (key: string) => v[key] === true
  const names = (key: string) => {
    const list = v[key]
    return Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === 'string'))] : []
  }
  return {
    methodUsed: flag('methodUsed'),
    swiftUIUsed: flag('swiftUIUsed'),
    mockupShown: flag('mockupShown'),
    designUsed: flag('designUsed'),
    reviewUsed: names('reviewUsed'),
    reviewAsked: names('reviewAsked'),
    methodAsked: names('methodAsked'),
    skills: names('skills'),
  }
}

/** L'union de deux jeux : une marque posée ne se perd jamais. L'ordre de `a` reste, ce qui est neuf suit. */
export function joinMarks(a: MethodMarks, b: MethodMarks): MethodMarks {
  const both = (x: string[], y: string[]) => [...new Set([...x, ...y])]
  return {
    methodUsed: a.methodUsed || b.methodUsed,
    swiftUIUsed: a.swiftUIUsed || b.swiftUIUsed,
    mockupShown: a.mockupShown || b.mockupShown,
    designUsed: a.designUsed || b.designUsed,
    reviewUsed: both(a.reviewUsed, b.reviewUsed),
    reviewAsked: both(a.reviewAsked, b.reviewAsked),
    methodAsked: both(a.methodAsked, b.methodAsked),
    skills: both(a.skills, b.skills),
  }
}
