// RM-857 (F338) : quand l'app laisse-t-elle Maestro lancer une session ? Fonctions pures, sans état ni import.
//
// Lu dans l'app (Claude 2.1.354, `app.asar`) et vérifié sur ses journaux le 2026-12-24 : un `start_session` en `user_asked` passe
// dans un tour où la personne a tapé, ou dans un réveil (`<side-sessions-event>`) qui suit directement un tel tour, sans aucun
// message de machine mêlé. Un message du plugin, d'une autre session ou une note de l'app casse cette suite jusqu'au prochain mot
// tapé : 188 réveils sur 189 étaient fermés chez le Maestro de Roadmap. Le plugin ne force rien : il sait seulement quand se taire.

/** Un message qui ouvre un tour ou s'y mêle : tapé par la personne, réveil de l'app, ou toute autre machine. */
export type LaunchMessage = 'typed' | 'wake' | 'other'

/** Le tour en cours ou le dernier fini. `wake` : son rang dans la suite de réveils ouverte aux départs, absent sinon. */
export type LaunchTurn = { person: boolean; machine: boolean; wake?: number; open: boolean; cut?: true }

/** L'app n'enchaîne pas plus de réveils ouverts aux départs. */
export const WAKE_CHAIN_MAX = 10

/** Le tour après ce message. `undefined` : rien vu qui le dise (plugin rechargé). */
export function launchTurnNext(t: LaunchTurn | undefined, m: LaunchMessage): LaunchTurn | undefined {
  if (t?.open) return m === 'typed' ? { ...t, person: true } : { person: t.person, machine: true, open: true }
  if (m === 'typed') return { person: true, machine: false, open: true }
  if (m === 'other') return { person: false, machine: true, open: true }
  if (t === undefined) return undefined
  const rank = (t.wake ?? 0) + 1
  const holds = t.cut !== true && !t.machine && (t.person || t.wake !== undefined) && rank <= WAKE_CHAIN_MAX
  return holds ? { person: false, machine: false, wake: rank, open: true } : { person: false, machine: true, open: true }
}

/** Le tour fini ; `cut` : arrêté avant sa fin, il ne donne rien au réveil suivant. */
export function launchTurnEnded(t: LaunchTurn | undefined, cut: boolean): LaunchTurn | undefined {
  return t && { ...t, open: false, ...(cut ? { cut: true as const } : {}) }
}

/** L'app accepterait-elle un départ maintenant ? `undefined` : inconnu, son refus le dira. */
export function launchTurnOpen(t: LaunchTurn | undefined): boolean | undefined {
  return t && t.open && (t.person || t.wake !== undefined)
}

/** Un message que le panneau écrirait maintenant se mêlerait-il à un tour de la personne, seul cas où son départ passe ? `undefined` : inconnu. */
export function panelMayAsk(t: LaunchTurn | undefined): boolean | undefined {
  return t && t.open && t.person
}

/** Le refus de l'app sur un tour que la personne n'a pas ouvert, Remote Control éteint. Un autre refus (plafond, dossier) n'en est pas un. */
export function isWordsRefusal(text: string): boolean {
  return /only on the user['’]s own words|Not started: (?:This app doesn['’]t start sessions on turns it continues|When the app continues on its own)/i.test(text)
}

/** Ce que Maestro reçoit à la place de ce refus, pour une task déjà en file. */
export function wordsHeldText(id: string): string {
  return `L'app refuse de lancer #${id} : elle ne lance une session que sur un message que la personne tape ici, et ce tour vient du panneau ou d'une autre session. Ne pose pas de carte et ne réessaie pas. Dis en une ligne à la personne : « #${id} attend en file, elle partira à ton prochain message ici ».`
}

/** Le motif gardé sur l'entrée que la relève retient sans rien écrire à Maestro. */
export const WORDS_HELD_REASON = "l'app ne lance que sur un message tapé par la personne"
