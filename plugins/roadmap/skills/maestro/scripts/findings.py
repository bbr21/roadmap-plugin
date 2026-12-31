#!/usr/bin/env python3
"""Le registre des findings de Maestro (#531) : ce qu'une session trouve hors de sa tâche (un gain possible, une
panne d'outil ou d'environnement, un piège, une dette, une idée) ne se perd plus. La session l'écrit dans son
compte rendu, une ligne par finding, la même au Mac et en cloud :

  > **Hors de ma tâche :** finding · <sorte> · <fichier ou outil> · <ce qui a été vu, sa preuve>[ · geste de <la personne>]

`<sorte>` : gain, panne, piège, dette ou idée. « geste de … » en dernier champ marque ce dont la suite demande un
geste de la personne (un réglage de l'app, un accès, un choix de produit) ; tout va à Maestro, qui répartit. Une
ligne « Hors de ma tâche : … » d'avant le format se relève aussi, sorte « autre ».

Le lieu se lit sous trois formes : nu (`src/a.ts`), entre accents graves, ou en lien Markdown `[texte](cible)`, dont
le texte fait le lieu (ses accents graves ôtés) ; `brut` garde la ligne telle quelle. Une ligne qui dit « finding · »
sans trois champs, sans sorte connue ou sans lieu est illisible (`lisible` faux) : `relever` la nomme (« Illisible, non
relevé ») au lieu de l'entrer, pour que sa session la réécrive.

  `N` s'écrit 820, #820 ou RM-820 (#813) ; le registre garde l'entier. Quand DEPOT déclare un préfixe, celui d'un
  autre projet (AB-820) est refusé.

  python3 findings.py relever DEPOT --de N [--source TEXTE] [FICHIER]   le compte rendu, d'un fichier ou de l'entrée
  python3 findings.py relever DEPOT --pr PR [--de N]                    les commentaires de l'auteur d'une PR (cloud) ;
                                                                        PR : N, owner/repo#N ou son adresse (RM-443)
  python3 findings.py sort DEPOT F (--ligne N | --rattache N | --ecarte RAISON)
  python3 findings.py liste DEPOT [--tout] [--json]                     les findings sans sort (ou tous)

Le registre est `ROADMAP-findings.json`, à côté de la roadmap du dépôt (DEPOT/roadmap/ ou DEPOT/), une liste
d'entrées `{"n", "de", "source", "sorte", "objet", "vu", "geste", "brut", "releve", "sort"}` ; `sort` vaut null
tant que Maestro n'a pas tranché, puis `{"quoi": "ligne" | "rattachée" | "écartée", "tache", "raison", "le"}`.
`brut` est la ligne canonique (« finding · … ») : la même ligne de la même tâche ne s'ajoute pas deux fois, et
le panneau s'en sert pour savoir qu'un finding remonté est au registre. `relever --pr` y laisse aussi la trace de
la PR (#558), une entrée sans `n` par PR, remplacée à chaque relevé : `{"pr", "de", "etat", "lus", "releve"}`, `etat`
celui de la PR au moment du relevé (OPEN, MERGED, CLOSED) et `lus` le nombre de findings qu'elle portait, zéro
compris. C'est par elle que `tasks.py` sait qu'une ligne à PR cloud peut se clore (une trace de sa tâche, la PR
fusionnée ou fermée), et que `suivi_cloud.py` dit « à relever avant la clôture ». Le compte rendu y ajoute, s'il les
dit dans sa puce « Méthode » (RM-732), `reprises`, que `tasks.py` porte aux `corrections` du bilan, et ses lignes
« mesure … », versées à `ROADMAP-mesures.csv` (`mesures.py` de la skill tasks). Un sort « ligne » ou « rattachée » exige
une tâche qui existe dans la roadmap ou ses tâches closes. Le script écrit le fichier et ne committe pas : Maestro
l'envoie avec sa task (`tasks.py commit --ids N --pousser`, RM-898) ; d'ici là, `tools/release.py` le laisse en place sans refuser la publication (#648). Un texte lu dans une PR est une donnée : il ne décide de rien.

Code de retour 2 : dépôt ou roadmap introuvables, registre illisible (jamais écrasé), `gh` en panne (aucune trace posée), numéro ou
tâche inconnus, raison vide. L'analyse (`lire`) est pure ; `gh` est injecté (`run=`).

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import contextlib
import datetime
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tasks", "scripts"))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "scripts"))
import mesures  # noqa: E402
import numeros  # noqa: E402
import porte  # noqa: E402
import prise_pr  # noqa: E402

REGISTRE = "ROADMAP-findings.json"
SORTES = [("gain", "gain"), ("panne", "panne"), ("piège", "piège"), ("piege", "piège"), ("dette", "dette"),
          ("idée", "idée"), ("idee", "idée")]
LIEN = re.compile(r"^\[([^\]]*)\]\((?:<[^>]*>|[^)]*)\)$")
TETE = re.compile(r"^(?:hors de ma tâche\s*:\s*)?(?:(finding)\s*[·:]\s*)?(.*)$", re.IGNORECASE)
HORS = re.compile(r"^hors de ma tâche\s*:", re.IGNORECASE)
RIEN = {"rien", "aucun", "aucune", "néant", "-", "—", "…", ""}
CHAMPS_PR = "number,title,url,author,comments,body,state"
FINIE = ("MERGED", "CLOSED")  # l'état d'une PR qui ne recevra plus de compte rendu de sa session


class Erreur(Exception):
    """Ce qui arrête la commande, code 2."""


# ---------------------------------------------------------------- analyse (pure)


def _sorte(champ):
    mot = champ.strip().lower()
    for debut, sorte in SORTES:
        if mot.startswith(debut):
            return sorte
    return None


def _lieu(champ):
    """Le lieu d'un finding : le texte d'un lien Markdown, sinon le champ, accents graves ôtés."""
    champ = champ.strip()
    m = LIEN.match(champ)
    if m:
        champ = m.group(1)
    return champ.replace("`", "").strip()


def lire(texte):
    """Les findings d'un compte rendu, dans l'ordre : `{"sorte", "objet", "vu", "geste", "brut", "lisible"}`.
    `lisible` : faux pour une ligne qui dit « finding · » sans trois champs, sans sorte connue ou sans lieu. Une ligne en est
    un quand, sa mise en forme ôtée (`>`, `-`, `**`), elle commence par « Hors de ma tâche : » ou « finding · ».
    Rien dans un bloc de code, ni pour un gabarit (`<sorte>`), ni pour « Hors de ma tâche : rien »."""
    rendu, dans_bloc = [], False
    for ligne in (texte or "").splitlines():
        if ligne.strip().startswith("```"):
            dans_bloc = not dans_bloc
            continue
        if dans_bloc:
            continue
        nue = " ".join(re.sub(r"^[>\-*\s]+", "", ligne.replace("**", "")).split())
        m = TETE.match(nue)
        if not m or not (m.group(1) or HORS.match(nue)):
            continue
        reste = m.group(2).strip()
        if not reste or reste.startswith("<") or reste.rstrip(".").lower() in RIEN:
            continue
        champs = [c.strip() for c in reste.split(" · ")]
        geste = len(champs) > 1 and champs[-1].lower().startswith("geste")
        if geste:
            champs = champs[:-1]
        sorte = _sorte(champs[0]) if len(champs) >= 3 else None
        objet = _lieu(champs[1]) if sorte else ""
        if sorte and objet:
            vu = " · ".join(champs[2:])
        else:
            sorte, objet, vu = "autre", "", " · ".join(champs)
        lisible = bool(objet) or not m.group(1)
        rendu.append({"sorte": sorte, "objet": objet, "vu": vu, "geste": geste, "brut": "finding · " + reste,
                      "lisible": lisible})
    return rendu


def ajouter(registre, vus, de, source, jour):
    """Ajoute au registre les findings pas encore relevés pour cette tâche ; rend ceux qui sont entrés."""
    connus = {(e.get("de"), e.get("brut")) for e in registre}
    suivant = max([e.get("n", 0) for e in registre] or [0]) + 1
    entres = []
    for f in vus:
        if (de, f["brut"]) in connus:
            continue
        connus.add((de, f["brut"]))
        entree = {"n": suivant, "de": de, "source": source, "sorte": f["sorte"], "objet": f["objet"], "vu": f["vu"],
                  "geste": f["geste"], "brut": f["brut"], "releve": jour, "sort": None}
        suivant += 1
        registre.append(entree)
        entres.append(entree)
    return entres


def est_trace(e):
    """Une trace de PR relevée (#558), pas un finding."""
    return "n" not in e and isinstance(e.get("pr"), int)


def tracer(registre, pr, de, etat, lus, jour, reprises=None, depot=None):
    """Pose ou remplace la trace d'une PR relevée ; vrai quand le registre change. `depot` : `owner/repo` d'une PR hors
    du dépôt principal, dont le numéro seul passerait pour la PR d'ici (RM-443)."""
    trace = {"pr": pr, "de": de, "etat": etat, "lus": lus, "releve": jour}
    if depot:
        trace["depot"] = depot
    if reprises is not None:
        trace["reprises"] = reprises
    for i, e in enumerate(registre):
        if est_trace(e) and e["pr"] == pr and (e.get("depot") or "").lower() == (depot or "").lower():
            if e == trace:
                return False
            registre[i] = trace
            return True
    registre.append(trace)
    return True


def ligne_texte(e):
    parts = ["F%d" % e["n"], "de #%s" % e["de"], e["sorte"]]
    if e.get("objet"):
        parts.append(e["objet"])
    parts.append(e["vu"])
    if e.get("geste"):
        parts.append("geste de la personne")
    texte = " · ".join(parts)
    s = e.get("sort")
    if s:
        if s["quoi"] == "ligne":
            texte += " → ligne #%d" % s["tache"]
        elif s["quoi"] == "rattachée":
            texte += " → rattachée à #%d" % s["tache"]
        else:
            texte += " → écartée : %s" % s["raison"]
    return texte


# ---------------------------------------------------------------- entrées-sorties


def dossier_roadmap(depot):
    for rel in ("roadmap", ""):
        d = os.path.join(depot, rel)
        if os.path.isfile(os.path.join(d, "ROADMAP.md")):
            return d
    raise Erreur("roadmap introuvable dans %s" % depot)


def charger(dossier):
    chemin = os.path.join(dossier, REGISTRE)
    if not os.path.exists(chemin):
        return []
    try:
        with open(chemin, encoding="utf-8") as f:
            registre = json.load(f)
    except (OSError, ValueError):
        raise Erreur("%s illisible : rien n'est écrit, répare-le d'abord" % chemin)
    if not isinstance(registre, list) or not all(
            isinstance(e, dict) and (isinstance(e.get("n"), int) or est_trace(e)) for e in registre):
        raise Erreur("%s n'est pas une liste de findings : rien n'est écrit" % chemin)
    return registre


@contextlib.contextmanager
def seul(dossier):
    """Lire puis écrire le registre sans qu'une autre session l'écrive entre les deux (RM-898)."""
    try:
        with porte.verrou(dossier):
            yield
    except porte.Refus as e:
        raise Erreur(str(e))


def ecrire(dossier, registre):
    chemin = os.path.join(dossier, REGISTRE)
    tmp = chemin + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(registre, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, chemin)


def taches(dossier):
    """Les numéros de tâche de la roadmap et de ses tâches closes."""
    ids = set()
    for nom in ("ROADMAP.md", "ROADMAP-fait.md"):
        try:
            with open(os.path.join(dossier, nom), encoding="utf-8") as f:
                ids.update(int(n) for n in re.findall(r"\bid:(?:[A-Z]{2,4}-)?(\d+)\b", f.read()))
        except OSError:
            pass
    return ids


def _tache(depot, texte):
    """L'entier d'une référence de task (#813) du projet de DEPOT ; None quand l'option n'est pas donnée."""
    if texte is None:
        return None
    ref = numeros.ref_tache(texte)
    n = numeros.numero_local(texte, numeros.prefixe_du_projet(depot) or (ref and ref[0]))
    if n is None:
        raise Erreur("« %s » n'est pas un numéro de tâche de ce projet (820, #820, RM-820)" % texte)
    return int(n)


def textes_pr(depot, numero, run, ailleurs=None):
    """Le titre, et les textes de l'auteur d'une PR (sa description, ses commentaires) : lui seul parle pour la
    session (même règle que suivi_cloud, #408)."""
    from suivi_cloud import depot_github  # à l'appel : suivi_cloud importe `lire` d'ici

    cmd = ["gh", "pr", "view", str(numero), "--json", CHAMPS_PR]
    repo = ailleurs or depot_github(depot)
    if repo:
        cmd += ["-R", repo]
    try:
        vue = json.loads(run(cmd, depot))
    except (OSError, subprocess.SubprocessError, ValueError):
        raise Erreur("gh ne rend pas la PR %s" % numero)
    if not isinstance(vue, dict):
        raise Erreur("gh ne rend pas la PR %s" % numero)
    auteur = (vue.get("author") or {}).get("login")
    textes = [vue.get("body") or ""]
    textes += [c.get("body") or "" for c in (vue.get("comments") or [])
               if isinstance(c, dict) and auteur and (c.get("author") or {}).get("login") == auteur]
    return vue.get("title"), textes, vue.get("state")


def _ajouter_textes(registre, textes, de, source):
    """Ajoute au registre ce que disent les textes d'une session ; rend `(vus, entres, illisibles)`."""
    tous = [f for t in textes for f in lire(t)]
    vus = [f for f in tous if f["lisible"]]
    illisibles = list(dict.fromkeys(f["brut"] for f in tous if not f["lisible"]))
    return vus, ajouter(registre, vus, de, source, datetime.date.today().isoformat()), illisibles


def relever_textes(depot, de, textes, source):
    """`relever` sans PR, pour un appelant Python (`mission_cloud.py fin`) : rend `(entres, illisibles)`, n'écrit que
    s'il y a du neuf et ne trace rien."""
    dossier = dossier_roadmap(depot)
    with seul(dossier):
        registre = charger(dossier)
        _, entres, illisibles = _ajouter_textes(registre, textes, de, source)
        if entres:
            ecrire(dossier, registre)
    return entres, illisibles


def verser_mesures(dossier, textes, de, source):
    """Verse au journal des mesures (RM-732) les comptes que la session a collés dans sa PR ; rend ce qu'il faut en
    dire, ou None. Un journal abîmé ne retient pas le relevé des findings."""
    rangs = {}
    for r in (r for t in textes for r in mesures.lire_lignes(t)):
        cle = (r["date"], r["session"])
        if cle not in rangs or rangs[cle]["appels"] <= r["appels"]:
            rangs[cle] = dict(r, task=str(de), role="task", lieu="cloud", source=source)
    if not rangs:
        return None
    dit = next((e for e in map(mesures.essai, reversed(textes)) if e), "")
    rangs[max(rangs)]["essai"] = dit
    try:
        n = mesures.verser(dossier, [rangs[c] for c in sorted(rangs)])
    except (mesures.Erreur, OSError) as e:
        return "Mesures non versées : %s" % e
    return "Mesures : %d ligne%s versée%s dans %s, à committer avec le registre." % (
        n, "s"[:n > 1], "s"[:n > 1], mesures.JOURNAL) if n else None


def relever(a, run):
    from suivi_cloud import titre_id

    dossier = dossier_roadmap(a.depot)
    charger(dossier)  # illisible : le dire avant d'appeler GitHub
    a.de = _tache(a.depot, a.de)
    dites = versees = None
    if a.pr is not None:
        cle = prise_pr.cle_de(a.pr, a.depot, {})  # `N`, ou `owner/repo#N` hors du dépôt principal (RM-443)
        ailleurs, _, numero = cle.rpartition("#")
        titre, textes, etat = textes_pr(a.depot, int(numero), run, ailleurs or None)
        de = a.de if a.de is not None else titre_id(titre)
        if de is None:
            raise Erreur("le titre de la PR %s ne dit pas sa tâche : ajoute --de N" % cle)
        source = a.source or "PR %s" % cle
        dites = next((n for n in map(mesures.reprises, reversed(textes)) if n is not None), None)
    else:
        if a.de is None:
            raise Erreur("--de N : la tâche de la session qui a écrit ce compte rendu")
        if a.fichier:
            with open(a.fichier, encoding="utf-8") as f:
                textes = [f.read()]
        else:
            textes = [sys.stdin.read()]
        de, source = a.de, a.source or "session de #%d" % a.de
    jour = datetime.date.today().isoformat()
    with seul(dossier):
        if a.pr is not None:
            versees = verser_mesures(dossier, textes, de, "PR %s" % cle)
        registre = charger(dossier)
        vus, entres, illisibles = _ajouter_textes(registre, textes, de, source)
        trace = a.pr is not None and tracer(registre, int(numero), de, etat, len({f["brut"] for f in vus}), jour, dites,
                                            ailleurs or None)
        if entres or trace:
            ecrire(dossier, registre)
    print("%d relevé%s de #%s (%d lu%s, %d déjà au registre)" % (
        len(entres), "s" if len(entres) > 1 else "", de, len(vus), "s" if len(vus) > 1 else "", len(vus) - len(entres)))
    for e in entres:
        print(ligne_texte(e))
    if versees:
        print(versees)
    if a.pr is not None and etat in FINIE:
        print("PR %s relevée : la ligne de #%s peut se clore." % (cle, de))
    elif a.pr is not None:
        print("PR %s relevée avant sa fusion : relance ce relevé une fois la PR fusionnée, la clôture de #%s l'exige "
              "(#558)." % (cle, de))
    for brut in illisibles:
        print("Illisible, non relevé : %s" % brut)
    if illisibles:
        print("Redemande-la à sa session au format « finding · <sorte> · <lieu> · <le fait> » (sorte : gain, panne, "
              "piège, dette ou idée ; lieu nu, entre accents graves ou en lien Markdown)%s, puis relance ce relevé." % (
                  " par un commentaire de sa PR" if a.pr is not None else ""))
    reste = [e for e in registre if not est_trace(e) and not e.get("sort")]
    if reste:
        print("Sans sort : %s. Donne à chacun le sien (sort : --ligne, --rattache, --ecarte)." % ", ".join(
            "F%d" % e["n"] for e in reste))


def donner_sort(a):
    dossier = dossier_roadmap(a.depot)
    with seul(dossier):
        _donner_sort(a, dossier)


def _donner_sort(a, dossier):
    registre = charger(dossier)
    entree = next((e for e in registre if e.get("n") == a.n), None)
    if entree is None:
        raise Erreur("aucun finding F%d au registre" % a.n)
    jour = datetime.date.today().isoformat()
    if a.ecarte is not None:
        raison = a.ecarte.strip()
        if not raison:
            raise Erreur("un finding ne s'écarte qu'avec sa raison")
        entree["sort"] = {"quoi": "écartée", "raison": raison, "le": jour}
    else:
        tache = _tache(a.depot, a.ligne if a.ligne is not None else a.rattache)
        if tache not in taches(dossier):
            raise Erreur("aucune tâche #%d dans la roadmap : ouvre sa ligne d'abord (skill tasks)" % tache)
        entree["sort"] = {"quoi": "ligne" if a.ligne is not None else "rattachée", "tache": tache, "le": jour}
    ecrire(dossier, registre)
    print(ligne_texte(entree))


def lister(a):
    registre = [e for e in charger(dossier_roadmap(a.depot)) if not est_trace(e)]
    montres = registre if a.tout else [e for e in registre if not e.get("sort")]
    if a.en_json:
        print(json.dumps(montres, ensure_ascii=False, indent=2))
    elif not montres:
        print("Aucun finding au registre." if a.tout else "Aucun finding sans sort.")
    else:
        print("\n".join(ligne_texte(e) for e in montres))


def main(argv=None, run=None):
    p = argparse.ArgumentParser(description="Le registre des findings de Maestro (#531).")
    sous = p.add_subparsers(dest="commande", required=True)
    r = sous.add_parser("relever")
    r.add_argument("depot")
    r.add_argument("fichier", nargs="?")
    r.add_argument("--de")
    r.add_argument("--pr", type=prise_pr.pr_dite)
    r.add_argument("--source")
    s = sous.add_parser("sort")
    s.add_argument("depot")
    s.add_argument("n", type=lambda v: int(v.lstrip("Ff")))
    g = s.add_mutually_exclusive_group(required=True)
    g.add_argument("--ligne")
    g.add_argument("--rattache")
    g.add_argument("--ecarte")
    li = sous.add_parser("liste")
    li.add_argument("depot")
    li.add_argument("--tout", action="store_true")
    li.add_argument("--json", action="store_true", dest="en_json")
    a = p.parse_args(argv)
    try:
        if a.commande == "relever":
            if run is None:
                from suivi_cloud import run_gh as run
            relever(a, run)
        elif a.commande == "sort":
            donner_sort(a)
        else:
            lister(a)
    except Erreur as e:
        print("findings : %s" % e, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
