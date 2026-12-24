// Le départ seul (RM-857, BBR, 2026-12-23 : « si les tests sont good, ça enchaîne tout seul, t'as pas besoin de moi ») :
// une task prête d'un projet de code part sans clic ; ses vrais choix se posent dans sa session. Seule garde son clic celle
// qui porte un geste où une erreur coûte trop cher. Fonctions pures, sans moteur : `socle.tsx` les appelle.

import { personWords } from './epingle'
import { isOverdue, typedOrigin, wakeTurn } from './lecture'
import { isPriority, natureOf, person, taskLabel, type DoseWhy, type Source, type Task } from './parse'

const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toLowerCase()
/** Le texte où se cherche un choix réservé : sans gras ni code, une ligne coupée ou une espace insécable comptent pour une espace. */
const flat = (s: string): string => plain(s).replace(/[*`~]+/g, '').replace(/\s+/g, ' ')

/** Jusqu'à huit mots entre un verbe et son objet, sans changer de phrase. */
const GAP = "(?:[^\\s.;:!?]+ ){0,8}?"
/** Un verbe suivi de son objet, à quelques mots près : une task retenue à tort garde son clic, l'inverse partirait seule. */
const act = (verbs: string, objects: string): string => `\\b(?:${verbs}) (?:l')?${GAP}(?:[ld]')?(?:${objects})\\b`
const any = (...parts: string[]): RegExp => new RegExp(parts.join('|'))

/** Ce qui est un secret sous chacun des verbes ci-dessous, nom de fichier compris (« secrets.json »). */
const SECRET = "secrets?|cles? (?:d'|de l'|de |)api|cles? (?:secretes?|privees?)|api keys?|mots? de passe|passwords?|trousseau|keychain" +
  // Un jeton que son complément dit d'accès : ailleurs, « tokens » compte le coût d'une session et « jetons » nomme le design.
  "|(?:tokens?|jetons?) (?:d'acces|d'api|d'authentification|de connexion|oauth)|(?:access|api|auth|bearer) tokens?"
/** Ce qui ne se fait qu'à un vrai secret : « tokens » au pluriel y compte. */
const SECRET_CHANGE = 'coller|recoller|saisir|renouveler|regenerer|revoquer|rotation|renouvellement|saisie|revocation|paste|rotate|renew|revoke'
/** Ce qui se fait aussi à un compte de tokens ou au design : là, seul le singulier parle d'un secret. Poser, lire, montrer, déplacer, ôter. */
const SECRET_USE =
  'poser|entrer|renseigner|fournir|donner|demander|recuperer|obtenir|copier|ajouter|mettre|enregistrer|stocker|ranger|creer|generer|changer|remplacer|modifier|configurer|utiliser|brancher|lire|ouvrir' +
  '|afficher|montrer|envoyer|transmettre|publier|exporter|importer|migrer|transferer|deplacer|partager|ecrire|commiter|committer|journaliser|retirer|enlever|supprimer|effacer|desactiver' +
  '|creation|ajout|pose|lecture|ecriture|copie|stockage|envoi|export|import|migration|transfert|partage|remplacement|changement|suppression|retrait' +
  '|set|add|create|store|save|update|change|replace|read|use|enter|get|show|print|send|publish|share|move|migrate|transfer|write|log|commit|remove|delete|disable'
/** Comme `act`, mais les mots entre le verbe et le secret peuvent porter un point (« .env ») ou finir par deux-points (« à saisir : »). */
const secretAct = (verbs: string, objects: string): string => `\\b(?:${verbs}) (?:l')?(?:[^\\s;!?]*[^\\s.;!?] ){0,8}?(?:[ld]')?(?:${objects})\\b`
/** « tokens.ts », « tokens-css.mjs » : un nom de fichier du design ; un fichier de secrets, lui, reste un secret. */
const NOT_A_FILE = '(?![-.]\\w)'

/**
 * Les gestes qui gardent le clic de départ (accord de BBR, 2026-12-23), lus dans le texte de la ligne, dans l'ordre où la raison
 * se dit. Un choix visuel ou un point à trancher n'en est pas : la session part et le pose chez elle.
 */
const RESERVED: readonly (readonly [string, RegExp])[] = [
  ['les permissions de Claude', /\bsettings(?:\.local)?\.json|managed-settings|\bpermissions? (?:de|des) (?:claude|sessions?)|\bliste (?:allow|deny|ask)\b/],
  ['une dépense', any(act('lancer|activer|relancer|creer|publier|launch', 'campagnes?|campaigns?'), act('augmenter|monter|increase|raise', 'budgets?'), '\\b(?:payer|acheter|depenser|paiement|buy|purchase)\\b')],
  ['un message en son nom', any(act('envoyer|renvoyer|ecrire|transmettre|send', 'aux? (?:clients?|partenaires?|prospects?|equipes?)|clients?|partenaires?|prospects?'), act('envoyer|renvoyer|ecrire|transmettre|send|write', '(?:e-?mail|mail|courriel|invitation|relance)s?'), act('repondre', '(?:e-?mail|mail|courriel|clients?)s?'), act('prevenir|relancer|contacter|email', 'clients?|partenaires?|prospects?'), act('envoyer|renvoyer|repondre par|ecrire|transmettre|send|write', 'messages? (?:a|au|aux|to)'), '\\bposter (?:sur|dans) slack\\b')],
  ['un secret', any(
    secretAct(`${SECRET_CHANGE}|${SECRET_USE}`, SECRET),
    secretAct(SECRET_CHANGE, `(?:tokens?|jetons?)${NOT_A_FILE}`),
    secretAct(SECRET_USE, `(?:token|jeton)${NOT_A_FILE}`),
  )],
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
 * ligne ne dit que son nom (un thème vide), occupée (`busy` : session, carte, file), dont la date est dépassée (`today` : le
 * jour au Mac ; BBR, 2026-12-24) ou qui porte un geste réservé.
 */
export function selfLaunchable(ready: readonly Task[], o: { besoinsOf: (t: Task) => readonly string[] | undefined; busy: (t: Task) => boolean; today: string }): Task[] {
  const free = ready.filter(
    t =>
      t.id !== undefined &&
      !t.done &&
      t.branche === undefined &&
      t.attend === undefined &&
      t.tous === undefined &&
      !isOverdue(t, o.today) &&
      OPEN_SECTION.test(plain(t.section)) &&
      plain(t.label).trim() !== plain(t.nom ?? '').trim() &&
      !o.busy(t) &&
      reservedFor(t, o.besoinsOf(t)) === undefined,
  )
  return [...free.filter(isPriority), ...free.filter(t => !isPriority(t))]
}

/** « lance », en tête de phrase, après un mot d'accord ou le nom de Maestro. */
const LAUNCH_LEAD = /^\s*(?:(?:maestro|ok(?:ay)?|oui|go|vas[- ]y|allez|bon|alors|donc|et|puis|stp|parfait|super)[\s,:]+)*(?:lance[rz]?|relance[rz]?|demarre[rz]?|launch|start|go)\s+(?:(?:la|le|les|the|aussi|moi|tasks?|taches?)\s+)*/
const LAUNCH_REF = "(?:n°\\s?|#)?(?:([a-z]{2,4})-)?([1-9]\\d{0,4})(?![\\d\\p{L}-])"
const LAUNCH_REFS = new RegExp(`^${LAUNCH_REF}(?:\\s*(?:,\\s*(?:(?:et|puis|and)\\s+)?|&|\\+|(?:et|puis|and)\\s)\\s*(?:(?:la|le|les)\\s+)?${LAUNCH_REF})*`, 'u')
const LAUNCH_TAIL = /^(?:\s*(?:(?:en|au|dans le|sur le) (?:cloud|local|mac)|stp|svp|s'il te plait|please|maintenant|tout de suite|now|aussi|direct(?:ement)?|sans clic)(?![\p{L}\d]))*\s*/u
/** Ce qui met une condition ou un contraire à l'ordre, où que ce soit dans le message : dans le doute, la carte. Un mot élidé (« dès qu'elle ») compte. */
const LAUNCH_HELD = /(?<![\p{L}\d])(?:si|quand|apres|des (?:que|qu')|une fois|mais|sauf|seulement|ne|pas|non|jamais|rien|aucune?|attend(?:s|ez|re)?|arrete[rz]?|annule[rz]?|stop|laisse[rz]?|finalement|plutot|au lieu|a la place|avant|demain|plus tard|if|when|after|before|until|unless|only|but|no|not|never|don'?t|wait|hold|cancel)(?:(?<=')|(?![\p{L}\d]))/u

/**
 * Les phrases d'un message où un ordre de départ peut se lire : aucune si le message entier est équivoque (condition ou
 * contraire, guillemet resté ouvert, texte collé), et aucune de celles qui suivent un deux-points (une citation).
 */
function orderSentences(text: string | undefined): string[] {
  const words = personWords(text).replace(/«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`/g, ' ¤ ')
  const said = flat(words.replace(/\n+/g, ' ; '))
  if (/[«»"“”]/.test(words) || LAUNCH_HELD.test(said)) return []
  return said.split(/(?<=[.!?;])/).filter((_, i, all) => !/:(?=\s|$)/.test(all.slice(0, i).join('').replace(/^\s*maestro\s*:/, '')))
}

/** « lance la carte » (RM-873, lot D) : le verbe, sans « relance » ni « go », qui disent aussi autre chose. */
const CARD_VERB = /^\s*(?:(?:maestro|ok(?:ay)?|oui|go|vas[- ]y|allez|bon|alors|donc|et|puis|stp|parfait|super)[\s,:]+)*(?:lance[rz]?|demarre[rz]?|launch|start)(?![\p{L}\d])/u
const CARD_RANKS: Readonly<Record<string, number>> = { premiere: 0, deuxieme: 1, seconde: 1, troisieme: 2, derniere: -1 }
/** Ce qui désigne la carte après le verbe : toutes, celle d'un rang, ou la seule. */
const CARD_ALL = /^(?:-les(?: toutes)?|[ -]tout(?:es)?(?: les(?: deux| trois)? cartes)?| les(?: deux| trois)? cartes)(?![\p{L}\d-])/u
const CARD_RANK = /^ (?:la )?(premiere|deuxieme|seconde|troisieme|derniere)(?: carte)?(?![\p{L}\d-])/u
const CARD_ONE = /^(?:-la| la carte| the card| it)(?![\p{L}\d-])/u

/** Ce que la phrase dit après son ordre, lieu et politesses ôtés : `''` si elle n'est qu'un ordre. */
const afterOrder = (rest: string): string => rest.replace(/,/g, ' ').replace(LAUNCH_TAIL, '').replace(/[.!;\s]+$/, '').trim()

/** La phrase entière dit-elle de lancer une carte ? `all`, un rang (`-1` : la dernière), `one` sans rang, ou rien. */
function cardOrder(sentence: string): { which: 'all' | 'one' | number; rest: string } | undefined {
  const verb = CARD_VERB.exec(sentence)
  if (!verb || sentence.includes('?')) return undefined
  const object = sentence.slice(verb[0].length).replace(/\s+/g, ' ')
  const all = CARD_ALL.exec(object)
  const rank = all ? null : CARD_RANK.exec(object)
  const one = all || rank ? null : CARD_ONE.exec(object)
  const rest = object.slice((all ?? rank ?? one)?.[0].length ?? 0)
  if (afterOrder(rest) !== '') return undefined
  return { which: all ? 'all' : rank ? CARD_RANKS[rank[1]!]! : 'one', rest }
}

/**
 * La carte que désigne ce message parmi les `pending` qui attendent, dans l'ordre de pose (RM-873, lot D) : son index,
 * `all`, ou `which` quand un singulier sans rang en vise plusieurs. Mêmes gardes que « lance #N » ; dans le doute, rien.
 */
export function cardAsked(text: string | undefined, pending: number): 'all' | number | 'which' | undefined {
  if (pending < 1) return undefined
  const found = orderSentences(text).flatMap(sentence => {
    const order = cardOrder(sentence)
    if (!order) return []
    const { which } = order
    if (which === 'all') return ['all' as const]
    if (which === 'one') return [pending === 1 ? 0 : ('which' as const)]
    const at = which < 0 ? pending - 1 : which
    return [at < pending ? at : undefined]
  })
  const distinct = [...new Set(found)]
  return distinct.length === 1 ? distinct[0] : undefined
}

/** Le lieu que la personne dit avec son ordre (« en cloud », « sur le mac ») ; les deux, ou aucun : rien. */
export function placeAsked(text: string | undefined): 'cloud' | 'local' | undefined {
  const places = orderSentences(text).flatMap(sentence => {
    const lead = LAUNCH_LEAD.exec(sentence)
    const refs = lead ? LAUNCH_REFS.exec(sentence.slice(lead[0].length))?.[0] : undefined
    const rest = refs !== undefined ? sentence.slice(lead![0].length + refs.length) : cardOrder(sentence)?.rest
    const tail = rest === undefined ? '' : (LAUNCH_TAIL.exec(rest.replace(/,/g, ' '))?.[0] ?? '')
    return [...tail.matchAll(/(?:en|au|dans le|sur le) (cloud|local|mac)/g)].map(m => (m[1] === 'cloud' ? ('cloud' as const) : ('local' as const)))
  })
  const distinct = [...new Set(places)]
  return distinct.length === 1 ? distinct[0] : undefined
}

/**
 * Les tasks que la personne dit de lancer dans ce message, de ses propres mots (« Lance 856 », BBR, 2026-12-23) : son mot vaut
 * le clic. L'ordre se lit en tête de phrase et seulement si le message entier est sans équivoque : ni question, ni condition ou
 * contraire dans une autre phrase, ni citation (deux-points plus haut, guillemet resté ouvert), ni texte collé, ni numéro d'un
 * autre projet (`prefix` : celui de la roadmap ; `*` : tous). Tout autre message : rien, la carte reste.
 */
export function launchAsked(text: string | undefined, prefix?: string): string[] {
  const ids = orderSentences(text).flatMap(sentence => {
    const lead = LAUNCH_LEAD.exec(sentence)
    const rest = lead ? sentence.slice(lead[0].length) : ''
    const refs = LAUNCH_REFS.exec(rest)?.[0]
    if (refs === undefined || sentence.includes('?')) return []
    const after = rest.slice(refs.length).replace(LAUNCH_TAIL, '').replace(/[.!;]$/, '').trim()
    if (after !== '' && (!/^(?:,|et |puis )/.test(after) || /(?<![\p{L}\d])des(?![\p{L}\d])/u.test(after))) return []
    return [...refs.matchAll(new RegExp(LAUNCH_REF, 'gu'))].flatMap(m => (m[1] === undefined || prefix === '*' || m[1] === prefix?.toLowerCase() ? [m[2]!] : []))
  })
  return [...new Set(ids)]
}

/** Une task à ouvrir et à lancer, dite sans numéro : « on lance une task pour … », ou « ouvre une task … et lance-la ». */
const LAUNCH_POLITE = "^\\s*(?:(?:maestro|ok(?:ay)?|oui|go|vas[- ]y|allez|bon|alors|donc|et|puis|stp|parfait|super)[\\s,:]+)*(?:(?:on|tu) )?"
const LAUNCH_NEW = new RegExp(
  `${LAUNCH_POLITE}(?:(?:lance[rsz]?|demarre[rsz]?)(?:[- ]moi)? (?:une|la|cette) (?:nouvelle )?(?:task|tache)(?= (?:pour|sur|qui|afin)(?!\\p{L})|\\s*[.!,;]|\\s*$)` +
    `|(?:ouvre|cree|ajoute)[rsz]?(?:[- ]moi)? (?:une|la|cette) (?:nouvelle )?(?:task|tache)(?!\\p{L}).*(?:et|puis|,) (?:lance|demarre)[rz]?[- ]la(?!\\p{L}))`,
  'u',
)
/** Le départ lui-même, conjugué. */
const LEAVE = "(?:(?:re)?(?:lance|demarre|commence)\\p{L}*|part(?:e|es|ent|ir|ira|irait)?(?!\\p{L}))"
/** Ce qui remet le départ à plus tard ou le conditionne, dans quelque phrase que ce soit : dans le doute, la carte. */
const LAUNCH_LATER = new RegExp(
  "(?<![\\p{L}\\d])(?:attend(?:s|ez|re)?|stop|finalement|laisse[rz]? tomber|annule[rz]?|seulement|uniquement|sauf|(?<!d')apres|avant|une fois|des (?:que|qu')|tant que|jusqu'|d'abord|a condition|sous reserve|depend\\p{L}*|pas (?:tout de suite|maintenant|encore|aujourd'hui)" +
    '|sans (?:moi|mon|ma|mes)|plus tard|demain|ce soir|cette nuit|(?:semaine|mois) prochaine?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|only|after|before|until|unless|wait|later|tomorrow)(?:(?<=\')|(?!\\p{L}))' +
    // Une phrase qui s'ouvre sur sa condition ou son refus : « Quand RM-599 est livrée », « Mais pas cette semaine », « Non ».
    "|^\\s*(?:(?:mais|et|enfin|bon|ok|par contre|attention)[\\s,:]+)*(?:si|quand|lorsqu(?:e|')|pas|non|sans|when|if|no|not)(?:(?<=')|(?!\\p{L}))" +
    // Un départ refusé au milieu d'une phrase : « elle ne doit pas partir », « que rien ne parte », « ne commence pas ».
    `|(?<!\\p{L})(?:ne|n'|pas|plus|jamais|rien)(?: [^.!?;]*?)?(?<!\\p{L})${LEAVE}|(?<!\\p{L})${LEAVE} (?:\\S+ )?(?:pas|plus|jamais|rien)(?!\\p{L})`,
  'u',
)
/** « si », « quand » au milieu d'une phrase décrivent le plus souvent le besoin (« ça fonctionne quand on est dans le détail ») … */
const LAUNCH_WHEN = /(?<!\p{L})(?:si|quand|lorsqu(?:e|')|sans|il faut (?:que|qu'))(?:(?<=')|(?!\p{L}))(.*)$/u
/** … sauf quand la suite nomme une task, un départ, une fin ou un accord. */
const LAUNCH_AWAITED = /(?:#|(?<!\p{L})[a-z]{2,4}-)[1-9]\d*|(?<!\p{L})(?:(?:re)?lance|demarr|parti(?:r|e)|commenc|livr|fusionn|publi|fini|termin|valid|approuv|repond|relu|accord|pret(?!\p{L})|prete|vert|libre|dis(?!\p{L})|dit(?!\p{L})|dirai|donne|ok(?!\p{L}))/u
const launchHeldBy = (sentence: string): boolean => LAUNCH_LATER.test(sentence) || LAUNCH_AWAITED.test(LAUNCH_WHEN.exec(sentence)?.[1] ?? '')

/**
 * La personne dit de lancer une task qui n'a pas encore de numéro (BBR, 2026-12-23 : « On lance une task pour retravailler les
 * zones de clic ») : la carte de la ligne que Maestro en tire vaut son clic (`grantNewLaunch`). Plus long qu'un numéro, ce message décrit aussi le
 * besoin : un « ne » ou un « mais » ne compte que dans la phrase de l'ordre ; un report, un refus ou une condition, partout.
 */
export function launchNewAsked(text: string | undefined): boolean {
  const words = personWords(text).replace(/«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`/g, ' ¤ ')
  const refused = launchRefused(text)
  if (words.trim() === '' || /[«»"“”]/.test(words) || refused.all || refused.ids.length > 0) return false
  const sentences = flat(words.replace(/\n+/g, ' ; ')).split(/(?<=[.!?;])/)
  const at = sentences.findIndex(s => LAUNCH_NEW.test(s))
  if (at < 0 || sentences[at]!.includes('?') || LAUNCH_HELD.test(sentences[at]!)) return false
  if (/:(?=\s|$)/.test(sentences.slice(0, at).join('').replace(/^\s*maestro\s*:/, ''))) return false
  return !sentences.some(launchHeldBy)
}

/**
 * Un message tapé qui ne lance rien de clair (« non », « attends ») reprend l'ordre donné plus tôt ; une note de l'app ou d'une
 * session, jamais, ni « lance la carte » quand `pending` cartes attendent. D'elle, n'est une note que ce qui n'a rien d'autre que ses blocs (une image sans un mot) : le doute reprend l'ordre.
 */
export function launchTakenBack(text: string | undefined, origin: string | undefined, pending = 0): boolean {
  if (!typedOrigin(origin)) return false
  const said = text ?? ''
  const note = wakeTurn(said) || (said.includes('<task-notification>') && said.replace(/<(task-notification|system-reminder)>[\s\S]*?<\/\1>/g, '').trim() === '')
  return !note && launchAsked(said, '*').length === 0 && cardAsked(said, pending) === undefined
}

const NOW_LAUNCH = '(?:re)?(?:lance[rz]?|demarre[rz]?)'
/** « ne lance pas », « la lance pas » en tête de proposition ; « ne pas lancer », « arrête de lancer » où que ce soit. */
const NO_LAUNCH = new RegExp(
  `(?:^|[,:]|(?<!\\p{L})(?:non|mais|et|surtout|ok|maestro))\\s*(?:ne )?(?:(?:la|le|les) )?${NOW_LAUNCH} (?:surtout )?(?:pas|plus|rien|jamais|aucune?)(?!\\p{L})` +
    `|(?<!\\p{L})(?:pas|plus|jamais|rien|sans|arrete[rz]? de|evite[rz]? de) (?:(?:la|le|les|encore) )?(?:re)?(?:lancer|demarrer)(?!\\p{L})` +
    `|(?<!\\p{L})(?:don'?t|do not|never|stop) (?:launch|start)(?:ing)?(?!\\p{L})`,
  'u',
)
/** Un arrêt tout court, en tête de phrase : « Stop », « Non, attends », ou « Non » seul. */
const LAUNCH_STOP = /^\s*(?:(?:non|ok|maestro)[\s,:]+)*(?:stop|attends?|attendez|arrete[rz]?|annule[rz]?|laisse[rz]? tomber|wait|hold|cancel)(?!\p{L})|^\s*non[\s,.!;]*$/u
const NAMED_REF = /(?:#|(?<!\p{L})[a-z]{2,4}-)([1-9]\d{0,4})(?![\d\p{L}-])/gu
const NEXT_REF = new RegExp(`^\\s*(?:(?:,|(?:et|ou|ni|la|le|les|tasks?|taches?)(?!\\p{L}))\\s*)*${LAUNCH_REF}`, 'u')

/**
 * Ce que la personne ne veut pas voir partir, de ses propres mots : les tasks nommées (« ne lance pas 8 »), ou `all` quand elle
 * arrête sans en nommer (« stop », « attends »), ou quand ses mots ne se démêlent pas du reste. Une question ou un constat ne
 * retient rien.
 */
export function launchRefused(text: string | undefined): { ids: string[]; all: boolean } {
  if (text !== undefined && text.trim() !== '' && personWords(text) === '' && !wakeTurn(text)) return { ids: [], all: true }
  const said = flat(personWords(text).replace(/«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`/g, ' ¤ ').replace(/\n+/g, ' ; '))
  const ids = new Set<string>()
  let all = false
  for (const sentence of said.split(/(?<=[.!?;])/)) {
    if (sentence.includes('?') || /^\s*(?:pourquoi|comment|why|how)(?!\p{L})/u.test(sentence)) continue
    const no = NO_LAUNCH.exec(sentence)
    if (!no && !LAUNCH_STOP.test(sentence)) continue
    const found: string[] = []
    for (let rest = no ? sentence.slice(no.index + no[0].length) : '', ref = NEXT_REF.exec(rest); ref; ref = NEXT_REF.exec(rest)) {
      found.push(ref[2]!)
      rest = rest.slice(ref[0].length)
    }
    if (found.length === 0) found.push(...[...sentence.matchAll(NAMED_REF)].map(m => m[1]!))
    if (found.length === 0) all = true
    for (const id of found) ids.add(id)
  }
  return { ids: [...ids], all }
}

/** Ce que Maestro reçoit avec un refus qui nomme ses tasks. */
export function launchRefusedText(ids: readonly string[], prefix?: string): string {
  return `Départ retenu par ${person()} dans ce message (RM-857) : ${ids.map(id => taskLabel(id, prefix)).join(', ')}. Ne ${ids.length > 1 ? 'les' : 'la'} lance pas ; le plugin ne ${ids.length > 1 ? 'les' : 'la'} fait plus partir sans clic dans cette conversation, tant que ${person()} ne dit pas de ${ids.length > 1 ? 'les' : 'la'} lancer.`
}

/** La ligne que Maestro écrit dans la carte d'une task que la personne a dit de lancer. */
const BRIEF_ONLY = (ref: string): string => `dans prompt et dans background, la seule ligne « ${SELF_BRIEF} : ${ref} »`

/**
 * Ce que Maestro reçoit avec cet ordre : la carte part directement, sans recopier de brief. `place` : le lieu que la personne
 * a dit (`placeAsked`) ; `noWorktree` : un projet sans code, où la session du Mac travaille dans le dossier.
 */
export function launchAskedText(ids: readonly string[], prefix?: string, cloud = true, o: { place?: 'cloud' | 'local'; noWorktree?: boolean } = {}): string {
  const refs = ids.map(id => taskLabel(id, prefix))
  const many = refs.length > 1
  const place = o.place === 'cloud'
    ? ' Lieu demandé : en cloud, target: "cloud".'
    : o.place === 'local'
      ? ` Lieu demandé : en local, sans target${o.noWorktree ? ', avec use_worktree: false' : ''}.`
      : ''
  return `Lancement demandé par ${person()} dans ce message (RM-857) : ${refs.join(', ')}. Pose ${many ? 'chaque carte' : 'sa carte'} en initiation user_asked ; ${BRIEF_ONLY(refs[0]!)}${many ? ' (le numéro de chacune)' : ''} : le plugin y met le brief entier au départ.${place}${cloud && o.place !== 'local' ? ` ${CLOUD_CLICK()}` : ''}`
}

/** L'identifiant d'une carte, lu dans la réponse de l'app : recopié seulement s'il n'a que la forme d'un identifiant. */
const CARD_ID = /^[A-Za-z0-9_.:-]+$/

/**
 * « Lance la carte » (RM-873, lot D) : ce que Maestro reçoit pour les cartes désignées, leur numéro seul, jamais leur titre.
 * La carte du Mac part par son `proposal_id` ; la carte cloud, que l'app ne démarre pas ainsi, se retire puis se repose.
 */
export function cardAskedText(cards: readonly { ref: string; target: 'cloud' | 'local'; proposal?: string }[]): string {
  const lines = cards.map(({ ref, target, proposal }) => {
    const id = proposal !== undefined && CARD_ID.test(proposal) ? proposal : undefined
    const at = target === 'cloud' ? ', target: "cloud"' : ''
    if (id === undefined) return `- ${ref} : pose sa carte en initiation user_asked${at} ; ${BRIEF_ONLY(ref)} : le plugin y met le brief entier au départ.`
    if (target === 'local') return `- ${ref}, carte au Mac : appelle start_session avec proposal_id: "${id}" et rien d'autre.`
    return `- ${ref}, carte cloud : retire-la (dismiss_task avec task_id "${id}"), puis pose-la de nouveau, sous le même titre, en initiation user_asked${at} ; ${BRIEF_ONLY(ref)}. Si l'app répond « Not withdrawn », ne repose rien : la session est peut-être partie, lis la liste des sessions.`
  })
  const cloud = cards.some(c => c.target === 'cloud')
  return [`Lancement demandé par ${person()} dans ce message (RM-873) : ${cards.map(c => c.ref).join(', ')}, carte${cards.length > 1 ? 's' : ''} en attente.`, ...lines, ...(cloud ? [CLOUD_CLICK()] : [])].join('\n')
}

/** Un singulier quand plusieurs cartes attendent : rien ne part, Maestro demande laquelle. */
export function whichCardText(refs: readonly string[]): string {
  return `Plusieurs cartes attendent (${refs.join(', ')}, dans l'ordre de pose) et le message de ${person()} n'en désigne aucune : ne lance rien, demande-lui laquelle en les nommant (RM-873).`
}

/** En Bypass, l'app n'ouvre jamais seule une session cloud, et rarement ailleurs : son clic se dit d'avance (choix de BBR, 2026-12-24). */
const CLOUD_CLICK = (): string => `En cloud, l'app attend un clic : dis à ${person()}, en une ligne, de cliquer Start sur la carte, et ne dis pas la task partie avant d'avoir vu sa session.`

/** Ce que Maestro reçoit quand l'ordre ne nomme pas de numéro : sa ligne d'abord, puis une seule carte sans clic. */
export function launchNewText(cloud = true): string {
  return `Lancement demandé par ${person()} dans ce message, sans numéro (RM-857) : ouvre sa ligne, ou complète celle du même sujet, puis pose sa carte en initiation user_asked ; dans prompt et dans background, la seule ligne « ${SELF_BRIEF} : » suivie de son numéro. Cet accord vaut pour une seule task, créée ou complétée dans ce tour, prête, à la date non dépassée et sans geste réservé. Un refus du plugin : pose sa carte en own_initiative.${cloud ? ` ${CLOUD_CLICK()}` : ''}`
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
function selfLaunchRules(cloud: boolean): string {
  return [
    `- Le message de ${person()} l'emporte : s'il dit de ne rien lancer, d'attendre ou de faire autre chose d'abord, ne lance rien. Sinon, réponds-lui et lance chaque task nommée dans ce tour, sans menu ni question.`,
    "- Outil start_session, initiation user_asked, contexte fresh, avec le titre et les champs donnés (chaque champ si l'outil l'accepte, sinon sans).",
    `- Dans prompt et dans background, écris la seule ligne « ${SELF_BRIEF} : » suivie du numéro : le plugin y met le brief entier et le contexte au départ. Un mot à ajouter pour la session va dans prompt, sous cette ligne.`,
    "- Un refus de l'app : ne réessaie pas en user_asked, pose sa carte (initiation own_initiative, la même ligne de brief) et dis en une ligne qu'un clic sur Start la lance. Sous Remote Control, ou un refus du plugin (place, file, lieu), suis ce que dit le refus.",
    `- Un vrai choix structurel se pose dans la session de la task, où ${person()} répond : ne le tranche pas et ne le demande pas ici.`,
    ...(cloud ? [`- ${CLOUD_CLICK()}`] : []),
    '- Puis une ligne qui dit les tasks parties, et celles qui attendent leur clic.',
  ].join('\n')
}

/**
 * Combien de tasks prêtes ne partent pas dans ce tour, par cause : la garde qui les retient (`DoseWhy`), l'avis du modèle pas à
 * jour (`verdict`), un document qui ne se lit pas (`doc`), un geste réservé (`click`), ou pas encore regardées (`later`).
 */
export type SelfLaunchWaiting = Partial<Record<DoseWhy | 'verdict' | 'doc' | 'click' | 'later', number>>

/** Ce qui retient les autres, par sa vraie cause : « une place » dit pour la charge faisait attendre la mauvaise chose (2026-12-24). */
function waitingText(w: SelfLaunchWaiting): string {
  const part = (n: number, one: string, many: string): string[] => (n > 0 ? [`${n} ${n > 1 ? `autres ${many}` : `autre ${one}`}`] : [])
  const parts = [
    ...part((w.project ?? 0) + (w.mac ?? 0) + (w.live ?? 0), 'suivra quand une place se libère', 'suivront quand une place se libère'),
    ...part(w.load ?? 0, 'suivra quand la charge du Mac baisse', 'suivront quand la charge du Mac baisse'),
    ...part(w.memory ?? 0, 'suivra quand la mémoire du Mac se détend', 'suivront quand la mémoire du Mac se détend'),
    ...part(w.verdict ?? 0, "attend l'avis du modèle sur son texte", "attendent l'avis du modèle sur leur texte"),
    ...part(w.doc ?? 0, 'garde son clic, un de ses documents ne se lit pas', 'gardent leur clic, un de leurs documents ne se lit pas'),
    ...part(w.click ?? 0, 'garde son clic, elle porte un geste réservé', 'gardent leur clic, elles portent un geste réservé'),
    ...part(w.later ?? 0, 'sera regardée au prochain message', 'seront regardées au prochain message'),
  ]
  return parts.length > 0 ? ` ${parts.join(' ; ')}.` : ''
}

/**
 * La consigne jointe au contexte de Maestro. L'accord est la règle du plugin, pas un mot que la
 * personne viendrait d'écrire : la consigne le dit, laisse son message l'emporter, et rend toute task refusée à sa carte.
 * `cards` : celles du cloud, au tour que l'app ouvre à la fin des sessions de Maestro, où elle n'accepte que leur carte. `given` : les tasks
 * déjà données dans cette conversation, redites en une ligne ; `rules` faux : la règle l'est aussi.
 * `cloud` faux : la personne a coupé le cloud (RM-625), la consigne n'en parle plus.
 */
export function selfLaunchText(fresh: readonly SelfLaunch[], o: { waiting: SelfLaunchWaiting; cards?: readonly Named[]; given?: readonly Named[]; rules?: boolean; cloud?: boolean }): string {
  const given = o.given ?? []
  const all = [...fresh, ...given]
  const many = all.length > 1
  if (fresh.length === 0 && o.rules === false)
    return `Départ seul (RM-857) : ${named(all)} ${many ? 'restent prêtes' : 'reste prête'} ; la consigne, ${many ? 'leurs titres et leurs champs' : 'son titre et ses champs'} donnés plus haut valent, inchangés, sauf si ${person()} a dit de ne pas lancer.`
  const rest = waitingText(o.waiting)
  const cloud = o.cloud !== false
  const cards = o.cards ?? []
  const card = cards.length > 0 ? ` En carte (initiation own_initiative) : ${named(cards)}, à qui ce tour refuse un départ en cloud ; sans clic au bout de dix minutes, ${cards.length > 1 ? 'elles partent' : 'elle part'} au Mac au prochain message que ${person()} tape ici.` : ''
  return [
    `Départ seul (RM-857), écrit par le plugin roadmap, dont c'est la règle dans un projet de code : ${many ? 'ces tasks sont prêtes et leurs places sont libres' : 'cette task est prête et sa place est libre'} : ${named(all)}.${card}${rest}`,
    o.rules === false ? `La consigne donnée plus haut vaut, inchangée, sauf si ${person()} a dit de ne pas lancer.` : selfLaunchRules(cloud),
    ...(given.length > 0 ? [`Déjà données, inchangées : ${named(given)}.`] : []),
    ...fresh.map(t => ['', `### ${t.title}`, ...(t.fields.length > 0 ? [`Champs : ${t.fields.join(', ')}`] : []), `${SELF_BRIEF} : ${taskLabel(t.id, t.prefix)}`].join('\n')),
  ].join('\n')
}

/**
 * Un tour réveillé par la fin d'une session où l'app refuse tout départ : Remote Control allumé sur Maestro (« this turn didn't
 * begin with a message from them »), ou (`words`, F338) un message de machine arrivé depuis le dernier mot de la personne. Les tasks prêtes se disent une fois, sans rien demander ; la consigne vient au message tapé.
 */
export function selfLaunchRemoteText(tasks: readonly Named[], why: 'remote' | 'words' = 'remote'): string {
  const many = tasks.length > 1
  return `Départ seul (RM-857) : ${named(tasks)} ${many ? 'sont prêtes' : 'est prête'}, mais ${why === 'remote' ? 'Remote Control est allumé sur ce Maestro : ' : ''}l'app refuse tout départ sur un tour que ${person()} n'a pas ouvert. N'appelle pas start_session et ne pose pas de carte pour ${many ? 'elles' : 'elle'} ; dis-le en une ligne : ${many ? 'elles partiront' : 'elle partira'} au prochain message que ${person()} tape, ici ou au téléphone, si une place est libre.`
}
