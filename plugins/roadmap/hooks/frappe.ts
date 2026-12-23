// RM-842 (BBR, 2026-12-23) : la frappe appartient à la personne. L'app garde ce qu'on tape dans un champ jusqu'à ce
// que le dessin y pose un autre texte que le précédent (doc de `value`, types du moteur 2.1.356). La recherche se
// redessine à chaque touche, et son dessin reposait le texte tapé : parti avant la touche suivante, il arrivait après
// elle. « 84 » redevenait « 8 », puis « 84 », le curseur resté après le 8 ; le 7 donnait « 874 ».
// Pendant la frappe, le dessin redit donc au champ le texte qu'il lui avait posé, et l'app n'y touche plus.

/** Un champ du dessin : le dernier texte que l'app en a reçu, et l'heure de la dernière touche tant que la frappe dure. */
export type TypedField = { drawn: string; typedAt?: number }
export type TypedFields = Map<string, TypedField>

/**
 * Sans touche depuis ce temps, la frappe est finie : le dessin suivant pose le texte à jour, que montrera un champ
 * que l'app remonte d'elle-même (la session quittée puis rouverte).
 */
export const TYPING_MS = 5000

/** Une touche dans ce champ. Un champ jamais dessiné ici (module rechargé) attend son prochain dessin. */
export function noteTyped(fields: TypedFields, key: string, at: number): void {
  const field = fields.get(key)
  if (field) fields.set(key, { drawn: field.drawn, typedAt: at })
}

/** Un autre geste (un clic, un choix, Entrée) finit la frappe : le dessin suivant pose le texte à jour. */
export function endTyping(fields: TypedFields): void {
  for (const [key, field] of fields) fields.set(key, { drawn: field.drawn })
}

/**
 * L'arbre dessiné, sans renvoyer à un champ ce que la personne y tape. Un champ qui n'est plus dans l'arbre s'oublie :
 * à son retour, l'app en monte un neuf, avec le texte à jour. Un texte que le code change pendant la frappe
 * (« Effacer ») demande donc une clé neuve (`retirePressedFocus`).
 */
export function keepTyping<T>(tree: T, fields: TypedFields, now: number): T {
  const drawn = new Map<string, TypedField>()
  const walk = (n: unknown): unknown => {
    if (Array.isArray(n)) {
      const out = n.map(walk)
      return out.some((c, i) => c !== n[i]) ? out : n
    }
    if (!n || typeof n !== 'object') return n
    const node = n as { type?: unknown; props?: Record<string, unknown>; children?: unknown }
    const { key, value } = node.props ?? {}
    if (node.type === 'Input' && typeof key === 'string' && typeof value === 'string') {
      const field = fields.get(key)
      if (field?.typedAt === undefined || now - field.typedAt >= TYPING_MS) {
        drawn.set(key, { drawn: value })
        return n
      }
      drawn.set(key, field)
      return field.drawn === value ? n : { ...node, props: { ...node.props, value: field.drawn } }
    }
    const children = walk(node.children)
    return children === node.children ? n : { ...node, children }
  }
  const out = walk(tree) as T
  fields.clear()
  for (const [key, field] of drawn) fields.set(key, field)
  return out
}
