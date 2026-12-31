// La ligne prise seule au départ d'une session cloud (#474, suite de #458) : une carte cloud que pose Maestro attend le
// Start de la personne, et l'app ne dit ce départ à Maestro qu'à son réveil suivant (le 2026-11-11, #468 est restée hors
// de la bande jusqu'au message suivant de BBR). Le brief cloud fait pousser sa branche à la session dans sa première
// minute ; le panneau, qui a vu passer la carte, regarde cette branche sur origin une fois par minute au plus, tant
// qu'une carte attend, et prend la ligne dès qu'elle paraît. La prise de Maestro au message de l'app reste en filet :
// les deux sont la même (`takeCloudLine`), et la seconde ne change rien. Fonctions pures : `register.tsx` les appelle.

import { cloudStartRefusal, isPlainBranch, launchAdvanceVerdict, lineHolder, person, taskLabel } from './parse'

/** Une carte cloud surveillée : sa tâche, la branche que son brief nomme, le dépôt où la chercher, et quand. */
export type CloudWatch = {
  /** `<racine du projet>|<id>` : une carte par tâche. */
  key: string
  /** La racine du projet (`source.root ?? source.dir`) : seul un panneau de ce projet prend la ligne. */
  root: string
  id: string
  branch: string
  /** Le dossier git dont `origin` porte la branche (le dépôt de code, `depot` compris). */
  repo: string
  /** La tête de la branche sur origin quand la carte a été posée ('' : absente) : seule une poussée nouvelle compte. */
  base: string
  at: number
  checkedAt: number
  /** La session qui a demandé ce départ sans clic (`cloudRequested`) ; absente : une carte, qui attend un clic par nature. */
  by?: string
  /** Son silence est dit : une fois, jamais deux. */
  told?: boolean
  /** La session qui a posé la carte, et l'identifiant que l'app lui a rendu : elle seule peut la retirer. */
  from?: string
  proposal?: string
  /** La même session, telle que la voit `CLAUDE_CODE_SESSION_ID` (`from` est l'identifiant de l'app) : `prise.py --par` (RM-897). */
  session?: string
  /** La carte reste : la personne a choisi le cloud au panneau, ou son retrait a été refusé (déjà partie). */
  stays?: boolean
  /** La carte reprend une task arrêtée sur la branche qui tient déjà sa ligne (RM-443) : la prise n'ajoute que le lieu. */
  resume?: boolean
  /** La prise lue quand la carte de reprise a été posée : `prise.py --reprendre` la cite (RM-896). */
  prise?: string
  /** Un autre tient la task (RM-896) : qui, où, depuis quand. La carte attend que la session qui l'a posée l'apprenne. */
  refused?: string
}

/** La clé du store des cartes surveillées d'une version d'avant ou d'une session sans HOME (RM-817 : sinon un fichier par projet). */
export const CLOUD_WATCH_KEY = 'cloud-watch'

/** Le rythme du regard sur origin : une fois par minute au plus, toutes sessions confondues. */
export const CLOUD_WATCH_EVERY_MS = 60_000

/** Une carte jamais démarrée (ou démarrée sur le Mac) cesse d'être surveillée au bout de 12 h. */
export const CLOUD_WATCH_TTL_MS = 12 * 3_600_000

/** Une demande acceptée part en 6 s à 2 min quand sa conversation est ouverte (relevé du 2026-12-23) : au-delà, son silence se dit. */
export const CLOUD_START_SILENT_MS = 3 * 60_000

/** Une carte cloud sans clic part au Mac au bout de ce délai (BBR, 2026-12-24, RM-857). */
export const CLOUD_UNCLICKED_MS = 10 * 60_000

/** Au plus tant de cartes gardées : les plus récentes. */
const CLOUD_WATCH_MAX = 20

/** La branche que nomme un brief cloud (« Travaille sur la branche `feat/x` »), sinon `undefined`. */
export function briefBranchOf(prompt: unknown): string | undefined {
  if (typeof prompt !== 'string') return undefined
  return /Travaille sur la branche `([^`\s]+)`/.exec(prompt)?.[1]
}

/** Le brief reprend-il une task arrêtée (`cloudResumeRule`, jumelle de `REGLE_REPRISE`) ? */
export function isResumeBrief(prompt: unknown): boolean {
  return typeof prompt === 'string' && prompt.includes("Reprise d'une task arrêtée : la branche est déjà poussée")
}

/** La liste gardée (fichier ou store), les entrées mal formées écartées. */
export function watchList(stored: unknown): CloudWatch[] {
  if (!Array.isArray(stored)) return []
  return stored.filter((w): w is CloudWatch => {
    const o = w as Record<string, unknown> | null
    return (
      !!o &&
      ['key', 'root', 'id', 'branch', 'repo', 'base'].every(k => typeof o[k] === 'string') &&
      typeof o.at === 'number' &&
      typeof o.checkedAt === 'number'
    )
  })
}

/** Une carte de plus : elle remplace celle de la même tâche ; les plus anciennes tombent au-delà du plafond. */
export function addWatch(list: readonly CloudWatch[], entry: CloudWatch): CloudWatch[] {
  return [...list.filter(w => w.key !== entry.key), entry].slice(-CLOUD_WATCH_MAX)
}

/** Les cartes encore vivantes (`kept`), et parmi elles celles qu'il est temps de regarder (`due`). */
export function dueWatches(list: readonly CloudWatch[], now: number): { due: CloudWatch[]; kept: CloudWatch[] } {
  const kept = list.filter(w => now - w.at < CLOUD_WATCH_TTL_MS)
  return { kept, due: kept.filter(w => now - w.checkedAt >= CLOUD_WATCH_EVERY_MS) }
}

/** L'app a pris une demande cloud : en Bypass elle attend le clic Start, sinon elle l'ouvre conversation à l'écran, ou jamais (RM-857). */
export function cloudRequested(text: string | undefined): boolean {
  return /\bRequested a cloud session\b/i.test(text ?? '')
}

/** Les demandes de la session `own` restées sans départ assez longtemps, pas encore dites. */
export function silentStarts(list: readonly CloudWatch[], own: string | undefined, now: number): CloudWatch[] {
  return own === undefined ? [] : list.filter(w => w.by === own && w.told !== true && now - w.at >= CLOUD_START_SILENT_MS)
}

/** Les cartes de la session `own` restées sans clic assez longtemps pour partir au Mac. */
export function unclickedCards(list: readonly CloudWatch[], own: string | undefined, now: number): CloudWatch[] {
  return own === undefined ? [] : list.filter(w => w.from === own && w.proposal !== undefined && w.stays !== true && now - w.at >= CLOUD_UNCLICKED_MS)
}

/** Ce que Maestro reçoit d'un départ resté muet : le geste à dire, et de ne pas demander deux fois la même session. */
export function silentStartText(watches: readonly Pick<CloudWatch, 'id'>[], prefix?: string): string {
  const many = watches.length > 1
  return [
    `Départ cloud muet (message du plugin roadmap, pas de ${person()}) : ${watches.map(w => taskLabel(w.id, prefix)).join(', ')}, départ demandé il y a plus de trois minutes, et rien n’a démarré : aucune branche sur origin.`,
    `L'app attend le plus souvent un clic : une session en Bypass n'ouvre jamais seule une session cloud, et la demande reste en carte. Dis à ${person()}, en une ligne : revenir ici, puis cliquer Start sur ${many ? 'leurs cartes' : 'sa carte'}, et te dire ce qu'elle affiche si elle refuse.`,
    `Ne ${many ? 'les' : 'la'} redemande pas en plus de ${many ? 'leurs cartes' : 'sa carte'} : deux sessions partiraient sur la même ligne. ${many ? 'Des cartes disparues' : 'Une carte disparue'} : retire d'abord la demande (dismiss_task), puis redemande ; si l'app répond « Not withdrawn », la session est peut-être partie : ne redemande rien, lis la liste des sessions.`,
    `Sans clic au bout de dix minutes, ${many ? 'ces cartes restent' : 'cette carte reste'} : au prochain message que ${person()} tape ici, le plugin ${many ? 'les' : 'la'} retire et fait partir ${many ? 'les tasks' : 'la task'} au Mac, si une place est libre et si aucun geste réservé ne l'en empêche (RM-857).`,
  ].join('\n')
}

/** Les têtes de branche d'une sortie de `git ls-remote --heads` : branche → sha. */
export function remoteHeads(stdout: string): Record<string, string> {
  const heads: Record<string, string> = {}
  for (const line of stdout.split('\n')) {
    const m = /^([0-9a-f]{7,64})\s+refs\/heads\/(\S+)\s*$/.exec(line.trim())
    if (m) heads[m[2]!] = m[1]!
  }
  return heads
}

// --- La prise unique (RM-896) -------------------------------------------------------------------------------------------
// `scripts/prise.py` donne la task au premier qui la demande (une branche `prise/<task>` d'origin), avant que la ligne ne
// s'écrive. Son code de sortie est le contrat ; son JSON dit qui tient.

/** Ce que `prise.py` a répondu : `mine` c'est fait, `other` un autre la tient, `silent` rien n'a pu se lire ni se poser. */
export type PriseAnswer = { got: 'mine' | 'other' | 'silent'; said: string; held: boolean; branch?: string; prise?: string; fresh: boolean }

export function priseAnswer(ran: { exitCode: number | null; stdout: string; stderr?: string } | undefined): PriseAnswer {
  let o: Record<string, unknown> = {}
  try {
    o = JSON.parse(ran?.stdout ?? '') as Record<string, unknown>
  } catch {
    // pas de JSON (python3 absent, script en panne) : le code de sortie parle seul
  }
  const said = typeof o.texte === 'string' ? o.texte : (ran?.stderr ?? '').trim()
  return {
    got: ran?.exitCode === 0 ? 'mine' : ran?.exitCode === 2 ? 'other' : 'silent',
    said,
    held: o.etat === 'tenue',
    ...(typeof o.branche === 'string' ? { branch: o.branche } : {}),
    ...(typeof o.prise === 'string' ? { prise: o.prise } : {}),
    fresh: o.neuve === true,
  }
}

/** Ce que lit la session qui a lancé une session cloud sur une task qu'un autre tenait déjà. */
export function refusedTakeText(watches: readonly Pick<CloudWatch, 'branch' | 'refused'>[]): string {
  return [
    `Task déjà tenue (message du plugin roadmap, pas de ${person()}) :`,
    ...watches.map(w => `- ${(w.refused ?? '').replace(/\.$/, '')}. La session cloud partie d'ici sur \`${w.branch}\` fait doublon.`),
    `Sa ligne n'est pas prise. Dis-le à ${person()} et arrête la session en double avant qu'elle n'avance. Si celle qui tient est morte : \`prendre_cloud.py <dossier> <task> --etat\` dit si elle a du travail, puis \`--reprendre\` ou \`--liberer\`.`,
  ].join('\n')
}

/** Le refus d'un ▶ sur une task qu'un autre tient, quand sa ligne ne le dit pas encore ici. */
export function heldLaunchText(said: string): string {
  return `${said.replace(/\.$/, '')}. Rien n'est lancé.`
}

/** Une commande git dans le dossier de la session qui lance ; `undefined` ou une levée : sans réponse. */
export type GitRun = (args: string[]) => Promise<{ exitCode: number | null; stdout: string } | undefined>

/**
 * RM-443 : la session cloud part de la branche de la session qui lance. Elle s'avance au niveau de la principale sur
 * GitHub (`launchAdvanceVerdict`), jamais de force, jamais avec un commit à elle, sans toucher au dossier, à l'index ni
 * à la branche d'ici. Rend le refus du départ, ou rien. Git en panne ne lève jamais.
 */
export async function advanceBranch(git: GitRun): Promise<string | undefined> {
  const run = async (...args: string[]) => {
    try {
      return await git(args)
    } catch {
      return undefined
    }
  }
  const out = async (...args: string[]) => {
    const ran = await run(...args)
    return ran?.exitCode === 0 ? ran.stdout.trim() : undefined
  }
  const branch = await out('rev-parse', '--abbrev-ref', 'HEAD')
  // Hors git : rien à contrôler.
  if (branch === undefined) return undefined
  const plain = isPlainBranch(branch)
  const check = async () => {
    let ahead = await out('rev-list', '--count', '@{u}..HEAD')
    // L'avance ne pose pas d'amont : sans lui, la tête que GitHub donne à la branche répond.
    if (ahead === undefined && plain && branch !== 'HEAD') {
      const listed = await out('ls-remote', '--heads', 'origin', branch)
      const tip = listed === undefined ? undefined : remoteHeads(listed)[branch]
      if (tip) ahead = await out('rev-list', '--count', 'HEAD', `^${tip}`)
    }
    return cloudStartRefusal({ inGit: true, ...(plain ? { branch } : {}), upstream: ahead !== undefined, ahead: Number(ahead || 0) })
  }
  const main = (await out('symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD'))?.replace(/^origin\//, '') || 'main'
  if (branch === 'HEAD' || branch === main || !plain || !isPlainBranch(main)) return check()
  if ((await out('fetch', '-q', 'origin', main)) === undefined) return check()
  const mainSha = await out('rev-parse', '--verify', '-q', `refs/remotes/origin/${main}`)
  if (!mainSha) return check()
  const listed = await out('ls-remote', '--heads', 'origin', branch)
  const remote = listed === undefined ? undefined : (remoteHeads(listed)[branch] ?? '')
  const inMain = async (ref: string) => {
    const code = (await run('merge-base', '--is-ancestor', ref, mainSha))?.exitCode
    return code === 0 ? true : code === 1 ? false : undefined
  }
  const headInMain = await inMain('HEAD')
  let remoteInMain = remote ? await inMain(remote) : undefined
  // Une tête d'origin inconnue d'ici (poussée d'ailleurs) se lit avant d'être comparée.
  if (remote && remoteInMain === undefined && (await out('fetch', '-q', 'origin', branch)) !== undefined) remoteInMain = await inMain(remote)
  const own = !!remote && !(headInMain && remoteInMain)
  const count = own ? await out('rev-list', '--count', 'HEAD', `^${remote}`, `^${mainSha}`) : undefined
  const verdict = launchAdvanceVerdict({ branch, main, mainSha, remote, headInMain, remoteInMain, ...(count !== undefined ? { missing: Number(count) } : {}) })
  if (verdict === 'check') return check()
  if (verdict === 'pass') return undefined
  if (verdict !== 'push') return verdict.refusal
  if ((await out('push', 'origin', `${mainSha}:refs/heads/${branch}`)) !== undefined) return undefined
  // Push refusé : la branche déjà sur GitHub n'a rien à elle qui manque, le départ passe.
  return remote ? undefined : cloudStartRefusal({ inGit: true, branch, upstream: false })
}

/** La branche a paru sur origin depuis la carte : présente, et à une autre tête que celle d'alors. */
export function pushedSince(w: CloudWatch, heads: Record<string, string>): boolean {
  const sha = heads[w.branch]
  return sha !== undefined && sha !== w.base
}

/**
 * Ce que la roadmap dit de la ligne #id pour la branche : `take` si elle est ouverte et libre, `taken` si elle est déjà
 * prise en cloud par cette branche (Maestro, ou un autre panneau, est passé avant), `gone` sinon (close, absente, tenue
 * par une autre branche, prise sur le Mac) : la surveillance s'arrête. `resume` (RM-443) : la carte reprend cette
 * branche, une ligne qu'elle tient sans `lieu:cloud` est alors à prendre.
 */
export function lineVerdict(text: string, id: string, branch: string, resume = false): 'take' | 'taken' | 'gone' {
  for (const raw of text.split('\n')) {
    const cut = raw.lastIndexOf('`[')
    if (cut < 0 || !/^- \[[ xX]\] /.test(raw)) continue
    const fields = raw.slice(cut + 2, raw.endsWith(']`') ? -2 : undefined).split('|').map(f => f.trim())
    if (!fields.some(f => new RegExp(`^id:(?:[A-Z]{2,4}-)?${id}$`).test(f))) continue
    if (!raw.startsWith('- [ ] ')) return 'gone'
    const holder = lineHolder(fields)
    if (holder !== '' && holder !== branch) return 'gone'
    if (!fields.some(f => f.startsWith('branche:'))) return 'take'
    return fields.includes('lieu:cloud') ? 'taken' : resume ? 'take' : 'gone'
  }
  return 'gone'
}

// --- La prise au départ d'une mission (#510, C4) --------------------------------------------------------------------
// Une mission (projet sans code, #476) n'a pas de branche à guetter : sa ligne se prend au message de départ que l'app
// envoie à la session qui a posé la carte, comme le fait Maestro (`prendre_cloud.py --mission`). La carte posée se
// garde ici, au store, partagée par les panneaux ; une carte jamais démarrée tombe au bout de 12 h, la ligne libre.

/** Une carte de mission posée, pas encore démarrée. */
export type MissionStart = { key: string; root: string; id: string; at: number }

/** La clé du store des cartes de mission posées. */
export const MISSION_START_KEY = 'mission-starts'

/**
 * Les titres que cite le message de départ de l'app : « The user started your suggested background task "<titre>" in
 * a separate cloud session » (un par carte démarrée).
 */
export function startedCardTitles(text: unknown): string[] {
  if (typeof text !== 'string') return []
  return [...text.matchAll(/started your suggested background task "([^"\n]+)"/g)].map(m => m[1]!)
}

/** La liste gardée au store, les entrées mal formées écartées. */
export function missionStartList(stored: unknown): MissionStart[] {
  if (!Array.isArray(stored)) return []
  return stored.filter((w): w is MissionStart => {
    const o = w as Record<string, unknown> | null
    return !!o && ['key', 'root', 'id'].every(k => typeof o[k] === 'string') && typeof o.at === 'number'
  })
}

/** Une carte de plus : elle remplace celle de la même tâche ; les autres posées il y a plus de 12 h tombent. */
export function addMissionStart(list: readonly MissionStart[], entry: MissionStart, now: number): MissionStart[] {
  return [...list.filter(w => w.key !== entry.key && now - w.at <= CLOUD_WATCH_TTL_MS), entry].slice(-CLOUD_WATCH_MAX)
}

/**
 * Le départ a-t-il eu lieu à l'appel même (#510, cas AAFES #644) ? Un lancement direct (`initiation: user_asked`) démarre
 * la session sans carte : l'app n'enverra jamais « The user started your suggested background task », et la ligne se
 * prend tout de suite. Une carte proposée (« Proposed the session », « Proposed "<titre>" » depuis), même retombée d'un user_asked, attend Start.
 */
export function startedAtCall(card: { initiation?: unknown }, text: string | undefined): boolean {
  return card.initiation === 'user_asked' && !/\bProposed (?:the session\b|["“«])/i.test(text ?? '')
}
