#!/usr/bin/env python3
"""État des sessions de Maestro : chaque branche face à main (ses commits, ses conflits), les fichiers touchés par
deux branches à la fois, les tests, l'ordre de fusion proposé. Maestro le lit pour ranger sa liste
d'étapes (skill maestro, § 3 et 5) ; plus de carte HTML depuis #104. Rendu en texte ou en JSON.

  python3 etat_maestro.py DEPOT MAESTRO.json [--texte | --json]

MAESTRO.json (« - » : l'entrée standard), écrit par Maestro :
  {"base": "main", "taches": [{"id": 95, "titre": "Carte de Maestro", "branche": "feat/x",
   "tests": "verts" | "rouges" (absent : à lancer), "relue": true, "apres": [94], "pr": 18}]}

`pr` (le numéro de la PR, absent sans PR) : une branche à PR dont la dernière CI est verte (`tests: verts`) et
que main a dépassée sans conflit est « prête, main mêlé à la fusion » (#431) : GitHub fait la fusion
(`gh pr merge`), la CI de main teste le code mêlé, et la PR ne repasse pas pour un merge de main. Sans PR,
la branche reste « à mettre à jour » : le `merge --ff-only` de main l'exige.

Une branche qui code un rendu d'après une maquette (une page `maquettes*.html` et un fichier de rendu)
reste « prête, capture après publication » tant que son `fidelite.html` n'est pas complet (#357,
`fidelite.py`) : elle se fusionne et se publie, puisque le panneau ne montre qu'une version publiée,
et sa ligne se clôt à la publication, sa preuve partant en tâche à part, « Prouver la fidélité de #N »,
qui ne retient aucune autre tâche (#396, #455).

Lecture seule sur le dépôt : git log, merge-base, diff et merge-tree (conflits réels, git 2.38 et
plus ; plus ancien, ils sont dits inconnus). Rien n'est fusionné, aucun test n'est lancé. Code de
retour 2 sur un MAESTRO.json illisible, vide ou en double, sur un `id` d'un autre projet (RM-840 ; un tel
`apres` est laissé de côté), ou sur un dépôt ou une base introuvables.

Les branches, puis les paires de branches, se lisent en parallèle (fils) : même sortie qu'avant, bien plus vite.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import fidelite
import numeros

INTROUVABLE, RIEN, CONFLIT, INCONNU = "introuvable", "rien à fusionner", "conflit avec main", "conflits inconnus"
ROUGES, A_LANCER, A_RELIRE, RETARD, PRETE = "tests rouges", "tests à lancer", "à relire", "à mettre à jour", "prête"
FIDELITE = "prête, capture après publication"
PRETE_MELEE = "prête, main mêlé à la fusion"
HORS_ORDRE = (INTROUVABLE, RIEN)
SEP = "\x1f"
FORMAT_COMMIT = "%h" + SEP + "%an" + SEP + "%ct" + SEP + "%s"


class ErreurDepot(Exception):
    """Le dépôt, git ou la base ne se lisent pas : aucun état ne vaut."""


# ---------------------------------------------------------------- analyse (pure)


def paire(a, b):
    return tuple(sorted((a, b)))


def ids_de(apres, prefixe=None):
    """`apres` tel que Maestro l'écrit (liste, nombre seul, texte « 12,15 ») : des ids entiers, sans ceux d'un autre projet."""
    if apres is None or apres == "":
        return []
    brut = apres if isinstance(apres, list) else re.split(r"[,\s]+", str(apres))
    ids = []
    for x in brut:
        try:
            ids.append(int(numeros.numero_du_projet(str(x).strip(), prefixe)))  # « 2 », « #2 » ou « RM-2 » (#813)
        except (TypeError, ValueError):
            continue
    return ids


def id_de(valeur, prefixe=None):
    """L'`id` d'une tâche : son entier, la valeur telle quelle si ce n'est pas un numéro ; NumeroEtranger s'il est d'ailleurs."""
    try:
        return int(numeros.numero_du_projet(str(valeur).strip(), prefixe))
    except numeros.NumeroEtranger:  # un ValueError : à laisser passer (RM-840)
        raise
    except ValueError:
        return valeur


def vide():
    return {"existe": False, "avance": 0, "retard": 0, "fichiers": [], "conflits_main": [],
            "commits": [], "plus": 0, "moins": 0, "depart": None}


def analyser(entree, faits, conflits):
    """L'état des tâches à partir des faits git de chaque branche (`collecter`) et des conflits entre
    deux branches (clé : la paire triée de leurs noms ; valeur : fichiers en conflit, None si
    inconnu). Rend les tâches enrichies (etat, pret, partages), les fichiers touchés par deux
    branches ou en conflit entre deux, l'ordre de fusion et la boucle de dépendances s'il y en a."""
    base = entree.get("base") or "main"
    prefixe = entree.get("prefixe") or None
    # #813 : `id` comme `apres`, « RM-2 » vaut 2 ; un `id` qui n'est pas un numéro reste tel quel
    taches = [dict(t, id=id_de(t["id"], prefixe), apres=ids_de(t.get("apres"), prefixe)) for t in entree["taches"]]
    for t in taches:
        t["faits"] = dict(vide(), **(faits.get(t["branche"]) or {}))
    ids_entree = {t["id"] for t in taches}
    vivantes = [t for t in taches if t["faits"]["existe"] and t["faits"]["avance"] > 0]
    ids_vivants = {t["id"] for t in vivantes}
    # Une prérequise n'est fusionnée que si sa branche n'a plus rien à fusionner ; introuvable, elle attend.
    non_fusionnees = {t["id"] for t in taches if not (t["faits"]["existe"] and t["faits"]["avance"] == 0)}
    inconnus = any(t["faits"]["conflits_main"] is None for t in vivantes)

    par_fichier, en_conflit, verdicts = {}, {}, {}
    for t in vivantes:
        for f in t["faits"]["fichiers"]:
            par_fichier.setdefault(f, set()).add(t["id"])
    for i, a in enumerate(vivantes):
        for b in vivantes[i + 1:]:
            communs = set(a["faits"]["fichiers"]) & set(b["faits"]["fichiers"])
            cle = paire(a["branche"], b["branche"])
            if cle not in conflits and not communs:
                continue
            c = conflits.get(cle)
            ids = sorted((a["id"], b["id"]))
            if c is None:
                inconnus = True
                for f in communs:
                    verdicts.setdefault(f, []).append(None)
                continue
            for f in communs:
                verdicts.setdefault(f, []).append(f in c)
            for f in c:
                en_conflit.setdefault(f, []).append(ids)
                par_fichier.setdefault(f, set()).update(ids)
                verdicts.setdefault(f, []).append(True)
    chevauchements = []
    for f in sorted(par_fichier):
        qui = par_fichier[f]
        if len(qui) < 2 and f not in en_conflit:
            continue
        v = verdicts.get(f, [None])
        conflit = True if True in v else (None if None in v else False)
        chevauchements.append({"fichier": f, "ids": sorted(qui), "conflit": conflit,
                               "en_conflit": sorted(en_conflit.get(f, []))})
    partages = {f["fichier"] for f in chevauchements}

    for t in taches:
        fa = t["faits"]
        attend = [i for i in t["apres"] if i in non_fusionnees and i in ids_entree and i != t["id"]]
        tests = t.get("tests")
        if not fa["existe"]:
            etat = INTROUVABLE
        elif fa["avance"] == 0:
            etat = RIEN
        elif fa["conflits_main"]:
            etat = CONFLIT
        elif fa["conflits_main"] is None:
            etat = INCONNU
        elif attend:
            etat = "attend " + ", ".join(numeros.etiquette(i, prefixe) for i in attend)
        elif tests == "rouges":
            etat = ROUGES
        elif tests != "verts":
            etat = A_LANCER
        elif not t.get("relue"):
            etat = A_RELIRE
        elif fa.get("fidelite"):
            # #357 : un rendu codé d'après une maquette prouve sa fidélité ; #396 : après la
            # publication, seule version que le panneau montre. Il se fusionne et se publie.
            etat = FIDELITE
        elif fa["retard"] > 0 and t.get("pr"):
            # #431 : la dernière CI de la PR est verte et main a avancé sans conflit (vu plus haut) ;
            # gh pr merge mêle les deux, la CI de main en fait la preuve : pas de merge de main rejoué.
            etat = PRETE_MELEE
        elif fa["retard"] > 0:
            etat = RETARD
        else:
            etat = PRETE
        t["etat"] = etat
        t["pret"] = etat in (PRETE, FIDELITE, PRETE_MELEE)
        t["attend"] = attend
        t["partages"] = len([f for f in fa["fichiers"] if f in partages]) if t["id"] in ids_vivants else 0

    ordre, boucle = ordonner(taches)
    return {"base": base, "taches": taches, "chevauchements": chevauchements,
            "ordre": ordre, "boucle": boucle, "conflits_inconnus": inconnus, **({"prefixe": prefixe} if prefixe else {})}


def ordonner(taches):
    """L'ordre de fusion du § 5 de la skill : prête d'abord, ce qui débloque d'autres tâches, ce qui
    libère des fichiers partagés, la plus petite ; puis chaque tâche après ses prérequises de l'entrée.
    Rend aussi les ids pris dans une boucle de dépendances (rangés quand même, au plus tôt)."""
    cand = [t for t in taches if t["etat"] not in HORS_ORDRE]
    ids = {t["id"] for t in cand}
    debloque = {t["id"]: sum(1 for u in cand if t["id"] in u["apres"]) for t in cand}
    reste = sorted(cand, key=lambda t: (not t["pret"], -debloque[t["id"]], -t["partages"], len(t["faits"]["fichiers"]), t["id"]))
    ordre, boucle = [], set()
    while reste:
        libre = next((t for t in reste if all(i in ordre or i not in ids for i in t["apres"])), None)
        if libre is None:
            boucle.update(t["id"] for t in reste if any(i in ids and i not in ordre for i in t["apres"]))
            libre = reste[0]
        ordre.append(libre["id"])
        reste.remove(libre)
    return ordre, sorted(boucle)


# ---------------------------------------------------------------- faits git


def lancer_git(depot, *args):
    try:
        return subprocess.run(["git", "-C", depot, "-c", "core.quotePath=false", *args],
                              capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None


_MERGE_TREE = None


def merge_tree_ok():
    """git merge-tree --write-tree existe depuis git 2.38."""
    global _MERGE_TREE
    if _MERGE_TREE is None:
        r = lancer_git(".", "--version")
        m = re.search(r"(\d+)\.(\d+)", r.stdout if r else "")
        _MERGE_TREE = bool(m) and (int(m.group(1)), int(m.group(2))) >= (2, 38)
    return _MERGE_TREE


def conflits_entre(depot, a, b):
    """Les fichiers en conflit si on fusionnait b dans a ([] : fusion propre ; None : inconnu)."""
    if not merge_tree_ok():
        return None
    r = lancer_git(depot, "merge-tree", "--write-tree", "--name-only", "--no-messages", a, b)
    if r is None or r.returncode not in (0, 1):
        return None
    if r.returncode == 0:
        return []
    # Code 1 sans aucun nom : une référence invalide, pas un conflit lisible.
    return sorted({l for l in r.stdout.splitlines()[1:] if l.strip()}) or None


def commit_lu(ligne, cote):
    h, auteur, date, sujet = (ligne.split(SEP) + ["", "", "0", ""])[:4]
    return {"hash": h, "auteur": auteur, "date": int(date) if date.isdigit() else 0, "sujet": sujet, "cote": cote, "conflit": False}


def commits_de(depot, plage, cote, *chemins):
    r = lancer_git(depot, "log", "--format=" + FORMAT_COMMIT, plage, "--", *chemins)
    return [commit_lu(l, cote) for l in (r.stdout.splitlines() if r and r.returncode == 0 else []) if l]


def depart_de(depot, mb):
    """Le dernier commit commun à la base et à la branche (`mb`, son merge-base déjà calculé) : là où la branche est partie."""
    if not mb:
        return None
    un = lancer_git(depot, "log", "-1", "--format=" + FORMAT_COMMIT, mb)
    return commit_lu(un.stdout.strip(), "depart") if un and un.returncode == 0 and un.stdout.strip() else None


def fidelite_de(depot, b, fichiers):
    """Ce qui manque à la preuve de fidélité de la branche (#357) : vide si l'une de ses pages est complète."""
    pages = [f for f in fichiers if f.endswith("/" + fidelite.PAGE) or f == fidelite.PAGE]
    if not pages:
        return fidelite.manques(None, False)
    meilleurs = None
    for chemin in pages:
        r = lancer_git(depot, "show", "%s:%s" % (b, chemin))
        html = r.stdout if r and r.returncode == 0 else None
        image = fidelite.image_de(html) if html is not None else None
        dossier = chemin.rsplit("/", 1)[0] + "/" if "/" in chemin else ""
        vu = lancer_git(depot, "cat-file", "-e", "%s:%s%s" % (b, dossier, image)) if image is not None else None
        existe = vu is not None and vu.returncode == 0
        reste = fidelite.manques(html, existe)
        if not reste:
            return []
        meilleurs = meilleurs if meilleurs is not None else reste
    return meilleurs


def faits_de(depot, base, b):
    """Le travail d'une branche face à la base : ses faits git (`vide()` si elle n'existe pas). Le merge-base
    se calcule une fois ; l'avance et le retard se comptent sur les commits de chaque côté."""
    r = lancer_git(depot, "rev-parse", "--verify", "--quiet", b + "^{commit}")
    if r is None or r.returncode != 0:
        return vide()
    m = lancer_git(depot, "merge-base", base, b)
    mb = m.stdout.strip() if m and m.returncode == 0 else ""
    fichiers, plus, moins = [], 0, 0
    if mb:
        stat = lancer_git(depot, "diff", "--numstat", mb, b)
        for l in (stat.stdout.splitlines() if stat and stat.returncode == 0 else []):
            p, mo, nom = (l.split("\t", 2) + ["", "", ""])[:3]
            if not nom:
                continue
            fichiers.append(nom)
            plus += int(p) if p.isdigit() else 0
            moins += int(mo) if mo.isdigit() else 0
    cote_base = commits_de(depot, "%s..%s" % (b, base), "base")
    cote_branche = commits_de(depot, "%s..%s" % (base, b), "branche")
    avance, retard = len(cote_branche), len(cote_base)
    conflits_main = conflits_entre(depot, base, b) if avance else []
    if conflits_main:
        touchent = {c["hash"] for c in commits_de(depot, "%s..%s" % (b, base), "base", *conflits_main)}
        for c in cote_base:
            c["conflit"] = c["hash"] in touchent
    commits = sorted(cote_base + cote_branche, key=lambda c: -c["date"])
    faits = {"existe": True, "avance": avance, "retard": retard, "fichiers": sorted(fichiers),
             "conflits_main": conflits_main, "commits": commits, "plus": plus, "moins": moins,
             "depart": depart_de(depot, mb)}
    if fidelite.requise(fichiers):
        faits["fidelite"] = fidelite_de(depot, b, fichiers)
    return faits


def collecter(depot, entree):
    """Les faits git de chaque branche face à la base (avance, retard, fichiers, lignes, commits de
    chaque côté depuis le départ commun, conflits avec la base), et les conflits entre deux branches.
    Les branches, puis les paires, se lisent en parallèle (fils), la sortie restant dans l'ordre de l'entrée."""
    base = entree.get("base") or "main"
    r = lancer_git(depot, "rev-parse", "--git-dir")
    if r is None:
        raise ErreurDepot("git introuvable")
    if r.returncode != 0:
        raise ErreurDepot("%s n'est pas un dépôt git" % depot)
    r = lancer_git(depot, "rev-parse", "--verify", "--quiet", base + "^{commit}")
    if r is None or r.returncode != 0:
        raise ErreurDepot("base %s introuvable dans %s" % (base, depot))
    merge_tree_ok()  # remplit le global avant les fils
    distinctes = []
    for t in entree["taches"]:
        if t["branche"] not in distinctes:
            distinctes.append(t["branche"])
    faits = {}
    if distinctes:
        with ThreadPoolExecutor(max_workers=min(8, len(distinctes))) as pool:
            for b, f in zip(distinctes, pool.map(lambda b: faits_de(depot, base, b), distinctes)):
                faits[b] = f
    vivantes = [b for b, f in faits.items() if f["existe"] and f["avance"]]
    paires = [(a, b) for i, a in enumerate(vivantes) for b in vivantes[i + 1:]]
    conflits = {}
    if paires:
        with ThreadPoolExecutor(max_workers=min(8, len(paires))) as pool:
            for (a, b), c in zip(paires, pool.map(lambda p: conflits_entre(depot, p[0], p[1]), paires)):
                conflits[paire(a, b)] = c
    return faits, conflits


# ---------------------------------------------------------------- rendus


def tests_dits(t):
    return {"verts": "verts", "rouges": "rouges"}.get(t.get("tests"), "à lancer")


def dans_l_ordre(analyse):
    par_id = {t["id"]: t for t in analyse["taches"]}
    rang = {i: n + 1 for n, i in enumerate(analyse["ordre"])}
    return [(rang.get(t["id"]), t) for t in [par_id[i] for i in analyse["ordre"]] + [t for t in analyse["taches"] if t["id"] not in rang]]


def verdict(f, prefixe=None):
    """Le mot d'un fichier partagé : la ou les paires en conflit, sinon fusion propre ou inconnu."""
    if f["conflit"]:
        return "conflit entre " + ", ".join("%s et %s" % tuple(numeros.etiquette(i, prefixe) for i in p) for p in f["en_conflit"])
    return "conflit inconnu" if f["conflit"] is None else "fusion propre"


def cellule(x):
    return re.sub(r"\s+", " ", str(x)).replace("|", "/").strip()


def texte(analyse):
    """Le repli pour le terminal : le même état en tableau Markdown."""
    base = analyse["base"]
    nom = lambda i: numeros.etiquette(i, analyse.get("prefixe"))  # noqa: E731 : RM-1 avec un préfixe, #1 sans (#813)
    out = ["| Ordre | Tâche | Titre | Branche | Face à %s | Tests | État |" % base, "|---|---|---|---|---|---|---|"]
    for rang, t in dans_l_ordre(analyse):
        fa = t["faits"]
        face = "introuvable" if not fa["existe"] else "+%d / -%d commits, +%d -%d lignes" % (fa["avance"], fa["retard"], fa["plus"], fa["moins"])
        out.append("| %s | %s | %s | %s | %s | %s | %s |" % (
            rang or "-", nom(t["id"]), cellule(t.get("titre") or ""), cellule(t["branche"]), face, tests_dits(t), t["etat"]))
    out.append("")
    if analyse["chevauchements"]:
        out.append("Fichiers touchés par deux branches :")
        for f in analyse["chevauchements"]:
            out.append("- %s : %s (%s)" % (f["fichier"], ", ".join(nom(i) for i in f["ids"]), verdict(f, analyse.get("prefixe"))))
    else:
        out.append("Aucun fichier touché par deux branches.")
    out.append("")
    sans_preuve = [t for t in analyse["taches"] if t["etat"] == FIDELITE]
    if sans_preuve:
        out.append("Fidélité à la maquette (#357, #396, #455) : fusionne et publie aussitôt, close la ligne à la publication, "
                   "ouvre sa preuve à part « Prouver la fidélité de #N sur la X.Y.Z » (attend:<personne>, après:-), renvoie la "
                   "version et ce numéro à la session pour la capture :")
        for t in sans_preuve:
            out.append("- %s : %s (%s)" % (nom(t["id"]), FIDELITE, " ; ".join(t["faits"]["fidelite"])))
        out.append("")
    out.append("Ordre de fusion proposé : %s" % (", ".join(nom(i) for i in analyse["ordre"]) or "aucune branche à fusionner"))
    if analyse["boucle"]:
        out.append("Dépendances en boucle : %s" % ", ".join(nom(i) for i in analyse["boucle"]))
    if analyse["conflits_inconnus"]:
        out.append("Certains conflits sont inconnus : git 2.38 ou plus les calcule.")
    return "\n".join(out)


# ---------------------------------------------------------------- ligne de commande


def lire_entree(chemin):
    if chemin == "-":
        return json.load(sys.stdin)
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


def doublon(taches, prefixe=None):
    """Le message d'une tâche ou d'une branche donnée deux fois, sinon None."""
    vus_ids, vues = set(), set()
    for t in taches:
        if t["id"] in vus_ids:
            return "%s donné pour deux tâches" % numeros.etiquette(t["id"], prefixe)
        if t["branche"] in vues:
            return "branche %s donnée pour deux tâches" % t["branche"]
        vus_ids.add(t["id"])
        vues.add(t["branche"])
    return None


def main(argv=None):
    p = argparse.ArgumentParser(description="État des sessions de Maestro : texte ou JSON.")
    p.add_argument("depot")
    p.add_argument("entree")
    g = p.add_mutually_exclusive_group()
    g.add_argument("--texte", action="store_const", const="texte", dest="rendu")
    g.add_argument("--json", action="store_const", const="json", dest="rendu")
    a = p.parse_args(argv)
    try:
        entree = lire_entree(a.entree)
        taches = entree.get("taches") if isinstance(entree, dict) else None
    except (OSError, ValueError) as err:
        print("%s illisible : %s" % (a.entree, err), file=sys.stderr)
        return 2
    if not taches or not all(isinstance(t, dict) and "id" in t and t.get("branche") for t in taches):
        print("%s : aucune tâche dans l'entrée (chaque tâche porte id et branche)" % a.entree, file=sys.stderr)
        return 2
    # #813 : le préfixe de numéro du projet, que l'entrée peut aussi donner (`prefixe`) ; il vient du dépôt sinon
    entree.setdefault("prefixe", numeros.prefixe_du_projet(a.depot)) if isinstance(entree, dict) else None
    try:  # les `id` normalisés avant le doublon : « RM-1 » et 1 sont la même tâche (RM-840)
        taches = [dict(t, id=id_de(t["id"], entree.get("prefixe"))) for t in taches]
    except numeros.NumeroEtranger as err:
        print("%s : %s" % (a.entree, err), file=sys.stderr)
        return 2
    double = doublon(taches, entree.get("prefixe"))
    if double:
        print("%s : %s" % (a.entree, double), file=sys.stderr)
        return 2
    try:
        faits, conflits = collecter(a.depot, entree)
    except ErreurDepot as err:
        print(str(err), file=sys.stderr)
        return 2
    analyse = analyser(entree, faits, conflits)
    if a.rendu == "json":
        print(json.dumps(analyse, ensure_ascii=False, indent=2))
    else:
        print(texte(analyse))
    return 0


if __name__ == "__main__":
    sys.exit(main())
