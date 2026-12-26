// #712 : lecture pure d'une commande Bash, sans import ni accès disque. Dit si elle écrit dans le projet
// (redirection, tee, sed -i, cp, git commit, script en ligne, script de /tmp posé plus tôt) et quels scripts
// elle pose dans /tmp ou le scratchpad par un heredoc, pour relire ceux qu'une commande suivante lancera.

/**
 * Un segment de commande : ses mots (guillemets retirés), ses redirections et ses heredocs. `subs` : le texte des
 * substitutions que bash lance dans ses mots (`$(…)`, guillemets inversés, `<(…)`), jamais entre apostrophes.
 * `pipe` : sa sortie va à la commande suivante.
 */
interface Segment {
  words: string[]
  redirs: Redir[]
  heredocs: Heredoc[]
  subs: string[]
  pipe?: true
}
interface Redir {
  op: string // '>', '>>', '>|', '&>', '&>>', '<', '<<<' ou 'dup' (2>&1)
  target?: string
  fd?: string // le descripteur collé à `>` (`2>`)
}
interface Heredoc {
  delim: string
  strip: boolean
  body: string
}
/** Le contexte d'une cible : le dernier `cd` et les variables assignées dans la commande. */
interface Scope {
  cwd?: string
  vars: Map<string, string>
}
export interface Step {
  seg: Segment
  cmd: string[]
  cwd?: string
}
interface Env {
  vars: Map<string, string>
  scripts: Readonly<Record<string, string>>
  depth: number
}
type Kind = 'none' | 'temp' | 'project'
export type Lang = 'python' | 'node' | 'shell' | 'other'

const WRITE_OPS = new Set(['>', '>>', '>|', '&>', '&>>'])
const MAX_DEPTH = 3

// ───────────────────────── Lexeur ─────────────────────────

function newSegment(): Segment {
  return { words: [], redirs: [], heredocs: [], subs: [] }
}

/** Saute un texte entre guillemets ; `i` est sur le guillemet ouvrant, rend l'index après le fermant. */
function skipQuoted(src: string, i: number): number {
  const q = src[i]
  for (let j = i + 1; j < src.length; j++) {
    if (q === '"' && src[j] === '\\') j++
    else if (src[j] === q) return j + 1
  }
  return src.length
}

/** `src[i]` est une parenthèse ouvrante : rend l'index après sa fermante. */
function readBalanced(src: string, i: number): number {
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === "'" || c === '"') j = skipQuoted(src, j) - 1
    else if (c === '\\') j++
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return j + 1
  }
  return src.length
}

class Lexer {
  private segs: Segment[] = []
  private seg: Segment = newSegment()
  private word = ''
  private inWord = false
  private redir?: Redir // redirection qui attend sa cible
  private doc?: Heredoc // heredoc qui attend son délimiteur
  private waiting: Heredoc[] = [] // heredocs dont le corps vient après le prochain retour à la ligne
  private i = 0

  constructor(private src: string) {}

  run(): Segment[] {
    while (this.i < this.src.length) this.next()
    this.endSegment()
    return this.segs
  }

  private add(text: string): void {
    this.word += text
    this.inWord = true
  }

  private endWord(): void {
    if (!this.inWord) return
    if (this.doc) {
      this.doc.delim = this.word
      this.waiting.push(this.doc)
      this.doc = undefined
    } else if (this.redir) {
      this.redir.target = this.word
      this.redir = undefined
    } else this.seg.words.push(this.word)
    this.word = ''
    this.inWord = false
  }

  private endSegment(): void {
    this.endWord()
    this.redir = undefined
    const s = this.seg
    if (s.words.length || s.redirs.length || s.heredocs.length) this.segs.push(s)
    this.seg = newSegment()
  }

  /** Lit les corps des heredocs en attente, à partir de `this.i` (début de ligne). */
  private readBodies(): void {
    const s = this.src
    for (const doc of this.waiting) {
      const lines: string[] = []
      while (this.i < s.length) {
        const eol = s.indexOf('\n', this.i)
        const end = eol < 0 ? s.length : eol
        const line = s.slice(this.i, end)
        this.i = eol < 0 ? s.length : eol + 1
        const cmp = doc.strip ? line.replace(/^\t+/, '') : line
        if (cmp === doc.delim) break
        lines.push(doc.strip ? cmp : line)
      }
      doc.body = lines.join('\n')
    }
    this.waiting = []
  }

  private startRedir(op: string, next: number, fd?: string): void {
    const r: Redir = fd === undefined ? { op } : { op, fd }
    this.seg.redirs.push(r)
    this.redir = r
    this.i = next
  }

  /** Un numéro de descripteur collé à `>` (2>) n'est pas un mot. */
  private dropFd(): string | undefined {
    if (this.inWord && /^\d+$/.test(this.word)) {
      const fd = this.word
      this.word = ''
      this.inWord = false
      return fd
    }
    this.endWord()
    return undefined
  }

  private next(): void {
    const s = this.src
    const c = s[this.i]
    if (c === ' ' || c === '\t' || c === '\r') {
      this.endWord()
      this.i++
    } else if (c === '\n') {
      this.endWord()
      this.i++
      this.readBodies()
      this.endSegment()
    } else if (c === '\\') {
      if (s[this.i + 1] === '\n') this.i += 2
      else {
        this.add(s[this.i + 1] ?? '')
        this.i += 2
      }
    } else if (c === "'") {
      const end = s.indexOf("'", this.i + 1)
      const stop = end < 0 ? s.length : end
      this.add(s.slice(this.i + 1, stop))
      this.i = stop + 1
    } else if (c === '"') this.doubleQuoted()
    else if (c === '$') this.dollar()
    else if (c === '`') this.backticks()
    else if (c === '#' && !this.inWord) {
      const eol = s.indexOf('\n', this.i)
      this.i = eol < 0 ? s.length : eol
    } else if (c === ';') {
      this.i++
      this.endSegment()
    } else if (c === '|') {
      if (s[this.i + 1] !== '|') this.seg.pipe = true
      this.i += s[this.i + 1] === '|' || s[this.i + 1] === '&' ? 2 : 1
      this.endSegment()
    } else if (c === '&') this.ampersand()
    else if (c === '(') this.paren()
    else if (c === ')') {
      this.i++
      this.endSegment()
    } else if (c === '>') this.outRedirect()
    else if (c === '<') this.inRedirect()
    else {
      this.add(c ?? '')
      this.i++
    }
  }

  private doubleQuoted(): void {
    const s = this.src
    this.inWord = true
    this.i++
    while (this.i < s.length && s[this.i] !== '"') {
      const c = s[this.i]
      if (c === '\\' && this.i + 1 < s.length) {
        const n = s[this.i + 1] ?? ''
        if (n !== '\n') this.add('$"\\`'.includes(n) ? n : '\\' + n)
        this.i += 2
      } else if (c === '$' && s[this.i + 1] === '(') {
        this.substitution()
      } else if (c === '`') this.backticks()
      else {
        this.add(c ?? '')
        this.i++
      }
    }
    this.i++
  }

  /** `$(…)` ou `<(…)`, `i` sur son premier signe : reste dans le mot, et son texte va aux `subs`. */
  private substitution(): void {
    const end = readBalanced(this.src, this.i + 1)
    this.add(this.src.slice(this.i, end))
    this.seg.subs.push(this.src.slice(this.i + 2, end - 1))
    this.i = end
  }

  private backticks(): void {
    const s = this.src
    const end = s.indexOf('`', this.i + 1)
    const stop = end < 0 ? s.length : end + 1
    this.add(s.slice(this.i, stop))
    this.seg.subs.push(s.slice(this.i + 1, stop - 1))
    this.i = stop
  }

  /** `$(…)`, `$((…))` et `${…}` restent dans le mot. */
  private dollar(): void {
    const s = this.src
    const n = s[this.i + 1]
    if (n === '(') this.substitution()
    else if (n === '{') {
      const close = s.indexOf('}', this.i)
      const stop = close < 0 ? s.length : close + 1
      this.add(s.slice(this.i, stop))
      this.i = stop
    } else {
      this.add('$')
      this.i++
    }
  }

  private ampersand(): void {
    const s = this.src
    if (s[this.i + 1] === '&') {
      this.i += 2
      this.endSegment()
    } else if (s[this.i + 1] === '>') {
      this.endWord()
      const append = s[this.i + 2] === '>'
      this.startRedir(append ? '&>>' : '&>', this.i + (append ? 3 : 2))
    } else {
      this.i++
      this.endSegment()
    }
  }

  private paren(): void {
    // `arr=(a b)` : un tableau reste dans son mot ; `(( … ))` : arithmétique, ignorée ; `(` seule : sous-shell.
    if (this.inWord && this.word.endsWith('=')) {
      const end = readBalanced(this.src, this.i)
      this.add(this.src.slice(this.i, end))
      this.i = end
      return
    }
    this.endWord()
    if (this.src[this.i + 1] === '(') this.i = readBalanced(this.src, this.i)
    else {
      this.i++
      this.endSegment()
    }
  }

  private outRedirect(): void {
    const s = this.src
    const fd = this.dropFd()
    if (s[this.i + 1] === '(') return this.substitution()
    let j = this.i + 1
    let op = '>'
    if (s[j] === '&') {
      const dup = /^&(\d+|-)/.exec(s.slice(j))
      if (dup) {
        this.seg.redirs.push({ op: 'dup' })
        this.i = j + dup[0].length
        return
      }
      j++
    } else if (s[j] === '>') {
      op = '>>'
      j++
    } else if (s[j] === '|') {
      op = '>|'
      j++
    }
    this.startRedir(op, j, fd)
  }

  private inRedirect(): void {
    const s = this.src
    this.endWord()
    if (s[this.i + 1] === '<') {
      if (s[this.i + 2] === '<') return this.startRedir('<<<', this.i + 3) // here-string : son mot est consommé
      const strip = s[this.i + 2] === '-'
      const doc: Heredoc = { delim: '', strip, body: '' }
      this.seg.heredocs.push(doc)
      this.doc = doc
      this.i += strip ? 3 : 2
    } else if (s[this.i + 1] === '(') this.substitution()
    else this.startRedir('<', this.i + (s[this.i + 1] === '&' ? 2 : 1))
  }
}

function lex(src: string): Segment[] {
  return new Lexer(src).run()
}

// ───────────────────────── Chemins ─────────────────────────

const TEMP_BASES = ['/tmp', '/private/tmp', '/var/tmp', '/var/folders', '/private/var/folders', '/dev']

function isTempAbs(p: string): boolean {
  if (/^\$\{?TMPDIR\}?(\/|$)/.test(p)) return true
  return TEMP_BASES.some((b) => p === b || p.startsWith(b + '/'))
}

/** Classe une cible : rien (`-`, vide), temporaire, ou le projet (tout le reste). */
function classify(raw: string, scope: Scope, depth = 0): Kind {
  const t = raw.trim()
  if (t === '' || t === '-') return 'none'
  if (isTempAbs(t) || /^(\$\(|`)\s*mktemp/.test(t)) return 'temp'
  if (depth > MAX_DEPTH) return 'project'
  const v = /^\$\{?(\w+)\}?(.*)$/s.exec(t)
  if (v) {
    const val = scope.vars.get(v[1] ?? '')
    return val === undefined ? 'project' : classify(val + (v[2] ?? ''), scope, depth + 1)
  }
  if (t.startsWith('/') || t.startsWith('~')) return 'project'
  if (scope.cwd !== undefined && classify(scope.cwd, { vars: scope.vars }, depth + 1) === 'temp') return 'temp'
  return 'project'
}

function normalize(p: string): string {
  const out: string[] = []
  for (const part of p.split('/')) {
    if (part === '..') out.pop()
    else if (part !== '' && part !== '.') out.push(part)
  }
  return '/' + out.join('/')
}

/** Chemin absolu d'un fichier (variable développée, relatif résolu contre le dernier cd), ou undefined. */
function resolvePath(p: string, scope: Scope, depth = 0): string | undefined {
  if (depth > MAX_DEPTH) return undefined
  const v = /^\$\{?(\w+)\}?(.*)$/s.exec(p)
  if (v) {
    const val = scope.vars.get(v[1] ?? '')
    return val === undefined ? undefined : resolvePath(val + (v[2] ?? ''), scope, depth + 1)
  }
  if (p.startsWith('/')) return normalize(p)
  if (scope.cwd === undefined) return undefined
  const cwd = resolvePath(scope.cwd, { vars: scope.vars }, depth + 1)
  return cwd === undefined ? undefined : normalize(cwd + '/' + p)
}

// ───────────────────────── Parcours des segments ─────────────────────────

const LEADING = new Set(['if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{', 'time', 'exec', 'command', 'sudo', 'env', 'nohup'])

export function walk(command: string): { steps: Step[]; vars: Map<string, string> } {
  const vars = new Map<string, string>()
  const steps: Step[] = []
  let cwd: string | undefined
  for (const seg of lex(command)) {
    const cmd = [...seg.words]
    for (;;) {
      const w = cmd[0]
      if (w === undefined) break
      const a = /^([A-Za-z_]\w*)=(.*)$/s.exec(w)
      if (a) vars.set(a[1] ?? '', a[2] ?? '')
      else if (!LEADING.has(w)) break
      cmd.shift()
    }
    if (cmd[0] === 'cd') {
      const arg = cmd.slice(1).find((x) => !x.startsWith('-'))
      if (arg !== undefined) cwd = arg.startsWith('/') || cwd === undefined ? arg : cwd + '/' + arg
    }
    steps.push({ seg, cmd, cwd })
  }
  return { steps, vars }
}

/** Les arguments qui ne sont pas des options ; `valued` : les options qui prennent la valeur suivante. */
function operands(args: string[], valued: string[] = []): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? ''
    if (a === '--') {
      out.push(...args.slice(i + 1))
      break
    }
    if (a.length > 1 && a.startsWith('-')) {
      if (valued.includes(a)) i++
    } else out.push(a)
  }
  return out
}

/** Les scripts que la commande pose dans /tmp ou le scratchpad par un heredoc : chemin absolu → corps. */
export function bashScriptsWritten(command: string): Record<string, string> {
  const out: Record<string, string> = {}
  const { steps, vars } = walk(command)
  for (const { seg, cmd, cwd } of steps) {
    const doc = seg.heredocs[0]
    const name = cmd[0]
    if (!doc || (name !== 'cat' && name !== 'tee')) continue
    const redir = seg.redirs.find((r) => (r.op === '>' || r.op === '>>') && r.target !== undefined)
    const target = name === 'tee' ? operands(cmd.slice(1))[0] : redir?.target
    if (target === undefined) continue
    const path = resolvePath(target, { cwd, vars })
    if (path === undefined || !isTempAbs(path)) continue
    const append = name === 'cat' && redir?.op === '>>' && path in out
    out[path] = append ? out[path] + '\n' + doc.body : doc.body
  }
  return out
}

// ───────────────────────── Code en ligne ─────────────────────────

/** Les arguments d'un appel : `open` est l'index de la parenthèse ouvrante. */
function splitArgs(code: string, open: number): string[] {
  const args: string[] = []
  let depth = 0
  let start = open + 1
  for (let j = open + 1; j < code.length; j++) {
    const c = code[j]
    if (c === "'" || c === '"' || c === '`') {
      for (j++; j < code.length && code[j] !== c; j++) if (code[j] === '\\') j++
    } else if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) {
        args.push(code.slice(start, j).trim())
        break
      }
      depth--
    } else if (c === ',' && depth === 0) {
      args.push(code.slice(start, j).trim())
      start = j + 1
    }
  }
  return args.filter((a, i) => a !== '' || i === 0)
}

/** Le texte d'un littéral de chaîne seul (pas une f-string, pas une concaténation), sinon undefined. */
function literal(arg: string | undefined): string | undefined {
  const m = /^[rbuRBU]?(['"`])((?:\\.|(?!\1)[^\\])*)\1$/s.exec((arg ?? '').trim())
  if (!m) return undefined
  if (m[1] === '`' && (m[2] ?? '').includes('${')) return undefined
  return m[2]
}

/** Une écriture visée : '' si la cible est inconnue (compte comme le projet), undefined si temporaire. */
function projectTarget(lit: string | undefined, scope: Scope): string | undefined {
  if (lit === undefined) return ''
  return classify(lit, scope) === 'project' ? lit : undefined
}

/** `open(p, mode)` avec un mode littéral qui écrit. */
function opensForWriting(args: string[]): boolean {
  const second = args[1]
  const modeArg = second !== undefined && !/^\w+\s*=/.test(second) ? second : args.find((a) => /^mode\s*=/.test(a))?.replace(/^mode\s*=\s*/, '')
  const mode = literal(modeArg)
  return mode !== undefined && /[wax+]/.test(mode)
}

/** Le littéral de `Path('…')` juste avant `idx` sur la même ligne : null s'il n'y a pas de Path( ; undefined s'il n'est pas littéral. */
function receiverPath(code: string, idx: number): string | undefined | null {
  const lineStart = code.lastIndexOf('\n', idx) + 1
  const found = [...code.slice(lineStart, idx).matchAll(/Path\s*\(/g)].pop()
  if (!found) return null
  return literal(splitArgs(code, lineStart + (found.index ?? 0) + found[0].length - 1)[0])
}

/** Une écriture des appels `re` : `pick` choisit l'argument qui est la cible. */
function callsWrite(code: string, re: RegExp, pick: (args: string[]) => string | undefined, scope: Scope): string | undefined {
  for (const m of code.matchAll(re)) {
    const args = splitArgs(code, (m.index ?? 0) + m[0].length - 1)
    const t = projectTarget(literal(pick(args)), scope)
    if (t !== undefined) return t
  }
  return undefined
}

const destOrFirst = (a: string[]): string | undefined => a[1] ?? a[0]
const first = (a: string[]): string | undefined => a[0]

/** Une écriture hors temporaire dans du code Python : la cible ('' si inconnue), sinon undefined. */
function pythonWrite(code: string, scope: Scope): string | undefined {
  for (const m of code.matchAll(/(?<![\w.])open\s*\(/g)) {
    const args = splitArgs(code, (m.index ?? 0) + m[0].length - 1)
    if (!opensForWriting(args)) continue
    const t = projectTarget(literal(args[0]), scope)
    if (t !== undefined) return t
  }
  const calls: [RegExp, (a: string[]) => string | undefined][] = [
    [/(?<![\w.])shutil\.(?:copy2|copyfile|copytree|copy|move)\s*\(/g, destOrFirst],
    [/(?<![\w.])os\.(?:rename|replace)\s*\(/g, destOrFirst],
    [/(?<![\w.])os\.(?:remove|unlink|makedirs|mkdir|rmdir)\s*\(/g, first],
  ]
  for (const [re, pick] of calls) {
    const t = callsWrite(code, re, pick, scope)
    if (t !== undefined) return t
  }
  for (const m of code.matchAll(/\.(write_text|write_bytes|mkdir|touch|unlink|rename)\s*\(/g)) {
    const recv = receiverPath(code, m.index ?? 0)
    if (recv === null && !m[1]?.startsWith('write')) continue
    const t = projectTarget(recv ?? undefined, scope)
    if (t !== undefined) return t
  }
  return undefined
}

/** Idem pour du code Node ou Deno. */
function nodeWrite(code: string, scope: Scope): string | undefined {
  const two = /(?<![\w$])(?:copyFileSync|renameSync)\s*\(/g
  const one = /(?<![\w$])(?:writeFileSync|writeFile|writeTextFileSync|writeTextFile|appendFileSync|appendFile|createWriteStream|mkdirSync|rmSync|unlinkSync)\s*\(/g
  return callsWrite(code, one, first, scope) ?? callsWrite(code, two, destOrFirst, scope)
}

function codeWrite(code: string, lang: Lang, scope: Scope): string | undefined {
  if (lang === 'python') return pythonWrite(code, scope)
  if (lang === 'node') return nodeWrite(code, scope)
  return undefined
}

// ───────────────────────── Commandes qui écrivent ─────────────────────────

function filesWrite(label: string, files: string[], scope: Scope): string | undefined {
  const f = files.find((x) => classify(x, scope) === 'project')
  return f === undefined ? undefined : `${label} ${f}`
}

/** Lit des options courtes groupées (`-pi`, `-i.bak`, `-es/a/b/`) : `inPlace` si un `i`, `hasCode` si un `e`/`f`. */
function parseEditorArgs(args: string[], codeFlags: string, stop: string): { inPlace: boolean; hasCode: boolean; ops: string[] } {
  let inPlace = false
  let hasCode = false
  const ops: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? ''
    if (a === '--') {
      ops.push(...args.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      if (a.startsWith('--in-place')) inPlace = true
      else if (/^--(expression|file)$/.test(a)) {
        hasCode = true
        i++
      } else if (/^--(expression|file)=/.test(a)) hasCode = true
    } else if (a.length > 1 && a.startsWith('-')) {
      for (let k = 1; k < a.length; k++) {
        const c = a[k] ?? ''
        if (c === 'i') {
          inPlace = true
          if (a === '-i' && args[i + 1] === '') i++ // `sed -i ''` (macOS)
          break
        }
        if (codeFlags.includes(c)) {
          hasCode = true
          if (k === a.length - 1) i++
          break
        }
        if (stop.includes(c)) break
      }
    } else ops.push(a)
  }
  return { inPlace, hasCode, ops }
}

function sedWrite(args: string[], scope: Scope): string | undefined {
  const { inPlace, hasCode, ops } = parseEditorArgs(args, 'ef', '')
  return inPlace ? filesWrite('sed -i sur', hasCode ? ops : ops.slice(1), scope) : undefined
}

function perlWrite(args: string[], scope: Scope): string | undefined {
  const { inPlace, hasCode, ops } = parseEditorArgs(args, 'eE', 'MmIdDVxC')
  return inPlace ? filesWrite('perl -i sur', hasCode ? ops : ops.slice(1), scope) : undefined
}

const COPY_VALUED = ['-t', '-S', '-e', '-m', '-o', '-g', '--target-directory', '--suffix']

function copyWrite(name: string, args: string[], scope: Scope): string | undefined {
  const t = args.findIndex((a) => a === '-t' || a === '--target-directory')
  const dest = t >= 0 ? args[t + 1] : operands(args, COPY_VALUED).pop()
  return dest !== undefined && classify(dest, scope) === 'project' ? `${name} vers ${dest}` : undefined
}

const GIT_WRITERS = new Set(['apply', 'am', 'mv', 'rm', 'restore'])
const COMMIT_VALUED = new Set(['-m', '-F', '-C', '-c', '-t', '--message', '--file', '--author', '--date', '--template'])

/** `git commit --allow-empty` sans -a, --include, --only ni chemin n'écrit rien dans l'arbre de travail. */
function isEmptyCommit(rest: string[]): boolean {
  if (!rest.includes('--allow-empty')) return false
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] ?? ''
    if (a === '--') return false
    if (/^--(all|include|only)$/.test(a)) return false
    if (/^-[A-Za-z]+$/.test(a)) {
      if (a.includes('a')) return false
      if (COMMIT_VALUED.has('-' + a.slice(-1))) i++
    } else if (a.startsWith('--')) {
      if (COMMIT_VALUED.has(a)) i++
    } else return false // un chemin
  }
  return true
}

function gitWrite(args: string[]): string | undefined {
  let i = 0
  while (i < args.length && (args[i] ?? '').startsWith('-')) i += args[i] === '-C' || args[i] === '-c' ? 2 : 1
  const sub = args[i]
  const rest = args.slice(i + 1)
  if (sub === 'commit') return isEmptyCommit(rest) ? undefined : 'git commit'
  if (sub === 'stash') return ['list', 'show'].includes(operands(rest)[0] ?? '') ? undefined : 'git stash'
  return sub !== undefined && GIT_WRITERS.has(sub) ? `git ${sub}` : undefined
}

/** Les commandes dont on sait qu'elles écrivent ; undefined pour les autres. */
function builtinWrite(base: string, args: string[], scope: Scope): string | undefined {
  switch (base) {
    case 'tee':
      return filesWrite('tee', operands(args), scope)
    case 'sed':
      return sedWrite(args, scope)
    case 'perl':
      return perlWrite(args, scope)
    case 'cp':
    case 'mv':
    case 'install':
    case 'rsync':
    case 'ln':
      return copyWrite(base, args, scope)
    case 'touch':
      return filesWrite(base, operands(args, ['-d', '-t', '-r', '--date', '--reference']), scope)
    case 'mkdir':
      return filesWrite(base, operands(args, ['-m', '--mode']), scope)
    case 'rm':
    case 'rmdir':
      return filesWrite(base, operands(args), scope)
    case 'git':
      return gitWrite(args)
    default:
      return undefined
  }
}

// ───────────────────────── Interpréteurs et scripts ─────────────────────────

export function interpreterLang(base: string): Lang | undefined {
  if (/^python(3(\.\d+)?)?$/.test(base)) return 'python'
  if (base === 'node' || base === 'deno') return 'node'
  if (base === 'ruby' || base === 'perl') return 'other'
  return undefined
}

/** Ce que lit l'interpréteur : du code en ligne, un fichier, ou son entrée standard. */
interface Source {
  code?: string
  file?: string
  stdin?: boolean
  flag?: string
}

export function sourceOf(base: string, lang: Lang, args: string[]): Source {
  if (base === 'deno') {
    if (args[0] === 'eval') return { code: args[1], flag: 'eval' }
    return { file: operands(args.slice(1))[0] }
  }
  const codeFlag = lang === 'python' ? /^-[A-Za-z]*c$/ : base === 'node' ? /^(-e|-p|--eval|--print)$/ : /^-[A-Za-z]*e$/
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? ''
    if (codeFlag.test(a)) return { code: args[i + 1], flag: a.endsWith('c') && lang === 'python' ? '-c' : '-e' }
    if (a === '-m') return {}
    if (a === '-') return { stdin: true }
    if (!a.startsWith('-')) return { file: a }
  }
  return { stdin: true }
}

function langOfFile(file: string): Lang {
  if (/\.py$/.test(file)) return 'python'
  if (/\.(m|c)?[jt]s$/.test(file)) return 'node'
  return 'shell'
}

/** Un script de /tmp lancé : son contenu, posé plus haut ou connu, écrit-il dans le projet ? */
function scriptWrite(file: string, lang: Lang, scope: Scope, env: Env): string | undefined {
  if (classify(file, scope) !== 'temp') return undefined // un fichier du projet ne se lit pas
  const path = resolvePath(file, scope)
  // Les chemins relatifs du script se lisent comme ceux du projet : il peut changer de dossier, le cd du lanceur ne compte pas.
  const content = path === undefined ? undefined : env.scripts[path]
  if (path === undefined || content === undefined) return undefined
  const hit = lang === 'shell' ? analyze(content, env.scripts, env.depth + 1) !== undefined : codeWrite(content, lang, { vars: new Map() }) !== undefined
  return hit ? `script ${path} qui écrit dans le projet` : undefined
}

function interpreterWrite(base: string, args: string[], step: Step, scope: Scope, env: Env): string | undefined {
  const lang = interpreterLang(base)
  if (!lang) return undefined
  const src = sourceOf(base, lang, args)
  if (src.file !== undefined) return scriptWrite(src.file, lang === 'other' ? 'other' : lang, scope, env)
  const code = src.code ?? (src.stdin ? step.seg.heredocs[0]?.body : undefined)
  if (code === undefined) return undefined
  const target = codeWrite(code, lang, scope)
  if (target === undefined) return undefined
  const how = src.code !== undefined ? `${base} ${src.flag ?? '-c'}` : `${base} (heredoc)`
  return `${how} qui écrit ${target === '' ? 'dans le projet' : target}`
}

function shellWrite(args: string[], scope: Scope, env: Env): string | undefined {
  const c = args.findIndex((a) => /^-[A-Za-z]*c$/.test(a))
  if (c >= 0) return analyze(args[c + 1] ?? '', env.scripts, env.depth + 1)
  const file = operands(args)[0]
  return file === undefined ? undefined : scriptWrite(file, 'shell', scope, env)
}

function commandWrite(step: Step, scope: Scope, env: Env): string | undefined {
  const [name, ...args] = step.cmd
  if (name === undefined) return undefined
  const base = name.slice(name.lastIndexOf('/') + 1)
  const direct = builtinWrite(base, args, scope)
  if (direct !== undefined) return direct
  if (base === 'bash' || base === 'sh' || base === 'zsh') return shellWrite(args, scope, env)
  const inline = interpreterWrite(base, args, step, scope, env)
  if (inline !== undefined) return inline
  // Un script lancé directement (`/tmp/x/gen.sh`, `./gen.py`).
  return name.includes('/') && !interpreterLang(base) ? scriptWrite(name, langOfFile(name), scope, env) : undefined
}

function stepWrite(step: Step, env: Env): string | undefined {
  const scope: Scope = { cwd: step.cwd, vars: env.vars }
  for (const r of step.seg.redirs) {
    if (WRITE_OPS.has(r.op) && r.target !== undefined && classify(r.target, scope) === 'project') return `redirection vers ${r.target}`
  }
  return commandWrite(step, scope, env)
}

function analyze(command: string, known: Readonly<Record<string, string>>, depth: number): string | undefined {
  if (depth > MAX_DEPTH) return undefined
  const scripts = { ...known, ...bashScriptsWritten(command) }
  const { steps, vars } = walk(command)
  for (const step of steps) {
    const reason = stepWrite(step, { vars, scripts, depth })
    if (reason !== undefined) return reason
  }
  return undefined
}

/** Ce qu'une commande Bash écrit dans le projet, en mots courts (« redirection vers src/a.ts », « sed -i sur x.py », « git commit », « python3 -c qui écrit src/x.py », « script /tmp/…/gen.py qui écrit dans le projet ») ; undefined si elle n'y écrit pas. `known` : les scripts posés plus tôt dans /tmp ou le scratchpad (chemin absolu → contenu). */
export function bashWrite(command: string, known: Readonly<Record<string, string>> = {}): string | undefined {
  return analyze(command, known, 0)
}
