#!/usr/bin/env python3
"""Lots parallèles d'une task (#793) : quels lots Maestro peut lancer ensemble, et la consigne d'une session de lot.

Une task est « en lots parallèles » quand la section « Lots » de sa fiche dit de quel lot dépend chacun
(`- [ ] B · Nom — après : A`, `après : -` pour aucun prérequis, #793 : `audit.lots_de_fiche`). Maestro lance alors une
session par lot prêt, deux au plus à la fois ; chaque lot a sa branche (`<branche de la task>-lot-<lettre>`) et sa PR,
la ligne de roadmap n'étant prise qu'une fois, par la branche de la task.

  python3 lots_paralleles.py prets DEPOT ID [--en-cours B,C] [--plafond 2]
      JSON : id, parallele, faits, total, plafond, en_cours, branche_task, prets (lettre, nom, titre, branche, apres),
      erreurs. `prets` est vide et `parallele` faux pour une task sans `après :`.
  python3 lots_paralleles.py consigne DEPOT ID LETTRE
      Le paragraphe de consigne du lot, à joindre au brief d'une session du Mac (le brief cloud le porte déjà :
      `brief_cloud.py DEPOT ID --lot X`).

Code de retour 2 (message sur stderr) pour une ligne absente ou close, une fiche absente ou sans section « Lots »,
une task qui n'est pas en lots parallèles, une lettre absente ou déjà cochée. Lecture seule.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", "..", "audit", "scripts"))
import audit  # noqa: E402
import numeros  # noqa: E402
import prendre_cloud  # noqa: E402
import suivi_cloud  # noqa: E402

PLAFOND = 2

# #793 : la consigne d'une session de lot, à la place de `REGLE_LOTS` du brief d'une task à lots menée d'un seul tenant.
REGLE_LOT_PARALLELE = (
    "Un lot d'une task à lots parallèles (#793) : tu ne mènes que le lot %(lettre)s, « %(nom)s »%(fini)s ; ses "
    "prérequis (%(apres)s) sont fusionnés. Ta branche est celle de ton lot, `%(branche)s` ; ta ligne, prise par la "
    "branche de la task, ne se touche pas. Ta PR se titre « #%(id)s · %(task)s · lot %(lettre)s ». D'autres lots de "
    "la task tournent en même temps dans d'autres sessions : ne touche pas à leurs fichiers ; si ton lot ne se fait "
    "pas sans eux, dis-le dans un commentaire « attend une réponse : … ». Ni épingle, ni réveil horaire, ni "
    "lancement de session. Le gardien fusionne, compte ton lot (`lot-done`) et poste sur ta PR « lot %(lettre)s "
    "compté par Maestro le … » : c'est ton signal de fin, au lieu de « ligne close par Maestro », la ligne restant "
    "ouverte jusqu'au dernier lot (docs/session-cloud.md, « Une session de lot »). Une découverte qui change un autre "
    "lot ou l'ordre des lots s'écrit dans ta PR, pour Maestro."
)


class ErreurLots(Exception):
    """La task ne se lance pas en lots parallèles."""


def en_parallele(lots):
    """Vrai si au moins un lot dit son `après :` (`apres` n'est pas None)."""
    return any(l.get("apres") is not None for l in lots)


def lots_prets(lots, en_cours=(), plafond=PLAFOND):
    """(prêts, erreurs) : les lots non cochés, pas déjà en session, dont tous les prérequis sont cochés, dans l'ordre
    des lettres, au plus `plafond - len(en_cours)`. Une lettre de `après :` absente de la section, ou un lot qui
    dépend de lui-même, rend le lot jamais prêt et une phrase dans `erreurs`."""
    par_lettre = {l["lettre"]: l for l in lots}
    prets, erreurs = [], []
    place = max(0, plafond - len(en_cours))
    for lot in sorted(lots, key=lambda l: l["lettre"]):
        if lot["coche"] or lot["lettre"] in en_cours:
            continue
        ok = True
        for a in lot.get("apres") or []:
            if a == lot["lettre"]:
                erreurs.append("lot %s : après nomme lui-même" % lot["lettre"])
                ok = False
            elif a not in par_lettre:
                erreurs.append("lot %s : après nomme %s, absent de la section « Lots »" % (lot["lettre"], a))
                ok = False
            elif not par_lettre[a]["coche"]:
                ok = False
        if ok and len(prets) < place:
            prets.append(lot)
    return prets, erreurs


def branche_lot(base, lettre):
    return "%s-lot-%s" % (base, lettre.lower())


def titre_lot(ident, lettre, nom, prefixe=None):
    return "%s · lot %s · %s" % (audit.etiquette(ident, prefixe), lettre, nom)


def consigne_lot(ident, nom_task, lot, branche, prefixe=None):
    """La consigne du lot `lot` (un élément de `lots_de_fiche`), `branche` étant celle du lot."""
    return REGLE_LOT_PARALLELE % {
        "lettre": lot["lettre"], "nom": lot["nom"],
        "fini": " — fini quand : %s" % lot["fini_quand"] if lot.get("fini_quand") else "",
        "apres": ", ".join(lot.get("apres") or []) or "aucun",
        "branche": branche, "id": ident, "task": nom_task,
    } if not prefixe else REGLE_LOT_PARALLELE.replace("« #%(id)s", "« %(id)s") % {
        "lettre": lot["lettre"], "nom": lot["nom"],
        "fini": " — fini quand : %s" % lot["fini_quand"] if lot.get("fini_quand") else "",
        "apres": ", ".join(lot.get("apres") or []) or "aucun",
        "branche": branche, "id": audit.etiquette(ident, prefixe), "task": nom_task,
    }


def lire_task(depot, ident):
    """La task #ident de DEPOT : {ligne, fiche, lots, branche_task, nom_task} ; ErreurLots si elle ne se lit pas."""
    try:
        ident = numeros.numero_du_projet(str(ident), numeros.prefixe_du_projet(depot))  # #813, RM-829
    except numeros.NumeroEtranger as e:
        raise ErreurLots(str(e))
    for rel in ("roadmap/ROADMAP.md", "ROADMAP.md"):
        chemin = os.path.join(depot, rel)
        if os.path.isfile(chemin):
            break
    else:
        raise ErreurLots("roadmap introuvable dans %s" % depot)
    with open(chemin, encoding="utf-8") as f:
        for brut in f.read().splitlines():
            ligne = suivi_cloud.lire_ligne(brut)
            if ligne and ligne["cles"].get("id") == ident:
                break
        else:
            raise ErreurLots("#%s : ligne absente de %s" % (ident, rel))
    if ligne["close"]:
        raise ErreurLots("#%s : ligne close" % ident)
    c = ligne["cles"]
    fiche = (c.get("fiche") or "").split("#")[0].strip()
    if not fiche:
        raise ErreurLots("#%s : pas de `fiche:` sur la ligne" % ident)
    texte = None
    for base in (depot, os.path.join(depot, os.path.dirname(rel))):
        try:
            with open(os.path.join(base, fiche), encoding="utf-8") as f:
                texte = f.read()
            break
        except OSError:
            continue
    if texte is None:
        raise ErreurLots("#%s : fiche %s introuvable" % (ident, fiche))
    lu = audit.lots_de_fiche(texte)
    if lu is None:
        raise ErreurLots("#%s : la fiche %s n'a pas de section « Lots »" % (ident, fiche))
    nom = c.get("nom") or ligne["libelle"]
    return {
        "ligne": ligne, "fiche": fiche, "lots": lu["lots"],
        "branche_task": c.get("branche") or prendre_cloud.branche_cloud(nom, ident),
        "nom_task": c.get("nom") or ligne["libelle"].rstrip("."),
    }


def main(argv=None):
    p = argparse.ArgumentParser(description="Lots parallèles d'une task (#793).")
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("prets", help="les lots prêts à lancer, en JSON")
    a.add_argument("depot")
    a.add_argument("id")
    a.add_argument("--en-cours", default="", help="lettres des lots déjà en session, séparées par des virgules")
    a.add_argument("--plafond", type=int, default=PLAFOND)
    b = sub.add_parser("consigne", help="la consigne d'un lot")
    b.add_argument("depot")
    b.add_argument("id")
    b.add_argument("lettre")
    arg = p.parse_args(argv)
    try:
        task = lire_task(arg.depot, arg.id)
        arg.id = numeros.numero(arg.id)  # #813 : « RM-793 » vaut « 793 »
        lots = task["lots"]
        if arg.cmd == "prets":
            en_cours = [x.strip().upper() for x in arg.en_cours.split(",") if x.strip()]
            parallele = en_parallele(lots)
            prets, erreurs = lots_prets(lots, en_cours, arg.plafond) if parallele else ([], [])
            sortie = {
                "id": str(arg.id), "parallele": parallele,
                "faits": sum(1 for l in lots if l["coche"]), "total": len(lots),
                "plafond": arg.plafond, "en_cours": en_cours, "branche_task": task["branche_task"],
                "prets": [{"lettre": l["lettre"], "nom": l["nom"], "titre": titre_lot(arg.id, l["lettre"], l["nom"], audit.prefixe_du_projet(arg.depot)),
                           "branche": branche_lot(task["branche_task"], l["lettre"]), "apres": l["apres"] or []}
                          for l in prets],
                "erreurs": erreurs,
            }
            print(json.dumps(sortie, ensure_ascii=False, indent=2))
            return 0
        lettre = arg.lettre.upper()
        lot = next((l for l in lots if l["lettre"] == lettre), None)
        if lot is None:
            raise ErreurLots("#%s : lot %s absent de la section « Lots »" % (arg.id, lettre))
        if lot["coche"]:
            raise ErreurLots("#%s : lot %s déjà coché" % (arg.id, lettre))
        if not en_parallele(lots):
            raise ErreurLots("#%s : task pas en lots parallèles (aucun `après :`)" % arg.id)
        print(consigne_lot(arg.id, task["nom_task"], lot, branche_lot(task["branche_task"], lettre),
                           audit.prefixe_du_projet(arg.depot)))
        return 0
    except (ErreurLots, suivi_cloud.ErreurDepot) as e:
        print("lots_paralleles : %s" % e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
