// RM-740, lot F : un test déjà livré et changé se signale, jamais ne bloque. Après une écriture, une note à Claude ;
// « prête à fusionner » sans le nommer, un rappel. « Déjà livré » : des lignes retirées depuis le point commun avec main.
import type { EngineInterface } from 'claude-code'
import { isCodeFile, isTestFile } from './lecture'

/** Des données et des instantanés rangés avec les tests : pas des tests. */
const DATA_DIR = /(^|\/)(fixtures|__fixtures__|__snapshots__|snapshots|testdata)\//
const MAX_NAMES = 8
/** Les bases essayées, la première que git connaît l'emporte. */
export const CLOUD_BASES = ['origin/main', 'main', 'master'] as const
export const MAC_BASES = ['main', 'origin/main', 'master'] as const

const isOldTest = (path: string) => isTestFile(path) && isCodeFile(path) && !DATA_DIR.test(path)

/** Les fichiers de test d'un `git diff --numstat` qui perdent des lignes ; un renommage donne son nouveau nom. */
export function deliveredTestsChanged(numstat: string): string[] {
  return numstat.split('\n').flatMap(line => {
    const [, removed, ...rest] = line.split('\t')
    const path = rest.join('\t').replace(/\{[^{}]* => ([^{}]*)\}/, '$1').replace(/^.* => /, '').replaceAll('//', '/')
    return Number(removed) > 0 && isOldTest(path) ? [path] : []
  })
}

/** Ceux dont le texte ne dit pas le nom de fichier. */
export function unnamedOldTests(files: readonly string[], text: string): string[] {
  return files.filter(f => !text.includes(f.slice(f.lastIndexOf('/') + 1)))
}

export function oldTestNote(file: string): string {
  return `Plugin roadmap : \`${file}\` est un test déjà livré. Le changer est permis quand le comportement qu'il prouve change vraiment : dis pourquoi en une phrase et nomme-le dans ton compte rendu (puce Tests, « Vieux tests changés : \`x\` (raison) »). S'il n'est rouge qu'à cause du code, corrige le code.`
}

export function oldTestsReminder(files: readonly string[]): string {
  const more = files.length - MAX_NAMES
  const names = files.slice(0, MAX_NAMES).map(f => `\`${f}\``).join(', ') + (more > 0 ? ` et ${more} autres` : '')
  return `Plugin roadmap : des tests déjà livrés sont changés sans être nommés dans ton compte rendu : ${names}. Ajoute à sa puce Tests « Vieux tests changés : \`x\` (raison) », une raison par fichier.`
}

/** Les fichiers déjà signalés après écriture (chemin, puis nom dans le dépôt), et ceux déjà réclamés : une fois chacun par session. */
const noted = new Map<string, string>()
const asked = new Set<string>()

/** /clear : la conversation n'a plus rien lu. */
export function forgetOldTests(): void {
  noted.clear()
  asked.clear()
}

/** Le nom, dans son dépôt, d'un test livré qui a perdu des lignes ; git tourne dans son dossier. */
async function changedTest($: EngineInterface, path: string, bases: readonly string[]): Promise<string | undefined> {
  return deliveredTestsChanged((await numstat($, path.slice(0, path.lastIndexOf('/')) || '/', bases, ['--', path])) ?? '')[0]
}

/** `git diff --numstat --merge-base <base> …` dans `dir`, sur la première base connue ; git en échec, rien. */
async function numstat($: EngineInterface, dir: string, bases: readonly string[], rest: readonly string[]): Promise<string | undefined> {
  for (const base of bases) {
    const ran = await $.process.run(['git', '-C', dir, 'diff', '--numstat', '--merge-base', base, ...rest]).catch(() => undefined)
    if (ran === undefined) return undefined
    if (ran.exitCode === 0) return ran.stdout
  }
  return undefined
}

type Written = { deny?: string; isError?: boolean; context?: readonly string[] }

/**
 * Le résultat d'un Edit ou d'un Write, sous-agent compris, avec la note si le fichier est un test livré qui perd des
 * lignes. git tourne dans le dossier du fichier : un worktree hors de la racine de la session se lit aussi.
 * `skip` : un projet sans code, relu seulement quand il y a de quoi signaler.
 */
export async function oldTestAfterWrite<R extends Written>($: EngineInterface, ran: R, path: unknown, bases: readonly string[], skip: () => boolean | Promise<boolean>): Promise<R> {
  if (ran.deny !== undefined || ran.isError === true || typeof path !== 'string' || noted.has(path) || !isCodeFile(path) || !isTestFile(path)) return ran
  const file = await changedTest($, path, bases)
  if (file === undefined || (await skip())) return ran
  noted.set(path, file)
  return { ...ran, context: [...(ran.context ?? []), oldTestNote(file)] }
}

/**
 * Au « prête à fusionner » : les tests livrés changés que `text` ne nomme pas, réclamés une fois : ceux de la branche
 * de la session, et ceux signalés pendant qu'elle écrivait dans une autre copie de travail, s'ils le sont encore.
 */
export async function oldTestsGap($: EngineInterface, root: string, bases: readonly string[], text: string): Promise<string | undefined> {
  const out = await numstat($, root, bases, ['HEAD'])
  const missing = (files: readonly string[]) => unnamedOldTests(files, text).filter(f => !asked.has(f))
  const gap = missing(deliveredTestsChanged(out ?? ''))
  for (const [path, file] of noted) {
    if (missing([file]).length > 0 && !gap.includes(file) && (await changedTest($, path, bases)) !== undefined) gap.push(file)
  }
  if (gap.length === 0) return undefined
  for (const f of gap) asked.add(f)
  return oldTestsReminder(gap)
}
