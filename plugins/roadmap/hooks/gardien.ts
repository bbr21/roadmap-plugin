// Le gardien de Maestro (#528, BBR le 2026-11-12) : une session permanente « Gardien · <projet> », lancée par Maestro,
// qui seule relit, fusionne, publie et clôt, pendant que Maestro garde la conversation, les lignes et les lancements.
// Les « prête à fusionner » des sessions et le réveil cloud (#496) vont à elle ; sans gardien ouvert, à Maestro.
// Fonctions pures : `register.tsx` lit la liste des sessions et envoie les messages. Le gardien se reconnaît à son
// titre et à la liste des sessions, sans clé de store : un gardien archivé rend seul la main à Maestro.

import { person } from './lecture'
import { sessionTitleId, type ChildWake } from './parse'

/** Le premier mot du titre, « Gardien », que ne suit ni lettre, ni chiffre, ni souligné. */
const GARDIEN_TITLE = /^\s*gardien(?![\p{L}\p{N}_])/iu

/** Une session gardien, à son titre « Gardien … », comme Maestro au sien. */
export function isGardienSession(title: string): boolean {
  return GARDIEN_TITLE.test(title)
}

/** Le titre de la carte du gardien : « Gardien · <dossier du projet> » ; sans dossier, « Gardien ». */
export function gardienTitle(folder: string): string {
  const name = folder.replace(/\/+$/, '').split('/').pop()?.trim() ?? ''
  return name === '' ? 'Gardien' : `Gardien · ${name}`
}

/** La rangée du gardien ouvert d'un Maestro (la recherche que `gardienOf` et `gardienBandRow` partagent, #561). */
function gardienRow(rows: readonly unknown[], maestroId: string): { sessionId: string; title: string; isRunning?: boolean } | undefined {
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as { sessionId?: unknown; title?: unknown; startedBy?: unknown; isArchived?: unknown; isRunning?: unknown }
    if (typeof r.sessionId !== 'string' || typeof r.title !== 'string') continue
    if (r.startedBy === maestroId && r.isArchived === false && isGardienSession(r.title)) return { sessionId: r.sessionId, title: r.title, ...(typeof r.isRunning === 'boolean' ? { isRunning: r.isRunning } : {}) }
  }
  return undefined
}

/**
 * Le gardien ouvert d'un Maestro, d'après les rangées de `list_sessions` : lancé par lui (`startedBy`), pas archivé,
 * titré Gardien. Une rangée sans `isArchived` ne compte pas : on ne sait pas si elle est ouverte.
 */
export function gardienOf(rows: readonly unknown[], maestroId: string): string | undefined {
  return gardienRow(rows, maestroId)?.sessionId
}

/**
 * À qui écrit le relais (#716), dans l'ordre : le gardien ouvert de ce Maestro, puis Maestro s'il est ouvert. Une rangée
 * archivée, ou sans `isArchived`, ne compte pas ; personne : liste vide.
 */
export function relayTarget(rows: readonly unknown[], maestroId: string): { id: string; role: 'gardien' | 'maestro' }[] {
  const gardien = gardienOf(rows, maestroId)
  const maestro = rows.some(raw => {
    const r = raw as { sessionId?: unknown; isArchived?: unknown } | null
    return r?.sessionId === maestroId && r.isArchived === false
  })
  return [...(gardien !== undefined ? [{ id: gardien, role: 'gardien' as const }] : []), ...(maestro ? [{ id: maestroId, role: 'maestro' as const }] : [])]
}

/**
 * Le premier gardien ouvert dont le `cwd` est dans le dossier du projet (un des préfixes de `match`), quel que soit le
 * Maestro qui l'a lancé (#577). Une rangée sans `isArchived` ou sans `cwd` ne compte pas.
 */
function gardienRowInProject(rows: readonly unknown[], match: readonly string[]): { sessionId: string; title: string; isRunning?: boolean } | undefined {
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as { sessionId?: unknown; title?: unknown; cwd?: unknown; isArchived?: unknown; isRunning?: unknown }
    if (typeof r.sessionId !== 'string' || typeof r.title !== 'string' || typeof r.cwd !== 'string') continue
    const cwd = r.cwd
    if (r.isArchived === false && isGardienSession(r.title) && match.some(prefix => cwd.startsWith(prefix))) return { sessionId: r.sessionId, title: r.title, ...(typeof r.isRunning === 'boolean' ? { isRunning: r.isRunning } : {}) }
  }
  return undefined
}

/**
 * La ligne du gardien dans la bande de Maestro (#561), avec son titre et son état : `wait` quand il pose une question
 * (elle l'emporte), `idle` quand sa session ne tourne pas (`isRunning: false`, au repos entre deux livraisons, #709),
 * sinon `live`. D'abord le gardien de ce Maestro (celui de `gardienOf`) ; sinon, avec `match` (les dossiers du projet,
 * la règle du suivi des sessions), le premier gardien ouvert du projet, quel que soit le Maestro qui l'a lancé (#577,
 * écart 1 de la preuve de #561, finding F42). `gardienOf` ne change pas : les « prête à fusionner » vont au gardien du
 * Maestro parent, par Maestro. Rien sans gardien ouvert.
 */
export function gardienBandRow(rows: readonly unknown[], maestroId: string, o: { asking?: boolean; match?: readonly string[] } = {}): { sessionId: string; title: string; state: 'live' | 'wait' | 'idle' } | undefined {
  const row = gardienRow(rows, maestroId) ?? (o.match !== undefined && o.match.length > 0 ? gardienRowInProject(rows, o.match) : undefined)
  return row === undefined ? undefined : { sessionId: row.sessionId, title: row.title.trim(), state: o.asking ? 'wait' : row.isRunning === false ? 'idle' : 'live' }
}

/** Les états d'une fin de tour qui vont au gardien : une livraison à faire. Le reste est la conversation de Maestro. */
export function goesToGardien(kind: ChildWake['kind']): boolean {
  return kind === 'ready' || kind === 'partial'
}

/** Le refus d'une carte Gardien : posée hors d'un Maestro, ou alors que ce Maestro a déjà son gardien ouvert. */
export function gardienCardRefusal(o: { title: string; maestro: boolean; open: boolean }): string | undefined {
  if (!isGardienSession(o.title)) return undefined
  const head = 'Carte refusée (#528, un gardien par Maestro) :'
  if (!o.maestro) return `${head} seul Maestro pose la carte de son gardien. Une session de tâche n'en a pas.`
  if (o.open) return `${head} ton gardien est déjà ouvert. Écris-lui par message ce qu'il doit savoir, sans en lancer un second.`
  return undefined
}

/**
 * Le rappel fait à Maestro quand il pose une carte de tâche (« #N · … ») dans un projet de code sans gardien ouvert :
 * poser aussi la carte du gardien. À chaque carte de tâche posée tant qu'aucune carte Gardien ne l'a été (`told`, #615) ;
 * rien pour une carte qui n'est pas une tâche.
 */
export function gardienReminder(o: { maestro: boolean; code: boolean; cardTitle: string; open: boolean; told: boolean; script: string }): string | undefined {
  if (!o.maestro || !o.code || o.open || o.told || sessionTitleId(o.cardTitle) === undefined) return undefined
  return [
    "Plugin roadmap (#528) : tu lances une tâche de code et tu n'as pas de gardien ouvert.",
    `Pose aussi sa carte, dans ce tour : \`python3 "${o.script}" carte <dossier principal>\` rend son titre, son modèle, son effort, \`use_worktree\` et son brief ; pose-la telle quelle (\`start_session\`, \`own_initiative\`, \`fresh\`). Quand ${person()} vient de taper le message de ce tour : lance-la directement (\`user_asked\`, RM-857), et sa carte si l'app refuse ; sinon, le clic sur Start lui reste.`,
    'Une fois ouvert, lui seul relit, fusionne, publie et clôt ; toi, tu gardes la conversation, les lignes et les lancements (skill roadmap:maestro, « Le gardien »). Sans gardien, tu fusionnes comme avant.',
  ].join('\n')
}

/**
 * La règle des lots (#774), pour le gardien : la ligne d'une tâche à lots (`lots:` faits/total) ne se clôt ni ne
 * s'archive avant son dernier lot. En lots parallèles (#793), chaque lot a sa session : compté, elle s'archive, et
 * Maestro lance les lots devenus prêts, deux au plus.
 */
const LOTS_DELIVERY_RULE =
  "Lots (#774) : si la ligne de la PR porte `lots:` et que le lot fusionné n'est pas le dernier (faits + 1 < total), compte-le par `lot-done` (skill tasks, la lettre du lot) et n'archive pas la session de la tâche avant le dernier lot (exception à #769) ; préviens-la par un commentaire de sa PR (et par `SendMessage` si elle est locale) en disant le lot fusionné, la version et le compte. En lots parallèles (#793 : la section « Lots » de la fiche dit `après :`), chaque lot a sa session, titrée « #N · lot X · … » : lance `lot-done` avec `version` et le `pr` du lot : il poste lui-même sur la PR du lot « lot X compté par Maestro le AAAA-MM-JJ, version X.Y.Z, lots:<faits>/<total> » (#795 ; s'il dit « NON posté », lance la commande `gh pr comment` qu'il donne), archive la session de ce lot (elle n'a mené que lui), puis écris à Maestro les lots devenus prêts (`lots_paralleles.py prets <dossier> <id>`, skill maestro), qu'il lance, deux au plus. Au dernier lot, la règle #769 qui suit s'applique."

/** La même règle, dans la consigne qui suit une fusion (#774, #793). */
const LOTS_MERGE_RULE =
  "Lots (#774) : si la ligne porte `lots:` et que ce lot n'est pas le dernier (faits + 1 < total), le geste est `lot-done` (skill tasks, la lettre du lot fusionné), ni `done` ni `handoff` : la ligne reste ouverte, la session de la tâche n'est pas archivée, et tu préviens la session par un commentaire de sa PR (et par `SendMessage` si elle est locale) en disant le lot fusionné, la version et le compte. En lots parallèles (#793 : la section « Lots » de la fiche dit `après :`), chaque lot a sa session, titrée « #N · lot X · … » : lance `lot-done` avec `version` et le `pr` du lot : il poste lui-même sur la PR du lot « lot X compté par Maestro le AAAA-MM-JJ, version X.Y.Z, lots:<faits>/<total> » (#795 ; s'il dit « NON posté », lance la commande `gh pr comment` qu'il donne), archive la session de ce lot (elle n'a mené que lui), puis écris à Maestro les lots devenus prêts (`lots_paralleles.py prets <dossier> <id>`, skill maestro), qu'il lance, deux au plus. Au dernier lot, la règle ci-dessus s'applique."

/** Après une fusion ou une publication faite par le gardien : sa ligne à Maestro, la seule nouvelle qu'il lui doit. */
export function gardienDeliveryNote(maestroId: string): string {
  return [
    `Tu es le gardien (#528) : la ligne close, écris à Maestro (SendMessage, ${maestroId}) une seule ligne par tâche, « #N livrée X.Y.Z : ce qui change » (sans publication, « #N fusionnée : ce qui change »), avec ce qui lui revient s'il y a lieu (« rendu : ouvre sa preuve » ; « reste en #M, au Mac : pose sa carte », #772). Rien d'autre ne lui est dit.`,
    // #774 : une tâche à lots ne se clôt ni ne s'archive avant son dernier lot.
    LOTS_DELIVERY_RULE,
    // #769 : décision de la personne du 2026-12-10 (docs/decisions.md).
    `Puis, sa PR fusionnée et sa publication ou son déploiement vérifiés, après \`prise_pr.py lacher\` et ta ligne à Maestro, archive la session de la tâche (\`archive_session\` avec son id), sans demander, même si sa ligne reste ouverte (publication à suivre), et ajoute « session archivée » à ta ligne (#769). Déjà archivée par l'app à la fusion : rien à faire. Jamais Maestro ni toi, ni une PR non fusionnée, ni une session dont le dernier message attend encore ${person()} (#674 : sa question se perdrait ; dis-le à Maestro). Une publication retenue (suite rouge) rouvre la session fautive (\`unarchive_session\`) avant de la lui renvoyer.`,
  ].join('\n')
}

/**
 * Les enfants de Maestro sans son gardien : il n'est ni « silencieux », ni « prêt », ni « à archiver » dans les
 * nouvelles des enfants (#84). Il est au repos entre deux livraisons par nature, et ne s'archive qu'à la demande.
 */
export function withoutGardien<T extends { title: string }>(children: readonly T[]): T[] {
  return children.filter(c => !isGardienSession(c.title))
}

/**
 * Le rôle d'une session qui lit le réveil cloud (#759) : une session titrée « Gardien … » est le gardien, avec ou sans
 * parent sur sa fiche et même si son id porte une marque Maestro ; sinon Maestro, par sa marque ; sinon aucun.
 */
export function wakeRoleOf(o: { title: string; maestro: boolean }): 'gardien' | 'maestro' | undefined {
  if (isGardienSession(o.title)) return 'gardien'
  return o.maestro ? 'maestro' : undefined
}

/**
 * La consigne qui suit une fusion faite par le gardien ou par Maestro (#759, #772) : la ligne se clôt dans le même tour
 * et chaque reste (preuve au Mac, migration, oui de la personne) ouvre la sienne. Écrire seulement pourquoi la ligne
 * reste ouverte laissait le reste sans porteur (PR 988 et 992 d'adBricks, un à trois jours) : ce mot ne vaut plus que
 * pour une publication à venir.
 */
export function mergeClosingNote(): string {
  return [
    'Plugin roadmap (#759, #772) : cette PR est fusionnée, la ligne de sa tâche reste ouverte tant que personne ne la clôt.',
    'Dans ce même tour, clos-la (skill maestro, § 6 ; `tasks.py write --apply`, qui poste « ligne close par Maestro » sur sa PR) : `done` si rien ne reste.',
    `S'il reste quelque chose à faire (une preuve au Mac, une migration, un oui de ${person()}), clos-la quand même par \`handoff\` avec \`missing\`, qui ouvre la ligne du reste dans la même écriture ; un second reste, par un \`add\` de plus. Une preuve : \`holds: false\`, elle ne retient aucune tâche liée ; un geste dont la suite dépend (une migration) les retient. Un geste de ${person()} : \`waiting\` à son nom, qui pose attend:. Un reste à faire au Mac : son libellé dit « au Mac », et Maestro pose sa carte locale.`,
    LOTS_MERGE_RULE,
    'Seule une publication à venir garde la ligne ouverte : écris-le sur la PR, en une ligne finie par la marque `<!-- roadmap:gardien -->`, avec le moment où elle se clora. Tant que la ligne reste ouverte, le panneau le redit 2 h, 4 h, 8 h… après ce mot.',
  ].join('\n')
}
