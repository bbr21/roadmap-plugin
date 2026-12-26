// RM-740, lot F : un fichier de secrets ne s'affiche pas, son contenu entrerait dans la conversation. Lecture pure
// d'un chemin ou d'une ligne Bash, sans appel au moteur. Le charger, le copier, le compter ou lister ses noms passe.
// Comme les autres gardes, celui-ci protège de l'accident, pas de la malveillance.
import { interpreterLang, sourceOf, walk, type Step } from './bash-ecrit'
import { person } from './lecture'

const MODEL = /\.(example|sample|template|dist)$/i
const KEY_FILE = /.\.(pem|key|p8|p12)$/i

/** La liste de `scripts/check.mjs` : `.env`, `.env.*` hors modèles, les clés ; rien sous `node_modules/`. */
export function secretFile(path: string): boolean {
  if (/(^|\/)node_modules\//.test(path)) return false
  const base = path.slice(path.lastIndexOf('/') + 1)
  // `.env*`, `.env{,.local}` : un motif qui prend le `.env`.
  if (/^\.env($|[.*?[{])/.test(base)) return !MODEL.test(base)
  return KEY_FILE.test(base)
}

const MAX_DEPTH = 3
/** Les commandes qui affichent ce que portent leurs arguments. */
const READERS = new Set(['cat', 'bat', 'batcat', 'head', 'tail', 'less', 'more', 'nl', 'tac', 'strings', 'xxd', 'od', 'hexdump', 'base64', 'sort', 'uniq', 'paste', 'diff', 'column', 'fold', 'rev'])
const SEARCHERS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'ag'])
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

const searching = (base: string, args: string[]): Args =>
  scriptArgs(args, {
    valued: base === 'rg' ? 'efgtTABCmEMjrd' : 'efABCmdD',
    long: ['--regexp', '--file', '--include', '--exclude', '--exclude-dir', '--glob', '--type', '--max-count', '--context', '--after-context', '--before-context'],
    quiet: base === 'rg' || base === 'ag' ? 'qcl' : 'qclL',
    quietLong: ['--quiet', '--silent', '--count', '--files-with-matches', '--files-without-match'],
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

/** `git show`, `diff`, `log -p`, `cat-file`, `blame`, `grep` : le fichier de secrets qu'ils afficheraient. */
function gitRead(args: string[]): string | undefined {
  let i = 0
  while (i < args.length && args[i]!.startsWith('-')) i += args[i] === '-C' || args[i] === '-c' ? 2 : 1
  const sub = args[i] ?? ''
  const rest = args.slice(i + 1)
  if (sub === 'grep') {
    const found = searching('grep', rest)
    return found.quiet ? undefined : found.files.find(secretFile)
  }
  if (!['show', 'diff', 'log', 'cat-file', 'blame'].includes(sub)) return undefined
  if (rest.some(a => /^(--stat|--numstat|--shortstat|--name-only|--name-status|--quiet|--no-patch|-s)(=|$)/.test(a))) return undefined
  if (sub === 'log' && !rest.some(a => a === '-p' || a === '-u' || a === '--patch')) return undefined
  // `ref:chemin` : le chemin suit les deux-points.
  return rest.filter(a => !a.startsWith('-')).map(a => a.slice(a.indexOf(':') + 1)).find(secretFile)
}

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
function commandRead(step: Step, cmd: string[], inSub: boolean, depth: number): string | undefined {
  const [name, ...args] = cmd
  const inputs = step.seg.redirs.filter(r => r.op === '<').flatMap(r => (r.target === undefined ? [] : [r.target]))
  // `$(< .env)` rend le contenu du fichier.
  if (name === undefined) return inSub && step.seg.words.length === 0 ? inputs.find(secretFile) : undefined
  const base = baseOf(name)
  const operands = () => [...args.filter(a => !a.startsWith('-')), ...inputs]
  const inScript = (syntax: Syntax) => [...scriptArgs(args, syntax).files, ...inputs].find(secretFile)
  if (SHELLS.has(base)) {
    const c = args.findIndex(a => /^-[A-Za-z]*c$/.test(a))
    if (c >= 0) return lineRead(args[c + 1] ?? '', inSub, depth + 1)
    const text = args.some(a => !a.startsWith('-')) ? undefined : fed(step)
    return text === undefined ? undefined : lineRead(text, inSub, depth + 1)
  }
  if (base === 'eval') return lineRead(args.join(' '), inSub, depth + 1)
  const lang = interpreterLang(base)
  // `perl -ne`, `-pe` : le code tourne sur chaque ligne du fichier nommé ; avec `-i`, il l'écrit sans rien montrer.
  if (lang === 'other' && args.some(a => /^-[a-z]*[np]/.test(a)) && !args.some(a => /^-[a-z]*i/.test(a))) return operands().find(secretFile)
  if (lang) {
    const src = sourceOf(base, lang, args)
    const code = src.code ?? (src.stdin ? fed(step) : undefined)
    return code === undefined ? undefined : codeRead(code)
  }
  if (base === 'git') return gitRead(args)
  if (SEARCHERS.has(base)) {
    const found = searching(base, args)
    return found.quiet ? undefined : [...found.files, ...inputs].find(secretFile)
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

function lineRead(command: string, inSub: boolean, depth: number): string | undefined {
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
        const found = lineRead(sub, true, depth + 1)
        if (found !== undefined) return found
      }
    }
    if (step.seg.pipe && muted(steps[i + 1])) continue
    const found = commandRead(step, cmd, inSub, depth)
    if (found !== undefined) return found
  }
  return undefined
}

/** Le fichier de secrets qu'une ligne Bash afficherait, sinon `undefined`. `home` remplace `~` et `$HOME` dans le nom rendu. */
export function secretRead(command: string, home: string): string | undefined {
  // Sans un de ces suffixes, rien à lire : la ligne n'est pas découpée.
  if (!/\.(env|pem|key|p8|p12)/i.test(command)) return undefined
  return lineRead(command, false, 0)?.replace(/^(~|\$\{?HOME\}?)(?=\/)/, home)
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
