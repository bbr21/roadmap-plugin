#!/usr/bin/env python3
"""Le relevé de l'entretien hebdomadaire (RM-880) : ce qui est mort, périmé, instable ou répété, sans rien changer.

À lancer depuis la racine du projet (ou `--racine`) :
  python3 entretien.py mort                             code que rien n'appelle, ou que seuls des tests lisent
  python3 entretien.py doc                              chemins et noms cités par la doc, absents du code
  python3 entretien.py tests [--passages N] [fichier…]  tests dont le résultat change d'un passage à l'autre
  python3 entretien.py erreurs [--jours N]              lieux que plusieurs findings de la période nomment

`--json` pour une machine. Chaque ligne est un candidat, pas un verdict : la session le vérifie avant d'y toucher.
La recherche est par mot entier : un homonyme peut cacher un mort, un nom bâti à l'exécution peut en accuser un vivant.

Les réglages du projet, tous facultatifs sauf `tests` pour la commande du même nom, vivent dans docs/entretien.json :
  tests       la commande des tests, qui rend le rapport JSON de vitest ou jest (`npx vitest run --reporter=json`) ;
              lancée sans shell, les fichiers choisis à la suite
  historique  débuts de chemin en plus : des pages qui racontent le passé, jamais périmées
  entrees     débuts de chemin en plus : des fichiers dont rien ne nomme les exports (générés, montés par un outil)
  findings    le registre des findings, sinon roadmap/ROADMAP-findings.json
  mort, doc   {nom ou texte cité: raison} : les faux positifs vérifiés

Sortie 0 même avec des candidats ; 2 hors d'un dépôt git, sans commande de tests ou pour un fichier introuvable.
Python 3.9, bibliothèque standard.
"""
import argparse
import ast
import collections
import datetime
import functools
import json
import os
import re
import shlex
import subprocess
import sys

REGLAGES = "docs/entretien.json"
DELAI = re.compile(r"timed out|timeout", re.I)
MOT = re.compile(r"[A-Za-z_$][\w$]*")
JS = (".ts", ".tsx", ".js", ".jsx", ".mjs")
CODE = JS + (".py", ".sh", ".json", ".yml", ".css")
# L'historique : il cite ce qui a existé, il ne fait vivre aucun nom et n'est jamais périmé.
HISTORIQUE = ("docs/plans/", "docs/decisions", "docs/retours/", "roadmap/")
DEFINITION = re.compile(r"^(?:export\s+)?(?:declare\s+)?(?:async\s+)?"
                        r"(?:function\*?|const\s+enum|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)", re.M)
IMPORT_JS = re.compile(r"^(?:import|export)\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['\"][^'\"]+['\"];?|"
                       r"^import\s+[^'\"{]*from\s*['\"][^'\"]+['\"];?", re.M)
COMMENTAIRE_JS = re.compile(r"^\s*\{?/\*[\s\S]*?\*/\}?|^\s*//.*$|\s//\s.*$", re.M)
# Next.js lit ces exports par leur nom, dans des fichiers qu'il trouve par le leur.
NEXT_FICHIER = re.compile(r"(?:^|/)(?:page|layout|route|template|default|loading|error|not-found|global-error|middleware|proxy|"
                          r"instrumentation(?:-client)?|sitemap|robots|manifest|(?:opengraph|twitter)-image|(?:apple-)?icon)\.[jt]sx?$")
NEXT_NOM = re.compile(r"(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|metadata|viewport|generate\w+|dynamic|dynamicParams|revalidate|"
                      r"runtime|maxDuration|fetchCache|preferredRegion|config|middleware|proxy|register|onRequestError|alt|size|"
                      r"contentType)$")
# Des méthodes que la bibliothèque standard appelle par leur nom.
APPELEES = re.compile(r"__\w+__$|(?:do|visit|handle|test)_|setUp|tearDown|log_message$|main$")
CHEMIN = re.compile(r"[\w@.\-]+(?:/[\w@.\-]+)*\.(?:md|py|tsx?|mjs|sh|json|csv|html|yml|txt|css|toml)$")
NOM = re.compile(r"(?=\w*[a-z0-9][A-Z_]|[A-Z]+_|_)[A-Za-z]\w{4,}(?:\(\))?$")
LIEU = re.compile(r"[\w@.\-]+(?:/[\w@.\-]+)*\.\w+")


def est_test(chemin):
    nom = os.path.basename(chemin)
    return nom.startswith("test_") or ".test." in nom or re.search(r"(?:^|/)tests?/", chemin) is not None


class Depot:
    """Les fichiers suivis par git, lus une fois."""

    def __init__(self, racine):
        self.racine = racine
        r = subprocess.run(["git", "-C", racine, "ls-files", "-z"], capture_output=True, text=True)
        if r.returncode:
            raise OSError(r.stderr.strip() or "git a échoué")
        self.fichiers = [f for f in r.stdout.split("\0") if f and os.path.isfile(os.path.join(racine, f))]
        self.lire = functools.lru_cache(maxsize=None)(self._lire)
        self.reglages = {}
        if REGLAGES in self.fichiers:
            try:
                self.reglages = json.loads(self.lire(REGLAGES))
            except ValueError as err:
                raise OSError("%s illisible : %s" % (REGLAGES, err))
        self.historique = HISTORIQUE + tuple(self.reglages.get("historique", ()))
        self.entrees = tuple(self.reglages.get("entrees", ()))
        self.code = [f for f in self.fichiers if f.endswith(CODE) and not f.startswith(self.historique) and f != REGLAGES
                     and not f.endswith("package-lock.json")]

    def _lire(self, chemin):
        with open(os.path.join(self.racine, chemin), encoding="utf-8", errors="replace") as f:
            return f.read()


def _docstrings(arbre):
    for n in ast.walk(arbre):
        corps = getattr(n, "body", None)
        if isinstance(corps, list) and corps and isinstance(corps[0], ast.Expr) \
                and isinstance(corps[0].value, ast.Constant) and isinstance(corps[0].value.value, str):
            yield id(corps[0].value)


def _python(texte):
    """(définitions {nom: ligne}, noms lus) d'un source Python."""
    arbre = ast.parse(texte)
    definis, lus, muettes = {}, set(), set(_docstrings(arbre))
    for n in arbre.body:
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            definis[n.name] = n.lineno
        if isinstance(n, ast.ClassDef):
            definis.update({m.name: m.lineno for m in n.body if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef))})
        for cible in n.targets if isinstance(n, ast.Assign) else [n.target] if isinstance(n, ast.AnnAssign) else []:
            definis.update({c.id: n.lineno for c in ast.walk(cible) if isinstance(c, ast.Name)})
    for n in ast.walk(arbre):
        if isinstance(n, ast.Name) and not isinstance(n.ctx, ast.Store):
            lus.add(n.id)
        elif isinstance(n, ast.Attribute):
            lus.add(n.attr)
        elif isinstance(n, ast.keyword) and n.arg:
            lus.add(n.arg)
        elif isinstance(n, ast.alias) and n.asname:
            lus.add(n.name)
        elif isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in muettes:
            lus.update(MOT.findall(n.value))
    return {k: v for k, v in definis.items() if not APPELEES.match(k)}, lus


def _js(texte):
    """(définitions {nom: ligne}, noms lus) d'un source JS ou TS."""
    definis = {m.group(1): texte.count("\n", 0, m.start(1)) + 1 for m in DEFINITION.finditer(texte)}

    def importe(m):
        return " ".join(re.findall(r"([\w$]+)\s+as\b", m.group(1) or ""))

    reste = IMPORT_JS.sub(importe, COMMENTAIRE_JS.sub("", texte))
    comptes = collections.Counter(MOT.findall(reste))
    comptes.subtract(m.group(1) for m in DEFINITION.finditer(reste))
    return definis, {nom for nom, n in comptes.items() if n > 0}


def code_mort(depot):
    """[{fichier, ligne, nom, etat, doc}] : « mort », rien ne le lit ; « seulement testé », des tests seuls."""
    definis, lus = [], {False: set(), True: set()}
    for f in depot.code:
        texte, test = depot.lire(f), est_test(f)
        try:
            siens, noms = _python(texte) if f.endswith(".py") else _js(texte) if f.endswith(JS) else ({}, set(MOT.findall(texte)))
        except SyntaxError:
            siens, noms = {}, set(MOT.findall(texte))
        lus[test] |= noms
        if not test and not (depot.entrees and f.startswith(depot.entrees)) and not f.endswith(".d.ts"):
            definis += [(f, ligne, nom) for nom, ligne in siens.items()
                        if not (NEXT_NOM.match(nom) and NEXT_FICHIER.search(f))]
    gardes = depot.reglages.get("mort", {})
    pages = [p for p in depot.fichiers if p.endswith(".md") and not p.startswith(depot.historique)]
    return [{"fichier": f, "ligne": ligne, "nom": nom, "etat": "seulement testé" if nom in lus[True] else "mort",
             "doc": [p for p in pages if re.search(r"(?<![\w$])%s(?![\w$])" % re.escape(nom), depot.lire(p))]}
            for f, ligne, nom in definis if nom not in lus[False] and nom not in gardes]


def _pages(depot):
    for p in depot.fichiers:
        if p.endswith(".md") and not p.startswith(depot.historique) and "/modeles/" not in p:
            yield p, re.split(r"^## Historique\b", depot.lire(p), maxsplit=1, flags=re.M)[0]


def doc_perimee(depot):
    """[{page, ligne, cite}] : un chemin ou un nom entre accents graves que plus aucun fichier ne porte."""
    texte_du_code = "\n".join(depot.lire(f) for f in depot.code)
    mots = set(MOT.findall(texte_du_code)) | {m for f in depot.fichiers for m in MOT.findall(f)}
    queues = {"/".join(f.split("/")[i:]) for f in depot.fichiers for i in range(f.count("/") + 1)}
    gardes, vus = depot.reglages.get("doc", {}), []
    for page, texte in _pages(depot):
        bloc = False
        for n, ligne in enumerate(texte.splitlines(), 1):
            if re.match(r"\s*(?:```|~~~)", ligne):
                bloc = not bloc
                continue
            for cite in [] if bloc else re.findall(r"`([^`]+)`", ligne):
                if cite in gardes:
                    continue
                if CHEMIN.match(cite):
                    absent = os.path.normpath(cite) not in queues and os.path.basename(cite) not in texte_du_code
                else:
                    absent = bool(NOM.match(cite)) and cite.rstrip("()") not in mots
                if absent:
                    vus.append({"page": page, "ligne": n, "cite": cite})
    return vus


def lire_rapport(sortie, racine=""):
    """{test: première ligne de l'échec, ou None} du rapport JSON de vitest ou jest, où qu'il commence dans la sortie.
    Un fichier rouge sans test (il ne compile pas) et une sortie sans rapport sont rouges à leur nom."""
    def premiere(texte):
        return (str(texte or "").strip().splitlines() or ["échec"])[0]

    for debut in re.finditer(r"^\{", sortie, re.M):
        try:
            fichiers = json.JSONDecoder().raw_decode(sortie, debut.start())[0]["testResults"]
        except (ValueError, KeyError, TypeError):
            continue
        lus = {}
        for f in fichiers:
            nom = os.path.relpath(f["name"], racine) if racine and os.path.isabs(f["name"]) else f["name"]
            siens = f.get("assertionResults") or []
            for t in siens:
                echec = t.get("status") == "failed"
                lus["%s :: %s" % (nom, t.get("fullName") or t.get("title"))] = premiere((t.get("failureMessages") or [""])[0]) if echec else None
            if f.get("status") == "failed" and not any(t.get("status") == "failed" for t in siens):
                lus["%s :: (fichier)" % nom] = premiere(f.get("message"))
        return lus or {"(suite)": "aucun test n'a tourné"}
    return {"(suite)": (sortie.strip().splitlines() or ["sans sortie"])[-1]}


def comparer(passages):
    """[{test, etat, rouges, passages, delai, echec}] des tests qui n'ont pas été verts partout."""
    vus = []
    for test in sorted(set().union(*passages)):
        echecs = [p[test] for p in passages if p.get(test)]
        if echecs:
            vus.append({"test": test, "etat": "rouge" if len(echecs) == len(passages) else "instable", "rouges": len(echecs),
                        "passages": len(passages), "delai": bool(DELAI.search(echecs[0])), "echec": echecs[0]})
    return vus


def tests_instables(depot, passages, choisis):
    """Lance la commande de tests du projet, `passages` fois, puis compare."""
    commande = depot.reglages.get("tests")
    if not commande:
        raise OSError("aucune commande de tests : écris `tests` dans %s (voir --help)" % REGLAGES)
    inconnus = [f for f in choisis if not any(d == f or d.endswith("/" + f) for d in depot.fichiers)]
    if inconnus:
        raise OSError("fichier de test introuvable : %s" % ", ".join(sorted(inconnus)))
    faits = []
    for n in range(passages):
        p = subprocess.run(["env", *shlex.split(commande), *choisis], cwd=depot.racine, stdout=subprocess.PIPE, text=True, errors="replace")
        faits.append(lire_rapport(p.stdout, os.path.realpath(depot.racine)))
        print("passage %d/%d : %d tests, %d rouges" % (n + 1, passages, len(faits[-1]), sum(map(bool, faits[-1].values()))),
              file=sys.stderr, flush=True)
    return comparer(faits)


def erreurs_repetees(depot, jour, jours, seuil=3):
    """[{lieu, findings, vu}] des fichiers nommés par `seuil` findings ou plus relevés sur la période."""
    depuis = (datetime.date.fromisoformat(jour) - datetime.timedelta(days=jours)).isoformat()
    par_lieu = collections.defaultdict(list)

    def entier(lieu):
        """Le chemin suivi que `lieu` abrège, s'il n'y en a qu'un."""
        siens = [f for f in depot.fichiers if f == lieu or f.endswith("/" + lieu)]
        return siens[0] if len(siens) == 1 else lieu

    registre = depot.reglages.get("findings", "roadmap/ROADMAP-findings.json")
    if not os.path.isfile(os.path.join(depot.racine, registre)):
        raise OSError("pas de registre des findings : %s (clé `findings` de %s)" % (registre, REGLAGES))
    for f in json.loads(depot.lire(registre)):
        if "n" in f and depuis <= f.get("releve", "") <= jour:
            for lieu in {entier(m) for m in LIEU.findall(f.get("objet", ""))}:
                par_lieu[lieu].append(f)
    return [{"lieu": lieu, "findings": [f["n"] for f in fs], "vu": [f["vu"] for f in fs]}
            for lieu, fs in sorted(par_lieu.items(), key=lambda p: (-len(p[1]), p[0])) if len(fs) >= seuil]


LIGNES = {
    "mort": lambda m: "%(fichier)s:%(ligne)d · %(nom)s · %(etat)s" % m + (" · doc : %s" % ", ".join(m["doc"]) if m["doc"] else ""),
    "doc": lambda p: "%(page)s:%(ligne)d · %(cite)s" % p,
    "tests": lambda t: "%(test)s · %(etat)s · rouge %(rouges)d fois sur %(passages)d · %(echec)s" % t,
    "erreurs": lambda e: "%s · %d findings (%s)\n  - %s" % (
        e["lieu"], len(e["findings"]), ", ".join("F%d" % n for n in e["findings"]), "\n  - ".join(v[:200] for v in e["vu"])),
}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("quoi", choices=sorted(LIGNES))
    p.add_argument("fichiers", nargs="*", help="tests : ces seuls fichiers de test")
    p.add_argument("--racine", default=".")
    p.add_argument("--passages", type=int, default=2)
    p.add_argument("--jours", type=int, default=30)
    p.add_argument("--jour", default=datetime.date.today().isoformat())
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    try:
        depot = Depot(a.racine)
        vus = {"mort": lambda: code_mort(depot), "doc": lambda: doc_perimee(depot),
               "tests": lambda: tests_instables(depot, a.passages, a.fichiers),
               "erreurs": lambda: erreurs_repetees(depot, a.jour, a.jours)}[a.quoi]()
    except OSError as err:
        print("entretien : %s" % err, file=sys.stderr)
        return 2
    print(json.dumps(vus, ensure_ascii=False, indent=1) if a.json else "\n".join(map(LIGNES[a.quoi], vus)) or "Rien.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
