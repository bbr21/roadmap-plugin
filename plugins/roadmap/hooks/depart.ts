// Le départ au lieu de la reco (#465, demande de BBR du 2026-11-11) : la carte que Maestro pose de lui-même part au lieu
// que dit la reco, cloud ou Mac ; le lieu que BBR choisit dans le panneau l'emporte (#479). Fonctions pures, sans
// moteur : `register.tsx` les appelle.

import { person, projectSettings, taskLabel, withoutPlace, type Source } from './parse'

/** Le lieu d'une session : le cloud (une VM claude.ai) ou le Mac. */
export type Place = 'cloud' | 'mac'

/** L'outil de l'app qui retire une carte « New session » encore en attente de Start (#465). */
export const DISMISS_TASK_TOOL = 'mcp__ccd_session__dismiss_task'

/** L'attente bornée d'une carte posée par le panneau : au-delà, rien n'est parti et la fiche le dit (#465). */
export const CARD_DEADLINE_MS = 30_000

/** La note d'une carte à laquelle l'app n'a pas répondu dans `CARD_DEADLINE_MS`. */
export const CARD_LATE_WHY = `l'app n'a pas répondu en ${CARD_DEADLINE_MS / 1000} s ; rien n'est parti, relance d'un clic`

/** #614 : la raison d'une reco locale faute de dépôt que le cloud puisse cloner. */
export const NO_REPO_WHY = 'aucun dépôt joignable (ni depot dans .claude/roadmap.json, ni remote GitHub) : le cloud ne peut pas prendre la tâche'

/** RM-625 : la raison d'un départ local quand la personne a coupé le cloud ; le même texte que `RAISON` de `cloud_permis.py`. */
export const CLOUD_OFF_WHY = 'le cloud est coupé (volet Réglages, « Autoriser le cloud ») : tout part en local'

/** #614 : sans dépôt joignable (`repo` absent), la reco dit toujours le Mac, avec `NO_REPO_WHY` ; sinon elle reste telle quelle. */
export function reachableReco<T extends { lieu: Place | string; why: string }>(reco: T, repo: string | undefined): T {
  return repo === undefined ? { ...reco, lieu: 'mac', why: NO_REPO_WHY } : reco
}

/** Le lieu d'une carte `start_session` : `target: "cloud"` en cloud, toute autre carte en local. */
export function cardTargetOf(card: Record<string, unknown>): Place {
  return card.target === 'cloud' ? 'cloud' : 'mac'
}

/**
 * #479 : le lieu que la personne a choisi dans le panneau, lu dans le brief de la carte : la ligne « Cible : en local,
 * choisi dans le panneau … » (ou « le cloud ») ; « le Mac » d'une carte d'avant (#509) se lit encore.
 * Le panneau l'écrit (`withTargetNote`) quand le ▶ contredit la reco et passe par Claude. Seule une ligne entière qui commence ainsi compte ; « comme recommandé » ou rien : `undefined`.
 */
export function panelChoiceIn(prompt: unknown): Place | undefined {
  if (typeof prompt !== 'string') return undefined
  const m = /^Cible : (?:le (Mac|cloud)|(en local)), choisi dans le panneau\b/m.exec(prompt)
  return m ? (m[1] === 'cloud' ? 'cloud' : 'mac') : undefined
}

/**
 * Le refus d'une carte dont le lieu contredit la reco de sa ligne #N, avec l'appel juste : `target`, titre de la ligne
 * (sans le lieu, que le hook écrit après le numéro), et pour le cloud la branche et le brief de `brief_cloud.py`. Même lieu,
 * ou lieu choisi dans le panneau (`chosen`, #479) : `undefined`. Seule la carte que Maestro pose de lui-même suit la reco ;
 * le lieu se change encore au Start de la carte, par la personne.
 */
export function recoTargetRefusal(o: { id: string; prefix?: string; cardTarget: Place; reco: Place; why: string; title: string; branch: string; chosen?: Place }): string | undefined {
  if (o.cardTarget === o.reco || o.chosen === o.cardTarget) return undefined
  const why = o.why.trim() ? ` (${o.why.trim()})` : ''
  const head = `Carte refusée (#465) : la reco de ${taskLabel(o.id, o.prefix)} dit ${o.reco === 'cloud' ? 'cloud' : 'local'}${why}, et une carte que tu poses de toi-même part au lieu de la reco (seul un choix fait dans le panneau, que son brief dit, l'emporte).`
  if (o.reco === 'cloud') {
    return `${head} Repose-la avec start_session, target: "cloud", le titre « ${o.title} » et pour prompt la sortie de brief_cloud.py <dossier principal> ${o.id} --branche ${o.branch} (reco_cloud.py <dossier principal> ${o.id} --carte donne la même carte). La personne peut encore choisir le local au Start de la carte.`
  }
  return `${head} Repose-la sans target, en local, avec le titre « ${o.title} » et le brief d'une session du Mac. La personne peut encore choisir le cloud au Start de la carte.`
}

/** RM-625 : le refus d'une carte cible cloud quand la personne a coupé le cloud, avec l'appel juste. */
export function cloudOffRefusal(title?: string): string {
  const named = title ? `, avec le titre « ${withoutPlace(title)} »` : ''
  return `Carte refusée (RM-625) : ${person()} a coupé le cloud dans le volet Réglages (« Autoriser le cloud »), pour tous ses projets. Repose-la avec start_session, sans target, en local${named}, avec le brief d'une session du Mac et non un brief cloud. Une suite de main se lance par la file du Mac. Ne propose pas de rallumer le cloud : c'est son choix.`
}

/**
 * L'identifiant de la carte posée, lu dans la réponse de l'app : `task_id` ou `proposal_id` (en texte ou en JSON), sinon
 * un `task_…` nu, la forme que prend `dismiss_task` ; absent : `undefined`.
 */
export function proposalIdIn(text: string | undefined): string | undefined {
  if (!text) return undefined
  const named = /\b(?:task|proposal)_?id\b["']?\s*[:=]\s*["']?([A-Za-z0-9_.:-]+)/i.exec(text)
  return named?.[1] ?? /\btask_[A-Za-z0-9]+\b/.exec(text)?.[0]
}

/** L'appel qui retire la carte `id` encore en attente de Start (`dismiss_task`, son `task_id`). */
export function dismissCall(id: string, target: Place): { tool: string; task_id: string; reason: string } {
  return { tool: DISMISS_TASK_TOOL, task_id: id, reason: `remplacée par un départ ${target === 'cloud' ? 'en cloud' : 'en local'} (#465)` }
}

/** Le plus court contexte qu'accepte l'app pour une carte `context: "fresh"` (refus : « needs a background of at least 80 characters »). */
export const FRESH_BACKGROUND_MIN = 80

/**
 * Une carte que le plugin met en contexte neuf garde le contexte de Claude s'il est assez long, sinon prend `fallback`
 * (#510, cas AAFES #653 : la carte de mission posée par Claude sans contexte, refusée par l'app).
 */
export function withFreshBackground(card: Record<string, unknown>, fallback: string): Record<string, unknown> {
  const own = typeof card.background === 'string' ? card.background.trim() : ''
  return own.length >= FRESH_BACKGROUND_MIN ? card : { ...card, background: fallback }
}

/**
 * #809 : le contexte d'une carte neuve de tâche (Mac ou autre) que Claude pose sans contexte assez long : la tâche, sa
 * place dans la chaîne (`après:`, mère), et le renvoi à sa ligne de roadmap, qui fait foi. Toujours d'au moins
 * `FRESH_BACKGROUND_MIN` caractères, que l'app exige d'une carte en contexte neuf.
 */
export function taskCardBackground(project: string, task: { id: string; prefix?: string; label: string; nom?: string; apres?: string; parent?: string; section?: string }): string {
  // `après:` porte un numéro ou le début d'un libellé : seul un numéro prend son « # ».
  const ref = (v: string) => (/^#?(?:[A-Z]{2,4}-)?\d+$/.test(v.trim()) ? (task.prefix ? taskLabel(v.trim().replace(/^#?(?:[A-Z]{2,4}-)?/, ''), task.prefix) : `#${v.trim().replace(/^#/, '')}`) : `« ${v.trim()} »`)
  const after = task.apres ? `elle vient après ${ref(task.apres)}` : "elle n'attend aucune autre tâche"
  const mother = task.parent ? `, mère ${ref(task.parent)}` : ''
  const text = `Tâche ${taskLabel(task.id, task.prefix)} du projet ${project} : ${task.nom ?? task.label}. Place dans la chaîne : ${after}${mother}. Carte lancée depuis la roadmap du plugin roadmap : sa ligne de ROADMAP fait foi.`
  return text.length >= FRESH_BACKGROUND_MIN ? text : text.padEnd(FRESH_BACKGROUND_MIN, '.')
}

/** Le contexte d'une carte de mission (#476), le même pour la carte du panneau et celle que pose Claude (#510). */
export function missionCardBackground(source: Source, id: string): string {
  return `Mission ${taskLabel(id, source.prefix)} du projet ${source.name}, lancée en cloud depuis le panneau roadmap (#476) : sans branche ni PR ; Maestro la suit par mission_cloud.py retour puis fin (skill roadmap:maestro, § 2 ter).`
}

/** Le contexte d'une carte cloud de code (#416), le même pour la carte du panneau et celle que pose Claude (#510). */
export function cloudCardBackground(source: Source, id: string): string {
  const depot = projectSettings(source).depot
  return `Tâche ${taskLabel(id, source.prefix)} du projet ${source.name}, lancée en cloud depuis le panneau roadmap (#416) : la session tourne dans une VM claude.ai où le plugin ne sert que par ses skills (#457) ; ses règles sont dans docs/session-cloud.md du dépôt${depot ? ` ${depot}` : ''}, Maestro la suit par sa PR sur le Mac.`
}
