// RM-740, lot F : un fichier de secrets ne s'affiche pas, son contenu entrerait dans la conversation. Lecture pure
// d'un chemin ou d'une ligne Bash, sans appel au moteur. Le charger, le copier, le compter ou lister ses noms passe.
// Seule une recherche dans tout un dossier (F382) demande ensuite au disque si elle atteint un secret (`secretInTree`).
// Comme les autres gardes, celui-ci protège de l'accident, pas de la malveillance.
import type { EngineInterface } from 'claude-code'

import { interpreterLang, sourceOf, walk, type Step } from './bash-ecrit'
import { person } from './lecture'

const MODEL = /\.(example|sample|template|dist)$/i
const KEY_FILE = /.\.(pem|key|p8|p12)$/i

/** La liste de `scripts/check.mjs` : `.env`, `.env.*` hors modèles, les clés ; rien sous `node_modules/`. */
export function secretFile(path: string): boolean {
  if (/(^|\/)node_modules\//.test(path)) return false
  const base = path.slice(path.lastIndexOf('/') + 1)
  // `.env*`, `.env{,.local}` : un motif qui prend le `.env`.
  if (/^\.env($|[.*?[{])/i.test(base)) return !MODEL.test(base)
  return KEY_FILE.test(base)
}

const MAX_DEPTH = 3
/** Les commandes qui affichent ce que portent leurs arguments. */
const READERS = new Set(['cat', 'bat', 'batcat', 'head', 'tail', 'less', 'more', 'nl', 'tac', 'strings', 'xxd', 'od', 'hexdump', 'base64', 'sort', 'uniq', 'paste', 'diff', 'column', 'fold', 'rev'])
const SEARCHERS = new Set(['grep', 'egrep', 'fgrep', 'rgrep', 'rg', 'ag'])
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash'])
/** Les préfixes qui lancent la commande qui les suit. */
const WRAPPERS = new Set(['sudo', 'env', 'timeout', 'xargs', 'nice', 'stdbuf', 'nohup'])
const OTHERS = new Set(['tr', 'sed', 'awk', 'jq', 'cut', 'git', 'wc', 'eval'])

const baseOf = (name: string) => name.slice(name.lastIndexOf('/') + 1)
const handled = (base: string) => READERS.has(base) || SEARCHERS.has(base) || SHELLS.has(base) || OTHERS.has(base) || interpreterLang(base) !== undefined

/** La commande d'une étape, préfixes ôtés (`sudo -u x cat`, `timeout 5 cat`). */
function bare(cmd: string[]): string[] {
  const first = cmd[0]
  if (first === undefined || !(WRAPPERS.has(baseOf(first)) || first.startsWith('-'))) return cmd
  const at = cmd.findIndex((w, i) => i > 0 && handled(baseOf(w)))
  return at < 0 ? [] : cmd.slice(at)
}

/** Les options d'une commande : les lignes tues, et les arguments qui sont des fichiers. */
interface Args {
  quiet: boolean
  files: string[]
}

interface Syntax {
  valued: string // les options courtes qui prennent une valeur
  long?: readonly string[] // les longues qui prennent la suivante
  coded?: string // les courtes qui donnent le motif ou le script
  quiet?: string
  quietLong?: readonly string[]
}

/** grep, rg, sed, awk, jq : le premier argument libre est le motif ou le script, sauf s'il est donné par une option. */
function scriptArgs(args: string[], { valued, long = [], coded = 'ef', quiet = '', quietLong = [] }: Syntax): Args {
  let hushed = false
  let given = false
  const free: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '--') {
      free.push(...args.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      const name = a.split('=')[0]!
      if (quietLong.includes(name)) hushed = true
      if (['--regexp', '--expression', '--file', '--from-file'].includes(name)) given = true
      // jq : `--arg nom valeur` prend deux mots.
      if (!a.includes('=') && long.includes(name)) i += ['--arg', '--argjson', '--rawfile', '--slurpfile'].includes(name) ? 2 : 1
    } else if (a.length > 1 && a.startsWith('-')) {
      for (let k = 1; k < a.length; k++) {
        const c = a[k]!
        if (quiet.includes(c)) hushed = true
        if (coded.includes(c)) given = true
        if (valued.includes(c)) {
          if (k === a.length - 1) i++
          break
        }
      }
    } else free.push(a)
  }
  return { quiet: hushed, files: given ? free : free.slice(1) }
}

/** Les options longues d'une recherche qui prennent le mot suivant. */
const LONG_VALUED = ['--regexp', '--file', '--include', '--exclude', '--exclude-dir', '--glob', '--iglob', '--type', '--type-not', '--max-count', '--max-depth', '--context', '--after-context', '--before-context', '--directories', '--sort', '--ignore']

/** `rg --color quand` ; chez grep, git grep et ag, la valeur de `--color` est facultative et ne s'écrit qu'avec `=`. */
const longValued = (base: string) => (base === 'rg' ? [...LONG_VALUED, '--color', '--colors'] : LONG_VALUED)

const searching = (base: string, args: string[]): Args =>
  scriptArgs(args, {
    valued: base === 'rg' ? 'efgtTABCmEMjrd' : 'efABCmdD',
    long: longValued(base),
    quiet: base === 'rg' || base === 'ag' ? 'qcl' : 'qclL',
    quietLong: ['--quiet', '--silent', '--count', '--files', '--files-with-matches', '--files-without-match'],
  })

/** `cut -d= -f1` : les noms seuls d'un `.env`. */
function namesOnly(args: string[]): boolean {
  let delim: string | undefined
  let fields: string | undefined
  for (let i = 0; i < args.length; i++) {
    const m = /^(-d|--delimiter|-f|--fields)(=?)(.*)$/s.exec(args[i]!)
    if (!m) continue
    const [, option, equals, rest] = m as unknown as [string, string, string, string]
    // `-d=` : le `=` est le délimiteur ; `--fields=1` : il sépare l'option de sa valeur.
    const value = option.startsWith('--') ? (equals ? rest : (args[++i] ?? '')) : equals + rest || (args[++i] ?? '')
    if (option === '-d' || option === '--delimiter') delim = value
    else fields = value
  }
  return delim === '=' && fields === '1'
}

/** La commande suivante d'un tube ne montre aucune valeur : elle compte, teste, ou ne garde que les noms. */
function muted(step: Step | undefined): boolean {
  const [name, ...args] = bare(step?.cmd ?? [])
  if (name === undefined) return false
  const base = baseOf(name)
  return base === 'wc' || (SEARCHERS.has(base) && searching(base, args).quiet) || (base === 'cut' && namesOnly(args))
}

/** La sortie standard part-elle dans un fichier ou `/dev/null` ? */
const stdoutAway = (step: Step) =>
  step.seg.redirs.some(r => ['>', '>>', '>|', '&>', '&>>'].includes(r.op) && (r.fd === undefined || r.fd === '1') && !/^\/dev\/(stdout|stderr|tty)$/.test(r.target ?? ''))

/** Un pathspec git qui écarte : `:!x`, `:^x`, `:(exclude)x`. */
const EXCLUDING = /^:(?:!|\^|\(exclude\))/

/** `git show`, `diff`, `log -p`, `cat-file`, `blame`, `grep` : le fichier de secrets qu'ils afficheraient. */
function gitRead(args: string[]): string | undefined {
  let i = 0
  while (i < args.length && args[i]!.startsWith('-')) i += args[i] === '-C' || args[i] === '-c' ? 2 : 1
  const sub = args[i] ?? ''
  const rest = args.slice(i + 1)
  if (sub === 'grep') {
    const found = searching('grep', rest)
    return found.quiet ? undefined : found.files.filter(f => !EXCLUDING.test(f)).find(secretFile)
  }
  if (!['show', 'diff', 'log', 'cat-file', 'blame'].includes(sub)) return undefined
  if (rest.some(a => /^(--stat|--numstat|--shortstat|--name-only|--name-status|--quiet|--no-patch|-s)(=|$)/.test(a))) return undefined
  if (sub === 'log' && !rest.some(a => a === '-p' || a === '-u' || a === '--patch')) return undefined
  // `ref:chemin` : le chemin suit les deux-points.
  return rest.filter(a => !a.startsWith('-')).map(a => a.slice(a.indexOf(':') + 1)).find(secretFile)
}

// --- F382 : la recherche dans tout un dossier -----------------------------------------------------------------------

/** Ce qu'une recherche écarte (`keep` faux) ou garde, par un motif sur le nom, un dossier du chemin, ou le chemin. */
interface Filter {
  on: 'name' | 'dir' | 'part' | 'path'
  glob: string
  keep: boolean
}

/** Une recherche récursive que la ligne lancerait, et ce que son outil laisse de côté. */
export interface Search {
  tool: 'grep' | 'rg' | 'ag' | 'git'
  dirs: string[]
  cwd?: string
  follow: boolean
  hidden: boolean
  /** Un fichier ignoré de git n'est pas lu. */
  unignored: boolean
  /** `rg -t py` : les types de rg ne prennent ni `.env` ni clé (`sh` excepté). */
  typed: boolean
  filters: Filter[]
}

interface Line {
  searches: Search[]
  cwd?: string
}

const ROOTED = /^(\/|~|\$\{?HOME\b)/
const joined = (base: string | undefined, path: string | undefined): string | undefined =>
  path === undefined ? base : base === undefined || ROOTED.test(path) ? path : `${base}/${path}`

/** Les options d'une ligne, `[nom, valeur]` : les courtes groupées séparées, les longues avec ou sans `=`. */
function optionsOf(args: string[], valued: string, long: readonly string[]): [string, string][] {
  const out: [string, string][] = []
  for (let i = 0; i < args.length && args[i] !== '--'; i++) {
    const a = args[i]!
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      if (eq >= 0) out.push([a.slice(0, eq), a.slice(eq + 1)])
      else out.push([a, long.includes(a) ? (args[++i] ?? '') : ''])
    } else if (a.length > 1 && a.startsWith('-')) {
      for (let k = 1; k < a.length; k++) {
        const c = a[k]!
        if (!valued.includes(c)) out.push([`-${c}`, ''])
        else {
          out.push([`-${c}`, k === a.length - 1 ? (args[++i] ?? '') : a.slice(k + 1)])
          break
        }
      }
    }
  }
  return out
}

/** La recherche récursive d'un `grep`, `rg` ou `ag`, sinon `undefined`. `piped` : il lit la sortie d'un tube. */
function treeSearch(base: string, args: string[], files: string[], piped: boolean): Search | undefined {
  const options = optionsOf(args, base === 'rg' ? 'efgtTABCmEMjrd' : 'efABCmdD', longValued(base))
  const has = (...names: string[]) => options.some(([n]) => names.includes(n))
  const filters: Filter[] = []
  const search = (tool: Search['tool'], more: Partial<Search>): Search => ({ tool, dirs: files.length > 0 ? files : ['.'], follow: false, hidden: true, unignored: false, typed: false, filters, ...more })
  if (base === 'rg' || base === 'ag') {
    if (piped && files.length === 0) return undefined
    const loose = options.filter(([n]) => n === '-u').length + (has('--unrestricted') ? (base === 'ag' ? 2 : 1) : 0)
    let typed = false
    for (const [n, v] of options) {
      if (base === 'ag') {
        if (n === '--ignore') filters.push({ on: 'part', glob: v, keep: false })
      } else if (n === '-g' || n === '--glob' || n === '--iglob') {
        const glob = v.replace(/^!/, '').replace(/^\*\*\//, '')
        const dir = glob.replace(/\/(\*\*)?$/, '')
        filters.push({ on: dir !== glob ? 'dir' : glob.includes('/') ? 'path' : 'part', glob: dir, keep: !v.startsWith('!') })
      } else if ((n === '-t' || n === '--type') && v !== 'all' && v !== 'sh') typed = true
    }
    if (base === 'ag') return search('ag', { follow: has('-f', '--follow'), hidden: has('--hidden', '-u', '--unrestricted'), unignored: !has('-u', '-U', '--unrestricted', '--skip-vcs-ignores') })
    return search('rg', { follow: has('-L', '--follow'), hidden: has('--hidden', '-.') || loose >= 2, unignored: loose === 0 && !options.some(([n]) => n.startsWith('--no-ignore')), typed })
  }
  const recursive = base === 'rgrep' || has('-r', '-R', '--recursive', '--dereference-recursive') || options.some(([n, v]) => (n === '-d' || n === '--directories') && v === 'recurse')
  if (!recursive) return undefined
  for (const [n, v] of options) {
    if (n === '--include') filters.push({ on: 'name', glob: v, keep: true })
    else if (n === '--exclude') filters.push({ on: 'name', glob: v, keep: false })
    else if (n === '--exclude-dir') filters.push({ on: 'dir', glob: v.replace(/\/$/, ''), keep: false })
  }
  return search('grep', { follow: has('-R', '--dereference-recursive') })
}

/** `git grep --no-index` ou `--untracked` : les pathspecs disent où chercher et quoi écarter. */
function gitSearch(args: string[]): Search | undefined {
  let i = 0
  let at: string | undefined
  for (; i < args.length && args[i]!.startsWith('-'); i++) {
    if (args[i] === '-C') at = joined(at, args[++i])
    else if (args[i] === '-c') i++
  }
  const rest = args.slice(i + 1)
  if (args[i] !== 'grep' || !(rest.includes('--no-index') || rest.includes('--untracked'))) return undefined
  const found = searching('grep', rest)
  if (found.quiet) return undefined
  const dirs: string[] = []
  const filters: Filter[] = []
  for (const spec of found.files) {
    if (EXCLUDING.test(spec)) filters.push({ on: 'path', glob: spec.replace(EXCLUDING, ''), keep: false })
    else if (/[*?[]/.test(spec)) filters.push({ on: 'path', glob: spec, keep: true })
    else dirs.push(spec)
  }
  const unignored = rest.includes('--no-index') ? rest.includes('--exclude-standard') : !rest.includes('--no-exclude-standard')
  return { tool: 'git', dirs: dirs.length > 0 ? dirs : ['.'], ...(at !== undefined ? { cwd: at } : {}), follow: false, hidden: true, unignored, typed: false, filters }
}

/** `{a,b}` comme le shell le déplie. */
function braces(glob: string): string[] {
  const m = /^([^{]*)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(glob)
  return m ? m[2]!.split(',').flatMap(one => braces(`${m[1]}${one}${m[3]}`)) : [glob]
}

function matches(glob: string, text: string): boolean {
  return braces(glob).some(g => {
    const source = g.split(/(\*+|\?|\[[^\]]*\])/).map(m => (m.startsWith('*') ? '.*' : m === '?' ? '.' : /^\[.*\]$/.test(m) ? m.replace(/^\[!/, '[^') : m.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('')
    return new RegExp(`^${source}$`).test(text)
  })
}

/** La recherche lit-elle ce fichier, pris sous `root` ? `glob` : le shell a déplié un `*`, sans les noms à point. */
function reaches(s: Search, root: string, file: string, glob: boolean): boolean {
  const rel = file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file.slice(file.lastIndexOf('/') + 1)
  const parts = rel.split('/')
  const name = parts[parts.length - 1]!
  if (glob && parts[0]!.startsWith('.')) return false
  const hit = (f: Filter): boolean => {
    if (f.on === 'name') return matches(f.glob, name)
    if (f.on === 'dir') return parts.slice(0, -1).some(p => matches(f.glob, p))
    if (f.on === 'part') return parts.some(p => matches(f.glob, p))
    return matches(f.glob, rel) || matches(f.glob, name)
  }
  // Le dernier motif qui prend le fichier décide ; aucun : gardé, sauf si la recherche ne garde que ses motifs.
  const decided = [...s.filters].reverse().find(hit)
  if (decided) {
    if (!decided.keep) return false
    // Un `-g` positif de rg passe devant les fichiers cachés et ignorés.
    if (s.tool === 'rg') return true
  } else if (s.tool === 'grep' ? s.filters[0]?.keep === true : s.filters.some(f => f.keep)) return false
  return !s.typed && (s.hidden || !parts.some(p => p.startsWith('.')))
}

/** Le chemin absolu d'un dossier cherché ; `undefined` quand une variable ne se lit pas. */
function absolute(path: string, cwd: string, home: string): string | undefined {
  const full = path.replace(/^(~|\$\{?HOME\}?)(?=\/|$)/, home).replace(/^(\$\{?PWD\}?|\$\(pwd\))(?=\/|$)/, '.')
  if (full.includes('$') || full.includes('`')) return undefined
  const out: string[] = []
  for (const part of (full.startsWith('/') ? full : `${cwd}/${full}`).split('/')) {
    if (part === '..') out.pop()
    else if (part !== '' && part !== '.') out.push(part)
  }
  return `/${out.join('/')}`
}

const SECRET_NAMES = ['.env', '.env.*', '*.pem', '*.key', '*.p8', '*.p12']

/** Le premier fichier de secrets qu'une de ces recherches atteint sur le disque. Un `find` en panne laisse passer. */
async function foundSecret($: EngineInterface, searches: readonly Search[]): Promise<{ file: string; tool: Search['tool'] } | undefined> {
  const session = await $.session.cwd()
  const home = (await $.env.get('HOME')) ?? '~'
  for (const s of searches) {
    const cwd = absolute(s.cwd ?? '.', session, home)
    if (cwd === undefined) continue
    for (const dir of s.dirs) {
      // `src/*` : le dossier d'avant le motif.
      const parts = dir.split('/')
      const star = parts.findIndex(p => /[*?[{]/.test(p))
      const root = absolute(star < 0 ? dir : parts.slice(0, star).join('/') || (dir.startsWith('/') ? '/' : '.'), cwd, home)
      if (root === undefined) continue
      const names = SECRET_NAMES.flatMap((n, i) => (i === 0 ? ['-iname', n] : ['-o', '-iname', n]))
      const ran = await $.process.run(['find', s.follow ? '-L' : '-H', root, '(', '-name', 'node_modules', '-o', '-name', '.git', ')', '-prune', '-o', '-type', 'f', '(', ...names, ')', '-print'], { timeoutMs: 5_000 }).catch(() => undefined)
      const glob = star >= 0 && !parts[star]!.startsWith('.')
      let files = (ran?.stdout ?? '').split('\n').filter(f => f !== '' && secretFile(f) && reaches(s, root, f, glob))
      if (s.unignored && files.length > 0) {
        const at = files[0]!.slice(0, files[0]!.lastIndexOf('/')) || '/'
        const said = await $.process.run(['git', '-C', at, 'check-ignore', '--', ...files.slice(0, 200)]).catch(() => undefined)
        const ignored = new Set((said?.stdout ?? '').split('\n'))
        files = files.filter(f => !ignored.has(f))
      }
      if (files.length > 0) return { file: files[0]!, tool: s.tool }
    }
  }
  return undefined
}

const HUSHED = ['.env*', '*.pem', '*.key', '*.p8', '*.p12']

/** Le refus d'une recherche qui atteint un secret, avec la même recherche écrite sans lui. */
function treeText(file: string, tool: Search['tool']): string {
  const instead =
    tool === 'git'
      ? `\`git grep --no-index MOT -- . ${HUSHED.map(g => `':!*${g.replace(/^\*/, '')}'`).join(' ')}\``
      : tool === 'grep'
        ? `\`grep -rn ${HUSHED.map(g => `--exclude='${g}'`).join(' ')} MOT .\``
        : `\`${tool} ${HUSHED.map(g => (tool === 'rg' ? `-g '!${g}'` : `--ignore '${g}'`)).join(' ')} MOT .\``
  return `Plugin roadmap, garde-fou des secrets : cette recherche dans tout un dossier atteint \`${file}\`, qui porte des secrets, et ses lignes entreraient dans la conversation. À la place, la même recherche sans les secrets : ${instead} ; ou les seuls noms de fichiers : \`grep -rl MOT .\`.`
}

/** Le refus d'une ligne Bash dont la recherche dans un dossier atteint un secret (F382). Sans recherche, aucun appel au moteur. */
export async function secretInTree($: EngineInterface, e: Shown): Promise<string | undefined> {
  if (e.tool !== 'Bash' || typeof e.command !== 'string' || !SEARCHING.test(e.command)) return undefined
  const line: Line = { searches: [] }
  lineRead(e.command, false, 0, line)
  if (line.searches.length === 0) return undefined
  const found = await foundSecret($, line.searches).catch(() => undefined)
  return found && treeText(found.file, found.tool)
}

const SEARCHING = /\b(?:[efr]?grep|rg|ag)\b/

/** Le code en ligne d'un interpréteur qui lit un fichier de secrets nommé dans une chaîne. */
function codeRead(code: string): string | undefined {
  // Une ouverture en écriture ne montre rien.
  const read = code.replace(/\bopen\s*\(\s*[^()]*?,\s*(mode\s*=\s*)?['"][wax][bt+]*['"]/g, '')
  // Le secret doit être ce qui est lu : `'.env'` cherché dans un autre fichier n'est qu'un mot.
  const named = new Map<string, string>()
  for (const [, name, value] of read.matchAll(/\b([A-Za-z_]\w*)\s*=\s*([^\n;]*)/g)) {
    const file = literalSecret(value!)
    if (file !== undefined) named.set(name!, file)
  }
  for (const [, name, list] of read.matchAll(/\bfor\s+(\w+)\s+in\s*[[(]([^\])]*)/g)) {
    const file = literalSecret(list!)
    if (file !== undefined) named.set(name!, file)
  }
  const inside = (text: string) => literalSecret(text) ?? [...named].find(([name]) => new RegExp(`\\b${name}\\b`).test(text))?.[1]
  for (const m of read.matchAll(/\b(?:open|createReadStream|readFile(?:Sync)?|File\.read(?:lines)?)\s*\(/g)) {
    const file = inside(balanced(read, m.index + m[0].length))
    if (file !== undefined) return file
  }
  for (const m of read.matchAll(/(?:\bPath\s*\(([^()]*)\)|\b(\w+))\s*\.\s*(?:read_text|read_bytes|open)\b/g)) {
    const file = m[1] !== undefined ? inside(m[1]) : named.get(m[2]!)
    if (file !== undefined) return file
  }
  return undefined
}

/** Le premier fichier de secrets nommé par une chaîne de ce morceau de code. */
function literalSecret(code: string): string | undefined {
  for (const m of code.matchAll(/'([^'\\\n]*)'|"([^"\\\n]*)"/g)) {
    const text = m[1] ?? m[2] ?? ''
    if (!/\s/.test(text) && secretFile(text)) return text
  }
  return undefined
}

/** Le texte de `from` à la parenthèse qui ferme l'appel. */
function balanced(code: string, from: number): string {
  let depth = 1
  for (let i = from; i < code.length; i++) {
    if (code[i] === '(') depth++
    else if (code[i] === ')' && --depth === 0) return code.slice(from, i)
  }
  return code.slice(from)
}

/** Ce que l'entrée standard reçoit : un here-doc ou un `<<<`. */
const fed = (step: Step) => step.seg.heredocs[0]?.body ?? step.seg.redirs.find(r => r.op === '<<<')?.target

/** Ce qu'une commande, préfixes ôtés, afficherait d'un fichier de secrets. */
function commandRead(step: Step, cmd: string[], inSub: boolean, depth: number, line: Line, piped: boolean): string | undefined {
  const [name, ...args] = cmd
  const inputs = step.seg.redirs.filter(r => r.op === '<').flatMap(r => (r.target === undefined ? [] : [r.target]))
  // `$(< .env)` rend le contenu du fichier.
  if (name === undefined) return inSub && step.seg.words.length === 0 ? inputs.find(secretFile) : undefined
  const base = baseOf(name)
  const operands = () => [...args.filter(a => !a.startsWith('-')), ...inputs]
  const inScript = (syntax: Syntax) => [...scriptArgs(args, syntax).files, ...inputs].find(secretFile)
  const here = joined(line.cwd, step.cwd)
  const nested = (text: string) => lineRead(text, inSub, depth + 1, { searches: line.searches, ...(here !== undefined ? { cwd: here } : {}) })
  const searched = (s: Search | undefined) => {
    if (s === undefined) return
    const cwd = joined(here, s.cwd)
    line.searches.push({ ...s, ...(cwd !== undefined ? { cwd } : {}) })
  }
  if (SHELLS.has(base)) {
    const c = args.findIndex(a => /^-[A-Za-z]*c$/.test(a))
    if (c >= 0) return nested(args[c + 1] ?? '')
    const text = args.some(a => !a.startsWith('-')) ? undefined : fed(step)
    return text === undefined ? undefined : nested(text)
  }
  if (base === 'eval') return nested(args.join(' '))
  const lang = interpreterLang(base)
  // `perl -ne`, `-pe` : le code tourne sur chaque ligne du fichier nommé ; avec `-i`, il l'écrit sans rien montrer.
  if (lang === 'other' && args.some(a => /^-[a-z]*[np]/.test(a)) && !args.some(a => /^-[a-z]*i/.test(a))) return operands().find(secretFile)
  if (lang) {
    const src = sourceOf(base, lang, args)
    const code = src.code ?? (src.stdin ? fed(step) : undefined)
    return code === undefined ? undefined : codeRead(code)
  }
  if (base === 'git') {
    searched(gitSearch(args))
    return gitRead(args)
  }
  if (SEARCHERS.has(base)) {
    const found = searching(base, args)
    if (found.quiet) return undefined
    const fedIn = piped || inputs.length > 0 || fed(step) !== undefined
    searched(treeSearch(base, args, found.files, fedIn))
    return [...found.files, ...inputs].find(secretFile)
  }
  // Une écriture en place ne montre rien.
  if (base === 'sed') return args.some(a => /^(-[A-Za-z]*i|--in-place)/.test(a)) ? undefined : inScript({ valued: 'efl', long: ['--expression', '--file'] })
  if (base === 'awk') return inScript({ valued: 'fFv', long: ['--file', '--field-separator', '--assign'], coded: 'f' })
  if (base === 'jq') return inScript({ valued: 'fL', long: ['--arg', '--argjson', '--rawfile', '--slurpfile', '--from-file', '--indent'], coded: 'f' })
  if (base === 'cut') {
    const names = namesOnly(args)
    return operands().find(f => secretFile(f) && !(names && !KEY_FILE.test(f)))
  }
  // `tr` ne prend pas de fichier en argument.
  if (base === 'tr') return inputs.find(secretFile)
  return READERS.has(base) ? operands().find(secretFile) : undefined
}

const ASSIGNMENT = /^([A-Za-z_]\w*)=/
const DECLARERS = new Set(['export', 'local', 'readonly', 'declare', 'typeset'])

/**
 * Les substitutions d'une étape qui ne font que remplir une variable (`K=$(… .env)`, `export $(… .env | xargs)`) :
 * charger ne montre rien, sauf si la suite de la ligne affiche cette variable. Les autres sont à lire.
 */
function shownSubs(steps: Step[], i: number): string[] {
  const { seg: { words, subs }, cmd } = steps[i]!
  if (subs.length === 0) return subs
  // Les mots d'avant la commande, affectations comprises ; tous ceux d'un `export`.
  let end = DECLARERS.has(cmd[0] ?? '') ? words.length : words.length - cmd.length
  // `env $(… .env | xargs) npm start` : les variables de la commande qui suit, sauf si elle les affiche.
  if (words[end - 1] === 'env') {
    const command = words.findIndex((w, k) => k >= end && !/^(\$\(|`)/.test(w) && !ASSIGNMENT.test(w))
    if (command >= 0 && !['env', 'printenv'].includes(words[command]!)) end = command
  }
  // `curl -H "Authorization: $(…)"` emploie la valeur sans la montrer, sauf bavard.
  if (cmd[0] === 'curl' && !cmd.some(a => /^-[A-Za-z]*v|^--(verbose|trace)/.test(a))) return []
  const filled = words.slice(0, end).filter(w => subs.some(s => w.includes(s)))
  const names = filled.map(w => ASSIGNMENT.exec(w)?.[1])
  // Un nom inconnu (`export $(…)`) : toute variable affichée ensuite peut être un secret.
  const shows = (text: string) => names.some(n => new RegExp(`\\$\\{?${n ?? '[A-Za-z_]'}${n === undefined ? '' : '\\b'}`).test(text))
  const shown = steps.slice(i + 1).some(({ seg, cmd }) => {
    const [first, ...rest] = seg.words
    if (first === 'printenv' || (['env', 'set', ...DECLARERS].includes(first ?? '') && rest.every(a => a === '-p'))) return true
    return (['echo', 'printf'].includes(cmd[0] ?? '') && cmd.some(shows)) || seg.redirs.some(r => r.op === '<<<' && shows(r.target ?? ''))
  })
  return shown ? subs : subs.filter(s => words.slice(end).some(w => w.includes(s)) || !filled.some(w => w.includes(s)))
}

/** Les noms seuls restent d'une valeur lue : `${l%%=*}`, sa longueur `${#l}`. */
const NAME_ONLY = /\$\{[A-Za-z_]\w*%%?=\*\}|\$\{#[A-Za-z_]\w*\}/g
const LOOPS = new Set(['while', 'until', 'for'])
const opensLoop = ([first, second]: string[]) => LOOPS.has(first ?? '') || (['do', 'then', 'else'].includes(first ?? '') && LOOPS.has(second ?? ''))

/** F382 : `while read l; do echo "$l"; done < .env`, le fichier que la boucle qui finit en `i` affiche. */
function loopRead(steps: Step[], i: number, expand: (w: string) => string): string | undefined {
  const done = steps[i]!.seg
  if (done.words[0] !== 'done') return undefined
  const file = done.redirs.filter(r => r.op === '<').map(r => expand(r.target ?? '')).find(secretFile)
  if (file === undefined) return undefined
  let start = i - 1
  for (let depth = 0; start >= 0; start--) {
    const { words } = steps[start]!.seg
    if (words[0] === 'done') depth++
    else if (opensLoop(words) && depth-- === 0) break
  }
  const names: string[] = []
  for (let k = Math.max(start, 0); k < i; k++) {
    const { seg, cmd } = steps[k]!
    if (cmd[0] === 'read') {
      const read = cmd.slice(1).filter((w, n, all) => /^[A-Za-z_]\w*$/.test(w) && !/^-[A-Za-z]*[dinNptu]$/.test(all[n - 1] ?? ''))
      if (read.length === 0) read.push('REPLY')
      // `IFS='='` : la première variable reçoit le nom, pas la valeur.
      names.push(...(read.length > 1 && seg.words.some(w => w.startsWith('IFS=') && w.slice(4).includes('=')) ? read.slice(1) : read))
      continue
    }
    if (stdoutAway(steps[k]!) || (seg.pipe && muted(steps[k + 1]))) continue
    const refers = (text: string) => names.some(n => new RegExp(`\\$\\{?${n}\\b`).test(text.replace(NAME_ONLY, '')))
    const [name = '', ...args] = bare(cmd)
    const base = baseOf(name)
    const typed = seg.redirs.some(r => r.op === '<<<' && refers(r.target ?? ''))
    if ((base === 'echo' || base === 'printf') && args.some(refers)) return file
    if (typed && (READERS.has(base) || (SEARCHERS.has(base) && !searching(base, args).quiet))) return file
  }
  return undefined
}

function lineRead(command: string, inSub: boolean, depth: number, line: Line): string | undefined {
  if (depth > MAX_DEPTH) return undefined
  const { steps, vars } = walk(command)
  const expand = (w: string) => w.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (all, v: string) => vars.get(v) ?? all)
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!
    if (stdoutAway(step)) continue
    const cmd = bare(step.cmd.map(expand))
    // `source <(…)` charge sans afficher.
    if (cmd[0] !== '.' && cmd[0] !== 'source') {
      for (const sub of shownSubs(steps, i)) {
        const here = joined(line.cwd, step.cwd)
        const found = lineRead(sub, true, depth + 1, { searches: line.searches, ...(here !== undefined ? { cwd: here } : {}) })
        if (found !== undefined) return found
      }
    }
    if (step.seg.pipe && muted(steps[i + 1])) continue
    const found = loopRead(steps, i, expand) ?? commandRead(step, cmd, inSub, depth, line, steps[i - 1]?.seg.pipe === true)
    if (found !== undefined) return found
  }
  return undefined
}

/** Le fichier de secrets qu'une ligne Bash afficherait, sinon `undefined`. `home` remplace `~` et `$HOME` dans le nom rendu. */
export function secretRead(command: string, home: string): string | undefined {
  // Sans un de ces suffixes, rien à lire : la ligne n'est pas découpée.
  if (!/\.(env|pem|key|p8|p12)/i.test(command)) return undefined
  return lineRead(command, false, 0, { searches: [] })?.replace(/^(~|\$\{?HOME\}?)(?=\/)/, home)
}

/** Un appel d'outil, pour ce qu'il montrerait. */
export interface Shown {
  tool?: unknown
  file_path?: unknown
  path?: unknown
  glob?: unknown
  output_mode?: unknown
  command?: unknown
}

/** Le fichier de secrets qu'un appel `Read`, `Grep` ou `Bash` afficherait, sinon `undefined`. */
export function secretShown(e: Shown): string | undefined {
  if (e.tool === 'Bash') return typeof e.command === 'string' ? secretRead(e.command, '~') : undefined
  // Un Grep ne montre des lignes qu'en mode `content` ; par défaut, des noms de fichiers.
  const named = e.tool === 'Read' ? [e.file_path] : e.output_mode === 'content' ? [e.path, e.glob] : []
  return named.find((p): p is string => typeof p === 'string' && secretFile(p))
}

/** Le refus, avec le geste à faire à la place ; une clé s'emploie par son chemin. */
export function secretText(file: string): string {
  const head = `Plugin roadmap, garde-fou des secrets : \`${file}\` porte des secrets, son contenu entrerait dans la conversation.`
  if (KEY_FILE.test(file)) return `${head} À la place, emploie-le par son chemin (l'option de la commande qui prend un fichier de clé), jamais par son contenu. S'il faut le voir ou le changer, ${person()} ouvre le fichier.`
  const sourced = file.includes('/') ? file : `./${file}`
  return `${head} À la place : lister les noms, \`cut -d= -f1 ${file}\` ; charger sans afficher, \`set -a; . ${sourced}; set +a\` ; tester une variable, \`grep -c '^NOM=' ${file}\`. S'il faut voir ou changer une valeur, ${person()} ouvre le fichier.`
}
