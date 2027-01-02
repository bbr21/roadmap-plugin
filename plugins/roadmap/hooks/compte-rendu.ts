// Le compte rendu posté (RM-906) : ce que lisent Maestro et les scripts sort du message que lit la personne. Une session
// le poste en commentaire de sa PR ou, sans PR, par Bash : `cat <<'ROADMAP'`, le texte, `ROADMAP`. Le plugin le lit dans
// l'appel de l'outil, avant le message de fin : ce qui y manque se dit encore à temps.
import type { EngineInterface } from 'claude-code'

import { postsPrComment, prCommentBody } from './parse'

type Input = { command?: unknown; body?: unknown }

/** Le bloc d'une session sans PR : la commande entière, rien avant ni après. */
const ROADMAP_BLOCK = /^\s*cat\s+<<-?\s*(['"]?)ROADMAP\1[ \t]*\n([\s\S]*?)\n[ \t]*ROADMAP\s*$/

/** L'appel poste-t-il un compte rendu : un commentaire de PR, ou le bloc `ROADMAP` ? */
export function postsReport(tool: string, input: Input): boolean {
  return postsPrComment(tool, input) || (tool === 'Bash' && typeof input.command === 'string' && ROADMAP_BLOCK.test(input.command))
}

/** Le texte du compte rendu posté, lu dans l'appel ou dans son fichier ; illisible : `undefined`. */
export async function reportText($: EngineInterface, tool: string, input: Input): Promise<string | undefined> {
  const block = tool === 'Bash' && typeof input.command === 'string' ? ROADMAP_BLOCK.exec(input.command) : null
  if (block) return block[2]
  const body = prCommentBody(tool, input)
  if (body === undefined) return undefined
  if ('text' in body) return body.text
  try {
    const path = body.file.startsWith('/') ? body.file : `${await $.session.root()}/${body.file}`
    const read = await $.fs.read(path)
    return typeof read === 'string' ? read : undefined
  } catch {
    return undefined
  }
}

/** Les comptes rendus et le message, en un texte pour les lecteurs : le dernier compte rendu d'abord, il dit l'état. */
export function withReports(reports: readonly (string | undefined)[], answer: string | undefined): string {
  return [...[...reports].reverse(), answer].filter((t): t is string => typeof t === 'string' && t.trim() !== '').join('\n\n')
}

/**
 * Les rappels déjà donnés dans le tour, pour ne pas les redire en fin de tour : le module sert une session, ses tours se
 * suivent.
 */
const given = new Set<string>()
/** Ceux de la dernière fin de tour, que le message suivant porte. */
let kept: readonly string[] = []

/** Un tour s'ouvre ; `carried` : son message a porté les rappels du précédent, qui ne se redisent pas deux tours de suite. */
export function resetGivenNotes(carried = false): void {
  given.clear()
  if (carried) for (const n of kept) given.add(n)
  kept = []
}

/** Les rappels neufs de `notes`, qui deviennent donnés. `end` : gardés pour le message suivant. */
export function freshNotes(notes: readonly (string | undefined)[], end = false): string[] {
  const fresh = notes.filter((n): n is string => n !== undefined && n !== '' && !given.has(n))
  for (const n of fresh) given.add(n)
  if (end) kept = fresh
  return fresh
}
