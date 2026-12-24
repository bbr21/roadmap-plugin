// RM-873, lot C : une task finie de notre côté, un tiers encore attendu (docs/plans/feat-cloture-proposee/spec.md).
// Les règles et les textes, purs ; les effets restent dans `socle.tsx` et `register.tsx`. Importe `lecture.ts` (et
// au besoin `parse.ts`), jamais l'inverse.

import { isThirdParty, taskLabel } from './lecture'

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Ce qui n'est jamais un tiers : des outils, des plateformes, des jours, des mois, des articles, des sigles de travail. */
const NOT_A_PERSON = new Set(
  [
    'maestro', 'claude', 'meta', 'google', 'tiktok', 'linkedin', 'snapchat', 'pinterest', 'youtube', 'slack', 'gmail', 'outlook', 'monday', 'notion', 'adbricks',
    'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'demain', 'aujourd', 'noel', 'paques',
    'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre',
    'le', 'la', 'les', 'un', 'une', 'des', 'ce', 'cette', 'ces', 'son', 'sa', 'ses', 'notre', 'leur', 'pr',
    'ok', 'go', 'qa', 'bat', 'url', 'pdf', 'kpi',
  ],
)

/** Une phrase qui nie l'attente : « n'attend plus », « rien n'attend ». « pas encore » attend toujours. */
const NEGATED = /(?<!\p{L})(?:rien|aucune?)(?!\p{L})|(?<!\p{L})(?:ne\s|n['’]\s*)[^,:;()]{0,30}?(?<!\p{L})(?:plus(?!\s+qu)|pas(?!\s+encore))(?!\p{L})|(?<!\p{L})sans attendre/iu

/** La marque d'attente ; le nom se cherche après la première. */
const WAITING = /(?<!\p{L})(?:(?:en attente|attente|attend(?:s|ons|ent|ant)?|il (?:nous |me )?manque(?:ra)?|manque(?:nt)?|reste(?:nt)?|d[èe]s que|apr[èe]s)(?!\p{L})|d[èe]s qu['’])/iu

/** Ce qui précède un nom : « de », « chez », « par », ou la marque elle-même. */
const BEFORE_NAME = /(?<!\p{L})(?:(?:de|chez|par)\s+|d['’]\s*|(?:en attente|attend(?:s|ons|ent|ant)?(?:\s+encore)?|d[èe]s que|apr[èe]s|reste(?:nt)?|manque(?:nt)?)\s+|d[èe]s qu['’]\s*)/giu

const CAPITAL = /^\p{Lu}[\p{L}\p{M}]*(?:['’-][\p{L}\p{M}]+)*/u

/** Les mots à majuscule qui se suivent à `text`, trois au plus, arrêtés au premier qui n'est pas quelqu'un. */
function capitalized(text: string): string | undefined {
  const words: string[] = []
  let rest = text
  while (words.length < 3) {
    const word = CAPITAL.exec(rest)?.[0]
    // « AB-12 » est une task, pas un nom.
    if (word === undefined || /^[\p{L}\p{N}_]|^-\d/u.test(rest.slice(word.length)) || NOT_A_PERSON.has(fold(word).split(/['’]/)[0]!)) break
    words.push(word)
    const next = /^ +/.exec(rest.slice(word.length))
    if (!next) break
    rest = rest.slice(word.length + next[0].length)
  }
  return words.length > 0 ? words.join(' ') : undefined
}

/** La prose qui parle pour la session : sans citations ni code. */
function prose(said: string): string {
  return said
    .replace(/```[\s\S]*?(?:```|$)/g, '\n')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/^[ \t]*>.*$/gm, '')
}

/**
 * Le tiers qu'un texte dit encore attendu : dans une même phrase, une marque d'attente puis un nom, connu par les
 * `attend:` de la roadmap ou écrit avec une majuscule. Le premier ; rien au moindre `me`, task, date ou plateforme.
 */
export function awaitedThird(o: { said: string; known: readonly string[]; me: readonly string[] }): string | undefined {
  const mine = new Set(o.me.map(fold))
  const known = o.known.filter(k => isThirdParty(k, o.me) && !NOT_A_PERSON.has(fold(k))).sort((a, b) => b.length - a.length)
  for (const sentence of prose(o.said).split(/(?<=[.!?;])\s+|\n+/)) {
    const mark = WAITING.exec(sentence)
    if (!mark || NEGATED.test(sentence)) continue
    const after = sentence.slice(mark.index)
    BEFORE_NAME.lastIndex = 0
    for (let m = BEFORE_NAME.exec(after); m; m = BEFORE_NAME.exec(after)) {
      const rest = after.slice(m.index + m[0].length)
      const named = known.find(k => fold(rest).startsWith(fold(k)) && !/^[\p{L}\p{N}_]/u.test(fold(rest).slice(fold(k).length)))
      const name = named ?? capitalized(rest)
      if (name !== undefined && !mine.has(fold(name)) && !mine.has(fold(name.split(' ')[0]!))) return name
      // « dès que de… » : la préposition suivante se cherche dès le caractère d'après.
      BEFORE_NAME.lastIndex = m.index + 1
    }
  }
  return undefined
}

/** Un nom lu dans le texte n'entre dans une consigne que sous cette forme. */
export function safeName(name: string): string | undefined {
  const n = name.trim()
  return n !== '' && n.length <= 40 && /^[\p{L}\p{M} '’.-]+$/u.test(n) ? n : undefined
}

export type Proposal = { third: string; ask: string }

/** Faut-il proposer de clore `id` et d'ouvrir sa suite chez le tiers ? Rien tant que notre part n'est pas faite. */
export function closeProposal(o: { id: string; prefix?: string; said: string; finished: boolean; attend?: string; unsent: number; known: readonly string[]; me: readonly string[] }): Proposal | undefined {
  if (!o.finished || o.unsent > 0 || isThirdParty(o.attend, o.me)) return undefined
  const found = awaitedThird(o)
  if (found === undefined) return undefined
  const third = safeName(found) ?? 'un tiers'
  return { third, ask: `Clore ${taskLabel(o.id, o.prefix)} et ouvrir la suite chez ${third} ?` }
}

/** Les deux boutons de la boîte : trois mots au plus, leur message dit le geste. */
function buttons(p: Proposal, ref: string): string {
  return `les boutons « Clore et suivre » (message : « Clore et suivre : clos ${ref} et ouvre sa suite chez ${p.third} par la skill tasks, opération handoff, puis dis « ${ref} close, la suite chez ${p.third} passe en » et son numéro. ») et « Garder ouverte » (message : « Garder ouverte : ${ref} reste ouverte, ne change rien. »)`
}

/** La boîte de fin refusée une fois : le texte exact à reposer. */
export function proposalRefusal(p: Proposal, ref: string): string {
  return `Plugin roadmap (RM-873) : tu te dis finie, mais ${p.third} est encore attendu. Repose la boîte de fin avec la question « ${p.ask} » (ask) et ${buttons(p, ref)}. Si personne n'est attendu : repose la boîte telle quelle.`
}

/** La note de fin de tour, sans boîte : seule, la demande de boîte ; lancée par Maestro, la phrase de #245. */
export function proposalNote(p: Proposal, ref: string, maestro: boolean): string {
  const lead = `Plugin roadmap (RM-873) : tu dis ta task finie, mais ton texte dit que ${p.third} est encore attendu.`
  if (maestro) {
    return `${lead} Ne coche pas : la première phrase de ton compte rendu dit « clôture partielle proposée : ${ref}, suite chez ${p.third} », avec la preuve (le message parti, et où) et ce qui a été livré ; Maestro écrit les deux lignes. Si personne n'est attendu : dis-le en une phrase.`
  }
  return `${lead} Pose la boîte de fin avec la question « ${p.ask} » (ask) et ${buttons(p, ref)}. Si personne n'est attendu : dis-le en une phrase.`
}
