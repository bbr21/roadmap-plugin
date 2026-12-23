// Le départ seul (RM-857, BBR, 2026-12-23 : « si les tests sont good, ça enchaîne tout seul, t'as pas besoin de moi ») :
// une task prête d'un projet de code part sans clic ; ses vrais choix se posent dans sa session. Seule garde son clic celle
// qui porte un geste où une erreur coûte trop cher. Fonctions pures, sans moteur : `socle.tsx` les appelle.

import { isPriority, natureOf, person, taskLabel, type Source, type Task } from './parse'

const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toLowerCase()
/** Le texte où se cherche un choix réservé : sans gras ni code, une ligne coupée ou une espace insécable comptent pour une espace. */
const flat = (s: string): string => plain(s).replace(/[*`~]+/g, '').replace(/\s+/g, ' ')

/** Jusqu'à huit mots entre un verbe et son objet, sans changer de phrase. */
const GAP = "(?:[^\\s.;:!?]+ ){0,8}?"
/** Un verbe suivi de son objet, à quelques mots près : une task retenue à tort garde son clic, l'inverse partirait seule. */
const act = (verbs: string, objects: string): string => `\\b(?:${verbs}) (?:l')?${GAP}(?:[ld]')?(?:${objects})\\b`
const any = (...parts: string[]): RegExp => new RegExp(parts.join('|'))

/**
 * Les gestes qui gardent le clic de départ (accord de BBR, 2026-12-23), lus dans le texte de la ligne, dans l'ordre où la raison
 * se dit. Un choix visuel ou un point à trancher n'en est pas : la session part et le pose chez elle.
 */
const RESERVED: readonly (readonly [string, RegExp])[] = [
  ['les permissions de Claude', /\bsettings(?:\.local)?\.json|managed-settings|\bpermissions? (?:de|des) (?:claude|sessions?)|\bliste (?:allow|deny|ask)\b/],
  ['une dépense', any(act('lancer|activer|relancer|creer|publier|launch', 'campagnes?|campaigns?'), act('augmenter|monter|increase|raise', 'budgets?'), '\\b(?:payer|acheter|depenser|paiement|buy|purchase)\\b')],
  ['un message en son nom', any(act('envoyer|renvoyer|ecrire|transmettre|send', 'aux? (?:clients?|partenaires?|prospects?|equipes?)|clients?|partenaires?|prospects?'), act('envoyer|renvoyer|ecrire|transmettre|send|write', '(?:e-?mail|mail|courriel|invitation|relance)s?'), act('repondre', '(?:e-?mail|mail|courriel|clients?)s?'), act('prevenir|relancer|contacter|email', 'clients?|partenaires?|prospects?'), act('envoyer|renvoyer|repondre par|ecrire|transmettre|send|write', 'messages? (?:a|au|aux|to)'), '\\bposter (?:sur|dans) slack\\b')],
  ['un secret', /\bsecrets?\b|\bjetons?\b|\bcles? (?:d'|de l'|de |)api\b|\btokens?\b(?!\.\w)|\bmots? de passe\b|\btrousseau\b/],
  ['une suppression sans retour', any('\\bsupprimer definitivement\\b', '\\bsans retour\\b', '\\bpurger\\b', act('supprimer|effacer|detruire|vider|delete|drop|wipe', 'bases?|depots?|comptes?|donnees|databases?|repos?|accounts?|data'))],
]

/** Les besoins de la reco (`RECO_NEEDS`) qui disent un geste de la personne. */
const RESERVED_NEEDS: Readonly<Record<string, string>> = { secrets: 'un secret' }

/**
 * Le geste réservé à la personne que porte la task, ou `undefined` : elle part seule. `besoins` : le profil de sa
 * reco ; `docs` : sa spec et sa fiche, que la session lancée suivra aussi.
 */
export function reservedFor(task: Pick<Task, 'label' | 'note' | 'src'>, besoins?: readonly string[], docs: readonly string[] = []): string | undefined {
  const text = flat([task.label, task.note ?? '', task.src ?? '', ...docs].join(' '))
  const word = RESERVED.find(([, re]) => re.test(text))
  if (word) return word[0]
  const need = besoins?.find(b => RESERVED_NEEDS[b] !== undefined)
  return need === undefined ? undefined : RESERVED_NEEDS[need]
}

/**
 * Une task qui se code, donc qui peut partir seule. La clé de ligne `travail:` tranche. Sinon, quand la roadmap vit hors du
 * dépôt de code (nature « projet », ou `depot` déclaré : adBricks), son axe doit avoir déjà livré une branche : le
 * rangement du dossier n'en a jamais eu et garde son clic. Ailleurs, toute task est du code.
 */
export function isCodeTask(task: Task, all: readonly Task[], source: Source): boolean {
  const line = task.extra?.travail?.[0]
  if (line === 'code' || line === 'projet') return line === 'code'
  const outside = natureOf(source) === 'projet' || source.depot !== undefined
  return !outside || all.some(t => t.axis === task.axis && t.branche !== undefined)
}

/** « Plus tard » et « Attend … » rangent ce que la personne n'a pas encore choisi. */
const OPEN_SECTION = /^(?:en cours|prochain)/

/**
 * Parmi les tasks lançables (`launchable`, déjà rangées), celles qui partent seules : `prio:oui` d'abord. Restent au clic
 * une task tenue (`branche:`), qui attend quelqu'un (`attend:`), récurrente, hors « En cours » et « Prochain », dont la
 * ligne ne dit que son nom (un thème vide), occupée (`busy` : session, carte, file) ou qui porte un geste réservé.
 */
export function selfLaunchable(ready: readonly Task[], o: { besoinsOf: (t: Task) => readonly string[] | undefined; busy: (t: Task) => boolean }): Task[] {
  const free = ready.filter(
    t =>
      t.id !== undefined &&
      !t.done &&
      t.branche === undefined &&
      t.attend === undefined &&
      t.tous === undefined &&
      OPEN_SECTION.test(plain(t.section)) &&
      plain(t.label).trim() !== plain(t.nom ?? '').trim() &&
      !o.busy(t) &&
      reservedFor(t, o.besoinsOf(t)) === undefined,
  )
  return [...free.filter(isPriority), ...free.filter(t => !isPriority(t))]
}

/** Une task prête à partir : son titre et les champs de `start_session` que veut sa charge. Son brief n'y est pas (`selfBriefAsk`). */
export type SelfLaunch = { id: string; prefix?: string; title: string; fields: readonly string[] }

/**
 * La ligne que Maestro écrit à la place du brief : le crochet de `start_session` met le brief entier au départ. Recopiés
 * dans la consigne, les briefs pesaient 23 000 caractères par task, gardés dans la conversation (2026-12-23).
 */
const SELF_BRIEF = 'Brief du plugin roadmap'
const SELF_BRIEF_ASK = /^\s*`?Brief du plugin roadmap ?: ?(?:#|[A-Z]{2,4}-)([1-9]\d*)\b`?[ .]*([\s\S]*)$/

/** Le numéro dont une carte demande le brief, et ce que Maestro ajoute dessous ; `undefined` : la carte porte son propre brief. */
export function selfBriefAsk(prompt: unknown): { id: string; note: string } | undefined {
  const m = typeof prompt === 'string' ? SELF_BRIEF_ASK.exec(prompt) : null
  return m ? { id: m[1]!, note: m[2]!.trim() } : undefined
}

type Named = Pick<SelfLaunch, 'id' | 'prefix'>
const named = (tasks: readonly Named[]): string => tasks.map(t => taskLabel(t.id, t.prefix)).join(', ')

/** La règle de la consigne, la même à chaque fois : donnée une fois par conversation. */
function selfLaunchRules(): string {
  return [
    `- Le message de ${person()} l'emporte : s'il dit de ne rien lancer, d'attendre ou de faire autre chose d'abord, ne lance rien. Sinon, réponds-lui et lance chaque task nommée dans ce tour, sans menu ni question.`,
    "- Outil start_session, initiation user_asked, contexte fresh, avec le titre et les champs donnés (chaque champ si l'outil l'accepte, sinon sans).",
    `- Dans prompt et dans background, écris la seule ligne « ${SELF_BRIEF} : » suivie du numéro : le plugin y met le brief entier et le contexte au départ. Un mot à ajouter pour la session va dans prompt, sous cette ligne.`,
    "- Un refus de l'app : ne réessaie pas en user_asked, pose sa carte (initiation own_initiative, la même ligne de brief) et dis en une ligne qu'un clic sur Start la lance. Sous Remote Control, ou un refus du plugin (place, file, lieu), suis ce que dit le refus.",
    `- Un vrai choix structurel se pose dans la session de la task, où ${person()} répond : ne le tranche pas et ne le demande pas ici.`,
    '- Puis une ligne qui dit les tasks parties.',
  ].join('\n')
}

/**
 * La consigne jointe au contexte de Maestro. L'accord est la règle du plugin, pas un mot que la
 * personne viendrait d'écrire : la consigne le dit, laisse son message l'emporter, et rend toute task refusée à sa carte.
 * `woken` : le tour que l'app ouvre à la fin des sessions de Maestro, où elle n'accepte que le Mac. `given` : les tasks
 * déjà données dans cette conversation, redites en une ligne ; `rules` faux : la règle l'est aussi.
 */
export function selfLaunchText(fresh: readonly SelfLaunch[], o: { woken: boolean; waiting: number; given?: readonly Named[]; rules?: boolean }): string {
  const given = o.given ?? []
  const all = [...fresh, ...given]
  const many = all.length > 1
  if (fresh.length === 0 && o.rules === false)
    return `Départ seul (RM-857) : ${named(all)} ${many ? 'restent prêtes' : 'reste prête'} ; la consigne, ${many ? 'leurs titres et leurs champs' : 'son titre et ses champs'} donnés plus haut valent, inchangés, sauf si ${person()} a dit de ne pas lancer.`
  const rest = o.waiting > 0 ? ` ${o.waiting} ${o.waiting > 1 ? 'autres suivront' : 'autre suivra'} quand une place se libère.` : ''
  const mac = o.woken ? " Au Mac seulement : ce tour vient de la fin d'une de tes sessions, l'app n'y accepte pas le cloud." : ''
  return [
    `Départ seul (RM-857), écrit par le plugin roadmap, dont c'est la règle dans un projet de code : ${many ? 'ces tasks sont prêtes et leurs places sont libres' : 'cette task est prête et sa place est libre'} : ${named(all)}.${mac}${rest}`,
    o.rules === false ? `La consigne donnée plus haut vaut, inchangée, sauf si ${person()} a dit de ne pas lancer.` : selfLaunchRules(),
    ...(given.length > 0 ? [`Déjà données, inchangées : ${named(given)}.`] : []),
    ...fresh.map(t => ['', `### ${t.title}`, ...(t.fields.length > 0 ? [`Champs : ${t.fields.join(', ')}`] : []), `${SELF_BRIEF} : ${taskLabel(t.id, t.prefix)}`].join('\n')),
  ].join('\n')
}
