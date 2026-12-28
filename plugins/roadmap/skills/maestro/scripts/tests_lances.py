#!/usr/bin/env python3
"""La liste des tests écrite toute seule (RM-895) : ce qui a tourné se note, le repli « Tests lancés » en vient.

  python3 tests_lances.py lancer -- COMMANDE…
  python3 tests_lances.py prete [DEPOT] --rapport FICHIER [--base REF]

`lancer` passe la commande telle quelle, sans shell ni les variables qui font taire vitest et jest, recopie sa sortie
sans les lignes des fichiers verts, et note les fichiers verts, rouges et sautés sous l'arbre git de la copie de travail
(fichiers non suivis compris), dans `<git-dir>/tests-lances/<arbre>.jsonl`. Un fichier a tourné quand la sortie de
vitest, jest, pytest, `claude plugin test` ou XCTest le nomme, ou quand une commande finie à 0 le lance directement.
Un passage filtré (`-t`, `-k`) ne prouve que ses rouges.

`prete` écrit dans le compte rendu le repli tiré des notes de la tête, puis passe le contrôle du gardien
(`controle_prete.py`) sur cette tête.

Codes : `lancer` rend celui de la commande (2 sans commande, 126 ou 127 programme impossible à lancer) ; `prete` 0 à
poster, 1 il manque quelque chose, 2 rapport, dépôt ou carte illisibles.

Python 3.9 et plus, bibliothèque standard seulement.
"""
import argparse
import contextlib
import fnmatch
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "impact", "scripts")]
import controle_prete  # noqa: E402
import impact  # noqa: E402

MUETS = ("AI_AGENT", "CLAUDECODE", "CLAUDE_CODE")
ANSI = re.compile(r"\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))")
RUN = re.compile(r"^\s*RUN\s+v\d\S*\s+(/.*?)\s*$")
FICHIER = re.compile(r"^\s*([✓❯↓])\s+(.+?)\s+\((\d+) tests?(?: \| ([^)]*))?\)(?:\s.*)?$")
CAS = re.compile(r"^\s*([✓×↓])\s+(.+?)\s+>\s")
VERDICT = re.compile(r"^\s*(PASS|FAIL)\s+(.+?)(?:\s+\[ .*|\s+>\s.*|\s+\([\d.]+ ?m?s\))?\s*$")
PLUGIN = re.compile(r"claude-plugin-test-report (\{.*\})")
XCTEST = re.compile(r"^\s*Test Suite '(\w+)(?:\.xctest)?' (passed|failed) at ")
EXECUTES = re.compile(r"Executed (\d+) tests?, with (?:(\d+) tests? skipped)?")
SWIFT = re.compile(r"^\s*[✔✘] Suite (\w+) (passed|failed) after ")
PYTEST = re.compile(r"^(\S+\.py) ([.FEsxX]+)(?:\s+\[\s*\d+%\])?\s*$")
PYTEST_V = re.compile(r"^(\S+\.py)::\S.*? (PASSED|FAILED|ERROR|SKIPPED|XFAIL|XPASS)\b")
PYTEST_ROUGE = re.compile(r"^(?:FAILED|ERROR) (\S+\.py)(?:::.*| - .*)?\s*$")
OUVRE = re.compile(r"^[ \t]*<details[^>]*>\s*<summary[^>]*>(.*?)</summary>", re.I | re.M)
ETATS = ("verts", "rouges", "sautes")


# ---------------------------------------------------------------- lecture d'une sortie (pure)


def resoudre(dit, tests, cwd, racine, racine_run=None):
    """Le test du dépôt que nomme `dit`, ou None : absolu, sous la racine de `RUN`, sous `cwd` (None : inconnu), puis
    la seule fin de chemin. Un nom de projet devant le chemin s'ôte. Une sortie d'un autre dossier que le dépôt ne
    nomme aucun de ses tests."""
    depuis = racine_run or cwd
    dehors = bool(depuis) and os.path.relpath(os.path.realpath(depuis), os.path.realpath(racine)).startswith("..")
    etiquettes = (r"^\|[^|]*\|\s*", r"^.*\s{2,}", r"^\S+\s+")
    for nom in [dit] + [re.sub(e, "", dit) for e in etiquettes]:
        if os.path.isabs(nom):
            rel = os.path.relpath(os.path.realpath(nom), os.path.realpath(racine))
            if rel in tests:
                return rel
            continue
        if dehors:
            continue
        for base in (racine_run, cwd):
            if base:
                rel = os.path.relpath(os.path.realpath(os.path.join(base, nom)), os.path.realpath(racine))
                if rel in tests:
                    return rel
        nom = os.path.normpath(nom)
        fins = [t for t in tests if t == nom or t.endswith("/" + nom)]
        if len(fins) == 1:
            return fins[0]
    return None


def signe(ligne):
    """(état, chemin dit) d'une ligne de vitest, de jest ou de pytest, sans couleurs, ou None."""
    m = PYTEST_ROUGE.match(ligne)
    if m:
        return "rouges", m.group(1)
    m = PYTEST.match(ligne)
    if m:
        return "rouges" if set("FE") & set(m.group(2)) else "sautes" if set(m.group(2)) == {"s"} else "verts", m.group(1)
    m = PYTEST_V.match(ligne)
    if m:
        return {"FAILED": "rouges", "ERROR": "rouges", "SKIPPED": "sautes"}.get(m.group(2), "verts"), m.group(1)
    m = FICHIER.match(ligne)
    if m:
        icone, chemin, total, detail = m.group(1), m.group(2), int(m.group(3)), m.group(4) or ""
        passes = sum(int(n) for n in re.findall(r"(\d+) (?:skipped|todo)", detail))
        if "failed" in detail or icone == "❯" and not total:
            return "rouges", chemin
        if icone == "↓" or total and passes == total:
            return "sautes", chemin
        return ("verts", chemin) if icone == "✓" and total else None
    m = CAS.match(ligne)
    if m:
        return {"✓": "verts", "×": "rouges", "↓": "sautes"}[m.group(1)], m.group(2)
    m = VERDICT.match(ligne)
    if m:
        return "verts" if m.group(1) == "PASS" else "rouges", m.group(2)
    return None


def cwd_de(commande, cwd):
    """D'où un chemin relatif sans `RUN` se lit : le dossier que la commande nomme, None quand elle en change sans le
    dire (espace de travail)."""
    for i, mot in enumerate(commande):
        cle, egal, valeur = mot.partition("=")
        if cle in ("--prefix", "-C", "--dir", "--cwd", "--rootDir"):
            valeur = valeur if egal else "".join(commande[i + 1:i + 2])
            return os.path.join(cwd, valeur)
        if cle in ("-w", "--workspace", "--workspaces", "--filter", "-r", "--recursive") \
                and os.path.basename(commande[0]) in ("npm", "pnpm", "yarn"):
            return None
    return cwd


def libres(args, avec_valeur=()):
    """Les arguments qui ne sont ni une option ni la valeur d'une option."""
    sortie, saute = [], False
    for a in args:
        if not saute and not a.startswith("-"):
            sortie.append(a)
        saute = a in avec_valeur
    return sortie


def deballe(commande):
    """La commande sans ce qui la précède : affectations, `env`, `timeout`, `nice`, `caffeinate`, `uv run`."""
    mots = list(commande)
    while mots:
        nom = os.path.basename(mots[0])
        if re.match(r"[A-Za-z_]\w*=", mots[0]):
            mots = mots[1:]
            continue
        if nom not in ("env", "timeout", "gtimeout", "nice", "caffeinate") and not (nom == "uv" and mots[1:2] == ["run"]):
            break
        mots = mots[2 if nom == "uv" else 1:]
        while mots and mots[0].startswith("-"):
            valeur = {"env": ("-u", "--unset"), "nice": ("-n",), "caffeinate": ("-t", "-w")}.get(
                nom, ("-k", "-s", "--kill-after", "--signal") if "timeout" in nom else ())
            mots = mots[2 if mots[0] in valeur else 1:]
        if "timeout" in nom:
            mots = mots[1:]  # la durée
    return mots


def filtre(commande):
    """Vrai quand la commande ne lance qu'une partie des cas de ses fichiers."""
    mots = deballe(commande)
    noms = [os.path.basename(m) for m in mots]
    options = {m.split("=", 1)[0] for m in mots}
    if "pytest" in noms:
        reste = mots[noms.index("pytest") + 1:]
        return any("::" in m for m in reste) or bool(
            {"-k", "-m", "--lf", "--last-failed", "--deselect"} & {m.split("=", 1)[0] for m in reste})
    if noms and re.match(r"python(3(\.\d+)?)?$", noms[0]):
        direct = next((i for i, m in enumerate(mots) if m.endswith(".py")), None)
        return "-k" in options or "-m" not in mots and direct is not None and any(
            re.match(r"[A-Z]\w*(\.\w+)?$", m) for m in mots[direct + 1:])
    if noms and noms[0] in ("npx", "npm", "pnpm", "yarn", "bunx", "vitest", "jest"):
        return bool({"-t", "--testNamePattern"} & options)
    return bool({"--testNamePattern", "--test-name-pattern"} & options)


def cibles(commande, tests, cwd, racine):
    """([tests que la commande lance directement], par un script du projet)."""
    def test_du(mot):
        rel = os.path.relpath(os.path.realpath(os.path.join(cwd, mot)), os.path.realpath(racine))
        return rel if rel in tests else None

    def nomme(mot):
        meme = [t for t in tests if os.path.basename(t) == mot]
        return test_du(mot) or (meme[0] if len(meme) == 1 else None)

    def fichier(script, reste):
        lui = test_du(script)
        reel = os.path.realpath(os.path.join(cwd, script))
        base = os.path.basename(reel)
        du_projet = (reel.startswith(os.path.realpath(racine) + os.sep) and os.path.isfile(reel) and "test" in base
                     and os.path.splitext(base)[0] not in ("vitest", "jest") and "node_modules" not in reel)
        if du_projet:
            nommes = [t for t in (nomme(a) for a in reste if not a.startswith("-")) if t]
            if nommes and (base.endswith(".sh") or not lui):
                return nommes, True
        return [lui] if lui else [], False

    def sans_lanceur(script):
        """Un fichier écrit pour pytest : `python3` le lit sans lancer un seul cas."""
        with contextlib.suppress(OSError, ValueError):
            with open(os.path.join(cwd, script), encoding="utf-8") as f:
                texte = f.read()
            return "__main__" not in texte and bool(re.search(r"^(?:(?:async )?def test_|class Test)", texte, re.M))
        return False

    def modules(noms):
        """`unittest` prend un chemin ou un module (`a.test_b`)."""
        return [n if "/" in n or n.endswith(".py") else n.replace(".", "/") + ".py" for n in noms]

    def directs(noms):
        return [t for t in (test_du(n) for n in noms) if t], False

    def pytest(args):
        if {"--collect-only", "--co", "--help", "-h"} & set(args):
            return [], False
        return directs(libres(args, ("--ignore", "--ignore-glob", "--deselect", "-k", "-m", "-c", "-p")))

    mots = deballe(commande)
    if not mots:
        return [], False
    programme, args = os.path.basename(mots[0]), mots[1:]
    if re.match(r"python(3(\.\d+)?)?$", programme):
        i = 0
        while i < len(args) and args[i].startswith("-"):
            if args[i] == "-m":
                module, reste = "".join(args[i + 1:i + 2]), args[i + 2:]
                if module == "pytest":
                    return pytest(reste)
                return directs(modules(libres(reste, ("-k", "-s", "-p", "-t")))) if module == "unittest" else ([], False)
            if args[i].startswith("-c"):
                return [], False
            i += 2 if args[i] in ("-W", "-X") else 1
        return fichier(args[i], args[i + 1:]) if i < len(args) and not sans_lanceur(args[i]) else ([], False)
    if programme == "pytest":
        return pytest(args)
    if programme == "node":
        if {"--check", "-c", "-e", "--eval", "-p", "--print"} & set(args):
            return [], False
        noms = libres(args, ("-r", "--require", "--import", "--loader", "--test-name-pattern", "--test-reporter"))
        return directs(noms if "--test" in args else noms[:1])
    if programme in ("bash", "sh", "zsh"):
        i = 0
        while i < len(args) and args[i].startswith("-"):
            if re.match(r"-[a-z]*[cn]", args[i]):
                return [], False
            i += 1
        return fichier(args[i], args[i + 1:]) if i < len(args) else ([], False)
    return fichier(mots[0], args) if "/" in mots[0] else ([], False)


def vide(texte):
    """« sautes » ou « zero » quand tous les bilans de la sortie (unittest, pytest, node) disent que rien n'a tourné,
    sinon None."""
    bilans = []
    for m in re.finditer(r"^Ran (\d+) tests? in .*?(?:^(?:OK|FAILED)(?: \((.*?)\))?\s*$|\Z)", texte, re.M | re.S):
        total = int(m.group(1))
        sautes = re.search(r"skipped=(\d+)", m.group(2) or "")
        bilans.append("zero" if not total else "sautes" if sautes and int(sautes.group(1)) == total else None)
    for m in re.finditer(r"^(?:=+ )?((?:\d+ \w+(?:, )?)+|no tests ran) in [\d.]+s", texte, re.M):
        bilans.append(None if "passed" in m.group(1) else "sautes" if "skipped" in m.group(1) else "zero")
    passes = [int(n) for n in re.findall(r"^[#ℹ] pass (\d+)", texte, re.M)]
    ignores = [int(n) for n in re.findall(r"^[#ℹ] skipped (\d+)", texte, re.M)]
    bilans += [None if n else "sautes" if any(ignores) else "zero" for n in passes]
    bilans += ["zero" for n in re.findall(r"^[#ℹ] tests (\d+)", texte, re.M) if n == "0" and not passes]
    if not bilans or None in bilans:
        return None
    return "sautes" if "sautes" in bilans else "zero"


def lire_sortie(texte, commande, code, tests, cwd, racine):
    """`{"verts", "rouges", "sautes"}` : les tests du dépôt (`tests`, depuis `racine`) que prouvent la sortie et la
    commande."""
    tests = set(tests)
    lignes = ANSI.sub("", texte).replace("\r", "\n").split("\n")
    trouves = {e: set() for e in ETATS}
    plugin, racine_run, ici = {}, None, cwd_de(commande, cwd)
    suites = {}
    for t in tests:
        if t.endswith(".swift"):
            suites.setdefault(os.path.splitext(os.path.basename(t))[0], []).append(t)

    def suite(nom, etat):
        if len(suites.get(nom, [])) == 1:
            trouves[etat].add(suites[nom][0])

    for i, ligne in enumerate(lignes):
        m = RUN.match(ligne)
        if m:
            racine_run = m.group(1)
            continue
        m = PLUGIN.search(ligne)
        if m:
            with contextlib.suppress(ValueError, TypeError, KeyError, AttributeError):
                d = json.loads(m.group(1))
                test = resoudre(d["file"], tests, ici, racine)
                rouge = d.get("error") or not d.get("results") or any(r.get("failure") is not None
                                                                     for r in d["results"])
                if test:
                    plugin[test] = "rouges" if rouge else "verts"
            continue
        m = XCTEST.match(ligne)
        if m:
            bilan = EXECUTES.search("".join(lignes[i + 1:i + 2]))
            total, sautes = (int(bilan.group(1)), int(bilan.group(2) or 0)) if bilan else (None, 0)
            if m.group(2) == "failed":
                suite(m.group(1), "rouges")
            elif total != 0:
                suite(m.group(1), "sautes" if total == sautes else "verts")
            continue
        m = SWIFT.match(ligne)
        if m:
            suite(m.group(1), "verts" if m.group(2) == "passed" else "rouges")
            continue
        vu = signe(ligne)
        if vu:
            test = resoudre(vu[1], tests, ici, racine, racine_run)
            if test:
                trouves[vu[0]].add(test)
    for test, etat in plugin.items():
        trouves[etat].add(test)

    lances, par_script = cibles(commande, tests, cwd, racine)
    nommes = set().union(*trouves.values())
    rien = vide("\n".join(lignes))
    if code == 0 and par_script:
        trouves["rouges"] -= set(lances)
        trouves["verts"].update(lances if rien is None else [])
    elif not par_script and not nommes & set(lances):
        if code:  # à plusieurs, rien ne dit lequel a échoué : aucun ne garde son vert
            trouves["rouges"].update([] if rien == "zero" else lances)
        elif rien == "sautes":
            trouves["sautes"].update(lances)
        elif rien is None and (len(lances) == 1 or not re.search(r"skipped[= ][1-9]|[1-9]\d* skipped", "\n".join(lignes))):
            trouves["verts"].update(lances)
    if code and not trouves["rouges"]:
        trouves["verts"] = set()
    if filtre(commande):
        trouves["verts"], trouves["sautes"] = set(), set()
    trouves["verts"] -= trouves["rouges"]
    trouves["sautes"] -= trouves["rouges"] | trouves["verts"]
    return {e: sorted(trouves[e]) for e in ETATS}


# ---------------------------------------------------------------- dépôt et notes


def arbre(racine):
    """L'arbre git de la copie de travail, non suivis compris, ignorés exclus. L'index réel ne bouge pas."""
    index = os.path.join(racine, controle_prete.git(racine, "rev-parse", "--git-path", "index"))
    with tempfile.TemporaryDirectory(prefix="tests-lances-") as tmp:
        copie = os.path.join(tmp, "index")
        if os.path.exists(index):
            shutil.copy2(index, copie)  # sa date sert à git pour voir un fichier changé dans la même seconde
        env = dict(os.environ, GIT_INDEX_FILE=copie)
        sortie = b""
        for args in (["add", "-A"], ["write-tree"]):
            p = subprocess.run(["git", "-C", racine, "-c", "core.hooksPath=%s" % os.devnull, *args], env=env,
                               capture_output=True)
            if p.returncode:
                raise impact.GitError(p.stderr.decode("utf-8", "replace").strip())
            sortie = p.stdout
    return sortie.decode().strip()


def changes(racine, avant, apres):
    """Les fichiers qui séparent les deux arbres, sans les non suivis apparus."""
    brut = impact.split_z(impact.run_git(racine, "diff", "--name-status", "--no-renames", "-z", avant, apres))
    suivis = set(impact.split_z(impact.run_git(racine, "ls-files", "-z")))
    return [nom for etat, nom in zip(brut[::2], brut[1::2]) if etat != "A" or nom in suivis]


def tests_du_depot(racine):
    """Les tests par leur nom, plus ceux que le projet déclare à la carte d'impact."""
    fichiers = impact.split_z(impact.run_git(racine, "ls-files", "-z", "--cached", "--others", "--exclude-standard"))
    declares = []
    with contextlib.suppress(OSError, ValueError, TypeError, AttributeError):
        with open(os.path.join(racine, ".claude", "roadmap.json"), encoding="utf-8") as f:
            declares = [t for e in json.load(f).get("impact", []) for t in e.get("tests", [])
                        if isinstance(t, str)]
    return {f for f in fichiers if impact.is_test(f) and not impact.is_doc(f)
            or any(fnmatch.fnmatchcase(f, d) for d in declares)}


def dossier_des_notes(racine):
    return os.path.join(controle_prete.git(racine, "rev-parse", "--absolute-git-dir"), "tests-lances")


def noter(racine, contenu, note):
    dossier = dossier_des_notes(racine)
    os.makedirs(dossier, exist_ok=True)
    f = os.open(os.path.join(dossier, contenu + ".jsonl"), os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
    try:
        os.write(f, (json.dumps(note, ensure_ascii=False) + "\n").encode("utf-8"))
    finally:
        os.close(f)


def lire_notes(chemin):
    """Les notes d'un fichier, dans l'ordre ; une ligne illisible est ignorée."""
    notes = []
    with contextlib.suppress(OSError):
        with open(chemin, "rb") as f:
            for ligne in f:
                try:
                    n = json.loads(ligne.decode("utf-8"))
                except ValueError:
                    continue
                if (isinstance(n, dict) and isinstance(n.get("commande"), str) and isinstance(n.get("code"), int)
                        and all(isinstance(n.get(e), list) and all(isinstance(t, str) for t in n[e])
                                for e in ETATS)):
                    notes.append(n)
    return notes


# ---------------------------------------------------------------- lancer


def recopier(flux, tests, cwd, racine, commande):
    """Recopie la sortie de l'enfant au fil de l'eau, sans les fichiers verts de vitest et jest ; la rend entière."""
    lu, racine_run, ici = [], None, cwd_de(commande, cwd)
    for brute in iter(flux.readline, b""):
        texte = brute.decode("utf-8", "replace")
        lu.append(texte)
        ligne = ANSI.sub("", texte).rstrip("\r\n")
        m = RUN.match(ligne)
        racine_run = m.group(1) if m else racine_run
        vu = signe(ligne)
        if vu and vu[0] == "verts" and resoudre(vu[1], tests, ici, racine, racine_run):
            continue
        tampon = getattr(sys.stdout, "buffer", None)
        if tampon:
            tampon.write(brute)
        else:
            sys.stdout.write(texte)
        sys.stdout.flush()
    return "".join(lu)


def compte(n, mot):
    return "%d %s%s" % (n, mot, "s" if n > 1 else "")


def lancer(commande):
    cwd, panne = os.getcwd(), None
    racine, avant, tests = cwd, None, set()
    try:
        racine = controle_prete.git(cwd, "rev-parse", "--show-toplevel")
        avant, tests = arbre(racine), tests_du_depot(racine)
    except (impact.GitError, OSError) as e:
        panne = e
    sys.stdout.flush()
    # `env` retire les variables, puis devient la commande : même processus, même code (126 ou 127 si elle ne part pas).
    with subprocess.Popen(["env", *(m for v in MUETS for m in ("-u", v)), *commande], stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as enfant:
        texte = recopier(enfant.stdout, tests, cwd, racine, commande)
    code = enfant.returncode
    if texte and not texte.endswith("\n"):
        print()
    if code < 0:
        return 128 - code
    if code in (126, 127):
        return code
    try:
        if panne:
            raise panne
        apres = arbre(racine)
        bouges = changes(racine, avant, apres) if apres != avant else []
        if bouges:
            print("tests_lances : la copie de travail a changé pendant le passage (%s), rien n'est noté : relance. Un "
                  "fichier que les tests écrivent va dans .gitignore." % ", ".join(bouges[:5]))
            return code
        lus = lire_sortie(texte, commande, code, tests_du_depot(racine), cwd, racine)
        noter(racine, avant, dict({"quand": time.strftime("%Y-%m-%dT%H:%M:%S"), "commande": shlex.join(commande),
                                   "code": code}, **lus))
    except (impact.GitError, OSError) as e:
        print("tests_lances : rien n'est noté (git ou disque : %s)." % e)
        return code
    if any(lus.values()):
        print("tests_lances : %s, %s, %s." % (compte(len(lus["verts"]), "fichier") + (
            " verts" if len(lus["verts"]) > 1 else " vert"), compte(len(lus["rouges"]), "rouge"),
            compte(len(lus["sautes"]), "sauté")))
    elif filtre(commande):
        print("tests_lances : passage filtré, il ne prouve aucun fichier entier : relance sans le filtre.")
    else:
        print("tests_lances : passage noté, aucun fichier de test reconnu. Pour un contrôle, c'est normal ; pour des "
              "tests, lance chaque fichier seul (vitest : --reporter=default).")
    return code


# ---------------------------------------------------------------- prête


def derniers(notes):
    """({test: dernier état}, {commande: dernier code})."""
    etats, codes = {}, {}
    for n in notes:
        for e in ETATS:
            etats.update({t: e for t in n[e]})
        with contextlib.suppress(ValueError):
            codes[tuple(shlex.split(n["commande"]))] = n["code"]
    return etats, codes


def passe(controle, codes):
    try:
        return codes.get(tuple(shlex.split(controle["command"]))) == 0
    except ValueError:
        return False


def declares_par(controle, tests):
    motifs = controle.get("tests") or []
    oui = [m for m in motifs if not m.startswith("!")]
    non = [m[1:] for m in motifs if m.startswith("!")]
    return {t for t in tests if any(fnmatch.fnmatchcase(t, m) for m in oui)
            and not any(fnmatch.fnmatchcase(t, m) for m in non)}


def lignes_pas_lance(rapport, tests, verts):
    """Les « pas lancé » du brouillon encore vrais, au chemin complet quand la carte nomme le test."""
    raisons = dict(controle_prete.noms_du_repli(rapport)[1])
    touches = controle_prete.couverture(raisons, tests)[0]
    dits = {t: raisons[nom] for t, nom in touches.items() if t not in verts}
    for nom, raison in raisons.items():
        if not any(controle_prete.couvre(nom, t) for t in list(tests) + list(verts)):
            dits[nom] = raison
    return dits


def ecrire_repli(rapport, lignes):
    """Le repli à la place de l'ancien, sinon juste après le bloc du compte rendu. Sans ligne, l'ancien s'ôte. Un ancien
    qui commence une ligne et se ferme : le reste du rapport ne se perd pas."""
    bloc = "<details><summary>Tests lancés</summary>\n\n%s\n\n</details>" % "\n".join(lignes) if lignes else ""
    anciens = []
    for m in OUVRE.finditer(rapport):
        if "tests lances" in controle_prete.nu(m.group(1)):
            fin = re.compile(r"</details>|^[ \t]*<details", re.I | re.M).search(rapport, m.end())
            if not fin or fin.group(0).lower() != "</details>":
                raise ValueError("le repli « Tests lancés » du rapport n'est pas fermé : ajoute </details>")
            anciens.append((m.start(), fin.end()))
    if anciens:
        for i, (debut, fin) in reversed(list(enumerate(anciens))):
            rapport = rapport[:debut] + (bloc if not i else "") + rapport[fin:]
        return rapport
    if not bloc:
        return rapport
    toutes = rapport.splitlines()
    brutes = controle_prete.bloc_compte_rendu(rapport)[1]
    fin = len(toutes)
    if brutes:
        fin = next(i for i, l in enumerate(toutes) if controle_prete.TITRE_BLOC.match(l.strip()))
        for brute in brutes:
            fin = toutes.index(brute, fin + 1)
        fin += 1
    avant, apres = "\n".join(toutes[:fin]).rstrip(), "\n".join(toutes[fin:]).strip("\n")
    return "\n\n".join(p for p in (avant, bloc, apres) if p) + "\n"


def ailleurs(racine, contenu, test):
    """Les fichiers qui séparent la tête du contenu le plus récent où `test` a tourné, ou None."""
    dossier = dossier_des_notes(racine)
    with contextlib.suppress(OSError):
        noms = [n for n in os.listdir(dossier) if n.endswith(".jsonl") and n != contenu + ".jsonl"]
        for nom in sorted(noms, key=lambda n: os.path.getmtime(os.path.join(dossier, n)), reverse=True):
            if test in derniers(lire_notes(os.path.join(dossier, nom)))[0]:
                with contextlib.suppress(impact.GitError):
                    differe = impact.split_z(impact.run_git(racine, "diff", "--name-only", "--no-renames", "-z",
                                                            nom[:-len(".jsonl")], contenu))
                    if differe:
                        return differe
    return None


def notes_de(racine, contenu, chemin):
    """Les notes de `contenu`, et des contenus qui n'en diffèrent que par le rapport lui-même, posé dans le dépôt."""
    dossier = dossier_des_notes(racine)
    notes = lire_notes(os.path.join(dossier, contenu + ".jsonl"))
    lui = os.path.relpath(os.path.realpath(chemin), os.path.realpath(racine))
    if not lui.startswith("..") and os.path.isdir(dossier):
        for nom in os.listdir(dossier):
            autre = nom[:-len(".jsonl")]
            if autre != contenu:
                with contextlib.suppress(impact.GitError):
                    if impact.split_z(impact.run_git(racine, "diff", "--name-only", "-z", autre, contenu)) == [lui]:
                        notes += lire_notes(os.path.join(dossier, nom))
    return sorted(notes, key=lambda n: str(n.get("quand")))


def prete(depot, chemin, base):
    """(code, sortie)."""
    racine = controle_prete.git(depot, "rev-parse", "--show-toplevel")
    tete = controle_prete.git(racine, "rev-parse", "HEAD")
    contenu = controle_prete.git(racine, "rev-parse", "HEAD^{tree}")
    base = (controle_prete.git(racine, "rev-parse", base + "^{commit}") if base
            else controle_prete.git(racine, "merge-base", "origin/main", "HEAD"))
    with open(chemin, encoding="utf-8") as f:
        rapport = f.read()
    carte, fichiers = controle_prete.carte_de(racine, base, "HEAD")
    tests = controle_prete.tests_de(carte)
    etats, codes = derniers(notes_de(racine, contenu, chemin))
    rouges = {t for t, e in etats.items() if e == "rouges"}
    verts = {t for t, e in etats.items() if e == "verts"}
    for c in carte.get("controls", []):
        if passe(c, codes):
            verts |= declares_par(c, tests) - rouges
    couverts = sorted(verts & set(tests))
    dits = lignes_pas_lance(rapport, tests, verts | rouges)
    rapport = ecrire_repli(rapport, couverts + ["pas lancé : %s (%s)" % (t, dits[t]) for t in sorted(dits)])
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(rapport)

    r = controle_prete.controler(rapport, carte, fichiers)
    raisons = []
    for t in tests:
        if t in rouges:
            raisons.append("rouge sur cette tête : %s" % t)
        elif t in verts or t in dits:  # un contrôle seulement cité couvre pour le gardien, pas ici
            continue
        elif etats.get(t) == "sautes":
            raisons.append("sauté en entier : %s" % t)
        else:
            differe = ailleurs(racine, contenu, t)
            raisons.append("a tourné sur un autre contenu que la tête (%s) : %s" % (", ".join(differe[:5]), t)
                           if differe else "jamais lancé par tests_lances.py : %s" % t)

    remarques = []
    try:
        branche = controle_prete.git(racine, "symbolic-ref", "--short", "-q", "HEAD")
        distante = controle_prete.git(racine, "rev-parse", "--verify", "-q", "refs/remotes/origin/" + branche)
        if distante != tete:
            raisons.append("pousse ta branche : origin/%s n'est pas à la tête %s" % (branche, tete[:7]))
    except impact.GitError:
        remarques.append("origin/%s inconnu : la tête n'est pas vérifiée poussée."
                         % (controle_prete.git(racine, "rev-parse", "--abbrev-ref", "HEAD")))
    for dite in sorted(set(controle_prete.TETE_DITE.findall(rapport))):
        if not tete.startswith(dite):
            raisons.append("le rapport nomme la tête %s, la tête est %s" % (dite, tete[:7]))
    remarques += ["contrôle sans passage à 0 sur cette tête : `%s`" % c["command"]
                  for c in carte.get("controls", []) if not passe(c, codes)]

    code = 1 if raisons or controle_prete.a_renvoyer(r, False) else 0
    sortie = [controle_prete.verdict(r, False, None, racine)] + raisons + remarques
    if not code:
        sortie.append("Poste le fichier : %s" % os.path.abspath(chemin))
    return code, "\n".join(sortie)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["lancer"]:
        if argv[1:2] != ["--"] or not argv[2:]:
            print("usage : tests_lances.py lancer -- COMMANDE…", file=sys.stderr)
            return 2
        return lancer(argv[2:])
    p = argparse.ArgumentParser(prog="tests_lances", description="La liste des tests écrite toute seule (RM-895).")
    gestes = p.add_subparsers(dest="geste", required=True)
    gestes.add_parser("lancer", help="lancer -- COMMANDE…")
    s = gestes.add_parser("prete", help="écrit le repli et passe le contrôle du gardien")
    s.add_argument("depot", nargs="?", default=".")
    s.add_argument("--rapport", required=True)
    s.add_argument("--base")
    a = p.parse_args(argv)
    try:
        code, sortie = prete(a.depot, a.rapport, a.base)
    except (controle_prete.Illisible, impact.GitError, OSError, ValueError) as e:
        print("tests_lances : %s" % e, file=sys.stderr)
        return 2
    print(sortie)
    return code


if __name__ == "__main__":
    sys.exit(main())
