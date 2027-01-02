#!/usr/bin/env python3
"""Impact map of a change (#305): what cites each changed file, what names each changed symbol.

Python 3.9, standard library only; reads the repository through `git` (diff, ls-files), writes nothing.

    python3 impact.py [--repo DIR] [--base REF] [--json]
        the working tree against REF (default HEAD, staged or not) plus untracked files
    python3 impact.py [--repo DIR] --files F [F ...] [--symbols S [S ...]] [--json]
        before coding: the files and symbols the session plans to touch

For each changed file: the tracked files that contain its name (`tokens.ts`) or import it by its stem
(`from '../hooks/tokens'`). A prose doc (`.md`, `.txt`) is only looked for as `folder/name`
(`onb/SKILL.md`), never by its bare name; a root doc has no needle (only the project's rules).
For a modified code file with changed symbols, a test that imports it without naming one of them (and
without citing it by name or being declared) is left out and counted in `imports_only`: the suite
replays it on main (#448). A new file, or a file with no symbol, keeps every importer (#668).
Two exceptions, read in the changed lines of a JS/TS file (F417): a line that calls the engine (`$.x.y(`) or hands `$`
on keeps every importer, when at most 25 tests import the file (they may count those calls); a removed `$.fs.write(`
names every test that fakes `fs.write` (`writes`), importer or not.

For each changed symbol (#668: declared at module level only): a hunk line at column 0 gives its
own declarations (functions, types, constants, object keys, every name of a Swift `case` line);
an indented line gives its column-0 owner: a function gives its name (locals and parameters do
not count), a constant object its name and the keys of the line, a type its name and the member
that holds the line; an owner of over 400 lines does not give its own name. Removed lines are read
in the old file (`git show BASE:path`). Code files only, never a test file's symbols (a changed test
file lists itself among its tests); modified files before new ones, 40 at most, the rest counted in
`cut`: the files that contain the name as a whole word; for a symbol of a Python or JS/TS file, only
the tests that also import or name that file, or a file that re-exports the symbol (`export *`, `export { x } from`,
two levels, RM-844), the others counted in `unreached`. Only real test files are tests: by name
(`*.test.*`, `*.spec.*`, `test_*`, `*_test.*`, `*_spec.*`, `*Test(s).*`) or under `__tests__/`; a helper
under `tests/` is code. Each list is sorted tests first, then code; docs (`docs/`, `.md`) are only
counted; the code list is cut at 15, never the tests.
A data file, or a JS file under `__tests__/` that holds no case (`has_case`), is listed as code and not as a test to
run, unless the project declares it; a map that names a test ends with the `tests_lances.py` commands (RM-895).

Two links no name gives (#762): a tool hook (`on('tool.call', { tool: X }, …)`) whose body the diff touches, or
that names a changed symbol its file imports or declares, gives the tests that fire that tool (`hooks`); a test
literal of 24 characters or more, with a space, found in the removed lines of a changed file and held by no other
non-test file, names its test (`texts`): it still expects the old text.

A Python test that reads a file through a path it builds (#768: `os.path.join(PLUGIN, "hooks", "*.ts*")` in
`glob.glob`, with `PLUGIN` built from `__file__` or imported from a neighbour test) never writes the file's name:
its `os.path.join` calls are read with `ast` (names resolved through assignments, loops over string lists and
`from neighbour import NAME`; `__file__` anchors the path in the repository, any unknown part is `*`), and the
test is named for every changed file the resulting pattern matches (`read_by`). A path that is not anchored on
`__file__` (a temporary folder) or that names a folder without a glob names nothing.

A project can declare tests that no name links to its files (#418: the render fingerprints of the
roadmap panel, hit by any change of a render file, even one that only adds an `alt`), in
`.claude/roadmap.json`: `"impact": [{"fichiers": ["glob", …], "tests": ["path", …], "pourquoi": "…"}]`.
A changed file that matches one of the globs (fnmatch, `*` crosses `/`) gets those tests in `declared`
and in its `tests`. A test written as a pattern stands for every test file it matches; `"contient": "text"` (or a list)
keeps those that hold that text (RM-844: `$.ui.mount(`, the tests that draw the panel and name nothing of it).

A project can declare the controls a session runs before saying a task is ready (RM-623: they read the whole plugin,
so no name links them to a changed file), in `.claude/roadmap.json`:
`"controles": [{"commande": "…", "fichiers": ["glob", …], "pourquoi": "…"}, "command always run"]`.
Without `fichiers` (absent or null) a control always applies. The map lists in `controls` those a changed file calls
for, and names in `control_problems` every entry it had to skip. An entry may also say which tests the command runs
(RM-844): `"tests": ["glob", "!glob"]` (`!` takes tests out), passed on as `controls[].tests`.

A project can also list its heavy test files (#434: over a minute in CI, roadmap.test.tsx 312 s before #433 split it), in
`.claude/roadmap.json`: `"lourds": {"seuil_s": 50, "releve": "…", "tests": {"path": seconds, …}}`, kept up
to date by the project (here `tools/tests_lourds.py`, from the CI log). Each one the map names is marked
« lourd : en dernier » and listed in `heavy`: the session runs it last, with the session's other targeted tests,
through the test queue (#448: the whole suite runs once, on main, by Maestro).

Exit 0 (map written, or nothing changed), 2 (not a git repository, or git failed).
JSON: {"base", "cut", "controls": [{"command", "why", "files", "tests" if declared}], "control_problems": [text], "heavy": {path: seconds}, "ranked": [{"path", "hits"}], "files": [{"path", "tests", "code", "docs", "declared", "read_by", "imports_only", "left_out"}], "symbols": [{"name", "tests", "code", "docs", "unreached", "left_out"}], "hooks": [{"key", "via", "tests"}], "writes" (only if any): [{"via", "tests"}], "texts": [{"test", "path", "text"}]}.
The report is in French, like the sessions that read it.
"""
import argparse
import ast
import fnmatch
import json
import os
import posixpath
import re
import subprocess
import sys

MAX_SYMBOLS = 40
MAX_BYTES = 4 * 1024 * 1024
SHOWN = 15
FEW = 8  # tests left out of the list are named up to this many, counted beyond (RM-844)
RANKED = 10
MIN_LEN = 3

KEYWORDS = {
    "and", "any", "as", "async", "await", "break", "case", "catch", "class", "const", "continue",
    "def", "default", "defer", "del", "do", "elif", "else", "enum", "export", "extends", "extension",
    "false", "final", "for", "from", "func", "function", "get", "guard", "if", "import", "in", "init",
    "interface", "is", "let", "new", "nil", "none", "not", "null", "or", "override", "pass", "private",
    "protocol", "public", "return", "self", "set", "static", "struct", "super", "switch", "this",
    "throw", "throws", "true", "try", "type", "typealias", "undefined", "var", "void", "where",
    "while", "with", "yield", "string", "number", "boolean", "object", "true", "false",
}

DECLARATIONS = [
    # TS, JS, Swift, Python, Kotlin…: a keyword followed by the declared name.
    re.compile(r"\b(?:function|class|interface|type|enum|const|let|var|def|func|fun|fn|struct|trait|protocol|actor|typealias|extension)\s+([A-Za-z_]\w*)"),
    # An object key or a typed field: `  text3: '#94918A',` (start of line only).
    re.compile(r"^\s*([A-Za-z_]\w*)\??\s*:(?!:)"),
    # Python top-level assignment: `NAME = …`.
    re.compile(r"^([A-Za-z_]\w*)\s*=[^=]"),
]
SWIFT_CASE = re.compile(r"^\s*(?:indirect\s+)?case\s+(.+)$")

# Files whose changed lines are prose, markup, style or data, not declarations: read as code, their
# words (« Objectif : », `status:`, `color:`) took the place of the real symbols under the cap (#310).
NOT_CODE_EXT = (".json", ".yaml", ".yml", ".toml", ".csv", ".tsv", ".html", ".htm", ".css", ".scss",
                ".svg", ".xml", ".plist", ".lock", ".ini", ".cfg", ".env", ".strings")
# A file name that many files share: it is looked for by its folder (`a/index`), not its name alone.
GENERIC_STEMS = {"index", "main", "utils", "util", "helpers", "mod", "__init__", "types", "constants",
                 "config", "app", "readme", "package", "setup", "test", "tests"}
# The ones a folder import stands for (`from '../src/a'` loads `src/a/index.ts`).
FOLDER_STEMS = {"index", "__init__", "mod"}
JS_EXT = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts")


class GitError(Exception):
    pass


def run_git(repo, *args, env=None):
    try:
        out = subprocess.run(["git", "-C", repo, *args], capture_output=True, check=False, env=env)
    except OSError as e:
        raise GitError(str(e))
    if out.returncode != 0:
        raise GitError(out.stderr.decode("utf-8", "replace").strip())
    return out.stdout.decode("utf-8", "replace")


def split_z(text):
    return [p for p in text.split("\0") if p]


def changed_files(repo, base="HEAD"):
    """Files changed against base (tracked, staged or not, deleted included) plus untracked ones."""
    tracked = split_z(run_git(repo, "diff", "--name-only", "-z", base))
    untracked = split_z(run_git(repo, "ls-files", "--others", "--exclude-standard", "-z"))
    seen = []
    for p in tracked + untracked:
        if p not in seen:
            seen.append(p)
    return seen


def names_on_line(text):
    found = []
    m = SWIFT_CASE.match(text)
    if m:
        for part in top_level_parts(m.group(1)):
            n = re.match(r"\s*(?:let\s+|var\s+)?\.?([A-Za-z_]\w*)", part)
            if n:
                found.append(n.group(1))
        return found
    for rx in DECLARATIONS:
        found.extend(rx.findall(text))
    return found


def top_level_parts(body):
    """`a, .b(let c, let d), .e` split on the commas outside parentheses; stops at the case's `:`."""
    parts, depth, cur = [], 0, ""
    for ch in body:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        elif depth == 0 and ch == ",":
            parts.append(cur)
            cur = ""
            continue
        elif depth == 0 and ch == ":":
            break
        cur += ch
    parts.append(cur)
    return parts


def is_code(path):
    return not is_doc(path) and not path.lower().endswith(NOT_CODE_EXT)


def keep(name):
    return len(name) >= MIN_LEN and name.lower() not in KEYWORDS and not name.isdigit()


# A line that opens a declaration at column 0 (what an indented line belongs to); closers, comments,
# decorators and string delimiters at column 0 are not owners.
NOT_OWNER_START = ("}", ")", "]", "//", "#", "/*", "*", "@", '"""', "\'\'\'", "`")
MODIFIERS = (r"(?:(?:export|default|declare|abstract|public|private|protected|internal|fileprivate|static|async|"
             r"open|final|override|suspend|inline|unsafe|extern|data|sealed|pub(?:\([^)]*\))?)\s+)*")
OWNER_FUNCTION = re.compile(r"^" + MODIFIERS + r"(?:function\*?|def|func|fun|fn)\s*\*?\s*([A-Za-z_$][\w$]*)")
OWNER_ARROW = re.compile(r"^(?:export\s+)?(?:default\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*"
                         r"(?:async\s+)?(?:\(|function\b|[A-Za-z_$][\w$]*\s*=>)")
OWNER_OBJECT = re.compile(r"^(?:(?:export\s+)?(?:default\s+)?(?:const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*"
                          r"(?:Object\.freeze\(\s*)?[{\[]")
OWNER_TYPE = re.compile(r"^" + MODIFIERS + r"(?:class|interface|type|enum|struct|protocol|extension|actor|trait|object)\s+"
                        r"(?:class\s+)?([A-Za-z_$][\w$]*)")
MEMBER_METHOD = re.compile(r"^\s*(?:(?:public|private|protected|internal|static|async|override|readonly|abstract|final|"
                           r"open|get|set|export)\s+)*([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(")
GIANT_OWNER = 400


def indent_of(line):
    return len(line) - len(line.lstrip())


def is_anchor(line):
    return bool(line.strip()) and not line[0].isspace() and not line.startswith(NOT_OWNER_START)


def member_names(line):
    return names_on_line(line) + MEMBER_METHOD.findall(line)


def owner_names(lines, i):
    """The module-level names a changed line stands for (#668): its own declarations when it starts at column 0;
    otherwise the declaration at column 0 that contains it: a function gives its name (locals and parameters
    do not count), a constant object its name and the keys of the line, a type its name and the member
    that holds the line. A giant owner (over GIANT_OWNER lines) does not give its own name."""
    line = lines[i] if 0 <= i < len(lines) else ""
    if not line.strip():
        return []
    if not line[0].isspace():
        return names_on_line(line)
    j = i - 1
    while j >= 0 and not is_anchor(lines[j]):
        j -= 1
    if j < 0:
        return []
    head = lines[j]
    end = j + 1
    while end < len(lines) and not is_anchor(lines[end]):
        end += 1
    giant = end - j > GIANT_OWNER
    m = OWNER_FUNCTION.match(head) or OWNER_ARROW.match(head)
    if m:
        return [] if giant else [m.group(1)]
    m = OWNER_OBJECT.match(head)
    if m:
        return ([] if giant else [m.group(1)]) + DECLARATIONS[1].findall(line)
    m = OWNER_TYPE.match(head)
    if not m:
        return []
    own = [] if giant else [m.group(1)]
    k = j + 1
    while k < len(lines) and not lines[k].strip():
        k += 1
    if k >= len(lines):
        return own
    member = indent_of(lines[k])
    if indent_of(line) == member:
        return own + member_names(line)
    if indent_of(line) > member:
        for q in range(i - 1, j, -1):
            if lines[q].strip() and indent_of(lines[q]) == member and not lines[q].lstrip().startswith(NOT_OWNER_START):
                return own + member_names(lines[q])[:1]
    return own


TRIPLE = re.compile(r'"""|\'\'\'')


def code_lines(path, text):
    """The lines of a file, those inside a Python triple-quoted string blanked: a docstring line at column 0
    (`JSON: {…}`) is neither a declaration nor an owner (#668, the docstring of this very file)."""
    lines = text.split("\n")
    if not path.endswith(".py"):
        return lines
    out, quote = [], None
    for line in lines:
        inside = quote is not None
        for m in TRIPLE.finditer(line):
            if quote is None:
                quote = m.group(0)
            elif m.group(0) == quote:
                quote = None
        out.append("" if inside else line)
    return out


HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")


def changed_line_names(repo, base, path):
    """Names of a modified file, hunk by hunk (removed lines read in the old file, added lines in the new one)."""
    try:
        old = code_lines(path, run_git(repo, "show", "%s:%s" % (base, path)))
    except GitError:
        old = []
    new = code_lines(path, read_text(os.path.join(repo, path)) or "")
    found = []
    for row in run_git(repo, "diff", "-U0", "--no-ext-diff", base, "--", path).splitlines():
        m = HUNK.match(row)
        if not m:
            continue
        a, b, c, d = int(m.group(1)), int(m.group(2) or 1), int(m.group(3)), int(m.group(4) or 1)
        for n in range(a, a + b):
            found += owner_names(old, n - 1)
        for n in range(c, c + d):
            found += owner_names(new, n - 1)
    return found


def changed_symbols(repo, base, files):
    """Module-level names of the changed code files (never a test file's): a modified file's hunks first,
    then each new or untracked file whole. Returns (every name found, uncut; {modified path: its names};
    {name: the changed files it comes from})."""
    files = [f for f in files if is_code(f) and not is_test(f)]
    names, per_file, origins = [], {}, {}
    if not files:
        return names, per_file, origins
    # A modified file first: its callers already exist. A new file's declarations come after,
    # so that they do not fill the cap (the new impact.py did, on the diff of #305).
    added = set(split_z(run_git(repo, "diff", "--name-only", "--diff-filter=A", "-z", base, "--", *files)))
    tracked = set(split_z(run_git(repo, "ls-files", "-z", "--", *files)))
    modified = [f for f in files if f in tracked and f not in added]
    fresh = [f for f in files if f not in modified]
    for f in modified + fresh:
        if f in modified:
            found = changed_line_names(repo, base, f)
        else:
            lines = code_lines(f, read_text(os.path.join(repo, f)) or "")
            found = [n for i in range(len(lines)) for n in owner_names(lines, i)]
        mine = []
        for n in found:
            if keep(n) and n not in mine:
                mine.append(n)
        if f in modified and mine:
            per_file[f] = mine
        for n in mine:
            origins.setdefault(n, []).append(f)
            if n not in names:
                names.append(n)
    return names, per_file, origins


def read_text(path):
    try:
        if os.path.getsize(path) > MAX_BYTES:
            return None
        with open(path, "rb") as f:
            data = f.read()
    except OSError:
        return None
    if b"\0" in data:
        return None
    return data.decode("utf-8", "replace")


def corpus(repo):
    """Every tracked or untracked text file of the repository: {path: text}."""
    paths = split_z(run_git(repo, "ls-files", "-z", "--cached", "--others", "--exclude-standard"))
    texts = {}
    for p in paths:
        t = read_text(os.path.join(repo, p))
        if t is not None:
            texts[p] = t
    return texts


def is_test(path):
    """A real test file, by its name (`*.test.*`, `*.spec.*`, `test_*`, `*_test.*`, `*_spec.*`, `*Test(s).*`) or
    under `__tests__/`; a helper or a case file under `tests/` is code to re-read, not a test (#668)."""
    parts = path.split("/")
    base = parts[-1]
    return ("__tests__" in parts[:-1] or base.startswith("test_") or ".test." in base or ".spec." in base
            or re.search(r"Tests?\.\w+$", base) is not None or re.search(r"_(?:test|spec)\.\w+$", base) is not None)


# A case call (`it(`, `test.each`…`), not a method of something else (`/x/.test(s)`).
CASE_CALL = re.compile(r"(?<![\w$.`])(?:test|it|describe|bench)(?:\.\w+)*(?:\(|<[^\n]*>\(|(?<=\.each)`)")


def has_case(path, text):
    """Is there something to run in this test file? Data never; a JS file that is only under `__tests__/`
    needs a case."""
    low = path.lower()
    if low.endswith(NOT_CODE_EXT + (".snap",)):
        return False
    base = low.rsplit("/", 1)[-1]
    if "__tests__" in path.split("/")[:-1] and low.endswith(JS_EXT) and ".test." not in base and ".spec." not in base:
        return CASE_CALL.search(text) is not None
    return True


PROSE_EXT = (".md", ".markdown", ".txt")


def is_doc(path):
    return path.startswith("docs/") or path.lower().endswith(PROSE_EXT)


def sort_hits(paths):
    hits = sorted(set(paths))
    return {
        "tests": [p for p in hits if is_test(p) and not is_doc(p)],
        "code": [p for p in hits if not is_test(p) and not is_doc(p)],
        "docs": sum(1 for p in hits if is_doc(p)),
    }


LOADS = re.compile(r"""(?:from|import|require\(|import\()(?=\s*['"]([^'"\n]*)['"])""")
PY_LOADS = re.compile(r"^[^\S\n]*(?:from|import)(?=\s+(\S+))", re.M)
# `export * from './a'`, `export { x, type y } from './a'`: a file that hands on another one's names (RM-844).
RELAY = re.compile(r"""\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{([^}]*)\})\s*from\s*['"]([^'"\n]+)['"]""")
RELAY_LEVELS = 2
GENERIC_NAME = re.compile(r"/(?:%s)" % "|".join(sorted(GENERIC_STEMS, key=len, reverse=True)), re.I)


def leads_to(source, spec, path):
    """Does the import `spec` written in `source` load the JS/TS file `path`? A relative one is resolved; an alias
    (`@/a/lire`) is compared without its first part."""
    target = os.path.splitext(path)[0]
    targets = {target, os.path.dirname(path)} if os.path.basename(target) in FOLDER_STEMS else {target}
    if spec.startswith("."):
        full = posixpath.normpath(posixpath.join(posixpath.dirname(source), spec))
        return full in targets or (full.endswith(JS_EXT) and os.path.splitext(full)[0] in targets)
    tail = "/" + spec.split("/", 1)[-1]
    return "/" in spec and any(("/" + t).endswith(tail) for t in targets)


class NameIndex:
    """What `citers` looks for, gathered in one read of the corpus (RM-844): a hundred changed files used to read
    it a hundred times (1.8 s each on 7,700 files). Same answer as scanning every text for every name: the text
    just before each known extension or generic stem, wide enough for the longest `folder/name`, holds every place
    where a file name can be; a name it cannot hold (no extension, one no file has) is scanned for."""

    def __init__(self, texts):
        self.texts = texts
        self.known = {os.path.splitext(p)[1] for p in texts} - {""}
        self.width = max((len(p) for p in texts), default=0)
        exts = sorted((re.escape(e[1:]) for e in self.known), key=len, reverse=True)
        rx = re.compile(r"\.(?:%s)" % "|".join(exts)) if exts else None
        self.names, self.generic, self.loads, self.py_loads, self.cache = {}, {}, {}, {}, {}
        self.relays = []
        for p, t in texts.items():
            self.names[p] = self.windows(rx, t) if rx else ""
            self.generic[p] = self.windows(GENERIC_NAME, t)
            for spec in set(LOADS.findall(t)):
                self.loads.setdefault(spec, []).append(p)
            for token in set(PY_LOADS.findall(t)):
                self.py_loads.setdefault(token, []).append(p)
            if p.endswith(JS_EXT) and not is_test(p):
                for names, spec in RELAY.findall(t):
                    self.relays.append((p, spec, {n.split()[-1] for n in re.split(r",", re.sub(r"\s+as\s+[\w$]+", "", names))
                                                  if n.strip()}))

    def windows(self, rx, text):
        return "\n".join({text[max(0, m.start() - self.width):m.end()] for m in rx.finditer(text)})

    def named(self, needle, generic=False):
        """The files whose text holds `needle`."""
        held = len(needle) <= self.width and "\n" not in needle
        if generic and held:
            where = self.generic
        elif held and os.path.splitext(needle)[1] in self.known:
            where = self.names
        else:
            where = self.texts
        return {p for p, t in where.items() if needle in t}

    def relays_of(self, path, name):
        """The files a test may import `name` of `path` from without loading `path` by its name: the ones that
        re-export it (`export *`, or by name), RELAY_LEVELS deep (`projectSettings` of `lecture.ts`, handed on by
        `parse.ts`: the map of PR 367 missed the test that broke `main`)."""
        found, level = [], [path]
        for _ in range(RELAY_LEVELS):
            level = [p for p, spec, names in self.relays
                     if (not names or name in names) and any(leads_to(p, spec, f) for f in level)
                     and p != path and p not in found]
            found += dict.fromkeys(level)
        return found

    @staticmethod
    def matching(loads, literal, pattern):
        rx = re.compile(pattern)
        return {p for spec, paths in loads.items() if literal in spec and rx.match(spec) for p in paths}


def citers(path, texts, index=None):
    """[(path, by_name)] of the files that name `path`: its file name (by_name), or an import of it (JS/TS with
    a `/` before the stem, Python by module); a generic name (`index.ts`) only with its folder (`a/index`, or
    `from '../a'`). A prose doc (`.md`, `.txt`) is only looked for as `folder/name`, never by its bare name
    (`CLAUDE.md`, `spec.md` are words of hundreds of tests, #668): a root doc has no needle."""
    index = index or NameIndex(texts)
    if path in index.cache:
        return index.cache[path]
    base = os.path.basename(path)
    stem = os.path.splitext(base)[0]
    parent = os.path.basename(os.path.dirname(path))
    q = re.escape(stem)
    loaded = set()
    if path.lower().endswith(PROSE_EXT):
        named = index.named("%s/%s" % (parent, base)) if parent else set()
    elif stem.lower() in GENERIC_STEMS and parent:
        named = index.named("%s/%s" % (parent, stem), generic=True)
        if stem in FOLDER_STEMS:
            loaded = index.matching(index.loads, "/" + parent, r".*/%s\Z" % re.escape(parent))
    else:
        named = index.named(base)
        loaded = (index.matching(index.loads, "/" + stem, r".*/%s(?:\.\w+)?\Z" % q)
                  | index.matching(index.py_loads, stem, r"(?:[\w.]*\.)?%s(?:[.,]|\Z)" % q))
    index.cache[path] = [(p, p in named) for p in texts if p != path and (p in named or p in loaded)]
    return index.cache[path]


def users(names, texts):
    """{name: [paths]} in a single pass over the corpus."""
    out = {n: [] for n in names}
    if not names:
        return out
    rx = re.compile(r"\b(%s)\b" % "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)))
    for p, t in texts.items():
        for n in set(rx.findall(t)):
            out[n].append(p)
    return out


def project_rules(repo, texts=None):
    """The `impact` rules of `.claude/roadmap.json`: [(globs, tests, why)]; a missing file or a malformed rule is
    skipped, never an error (the map must still come out). A test written as a pattern stands for the test files it
    matches; `contient` (a text, or several) keeps those that hold one of them (RM-844: the tests that mount the
    panel, `$.ui.mount(`, name nothing of what draws it)."""
    try:
        with open(os.path.join(repo, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return []
    rules = cfg.get("impact") if isinstance(cfg, dict) else None
    texts = texts or {}
    out = []
    for r in rules if isinstance(rules, list) else []:
        if not isinstance(r, dict):
            continue
        globs, tests, held = r.get("fichiers"), r.get("tests"), r.get("contient")
        held = [held] if isinstance(held, str) else held
        if not (isinstance(globs, list) and isinstance(tests, list)):
            continue
        if held is not None and not (isinstance(held, list) and held and all(isinstance(h, str) and h for h in held)):
            continue
        globs = [g for g in globs if isinstance(g, str) and g]
        found = []
        for t in tests:
            if isinstance(t, str) and re.search(r"[*?\[]", t):
                found += [p for p in sorted(texts) if is_test(p) and not is_doc(p) and fnmatch.fnmatchcase(p, t)]
            elif isinstance(t, str) and t:
                found.append(t)
        if held:
            found = [t for t in found if any(h in texts.get(t, "") for h in held)]
        if globs and found:
            out.append((globs, found, r.get("pourquoi") if isinstance(r.get("pourquoi"), str) else ""))
    return out


def heavy_tests(repo):
    """The heavy test files of `.claude/roadmap.json` (`lourds.tests`): {path: seconds}; a missing file
    or a malformed key gives none, never an error."""
    try:
        with open(os.path.join(repo, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return {}
    heavy = cfg.get("lourds") if isinstance(cfg, dict) else None
    tests = heavy.get("tests") if isinstance(heavy, dict) else None
    if not isinstance(tests, dict):
        return {}
    return {p: s for p, s in tests.items()
            if isinstance(p, str) and p and isinstance(s, (int, float)) and not isinstance(s, bool)}


def declared_tests(path, rules):
    """The tests a project rule attaches to `path`, in rule order, without repeats."""
    found = []
    for globs, tests, _ in rules:
        if any(fnmatch.fnmatchcase(path, g) for g in globs):
            found += [t for t in tests if t not in found]
    return found


def project_controls(repo):
    """The `controles` of `.claude/roadmap.json` (RM-623): ([{"command", "globs" (list, or None: always), "why",
    "tests" only when declared (RM-844)}], problems). A malformed `tests` is named and dropped, the control kept.
    A missing or unreadable file, or no key, gives none; a malformed entry is skipped but named in
    `problems` (in French): a control that vanishes without a word is the very defect this fixes."""
    try:
        with open(os.path.join(repo, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return [], []
    if not isinstance(cfg, dict) or "controles" not in cfg:
        return [], []
    entries = cfg["controles"]
    if not isinstance(entries, list):
        return [], ["`controles` n'est pas une liste"]
    controls, problems = [], []
    for rank, raw in enumerate(entries, 1):
        entry = {"commande": raw} if isinstance(raw, str) else raw
        if not isinstance(entry, dict):
            problems.append("contrôle %d : ni un objet ni une commande" % rank)
            continue
        command, globs = entry.get("commande"), entry.get("fichiers")
        if not (isinstance(command, str) and command.strip()):
            problems.append("contrôle %d : `commande` absente, vide ou pas un texte" % rank)
            continue
        if globs is not None and not (isinstance(globs, list) and globs
                                      and all(isinstance(g, str) and g for g in globs)):
            problems.append("contrôle %d (`%s`) : `fichiers` n'est pas une liste de motifs non vides"
                            % (rank, command))
            continue
        why = entry.get("pourquoi")
        control = {"command": command, "globs": globs, "why": why if isinstance(why, str) else ""}
        tests = entry.get("tests")
        if isinstance(tests, list) and tests and all(isinstance(t, str) and t.lstrip("!") for t in tests):
            control["tests"] = tests
        elif tests is not None:
            problems.append("contrôle %d (`%s`) : `tests` n'est pas une liste de motifs non vides" % (rank, command))
        controls.append(control)
    return controls, problems


def matching_controls(files, controls):
    """[{"command", "why", "files", "tests" if declared}] of the controls the changed files call for (all of them
    when `globs` is None);
    no changed file, no control. A command declared twice comes out once, its files merged."""
    found = {}
    for c in controls:
        hit = [f for f in files
               if c["globs"] is None or any(fnmatch.fnmatchcase(f, g) for g in c["globs"])]
        if not hit:
            continue
        e = found.setdefault(c["command"], {"command": c["command"], "why": c["why"], "files": []})
        e["why"] = e["why"] or c["why"]
        e["files"] += [f for f in hit if f not in e["files"]]
        if "tests" in c:
            e["tests"] = e.get("tests", []) + [t for t in c["tests"] if t not in e.get("tests", [])]
    return list(found.values())


MAX_CANDIDATES = 32
MAX_DEPTH = 24
# An unknown part of a built path (a parameter, `self.d`): `*` inside the path, but a path that ends on it names a
# whole folder (`os.path.join(ROOT, "hooks", name)` in a helper), so it names nothing.
UNKNOWN = "\x00"
PATH_FUNCS = ("dirname", "abspath", "realpath", "normpath")


def import_map(tree, folder, texts):
    """{alias: (module path, original name)} for `from M import NAME`, where `M.py` sits in `folder` of `texts`."""
    found = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module and "." not in node.module:
            mod = posixpath.join(folder, node.module + ".py")
            if mod in texts:
                for a in node.names:
                    found[a.asname or a.name] = (mod, a.name)
    return found


def module_env(path, texts, cache):
    """(assignments, loop strings, imports) of one Python module: every `NAME = expr` of any scope, every
    `for NAME in ["a", "b"]` (comprehensions too), every `from neighbour import NAME`; None if it does not parse."""
    if path in cache:
        return cache[path]
    cache[path] = None
    try:
        tree = ast.parse(texts[path])
    except (SyntaxError, ValueError):
        return None
    assigns = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for t in node.targets:
                if isinstance(t, ast.Name):
                    assigns.setdefault(t.id, []).append(node.value)
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            assigns.setdefault(node.target.id, []).append(node.value)

    def strings(it):
        if isinstance(it, ast.Name):
            for v in assigns.get(it.id, []):
                got = strings(v) if not isinstance(v, ast.Name) else None
                if got:
                    return got
            return None
        if isinstance(it, (ast.List, ast.Tuple)) and it.elts and all(
                isinstance(x, ast.Constant) and isinstance(x.value, str) for x in it.elts):
            return [x.value for x in it.elts]
        return None

    loops = {}
    for node in ast.walk(tree):
        if isinstance(node, (ast.For, ast.comprehension)) and isinstance(node.target, ast.Name):
            got = strings(node.iter)
            if got:
                loops.setdefault(node.target.id, []).extend(got)
    cache[path] = (tree, assigns, loops, import_map(tree, posixpath.dirname(path), texts))
    return cache[path]


def is_os_path(node, names):
    """`os.path.X` or `path.X` with X in `names`."""
    if not isinstance(node, ast.Attribute) or node.attr not in names:
        return False
    v = node.value
    return (isinstance(v, ast.Attribute) and v.attr == "path") or (isinstance(v, ast.Name) and v.id == "path")


def eval_path(node, mod, texts, cache, depth=0, seen=()):
    """The values of a path expression of module `mod`: a list of ("abs", repo-relative path, glob chars allowed),
    ("lit", piece) or None (unknown), 32 at most."""
    env = module_env(mod, texts, cache)
    if env is None or depth > MAX_DEPTH:
        return [None]
    _, assigns, loops, imports = env
    if isinstance(node, ast.Constant):
        return [("lit", node.value)] if isinstance(node.value, str) else [None]
    if isinstance(node, ast.Name):
        if node.id == "__file__":
            return [("abs", mod)]
        out = [("lit", v) for v in loops.get(node.id, [])]
        key = (mod, node.id)
        if key in seen:
            return [None]
        for v in assigns.get(node.id, []):
            out += eval_path(v, mod, texts, cache, depth + 1, seen + (key,))
        if node.id not in assigns and node.id in imports and len(seen) < 3:
            src, name = imports[node.id]
            out += eval_path(ast.Name(id=name), src, texts, cache, depth + 1, seen + (key,))
        return (out or [None])[:MAX_CANDIDATES]
    if isinstance(node, ast.Call):
        f = node.func
        if is_os_path(f, PATH_FUNCS) and node.args:
            out = []
            for v in eval_path(node.args[0], mod, texts, cache, depth + 1, seen):
                if v is None or v[0] != "abs":
                    out.append(None)
                elif f.attr == "dirname":
                    out.append(("abs", posixpath.dirname(v[1])))
                else:
                    out.append(("abs", posixpath.normpath(v[1]) if v[1] else ""))
            return out[:MAX_CANDIDATES]
        if is_os_path(f, ("join",)) and node.args:
            combos = eval_path(node.args[0], mod, texts, cache, depth + 1, seen)
            combos = [c[1] if c and c[0] == "abs" else None for c in combos]
            for arg in node.args[1:]:
                vals = eval_path(arg, mod, texts, cache, depth + 1, seen)
                parts = [v[1] if v and v[0] == "lit" else UNKNOWN for v in vals]
                combos = [None if c is None else posixpath.join(c, x) for c in combos for x in parts][:MAX_CANDIDATES]
            return [("abs", c) if c is not None else None for c in combos][:MAX_CANDIDATES]
        if isinstance(f, ast.Attribute) and f.attr == "glob" and isinstance(f.value, ast.Name) \
                and f.value.id == "glob" and node.args:
            return eval_path(node.args[0], mod, texts, cache, depth + 1, seen)
    return [None]


def path_readers(texts):
    """{test path: [repo-relative patterns]} for every Python test that builds a path with `os.path.join` (#768).
    A pattern is anchored on `__file__`; a temporary folder, `..` out of the repository, the repository root
    itself or a path that ends on an unknown name gives none."""
    readers = {}
    cache = {}
    for path, text in texts.items():
        if not (path.endswith(".py") and is_test(path) and not is_doc(path) and "path.join" in text):
            continue
        env = module_env(path, texts, cache)
        if env is None:
            continue
        found = []
        for node in ast.walk(env[0]):
            if isinstance(node, ast.Call) and is_os_path(node.func, ("join",)):
                for v in eval_path(node, path, texts, cache):
                    if v is None or v[0] != "abs":
                        continue
                    pat = posixpath.normpath(v[1]) if v[1] else ""
                    if pat.endswith(UNKNOWN):
                        continue
                    pat = pat.replace(UNKNOWN, "*")
                    if (not pat or pat == "." or pat.startswith("..") or pat.startswith("/")
                            or not re.sub(r"[*?\[\]/]", "", pat) or pat in found):
                        continue
                    found.append(pat)
        if found:
            readers[path] = found
    return readers


def read_by(path, readers):
    """The tests with a built path that matches `path` (a pattern without glob chars matches only that path)."""
    return sorted(t for t, pats in readers.items()
                  if t != path and any(fnmatch.fnmatchcase(path, p) for p in pats))


def file_entry(path, texts, rules, symbols=(), readers=None, index=None, engine=False):
    """The tests, code and docs that cite `path`. For a modified file with changed `symbols`, an importer that
    neither cites the file by name, nor is declared, nor names one of the symbols is left out of `tests` and
    counted in `imports_only` (#668): the whole suite replays it on main (#448). A test that reads the file by a
    built path (`read_by`, #768) is kept like a declared one."""
    hits = citers(path, texts, index)
    declared = declared_tests(path, rules)
    read = read_by(path, readers or {})
    left_out = []
    if engine and sum(1 for p, _ in hits if is_test(p) and not is_doc(p)) <= MANY_IMPORTERS:
        symbols = ()
    if symbols:
        word = re.compile(r"\b(?:%s)\b" % "|".join(re.escape(n) for n in sorted(symbols, key=len, reverse=True)))
        kept = []
        for p, named in hits:
            if named or is_doc(p) or not is_test(p) or p in declared or p in read or word.search(texts[p]):
                kept.append((p, named))
            else:
                left_out.append(p)
        hits = kept
    e = sort_hits([p for p, _ in hits])
    extra = set(declared) | set(read) | ({path} if is_test(path) and not is_doc(path) else set())
    e["tests"] = sorted(set(e["tests"]) | extra)
    return dict(path=path, declared=declared, read_by=read, imports_only=len(left_out), left_out=left_out[:FEW + 1], **e)


# Languages where a name of another file is only reachable by importing that file (or reading it by name).
IMPORT_SCOPED_EXT = (".py",) + JS_EXT


def symbol_entry(name, paths, origins, texts, reach, index=None):
    """What names a changed symbol. When every file it comes from is import-scoped (Python, JS/TS), a test that
    neither imports nor names one of those files cannot reach it: left out of `tests`, counted in `unreached`
    (#668: `block`, a function of impact.py, named 57 tests that never load it). Loading a file that re-exports the
    symbol counts as loading its own (RM-844). Swift, Kotlin… are kept whole."""
    e = sort_hits(paths)
    e["unreached"], e["left_out"] = 0, []
    src = origins.get(name) or []
    if src and all(f.endswith(IMPORT_SCOPED_EXT) for f in src):
        ok = set()
        for f in src + [g for f in src for g in index.relays_of(f, name)]:
            if f not in reach:
                reach[f] = {p for p, _ in citers(f, texts, index)}
            ok |= reach[f]
        kept = [t for t in e["tests"] if t in ok]
        left_out = [t for t in e["tests"] if t not in ok]
        e["unreached"], e["left_out"] = len(left_out), left_out[:FEW + 1]
        e["tests"] = kept
    return dict(name=name, **e)


# #762, F215 : a sentence a test cites word for word (`toContain('…')`). Shorter, or without a space, it is a word or
# an identifier, already covered by the symbols: left out, so that #668's noise does not come back.
MIN_TEXT = 24
# Every string is read, short ones too, so that the quotes of a line pair up (PR 477: `'control' } …).toBe('` was read
# as a sentence, and the real one after it skipped); a template with `${…}` is passed over whole.
TEST_LITERAL = re.compile(r"""'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)`|`(?:[^`\\]|\\.)*`""")


def removed_lines(repo, base, path):
    """The lines a modified (or deleted) file lost against base, joined."""
    out = []
    for row in run_git(repo, "diff", "-U0", "--no-ext-diff", base, "--", path).splitlines():
        if row.startswith("-") and not row.startswith("---"):
            out.append(row[1:])
    return "\n".join(out)


# F417: two links a name does not give, both read in the changed lines of a JS/TS file.
# A line that calls the engine, or hands it on (`$`), changes what the file costs: a test that imports it may count those
# calls without naming any function (`budget-fond.test.tsx`, main red after PR 554). Its importers are then all kept,
# unless so many tests import it (parse.ts) that the map would name the whole suite.
ENGINE_LINE = re.compile(r"\$\.\w+\.\w+\(|\(\s*\$\s*[,)]")
MANY_IMPORTERS = 25
# A removed engine write: a test that fakes it and reads what was written no longer sees anything
# (`centre-controle-volet-cloud.test.tsx`, main red after PR 546).
REMOVED_WRITE = "$.fs.write("
FAKED_WRITE = re.compile(r"""\bon\(\s*['"]fs\.write['"]""")


def engine_changes(repo, base, files):
    """({changed JS/TS files whose changed lines touch the engine}, {those whose removed lines write})."""
    touched, writes = set(), set()
    for f in files:
        if not f.endswith(JS_EXT) or is_test(f):
            continue
        rows = [r for r in run_git(repo, "diff", "-U0", "--no-ext-diff", base, "--", f).splitlines()
                if r[:1] in ("+", "-") and not r.startswith(("+++", "---"))]
        if any(ENGINE_LINE.search(r[1:]) for r in rows):
            touched.add(f)
        if any(r.startswith("-") and REMOVED_WRITE in r for r in rows):
            writes.add(f)
    return touched, writes


def cited_texts(repo, base, files, texts):
    """[{test, path, text}] (#762, F215): a test that cites word for word a sentence the change removed from a file
    (`roadmap-lecture-lancement.test.tsx` and the old line of the fixed rules in `parse.ts`, found by a grep alone).
    Only a sentence that no non-test file still holds: a text kept or moved elsewhere breaks nothing."""
    gone = {}
    for f in files:
        if is_test(f):
            continue
        lost = removed_lines(repo, base, f)
        if lost:
            gone[f] = lost
    if not gone:
        return []
    kept = "\n".join(t for p, t in texts.items() if not is_test(p) and (not is_doc(p) or p in gone))
    found = []
    for p in sorted(texts):
        if not is_test(p) or is_doc(p):
            continue
        seen = set()
        for m in TEST_LITERAL.finditer(texts[p]):
            lit = next((g for g in m.groups() if g is not None), "")
            if len(lit) < MIN_TEXT or " " not in lit.strip():
                continue
            for f, lost in gone.items():
                if f not in seen and lit in lost and lit not in kept:
                    seen.add(f)
                    found.append(dict(test=p, path=f, text=lit))
    return found


# #762, F218 and F219: a tool hook (`on('tool.call', { tool: X }, …)`) is reached by every test that fires that tool,
# without naming the file nor the function it runs. Hooks without a tool filter (`turn.start`, `prompt.submit`) are
# reached by nearly every test: left to the whole suite.
HOOK_TOOL = re.compile(r"""^(\s*)on\(\s*['"]tool\.call['"]\s*,\s*\{\s*tool:\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))""")


def hook_spans(lines):
    """[(first, last, key)] of the tool hooks of a file, 0-based and inclusive; key is the literal or the constant."""
    spans = []
    for i, line in enumerate(lines):
        m = HOOK_TOOL.match(line)
        if not m:
            continue
        ind = len(m.group(1))
        j = i + 1
        while j < len(lines) and (not lines[j].strip() or indent_of(lines[j]) > ind):
            j += 1
        spans.append((i, min(j, len(lines) - 1), m.group(2) or m.group(3) or m.group(4)))
    return spans


def tool_key(raw, texts, literal):
    """The tool name of a hook: the literal, or the string a constant of that name holds in a code file."""
    if literal:
        return raw
    rx = re.compile(r"\b(?:const|let|var)\s+%s\s*(?::\s*[\w.]+\s*)?=\s*['\"]([^'\"\n]+)['\"]" % re.escape(raw))
    for p, t in texts.items():
        if not is_test(p) and raw in t:
            m = rx.search(t)
            if m:
                return m.group(1)
    return None


def hook_files(texts):
    """{path: (lines, [(first, last, key)])} of the code files that register a tool hook."""
    out = {}
    for p, t in texts.items():
        if is_test(p) or not is_code(p) or "tool.call" not in t:
            continue
        lines = code_lines(p, t)
        spans = hook_spans(lines)
        if spans:
            out[p] = (lines, spans)
    return out


def changed_hooks(repo, base, files):
    """[(path, raw key, literal)] of the tool hooks whose body a modified file's hunks touch (#762, F218: a guard
    added in the AskUserQuestion hook of register.tsx, a function too big to give a symbol)."""
    out = []
    for f in files:
        if is_test(f) or not is_code(f):
            continue
        try:
            old = code_lines(f, run_git(repo, "show", "%s:%s" % (base, f)))
        except GitError:
            old = []
        new = code_lines(f, read_text(os.path.join(repo, f)) or "")
        old_spans, new_spans = hook_spans(old), hook_spans(new)
        if not old_spans and not new_spans:
            continue
        for row in run_git(repo, "diff", "-U0", "--no-ext-diff", base, "--", f).splitlines():
            m = HUNK.match(row)
            if not m:
                continue
            a, b, c, d = int(m.group(1)), int(m.group(2) or 1), int(m.group(3)), int(m.group(4) or 1)
            for spans, lo, n in ((old_spans, a, b), (new_spans, c, d)):
                for first, last, key in spans:
                    if any(first <= k - 1 <= last for k in range(lo, lo + n)) and (f, key) not in [(x, y) for x, y, _ in out]:
                        out.append((f, key, (old if spans is old_spans else new)[first]))
    return [(f, key, bool(re.search(r"tool:\s*['\"]", head))) for f, key, head in out]


IMPORT_BLOCK = re.compile(r"^\s*import\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from", re.M)
PY_IMPORT = re.compile(r"^from\s+\S+\s+import\s+\(?([^)\n]*(?:\n[^)\n]*)*?)\)?$", re.M)


def module_names(lines):
    """The names a file knows at module level: its own column-0 declarations and what it imports by name. A word of a
    hook body outside them is a local (`const said = …` in the Bash hook, PR 301 replayed), not the changed symbol."""
    known = {n for line in lines if line and not line[0].isspace() for n in names_on_line(line)}
    text = "\n".join(lines)
    for m in IMPORT_BLOCK.finditer(text):
        for part in m.group(1).split(","):
            bits = part.replace("type ", " ").split()
            if bits:
                known.add(bits[-1])
    for m in PY_IMPORT.finditer(text):
        known |= {p.split()[-1] for p in m.group(1).split(",") if p.split()}
    return known


def reached_hooks(names, texts, changed=()):
    """[{key, via, tests}] (#762): the tool hooks a change reaches, its own body changed (`via` the file) or calling a
    changed symbol by name (`via` the symbol; F219: `launchRefusal`, called by the start_session hook), and the tests
    that fire that tool (its name quoted, or its constant named)."""
    hooks = {}

    def add(raw, literal, via):
        key = tool_key(raw, texts, literal)
        if key is None:
            return
        h = hooks.setdefault(key, {"key": key, "via": [], "consts": set()})
        if not literal:
            h["consts"].add(raw)
        if via not in h["via"]:
            h["via"].append(via)

    for f, raw, literal in changed:
        add(raw, literal, f)
    if names:
        word = re.compile(r"\b(%s)\b" % "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)))
        for p, (lines, spans) in sorted(hook_files(texts).items()):
            known = module_names(lines)
            for first, last, raw in spans:
                body = "\n".join(lines[first:last + 1])
                for n in dict.fromkeys(word.findall(body)):
                    if n not in known:
                        continue
                    add(raw, bool(re.search(r"tool:\s*['\"]", lines[first])), n)
    out = []
    for h in hooks.values():
        quoted = re.compile(r"""['"`]%s['"`]""" % re.escape(h["key"]))
        named = re.compile(r"\b(?:%s)\b" % "|".join(re.escape(c) for c in h["consts"])) if h["consts"] else None
        tests = sorted(p for p, t in texts.items() if is_test(p) and not is_doc(p)
                       and (quoted.search(t) or (named is not None and named.search(t))))
        out.append(dict(key=h["key"], via=h["via"], tests=tests))
    return out


def impact(repo, base="HEAD", files=None, symbols=None):
    planned = files is not None or symbols is not None
    files = list(files or []) if planned else changed_files(repo, base)
    if planned:
        found, per_file, origins = list(symbols or []), {}, {}
    else:
        found, per_file, origins = changed_symbols(repo, base, files)
    names = found if planned else found[:MAX_SYMBOLS]
    texts = corpus(repo)
    by_name = users(names, texts)
    rules = project_rules(repo, texts)
    readers = path_readers(texts)
    reach, index = {}, NameIndex(texts) if files else None
    engine, writing = (set(), set()) if planned else engine_changes(repo, base, files)
    fakes = [t for t in sorted(texts) if writing and is_test(t) and not is_doc(t) and FAKED_WRITE.search(texts[t])]
    result = {
        "base": None if planned else base,
        "cut": len(found) - len(names),
        "files": [file_entry(f, texts, rules, per_file.get(f, ()), readers, index, f in engine) for f in files],
        "symbols": [symbol_entry(n, by_name.get(n, []), origins, texts, reach, index) for n in names],
        "texts": [] if planned else cited_texts(repo, base, files, texts),
        "hooks": reached_hooks(names, texts, () if planned else changed_hooks(repo, base, files)),
    }
    if fakes:
        result["writes"] = [{"via": sorted(writing), "tests": fakes}]
    drop_caseless(result, texts)
    controls, result["control_problems"] = project_controls(repo)
    result["controls"] = matching_controls(files, controls)
    heavy = heavy_tests(repo)
    named = {t for e in reached(result) for t in e["tests"]}
    result["heavy"] = {p: heavy[p] for p in sorted(named) if p in heavy}
    result["ranked"] = ranked(result)
    return result


def drop_caseless(result, texts):
    """Takes out of every `tests` what has no case to run (the project's declared tests stay); an entry that has a
    `code` list keeps the file there, except the changed file itself."""
    declared = {t for e in result["files"] for t in e["declared"]}

    def runs(t):
        return t in declared or has_case(t, texts.get(t, ""))

    for e in result["files"] + result["symbols"] + result["hooks"] + result.get("writes", []):
        moved = [t for t in e["tests"] if not runs(t)]
        e["tests"] = [t for t in e["tests"] if t not in moved]
        if "code" in e:
            e["code"] = sorted(set(e["code"]) | {t for t in moved if t != e.get("path")})
    result["texts"] = [t for t in result["texts"] if runs(t["test"])]


def reached(result):
    """Every entry that names tests: files, symbols, tool hooks, and each cited text as its own entry (#762)."""
    return (result["files"] + result["symbols"] + result.get("hooks", []) + result.get("writes", [])
            + [{"tests": [t["test"]]} for t in result.get("texts", [])])


def ranked(result):
    """The tests hit by the most changed files, symbols, hooks and texts, most hit first: the ones to read first."""
    count = {}
    for e in reached(result):
        for t in e["tests"]:
            count[t] = count.get(t, 0) + 1
    order = sorted(count.items(), key=lambda kv: (-kv[1], kv[0]))
    return [{"path": p, "hits": n} for p, n in order[:RANKED]]


HEAVY_MARK = " (lourd : en dernier)"
# Writes the « Tests lancés » block from what ran (RM-895).
TESTS_LANCES = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                             "..", "..", "maestro", "scripts", "tests_lances.py"))


def shown_path(p, heavy=()):
    return "`%s`%s" % (p, HEAVY_MARK if p in heavy else "")


def listing(label, paths, cap=None, heavy=()):
    """A list of paths; the tests are never cut (the one forgotten may be the last), the code is."""
    if not paths:
        return []
    cut = paths if cap is None else paths[:cap]
    shown = ", ".join(shown_path(p, heavy) for p in cut)
    more = " … et %d autres" % (len(paths) - len(cut)) if len(cut) < len(paths) else ""
    return ["  - %s (%d) : %s%s" % (label, len(paths), shown, more)]


def few(paths):
    """The tests left out, by name when they are few enough to be read (RM-844)."""
    return " : " + ", ".join("`%s`" % p for p in paths) if len(paths) <= FEW else ""


def block(title, entry, heavy=()):
    lines = [title]
    lines += listing("Tests", entry["tests"], heavy=heavy)
    if entry.get("declared"):
        lines += listing("dont par règle du projet (.claude/roadmap.json, impact)", entry["declared"], heavy=heavy)
    if entry.get("read_by"):
        lines += listing("dont qui lisent le fichier par un chemin bâti (#768)", entry["read_by"], heavy=heavy)
    if entry.get("imports_only"):
        lines.append("  - Importent le fichier sans nommer un symbole changé : %d, rejoués par la suite de main (#448)%s"
                     % (entry["imports_only"], few(entry["left_out"])))
    if entry.get("unreached"):
        lines.append("  - Le nomment sans charger son fichier : %d, écartés (#668)%s"
                     % (entry["unreached"], few(entry["left_out"])))
    lines += listing("Code", entry["code"], SHOWN)
    if entry["docs"]:
        lines.append("  - Docs : %d" % entry["docs"])
    if len(lines) == 1:
        lines.append("  - rien ne le cite")
    return lines


def render(result):
    if not result["files"] and not result["symbols"]:
        return "Carte d'impact : aucun changement (rien dans le diff ni hors suivi)."
    where = "contre %s" % result["base"] if result["base"] else "avant de coder"
    out = ["Carte d'impact (%s) : %d fichier(s), %d symbole(s)." % (where, len(result["files"]), len(result["symbols"]))]
    if result.get("cut"):
        out.append("Plafond de %d atteint : %d symboles non relevés ; nomme ceux qui comptent par `--symbols`."
                   % (MAX_SYMBOLS, result["cut"]))
    heavy = result.get("heavy") or {}
    many = [r for r in result["ranked"] if r["hits"] > 1]
    if many:
        out += ["", "Tests à lire d'abord (touchés par plusieurs changements) :"]
        out += ["- %s (%d)" % (shown_path(r["path"], heavy), r["hits"]) for r in many]
    if result["files"]:
        out += ["", "Fichiers changés, et ce qui les cite :"]
        for f in result["files"]:
            out += block("- `%s`" % f["path"], f, heavy)
    if result["symbols"]:
        out += ["", "Symboles changés, et ce qui les nomme :"]
        for s in result["symbols"]:
            out += block("- `%s`" % s["name"], s, heavy)
    if result.get("hooks"):
        out += ["", "Hooks d'outil atteints, et les tests qui déclenchent leur outil (#762) :"]
        for h in result["hooks"]:
            via = ", ".join("`%s`" % v for v in h["via"])
            out += block("- outil `%s` (par %s)" % (h["key"], via), dict(h, code=[], docs=0), heavy)
    if result.get("writes"):
        out += ["", "Écritures retirées (`$.fs.write`), et les tests qui les simulent : chacun attend peut-être encore "
                "ce qui n'est plus écrit."]
        for w in result["writes"]:
            via = ", ".join("`%s`" % v for v in w["via"])
            out += block("- retirées de %s" % via, dict(w, code=[], docs=0), heavy)
    if result.get("texts"):
        out += ["", "Textes retirés que des tests citent encore (#762) : chacun attend l'ancien texte, à mettre à jour."]
        for t in result["texts"]:
            short = t["text"] if len(t["text"]) <= 90 else t["text"][:87] + "…"
            out.append("- %s cite « %s », retiré de `%s`" % (shown_path(t["test"], heavy), short, t["path"]))
    if heavy:
        out += ["", "Tests lourds (plus d'une minute, .claude/roadmap.json, lourds) : %s. Lance-les en dernier, "
                "avec tes autres tests ciblés, par la file des tests (#448)."
                % ", ".join("`%s` (%d s)" % (p, s) for p, s in heavy.items())]
    controls, problems = result.get("controls") or [], result.get("control_problems") or []
    if controls or problems:
        out += ["", "Contrôles du projet avant « prête » (.claude/roadmap.json, controles) : lance chacun, même pour "
                "une tâche sans code."]
        out += ["- `%s`%s" % (c["command"], " : %s" % c["why"] if c["why"] else "") for c in controls]
        out += ["- déclaration ignorée : %s" % p for p in problems]
    also = " ; chaque contrôle du projet se lance avant « prête »" if controls else ""
    out += ["", "À faire : chaque test nommé se lance (ou se met à jour), chaque fichier de code nommé se relit ; "
            "un symbole changé sans test en reçoit un ; la suite entière ne se lance pas ici, Maestro la rejoue sur main "
            "(#448)%s." % also]
    if result["ranked"]:
        script = 'python3 "%s"' % TESTS_LANCES
        out.append("Lance les tests par `%s lancer -- <commande>`, puis `%s prete --rapport <fichier>` avant « prête » : "
                   "le repli « Tests lancés » s'écrit de ce qui a tourné." % (script, script))
    return "\n".join(out)


def main(argv):
    ap = argparse.ArgumentParser(description="Impact map of a change (#305).")
    ap.add_argument("--repo", default=".")
    ap.add_argument("--base", default="HEAD")
    ap.add_argument("--files", nargs="+")
    ap.add_argument("--symbols", nargs="+")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    repo = os.path.abspath(a.repo)
    try:
        top = run_git(repo, "rev-parse", "--show-toplevel").strip()
        result = impact(top, a.base, a.files, a.symbols)
    except GitError as e:
        print("impact.py : pas un dépôt git, ou git a échoué (%s) : %s" % (repo, e), file=sys.stderr)
        return 2
    if a.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(render(result))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
