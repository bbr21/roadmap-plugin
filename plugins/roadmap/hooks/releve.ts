// Le relevé de la liste des sessions (RM-843) : l'app rend la même à toutes les sessions du Mac, une lecture sert donc à
// toutes celles qui sont hors de l'écran. Il vit dans un fichier d'état (`etat.ts`, sorte `sessions-list`). Fonctions
// pures : `socle.tsx` lit et écrit. Contrat entre versions : docs/decisions/2026-12-23-RM-843.md.

/** La clé du relevé : un seul pour tout le Mac. */
export const SHARED_KEY = 'mac'
/** Un relevé plus vieux se refait : un peu plus que le pas de 15 s hors de l'écran, pour servir au suivant. */
export const SHARED_MAX_MS = 20_000

type Row = Record<string, unknown> & { sessionId: string }

const isRow = (r: unknown): r is Row => typeof r === 'object' && r !== null && typeof (r as { sessionId?: unknown }).sessionId === 'string'

/**
 * Ce qui s'écrit : les rangées de `list_sessions`, qui n'y met jamais celle de la session qui demande, plus la fiche de
 * celle-ci ; `undefined` sans elle. La fiche nomme son parent `parentSessionId`, une rangée `startedBy` : elle prend les
 * deux, sans quoi son Maestro ne la compterait plus parmi ses filles. `permissionMode` s'ôte : l'app ne le donne qu'à la session mère.
 */
export function sharedRows(rows: readonly unknown[], self: unknown): Row[] | undefined {
  if (!isRow(self)) return undefined
  const parent = self.parentSessionId
  const own = typeof parent === 'string' && parent !== '' ? { startedBy: parent, ...self } : self
  return [...rows.filter(isRow).filter(r => r.sessionId !== self.sessionId), own].map(({ permissionMode: _, ...r }) => r as Row)
}

/**
 * Les autres sessions et la mienne, d'un relevé frais ; `undefined` : vieux, du futur, mal formé, sans ma rangée, ou
 * d'avant `since`, ma dernière lecture de l'app.
 */
export function freshRows(value: unknown, me: string, now: number, since = 0): { rows: Row[]; own: Row } | undefined {
  const v = value as { at?: unknown; rows?: unknown } | null | undefined
  if (typeof v?.at !== 'number' || v.at > now || v.at < since || now - v.at >= SHARED_MAX_MS || !Array.isArray(v.rows)) return undefined
  const rows = v.rows.filter(isRow)
  const own = rows.find(r => r.sessionId === me)
  return own ? { rows: rows.filter(r => r !== own), own } : undefined
}
