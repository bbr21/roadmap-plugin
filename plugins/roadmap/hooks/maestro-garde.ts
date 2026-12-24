// RM-857 (F339) : ce qu'un Maestro garde de lui-même, pour se reconnaître quand l'app le rouvre après l'avoir mis en pause.
// Fonctions pures, sans état ni import.
//
// L'app coupe une session au repos quand la mémoire manque, puis la rouvre pour un message : le module repart de rien, et la
// fiche de la session (`get_session`) peut ne pas répondre encore. L'identifiant du moteur (`$.session.id()`) ne change pas à la
// réouverture (vérifié le 2026-12-24 sur la fiche de l'app et la conversation de Maestro) : il sert de clé.

/** La fiche gardée d'un Maestro : son identifiant dans l'app, son titre, la date où elle a été vue. */
export type KeptMaestro = { id: string; title: string; at: number }

/** Une fiche gardée se rafraîchit une fois par jour au plus, et tombe au bout de trente jours. */
const REFRESH_MS = 86_400_000
const FORGET_MS = 30 * 86_400_000

function keptMap(stored: unknown): Record<string, KeptMaestro> {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
  return Object.fromEntries(
    Object.entries(stored).filter((e): e is [string, KeptMaestro] => {
      const v = e[1] as Partial<KeptMaestro> | null
      return typeof v === 'object' && v !== null && typeof v.id === 'string' && v.id !== '' && typeof v.title === 'string' && typeof v.at === 'number'
    }),
  )
}

/** Le Maestro que cette session du moteur était, sinon rien. */
export function keptMaestro(stored: unknown, engineId: string): KeptMaestro | undefined {
  return Object.hasOwn(keptMap(stored), engineId) ? keptMap(stored)[engineId] : undefined
}

/** Les fiches gardées avec celle-ci ; `undefined` quand il n'y a rien à écrire. */
export function withKeptMaestro(stored: unknown, engineId: string, own: { id: string; title: string }, now: number): Record<string, KeptMaestro> | undefined {
  const all = keptMap(stored)
  const old = keptMaestro(stored, engineId)
  if (old && old.id === own.id && old.title === own.title && now - old.at < REFRESH_MS) return undefined
  const live = Object.entries(all).filter(([key, v]) => key !== engineId && v.id !== own.id && now - v.at <= FORGET_MS)
  return { ...Object.fromEntries(live), [engineId]: { id: own.id, title: own.title, at: now } }
}
