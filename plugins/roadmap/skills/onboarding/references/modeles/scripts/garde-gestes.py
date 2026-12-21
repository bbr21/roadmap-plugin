#!/usr/bin/env python3
"""Le garde des gestes irréparables (plugin roadmap, #803) : hook `PreToolUse` sur `Bash`, posé par l'onboarding.

Une liste `deny` ne lit que le début d'une commande : `python3 -c`, `node -e` ou `bash -c` la contournent, et elle
freine le travail normal. Ce garde lit l'effet de la commande et demande l'accord de la personne (`ask`) sur une
courte liste de gestes qu'on ne rattrape pas ; il se tait sur tout le reste, et la permission suit son cours :

- un push forcé (`--force`, `-f`, `--force-with-lease`, `--force-if-includes`, `+ref`), `--mirror`, `--prune` ;
- la suppression de `main` ou `master` sur le dépôt distant (`--delete main`, `:main`) ;
- `git reset --hard`, `git clean -f` (sauf `-n`) ;
- une suppression par `gh api` (`-X DELETE`), `gh repo delete`.

Il lit la commande entière, découpée en morceaux (`;`, `&&`, `||`, `|`, `&`, sauts de ligne, parenthèses), après
les préfixes (`VAR=…`, `sudo`, `env`, `timeout`, `xargs`…) et les options globales de git (`-C`, `-c`,
`--git-dir`, `--work-tree`) ; les substitutions `$(…)` et `` `…` `` ; le texte de `bash -c`, `sh -c` et `eval` ;
le code passé en ligne à un interpréteur (`python3 -c`, `node -e`, `perl -e`, un here-doc), aplati (guillemets,
virgules, crochets ôtés), si bien que `subprocess.run(['git', 'push', '--force'])` se lit `git push --force`.
Les outils de texte (`echo`, `grep`, `cat`…) ne sont pas lus. Une entrée illisible fait demander l'accord.

Limite : il protège de l'accident, pas de la malveillance. Un script écrit puis lancé (`python3 x.py`) ou une
commande calculée (`base64`, nom dans une variable) passe : ce n'est pas un bac à sable.
"""

import json
import os
import re
import shlex
import sys

PROTEGEES = {p + b for p in ("", "heads/", "refs/heads/") for b in ("main", "master")}
INTERPRETE = re.compile(r"^(python[0-9.]*|pypy[0-9.]*|node|nodejs|perl|ruby|bun|deno)$")
SHELLS = {"bash", "sh", "zsh", "dash", "ksh"}
OPTIONS_CODE = {"-c", "-e", "-E", "--eval", "-p", "--print"}
PREFIXES = {"sudo", "doas", "env", "nohup", "nice", "ionice", "time", "command", "exec", "builtin", "stdbuf",
            "timeout", "xargs", "!", "{", "then", "do", "else", "elif", "if", "while", "until"}
PREFIXE_VALEUR = {  # les options suivies d'une valeur, par préfixe : `sudo -n` n'en a pas, `nice -n 5` si
    "sudo": {"-u", "-g", "-h", "-p", "-C", "-D", "-R", "-T", "-U", "--user", "--group", "--host", "--prompt",
             "--chdir"},
    "doas": {"-u", "-C"},
    "env": {"-u", "-C", "--unset", "--chdir"},
    "nice": {"-n", "--adjustment"},
    "ionice": {"-c", "-n", "-p", "--class", "--classdata"},
    "timeout": {"-s", "-k", "--signal", "--kill-after"},
    "xargs": {"-I", "-n", "-P", "-L", "-d", "-s", "-E", "-a", "--max-args", "--max-procs", "--delimiter",
              "--arg-file"},
    "stdbuf": {"-i", "-o", "-e"},
    "exec": {"-a"},
}
GIT_VALEUR = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--config-env",
              "--super-prefix"}
REDIRECTIONS = {">", ">>", "<", ">&", "<&", "&>", "&>>", ">|", "<>"}
PONCTUATION = ";&|()<>\n"
AFFECTATION = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
HEREDOC = re.compile(r"<<(-?)[ \t]*(\\?)(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\3")
APLATIR = re.compile(r"[\"'`,\[\]{}()\\]")


def _court(a, lettre):
    """`a` est un groupe d'options courtes (`-uf`) qui porte `lettre`."""
    return a.startswith("-") and not a.startswith("--") and lettre in a[1:]


def juge_git(args):
    i = 0
    while i < len(args):
        a = args[i]
        if a in GIT_VALEUR:
            i += 2
        elif a.startswith("-"):
            i += 1
        else:
            break
    if i >= len(args):
        return []
    sous, reste = args[i], args[i + 1:]
    if sous == "submodule" and "foreach" in reste:  # la commande lancée dans chaque sous-module
        return gestes(" ".join(a for a in reste[reste.index("foreach") + 1:] if not a.startswith("--")), 1)
    if sous == "rebase":  # `-x <commande>` : lancée après chaque commit
        out = []
        for j, a in enumerate(reste):
            if a in ("-x", "--exec") and j + 1 < len(reste):
                out += gestes(reste[j + 1], 1)
            elif a.startswith("--exec="):
                out += gestes(a.split("=", 1)[1], 1)
        return out
    options = [a for a in reste if a.startswith("-")]
    places = [a for a in reste if not a.startswith("-")]
    if sous == "push":
        out = []
        if any(a == "--force" or a.startswith("--force-with-lease") or a == "--force-if-includes"
               or _court(a, "f") for a in options) or any(p.startswith("+") for p in places):
            out.append("push forcé : il réécrit l'historique distant")
        if "--mirror" in options:
            out.append("push --mirror : il remplace tout le dépôt distant")
        if "--prune" in options:
            out.append("push --prune : il efface des branches distantes")
        efface = "--delete" in options or any(_court(a, "d") for a in options)
        if (efface and any(p in PROTEGEES for p in places)) or any(
                p.startswith(":") and p[1:] in PROTEGEES for p in places):
            out.append("suppression de main sur le dépôt distant")
        return out
    if sous == "reset" and "--hard" in options:
        return ["git reset --hard : il efface le travail pas enregistré"]
    if sous == "clean":
        essai = any(a == "--dry-run" or _court(a, "n") for a in options)
        if not essai and any(a == "--force" or _court(a, "f") for a in options):
            return ["git clean -f : il efface les fichiers pas suivis"]
    return []


def juge_gh(args):
    if args[:2] == ["repo", "delete"]:
        return ["gh repo delete : il efface le dépôt"]
    if args[:1] != ["api"]:
        return []
    for i, a in enumerate(args):
        methode = None
        if a in ("-X", "--method") and i + 1 < len(args):
            methode = args[i + 1]
        elif a.startswith("--method="):
            methode = a.split("=", 1)[1]
        elif a.startswith("-X") and len(a) > 2:
            methode = a[2:]
        if methode and methode.upper() == "DELETE":
            return ["suppression par gh api (-X DELETE)"]
    return []


def juge_texte(code):
    """Le code d'un interpréteur, ou une ligne illisible : chaque instruction aplatie, chaque `git` et `gh` jugés."""
    out = []
    for morceau in re.split(r"[;\n]|&&|\|\|", code):
        mots = APLATIR.sub(" ", morceau).split()
        for i, m in enumerate(mots):
            nom = os.path.basename(m)
            if nom == "git":
                out += juge_git(mots[i + 1:])
            elif nom == "gh":
                out += juge_gh(mots[i + 1:])
    return out


class Lecture:
    """Une ligne shell lue comme bash la lit, d'un bout à l'autre : guillemets, antislash (une fin de ligne échappée
    recolle), commentaires ôtés. Chaque substitution `$(…)` ou `` `…` `` part dans `subs`, remplacée par `SUBST` ;
    chaque corps de here-doc dans `corps`, remplacé par `HEREDOC<n>`, et ses substitutions se lisent s'il n'est pas
    cité (`<<'EOF'` n'est que du texte : le corps d'une PR peut nommer un geste)."""

    def __init__(self, texte, corps, subs):
        self.t, self.i, self.corps, self.subs, self.attente = texte, 0, corps, subs, []

    def echappe(self):
        """L'antislash à `i` : rien pour une fin de ligne échappée, sinon les deux caractères."""
        deux = self.t[self.i:self.i + 2]
        self.i += 2
        return "" if deux == "\\\n" else deux

    def dollar(self):
        """`$((…))` ou `$(…)` à `i`."""
        if self.t.startswith("$((", self.i):
            fin = self.t.find("))", self.i)
            if fin >= 0:
                self.i = fin + 2
                return "0"
        self.i += 2
        self.subs.append(self.commande(")"))
        return "SUBST"

    def accent(self):
        """`` `…` `` à `i`."""
        j = self.i + 1
        while j < len(self.t) and self.t[j] != "`":
            j += 2 if self.t[j] == "\\" else 1
        dedans = self.t[self.i + 1:j].replace("\\`", "`")
        self.i = j + 1
        self.subs.append(Lecture(dedans, self.corps, self.subs).commande())
        return "SUBST"

    def doubles(self, fin='"'):
        """Entre guillemets doubles, ou (`fin` à None) le corps d'un here-doc pas cité."""
        out = []
        while self.i < len(self.t):
            c = self.t[self.i]
            if c == "\\":
                out.append(self.echappe())
            elif c == "`":
                out.append(self.accent())
            elif self.t.startswith("$(", self.i):
                out.append(self.dollar())
            else:
                out.append(c)
                self.i += 1
                if c == fin:
                    break
        return "".join(out)

    def lire_corps(self):
        """Les corps des here-docs ouverts sur la ligne qui vient de finir ; `i` est au début de la suivante."""
        for n, tirets, cite, mot in self.attente:
            lu = []
            while self.i < len(self.t):
                j = self.t.find("\n", self.i)
                j = len(self.t) if j < 0 else j
                ligne, self.i = self.t[self.i:j], j + 1
                if (ligne.lstrip("\t") if tirets else ligne) == mot:
                    break
                lu.append(ligne)
            self.corps[n] = "\n".join(lu)
            if not cite:
                Lecture(self.corps[n], self.corps, self.subs).doubles(None)
        self.attente = []

    def commande(self, fin=None):
        """Le texte jusqu'au bout, ou jusqu'à la parenthèse `fin` qui ferme la substitution."""
        out, ouvertes, attente, self.attente = [], 0, self.attente, []
        while self.i < len(self.t):
            c = self.t[self.i]
            debut = not out or not out[-1] or out[-1][-1] in " \t\n;&|("
            if c == "\\":
                out.append(self.echappe())
            elif c == "'":
                j = self.t.find("'", self.i + 1)
                j = len(self.t) if j < 0 else j + 1
                out.append(self.t[self.i:j])
                self.i = j
            elif c == '"':
                self.i += 1
                out.append('"' + self.doubles())
            elif c == "`":
                out.append(self.accent())
            elif self.t.startswith("$(", self.i):
                out.append(self.dollar())
            elif self.t.startswith("((", self.i) and self.t.find("))", self.i) >= 0 and debut and "<<" in \
                    self.t[self.i:self.t.find("))", self.i)]:
                self.i = self.t.find("))", self.i) + 2
            elif c == "#" and debut:
                j = self.t.find("\n", self.i)
                self.i = len(self.t) if j < 0 else j
            elif self.t.startswith("<<<", self.i):
                out.append(" < ")
                self.i += 3
            elif c == "<" and HEREDOC.match(self.t, self.i):
                m = HEREDOC.match(self.t, self.i)
                self.i = m.end()
                self.attente.append((len(self.corps), m.group(1) == "-", bool(m.group(2) or m.group(3)), m.group(4)))
                out.append(" HEREDOC%d " % len(self.corps))
                self.corps.append("")
            else:
                self.i += 1
                if c == ")" and fin and not ouvertes:
                    break
                ouvertes += (c == "(") - (c == ")" and ouvertes > 0)
                out.append(c)
                if c == "\n":
                    self.lire_corps()
        self.attente = attente
        return "".join(out)


def morceaux(texte):
    """Les commandes simples d'une ligne shell, chacune en liste de mots (ValueError sur un guillemet ouvert)."""
    lex = shlex.shlex(texte, posix=True, punctuation_chars=PONCTUATION)
    lex.whitespace = " \t\r"
    lex.whitespace_split = True
    lex.commenters = ""
    out, cur, saute = [], [], False
    for jeton in lex:
        if saute:
            saute = False
            continue
        if jeton in REDIRECTIONS:
            saute = True
        elif jeton and all(c in PONCTUATION for c in jeton):
            if cur:
                out.append(cur)
            cur = []
        else:
            cur.append(jeton)
    if cur:
        out.append(cur)
    return out


def _sans_prefixes(mots):
    mots = list(mots)
    while mots:
        tete = mots[0]
        if AFFECTATION.match(tete):
            mots.pop(0)
        elif os.path.basename(tete) in PREFIXES:
            nom = os.path.basename(mots.pop(0))
            while mots and (mots[0].startswith("-") or AFFECTATION.match(mots[0])):
                option = mots.pop(0)
                if option in PREFIXE_VALEUR.get(nom, ()) and mots:
                    mots.pop(0)
            if nom == "timeout" and mots and re.match(r"^[0-9.]+[smhd]?$", mots[0]):
                mots.pop(0)
        else:
            break
    return mots


def _code_de(args, corps):
    for i, a in enumerate(args):
        if a in OPTIONS_CODE and i + 1 < len(args):
            return args[i + 1]
        m = re.match(r"^HEREDOC(\d+)$", a)
        if m and int(m.group(1)) < len(corps):
            return corps[int(m.group(1))]
    return None


def juge_commande(mots, corps, profondeur):
    mots = _sans_prefixes(mots)
    if not mots:
        return []
    nom, args = os.path.basename(mots[0]), mots[1:]
    if nom == "git":
        return juge_git(args)
    if nom == "gh":
        return juge_gh(args)
    if nom == "find":
        out = []
        for i, a in enumerate(args):
            if a in ("-exec", "-execdir", "-ok", "-okdir"):
                out += juge_commande(args[i + 1:], corps, profondeur)
        return out
    if nom == "eval":
        return gestes(" ".join(args), profondeur + 1)
    if nom in SHELLS:
        for i, a in enumerate(args):
            if (a.startswith("-") and not a.startswith("--") and "c" in a[1:]) and i + 1 < len(args):
                return gestes(args[i + 1], profondeur + 1)
        code = _code_de(args, corps)
        return gestes(code, profondeur + 1) if code else []
    if INTERPRETE.match(nom):
        code = _code_de(args, corps)
        return juge_texte(code) if code else []
    return []


def gestes(commande, profondeur=0):
    """Les gestes irréparables de la commande, chacun dit en une phrase ; [] si elle n'en porte aucun."""
    if profondeur > 8 or not commande or not commande.strip():
        return []
    out, corps, subs = [], [], []
    texte = Lecture(commande, corps, subs).commande()
    for morceau in [texte] + subs:
        try:
            for mots in morceaux(morceau):
                out += juge_commande(mots, corps, profondeur)
        except ValueError:  # guillemet ouvert : lecture large
            out += juge_texte(morceau)
    vus = []
    for g in out:
        if g not in vus:
            vus.append(g)
    return vus


def main():
    try:
        entree = json.load(sys.stdin)
        if entree.get("tool_name") != "Bash":
            return 0
        trouves = gestes((entree.get("tool_input") or {}).get("command") or "")
    except Exception as e:  # fermé par défaut
        trouves = ["le garde n'a pas pu lire la commande (%s)" % e.__class__.__name__]
    if trouves:
        raison = "Geste irréparable, ton accord d'abord (#803) : %s." % " ; ".join(trouves)
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask",
                                                 "permissionDecisionReason": raison}}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
