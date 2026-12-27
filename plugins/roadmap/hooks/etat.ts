// Les états d'une minute (RM-817) : chacun a son petit fichier sous `~/.claude/roadmap-etat/<sorte>/`, au lieu
// d'une clé du store partagé, réécrit en entier à chaque `store.set`. Fonctions pures : `socle.tsx` lit et écrit.
import { hashLabel } from './lecture'

export const STATE_VERSION = 1
export type StateKind = 'child-status' | 'cloud-prs' | 'cloud-wake' | 'mission-wake' | 'stall-watch' | 'livraison' | 'cloud-watch' | 'sessions-list' | 'thread' | 'method-marks' | 'gestes'
export type StateRead = { state: 'absent' } | { state: 'broken' } | { state: 'ok'; value: unknown }

/** Le dossier des états ; `home` peut finir par `/`. */
export function stateRoot(home: string): string {
  return `${home.replace(/\/+$/, '')}/.claude/roadmap-etat`
}

/** Le fichier d'un état : la clé assainie et coupée à 120 signes, puis son empreinte, qui seule la distingue à coup sûr. */
export function statePath(home: string, kind: StateKind, key: string): string {
  return `${stateRoot(home)}/${kind}/${key.replace(/[^A-Za-z0-9]/g, '-').slice(0, 120)}-${hashLabel(key)}.json`
}

export function stateText(key: string, value: unknown): string {
  return JSON.stringify({ v: STATE_VERSION, cle: key, valeur: value })
}

/** Le texte peut être un état lu pendant son écriture : un début de `stateText`, vide compris. */
export function tornState(text: string): boolean {
  const head = `{"v":${STATE_VERSION},`
  return head.startsWith(text.slice(0, head.length))
}

/** Sans texte : absent. Tronqué, d'une autre clé ou d'une autre version : abîmé. */
export function parseState(text: string | undefined, key: string): StateRead {
  if (text === undefined) return { state: 'absent' }
  try {
    const o = JSON.parse(text) as { v?: unknown; cle?: unknown; valeur?: unknown } | null
    if (o?.v === STATE_VERSION && o.cle === key) return { state: 'ok', value: o.valeur }
  } catch {
    // lu pendant son écriture : abîmé
  }
  return { state: 'broken' }
}

/** Le silence qu'une version d'avant doit garder au store avant qu'un bail se prenne (sous les 5 min de son relais). */
export const OLD_QUIET_MS = 270_000
/** Un fichier de bail abîmé qui n'a pas bougé depuis ce délai vaut absent. */
export const BROKEN_MS = 300_000

/** La date de la dernière lecture d'un état de bail ; 0 : aucune. */
export function atOf(value: unknown): number {
  const at = (value as { at?: unknown } | null | undefined)?.at
  return typeof at === 'number' ? at : 0
}

/** Un fichier abîmé compte comme tenu, sauf s'il n'a pas bougé depuis `BROKEN_MS` (âge inconnu : tenu). */
export function brokenHeld(file: StateRead, fileAgeMs: number | undefined): boolean {
  return file.state === 'broken' && !(fileAgeMs !== undefined && fileAgeMs >= BROKEN_MS)
}

/**
 * Le bail est-il libre ? Dans le doute il est tenu : fichier abîmé récent ou d'âge inconnu, écriture d'une version
 * d'avant au store depuis moins de `OLD_QUIET_MS` (l'écart en valeur absolue : une horloge revenue en arrière ne fige
 * rien), et, sans état au fichier (absent ou `at` à 0), moins de `OLD_QUIET_MS` depuis le premier essai.
 */
export function leaseView(o: { file: StateRead; fileAgeMs?: number; storedAt: number; triedAt: number; now: number }): 'held' | 'open' {
  if (brokenHeld(o.file, o.fileAgeMs)) return 'held'
  if (o.storedAt > 0 && Math.abs(o.now - o.storedAt) < OLD_QUIET_MS) return 'held'
  const at = o.file.state === 'ok' ? atOf(o.file.value) : 0
  return at === 0 && o.now - o.triedAt < OLD_QUIET_MS ? 'held' : 'open'
}

/** La fin du nom du dossier de prise : un par `at` lu. */
export function claimName(at: number): string {
  return `prise-${at}`
}

/**
 * L'état d'un bail vu de ses deux places : le fichier et l'entrée du store qu'écrit une version d'avant. La lecture la
 * plus récente donne `at` et le lecteur. Les marques (`seen`, `missions`) s'ajoutent ; celles du store ne l'emportent
 * que si son `at` est plus récent : une entrée revenue après son retrait ne fait pas reculer le fichier.
 */
export function leaseState(marks: 'seen' | 'missions' | 'told' | 'sent', file: StateRead, stored: unknown): unknown {
  const own = file.state === 'ok' ? file.value : undefined
  if (!isRecord(own)) return stored
  if (!isRecord(stored)) return own
  const [older, newest] = atOf(stored) > atOf(own) ? [own, stored] : [stored, own]
  const of = (v: Record<string, unknown>) => (isRecord(v[marks]) ? v[marks] : {})
  return { ...newest, [marks]: { ...of(older), ...of(newest) } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
