#!/usr/bin/env python3
"""La série de fusions qu'une CI de main rouge met en cause, et comment trouver la fautive (#431).

Maestro fusionne plusieurs branches prêtes l'une après l'autre sans attendre la CI de main entre elles,
puis lit une seule CI de main, celle du dernier envoi (le `concurrency` de main remplace le passage qui
attend). Rouge, il arrête les fusions suivantes et lance ce script :

  python3 serie_main.py DEPOT AVANT [APRES] [--echec FICHIER ...] [--cloud] [--json]

AVANT : le dernier commit de main dont la CI est verte (avant la série) ; APRES : la tête de main lue rouge
(défaut : origin/main). --echec : les fichiers de test que la CI rouge nomme (`gh run view <id>
--log-failed`). --cloud (#450) : les prend dans le dernier résultat de la suite de main lancée en session cloud
(`suite_cloud.py`, commentaire de l'issue « Suite de main »), celui d'APRES ; il s'ajoute à --echec. Le script liste les commits de main entre les deux (premier parent, du plus ancien au plus
récent), chacun avec sa PR et sa branche quand c'est une fusion de PR, et les fichiers qu'il change (un seul `git log
-m --first-parent --name-only`, une fusion étant lue face à son premier parent). Il
désigne la fautive :

- une seule fusion de PR dans la série : c'est elle, sans bissection ;
- sinon, la bissection : rejouer les seuls tests en échec sur le commit du milieu (une copie détachée,
  `git worktree add --detach`, puis `tools/un_test.sh` ou `python3`), rouge : la fautive est à ce commit ou
  avant ; vert : après. Le script donne le commit à essayer d'abord, et les fusions qui touchent un
  fichier en échec, à essayer en premier.

La fautive repart à sa session, le job et le test nommés ; une fautive verte seule et rouge après la
précédente vient d'un mélange : sa session fusionne main dans sa branche et corrige. Lecture seule sur le
dépôt : rien n'est fusionné, annulé ni lancé. Code de retour 2 sur un dépôt ou un commit introuvables.

Livrer en série (#804) : le gardien réunit toutes les PR prêtes, les fusionne l'une après l'autre, puis lance une
seule suite de main et une seule publication, et clôt chaque ligne avec la même version.

  python3 serie_main.py livrer DEPOT --id N [--id M ...] [--json]
  python3 serie_main.py relancer [--ecoulee SECONDES] [--journal FICHIER] [--projet NOM]

`livrer` lit DEPOT/roadmap/ROADMAP.md (ou DEPOT/ROADMAP.md) et écrit le plan de la série : l'ordre (`prio:oui`
d'abord, puis un prérequis avant la task qui l'attend par `après:`, sinon l'ordre donné), les gestes par PR (prendre,
relire, fusionner), la suite de main, le message de `release.py release` qui cite chaque task dans sa parenthèse (son
`livré:`, #686), puis une clôture par ligne. Une task close ou absente ne part pas (`refusees`). Lecture seule.
`relancer` dit si une suite du Mac en cours depuis SECONDES s'arrête pour reprendre avec une PR devenue prête : oui
dans sa première moitié (durée typique : la médiane des dernières suites de main du projet au journal de la file du
Mac, `history.tsv`), code 0 ; non, code 1 : la PR attend la série suivante.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numeros  # noqa: E402

SEP = "\x1f"
DEBUT = "\x1e"  # début d'un enregistrement du `git log` de collecter
FUSION_PR = re.compile(r"^Merge pull request #(\d+) from [^/\s]+/(\S+)")
SQUASH_PR = re.compile(r"\(#(\d+)\)$")
GITHUB = "noreply@github.com"  # qui committe une fusion faite sur GitHub ; un commit d'ici cite souvent une task « (#N) »


class ErreurDepot(Exception):
    """Le dépôt ou un commit ne se lisent pas."""


# ---------------------------------------------------------------- analyse (pure)


def lire_commit(sha, sujet, fichiers, squash=False):
    """`squash` : un commit d'un seul parent fait par GitHub, dont le sujet finit par le numéro de sa PR (RM-894)."""
    m = FUSION_PR.match(sujet)
    s = SQUASH_PR.search(sujet) if squash and not m else None
    return {"sha": sha, "court": sha[:7], "sujet": sujet, "pr": int((m or s).group(1)) if m or s else None,
            "branche": m.group(2) if m else None, "fichiers": sorted(fichiers)}


def analyser(commits, echecs=()):
    """La série (du plus ancien au plus récent) et la fautive ou le plan de bissection."""
    echecs = set(echecs)
    fusions = [c for c in commits if c["pr"]]
    for c in commits:
        c["touche_echec"] = sorted(echecs & set(c["fichiers"]))
    if not commits:
        return {"commits": [], "fautive": None, "milieu": None, "a_essayer": [],
                "avis": "aucun commit entre les deux : la CI rouge ne vient pas d'une fusion de cette série"}
    if len(fusions) == 1:
        return {"commits": commits, "fautive": fusions[0]["sha"], "milieu": None, "a_essayer": [],
                "avis": "une seule fusion dans la série : #PR %d (%s) est la fautive" % (
                    fusions[0]["pr"], fusions[0]["branche"] or fusions[0]["sujet"])}
    milieu = commits[(len(commits) - 1) // 2]
    a_essayer = [c["sha"] for c in fusions if c["touche_echec"]]
    return {"commits": commits, "fautive": None, "milieu": milieu["sha"], "a_essayer": a_essayer,
            "avis": "bissection : rejoue les tests en échec sur %s ; rouge, la fautive est à ce commit ou avant ; vert, après" % milieu["court"]}


# ---------------------------------------------------------------- série (#804)

LIGNE = re.compile(r"^- \[( |x|X)\] (.*)$")
DUREE_SUITE_DEFAUT = 540  # s : une suite de main au Mac, journal du 2026-12-19 (524 à 556 s)
JOURNAL = os.path.expanduser("~/.claude/locks/heavy-tests/mac/history.tsv")


def lignes_roadmap(texte, prefixe=None):
    """{id: {"close", "nom", "axe", "cles"}} des lignes de la roadmap (dernier bloc `[…]` entre accents graves)."""
    out = {}
    for brut in texte.splitlines():
        m = LIGNE.match(brut.rstrip())
        if not m or not m.group(2).endswith("]`"):
            continue
        reste = m.group(2)
        i = reste.rfind("`[")
        if i < 0:
            continue
        cles, axe = {}, ""
        for n, champ in enumerate(reste[i + 2:-2].split("|")):
            champ = champ.strip()
            if ":" in champ:
                k, v = champ.split(":", 1)
                cles[k.strip()] = v.strip()
            elif n == 0:
                axe = champ
        numeros.normaliser_champs(cles, prefixe)
        if "id" in cles:
            out[cles["id"]] = {"close": m.group(1) != " ", "nom": cles.get("nom") or reste[:i].strip(),
                               "axe": axe, "cles": cles}
    return out


def _apres(cles, prefixe=None):
    out = []
    for a in re.split(r"[,\s]+", cles.get("après", "")):
        if a.strip() in ("", "-"):
            continue
        try:
            out.append(numeros.numero_du_projet(a.strip(), prefixe))
        except numeros.NumeroEtranger:  # RM-840 : le numéro d'un autre projet n'est pas un prérequis d'ici
            pass
    return out


def plan_serie(texte_roadmap, ids, prefixe=None):
    """Le plan d'une série : ordre, une suite, une publication (son message), une clôture par ligne."""
    lignes = lignes_roadmap(texte_roadmap, prefixe)
    vus, retenues, refusees = set(), [], []
    for i in ids:
        etranger = False
        try:  # #813 : « RM-795 » vaut « 795 » ; RM-840 : un préfixe d'un autre projet est refusé en le disant
            i = numeros.numero_du_projet(str(i), prefixe).lstrip("#")
        except numeros.NumeroEtranger:
            ref = numeros.ref_tache(str(i))
            i, etranger = numeros.etiquette(ref[1], ref[0]), True
        if i in vus:
            continue
        vus.add(i)
        l = lignes.get(i)
        if etranger:
            refusees.append({"id": i, "raison": "task d'un autre projet, celui-ci numérote en %s" % prefixe})
        elif l is None:
            refusees.append({"id": i, "raison": "pas ouverte dans la roadmap"})
        elif l["close"]:
            refusees.append({"id": i, "raison": "déjà close"})
        else:
            retenues.append(i)
    # prio:oui d'abord, l'ordre donné ensuite ; puis un prérequis de la série passe avant qui l'attend.
    ordre = sorted(retenues, key=lambda i: (lignes[i]["cles"].get("prio") != "oui", retenues.index(i)))
    place = True
    while place:
        place = False
        for n, i in enumerate(ordre):
            for a in _apres(lignes[i]["cles"], prefixe):
                if a in ordre and ordre.index(a) > n:
                    ordre.remove(a)
                    ordre.insert(n, a)
                    place = True
                    break
            if place:
                break
    message = " ; ".join("%s : %s (%s)" % (lignes[i]["axe"] or "roadmap", lignes[i]["nom"], numeros.etiquette(i, prefixe))
                         for i in ordre)
    return {"ordre": ordre, "refusees": refusees, "suites": 1 if ordre else 0, "publications": 1 if ordre else 0,
            "message": message,
            "fusions": [{"id": i, "branche": lignes[i]["cles"].get("branche")} for i in ordre],
            "clotures": [{"id": i, "nom": lignes[i]["nom"]} for i in ordre],
            **({"prefixe": prefixe} if prefixe else {})}


def relancer_suite(ecoulee_s, typique_s):
    """Vrai quand une suite en cours depuis `ecoulee_s` s'arrête pour reprendre avec une PR de plus : dans sa première
    moitié, relancer coûte moins que finir puis refaire une série (somme des attentes, spec de #804)."""
    return 0 <= ecoulee_s < typique_s / 2


def duree_typique(journal, projet, n=5):
    """La médiane des `n` dernières suites de main du projet au journal de la file du Mac, sinon la valeur par défaut."""
    durees = []
    for ligne in journal.splitlines():
        c = ligne.split("\t")
        if len(c) >= 9 and c[6] == "main" and c[7] == projet and "rejouer_delais" in c[8] and c[3].isdigit():
            durees.append(int(c[3]))
    durees = sorted(durees[-n:])
    return durees[len(durees) // 2] if durees else DUREE_SUITE_DEFAUT


def texte_serie(p, depot):
    # RM-815 avec un préfixe, #815 sans (#813) ; une référence refusée (autre préfixe) se cite telle quelle
    nom = lambda i: numeros.etiquette(i, p.get("prefixe")) if i.isdigit() else i  # noqa: E731
    if not p["ordre"]:
        return "Rien à livrer : " + ", ".join("%s %s" % (nom(r["id"]), r["raison"]) for r in p["refusees"])
    out = ["Série de %d task(s), une suite de main et une publication pour toutes (#804) :" % len(p["ordre"])]
    for n, f in enumerate(p["fusions"], 1):
        out.append("%d. %s (%s) : prise_pr.py prendre, controle_prete.py --pr N --renvoyer, relecture, "
                   "gh pr merge --match-head-commit, etape fusionnee"
                   % (n, nom(f["id"]), f["branche"] or "branche ?"))
    out.append("Puis une suite de main sur la tête de la série (suite_cloud.py brief, sinon rejouer_delais.py au Mac) ;"
               " rien ne se fusionne d'ici la publication (serie_main.py relancer pour une PR prête entre-temps).")
    out.append("Puis une publication : python3 tools/release.py release patch|minor \"%s\"" % p["message"])
    out.append("Puis une clôture par ligne, même version : " + ", ".join(nom(c["id"]) for c in p["clotures"])
               + " (tasks.py, etape publiee, lacher), et une ligne à Maestro par task.")
    for r in p["refusees"]:
        out.append("Hors série : %s, %s." % (nom(r["id"]), r["raison"]))
    return "\n".join(out)


def _main_livrer(argv):
    p = argparse.ArgumentParser(prog="serie_main.py livrer", description="Le plan d'une série de livraison (#804).")
    p.add_argument("depot")
    p.add_argument("--id", action="append", default=[], required=True)
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    for chemin in (os.path.join(a.depot, "roadmap", "ROADMAP.md"), os.path.join(a.depot, "ROADMAP.md")):
        if os.path.isfile(chemin):
            with open(chemin, encoding="utf-8") as f:
                plan = plan_serie(f.read(), a.id, numeros.prefixe_du_projet(a.depot))
            break
    else:
        print("roadmap introuvable dans %s" % a.depot, file=sys.stderr)
        return 2
    print(json.dumps(plan, ensure_ascii=False, indent=2) if a.json else texte_serie(plan, a.depot))
    return 0 if plan["ordre"] else 1


def _main_relancer(argv):
    p = argparse.ArgumentParser(prog="serie_main.py relancer", description="Relancer la suite en cours ? (#804)")
    p.add_argument("--ecoulee", type=float, required=True, help="secondes depuis le départ de la suite")
    p.add_argument("--journal", default=JOURNAL)
    p.add_argument("--projet", default="Roadmap")
    a = p.parse_args(argv)
    try:
        with open(a.journal, encoding="utf-8") as f:
            journal = f.read()
    except OSError:
        journal = ""
    typique = duree_typique(journal, a.projet)
    oui = relancer_suite(a.ecoulee, typique)
    print("%s : suite en cours depuis %d s sur %d s typiques%s" % (
        "relancer" if oui else "laisser finir", a.ecoulee, typique,
        " ; arrête-la, fusionne la PR prête, relance-la" if oui else " ; la PR prête attend la série suivante"))
    return 0 if oui else 1


# ---------------------------------------------------------------- faits git


def git(depot, *args):
    try:
        r = subprocess.run(["git", "-C", depot] + list(args), capture_output=True, text=True)
    except OSError as err:
        raise ErreurDepot("git introuvable : %s" % err)
    if r.returncode != 0:
        raise ErreurDepot("git %s : %s" % (" ".join(args), r.stderr.strip() or "échec"))
    return r.stdout


def collecter(depot, avant, apres):
    for ref in (avant, apres):
        git(depot, "rev-parse", "--verify", "--quiet", ref + "^{commit}")
    # Un seul `git log` donne les commits et leurs fichiers : `-m --first-parent` compare une fusion à son
    # premier parent (comme `git diff sha^1 sha`), et DEBUT ouvre chaque enregistrement.
    log = git(depot, "log", "--first-parent", "-m", "--reverse", "--name-only",
              "--format=" + DEBUT + SEP.join(("%H", "%P", "%ce", "%s")), "%s..%s" % (avant, apres))
    commits = []
    for bloc in log.split(DEBUT):
        lignes = bloc.splitlines()
        if not lignes or SEP not in lignes[0]:
            continue
        sha, parents, committeur, sujet = lignes[0].split(SEP, 3)
        commits.append(lire_commit(sha, sujet, [n for n in lignes[1:] if n.strip()],
                                   squash=committeur == GITHUB and len(parents.split()) == 1))
    return commits


# ---------------------------------------------------------------- rendu


def texte(analyse, depot, echecs):
    out = []
    for n, c in enumerate(analyse["commits"], 1):
        quoi = "fusion de la PR %d (%s)" % (c["pr"], c["branche"]) if c["pr"] else "commit"
        marque = " ← touche %s" % ", ".join(c["touche_echec"]) if c["touche_echec"] else ""
        out.append("%d. %s %s : %s, %d fichier(s)%s" % (n, c["court"], quoi, c["sujet"], len(c["fichiers"]), marque))
    out.append("")
    out.append(analyse["avis"] + ".")
    if analyse["milieu"]:
        essai = (analyse["a_essayer"] or [analyse["milieu"]])[0]
        tests = " ".join(echecs) if echecs else "<les tests en échec>"
        out.append("Essai : git -C %s worktree add --detach <brouillon>/bissect-%s %s, puis dans ce dossier "
                   "tools/un_test.sh %s (un test Python : python3 <fichier>), puis git -C %s worktree remove <dossier>."
                   % (depot, essai[:7], essai, tests, depot))
        if analyse["a_essayer"]:
            out.append("À essayer d'abord : %s, qui touche un fichier en échec." % ", ".join(s[:7] for s in analyse["a_essayer"]))
    return "\n".join(out)


def echecs_cloud(depot, apres, run=None):
    """(fichiers en échec, note) du dernier résultat cloud de la suite de main pour APRES (#450)."""
    import suite_cloud
    try:
        sha = git(depot, "rev-parse", "--verify", "--quiet", apres + "^{commit}").strip()
    except ErreurDepot:
        sha = None
    d, raison = suite_cloud.resultat(depot, sha, run=run)
    if not d:
        return [], "suite cloud : %s ; --echec seul compte" % raison
    if d["etat"] != "rouge":
        return [], "suite cloud %s sur %s : aucun échec à reprendre" % (d["etat"], str(d.get("sha"))[:7])
    return list(d["echecs"]), "suite cloud rouge sur %s (%s) : %s" % (
        str(d.get("sha"))[:7], d.get("url") or "?", ", ".join(d["echecs"]) or "aucun fichier nommé")


def main(argv=None, run=None):
    argv = sys.argv[1:] if argv is None else list(argv)
    if argv[:1] == ["livrer"]:
        return _main_livrer(argv[1:])
    if argv[:1] == ["relancer"]:
        return _main_relancer(argv[1:])
    p = argparse.ArgumentParser(description="La série de fusions qu'une CI de main rouge met en cause (#431).")
    p.add_argument("depot")
    p.add_argument("avant")
    p.add_argument("apres", nargs="?", default="origin/main")
    p.add_argument("--echec", nargs="*", default=[])
    p.add_argument("--cloud", action="store_true")
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    try:
        commits = collecter(a.depot, a.avant, a.apres)
    except ErreurDepot as err:
        print(str(err), file=sys.stderr)
        return 2
    if a.cloud:
        echecs, note = echecs_cloud(a.depot, a.apres, run=run)
        print(note, file=sys.stderr)
        a.echec = list(a.echec) + [e for e in echecs if e not in a.echec]
    analyse = analyser(commits, a.echec)
    print(json.dumps(analyse, ensure_ascii=False, indent=2) if a.json else texte(analyse, a.depot, a.echec))
    return 0


if __name__ == "__main__":
    sys.exit(main())
