// Le fichier qu'une session écrit pour sa task entre dans `livrable:` de sa ligne (RM-299 ; « Ce que fait la fin de
// tour », docs/plans/feat-brouillon-rattache-a-sa-task/spec.md). Une couche entre `register.tsx` (seul à
// l'importer) et `socle.tsx`, comme `cloud.tsx` ; les règles et les textes, purs, sont dans `livrables.ts`. Son état
// est du module : un rechargement oublie les fichiers du tour en cours, pas ceux déjà rattachés.
import type { EngineInterface, ToolCallResult } from 'claude-code'
import {
  capture,
  endOfTurnBlock,
  files,
  loadParsed,
  maestroHere,
  parentIsMaestro,
  readOr,
  readOwnSession,
  realInside,
  saveOutputs,
  sayToast,
  settings,
  unsentDeliverables,
} from './socle'
import { bashWrite } from './bash-ecrit'
import { sentDoubt, sentReminder } from './envoi'
import { isGardienSession } from './gardien'
import { MAX_OUTPUTS, commandPaths, isListed, isOutput, isWritable, outputPlace, outputsReminder, renameReminder, unsavedReminder, writtenPath } from './livrables'
import { PREVIEW, baseName, commState, isPreviewable, sessionTitleId, sessionTitleKind, taskLabel, taskWork } from './parse'

/** Les fichiers écrits, pas encore réglés ; `fresh` : créé par la session. */
const pending = new Map<string, { fresh: boolean }>()
/** Ceux qui le sont (rattachés, connus ou rappelés) : plus jamais dans cette session. */
const settled = new Set<string>()
/** RM-873 : les emails qu'un outil vient de passer à « envoyé », à régler en fin de tour. */
const justSent = new Set<string>()
/** Ceux dont la demande est faite : une par email et par session. */
const asked = new Set<string>()
/** Des rappels nés à un arrêt qui n'en prenait plus : pour le suivant. */
let waiting: string[] = []

// Une commande qui ne porte aucune de ces extensions ne nomme pas de document : aucun appel au moteur.
const MAY_NAME_DOCUMENT = /\.(md|markdown|txt|html?|pdf|png|jpe?g|gif|webp|heic|svg|csv|json|docx?|xlsx?|pptx?|key|numbers|pages|eml|msg|vtt|srt|mp3|m4a|mp4|mov)(?![A-Za-z0-9])/i

/** Le dossier d'où un chemin de ligne part : le worktree de l'app, sinon la racine du projet quand `folder` est dedans. */
function projectFolder(folder: string, base: string): string {
  const tree = /^.*\/\.claude\/worktrees\/[^/]+/.exec(folder)?.[0]
  return tree ?? (folder.startsWith(`${base}/`) ? base : folder)
}

type Call = { file_path?: unknown; command?: unknown }

/** Les fichiers que l'appel peut écrire et qui pourraient compter, en chemins absolus. */
async function candidates($: EngineInterface, e: Call): Promise<string[]> {
  const c = capture
  if (!settings.capture || !c) return []
  const command = typeof e.command === 'string' ? e.command : undefined
  let named: string[] = []
  if (command !== undefined) {
    if (MAY_NAME_DOCUMENT.test(command)) named = commandPaths(command, await $.session.cwd())
  } else if (typeof e.file_path === 'string') {
    named = [e.file_path.startsWith('/') ? e.file_path : `${await $.session.cwd()}/${e.file_path}`]
  }
  const base = (c.source.root ?? c.source.dir).replace(/\/+$/, '')
  const roots = [base, ...c.roots.map(r => projectFolder(r, base))]
  let writes: boolean | undefined
  return named.filter(abs => {
    const root = roots.filter(r => abs.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)[0]
    if (root === undefined) return false
    const place = outputPlace(abs.slice(root.length + 1))
    if (place === 'never' || (place === 'other' && !isPreviewable(abs))) return false
    // Hors des dossiers de livrables et de documentation, une commande qui ne fait que lire n'est pas suivie.
    return command === undefined || place !== 'other' || (writes ??= bashWrite(command) !== undefined)
  })
}

type Stamp = { mtimeMs: number; size: number }

async function stampsOf($: EngineInterface, paths: readonly string[]): Promise<(Stamp | undefined)[]> {
  return Promise.all(
    paths.map(async path => {
      try {
        return await $.fs.stat(path)
      } catch {
        return undefined
      }
    }),
  )
}

/** Le fichier est-il un email parti ? Un fichier absent, hors du projet ou trop gros : non. */
async function isSentMail($: EngineInterface, path: string): Promise<boolean> {
  const c = capture
  if (!c || !isPreviewable(path)) return false
  try {
    const real = await realInside($, c.source, path)
    if (real === undefined || (await $.fs.stat(real)).size > PREVIEW.bytes) return false
    return commState(path, await $.fs.read(real), true) === 'sent'
  } catch {
    return false
  }
}

/** Autour d'un outil qui écrit : note les candidats que l'appel a créés ou changés (stat avant, stat après). */
export async function trackWrites($: EngineInterface, e: Call, run: () => Promise<ToolCallResult>): Promise<ToolCallResult> {
  let paths: string[] = []
  let before: (Stamp | undefined)[] = []
  let wasSent: boolean[] = []
  try {
    paths = await candidates($, e)
    if (paths.length > 0) {
      before = await stampsOf($, paths)
      wasSent = await Promise.all(paths.map((p, i) => (before[i] === undefined ? false : isSentMail($, p))))
    }
  } catch {
    paths = []
  }
  const ran = await run()
  // Une commande en échec a pu écrire avant de tomber.
  if (paths.length === 0 || ran.deny !== undefined || (ran.isError === true && typeof e.command !== 'string')) return ran
  try {
    const after = await stampsOf($, paths)
    // Un fichier parti par `mv` : l'autre est lui, déplacé, pas un document neuf, sauf s'il l'était déjà.
    const gone = paths.filter((_, i) => before[i] !== undefined && after[i] === undefined)
    const moved = typeof e.command === 'string' && /\bmv\b/.test(e.command) && gone.length > 0 && !gone.some(p => pending.get(p)?.fresh)
    for (const [i, path] of paths.entries()) {
      const [was, now] = [before[i], after[i]]
      if (now === undefined || (was !== undefined && was.mtimeMs === now.mtimeMs && was.size === now.size)) continue
      if (!settled.has(path)) pending.set(path, { fresh: (was === undefined && !moved) || pending.get(path)?.fresh === true })
      if (!wasSent[i] && !asked.has(path) && (await isSentMail($, path))) justSent.add(path)
    }
  } catch {
    // l'outil a tourné : son résultat passe tel quel
  }
  return ran
}

function settle(paths: readonly string[]): void {
  for (const path of paths) {
    settled.add(path)
    pending.delete(path)
  }
}

/** Rattache les fichiers en attente à la task de la session ; met dans `waiting` ce que le plugin n'a pas pu faire. */
async function attach($: EngineInterface, later: boolean): Promise<void> {
  const c = capture
  if (pending.size === 0 || !settings.capture || !c) return
  const own = await readOwnSession($)
  // Fiche illisible : on ne sait pas encore à quelle task ils sont.
  if (own.title === '') return
  const id = sessionTitleId(own.title)
  if (id === undefined || sessionTitleKind(own.title) === 'check' || isGardienSession(own.title) || (await maestroHere($))) {
    pending.clear()
    return
  }
  const { open, done } = files(c.source)
  const [openTasks, doneTasks] = await Promise.all([loadParsed($, open, 'ROADMAP.md'), loadParsed($, done, 'ROADMAP-fait.md')])
  if (typeof openTasks === 'string' || typeof doneTasks === 'string') return
  const task = openTasks.find(t => t.id === id && !t.done)
  if (!task) {
    pending.clear()
    return
  }
  const base = (c.source.root ?? c.source.dir).replace(/\/+$/, '')
  const root = projectFolder((await $.session.root()).replace(/\/+$/, ''), base)
  const code = taskWork(c.source, task) === 'code'
  const outputs: { abs: string; rel: string }[] = []
  for (const [abs, { fresh }] of [...pending]) {
    const stamp = (await stampsOf($, [abs]))[0]
    if (!stamp) {
      pending.delete(abs)
      continue
    }
    const rel = writtenPath(abs, { root, base, dir: c.source.dir })
    const text = isPreviewable(rel) && stamp.size <= PREVIEW.bytes ? await readOr($, abs) : undefined
    if (!isOutput({ rel, ...(text !== undefined ? { text } : {}), fresh, code })) pending.delete(abs)
    else if (isListed([...openTasks, ...doneTasks], rel, abs, c.source.dir)) settle([abs])
    else outputs.push({ abs, rel })
  }
  const label = taskLabel(id, c.source.prefix)
  const unwritable = outputs.filter(o => !isWritable(o.rel))
  if (unwritable.length > 0) {
    settle(unwritable.map(o => o.abs))
    waiting.push(renameReminder({ task: label, paths: unwritable.map(o => o.rel) }))
  }
  const ready = outputs.filter(o => isWritable(o.rel))
  if (ready.length === 0) return
  let why = 'trop de fichiers pour choisir seul'
  if (ready.length <= MAX_OUTPUTS) {
    const out = await saveOutputs($, c.source, id, tasks => ready.filter(o => !isListed([...tasks, ...doneTasks], o.rel, o.abs, c.source.dir)).map(o => o.rel))
    if (!('error' in out)) {
      settle(ready.map(o => o.abs))
      if (out.added.length > 0) sayToast($, `Rattaché à ${label} : ${out.added.map(baseName).join(', ')}`)
      if (out.note !== undefined) waiting.push(unsavedReminder({ task: label, note: out.note }))
      return
    }
    why = out.error.replace(/\.$/, '')
  }
  // Ce tour ne prend plus de rappel : le suivant réessaie l'écriture avant de rappeler.
  if (later) return
  settle(ready.map(o => o.abs))
  waiting.push(outputsReminder({ task: label, paths: ready.map(o => o.rel), child: await parentIsMaestro($), why }))
}

/** RM-873 : pour chaque email parti que porte une task ouverte, la demande de fin de tour, dans `waiting`. */
async function askSent($: EngineInterface): Promise<void> {
  const c = capture
  if (justSent.size === 0 || !c) return
  const tasks = await loadParsed($, files(c.source).open, 'ROADMAP.md')
  if (typeof tasks === 'string') return
  const open = tasks.filter(t => !t.done)
  const base = (c.source.root ?? c.source.dir).replace(/\/+$/, '')
  const root = projectFolder((await $.session.root()).replace(/\/+$/, ''), base)
  const own = sessionTitleId((await readOwnSession($)).title)
  for (const abs of [...justSent]) {
    justSent.delete(abs)
    const rel = writtenPath(abs, { root, base, dir: c.source.dir })
    const holders = open.filter(t => isListed([t], rel, abs, c.source.dir))
    const task = holders.find(t => t.id === own) ?? holders[0]
    if (task === undefined) continue
    asked.add(abs)
    // Jamais le libellé dans un texte pour Claude : le chemin de l'email dit laquelle.
    const label = (t: typeof task) => (t.id ? taskLabel(t.id, c.source.prefix) : 'une task sans numéro')
    const unsent = await unsentDeliverables($, c.source, task).catch(() => [])
    const doubt = sentDoubt({ task, open, sharedWith: holders.filter(t => t !== task).map(label), unsent })
    waiting.push(sentReminder({ task: label(task), path: rel, doubt, child: await parentIsMaestro($) }))
  }
}

/** `endOfTurnBlock`, puis le rattachement ; son rappel rejoint le bloc. `active` ou `blocked` : il rattache, et garde son rappel pour le tour suivant. */
export async function endOfTurnWithOutputs($: EngineInterface, last: string | undefined, active: boolean, blocked: boolean): Promise<string | undefined> {
  const block = await endOfTurnBlock($, last, active, blocked)
  const later = active || blocked
  try {
    await attach($, later)
  } catch {
    // une panne ne casse pas la fin de tour
  }
  try {
    await askSent($)
  } catch {
    // idem : la demande manque, le tour finit
  }
  const reminders = later ? [] : waiting
  if (!later) waiting = []
  const both = [block, ...reminders].filter((t): t is string => t !== undefined).join('\n\n')
  return both === '' ? undefined : both
}
