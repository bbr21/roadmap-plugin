// Une session qui se fait refuser la même commande tourne à vide (RM-857, le 2026-12-24 ; demandé aussi par adBricks,
// AB-878) : au troisième refus, son Maestro est réveillé, une fois. Le compte vit dans la session elle-même : un refus revient
// au hook `tool.call` dans `deny`. Fonctions pures : `socle.tsx` compte et envoie.
import { person } from './lecture'

/** Le refus qui réveille Maestro. */
export const REPEATED_REFUSALS = 3
/** Au-delà, les plus anciens comptes tombent : une longue session ne garde pas chaque commande refusée. */
const KEPT = 200

/** Ce qui change d'un essai à l'autre sans changer la commande. */
const ASIDE = new Set(['description', 'timeout', 'run_in_background', 'tool_use_id', 'toolUseId', 'agentId'])

/** La même commande : même outil, mêmes champs, aux espaces près. */
function keyOf(call: object): string {
  const fields = Object.entries(call).filter(([name]) => !ASIDE.has(name)).sort(([a], [b]) => (a < b ? -1 : 1))
  return JSON.stringify(fields).replace(/(?:\\n|\\t|\s)+/g, ' ').replace(/ "/g, '"')
}

/** Les refus d'une session, commande par commande. */
export class RefusalCount {
  private readonly counts = new Map<string, { refusals: number; told: boolean }>()

  /** Un refus de plus ; vrai s'il faut le dire à Maestro : il l'est dès cette réponse, `missed` le remet à dire. */
  refused(call: object): boolean {
    const key = keyOf(call)
    const seen = this.counts.get(key) ?? { refusals: 0, told: false }
    this.counts.delete(key)
    const due = seen.refusals + 1 >= REPEATED_REFUSALS && !seen.told
    this.counts.set(key, { refusals: seen.refusals + 1, told: seen.told || due })
    if (this.counts.size > KEPT) this.counts.delete(this.counts.keys().next().value!)
    return due
  }

  /** Le message n'est pas parti : le refus suivant le retente. */
  missed(call: object): void {
    const seen = this.counts.get(keyOf(call))
    if (seen) seen.told = false
  }

  /** La commande est passée : son compte repart de zéro. */
  passed(call: object): void {
    if (this.counts.size > 0) this.counts.delete(keyOf(call))
  }
}

/**
 * Le nom de la commande, sans ses valeurs : trois mots au plus, arrêtés au premier qui n'est pas un simple mot ou une option.
 * Un en-tête, une variable ou un texte cité peut porter un secret : il ne part pas dans un message.
 */
export function repeatedCommand(call: object): string {
  const { tool, command } = call as { tool?: unknown; command?: unknown }
  const name = typeof tool === 'string' ? tool : 'outil'
  if (typeof command !== 'string') return name
  const words: string[] = []
  for (const word of command.trim().split(/\s+/).slice(0, 3)) {
    if (!/^(?:--?)?[a-z][a-z-]{0,23}$/i.test(word)) break
    words.push(word)
  }
  return words.length > 0 ? words.join(' ') : name
}

/** Le message à Maestro : la session, la commande, le geste. */
export function refusalText(child: { id: string; title: string }, call: object): string {
  return [
    `${child.title.replace(/[`\s]+/g, ' ').trim().slice(0, 80) || 'Une de tes sessions'} (${child.id}) s'est fait refuser ${REPEATED_REFUSALS} fois la même commande : \`${repeatedCommand(call)}\`.`,
    "Réveil du panneau roadmap (RM-857) : elle tourne peut-être à vide. Lis-la (`get_session`, `list_events`), puis écris-lui une autre voie, qui respecte le refus.",
    `Ne contourne pas le refus et ne la rejoue pas ailleurs. Si seul un accord de ${person()} le lève, dis-le-lui en une ligne avec le lien de la session.`,
  ].join('\n')
}
