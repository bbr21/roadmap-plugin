// RM-910 : la règle de message se lit dans son fichier, à la racine du plugin, au lieu d'être écrite dans `parse.ts`.
import type { EngineInterface } from 'claude-code'

import { MESSAGE_RULE_FILE, setMessageRule } from './parse'

let loaded = false

/** Lit la règle une fois par module ; un échec se retente à l'appel suivant, et ne lève jamais (`messageRule` le dit). */
export async function loadMessageRule($: EngineInterface): Promise<void> {
  if (loaded) return
  try {
    const text = String((await $.fs.read(`${$.plugin.root}/${MESSAGE_RULE_FILE}`)) ?? '')
    if (text.trim() === '') return
    setMessageRule(text)
    loaded = true
  } catch {
    // fichier absent ou illisible
  }
}
