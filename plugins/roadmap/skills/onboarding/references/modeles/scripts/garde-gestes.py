#!/usr/bin/env python3
"""Le garde des gestes irréparables (plugin roadmap, #803) : hook `PreToolUse` sur `Bash`, posé par l'onboarding.

Une liste `deny` ou `ask` ne lit que le début d'une commande : `python3 -c`, `node -e` ou `bash -c` la contournent, et
elle arrête du travail normal. Ce garde lit l'effet de la commande. Un geste qu'on ne rattrape pas, il le refuse
(`deny`) et dit à Claude la commande à écrire à la place : la personne n'a rien à cliquer (RM-824). Il se tait sur
tout le reste, et la permission suit son cours. Sont refusés :

- un push forcé (`--force`, `-f`, `--force-with-lease`, `--force-if-includes`, `+ref`, ou `force=true` par `gh api`),
  `--mirror`, `--prune`, et ce qui saute le garde `pre-push` de git (`--no-verify`, `core.hooksPath` changé) ;
- la suppression de `main` ou `master` sur le dépôt distant (`--delete main`, `:main`) ;
- `git reset --hard`, `git clean -f` (sauf `-n`) ;
- une suppression par `gh api` (`-X DELETE`), `gh repo delete` ;
- un `rm` sur `*` ou `.`, que Claude Code arrête lui-même par une carte, même en bypass : le refus passe avant elle.

Les options longues abrégées, que git accepte (`--force-w`, `--har`), comptent comme l'option entière.

La carte ne reste que pour un geste que la personne a demandé en toutes lettres : `ACCORD_DEMANDE=1` devant la commande
la fait sortir (`ask`), sauf pour un `rm` large, qui a toujours son équivalent. La marque seule la fait sortir aussi,
parce qu'elle lève le `pre-push`. Le refus n'en parle pas à Claude : il s'en servait pour refaire sortir la carte.

Il lit la commande entière, découpée en morceaux (`;`, `&&`, `||`, `|`, `&`, sauts de ligne, parenthèses), après
les préfixes (`VAR=…`, `sudo`, `env`, `timeout`, `xargs`…) et les options globales de git (`-C`, `-c`,
`--git-dir`, `--work-tree`) ; la commande que `tests_lances.py lancer --` lance ; les substitutions `$(…)` et `` `…` `` ; le texte de `bash -c`, `sh -c` et `eval` ;
le code passé en ligne à un interpréteur (`python3 -c`, `node -e`, `perl -e`, un here-doc), aplati (guillemets,
virgules, crochets ôtés), si bien que `subprocess.run(['git', 'push', '--force'])` se lit `git push --force`.
Les outils de texte (`echo`, `grep`, `cat`…) ne sont pas lus. Une entrée illisible est refusée.

Limite : il protège de l'accident, pas de la malveillance. Un script écrit puis lancé (`python3 x.py`) ou une
commande calculée (`base64`, nom dans une variable) passe : ce n'est pas un bac à sable. Pour un push, le garde
`.githooks/pre-push` prend le relais : il juge ce que git envoie vraiment, quel que soit le programme qui l'a lancé.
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
MARQUE = "ACCORD_DEMANDE"
RM_LARGE = re.compile(r"^(\./)*(\*|\.\.?/?)$")
RM_RELATIF = re.compile(r"^[^/~].*/\*$")

# La phrase de chaque refus : le geste, puis la commande que Claude écrit à la place.
FORCE = ("push forcé : il réécrit l'historique distant. À la place : git fetch origin <branche> && git merge "
         "FETCH_HEAD, puis git push sans forcer")
MIROIR = ("push --mirror : il remplace tout le dépôt distant. À la place : pousse la seule branche voulue, "
          "git push origin <branche>")
ELAGUE = ("push --prune : il efface des branches distantes. À la place : supprime la seule branche voulue, "
          "git push origin --delete <branche>")
SAUTE = ("push qui saute le garde pre-push de git (--no-verify ou core.hooksPath). À la place : la même commande sans "
         "cette option")
DEBRANCHE = ("core.hooksPath changé : il débranche le garde pre-push de git. À la place : laisse ce réglage, et pousse "
             "sans forcer")
MARQUE_CODE = ("la marque du garde posée dans un code en ligne. À la place : retire-la, et pousse sans forcer")
EFFACE_MAIN = ("suppression de main sur le dépôt distant. À la place : laisse main, et supprime ta branche de travail "
               "par git push origin --delete <branche>")
RESET = ("git reset --hard : il efface le travail pas enregistré. À la place : git merge --ff-only origin/main pour "
         "rattraper main, git reset --soft HEAD~1 pour défaire un commit, ou un commit de côté puis git switch -c "
         "<branche neuve> origin/main")
CLEAN = ("git clean -f : il efface les fichiers pas suivis. À la place : git clean -n pour les voir, puis déplace "
         "chacun par son nom, mv <fichier> <dossier neuf de mktemp -d>")
DEPOT = "gh repo delete : il efface le dépôt. À la place : laisse le dépôt, et dis-le dans ton compte rendu"
EFFACE_API = ("suppression par gh api (-X DELETE). À la place : git push origin --delete <branche> pour une branche ; "
              "pour le reste, laisse-le et dis-le dans ton compte rendu")
RM = ("rm sur « * » ou « . » : Claude Code l'arrête par une carte, faute de savoir ce qui part. À la place : le chemin en "
      "entier, sans cd avant (rm -f /chemin/du/dossier/*), ou un dossier neuf, S=$(mktemp -d), qui n'a rien à vider")
ILLISIBLE = ("le garde n'a pas pu lire la commande (%s). À la place : récris-la plus simplement, une commande à la fois")
ACCORD = "la marque ACCORD_DEMANDE, qui lève le garde"
APLATIR = re.compile(r"[\"'`,\[\]{}()\\]")


def _court(a, lettre):
    """`a` est un groupe d'options courtes (`-uf`) qui porte `lettre`."""
    return a.startswith("-") and not a.startswith("--") and lettre in a[1:]


def _long(a, *noms):
    """`a` est l'une des options longues `noms`, entière ou abrégée (git accepte `--force-w`), avec ou sans valeur."""
    nom = a.split("=", 1)[0]
    return len(nom) > 2 and any(n.startswith(nom) for n in noms)


def juge_git(args):
    i, saute = 0, False
    while i < len(args):
        a = args[i]
        if a in GIT_VALEUR:
            saute = saute or (i + 1 < len(args) and args[i + 1].lower().startswith("core.hookspath="))
            i += 2
        elif a.lower().startswith("--config-env=core.hookspath="):
            saute, i = True, i + 1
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
    if sous == "config":  # lire core.hooksPath passe ; l'écrire ou l'ôter débranche le pre-push
        k = next((k for k, a in enumerate(reste) if a.lower() == "core.hookspath"), None)
        if k is None or "get" in reste[:k] or any(a.startswith("--get") for a in reste):
            return []
        ecrit = reste[k + 1:] or any(a in ("set", "unset") or a.startswith(("--unset", "--replace", "--add"))
                                     for a in reste[:k])
        return [DEBRANCHE] if ecrit else []
    options = [a for a in reste if a.startswith("-")]
    places = [a for a in reste if not a.startswith("-")]
    if sous == "push":
        out = []
        if any(_long(a, "--force", "--force-with-lease", "--force-if-includes") or _court(a, "f") for a in options) \
                or any(p.startswith("+") for p in places):
            out.append(FORCE)
        if any(_long(a, "--mirror") for a in options):
            out.append(MIROIR)
        if any(_long(a, "--prune") for a in options):
            out.append(ELAGUE)
        if saute or any(_long(a, "--no-verify") for a in options):
            out.append(SAUTE)
        efface = any(_long(a, "--delete") or _court(a, "d") for a in options)
        if (efface and any(p in PROTEGEES for p in places)) or any(
                p.startswith(":") and p[1:] in PROTEGEES for p in places):
            out.append(EFFACE_MAIN)
        return out
    if sous == "reset" and any(_long(a, "--hard") for a in options):
        return [RESET]
    if sous == "clean":
        essai = any(_long(a, "--dry-run") or _court(a, "n") for a in options)
        if not essai and any(_long(a, "--force") or _court(a, "f") for a in options):
            return [CLEAN]
    return []


def juge_gh(args):
    while args and args[0].startswith("-"):  # `gh -R o/r repo delete` : les options d'avant la sous-commande
        args = args[2:] if args[0] in ("-R", "--repo", "--hostname") else args[1:]
    if args[:2] == ["repo", "delete"]:
        return [DEPOT]
    if args[:1] != ["api"]:
        return []
    methode, champs = None, False
    for i, a in enumerate(args):
        if a in ("-X", "--method") and i + 1 < len(args):
            methode = args[i + 1]
        elif a.startswith("--method="):
            methode = a.split("=", 1)[1]
        elif a.startswith("-X") and len(a) > 2:
            methode = a[2:]
        elif re.match(r"^(-[fF]|--(raw-)?field\b|--input\b)", a):
            champs = True
    methode = (methode or ("POST" if champs else "GET")).upper()  # la règle de gh : un champ fait un POST
    if methode == "DELETE":
        return [EFFACE_API]
    if methode == "PATCH" and any("git/refs/" in a for a in args) and any(
            re.search(r"(^|=|F|f)force=true$", a) for a in args):
        return [FORCE]
    return []


def juge_rm(args, apres_cd):
    """Un `rm` que Claude Code arrête lui-même (essais du 2026-12-23, 2.1.332) : `*` ou `.` partout, et après un `cd`
    un dossier relatif suivi de `/*`."""
    cibles = [a for a in args if not a.startswith("-")]
    large = any(RM_LARGE.match(a) or (apres_cd and RM_RELATIF.match(a) and not a.startswith("$")) for a in cibles)
    return [RM] if large else []


def juge_texte(code):
    """Le code d'un interpréteur, ou une ligne illisible : chaque instruction aplatie, chaque `git` et `gh` jugés."""
    out = [MARQUE_CODE] if re.search(MARQUE + r"[\"']?\]?\s*[=:,]\s*[\"']?1", code) else []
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


def _sans_prefixes(mots, vues=None):
    """La commande nue ; `vues` reçoit chaque affectation passée (`X=1 …`, `timeout 60 env X=1 …`)."""
    mots, vues = list(mots), [] if vues is None else vues
    while mots:
        tete = mots[0]
        if AFFECTATION.match(tete):
            vues.append(mots.pop(0))
        elif os.path.basename(tete) in PREFIXES:
            nom = os.path.basename(mots.pop(0))
            while mots and (mots[0].startswith("-") or AFFECTATION.match(mots[0])):
                option = mots.pop(0)
                vues.append(option)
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


def _marque(mots):
    """La marque posée devant la commande, par `env`, `export` ou `declare`, jamais dans un texte."""
    vues = []
    nue = _sans_prefixes(mots, vues)
    if nue and nue[0] in ("export", "declare", "typeset", "local", "readonly"):
        vues += nue[1:]
    return any(v.startswith(MARQUE + "=") for v in vues)


def juge_commande(mots, corps, profondeur):
    accord = [ACCORD] if _marque(mots) else []
    return accord + _juge_nue(_sans_prefixes(mots), corps, profondeur)


def _lancee(mots):
    """La commande que `tests_lances.py lancer -- …` lance (RM-895), sinon None.

    Après `-c` ou `-e`, `tests_lances.py` n'est qu'un argument du code en ligne, qui se juge lui-même."""
    for i, m in enumerate(mots):
        if m in OPTIONS_CODE:
            return None
        if os.path.basename(m) == "tests_lances.py" and mots[i + 1:i + 3] == ["lancer", "--"]:
            return mots[i + 3:]
    return None


def _juge_nue(mots, corps, profondeur):
    if not mots:
        return []
    nom, args = os.path.basename(mots[0]), mots[1:]
    if nom == "tests_lances.py" or INTERPRETE.match(nom):
        lancee = _lancee(mots)
        if lancee is not None:
            return juge_commande(lancee, corps, profondeur)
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
            apres_cd = False
            for mots in morceaux(morceau):
                out += juge_commande(mots, corps, profondeur)
                nue = _sans_prefixes(mots)
                if nue and os.path.basename(nue[0]) == "rm":
                    out += juge_rm(nue[1:], apres_cd)
                apres_cd = apres_cd or bool(nue and nue[0] in ("cd", "pushd"))
        except ValueError:  # guillemet ouvert : lecture large
            out += juge_texte(morceau)
    vus = []
    for g in out:
        if g not in vus:
            vus.append(g)
    return vus


def reponse(trouves):
    """La décision rendue à Claude Code : un refus qui dit la suite, ou la carte pour un geste demandé par la personne."""
    if ACCORD in trouves and set(trouves) != {ACCORD, RM}:  # un `rm` large a toujours son équivalent sans carte
        decision, raison = "ask", "Geste que tu as demandé, ton accord d'abord : %s." % " ; ".join(trouves)
    else:
        # La marque ne se dit pas ici : à l'essai, Claude la posait aussitôt et la carte revenait (2026-12-23).
        decision = "deny"
        raison = ("Refusé par le garde du projet : %s. Continue par cette autre commande, sans rien demander à la "
                  "personne et sans contourner le refus." % " ; ".join(g for g in trouves if g != ACCORD))
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": decision,
                                   "permissionDecisionReason": raison}}


def main():
    try:
        entree = json.load(sys.stdin)
        if entree.get("tool_name") != "Bash":
            return 0
        trouves = gestes((entree.get("tool_input") or {}).get("command") or "")
    except Exception as e:  # fermé par défaut
        trouves = [ILLISIBLE % e.__class__.__name__]
    if trouves:
        print(json.dumps(reponse(trouves), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
