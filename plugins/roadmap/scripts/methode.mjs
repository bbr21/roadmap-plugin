#!/usr/bin/env node
// La méthode de Roadmap hors du panneau (RM-911) : le texte que le plugin donne à Claude, écrit sur la sortie standard.
// Lancé par `methode.sh`, qui en dit les formes : `codex`, `court` et `cloud`, avec [--dossier D].
//
// Un hook de Codex donne son dossier et son fil sur l'entrée standard (`cwd`, `session_id`) ; sinon --dossier, sinon ici.
// Les textes et la lecture des réglages sont ceux de `hooks/parse.ts` ; rien n'en est recopié. Ici, seulement ce que le
// plugin demande au moteur : où est le projet et quels fichiers lire (`readSessionPrefs`, `readLocalSource`).
// Lecture seule, aucun réseau. Node 22.18 et plus (il lit le TypeScript sans rien installer). Un fichier absent ou
// illisible donne les défauts, comme chez Claude. Code de retour : 0 ; 1 si le texte n'a pas pu se faire ; 2 pour un appel
// mal formé.
import { execFileSync } from 'node:child_process'
import { existsSync, fstatSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codexMethodText } from '../hooks/codex.ts'
import * as p from '../hooks/parse.ts'

const PLUGIN = dirname(dirname(fileURLToPath(import.meta.url)))
const FORMES = ['codex', 'court', 'cloud']

const read = path => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return undefined
  }
}

const git = (dir, ...args) => {
  try {
    return execFileSync('git', ['--no-optional-locks', '-C', dir, ...args], { encoding: 'utf8', timeout: 5_000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return undefined
  }
}

/** Ce que Codex écrit sur l'entrée d'un hook ; rien sans entrée, à la main dans un terminal. */
function hookInput() {
  try {
    const s = fstatSync(0)
    if (!s.isFIFO() && !s.isFile() && !s.isSocket()) return {}
    return JSON.parse(readFileSync(0, 'utf8')) ?? {}
  } catch {
    return {}
  }
}

/** Le nom de la personne : le réglage `me` du plugin, comme chez Claude, sinon `roadmap-perso.json`. */
function names(home, perso) {
  try {
    const all = JSON.parse(read(join(home, '.claude/settings.json')) ?? '{}').pluginConfigs ?? {}
    for (const key of ['roadmap@roadmap', 'roadmap@inline']) {
      const me = p.splitNames(String(all[key]?.options?.me ?? ''))
      if (me.length > 0) return me
    }
  } catch {
    // réglages illisibles : le fichier de la personne
  }
  return perso.me
}

/** La roadmap du projet, dans l'ordre de `readLocalSource` ; rien : pas de projet à roadmap. */
function sourceOf({ cwd, root, main }, perso, me) {
  const bases = [...new Set([main, root])]
  const defaults = { name: p.baseName(main), me }
  for (const base of bases) {
    const text = read(join(base, '.claude/roadmap.json'))
    if (text === undefined) continue
    const found = p.parseProjectConfig(text, base, defaults)
    if (found) return { ...found, root: base }
  }
  const known = p.sourceFor(perso.sources, cwd) ?? p.sourceFor(perso.sources, root)
  if (known) return known
  const base = bases.find(b => existsSync(join(b, 'ROADMAP.md')))
  return base === undefined ? undefined : { ...defaults, match: [base], dir: base, subjects: [] }
}

/** Le travail du dossier, comme `withWork` : il ne se détecte que si la nature déclarée le laisse ouvert. */
function withWork(source, main) {
  const nature = p.natureOf(source)
  if (nature !== 'projet' && (source.mode || source.nature)) return source
  const files = git(main, 'ls-files', '--cached', '--others', '--exclude-standard')
  return { ...source, travail: p.workOf(files === undefined ? 1 : 0, files ?? '') }
}

function main(args) {
  const at = args.indexOf('--dossier')
  const given = at < 0 ? undefined : args.splice(at, 2)[1]
  const [forme] = args
  if (args.length !== 1 || !FORMES.includes(forme) || (at >= 0 && !given)) {
    process.stderr.write('usage : sh methode.sh codex|court|cloud [--dossier D]\n')
    return 2
  }
  const input = given === undefined && forme === 'codex' ? hookInput() : {}
  const here = given ?? (typeof input.cwd === 'string' && input.cwd !== '' ? input.cwd : process.cwd())
  const cwd = existsSync(here) ? realpathSync(here) : here
  const home = (process.env.HOME || homedir()).replace(/\/+$/, '')

  const perso = p.parsePerso(read(join(home, '.claude/roadmap-perso.json')))
  const me = names(home, perso)
  p.setPerson(me)
  p.setMessageRule(read(join(PLUGIN, p.MESSAGE_RULE_FILE)))

  const root = git(cwd, 'rev-parse', '--show-toplevel')?.trim() || cwd
  const dir = git(root, 'worktree', 'list', '--porcelain')?.match(/^worktree (.+)$/m)?.[1] ?? p.mainCheckout(root)
  const key = p.projectKeyOf(dir, home)
  let source
  try {
    source = sourceOf({ cwd, root, main: dir }, perso, me)
    if (source) source = withWork(source, dir)
  } catch {
    // roadmap.json illisible : le texte d'un dossier sans roadmap, comme chez Claude
  }
  const { prefs, error } = p.sessionPrefs(read(join(home, '.claude/reglages-session.json')), key, home)
  const project = key === undefined ? undefined : basename(dir)
  const roadmap = source !== undefined
  const travail = p.sessionWork(source)

  let text
  if (forme === 'cloud') text = p.sessionPrefsText(prefs, error, project, source?.design, roadmap, true, travail)
  else if (forme === 'court') text = p.sessionPrefsShortText(prefs, error, project, source?.design, roadmap, false, travail)
  else {
    const take = source && { depot: source.root ?? source.dir, scripts: join(PLUGIN, 'skills/maestro/scripts'), ...(typeof input.session_id === 'string' ? { session: input.session_id } : {}) }
    text = codexMethodText({ prefs, error, project, design: source?.design, roadmap, travail, ...(take ? { take } : {}) })
  }
  process.stdout.write(`${text}\n`)
  return 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (e) {
  process.stderr.write(`methode.mjs : ${e instanceof Error ? e.message : String(e)}\n`)
  process.exitCode = 1
}
