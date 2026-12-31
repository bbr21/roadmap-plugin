#!/usr/bin/env python3
"""Onboarding d'un projet de code : pose la structure commune (modèle : Splitmybill) et sa roadmap,
reconstitue au besoin la roadmap depuis l'historique du dépôt, et vérifie le format.

  python3 onboarding.py exemple [--sans-code]              réponses d'exemple, en JSON (avec `travail`, #508)
  python3 onboarding.py init DOSSIER --reponses R.json     écrit la structure dans DOSSIER
          [--manquants]                                    n'écrit que les fichiers absents (projet existant)
  python3 onboarding.py verifier DOSSIER                   dit ce qui manque ou s'écarte du format
  python3 onboarding.py regles DOSSIER                     pose ROADMAP-REGLES.md depuis le modèle, s'il manque
          [--outil]                                        remplace sa seule section « Règles de l'outil »
  python3 onboarding.py historique DOSSIER [--mois 6]      relève l'historique (PR, sinon fusions, sinon
          [--sans-gh] [--par auto|commit|jour]             commits), en JSON, à compléter
  python3 onboarding.py historique-ecrire DOSSIER --lignes H.json
                                                           écrit dans la roadmap l'historique complété
  python3 onboarding.py analyser FICHIER [--fait F]        analyse une roadmap existante (checklist, CSV,
          [--dossier D] [--qui NOM] [--requis a,b]         Notion, tableau Markdown) : correspondance en JSON
  python3 onboarding.py importer DOSSIER --analyse A.json  l'importe : sauvegarde, numéros, bilan avant/après
  python3 onboarding.py prefixe DOSSIER [--poser RM]       le préfixe de numéro (#813) : déclaré, proposé d'après le nom ;
                                                           écrit dans .claude/roadmap.json seulement avec --poser
  python3 onboarding.py plugins DOSSIER [--couts]          le jeu de plugins du projet (#659) : ceux à couper, ceux à
          [--retirer id,id] [--garder id,id] [--appliquer]   choisir ; --appliquer écrit enabledPlugins du projet
  python3 onboarding.py connecteurs DOSSIER                les connecteurs claude.ai du dossier (#328), par nom, d'après les
          [--garder a,b] [--ajouter a,b] [--retirer a,b]   fiches de l'app ; --garder, --ajouter, --retirer ou --appliquer
          [--appliquer] [--connecteurs S.json]             écrivent la liste dans .claude/roadmap.json et les règles
          [--travail code|projet]                          mcp__<id> (tous les comptes) dans .claude/settings.json
  python3 onboarding.py permissions DOSSIER [--appliquer]  la liste allow / ask / deny des sessions cloud (#752, #803) et
                                                           le garde des gestes irréparables : ce qu'il manque à
                                                           .claude/settings.json ; --appliquer l'y fusionne, retire
                                                           les seuls anciens interdits du modèle, pose le garde
  python3 onboarding.py cloud DOSSIER [--appliquer]        les règles communes d'une session cloud (RM-870) : leur état
                                                           dans docs/session-cloud.md ; --appliquer pose ou remplace
                                                           leur seul bloc, la partie du projet gardée mot pour mot

La roadmap d'un nouveau projet vit dans `roadmap/` (ROADMAP.md, ROADMAP-fait.md, ROADMAP-bilans.csv et
ROADMAP-REGLES.md, ses règles),
que `.claude/roadmap.json` désigne au panneau. Un projet qui la tient déjà à sa racine la garde là.

`init` refuse d'écraser un fichier : sans --manquants, il refuse tout dossier qui contient déjà un
des fichiers de la structure. Il crée le dépôt git (branche main) s'il n'existe pas, ne committe rien.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import copy
import contextlib
import csv
import datetime
import io
import json
import os
import re
import stat
import subprocess
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importer  # noqa: E402
import session_app  # noqa: E402
from importer import Erreur  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ANNUAIRE_SCRIPTS = os.path.join(os.path.dirname(os.path.dirname(HERE)), "maestro", "scripts")
MODELES = os.path.join(os.path.dirname(HERE), "references", "modeles")
# Le mode Projet (#76) : un dossier simple, sans code, git en option.
MODELES_PROJET = os.path.join(os.path.dirname(HERE), "references", "modeles-projet")
REQUIS_PROJET = ["id", "ouvert", "due", "resp", "parent", "après"]
# Le mode Code (#80) : une tâche lancée (`qui:` ou `branche:`) porte sa date, son échéance, qui la tient, ses dépendances.
REQUIS_CODE = ["ouvert", "due", "qui", "après"]
# Les clés de la grammaire : une clé déclarée (`cles`) ne peut en reprendre aucune.
CLES_GRAMMAIRE = {"id", "nom", "qui", "attend", "resp", "branche", "verrou", "ouvert", "due", "parent", "après", "prio",
                  "feedback", "pj", "livrable", "livré", "fait", "annulée", "spec", "fiche", "src",
                  "optim",  # #744 : la tâche d'optimisation (#739), comme check.mjs
                  "lots",  # #774 : les lots d'une task
                  "tous", "relance", "lieu", "skill", "vérifié", "essai",  # #748 : comme le panneau (GRAMMAR_KEYS)
                  "état"}  # RM-833 : la phrase d'état d'un thème
CLE_DECLAREE = re.compile(r"^[a-zà-ÿ][a-zà-ÿ0-9-]*$")
SECTIONS_CLAUDE_PROJET = ["Où vit quoi", "Selon ce qui arrive", "Règles"]
# #699 : les projets posés avant l'entrée qui route ont ces cinq sections, et restent conformes.
SECTIONS_CLAUDE_PROJET_AVANT = ["Démarrer une session", "Une tâche complète", "Finir une tâche", "Règles", "Carte"]

AXE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
VERROU = re.compile(r"^[a-z0-9-]+$")
SECRETS_DE_BASE = [".env", ".env.*", "*.pem", "*.key", "*.p8", "*.p12"]
DOSSIER_ROADMAP = "roadmap"
BILANS = "ROADMAP-bilans.csv"
# Le fichier des règles de la roadmap (#167) : toujours à côté de ROADMAP.md, sauf `regles` déclaré ailleurs.
REGLES = "ROADMAP-REGLES.md"
ENTETE_BILANS = ["date", "id", "fait", "souci", "ressenti", "cause", "corrections", "note"]
CONCLUSION_MAX = 140
SOUCI_HISTORIQUE = "Reconstituée depuis l'historique du dépôt, sans bilan"
# Sans PR ni fusion, une tâche par commit jusqu'à ce nombre de commits sur la période, par jour au-delà.
PAR_COMMIT_MAX = 200
CHEMIN_REL = re.compile(r"^(?!/)(?!.*\.\.)[\w./-]+$")
LIGNE_GITIGNORE = re.compile(r"^(?!.*\.\.)[!\w.*?/\[\]-]+$")

# Sections que la vérification attend, dans l'ordre où le modèle les écrit.
SECTIONS_CLAUDE = ["Démarrer une session", "Finir un chantier", "Carte", "Commandes", "Travailler en parallèle",
                   "Règles", "Pièges", "Où écrire quoi", "Vocabulaire"]
SECTIONS_ROADMAP = ["Grammaire d'une ligne", "Cap", "En cours", "Prochain", "Plus tard"]
# Posés par init, mais leur absence n'est pas un écart : un dossier de docs se passe de son README, et
# le journal des bilans naît à la première clôture.
# Les règles cloud ne servent qu'à un projet qui lance des sessions cloud : le doctor les demande, pas `verifier`.
DOC_CLOUD = "docs/session-cloud.md"
FACULTATIFS = {"docs/guides/README.md", "docs/plans/inbox/fiches/README.md", DOC_CLOUD}

EXEMPLE = {
    "nom": "Clipping",
    "dossier": "~/Projects/Clipping",
    "resume": "Clipping découpe les vidéos longues en extraits prêts à publier.",
    "cap": "Une première version qui sort trois extraits d'une vidéo de moins d'une heure, sans retouche.",
    "qui": "BBR",
    "axes": ["produit", "app", "service", "dossier"],
    "langue_code": "anglais",
    "tests": [{"commande": "npm test", "quoi": "tests unitaires, sans réseau"}],
    "deploiement": {"mode": "push", "outil": "Coolify", "verifier": ""},
    "verrous": [
        {"nom": "deploiement", "couvre": "Réglages du déploiement : app, variables, domaine"},
        {"nom": "base", "couvre": "Une migration du schéma de la base"},
    ],
    "migrations": "",
    "env": True,
    "secrets": [],
    "fin_en_plus": [],
    "github": "bbr21/clipping",
    "travail": "code",
    "code": True,
}


EXEMPLE_PROJET = {
    "travail": "projet",
    "code": False,
    "nom": "Roadmap de Caro",
    "dossier": "~/Documents/Roadmap de Caro",
    "resume": "Les tâches de Caro, tirées de ses emails et de ses réunions, menées depuis Claude Code.",
    "cap": "",
    "qui": "Caro",
    "axes": ["client", "interne", "dossier"],
    "requis": REQUIS_PROJET,
    "cles": {"type": ["Réunion", "Email", "Livrable"]},
    "git": False,
}


# ---------------------------------------------------------------- où vit la roadmap


def principal(dossier):
    """Le dossier principal d'un dépôt (premier worktree listé), sinon le dossier lui-même."""
    res = git(dossier, "worktree", "list", "--porcelain")
    if res.returncode == 0:
        for ligne in res.stdout.splitlines():
            if ligne.startswith("worktree "):
                return ligne[len("worktree "):].strip()
    return dossier


def trouver_roadmap(dossier):
    """Le dossier qui porte ROADMAP.md, dans l'ordre du panneau : `.claude/roadmap.json` (son `dir`),
    puis la racine. None : pas de roadmap."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    cfg = os.path.join(dossier, ".claude", "roadmap.json")
    if os.path.isfile(cfg):
        try:
            with open(cfg, encoding="utf-8") as f:
                rel = (json.load(f) or {}).get("dir") or ""
        except (OSError, ValueError):
            rel = ""
        if isinstance(rel, str) and rel:
            cible = rel if rel.startswith("/") else os.path.join(dossier, rel)
            return os.path.normpath(os.path.expanduser(cible))
        if os.path.isfile(os.path.join(dossier, "ROADMAP.md")):
            return dossier
    if os.path.isfile(os.path.join(dossier, "ROADMAP.md")):
        return dossier
    return None


def emplacement(dossier):
    """« . » si le projet tient déjà sa roadmap à sa racine, sinon le dossier `roadmap`."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if os.path.isfile(os.path.join(dossier, "ROADMAP.md")) and not os.path.isfile(
            os.path.join(dossier, DOSSIER_ROADMAP, "ROADMAP.md")):
        return "."
    return DOSSIER_ROADMAP


# ---------------------------------------------------------------- réponses


def charger_reponses(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            r = json.load(f)
    except (OSError, ValueError) as e:
        raise Erreur("réponses illisibles (%s) : %s" % (chemin, e))
    return valider(r)


def valider_projet(r):
    """Les réponses d'un dossier sans code : pas de tests, de déploiement ni de verrou ; un dossier peut
    contenir des espaces (ses règles ne citent aucune commande git)."""
    for cle in ("nom", "dossier", "resume", "qui"):
        if not str(r.get(cle, "")).strip():
            raise Erreur("réponse manquante : %s" % cle)
    axes = [a.strip() for a in r.get("axes") or []]
    for a in axes:
        if not AXE.match(a):
            raise Erreur("axe « %s » : minuscules, chiffres et tirets" % a)
    if "dossier" not in axes:
        axes.append("dossier")
    r["axes"] = axes
    requis = r.get("requis", REQUIS_PROJET)
    if not isinstance(requis, list) or not all(isinstance(x, str) and x.strip() for x in requis):
        raise Erreur("requis : une liste de clés de la grammaire ou déclarées")
    cles = r.get("cles") or {}
    if not isinstance(cles, dict):
        raise Erreur("cles : un objet, clé → liste des valeurs admises (vide : libre)")
    for k, v in cles.items():
        if not CLE_DECLAREE.match(k) or k in CLES_GRAMMAIRE:
            raise Erreur("clé déclarée « %s » : minuscules, et pas une clé de la grammaire" % k)
        if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v):
            raise Erreur("cles.%s : une liste de valeurs" % k)
    inconnues = [k for k in requis if k not in CLES_GRAMMAIRE and k not in cles]
    if inconnues:
        raise Erreur("requis : clé inconnue %s" % ", ".join(inconnues))
    r["requis"] = [x.strip() for x in requis]
    r["cles"] = cles
    r["git"] = bool(r.get("git"))
    github = r.get("github") or ""
    if github and not (r["git"] and re.match(r"^[\w.-]+/[\w.-]+$", github)):
        raise Erreur("github : propriétaire/dépôt, et seulement avec git")
    roadmap = r.get("roadmap") or DOSSIER_ROADMAP
    if roadmap not in (DOSSIER_ROADMAP, "."):
        raise Erreur("roadmap : « roadmap » (dossier roadmap/) ou « . » (racine)")
    r["roadmap"] = roadmap
    r["gitignore"] = [x.strip() for x in r.get("gitignore") or [] if isinstance(x, str) and x.strip()]
    if r.get("travail_arbre") is not None:
        valider_travail_arbre(r)
    return r


# ---------------------------------------------------------------- l'arbre de travail d'un projet sans code (#698)

FORMES_ARBRE = ("fiches", "etapes", "les-deux", "aucune")
PROFILS_ARBRE = ("business", "client", "")
SORTIES_ARBRE = ("emails", "documents", "presentations", "donnees")
# Les fichiers de `_fixe/`, dans l'ordre où l'arbre les cite.
ORDRE_FIXE = ("produit", "communication", "interlocuteurs", "regles", "voix", "nomenclature", "modeles")
ETAPES_MAX = 3
# Des noms de dossier que l'étagère ne peut pas prendre : ils ont déjà leur rôle à la racine.
DOSSIERS_RESERVES = ("_fixe", "etapes", "passes", "livrables", "roadmap", "docs")
ENTREE_MANQUANTE = "Si une entrée manque ou est vide, s'arrêter et dire laquelle."


def slug(texte):
    """Le nom d'un dossier tiré d'un libellé : sans accent, minuscules, tirets ; vide si rien n'en reste."""
    ascii_ = unicodedata.normalize("NFKD", str(texte)).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")


def _texte_non_vide(v, quoi):
    if not isinstance(v, str) or not v.strip():
        raise Erreur("%s : un texte non vide" % quoi)
    return v.strip()


def valider_travail_arbre(r):
    """Normalise `travail_arbre` (#698) : la forme, le profil, l'étagère, les fiches connues, les étapes (trois
    au plus), le fixe et les sorties. Un nom qui ne donne aucun slug, ou deux au même slug, se refuse."""
    a = r["travail_arbre"]
    if not isinstance(a, dict):
        raise Erreur("travail_arbre : un objet {forme, profil, etagere, fiches, etapes, fixe, sorties}")
    forme = a.get("forme")
    if forme not in FORMES_ARBRE:
        raise Erreur("travail_arbre.forme : %s" % ", ".join(FORMES_ARBRE))
    profil = a.get("profil") or ""
    if profil not in PROFILS_ARBRE:
        raise Erreur("travail_arbre.profil : business, client ou vide")
    etapes_brutes = a.get("etapes") or []
    if not isinstance(etapes_brutes, list):
        raise Erreur("travail_arbre.etapes : une liste de {nom, fait?, verifie_par?}")
    if forme in ("etapes", "les-deux"):
        if not etapes_brutes:
            raise Erreur("travail_arbre.etapes : au moins une étape pour la forme « %s »" % forme)
    elif etapes_brutes:
        raise Erreur("travail_arbre.etapes : refusées avec la forme « %s » (elle ne les pose pas)" % forme)
    if len(etapes_brutes) > ETAPES_MAX:
        raise Erreur("travail_arbre.etapes : trois étapes au plus à la création (%d données)" % len(etapes_brutes))
    etapes, vus = [], set()
    for e in etapes_brutes:
        if not isinstance(e, dict):
            raise Erreur("travail_arbre.etapes : chaque étape est un objet {nom, fait?, verifie_par?}")
        nom = _texte_non_vide(e.get("nom"), "travail_arbre.etapes : nom")
        s = slug(nom)
        if not s:
            raise Erreur("travail_arbre.etapes : le nom « %s » ne donne aucun nom de dossier" % nom)
        if s in vus:
            raise Erreur("travail_arbre.etapes : deux étapes donnent le même dossier « %s »" % s)
        vus.add(s)
        fait = e.get("fait")
        if isinstance(fait, str):
            fait = [fait]
        if fait is not None and not (isinstance(fait, list) and all(isinstance(x, str) and x.strip() for x in fait)):
            raise Erreur("travail_arbre.etapes : « fait » d'une étape est un texte ou une liste de textes")
        verifie = e.get("verifie_par")
        if verifie is not None:
            verifie = _texte_non_vide(verifie, "travail_arbre.etapes : verifie_par")
        etapes.append({"nom": nom, "slug": s, "fait": [x.strip() for x in fait or []], "verifie_par": verifie or ""})
    fiches_brutes = a.get("fiches") or []
    if not isinstance(fiches_brutes, list) or not all(isinstance(x, str) and x.strip() for x in fiches_brutes):
        raise Erreur("travail_arbre.fiches : une liste de noms")
    sorties = a.get("sorties") or []
    if not isinstance(sorties, list) or any(x not in SORTIES_ARBRE for x in sorties):
        raise Erreur("travail_arbre.sorties : parmi %s" % ", ".join(SORTIES_ARBRE))
    if forme not in ("fiches", "les-deux") and (fiches_brutes or sorties):
        raise Erreur("travail_arbre.fiches et sorties : seulement avec la forme fiches ou les-deux")
    etagere = slug(a.get("etagere") or ("clients" if profil == "business" else "fiches"))
    if not etagere or etagere in DOSSIERS_RESERVES:
        raise Erreur("travail_arbre.etagere : un nom de dossier qui n'est pas un de %s" % ", ".join(DOSSIERS_RESERVES))
    fiches, vus = [], set()
    for nom in fiches_brutes:
        s = slug(nom)
        if not s:
            raise Erreur("travail_arbre.fiches : le nom « %s » ne donne aucun nom de dossier" % nom)
        if s in vus:
            raise Erreur("travail_arbre.fiches : deux fiches donnent le même dossier « %s »" % s)
        vus.add(s)
        fiches.append({"nom": nom.strip(), "slug": s})
    fixe = a.get("fixe") or {}
    if isinstance(fixe, list):
        fixe = {n: "" for n in fixe}
    if not isinstance(fixe, dict):
        raise Erreur("travail_arbre.fixe : un objet nom → texte, ou une liste de noms")
    for nom, texte in fixe.items():
        if nom not in ORDRE_FIXE:
            raise Erreur("travail_arbre.fixe : « %s » inconnu (%s)" % (nom, ", ".join(sorted(ORDRE_FIXE))))
        if not isinstance(texte, str):
            raise Erreur("travail_arbre.fixe.%s : un texte" % nom)
    r["travail_arbre"] = {
        "forme": forme, "profil": profil, "etagere": etagere, "fiches": fiches, "etapes": etapes,
        "fixe": {n: t.strip() for n, t in fixe.items()}, "sorties": list(dict.fromkeys(sorties)),
    }


def _arbre(r):
    """L'arbre normalisé, ou None quand il ne pose rien (absent, ou « rien ne se répète encore »)."""
    a = r.get("travail_arbre")
    return a if a and a["forme"] != "aucune" else None


def _fixe_posees(a):
    """Les noms de `_fixe/` posés, dans l'ordre : le profil, puis ce que la personne a demandé. Avec un profil,
    la voix va dans la communication (une information, un fichier)."""
    noms = set(a["fixe"])
    noms |= {"business": {"produit", "communication"}, "client": {"interlocuteurs", "communication"}}.get(a["profil"], set())
    if a["profil"]:
        noms.discard("voix")
    return [n for n in ORDRE_FIXE if n in noms]


# Un projet hybride (#701) pose l'arbre sous ce dossier, sans `CLAUDE.md` ni roadmap à lui.
DOSSIER_TRAVAIL = "travail/"
TRAVAIL_MODELES = DOSSIER_TRAVAIL + "_fixe/modeles/"


def _arbre_hybride(r):
    """L'arbre posé sous `travail/` d'un projet hybride, ou None (projet de code seul, ou arbre qui ne pose rien)."""
    return _arbre(r) if r.get("travail") == "hybride" else None


def _chemin_fixe(nom):
    return "_fixe/modeles/livrable.md" if nom == "modeles" else "_fixe/%s.md" % nom


def _a_ecrire(qui):
    return "_À écrire avec %s._" % qui


def fichiers_travail(r, v):
    """{chemin: contenu} de l'arbre de travail : `_fixe/`, le gabarit et l'étagère des fiches, les étapes.
    Aucun dossier vide : `passes/` et `livrables/` ne naissent qu'à la première passe, au premier envoi."""
    a = _arbre(r)
    if not a:
        return {}
    qui, rm = v["QUI"], v["RM"]
    out = {}

    def poser(chemin, modele, variables):
        with open(os.path.join(MODELES_PROJET, "travail", modele), encoding="utf-8") as f:
            out[chemin] = rendre(f.read(), variables)

    fixe = _fixe_posees(a)
    for nom in fixe:
        texte = a["fixe"].get(nom, "")
        if nom == "communication" and a["profil"] and a["fixe"].get("voix"):
            texte = "\n\n".join(t for t in (texte, a["fixe"]["voix"]) if t)
        poser(_chemin_fixe(nom), _chemin_fixe(nom), {"TEXTE": texte or _a_ecrire(qui)})
    lit_fixe = ["- `%s`" % _chemin_fixe(n) for n in fixe]
    ranger = a["forme"] in ("fiches", "les-deux")
    if ranger:
        etagere = a["etagere"]
        poser("_fixe/modeles/fiche.md", "_fixe/modeles/fiche.md", {"FICHE": "<nom>"})
        produit = ["- `%s/<nom>/fiche.md`, une fiche par sujet, à son premier passage." % etagere]
        produit += ["- `%s/%s/fiche.md` : %s." % (etagere, f["slug"], f["nom"]) for f in a["fiches"]]
        if a["forme"] == "fiches":  # en « les deux », le livrable est la sortie de la dernière étape, dans la passe
            produit += ["- `livrables/%s/` : naît au premier envoi." % s for s in a["sorties"]]
        poser(etagere + "/CONTRAT.md", "etagere/CONTRAT.md", {
            "TITRE": "L'étagère « %s »" % etagere,
            "LIT": "\n".join(["- `_fixe/modeles/fiche.md`, le gabarit d'une fiche."] + lit_fixe),
            "FAIT": "\n".join(["- %s" % ENTREE_MANQUANTE,
                               "- Ouvrir la fiche à partir du gabarit ; ce qu'on ignore reste « %s »." % _a_ecrire(qui).strip("_")]),
            "PRODUIT": "\n".join(produit),
            "VERIFIE_PAR": "- %s relit une fiche avant qu'elle serve." % qui,
        })
        for f in a["fiches"]:
            poser("%s/%s/fiche.md" % (etagere, f["slug"]), "_fixe/modeles/fiche.md", {"FICHE": f["nom"]})
    passe = "passes/<AAAA-MM-JJ>-%s/" % ("<fiche>" if a["forme"] == "les-deux" else "<sujet>")
    for i, e in enumerate(a["etapes"], 1):
        sortie = "%s%02d-%s.md" % (passe, i, e["slug"])
        if i == 1:
            lit = ["- La tâche de la roadmap qui ouvre la passe (`%sROADMAP.md`)." % rm]
            if a["forme"] == "les-deux":
                lit.append("- `%s/<fiche>/fiche.md`, la fiche de la passe." % a["etagere"])
        else:
            lit = ["- La sortie de l'étape précédente : `%s%02d-%s.md`." % (passe, i - 1, a["etapes"][i - 2]["slug"])]
        derniere = i == len(a["etapes"])
        produit = "- `%s`" % sortie
        produit += (" : le livrable, que la ligne close nomme par `livrable:`." if derniere else ".")
        poser("etapes/%02d-%s/CONTRAT.md" % (i, e["slug"]), "etape/CONTRAT.md", {
            "TITRE": "Étape %d : %s" % (i, e["nom"]),
            "LIT": "\n".join(lit + lit_fixe),
            "FAIT": "\n".join(["- %s" % ENTREE_MANQUANTE] + (
                ["- %s" % x for x in e["fait"]] or ["- _À écrire avec %s : ce que fait cette étape._" % qui])),
            "PRODUIT": produit,
            "VERIFIE_PAR": "- %s" % (e["verifie_par"] or "%s relit la sortie avant %s." % (
                qui, "l'envoi" if derniere else "l'étape suivante")),
        })
    return out


def _ou_vit_arbre(a, prefixe=""):
    """Les (chemin, texte) de l'arbre posé pour le tableau « Où vit quoi » : de `_fixe/` à `passes/`. Le préfixe
    (`travail/` en hybride, #701) s'ajoute à chaque chemin cité."""
    fixe = _fixe_posees(a)
    lignes = []
    entrees = [("`%s.md`" % n) for n in fixe if n != "modeles"]
    if "modeles" in fixe or a["forme"] in ("fiches", "les-deux"):
        entrees.append("`modeles/`")
    if entrees:
        lignes.append((prefixe + "_fixe/", "lu, jamais produit : %s" % ", ".join(entrees)))
    if a["forme"] in ("fiches", "les-deux"):
        noms = ["`CONTRAT.md`"] + ["`%s/`" % f["slug"] for f in a["fiches"]]
        lignes.append((prefixe + a["etagere"] + "/", "les fiches, une par sujet : %s" % ", ".join(noms)))
        if a["sorties"] and a["forme"] == "fiches":
            lignes.append((prefixe + "livrables/", "naît au premier envoi : %s" % ", ".join("`%s/`" % s for s in a["sorties"])))
    if a["etapes"]:
        lignes.append((prefixe + "etapes/", "les étapes, dans l'ordre : %s ; chacune son `CONTRAT.md`" % ", ".join(
            "`%02d-%s/`" % (i, e["slug"]) for i, e in enumerate(a["etapes"], 1))))
    lignes.append((prefixe + "passes/", "naît à la première passe : `<AAAA-MM-JJ>-%s/`, une par tâche de la roadmap" % (
        "<fiche>" if a["forme"] == "les-deux" else "<sujet>")))
    return lignes


def ou_vit_quoi(r):
    """Les lignes du tableau « Où vit quoi » de CLAUDE.md : un dossier ou un fichier à la racine, ce qu'on y trouve,
    puis une ligne par dossier de l'arbre posé ou annoncé (#699). Sans retour à la ligne en tête."""
    a = _arbre(r)
    lignes = []
    if r.get("roadmap") == ".":
        lignes.append(("ROADMAP.md", "les tâches : ouvertes ici, closes dans `ROADMAP-fait.md` (récentes en tête), "
                                     "un bilan par tâche close dans `ROADMAP-bilans.csv`"))
        lignes.append(("ROADMAP-REGLES.md", "quoi relever comme tâche, quoi jamais"))
    else:
        lignes.append(("roadmap/", "les tâches : `ROADMAP.md` (ouvertes), `ROADMAP-fait.md` (closes, récentes en tête), "
                                   "`ROADMAP-bilans.csv` (un bilan par tâche close), `ROADMAP-REGLES.md` "
                                   "(quoi relever comme tâche, quoi jamais)"))
    lignes.append((".claude/", "`roadmap.json` : les champs exigés, les clés déclarées, la vue du panneau"))
    if a:
        lignes += _ou_vit_arbre(a)
    return "\n".join("| `%s` | %s |" % c for c in lignes)


def _selon_arbre(a, qui, prefixe=""):
    """Les lignes (si, va à, arrête-toi à) de « Selon ce qui arrive » que l'arbre posé ajoute : un nouveau sujet,
    une passe. Le préfixe (`travail/` en hybride, #701) s'ajoute à chaque chemin de l'arbre cité."""
    forme = a["forme"]
    lignes = []
    if forme in ("fiches", "les-deux"):
        lignes.append(("Un nouveau sujet à suivre",
                       "`%s%s/CONTRAT.md`, puis une copie de `%s_fixe/modeles/fiche.md` en `%s%s/<nom>/fiche.md`" % (
                           prefixe, a["etagere"], prefixe, prefixe, a["etagere"]),
                       "son « Vérifié par » : %s relit la fiche avant qu'elle serve" % qui))
    if a["etapes"]:
        sujet = "<fiche>" if forme == "les-deux" else "<sujet>"
        lignes.append(("Une passe commence pour une fiche" if forme == "les-deux"
                       else "Une passe commence (une tâche de la roadmap)",
                       "`%setapes/01-%s/CONTRAT.md`, puis chaque étape dans l'ordre ; chaque sortie dans "
                       "`%spasses/<AAAA-MM-JJ>-%s/`" % (prefixe, a["etapes"][0]["slug"], prefixe, sujet),
                       "le « Vérifié par » de chaque étape, avant la suivante"))
    return lignes


def selon_ce_qui_arrive(r):
    """Les lignes du tableau « Selon ce qui arrive » de CLAUDE.md : si, va à, arrête-toi à (#699). Les lignes de
    l'arbre ne viennent que s'il est posé."""
    a = _arbre(r)
    qui = r["qui"].strip()
    rm = "" if r.get("roadmap") == "." else DOSSIER_ROADMAP + "/"
    fixe = _fixe_posees(a) if a else []
    forme = a["forme"] if a else None
    lignes = [("Une session commence",
               "`%sROADMAP.md`, « En cours » : prends ta ligne avec `qui:<titre de la session>`, ou ouvre-la avec le "
               "prochain `id:` (le plus grand des deux fichiers plus un)" % rm,
               "une ligne qu'une autre session tient déjà")]
    if a:
        lignes += _selon_arbre(a, qui)
    lieux = []
    if forme == "fiches" and a["sorties"]:
        lieux.append("`livrables/`")
    lieux += ["`_fixe/%s.md`" % n for n in ("communication", "voix") if n in fixe]
    lignes.append(("Un envoi part chez un tiers", ", ".join(lieux) or "la tâche, dans la conversation",
                   "l'accord de %s, avant l'envoi (règle 1)" % qui))
    lignes.append(("Un choix visuel (document, tableau, présentation)",
                   "2 ou 3 maquettes sur `_fixe/modeles/`" if "modeles" in fixe
                   else "2 ou 3 maquettes sur les modèles que déclare `design` de `.claude/roadmap.json`",
                   "le oui de %s à une version exacte (règle 4)" % qui))
    lignes.append(("Une tâche finit",
                   "cocher sa ligne avec `fait:AAAA-MM-JJ HH:MM` et ce qui a été fait, la descendre en tête de "
                   "`%sROADMAP-fait.md`, son bilan dans `%sROADMAP-bilans.csv` "
                   "(`date,id,fait,souci,ressenti,cause,corrections,note`)" % (rm, rm),
                   "dire à %s ce qui a été fait et ce qui reste" % qui))
    lignes.append(("Rien ne colle à ce tableau", "`%sROADMAP-REGLES.md`" % rm,
                   "une question à %s, avant de créer un dossier" % qui))
    return "\n".join("| %s | %s | %s |" % c for c in lignes)


DECLARATIONS = ("regles", "ecriture", "preuves")


def valider_declarations(r):
    """La forme de `regles`, `ecriture` et `preuves` reçus en réponses (#158) ; leur présence sur le
    disque, c'est le doctor qui la contrôle (le fichier de règles s'écrit souvent après)."""
    if "regles" in r and not _chemin_lisible(r["regles"]):
        raise Erreur("regles : le chemin du fichier des règles du projet")
    e = r.get("ecriture")
    if "ecriture" in r and not (isinstance(e, dict) and set(e) == {"outil", "consigne"} and _chemin_lisible(e["outil"])
                                and isinstance(e["consigne"], str) and e["consigne"].strip()):
        raise Erreur("ecriture : un objet {outil, consigne}, le chemin de l'outil et comment l'appeler")
    p = r.get("preuves")
    if "preuves" in r and not (_titre_preuves(p)
                               or (isinstance(p, list) and p and all(_chemin_lisible(x) for x in p))):
        raise Erreur("preuves : une liste de lieux (chemins, ou « source:requête »), ou « #<titre> » d'une section des règles")


def soucis_controles(v):
    """Les soucis de `controles` (RM-623), en phrases ; vide si la valeur est bonne ou absente. Chaque entrée
    est une commande (texte) ou un objet `{commande, fichiers?, pourquoi?}`."""
    if v is None:
        return []
    if not isinstance(v, list):
        return ["controles : une liste de commandes ou d'objets {commande, fichiers, pourquoi}"]
    soucis = []
    for i, e in enumerate(v, 1):
        if not isinstance(e, (str, dict)):
            soucis.append("controles, entrée %d : ni une commande ni un objet {commande}" % i)
            continue
        e = {"commande": e} if isinstance(e, str) else e
        commande = e.get("commande")
        if not isinstance(commande, str) or not commande.strip():
            soucis.append("controles, entrée %d : commande absente ou vide" % i)
        motifs = e.get("fichiers")
        if motifs is not None and not (isinstance(motifs, list) and motifs
                                       and all(isinstance(m, str) and m.strip() for m in motifs)):
            soucis.append("controles, entrée %d : fichiers attend une liste de motifs non vides (ou rien : toujours)" % i)
    return soucis


def _poser_declarations(cfg, r):
    for k in DECLARATIONS:
        if k in r:
            cfg[k] = r[k]


def code_du_projet(r):
    """Le projet aura-t-il du code ? La réponse `travail` (#508 : `code`, `projet` ou `hybride`, qui a du code),
    sinon `code` (true ou false), sinon l'ancien `mode`, sinon le dossier s'il a déjà du contenu
    (`detecter_travail`). Un dossier vide ou absent ne dit rien : la réponse est exigée. Elle choisit les
    modèles ; la nature elle-même s'écrit dans `.claude/roadmap.json` (clé `travail`, voir `fichiers`)."""
    travail = r.get("travail")
    if travail is not None:
        if travail not in NATURES:
            raise Erreur("travail : code, projet ou hybride")
        return travail != "projet"
    mode = r.get("mode")
    if mode is not None and mode not in ("auto",) + MODES_FORCES:
        raise Erreur("mode : auto, code ou projet (mieux : travail : code, projet ou hybride)")
    code = r.get("code")
    if code is None and mode in MODES_FORCES:
        code = mode == "code"
    if code is None:
        dossier = os.path.abspath(os.path.expanduser(str(r.get("dossier") or "")))
        contenu = [f for f in os.listdir(dossier) if f not in (".git", ".DS_Store")] if os.path.isdir(dossier) else []
        if not r.get("dossier") or not contenu:
            raise Erreur("travail : code, projet ou hybride. Le dossier %s est vide : rien ne dit s'il recevra du code" % dossier)
        code = detecter_travail(dossier)[0] == "code"
    if not isinstance(code, bool):
        raise Erreur("code : true ou false")
    return code


def valider(r):
    if not isinstance(r, dict):
        raise Erreur("les réponses sont un objet JSON")
    r["code"] = code_du_projet(r)
    if r.get("travail") not in NATURES:
        r["travail"] = "code" if r["code"] else "projet"
    r["design"] = normaliser_design(r.get("design"))
    valider_declarations(r)
    soucis = soucis_controles(r.get("controles"))
    if soucis:
        raise Erreur(" ; ".join(soucis))
    if not r["code"]:
        return valider_projet(r)
    if r.get("travail_arbre") is not None:
        if r["travail"] != "hybride":
            raise Erreur("travail_arbre : seulement pour un projet sans code ou hybride (travail : projet ou hybride)")
        valider_travail_arbre(r)
    for cle in ("nom", "dossier", "resume", "qui"):
        if not str(r.get(cle, "")).strip():
            raise Erreur("réponse manquante : %s" % cle)
    if re.search(r"\s", r["dossier"]):
        raise Erreur("le dossier principal ne doit pas contenir d'espace (les commandes git -C le citent sans guillemets)")
    axes = [a.strip() for a in r.get("axes") or []]
    for a in axes:
        if not AXE.match(a):
            raise Erreur("axe « %s » : minuscules, chiffres et tirets" % a)
    if "dossier" not in axes:
        axes.append("dossier")
    r["axes"] = axes
    deploiement = r.get("deploiement") or {}
    if deploiement.get("mode", "aucun") not in ("push", "commande", "aucun"):
        raise Erreur("deploiement.mode : push, commande ou aucun")
    r["deploiement"] = deploiement
    for v in r.get("verrous") or []:
        if not VERROU.match(v.get("nom", "")) or not v.get("couvre", "").strip():
            raise Erreur("verrou %r : un nom en minuscules et ce qu'il couvre" % v)
    if r.get("langue_code", "anglais") not in ("anglais", "français"):
        raise Erreur("langue_code : anglais ou français")
    github = r.get("github") or ""
    if github and not re.match(r"^[\w.-]+/[\w.-]+$", github):
        raise Erreur("github : propriétaire/dépôt, par exemple bbr21/clipping")
    for cle, forme in (("ignorer", CHEMIN_REL), ("gitignore", LIGNE_GITIGNORE)):
        valeurs = r.get(cle) or []
        if not isinstance(valeurs, list) or not all(isinstance(x, str) and forme.match(x.strip()) for x in valeurs):
            raise Erreur("%s : une liste de %s" % (cle, "chemins relatifs au dépôt" if cle == "ignorer" else "motifs .gitignore, un par ligne"))
        r[cle] = [x.strip() for x in valeurs if x.strip()]
    if _arbre(r) and TRAVAIL_MODELES not in r["ignorer"]:  # #701 : les gabarits ne sont pas des documents à contrôler
        r["ignorer"].append(TRAVAIL_MODELES)
    roadmap = r.get("roadmap") or DOSSIER_ROADMAP
    if roadmap not in (DOSSIER_ROADMAP, "."):
        raise Erreur("roadmap : « roadmap » (dossier roadmap/) ou « . » (racine)")
    r["roadmap"] = roadmap
    return r


def liste_numerotee(items):
    return "\n".join("%d. %s" % (i + 1, t) for i, t in enumerate(items))


def variables(r, aujourdhui=None):
    """Les valeurs des {{CLÉS}} des modèles, calculées depuis les réponses."""
    aujourdhui = aujourdhui or datetime.date.today().isoformat()
    dossier = r["dossier"].rstrip("/")
    qui = r["qui"].strip()
    github = r.get("github") or ""
    dep = r["deploiement"]
    mode = dep.get("mode", "aucun")
    outil = dep.get("outil", "").strip()
    verif = dep.get("verifier", "").strip()
    commande_dep = dep.get("commande", "").strip()
    tests = r.get("tests") or []
    verrous = r.get("verrous") or []
    rm = "" if r.get("roadmap") == "." else DOSSIER_ROADMAP + "/"

    pousse = bool(github)
    v = {
        "NOM": r["nom"].strip(),
        "DOSSIER": dossier,
        "RESUME": r["resume"].strip(),
        "CAP": (r.get("cap") or "").strip() or "_À écrire avec %s : ce que la première version doit faire, et le critère qui dira qu'elle est réussie._" % qui,
        "QUI": qui,
        "AUJOURDHUI": aujourdhui,
        "AXES": ", ".join("`%s`" % a for a in r["axes"]),
        "PULL": ("`git -C %s pull --ff-only`, puis " % dossier) if pousse else "",
        "PUSH_PRISE": " ; `--pousser` en fin de commande l'envoie aussitôt" if pousse else "",
        "PUSH_REFUS": (" Code 2 : la même tâche a changé en face, relire sa ligne ; code 3 : enregistrée, pas encore partie, la raison est dite. Jamais de `pull --rebase` à la main ici." if pousse else ""),
        "ENV_LIEN": " et y relie `.env`" if r.get("env") else "",
        "VERROU_EXEMPLE": verrous[0]["nom"] if verrous else "deploiement",
        "RM": rm,
        "RM_UP": "../" if rm else "",
    }
    if rm:
        v["CARTE_ROADMAP"] = (
            "roadmap/           ROADMAP.md : tâches ouvertes (cap, en cours, prochain, plus tard, attend %s)\n"
            "                   ROADMAP-fait.md : tâches closes, récentes en tête (grep, ne pas lire en entier)\n"
            "                   ROADMAP-bilans.csv : le bilan de chaque tâche close\n"
            "                   ROADMAP-REGLES.md : quoi relever comme tâche, quoi jamais (lu par toute skill qui l'écrit)\n" % qui)
    else:
        v["CARTE_ROADMAP"] = (
            "ROADMAP.md         tâches ouvertes : cap, en cours (qui, branche, verrous), prochain, plus tard, attend %s\n"
            "ROADMAP-fait.md    tâches closes, récentes en tête (chercher avec grep, ne pas lire en entier)\n"
            "ROADMAP-bilans.csv le bilan de chaque tâche close\n"
            "ROADMAP-REGLES.md  quoi relever comme tâche, quoi jamais (lu par toute skill qui l'écrit)\n" % qui)

    # L'arbre de travail d'un projet hybride (#701) : trois gabarits du modèle, vides sans arbre.
    v["CARTE_TRAVAIL"] = v["TRAVAIL_SECTION"] = v["PRINCIPAL_TRAVAIL"] = ""
    arbre = _arbre_hybride(r)
    if arbre:
        v["CARTE_TRAVAIL"] = "%-19sle travail des lignes travail:projet (« Le travail sans code » plus bas)\n" % DOSSIER_TRAVAIL
        v["PRINCIPAL_TRAVAIL"] = " ; une ligne `travail:projet` y touche aussi à `travail/` (« Le travail sans code »)"
        v["TRAVAIL_SECTION"] = (
            "## Le travail sans code\n\n"
            "Une ligne `travail:projet` ne prend ni branche ni worktree : elle travaille dans `travail/` du dossier "
            "principal et n'y touche qu'à `travail/` et à sa ligne de roadmap. Les chemins des contrats partent de "
            "`travail/`.\n\n"
            "| Où | Ce qu'on y trouve |\n|---|---|\n%s\n\n"
            "| Si | Va à | Arrête-toi à |\n|---|---|---|\n%s\n\n" % (
                "\n".join("| `%s` | %s |" % c for c in _ou_vit_arbre(arbre, DOSSIER_TRAVAIL)),
                "\n".join("| %s | %s | %s |" % c for c in _selon_arbre(arbre, qui, DOSSIER_TRAVAIL))))

    # Finir un chantier
    etapes = []
    cmds_tests = ["`node scripts/check.mjs`"] + ["`%s`" % t["commande"] for t in tests if t.get("commande")]
    etapes.append("Tests : %s ; avant eux, la carte d'impact (`roadmap:impact`) sur tout le diff de la branche : "
                  "chaque test et chaque contrôle du projet qu'elle nomme (`controles` de `.claude/roadmap.json`) passe, "
                  "et un symbole changé sans test en a reçu un (#305)." % ", ".join(cmds_tests))
    fusion = ("Fusion sur `main`, en le disant%s : `git -C %s pull --ff-only`, dans le worktree `git rebase main`, "
              "puis `git -C %s merge --ff-only <branche>`%s." % (
                  " (chaque push déploie)" if mode == "push" else "", dossier, dossier,
                  " et `git -C %s push`" % dossier if pousse else ""))
    fusion += (" Un conflit avec une session parallèle se résout en gardant les deux travaux, et les tests se relancent "
               "avant la fusion. Un refus du `merge --ff-only` veut dire que `main` a bougé : refaire le rebase.")
    etapes.append(fusion)
    if mode == "push":
        etapes.append("Déploiement vérifié%s : %s." % (" (%s)" % outil if outil else "",
                                                      "`%s`" % verif if verif else "la commande de vérification s'écrit ici dès qu'elle existe"))
    elif mode == "commande":
        etapes.append("Déploiement : `%s`, puis vérifié : %s." % (commande_dep or "<commande>",
                                                                  "`%s`" % verif if verif else "la vérification s'écrit ici dès qu'elle existe"))
    etapes.append("Ménage : dans le dossier principal, la ligne de ROADMAP part en tête de ROADMAP-fait avec "
                  "`fait:AAAA-MM-JJ` et ce qui a été livré, son bilan s'ajoute à `%sROADMAP-bilans.csv`, le tout committé%s ; "
                  "puis `git -C %s worktree remove <dossier>` et `branch -d <branche>`%s. Un worktree créé par l'app se laisse à l'app : sa branche part seule après l'archivage de sa session (option « Branches nettoyées » du plugin roadmap)." % (
                      rm, " et poussé" if pousse else "", dossier,
                      " (et la branche distante si elle a été poussée)" if pousse else ""))
    etapes += [e.strip() for e in r.get("fin_en_plus") or [] if e.strip()]
    etapes.append("Dire à %s ce qui a été livré et ce qu'il lui reste à essayer." % qui)
    v["ETAPES_FIN"] = liste_numerotee(etapes)
    v["RAPPEL_FIN"] = "tests, fusion sur main (conflits réglés)%s, ménage de la branche, ligne close dans ROADMAP-fait avec son bilan." % (
        ", déploiement vérifié" if mode != "aucun" else "")

    # Commandes
    largeur = 41

    def col(cmd):
        return cmd.ljust(largeur) if len(cmd) < largeur else cmd + "  "

    lignes = []
    for t in tests:
        if t.get("commande"):
            lignes.append("%s# %s" % (col(t["commande"]), t.get("quoi", "")))
    if mode == "commande" and commande_dep:
        lignes.append("%s# déploiement" % col(commande_dep))
    if verif:
        lignes.append("%s# vérifie le déploiement" % col(verif))
    v["COMMANDES"] = "".join(l.rstrip() + "\n" for l in lignes)

    # GitHub et déploiement
    puce = ""
    if github:
        puce = ("- **GitHub** : dépôt privé `%s`. Tout commit sur `main` se pousse aussitôt, roadmap comprise : "
                "c'est ainsi que les autres sessions la voient." % github)
        if mode == "push":
            puce += (" **Chaque push sur `main` redéploie**%s : une fusion vaut une mise en production, "
                     "à vérifier par l'étape de « Finir un chantier »." % (" par %s" % outil if outil else ""))
        puce += (" Une branche de travail peut être poussée pour la reprendre ailleurs. Jamais `push --force` "
                 "sur `main` ; `--force-with-lease` seulement sur sa propre branche.\n")
    v["GITHUB_PUCE"] = puce
    if mode == "push":
        v["DEPLOIEMENT_DOC"] = "Chaque push sur `main` déploie%s. Vérification : %s." % (
            " par %s" % outil if outil else "", "`%s`" % verif if verif else "_à écrire_")
    elif mode == "commande":
        v["DEPLOIEMENT_DOC"] = "Déploiement par `%s`." % (commande_dep or "<commande>")
    else:
        v["DEPLOIEMENT_DOC"] = "Aucun déploiement pour l'instant."

    # Verrous
    if verrous:
        rows = ["| Verrou | Couvre |", "|---|---|"] + ["| `%s` | %s |" % (x["nom"], x["couvre"].strip()) for x in verrous]
        v["VERROUS_TABLE"] = "\n".join(rows)
    else:
        v["VERROUS_TABLE"] = "Aucune ressource unique pour l'instant : la première ajoute ici un tableau « | Verrou | Couvre | », une ligne par verrou."

    # Secrets et langue
    secrets = list(SECRETS_DE_BASE) + [s for s in r.get("secrets") or [] if s not in SECRETS_DE_BASE]
    v["SECRETS_JSON"] = json.dumps(secrets, ensure_ascii=False)
    regle = "Un secret vit hors de git : "
    regle += "dans `.env`, non versionné (`.env.example` n'en porte que les noms), relié dans chaque worktree par `scripts/new-session.sh`" if r.get("env") else "dans le service qui l'utilise, jamais dans un fichier du dépôt"
    regle += ". `node scripts/check.mjs` refuse un fichier secret suivi (%s)." % ", ".join("`%s`" % s for s in secrets)
    v["REGLE_SECRETS"] = regle
    en_plus = [s for s in r.get("secrets") or [] if s not in (".env", ".env.*")]
    en_plus += [g for g in r.get("gitignore") or [] if g not in en_plus]
    v["GITIGNORE_EN_PLUS"] = "".join(s + "\n" for s in en_plus)
    v["IGNORE_JSON"] = json.dumps(r.get("ignorer") or [], ensure_ascii=False)
    if r.get("langue_code", "anglais") == "anglais":
        v["REGLE_LANGUE"] = "**Langue** : docs et échanges en français ; code, identifiants et messages de commit en anglais."
    else:
        v["REGLE_LANGUE"] = "**Langue** : docs, échanges et messages de commit en français ; identifiants du code en anglais."

    migrations = (r.get("migrations") or "").strip().strip("/")
    if migrations:
        v["MIGRATIONS_SH"] = (
            'last=$(ls "$root/%s" 2>/dev/null | grep -E \'^[0-9]+-\' | sort | tail -1)\n'
            '[ -n "$last" ] && echo "Dernière migration sur cette branche : $last (une nouvelle prend le numéro suivant ; à revérifier contre main avant de fusionner)"\n'
            % migrations)
    else:
        v["MIGRATIONS_SH"] = ""
    return v


# ---------------------------------------------------------------- modèles


def destination(rel, roadmap=DOSSIER_ROADMAP):
    """Chemin dans le projet d'un fichier de modèle : `dot-x` devient `.x`, et les fichiers de
    `roadmap/` vont à la racine quand le projet y tient sa roadmap."""
    rel = "/".join(("." + p[4:]) if p.startswith("dot-") else p for p in rel.split("/"))
    if roadmap == "." and rel.startswith(DOSSIER_ROADMAP + "/"):
        rel = rel[len(DOSSIER_ROADMAP) + 1:]
    return rel


def modeles(roadmap=DOSSIER_ROADMAP, racine_modeles=MODELES):
    """(chemin du modèle, chemin dans le projet), triés."""
    out = []
    for base, dirs, files in os.walk(racine_modeles):
        dirs[:] = sorted(d for d in dirs if d != "__pycache__")  # le cache d'un test qui importe le garde (#803)
        for f in sorted(files):
            if f == ".DS_Store" or f.endswith(".pyc"):
                continue
            rel = os.path.relpath(os.path.join(base, f), racine_modeles).replace(os.sep, "/")
            out.append((os.path.join(base, f), destination(rel, roadmap)))
    return out


def rendre(texte, v):
    def remplace(m):
        cle = m.group(1)
        if cle not in v:
            raise Erreur("clé de modèle inconnue : {{%s}}" % cle)
        return v[cle]
    return re.sub(r"\{\{([A-Z_]+)\}\}", remplace, texte)


def variables_projet(r, aujourdhui=None):
    """Les valeurs des {{CLÉS}} des modèles du mode Projet."""
    aujourdhui = aujourdhui or datetime.date.today().isoformat()
    semaine = (datetime.date.fromisoformat(aujourdhui) + datetime.timedelta(days=7)).isoformat()
    qui = r["qui"].strip()
    rm = "" if r.get("roadmap") == "." else DOSSIER_ROADMAP + "/"
    cles = r.get("cles") or {}
    return {
        "NOM": r["nom"].strip(),
        "RESUME": r["resume"].strip(),
        "CAP": (r.get("cap") or "").strip() or "_À écrire avec %s : ce que le projet doit avoir livré, et quand._" % qui,
        "QUI": qui,
        "AUJOURDHUI": aujourdhui,
        "DANS_UNE_SEMAINE": semaine,
        "AXES": ", ".join("`%s`" % a for a in r["axes"]),
        "RM": rm,
        "REQUIS": ", ".join("`%s`" % k for k in r["requis"]) or "aucun champ en plus de l'axe et du libellé",
        "CLES_GRAMMAIRE": "".join(" | %s:…" % k for k in cles),
        "CLES_PUCES": "".join(
            "\n- **%s** : %s ; plusieurs valeurs séparées par des virgules." % (
                k, ("valeurs admises : " + ", ".join("`%s`" % x for x in v)) if v else "valeur libre")
            for k, v in cles.items()),
        "GITIGNORE_EN_PLUS": "\n".join(r.get("gitignore") or []),
        "OU_VIT_QUOI": ou_vit_quoi(r),
        "SELON": selon_ce_qui_arrive(r),
    }


def fichiers_projet(r, aujourdhui=None):
    """{chemin dans le projet: contenu} pour un dossier sans code."""
    v = variables_projet(r, aujourdhui)
    out = {}
    for src, dest in modeles(r.get("roadmap", DOSSIER_ROADMAP), MODELES_PROJET):
        if dest == ".gitignore" and not r.get("git"):
            continue
        if dest.startswith("travail/"):  # les modèles de l'arbre de travail se posent par `fichiers_travail`
            continue
        with open(src, encoding="utf-8") as f:
            out[dest] = rendre(f.read(), v)
    out.update(fichiers_travail(r, v))
    cfg = {"name": v["NOM"], "me": [v["QUI"]], "travail": "projet"}
    if r.get("roadmap", DOSSIER_ROADMAP) != ".":
        cfg["dir"] = DOSSIER_ROADMAP
    # #176 : pas de `mode` ; les champs exigés se déclarent, sur toute ouverte.
    cfg.update({"requis": r["requis"], "requis_sur": "ouvertes"})
    if r.get("cles"):
        cfg["cles"] = r["cles"]
    if r.get("design"):
        cfg["design"] = r["design"]
    elif _arbre(r) and "modeles" in _fixe_posees(_arbre(r)):
        cfg["design"] = [{"chemin": "_fixe/modeles/", "pour": "les modèles de documents"}]
    _poser_declarations(cfg, r)
    _regles_declarees(out, r)
    out[".claude/roadmap.json"] = json.dumps(cfg, ensure_ascii=False, indent=2) + "\n"
    return out


def fichiers(r, aujourdhui=None):
    """{chemin dans le projet: contenu} pour toute la structure."""
    if not r.get("code", True):
        return fichiers_projet(r, aujourdhui)
    v = variables(r, aujourdhui)
    out = {}
    for src, dest in modeles(r.get("roadmap", DOSSIER_ROADMAP)):
        if dest == ".env.example" and not r.get("env"):
            continue
        with open(src, encoding="utf-8") as f:
            out[dest] = rendre(f.read(), v)
    if r.get("env"):
        out.setdefault(".env.example", "# Les noms des variables du .env (jamais leurs valeurs). Le .env n'est pas versionné.\n")
    arbre = _arbre_hybride(r)
    if arbre:  # #701 : l'arbre du projet sans code sous `travail/`, la roadmap vue d'un cran plus bas
        for chemin, texte in fichiers_travail(r, {"QUI": v["QUI"], "RM": "../" + v["RM"]}).items():
            out[DOSSIER_TRAVAIL + chemin] = texte
    nature = r.get("travail") if r.get("travail") in NATURES else "code"
    cfg = {"name": v["NOM"], "me": [v["QUI"]], "travail": nature}
    if r.get("roadmap", DOSSIER_ROADMAP) != ".":
        cfg["dir"] = DOSSIER_ROADMAP
    if nature == "hybride":
        # #508 : chaque ligne dit sa nature par la clé déclarée `travail` ; les autres clés déclarées restent.
        cfg["cles"] = dict(r.get("cles") or {}, travail=list(NATURES[:2]))
    if r.get("design"):
        cfg["design"] = r["design"]
    elif arbre and "modeles" in _fixe_posees(arbre):
        cfg["design"] = [{"chemin": TRAVAIL_MODELES, "pour": "les modèles de documents"}]
    # RM-870 : sans réponse, le contrôle que pose le modèle ; une liste vide dite reste vide (« aucun »).
    cfg["controles"] = r["controles"] if r.get("controles") is not None else ["node scripts/check.mjs"]
    _poser_declarations(cfg, r)
    _regles_declarees(out, r)
    out[".claude/roadmap.json"] = json.dumps(cfg, ensure_ascii=False, indent=2) + "\n"
    return out


def _regles_declarees(out, r):
    """Le modèle des règles (#167) va là où `regles` le déclare (un chemin relatif), au lieu de son nom fixe."""
    cible = r.get("regles")
    if not cible or os.path.isabs(os.path.expanduser(cible.strip())):
        return
    cible = os.path.normpath(cible.strip())
    if cible == ".." or cible.startswith(".." + os.sep):
        return
    fixe = next((k for k in out if os.path.basename(k) == REGLES and os.path.dirname(k) in ("", DOSSIER_ROADMAP)), None)
    if fixe and cible != fixe:
        out[cible] = out.pop(fixe)


# ---------------------------------------------------------------- init et vérification


# Les lectures git qu'un diagnostic refait sans qu'elles changent (#724, F172 de #613) : gardées le temps d'un
# `lectures_git_gardees()`, par dossier et par commande. Toute autre commande, sauf une lecture connue, vide la
# mémoire : un `init` ou un `remote add` en cours de route se relit.
LECTURES_GARDEES = frozenset({("rev-parse", "--git-dir"), ("worktree", "list", "--porcelain"),
                              ("remote", "get-url", "origin"), ("branch", "--show-current")})
_SANS_EFFET = frozenset({"log", "ls-files", "rev-list", "rev-parse", "show", "status", "diff", "cat-file"})
_MEMOIRE_GIT = {"ouvertes": 0, "lectures": {}}


@contextlib.contextmanager
def lectures_git_gardees():
    """Le temps d'un diagnostic, chaque lecture de LECTURES_GARDEES ne se lance qu'une fois par dossier."""
    _MEMOIRE_GIT["ouvertes"] += 1
    try:
        yield
    finally:
        _MEMOIRE_GIT["ouvertes"] -= 1
        if not _MEMOIRE_GIT["ouvertes"]:
            _MEMOIRE_GIT["lectures"].clear()


def git_garde(dossier, args, lancer):
    """`lancer()` lance `git -C dossier args` ; sa réponse est gardée si la commande est une lecture gardée et
    qu'un diagnostic est ouvert. Partagé avec `git` de doctor.py, qui lance par sa propre fonction."""
    args = tuple(args)
    if not _MEMOIRE_GIT["ouvertes"]:
        return lancer()
    lectures = _MEMOIRE_GIT["lectures"]
    if args in LECTURES_GARDEES:
        cle = (os.path.realpath(dossier), args)
        if cle not in lectures:
            lectures[cle] = lancer()
        return lectures[cle]
    if not args or args[0] not in _SANS_EFFET:
        lectures.clear()
    return lancer()


def git(dossier, *args):
    return git_garde(dossier, args, lambda: subprocess.run(["git", "-C", dossier] + list(args),
                                                            capture_output=True, text=True))


def init(dossier, r, manquants=False, aujourdhui=None):
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if manquants:
        r = dict(r, roadmap=emplacement(dossier))
    contenu = fichiers(r, aujourdhui)
    deja = [p for p in contenu if os.path.exists(os.path.join(dossier, p))]
    if deja and not manquants:
        raise Erreur("déjà présents, rien n'a été écrit : %s. Pour un projet existant : --manquants, après verifier." % ", ".join(sorted(deja)))
    os.makedirs(dossier, exist_ok=True)
    # Sans code, git seulement si on l'a voulu.
    veut_git = r.get("code", True) or r.get("git")
    if veut_git and not os.path.isdir(os.path.join(dossier, ".git")) and git(dossier, "rev-parse", "--git-dir").returncode != 0:
        res = git(dossier, "init", "-q", "-b", "main")
        if res.returncode != 0:
            raise Erreur("git init a échoué : %s" % res.stderr.strip())
        print("Dépôt git créé, branche main.")
    ecrits = []
    for rel, texte in sorted(contenu.items()):
        chemin = os.path.join(dossier, rel)
        if os.path.exists(chemin):
            continue
        os.makedirs(os.path.dirname(chemin), exist_ok=True)
        with open(chemin, "w", encoding="utf-8") as f:
            f.write(texte)
        if rel.endswith((".sh", "/pre-push")):
            os.chmod(chemin, os.stat(chemin).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        ecrits.append(rel)
    if ".claude/settings.json" in ecrits:
        permissions_du_projet(dossier, appliquer=True)  # le projet neuf porte aussi les règles du dossier principal
    print("Écrits (%d) :" % len(ecrits))
    for rel in ecrits:
        print("  " + rel)
    if deja:
        print("Gardés tels quels (%d) : %s" % (len(deja), ", ".join(sorted(deja))))
    return ecrits


def titres(texte, niveau):
    return [m.group(1).strip() for m in re.finditer(r"^%s (.+)$" % ("#" * niveau), texte, re.M)]


def lignes_de_taches(texte):
    """Les lignes de tâche hors blocs de code (la grammaire en montre une en exemple)."""
    out, bloc = [], False
    for l in texte.split("\n"):
        if l.lstrip().startswith("```"):
            bloc = not bloc
        elif not bloc and l.startswith("- ["):
            out.append(l)
    return out


# Les fichiers de code, la même liste que `CODE_FILE` de hooks/parse.ts (un test les compare, #176).
CODE_FILE = re.compile(r"\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|swift|rb|php|sh)$")
MODES_FORCES = ("code", "projet")


def mode_force(dossier):
    """Le travail que force `mode` de `.claude/roadmap.json` (#176) : « code », « projet », sinon None
    (`auto`, absent, ou une valeur inconnue : le dossier décide)."""
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            mode = (json.load(f) or {}).get("mode")
    except (OSError, ValueError, AttributeError):
        return None
    return mode if mode in MODES_FORCES else None


def detecter_travail(dossier):
    """(travail, raison) déduits du dossier (#176) : « code » si c'est un dépôt git qui voit au moins un
    fichier de code, suivi ou pas encore ajouté (pas ignoré) ; « projet » sinon. Depuis #482 la nature se
    déclare (`travail`) : la détection ne fait plus que proposer, en dernier recours et comme geste du doctor."""
    res = git(dossier, "ls-files", "--cached", "--others", "--exclude-standard")
    if res.returncode != 0:
        return "projet", "pas de dépôt git"
    n = sum(1 for l in set(res.stdout.splitlines()) if CODE_FILE.search(l.strip()))
    if n == 0:
        return "projet", "dépôt git sans fichier de code"
    return "code", "dépôt git, %d fichier%s de code" % (n, "s" if n > 1 else "")


# La nature d'un projet (#482, #508) : `travail` de `.claude/roadmap.json`. Hybride : du code, et des lignes
# « connecteurs seuls » (clé déclarée `travail:projet`).
NATURES = ("code", "projet", "hybride")


def _reglages_du_dossier(dossier):
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return {}
    return cfg if isinstance(cfg, dict) else {}


def nature_declaree(cfg):
    """La valeur de `travail` si elle est connue (code, projet, hybride), sinon None."""
    t = cfg.get("travail") if isinstance(cfg, dict) else None
    return t if t in NATURES else None


def nature_de_reglages(cfg, detection=None):
    """(nature, raison) d'après des réglages (#508), jumelle de `projectSettings` du panneau : `travail` déclaré ;
    sinon les anciennes formes, `cloud: "missions"` (projet, #476) puis `mode` (#176) ; sinon `detection()`
    (un appel : (nature, raison)). `sessions: "cloud"` (#408) ne règle plus rien."""
    cfg = cfg if isinstance(cfg, dict) else {}
    t = nature_declaree(cfg)
    if t:
        return t, "déclaré par travail"
    if cfg.get("cloud") == "missions":
        return "projet", "ancienne forme cloud:missions"
    if cfg.get("mode") in MODES_FORCES:
        return cfg["mode"], "ancienne forme mode"
    return detection() if detection else ("code", "défaut")


def nature_du_projet(dossier):
    """(nature, raison) d'un dossier (#508) : `travail` de son `.claude/roadmap.json`, sinon les anciennes
    formes, sinon la détection du dossier."""
    return nature_de_reglages(_reglages_du_dossier(dossier), lambda: detecter_travail(dossier))


def travail_de_ligne(nature, valeur_cle, dossier=None):
    """Le travail d'une ligne (#508), jumelle de `taskWork` du panneau. VALEUR_CLE : la clé `travail` de la ligne
    (une valeur, ou la liste). DOSSIER : le travail détecté du dossier (`detecter_travail`), une valeur ou une
    fonction sans argument, appelée seulement quand la ligne ne tranche pas.
    « code » : `code`. « hybride » : `projet` si la clé vaut `projet`, sinon `code`. « projet » (#777, #780, la règle
    de la carte de Maestro, `mission_de_ligne` de reco_cloud.py) : la clé `code` ou `projet` tranche, sinon le dossier
    détecté (`code` donne du code, donc une carte à branche), sinon `projet`."""
    if isinstance(valeur_cle, (list, tuple)):
        valeur_cle = valeur_cle[0] if valeur_cle else None
    if nature == "projet":
        if valeur_cle in ("code", "projet"):
            return valeur_cle
        if callable(dossier):
            dossier = dossier()
        return "code" if dossier == "code" else "projet"
    if nature != "hybride":
        return "code"
    return "projet" if valeur_cle == "projet" else "code"


REQUIS_SUR = ("ouvertes", "lancees")


def requis_du_dossier(dossier, cfg=None):
    """(champs exigés, sur quelles tâches) d'une roadmap (#176) : ils se déclarent (`requis`,
    `requis_sur`) et ne suivent pas le travail détecté. Sans déclaration, la règle légère sur les
    tâches lancées ; un ancien `mode: "projet"` garde celle du mode Projet, sur toute ouverte."""
    if cfg is None:
        try:
            with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            cfg = {}
    cfg = cfg if isinstance(cfg, dict) else {}
    projet = cfg.get("mode") == "projet"
    requis = cfg.get("requis")
    if not isinstance(requis, list):
        requis = list(REQUIS_PROJET if projet else REQUIS_CODE)
    sur = cfg.get("requis_sur")
    if sur not in REQUIS_SUR:
        sur = "ouvertes" if projet else "lancees"
    return requis, sur


def travail_du_dossier(dossier):
    """Le travail du DOSSIER (#176, #508) : « projet » si sa nature (`nature_du_projet`) est projet, sinon
    « code » : un projet hybride a du code. « code » donne worktree, branche et fusion ; « projet », le dossier
    partagé et la ligne seule."""
    return "projet" if nature_du_projet(dossier)[0] == "projet" else "code"


def _ecart_regles(dossier, en_plus=""):
    """Le fichier des règles de la roadmap (#167) absent : son écart, sinon rien."""
    r = chemin_regles(dossier)
    if r is None or os.path.isfile(r["absolu"]):
        return []
    return ["absent : %s%s" % (r["chemin"], en_plus if r["defaut"] else "")]


def verifier_projet(dossier):
    """Les écarts d'un dossier sans code : ses règles, sa roadmap et ses numéros, sans git."""
    ecarts = []
    rdir = trouver_roadmap(dossier)
    if rdir is None and os.path.isfile(os.path.join(dossier, DOSSIER_ROADMAP, "ROADMAP.md")):
        # Sans `.claude/roadmap.json`, le panneau ne trouve pas une roadmap rangée hors de la racine.
        return ["absent : .claude/roadmap.json (le panneau ne trouve pas une roadmap rangée hors de la racine)"]
    if rdir is None or not os.path.isfile(os.path.join(rdir, "ROADMAP.md")):
        return ["absent : ROADMAP.md (dans roadmap/ ou à la racine) : pas de roadmap"]

    def lire(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                return f.read()
        except OSError:
            return None

    if not os.path.isfile(os.path.join(rdir, "ROADMAP-fait.md")):
        ecarts.append("absent : ROADMAP-fait.md, à côté de ROADMAP.md")
    ecarts += _ecart_regles(dossier, ", à côté de ROADMAP.md")
    claude = lire(os.path.join(dossier, "CLAUDE.md"))
    if claude is None:
        ecarts.append("absent : CLAUDE.md")
    else:
        presentes = titres(claude, 2)

        def manque(sections):
            return [sec for sec in sections if not any(t.startswith(sec) for t in presentes)]

        if manque(SECTIONS_CLAUDE_PROJET_AVANT):
            for sec in manque(SECTIONS_CLAUDE_PROJET):
                ecarts.append("CLAUDE.md : section « ## %s » absente" % sec)
    roadmap = lire(os.path.join(rdir, "ROADMAP.md")) or ""
    presentes = titres(roadmap, 2)
    for sec in SECTIONS_ROADMAP:
        if not any(t.startswith(sec) for t in presentes):
            ecarts.append("ROADMAP.md : section « ## %s » absente" % sec)
    if not re.search(r"^(- \*\*axe\*\*|Axes en usage)", roadmap, re.M):
        ecarts.append("ROADMAP.md : puce « - **axe** » qui déclare les axes absente de la grammaire")
    ecarts += importer.ecarts_ids(roadmap, lire(os.path.join(rdir, "ROADMAP-fait.md")), exiger=True)
    return ecarts


def verifier(dossier):
    """Les écarts au format, une ligne chacun ; une liste vide veut dire conforme."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if travail_du_dossier(dossier) == "projet":
        return verifier_projet(dossier)
    ecarts = []
    rdir = trouver_roadmap(dossier)
    rangee = os.path.join(dossier, DOSSIER_ROADMAP)
    if rdir is None and os.path.isfile(os.path.join(rangee, "ROADMAP.md")):
        rdir = rangee
    racine = rdir is not None and os.path.normpath(rdir) == os.path.normpath(dossier)
    rel_rm = "" if (rdir is None or racine) else os.path.relpath(rdir, dossier).replace(os.sep, "/") + "/"
    for _, rel in modeles("." if racine else DOSSIER_ROADMAP):
        if rel in FACULTATIFS or rel.endswith(BILANS) or rel.endswith(REGLES) or rel == ".env.example":
            continue
        if rel.startswith(DOSSIER_ROADMAP + "/") and rdir is not None and not racine:
            rel = rel_rm + rel[len(DOSSIER_ROADMAP) + 1:]
        if not os.path.exists(os.path.join(dossier, rel)):
            if rel.endswith("ROADMAP.md") and rdir is None:
                ecarts.append("absent : roadmap/ROADMAP.md (ou ROADMAP.md à la racine) : pas de roadmap")
            else:
                ecarts.append("absent : %s" % rel)
    if rdir is not None:
        ecarts += _ecart_regles(dossier)
    if rdir is not None and not racine and not os.path.isfile(os.path.join(dossier, ".claude", "roadmap.json")):
        ecarts.append("absent : .claude/roadmap.json (le panneau ne trouve pas une roadmap rangée hors de la racine)")

    def lire(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                return f.read()
        except OSError:
            return None

    claude = lire(os.path.join(dossier, "CLAUDE.md"))
    if claude is not None:
        n = len(claude.rstrip("\n").split("\n"))
        if n > 150:
            ecarts.append("CLAUDE.md : %d lignes, plafond 150" % n)
        presentes = titres(claude, 2)
        for s in SECTIONS_CLAUDE:
            if not any(t.startswith(s) for t in presentes):
                ecarts.append("CLAUDE.md : section « ## %s » absente" % s)
        if "### Verrous" not in claude:
            ecarts.append("CLAUDE.md : sous-section « ### Verrous » absente")
    roadmap = lire(os.path.join(rdir, "ROADMAP.md")) if rdir else None
    if roadmap is not None:
        presentes = titres(roadmap, 2)
        for s in SECTIONS_ROADMAP:
            if not any(t.startswith(s) for t in presentes):
                ecarts.append("ROADMAP.md : section « ## %s » absente" % s)
        if not any(t.startswith("Attend") for t in presentes):
            ecarts.append("ROADMAP.md : section « ## Attend <qui> » absente")
        if not re.search(r"^- \*\*axe\*\*", roadmap, re.M):
            ecarts.append("ROADMAP.md : puce « - **axe** » qui déclare les axes absente de la grammaire")
        ecarts += importer.ecarts_ids(roadmap, lire(os.path.join(rdir, "ROADMAP-fait.md")), exiger=True)
    reglages = lire(os.path.join(dossier, ".claude", "settings.json"))
    if reglages is not None:
        try:
            hooks = json.loads(reglages).get("hooks", {}).get("SessionStart", [])
        except ValueError:
            hooks = None
            ecarts.append(".claude/settings.json : JSON invalide")
        if hooks is not None and "session-start.sh" not in json.dumps(hooks):
            ecarts.append(".claude/settings.json : hook SessionStart vers scripts/session-start.sh absent")
        if hooks is not None:
            try:
                perm = (json.loads(reglages).get("permissions") or {})
                perm = perm if isinstance(perm, dict) else {}
                manquent = sum(len([r for r in regles if r not in set(perm.get(cle) or [])])
                               for cle, regles in zip(("allow", "ask", "deny"), permissions_du_modele()))
            except (ValueError, AttributeError, TypeError):
                manquent = 0
            if manquent:
                ecarts.append(".claude/settings.json : %d règle(s) de la liste des sessions cloud manquent "
                              "(onboarding.py permissions DOSSIER --appliquer)" % manquent)
    for rel in ("scripts/session-start.sh", "scripts/new-session.sh"):
        p = os.path.join(dossier, rel)
        if os.path.exists(p) and not os.access(p, os.X_OK):
            ecarts.append("%s : pas exécutable (chmod +x)" % rel)
    if git(dossier, "rev-parse", "--git-dir").returncode != 0:
        ecarts.append("pas de dépôt git")
    else:
        branche = git(dossier, "branch", "--show-current").stdout.strip()
        if branche and branche != "main":
            ecarts.append("dossier principal sur la branche %s, pas sur main" % branche)
    return ecarts


# ---------------------------------------------------------------- historique


def _jour_heure(iso):
    """« 2026-10-12T14:05:00Z » → (« 2026-10-12 », « 2026-10-12 14:05 »), à l'heure locale."""
    if not iso:
        return "", ""
    try:
        d = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return iso[:10], iso[:10]
    if d.tzinfo is not None:
        d = d.astimezone()
    return d.strftime("%Y-%m-%d"), d.strftime("%Y-%m-%d %H:%M")


def _resume(texte, n=300):
    texte = re.sub(r"<!--.*?-->", " ", texte or "", flags=re.S)
    texte = re.sub(r"\s+", " ", texte).strip()
    return texte[:n]


def _gh(dossier, *args):
    try:
        res = subprocess.run(["gh"] + list(args), cwd=dossier, capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        return json.loads(res.stdout or "[]")
    except ValueError:
        return None


def _depuis(mois, aujourdhui=None):
    jour = aujourdhui or datetime.date.today()
    an, m = jour.year, jour.month - mois
    while m <= 0:
        an, m = an - 1, m + 12
    return datetime.date(an, m, min(jour.day, 28)).isoformat()


def _prs(dossier, depuis):
    champs = "number,title,url,createdAt,mergedAt,headRefName,body"
    faites = _gh(dossier, "pr", "list", "--state", "merged", "--search", "merged:>=%s" % depuis,
                 "--limit", "500", "--json", champs)
    if faites is None:
        return None
    ouvertes = _gh(dossier, "pr", "list", "--state", "open", "--limit", "100",
                   "--json", "number,title,url,createdAt,headRefName,body,isDraft") or []
    items = []
    for p in faites:
        ouvert, _ = _jour_heure(p.get("createdAt"))
        _, fait = _jour_heure(p.get("mergedAt"))
        items.append({"cle": "pr-%s" % p.get("number"), "etat": "fait", "titre": p.get("title", ""),
                      "resume": _resume(p.get("body")), "ouvert": ouvert, "fait": fait,
                      "src": p.get("url", ""), "branche": p.get("headRefName", "")})
    for p in ouvertes:
        ouvert, _ = _jour_heure(p.get("createdAt"))
        items.append({"cle": "pr-%s" % p.get("number"), "etat": "ouvert", "titre": p.get("title", ""),
                      "resume": _resume(p.get("body")), "ouvert": ouvert, "fait": "",
                      "src": p.get("url", ""), "branche": p.get("headRefName", "")})
    return items


def _fusions(dossier, depuis):
    res = git(dossier, "log", "--merges", "--first-parent", "--since=%s" % depuis,
              "--format=%H%x1f%cI%x1f%s%x1f%b%x1e", "HEAD")
    if res.returncode != 0:
        return []
    items = []
    for bloc in res.stdout.split("\x1e"):
        champs = bloc.strip("\n").split("\x1f")
        if len(champs) < 3 or not champs[0]:
            continue
        sha, quand, sujet = champs[0], champs[1], champs[2]
        corps = champs[3] if len(champs) > 3 else ""
        m = re.search(r"Merge (?:branch|pull request #\d+ from) '?([^'\s]+)'?", sujet)
        branche = m.group(1) if m else ""
        debut = git(dossier, "log", "--reverse", "--format=%cI", "%s^1..%s^2" % (sha, sha))
        premier = (debut.stdout.split("\n")[0] if debut.returncode == 0 else "") or quand
        sujets = git(dossier, "log", "--no-merges", "--format=%s", "%s^1..%s^2" % (sha, sha))
        detail = "; ".join(sujets.stdout.split("\n")[:5]) if sujets.returncode == 0 else ""
        ouvert, _ = _jour_heure(premier)
        _, fait = _jour_heure(quand)
        items.append({"cle": "fusion-%s" % sha[:7], "etat": "fait", "titre": sujet,
                      "resume": _resume(corps + " " + detail), "ouvert": ouvert, "fait": fait,
                      "src": "commit %s" % sha[:7], "branche": branche})
    return items


def _commits(dossier, depuis):
    """Une entrée par commit (hors fusions) : le dépôt qui publie un changement par commit."""
    res = git(dossier, "log", "--no-merges", "--since=%s" % depuis, "--format=%h%x1f%cI%x1f%s%x1f%b%x1e", "HEAD")
    if res.returncode != 0:
        return []
    items = []
    for bloc in res.stdout.split("\x1e"):
        champs = bloc.strip("\n").split("\x1f")
        if len(champs) < 3 or not champs[0]:
            continue
        jour, heure = _jour_heure(champs[1])
        corps = champs[3] if len(champs) > 3 else ""
        corps = "\n".join(l for l in corps.split("\n") if not re.match(r"^[A-Za-z-]+: ", l))
        items.append({"cle": "commit-%s" % champs[0], "etat": "fait", "titre": champs[2],
                      "resume": _resume(champs[2] + " " + corps), "ouvert": jour, "fait": heure,
                      "src": "commit %s" % champs[0], "branche": ""})
    return items


def _commits_par_jour(dossier, depuis):
    res = git(dossier, "log", "--no-merges", "--since=%s" % depuis, "--format=%h%x1f%cI%x1f%s", "HEAD")
    if res.returncode != 0:
        return []
    jours = {}
    for ligne in res.stdout.splitlines():
        champs = ligne.split("\x1f")
        if len(champs) < 3:
            continue
        jour, heure = _jour_heure(champs[1])
        j = jours.setdefault(jour, {"shas": [], "sujets": [], "heure": heure})
        j["shas"].append(champs[0])
        j["sujets"].append(champs[2])
        j["heure"] = max(j["heure"], heure)
    items = []
    for jour in sorted(jours):
        j = jours[jour]
        premier = j["shas"][-1]
        items.append({"cle": "jour-%s" % jour, "etat": "fait", "titre": j["sujets"][0],
                      "resume": _resume(" ; ".join(j["sujets"][:8])), "ouvert": jour, "fait": j["heure"],
                      "src": "commit %s" % premier, "branche": "", "commits": len(j["shas"])})
    return items


def relever(dossier, mois=6, avec_gh=True, aujourdhui=None, par="auto"):
    """L'historique des `mois` derniers mois : les PR (fusionnées et ouvertes) si GitHub en a,
    sinon les fusions de la branche courante, sinon les commits : un par tâche jusqu'à
    PAR_COMMIT_MAX commits (`par` = auto), ou toujours (`commit`), ou groupés par jour (`jour`)."""
    if par not in ("auto", "commit", "jour"):
        raise Erreur("par : auto, commit ou jour")
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if travail_du_dossier(dossier) == "projet":
        raise Erreur("historique : un dossier en mode Projet n'a ni PR ni fusions ; ses tâches s'écrivent à la main")
    if git(dossier, "rev-parse", "--git-dir").returncode != 0:
        raise Erreur("pas de dépôt git dans %s" % dossier)
    depuis = _depuis(mois, aujourdhui)
    source, items = "aucun", []
    prs = _prs(dossier, depuis) if avec_gh else None
    if prs and any(i["etat"] == "fait" for i in prs):
        source, items = "pr", prs
    else:
        items = _fusions(dossier, depuis)
        if items:
            source = "fusions"
        else:
            items = _commits(dossier, depuis) if par != "jour" else []
            if par == "jour" or (par == "auto" and len(items) > PAR_COMMIT_MAX):
                items, source = _commits_par_jour(dossier, depuis), "jours"
            else:
                source = "commits"
            if not items:
                source = "aucun"
        items += [i for i in (prs or []) if i["etat"] == "ouvert"]
    items.sort(key=lambda i: (i["etat"] != "fait", i["fait"] or i["ouvert"], i["cle"]))
    return {
        "source": source,
        "depuis": depuis,
        "consigne": ("Pour chaque item, ajoute libelle (verbe à l'infinitif + objet, sans accent grave, "
                     "barre verticale ni crochet), axe (un axe déclaré dans ROADMAP.md) et conclusion "
                     "(une ligne de %d caractères au plus : ce qui a été livré). Retire un item qui ne "
                     "mérite pas sa ligne. Puis : historique-ecrire DOSSIER --lignes <ce fichier>." % CONCLUSION_MAX),
        "items": items,
    }


def _axes_declares(texte):
    for ligne in texte.split("\n"):
        if re.match(r"^(?:Axes en usage|- \*\*axe\*\*)", ligne.strip(), re.I):
            return re.findall(r"`([a-z0-9][a-z0-9-]*)`", ligne)
    return []


def _plus_grand_id(*textes):
    ids = [int(x) for t in textes for x in re.findall(r"[\[|]\s*id:(?:[A-Z]{2,4}-)?(\d+)\s*[|\]]", t)]
    return max(ids) if ids else 0


def _propre(texte):
    return re.sub(r"\s+", " ", re.sub(r"[`|\[\]]", "", texte or "")).strip()


def _inserer(texte, titre_section, nouvelles):
    """Les lignes `nouvelles` en tête de la section `## titre_section` (créée en fin de fichier si absente)."""
    lignes = texte.rstrip("\n").split("\n")
    at = next((i for i, l in enumerate(lignes) if l.strip() == "## " + titre_section), None)
    if at is None:
        lignes += ["", "## " + titre_section, ""] + nouvelles
        return "\n".join(lignes) + "\n"
    fin = at + 1
    while fin < len(lignes) and lignes[fin].strip() == "":
        fin += 1
    bloc = [""] + nouvelles + ([""] if fin < len(lignes) else [])
    return "\n".join(lignes[:at + 1] + bloc + lignes[fin:]) + "\n"


def ecrire_historique(dossier, chemin_lignes):
    """Écrit l'historique complété : une ligne cochée par item fait dans ROADMAP-fait.md (les plus
    récentes en tête) avec son bilan, une ligne ouverte par PR ouverte dans « Prochain »."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    rdir = trouver_roadmap(dossier)
    if rdir is None:
        raise Erreur("pas de roadmap dans %s : poser la structure d'abord (init)" % dossier)
    p_open, p_done, p_bilans = (os.path.join(rdir, f) for f in ("ROADMAP.md", "ROADMAP-fait.md", BILANS))
    with open(p_open, encoding="utf-8") as f:
        ouvert = f.read()
    try:
        with open(p_done, encoding="utf-8") as f:
            fait = f.read()
    except OSError:
        fait = "# Roadmap : fait\n\n## Fait\n"
    if any(l.startswith("- [x]") or l.startswith("- [X]") for l in lignes_de_taches(fait)):
        raise Erreur("ROADMAP-fait.md porte déjà des tâches : la reconstitution ne sert qu'à une roadmap neuve")
    try:
        with open(chemin_lignes, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as e:
        raise Erreur("historique illisible (%s) : %s" % (chemin_lignes, e))
    items = data.get("items") if isinstance(data, dict) else data
    if not isinstance(items, list) or not items:
        raise Erreur("aucun item à écrire")
    axes = _axes_declares(ouvert)
    for i in items:
        lib, axe = _propre(i.get("libelle")), (i.get("axe") or "").strip()
        if not lib:
            raise Erreur("item %s : libelle manquant" % i.get("cle"))
        if not AXE.match(axe) or (axes and axe not in axes):
            raise Erreur("item %s : axe « %s » absent des axes déclarés (%s)" % (i.get("cle"), axe, ", ".join(axes)))
        if i.get("etat") == "fait" and not re.match(r"^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$", i.get("fait") or ""):
            raise Erreur("item %s : fait « %s » n'est pas une date" % (i.get("cle"), i.get("fait")))
    faits = sorted([i for i in items if i.get("etat") == "fait"], key=lambda i: i["fait"])
    ouverts = sorted([i for i in items if i.get("etat") == "ouvert"], key=lambda i: i.get("ouvert") or "")
    n = _plus_grand_id(ouvert, fait)
    lignes_faites, rangs, lignes_ouvertes = [], [], []
    for i in faits:
        n += 1
        champs = [i["axe"].strip(), "id:%d" % n]
        if i.get("ouvert"):
            champs.append("ouvert:%s" % i["ouvert"])
        champs.append("fait:%s" % i["fait"])
        if i.get("src"):
            champs.append("src:%s" % _propre(i["src"]))
        lignes_faites.append("- [x] %s `[%s]` ; reconstituée de l'historique" % (_propre(i["libelle"]), " | ".join(champs)))
        conclusion = _propre(i.get("conclusion") or i.get("libelle"))[:CONCLUSION_MAX]
        rangs.append([i["fait"][:10], str(n), conclusion, SOUCI_HISTORIQUE, "", "", "", _propre(i.get("src"))])
    for i in ouverts:
        n += 1
        champs = [i["axe"].strip(), "id:%d" % n]
        if i.get("ouvert"):
            champs.append("ouvert:%s" % i["ouvert"])
        if i.get("branche"):
            champs.append("branche:%s" % _propre(i["branche"]))
        if i.get("src"):
            champs.append("src:%s" % _propre(i["src"]))
        lignes_ouvertes.append("- [ ] %s `[%s]`" % (_propre(i["libelle"]), " | ".join(champs)))
    if lignes_faites:
        fait = _inserer(fait, "Fait", list(reversed(lignes_faites)))
        with open(p_done, "w", encoding="utf-8") as f:
            f.write(fait)
        neuf = not os.path.isfile(p_bilans) or os.path.getsize(p_bilans) == 0
        tampon = io.StringIO()
        w = csv.writer(tampon, lineterminator="\n")
        if neuf:
            w.writerow(ENTETE_BILANS)
        w.writerows(rangs)
        with open(p_bilans, "a", encoding="utf-8") as f:
            f.write(tampon.getvalue())
    if lignes_ouvertes:
        ouvert = _inserer(ouvert, "Prochain", lignes_ouvertes)
        with open(p_open, "w", encoding="utf-8") as f:
            f.write(ouvert)
    premier = n - len(lignes_faites) - len(lignes_ouvertes) + 1
    print("Historique écrit : %d tâche(s) faite(s)%s, %d ouverte(s)." % (
        len(lignes_faites), " (#%d à #%d)" % (premier, premier + len(lignes_faites) - 1) if lignes_faites else "",
        len(lignes_ouvertes)))
    return len(lignes_faites), len(lignes_ouvertes)


# ---------------------------------------------------------------- import d'une roadmap existante


def reglages_import(dossier):
    """(qui, requis) d'un dossier déjà posé, lus dans `.claude/roadmap.json` : la personne (`me`) et
    les champs exigés ; sans dossier, personne et `id` seul."""
    if not dossier:
        return "", ["id"]
    dossier = os.path.abspath(os.path.expanduser(dossier))
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f) or {}
    except (OSError, ValueError):
        cfg = {}
    me = cfg.get("me") or []
    qui = me[0] if isinstance(me, list) and me else (me if isinstance(me, str) else "")
    requis = cfg.get("requis") or (REQUIS_PROJET if cfg.get("mode") == "projet" else ["id"])
    return qui, requis


# ---------------------------------------------------------------- règles, écriture et preuves du projet (#158)

# Une source hors du dossier : `gmail:in:sent`. Un chemin n'a pas de « : » avant son premier « / ».
SOURCE_PREUVE = re.compile(r"^[a-z][a-z0-9-]*:")


def _chemin_lisible(v):
    """Un chemin déclaré : une chaîne non vide, sans retour à la ligne ni accent grave (ses valeurs
    passent dans les consignes de Claude, comme `design`)."""
    return isinstance(v, str) and v.strip() != "" and not re.search(r"[\r\n`]", v)


def _aplatir(texte):
    """Une consigne d'une ligne : retours à la ligne en espaces, accent grave en apostrophe."""
    return re.sub(r"\s+", " ", texte.replace("`", "'")).strip()


def _titre_preuves(p):
    """Le titre de `"#<titre>"`, ou None : vide, ou à retour à la ligne ou accent grave."""
    if isinstance(p, str) and p.startswith("#") and _chemin_lisible(p[1:]):
        return p[1:].strip()
    return None


def _absolu(dossier, chemin):
    chemin = os.path.expanduser(chemin.strip())
    return chemin if os.path.isabs(chemin) else os.path.join(dossier, chemin)


def chemin_regles(dossier, cfg=None):
    """Le fichier des règles de la roadmap (#167) : `regles` de `.claude/roadmap.json` s'il est déclaré,
    sinon `ROADMAP-REGLES.md` à côté de `ROADMAP.md` (`defaut`). None : ni l'un ni roadmap."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if cfg is None:
        try:
            with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            cfg = {}
    v = cfg.get("regles") if isinstance(cfg, dict) else None
    if _chemin_lisible(v):
        return {"chemin": v.strip(), "absolu": _absolu(dossier, v), "defaut": False}
    rdir = trouver_roadmap(dossier)
    if rdir is None:
        return None
    absolu = os.path.join(rdir, REGLES)
    return {"chemin": os.path.relpath(absolu, dossier).replace(os.sep, "/"), "absolu": absolu, "defaut": True}


def _dans(dossier, chemin):
    """Vrai si `chemin`, liens résolus, reste dans `dossier` : rien ne se pose hors du projet."""
    racine = os.path.realpath(dossier)
    return os.path.realpath(chemin).startswith(racine + os.sep)


def modele_regles(dossier):
    """Le modèle du fichier des règles du mode du dossier, rendu pour lui (son nom, sa personne), et ce mode."""
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        cfg = {}
    cfg = cfg if isinstance(cfg, dict) else {}
    nom = cfg.get("name") if isinstance(cfg.get("name"), str) and cfg["name"].strip() else os.path.basename(dossier)
    me = cfg.get("me")
    qui = me[0] if isinstance(me, list) and me and isinstance(me[0], str) else (me if isinstance(me, str) and me else "l'équipe")
    mode = travail_du_dossier(dossier)
    racine = MODELES_PROJET if mode == "projet" else MODELES
    with open(os.path.join(racine, DOSSIER_ROADMAP, REGLES), encoding="utf-8") as f:
        return rendre(f.read(), {"NOM": _aplatir(nom), "QUI": _aplatir(qui)}), mode


# La section des règles que fixe le plugin (#276), la même dans tout projet d'un mode (#290).
TITRE_OUTIL = "Règles de l'outil"


def section_outil(texte):
    """(début, fin) de la section « ## Règles de l'outil » dans `texte`, jusqu'au titre de niveau 2
    suivant, hors blocs de code ; None si elle n'y est pas."""
    debut, pos, bloc = None, 0, False
    for l in texte.splitlines(True):
        if l.lstrip().startswith("```"):
            bloc = not bloc
        elif not bloc and re.match(r"^## ", l):
            if debut is not None:
                return debut, pos
            if l[3:].strip() == TITRE_OUTIL:
                debut = pos
        pos += len(l)
    return None if debut is None else (debut, pos)


def _premier_titre(texte):
    """La position du premier titre de niveau 2 hors blocs de code, sinon None."""
    pos, bloc = 0, False
    for l in texte.splitlines(True):
        if l.lstrip().startswith("```"):
            bloc = not bloc
        elif not bloc and re.match(r"^## ", l):
            return pos
        pos += len(l)
    return None


def _normale(section):
    return "\n".join(l.rstrip() for l in section.strip("\n").split("\n"))


def etat_regles_outil(dossier):
    """La section « Règles de l'outil » du fichier des règles, comparée à celle du modèle du mode (#290) :
    {etat: a_jour | absente | differente, chemin, mode}. None : pas de roadmap, ou pas de fichier des règles."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    r = chemin_regles(dossier)
    if r is None or not os.path.isfile(r["absolu"]):
        return None
    with open(r["absolu"], encoding="utf-8", errors="replace") as f:
        texte = f.read()
    modele, mode = modele_regles(dossier)
    a, m = section_outil(texte), section_outil(modele)
    if a is None:
        etat = "absente"
    else:
        etat = "a_jour" if _normale(texte[a[0]:a[1]]) == _normale(modele[m[0]:m[1]]) else "differente"
    return {"etat": etat, "chemin": r["chemin"], "mode": mode}


def poser_regles(dossier, outil=False):
    """Pose le fichier des règles de la roadmap depuis le modèle du mode, s'il manque (#167) ; jamais
    d'écrasement. Avec `outil` (#290), un fichier déjà là reçoit la seule section « Règles de l'outil »
    du modèle, à la place de la sienne ou, sans elle, avant son premier titre : le reste ne bouge pas.
    Rend son chemin absolu, ou None s'il était déjà là et n'a pas changé."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    r = chemin_regles(dossier)
    if r is None:
        raise Erreur("pas de roadmap dans %s : lancer d'abord l'onboarding" % dossier)
    if not _dans(dossier, r["absolu"]):
        raise Erreur("regles « %s » sort du projet : rien n'est posé hors de %s" % (r["chemin"], dossier))
    if os.path.exists(r["absolu"]):
        if outil:
            return _poser_section_outil(dossier, r)
        print("Gardé tel quel : %s" % r["chemin"])
        return None
    texte, _ = modele_regles(dossier)
    os.makedirs(os.path.dirname(r["absolu"]), exist_ok=True)
    with open(r["absolu"], "w", encoding="utf-8") as f:
        f.write(texte)
    print("Posé : %s, à remplir avec les règles du projet." % r["chemin"])
    return r["absolu"]


def _poser_section_outil(dossier, r):
    """Remplace dans le fichier des règles `r` la seule section « Règles de l'outil » par celle du modèle (#290)."""
    with open(r["absolu"], encoding="utf-8") as f:
        texte = f.read()
    modele, mode = modele_regles(dossier)
    m = section_outil(modele)
    neuve = modele[m[0]:m[1]].rstrip("\n") + "\n"
    a = section_outil(texte)
    if a is not None:
        if _normale(texte[a[0]:a[1]]) == _normale(neuve):
            print("Règles de l'outil déjà à jour : %s" % r["chemin"])
            return None
        suite = texte[a[1]:]
        nouveau = texte[:a[0]] + neuve + ("\n" if suite else "") + suite
        quoi = "remplacée par celle du modèle %s" % mode
    else:
        p = _premier_titre(texte)
        if p is None:
            nouveau = texte.rstrip("\n") + "\n\n" + neuve if texte.strip() else neuve
        else:
            nouveau = texte[:p] + neuve + "\n" + texte[p:]
        quoi = "posée depuis le modèle %s" % mode
    with open(r["absolu"], "w", encoding="utf-8") as f:
        f.write(nouveau)
    print("Règles de l'outil %s : %s ; le reste du fichier est gardé tel quel." % (quoi, r["chemin"]))
    return r["absolu"]


# RM-870 : les règles communes d'une session cloud, un bloc numéroté dans docs/session-cloud.md. Le reste du fichier
# est au projet et l'emporte ; le bloc ne se retouche pas sur place, il se remplace.
OUVRE_CLOUD = re.compile(r"^<!-- roadmap:regles-cloud v(\d+) -->[ \t]*$", re.M)
FERME_CLOUD = re.compile(r"^<!-- /roadmap:regles-cloud -->[ \t]*$", re.M)


def modele_regles_cloud():
    """Le modèle de docs/session-cloud.md : le bloc commun, puis la partie du projet, à remplir."""
    with open(os.path.join(MODELES, *DOC_CLOUD.split("/")), encoding="utf-8") as f:
        return f.read()


def bloc_regles_cloud(texte):
    """Le bloc commun de `texte` : {etat: bloc, version, texte, entier, debut, fin}, `texte` sans ses marqueurs.
    {etat: sans} sans aucun marqueur ; {etat: casse} quand il en manque un, qu'ils sont en double ou à l'envers."""
    ouvre, ferme = list(OUVRE_CLOUD.finditer(texte)), list(FERME_CLOUD.finditer(texte))
    if not ouvre and not ferme:
        return {"etat": "sans"}
    if len(ouvre) != 1 or len(ferme) != 1 or ferme[0].start() < ouvre[0].end():
        return {"etat": "casse"}
    o, f = ouvre[0], ferme[0]
    return {"etat": "bloc", "version": int(o.group(1)), "texte": _normale(texte[o.end():f.start()]),
            "entier": texte[o.start():f.end()], "debut": o.start(), "fin": f.end()}


def etat_regles_cloud(dossier):
    """Les règles communes de docs/session-cloud.md, comparées au modèle du plugin : {etat, version, modele, chemin}.
    a_jour ; absent (pas de fichier) ; sans_bloc (un fichier du projet seul) ; en_retard (version plus ancienne) ;
    modifie (même version, texte retouché) ; plus_recent (posé par un plugin plus neuf) ; casse (marqueurs abîmés)."""
    chemin = os.path.join(os.path.abspath(os.path.expanduser(dossier)), *DOC_CLOUD.split("/"))
    m = bloc_regles_cloud(modele_regles_cloud())
    rendu = {"etat": "absent", "version": None, "modele": m["version"], "chemin": chemin}
    if not os.path.isfile(chemin):
        return rendu
    with open(chemin, encoding="utf-8", errors="replace") as f:
        b = bloc_regles_cloud(f.read())
    if b["etat"] != "bloc":
        return dict(rendu, etat="sans_bloc" if b["etat"] == "sans" else "casse")
    if b["version"] != m["version"]:
        etat = "en_retard" if b["version"] < m["version"] else "plus_recent"
    else:
        etat = "a_jour" if b["texte"] == m["texte"] else "modifie"
    return dict(rendu, etat=etat, version=b["version"])


def poser_regles_cloud(dossier, appliquer=False):
    """Pose les règles communes d'une session cloud (RM-870), ou remplace leur seul bloc par celui du modèle ; un
    fichier du projet sans bloc le reçoit avant son premier titre. Rien d'autre ne bouge, et rien ne s'écrit sans
    `appliquer`. Rend l'état d'avant, avec `ecrit`."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    e = etat_regles_cloud(dossier)
    if not _dans(dossier, e["chemin"]):
        raise Erreur("%s sort du projet : rien n'est posé hors de %s" % (DOC_CLOUD, dossier))
    if e["etat"] == "casse":
        raise Erreur("%s : marqueurs des règles communes abîmés (un seul « <!-- roadmap:regles-cloud v… --> », puis un "
                     "seul « <!-- /roadmap:regles-cloud --> ») : les réparer ou les retirer, puis relancer" % DOC_CLOUD)
    if e["etat"] in ("a_jour", "plus_recent"):
        print("%s : règles communes %s, rien à écrire." % (
            DOC_CLOUD, "à jour (v%d)" % e["version"] if e["etat"] == "a_jour"
            else "plus récentes (v%d) que ce plugin (v%d), à mettre à jour" % (e["version"], e["modele"])))
        return dict(e, ecrit=False)
    quoi = {"absent": "le document entier, posé depuis le modèle (sa partie « Propre à ce projet » reste à remplir)",
            "sans_bloc": "règles communes ajoutées avant le premier titre, le texte du projet gardé",
            "en_retard": "règles communes v%s remplacées par la v%d" % (e["version"], e["modele"]),
            "modifie": "règles communes retouchées sur place, remplacées par celles du modèle (une règle propre au "
                       "projet s'écrit hors du bloc)"}[e["etat"]]
    if not appliquer:
        print("%s : %s. Rien n'est écrit sans --appliquer." % (DOC_CLOUD, quoi))
        return dict(e, ecrit=False)
    modele = modele_regles_cloud()
    entier = bloc_regles_cloud(modele)["entier"]
    if e["etat"] == "absent":
        nouveau = modele
    else:
        with open(e["chemin"], encoding="utf-8") as f:
            texte = f.read()
        b = bloc_regles_cloud(texte)
        if b["etat"] == "bloc":
            nouveau = texte[:b["debut"]] + entier + texte[b["fin"]:]
        else:
            p = _premier_titre(texte)
            nouveau = (texte.rstrip("\n") + "\n\n" if texte.strip() else "") + entier + "\n" if p is None \
                else texte[:p] + entier + "\n\n" + texte[p:]
    os.makedirs(os.path.dirname(e["chemin"]), exist_ok=True)
    with open(e["chemin"], "w", encoding="utf-8") as f:
        f.write(nouveau)
    print("%s : %s." % (DOC_CLOUD, quoi))
    return dict(e, ecrit=True)


def declarations(dossier, cfg=None):
    """Ce que le projet déclare sur sa roadmap dans `.claude/roadmap.json` (#158) : son fichier de
    règles (`regles`), son outil d'écriture (`ecriture`, un objet `{outil, consigne}`) et où chercher
    la preuve qu'une tâche est faite (`preuves`, une liste de lieux ou `"#<titre>"`, une section du
    fichier de règles). Les valeurs normalisées et leurs `soucis` ; une valeur d'un mauvais type
    s'ignore, et le souci le dit. Lu par le doctor, l'onboarding et les skills qui écrivent."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    if cfg is None:
        try:
            with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            cfg = {}
    cfg = cfg if isinstance(cfg, dict) else {}
    out = {"regles": None, "ecriture": None, "ecriture_illisible": False, "preuves": [], "soucis": []}
    soucis = out["soucis"]

    if "regles" in cfg and not _chemin_lisible(cfg["regles"]):
        soucis.append("regles n'est pas un chemin lisible, ignoré")
    regles = chemin_regles(dossier, cfg)
    if regles:
        out["regles"] = dict(regles, existe=os.path.isfile(regles["absolu"]))
        if not out["regles"]["existe"]:
            soucis.append(("%s absent : onboarding.py regles le pose depuis le modèle" if regles["defaut"]
                           else "regles « %s » introuvable") % regles["chemin"])

    if "ecriture" in cfg:
        e = cfg["ecriture"]
        consigne = e.get("consigne") if isinstance(e, dict) else None
        if not (isinstance(e, dict) and _chemin_lisible(e.get("outil")) and isinstance(consigne, str) and consigne.strip()):
            out["ecriture_illisible"] = True
            soucis.append("ecriture n'est pas un objet {outil, consigne} : rien ne s'écrit tant qu'elle n'est pas corrigée")
        else:
            absolu = _absolu(dossier, e["outil"])
            out["ecriture"] = {"outil": e["outil"].strip(), "outil_absolu": absolu,
                               "outil_existe": os.path.isfile(absolu), "consigne": _aplatir(consigne)}
            if not out["ecriture"]["outil_existe"]:
                soucis.append("ecriture.outil « %s » introuvable" % e["outil"].strip())

    if "preuves" in cfg:
        p = cfg["preuves"]
        titre = _titre_preuves(p)
        if titre:
            regles = out["regles"]
            texte = ""
            if regles and regles["existe"]:
                with open(regles["absolu"], encoding="utf-8", errors="replace") as f:
                    texte = f.read()
            existe = bool(re.search(r"(?m)^#{2,6}\s+%s\s*$" % re.escape(titre), texte))
            out["preuves"].append({"lieu": p, "type": "section", "existe": existe})
            if not regles:
                soucis.append("preuves « %s » : une section des règles, sans regles déclaré" % p)
            elif not existe:
                soucis.append("preuves : section « %s » absente de %s" % (titre, regles["chemin"]))
        elif isinstance(p, list):
            for lieu in p:
                if not _chemin_lisible(lieu):
                    soucis.append("preuves : %r n'est pas un lieu lisible, ignoré" % (lieu,))
                elif SOURCE_PREUVE.match(lieu.strip()):
                    out["preuves"].append({"lieu": lieu.strip(), "type": "source"})
                else:
                    absolu = _absolu(dossier, lieu)
                    existe = os.path.exists(absolu)
                    out["preuves"].append({"lieu": lieu.strip(), "type": "chemin", "absolu": absolu, "existe": existe})
                    if not existe:
                        soucis.append("preuves « %s » introuvable" % lieu.strip())
        else:
            soucis.append("preuves n'est ni une liste de lieux ni « #<titre> » d'une section des règles, ignoré")
    return out


# ---------------------------------------------------------------- design system (#129)

# Un dossier de ce nom est un design system ; un modèle Office l'est partout, un document seulement
# rangé dans un dossier de modèles (les decks d'AAFES, un par type de tâche).
DOSSIERS_DESIGN = {"design", "design-system", "design_system", "designsystem"}
DOSSIERS_MODELES = {"templates", "modeles", "modèles", "gabarits"}
MODELES_OFFICE = (".potx", ".dotx", ".xltx")
DOCUMENTS = (".pptx", ".docx", ".xlsx", ".key")
SANS_DESIGN = {".git", "node_modules", ".build", "Pods", "DerivedData", "build", "dist", ".venv", "venv", "_inbox"}
PROFONDEUR_DESIGN = 4


def normaliser_design(v):
    """`design` des réponses ou de `--poser` : liste d'entrées `{chemin, pour?, skill?}` (une chaîne vaut son
    chemin), « aucun » pour un projet qui s'en passe ; None ou liste vide : rien de déclaré."""
    if v is None or v == []:
        return None
    if v == "aucun":
        return "aucun"
    if not isinstance(v, list):
        raise Erreur("design : une liste d'entrées {chemin, pour}, ou « aucun »")
    out = []
    for e in v:
        e = {"chemin": e} if isinstance(e, str) else e
        chemin = e.get("chemin") if isinstance(e, dict) else None
        if not isinstance(chemin, str) or not chemin.strip():
            raise Erreur("design : entrée %r sans chemin" % (e,))
        # Comme le panneau, qui le cite dans la règle des maquettes : ni retour à la ligne ni accent grave.
        if re.search(r"[\r\n`]", chemin):
            raise Erreur("design : chemin %r avec un retour à la ligne ou un accent grave" % chemin)
        entree = {"chemin": chemin.strip()}
        pour = e.get("pour")
        if isinstance(pour, str) and pour.strip():
            entree["pour"] = pour.strip()
        # #292 : la skill de design du projet, un nom de skill (`plugin:skill`) et rien d'autre.
        skill = e.get("skill")
        if skill is not None:
            if not isinstance(skill, str) or not re.fullmatch(r"[\w.-]+(?::[\w.-]+)?", skill.strip()):
                raise Erreur("design : skill %r, un nom de skill attendu (plugin:skill)" % (skill,))
            entree["skill"] = skill.strip()
        out.append(entree)
    return out


def reperer_design(dossier):
    """Les design systems déjà là, chemins relatifs au projet, triés : un dossier `design/` (ou d'un
    nom voisin), le dossier d'un `.design-sync/config.json`, un modèle de document ou de deck."""
    trouves = set()
    racine = os.path.abspath(dossier)
    for haut, dossiers, fichiers in os.walk(racine):
        rel = os.path.relpath(haut, racine)
        profondeur = 0 if rel == "." else rel.count(os.sep) + 1
        prefixe = "" if rel == "." else rel.replace(os.sep, "/") + "/"
        if os.path.isfile(os.path.join(haut, ".design-sync", "config.json")):
            trouves.add(prefixe or "./")
        for d in list(dossiers):
            if d.lower() in DOSSIERS_DESIGN:
                trouves.add(prefixe + d + "/")
        modeles = os.path.basename(haut).lower() in DOSSIERS_MODELES
        for f in fichiers:
            bas = f.lower()
            if bas.endswith(MODELES_OFFICE) or (modeles and bas.endswith(DOCUMENTS)):
                trouves.add(prefixe + f)
        # Ni dans un design system déjà trouvé, ni dans les dossiers techniques, ni trop profond.
        dossiers[:] = [d for d in dossiers if d not in SANS_DESIGN and d.lower() not in DOSSIERS_DESIGN
                       and not d.startswith(".") and profondeur < PROFONDEUR_DESIGN]
    return sorted(trouves)


def design(dossier, poser=None):
    """Sans `poser` : la déclaration de `.claude/roadmap.json` et les candidats. Avec : écrit `design`
    dans `.claude/roadmap.json`, le reste du fichier gardé ; le fichier doit exister (init le pose)."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    chemin = os.path.join(dossier, ".claude", "roadmap.json")
    cfg = None
    if os.path.isfile(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except ValueError as e:
            raise Erreur(".claude/roadmap.json illisible : %s" % e)
        if not isinstance(cfg, dict):
            raise Erreur(".claude/roadmap.json n'est pas un objet JSON")
    if poser is None:
        return {"declare": (cfg or {}).get("design"), "candidats": reperer_design(dossier)}
    if cfg is None:
        raise Erreur("pas de .claude/roadmap.json dans %s : onboarder le projet d'abord (init)" % dossier)
    try:
        valeur = normaliser_design(json.loads(poser))
    except ValueError as e:
        raise Erreur("--poser : JSON illisible (%s)" % e)
    if valeur is None:
        raise Erreur("--poser : rien à déclarer (une liste d'entrées, ou « aucun »)")
    cfg["design"] = valeur
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")
    print("Design system déclaré dans .claude/roadmap.json.")
    return {"declare": valeur, "candidats": reperer_design(dossier)}


# ---------------------------------------------------------------- le préfixe de numéro du projet (#813)

PREFIXE_RE = re.compile(r"^[A-Z]{2,4}$")


def proposer_prefixe(nom):
    """Le préfixe de numéro qu'on propose pour un projet (#813) : les initiales de deux mots (« Split My Bill » → SM,
    « ad Bricks » → AB), sinon les deux premières lettres du nom, en majuscules sans accents ; None si le nom n'en
    donne pas deux."""
    plat = "".join(c for c in unicodedata.normalize("NFD", nom or "") if not unicodedata.combining(c))
    mots = re.findall(r"[A-Za-z]+", plat)
    if len(mots) >= 2:
        candidat = mots[0][0] + mots[1][0]
    elif mots and len(mots[0]) >= 2:
        candidat = mots[0][:2]
    else:
        return None
    candidat = candidat.upper()
    return candidat if PREFIXE_RE.match(candidat) else None


def prefixe(dossier, poser=None):
    """Le préfixe de numéro du projet (#813) : sans `poser`, ce que déclare `.claude/roadmap.json` et ce qu'on propose
    d'après le nom du projet, rien d'écrit (un préfixe ne s'écrit que sur demande explicite) ; avec `poser` (2 à 4
    majuscules), l'écrit dans `.claude/roadmap.json`, le reste du fichier gardé. Sans préfixe, les numéros restent nus."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    chemin = os.path.join(dossier, ".claude", "roadmap.json")
    cfg = None
    if os.path.isfile(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except ValueError as e:
            raise Erreur(".claude/roadmap.json illisible : %s" % e)
        if not isinstance(cfg, dict):
            raise Erreur(".claude/roadmap.json n'est pas un objet JSON")
    nom = (cfg or {}).get("name") if isinstance((cfg or {}).get("name"), str) else os.path.basename(dossier)
    if poser is None:
        return {"declare": (cfg or {}).get("prefixe"), "propose": proposer_prefixe(nom)}
    if cfg is None:
        raise Erreur("pas de .claude/roadmap.json dans %s : onboarder le projet d'abord (init)" % dossier)
    if not PREFIXE_RE.match(poser):
        raise Erreur("--poser : le préfixe est de 2 à 4 lettres majuscules (RM), pas « %s »" % poser)
    cfg["prefixe"] = poser
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")
    print("Préfixe %s déclaré dans .claude/roadmap.json : les lignes neuves portent id:%s-N." % (poser, poser))
    return {"declare": poser, "propose": proposer_prefixe(nom)}


# ---------------------------------------------------------------- un jeu de plugins par projet (#659)

PLUGINS_PAR_PROJET = os.path.join(os.path.dirname(HERE), "references", "plugins-par-projet.json")


def _nom_plugin(i):
    return i.split("@")[0]


def _marche(i):
    return i.split("@", 1)[1] if "@" in i else ""


def jeu_de_plugins(plugins, travail, ios, reglages_projet, familles=None):
    """Pure. `plugins` : la liste effective de `claude plugin list --json`. Rend {couper, a_choisir, gardes} :
    couper = les plugins activés dont la famille ne sert pas le projet (code si travail == « projet », ios hors
    iOS) ; a_choisir = les autres activés hors familles, hors « toujours », hors @builtin et non décidés (clé
    présente) dans `enabledPlugins` du projet ; gardes = le reste."""
    if familles is None:
        with open(PLUGINS_PAR_PROJET, encoding="utf-8") as f:
            familles = json.load(f)
    fam = familles.get("familles", {})
    toujours = set(familles.get("toujours", []))
    inutiles = set()
    if travail == "projet":
        inutiles |= set(fam.get("code", []))
    if not ios:
        inutiles |= set(fam.get("ios", []))
    connus = {n for noms in fam.values() for n in noms}
    decides = (reglages_projet or {}).get("enabledPlugins") or {}
    out = {"couper": [], "a_choisir": [], "gardes": []}
    for p in plugins or []:
        i, nom = p.get("id", ""), _nom_plugin(p.get("id", ""))
        if not i or not p.get("enabled"):
            continue
        if _marche(i) == "builtin" or nom in toujours:
            out["gardes"].append(i)
        elif nom in inutiles:
            out["couper"].append(i)
        elif nom in connus or i in decides:
            out["gardes"].append(i)
        else:
            out["a_choisir"].append(i)
    return out


def avec_la_session(effectifs, session, reglages_projet):
    """La liste effective, plus les plugins du compte que la dernière session de l'app a chargés (ses skills
    `<plugin>:<skill>`) sans que `claude plugin list` les liste : l'app les passe par dossier sous `<nom>@inline`
    (#328, #711). Un nom que la liste porte déjà, ou que le projet a déjà décidé (une clé `<nom>@…` dans
    `enabledPlugins`), ne s'ajoute pas."""
    effectifs = list(effectifs or [])
    connus = {_nom_plugin(p.get("id", "")) for p in effectifs}
    decides = {k.split("@")[0] for k in ((reglages_projet or {}).get("enabledPlugins") or {})}
    for nom in sorted(((session or {}).get("skills") or {})):
        if nom and nom not in connus and nom not in decides:
            effectifs.append({"id": nom + "@inline", "enabled": True, "source": "session"})
    return effectifs


def plugins_effectifs(dossier, timeout=30):
    """La liste effective des plugins du dossier (`claude plugin list --json`, lancé depuis lui), ou None sans
    `claude` ou en cas d'erreur."""
    try:
        res = subprocess.run(["claude", "plugin", "list", "--json"], cwd=dossier, capture_output=True,
                             text=True, timeout=timeout)
        if res.returncode != 0:
            return None
        v = json.loads(res.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    return v if isinstance(v, list) else None


def cout_always_on(texte):
    """Les tokens « Always-on » d'une sortie de `claude plugin details`, ou None."""
    m = re.search(r"Always-on:\s*~?([\d,\s]+)\s*tok", texte or "")
    if not m:
        return None
    n = re.sub(r"\D", "", m.group(1))
    return int(n) if n else None


def _cout_du_plugin(i, dossier):
    try:
        res = subprocess.run(["claude", "plugin", "details", i], cwd=dossier, capture_output=True,
                             text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    return cout_always_on(res.stdout) if res.returncode == 0 else None


def reglages_du_projet(dossier):
    """Le `.claude/settings.json` du projet ({} s'il manque ou n'est pas un objet JSON)."""
    try:
        with open(os.path.join(dossier, ".claude", "settings.json"), encoding="utf-8") as f:
            v = json.load(f)
    except (OSError, ValueError):
        return {}
    return v if isinstance(v, dict) else {}


def ecrire_jeu(dossier, couper, garder):
    """Fusionne le jeu dans `<dossier>/.claude/settings.json` : `false` pour chaque plugin à couper, `true` pour
    chaque plugin gardé (le choix s'enregistre), sans rien perdre du fichier et sans jamais rallumer un `false`.
    Un fichier qui n'est pas du JSON se refuse, jamais écrasé."""
    chemin = os.path.join(dossier, ".claude", "settings.json")
    cfg = {}
    if os.path.exists(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError) as e:
            raise Erreur("%s n'est pas du JSON valide, rien n'est écrit (%s)" % (chemin, e))
        if not isinstance(cfg, dict):
            raise Erreur("%s n'est pas un objet JSON, rien n'est écrit" % chemin)
    ep = cfg.get("enabledPlugins")
    if not isinstance(ep, dict):
        ep = {}
    for i in couper:
        ep[i] = False
    for i in garder:
        if ep.get(i) is not False:
            ep[i] = True
    # L'app passe les plugins du compte par dossier (`<nom>@inline`), que `claude plugin list` ne voit pas (#328).
    for k in [k for k, v in ep.items() if v is False and k.endswith("@synced")]:
        ep.setdefault(k[:-len("@synced")] + "@inline", False)
    cfg["enabledPlugins"] = ep
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return chemin


def est_ios(dossier, profondeur=4):
    """Un projet Swift : un .xcodeproj, un Package.swift ou un fichier .swift, hors dossiers cachés et de build."""
    base = os.path.abspath(dossier)
    for racine, dirs, fichiers in os.walk(base):
        niveau = racine[len(base):].count(os.sep)
        if any(d.endswith(".xcodeproj") for d in dirs) or "Package.swift" in fichiers or any(f.endswith(".swift") for f in fichiers):
            return True
        dirs[:] = [d for d in dirs if d not in ("node_modules", "build", "Pods", "DerivedData") and not d.startswith(".")] if niveau < profondeur else []
    return False


def _ids(valeur):
    return [x.strip() for x in (valeur or "").split(",") if x.strip()]


def plugins_du_projet(dossier, couts=False, retirer=(), garder=(), appliquer=False, effectifs=None,
                      session="lire", home=None):
    """Le jeu de plugins du dossier (#659), en dict JSON ; avec `appliquer`, l'écrit dans `.claude/settings.json`.
    La liste effective s'augmente des plugins du compte chargés par la dernière session de l'app (`session` :
    `session_app.derniere_session`, #711). Un id de `retirer` ou `garder` absent de cette liste se refuse."""
    if effectifs is None:
        effectifs = plugins_effectifs(dossier)
    if effectifs is None:
        raise Erreur("la liste des plugins est illisible (claude absent ou en erreur)")
    if session == "lire":
        session = session_app.derniere_session(dossier, home)
    effectifs = avec_la_session(effectifs, session, reglages_du_projet(dossier))
    j = jeu_de_plugins(effectifs, travail_du_dossier(dossier), est_ios(dossier), reglages_du_projet(dossier))
    j["travail"] = travail_du_dossier(dossier)
    if couts:
        j["couts"] = {i: _cout_du_plugin(i, dossier) for i in j["couper"] + j["a_choisir"]}
        j["total"] = sum(c for c in j["couts"].values() if c)
    if appliquer:
        actifs = {p["id"] for p in effectifs if p.get("enabled")}
        inconnus = [i for i in list(retirer) + list(garder) if i not in actifs]
        if inconnus:
            raise Erreur("plugin inconnu ou éteint : %s, rien n'est écrit ; ids possibles : %s"
                         % (", ".join(inconnus), ", ".join(sorted(actifs)) or "aucun"))
        a_couper = list(dict.fromkeys(j["couper"] + [i for i in retirer if i in actifs]))
        a_garder = [i for i in garder if i in actifs and i not in a_couper]
        j["ecrit"] = ecrire_jeu(dossier, a_couper, a_garder)
        j["coupes"], j["gardes_choisis"] = a_couper, a_garder
    return j


# ---------------------------------------------------------------- un jeu de connecteurs par projet (#672)

CONNECTEURS_PAR_PROJET = os.path.join(os.path.dirname(HERE), "references", "connecteurs-par-projet.json")

def jeu_de_connecteurs(statut, travail, coupes, familles=None):
    """Pure. `statut` : la réponse de `session_connectors_status` (ou sa liste `servers`) ; `coupes` : les
    identifiants déjà interdits dans le projet. Rend {couper, a_choisir, gardes, deja_coupes, outils_a_couper} :
    couper = les connecteurs claude.ai allumés d'une famille hors code, pour un dossier de code ; a_choisir = les
    autres allumés, hors « toujours » (pour un dossier sans code, tous ceux-là) ; gardes = « toujours ». Un
    connecteur se nomme dans la session par son identifiant (`mcp__<id>__…`) : c'est lui qui s'interdit."""
    if familles is None:
        with open(CONNECTEURS_PAR_PROJET, encoding="utf-8") as f:
            familles = json.load(f)
    fam = familles.get("familles", {})
    hors_code = {n.lower() for k in familles.get("hors_code", []) for n in fam.get(k, [])}
    toujours = {n.lower() for n in familles.get("toujours", [])}
    servers = statut.get("servers", []) if isinstance(statut, dict) else (statut or [])
    coupes = list(coupes or [])
    out = {"couper": [], "a_choisir": [], "gardes": [], "deja_coupes": coupes}
    for s in servers:
        ident, nom = s.get("id") or s.get("name"), s.get("name", "")
        if s.get("kind") != "connector" or not ident or ident in coupes or s.get("status") == "disabled":
            continue
        c = {"nom": nom, "id": ident, "outils": s.get("tool_count") or 0}
        if nom.lower() in toujours:
            out["gardes"].append(c)
        elif travail != "projet" and nom.lower() in hors_code:
            out["couper"].append(c)
        else:
            out["a_choisir"].append(c)
    out["outils_a_couper"] = sum(c["outils"] for c in out["couper"])
    return out


def _regle_connecteur(r):
    """L'identifiant d'une règle `mcp__<id>` qui interdit tout un serveur, sinon None (`mcp__<id>__outil` : un
    outil seul)."""
    if isinstance(r, str) and r.startswith("mcp__") and "__" not in r[len("mcp__"):]:
        return r[len("mcp__"):] or None
    return None


def connecteurs_coupes(dossier):
    """Les identifiants des connecteurs interdits dans `.claude/settings.json` du projet (`permissions.deny`)."""
    deny = (reglages_du_projet(dossier).get("permissions") or {}).get("deny") or []
    return [i for i in (_regle_connecteur(r) for r in deny) if i]


def ecrire_connecteurs(dossier, couper=(), rallumer=()):
    """Ajoute `mcp__<id>` à `permissions.deny` de `<dossier>/.claude/settings.json` pour chaque connecteur de
    `couper` et ôte ceux de `rallumer`, sans rien perdre du fichier ; un fichier qui n'est pas du JSON se refuse.
    Claude Code retire alors leurs outils de toute session du projet, connecteurs de l'app compris (la liste
    `disabledMcpServers` de ~/.claude.json, elle, ne les coupe pas : essai du 2026-11-27). Le fichier est suivi
    par git : il vaut dans les worktrees et le cloud une fois fusionné. Rend le chemin écrit."""
    chemin = os.path.join(dossier, ".claude", "settings.json")
    cfg = {}
    if os.path.exists(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError) as e:
            raise Erreur("%s n'est pas du JSON valide, rien n'est écrit (%s)" % (chemin, e))
        if not isinstance(cfg, dict):
            raise Erreur("%s n'est pas un objet JSON, rien n'est écrit" % chemin)
    perm = cfg.get("permissions") if isinstance(cfg.get("permissions"), dict) else {}
    deny = [r for r in (perm.get("deny") or []) if _regle_connecteur(r) not in set(rallumer)]
    for i in couper:
        if "mcp__" + i not in deny:
            deny.append("mcp__" + i)
    perm["deny"] = deny
    cfg["permissions"] = perm
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return chemin


def permissions_du_modele():
    """(allow, ask, deny) : la liste des sessions cloud que porte le `.claude/settings.json` du modèle (#752) ; `ask` est
    vide depuis RM-824 : le garde refuse un geste irréparable et dit la commande à écrire, sans carte."""
    chemin = os.path.join(MODELES, "dot-claude", "settings.json")
    with open(chemin, encoding="utf-8") as f:
        perm = json.load(f).get("permissions") or {}
    return list(perm.get("allow") or []), list(perm.get("ask") or []), list(perm.get("deny") or [])


GARDE = "scripts/garde-gestes.py"


def permissions_retirees():
    """{deny, ask} : les règles d'un ancien modèle à retirer d'un projet, les `deny` de #752 (retirés par #803) et les
    `ask` de #803 (retirés par RM-824) : elles arrêtaient du travail normal."""
    with open(os.path.join(os.path.dirname(MODELES), "permissions-retirees.json"), encoding="utf-8") as f:
        return json.load(f)


def hook_du_garde():
    """L'entrée `PreToolUse` du modèle qui lance le garde des gestes irréparables (#803)."""
    with open(os.path.join(MODELES, "dot-claude", "settings.json"), encoding="utf-8") as f:
        entrees = (json.load(f).get("hooks") or {}).get("PreToolUse") or []
    return next(e for e in entrees if GARDE in json.dumps(e))


def _texte(chemin):
    """Le texte du fichier, ou None s'il manque ou ne se lit pas."""
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read()
    except (OSError, ValueError):
        return None


def _garde_bash(cfg):
    """« notre » si le hook du garde est posé, « a_soi » si un hook `PreToolUse` sur Bash lance un garde du projet
    (« garde » ou « guard » dans sa commande, comme adBricks, #805 chez eux), sinon None : un hook de journal ou de
    notification ne protège de rien."""
    hooks = cfg.get("hooks") if isinstance(cfg.get("hooks"), dict) else {}
    a_soi = None
    for e in hooks.get("PreToolUse") or []:
        if not isinstance(e, dict) or not re.search(r"\bBash\b|^(\*|\.\*)?$", str(e.get("matcher") or "")):
            continue
        for h in e.get("hooks") or []:
            commande = str(h.get("command") or "") if isinstance(h, dict) else ""
            if GARDE in commande:
                return "notre"
            if re.search(r"garde|guard", commande, re.I):
                a_soi = "a_soi"
    return a_soi


def _hook_a_jour(cfg):
    """`cfg` avec la commande du modèle partout où un hook lance notre garde : celle de #803 laissait passer une
    commande quand le script manquait (RM-824). Rend le nombre de commandes changées."""
    voulue, n = hook_du_garde()["hooks"][0]["command"], 0
    for e in (cfg.get("hooks") or {}).get("PreToolUse") or []:
        for h in (e.get("hooks") or []) if isinstance(e, dict) else []:
            if isinstance(h, dict) and GARDE in str(h.get("command") or "") and h["command"] != voulue:
                h["command"], n = voulue, n + 1
    return n


def regles_du_dossier_principal(dossier, home=None):
    """Les règles qui interdisent `git checkout` et `git switch` dans le dossier principal : sa forme `~/…` (si
    `dossier` est sous `home`) puis son chemin absolu, quatre règles chacune. Pure."""
    d = os.path.abspath(dossier)
    home = os.path.abspath(home if home is not None else os.path.expanduser("~"))
    formes = []
    if d == home or d.startswith(home.rstrip(os.sep) + os.sep):
        formes.append("~" + d[len(home):])
    formes.append(d)
    return ["Bash(git -C %s %s%s)" % (f, verbe, suite) for f in formes for verbe in ("checkout", "switch")
            for suite in ("", " *")]


def permissions_du_projet(dossier, appliquer=False, home=None):
    """Ce qu'il manque au `.claude/settings.json` du projet de la liste des sessions cloud (#752, resserrée par #803) :
    les règles `allow` et `ask` du modèle, et pour `deny` celles du dossier principal, dans l'ordre du modèle ; les
    anciennes règles du modèle à retirer (`a_retirer`, `deny` et `ask`) ; le garde des gestes irréparables (`garde` : son hook
    `PreToolUse`, dans sa version du modèle, et `scripts/garde-gestes.py`, sauf si le projet a déjà son propre garde sur Bash). Sans `appliquer`,
    n'écrit rien ; avec, ajoute à la fin de `allow`, `ask` et `deny`, retire les anciennes règles, pose le garde, et
    garde les autres clés et règles (un fichier qui n'est pas un objet JSON se refuse, rien n'est écrit). Rend un
    dict JSON ; `ecarts` compte tout ce qui manque ou part."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    chemin = os.path.join(dossier, ".claude", "settings.json")
    cfg = {}
    if os.path.exists(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError) as e:
            raise Erreur("%s n'est pas du JSON valide, rien n'est écrit (%s)" % (chemin, e))
        if not isinstance(cfg, dict):
            raise Erreur("%s n'est pas un objet JSON, rien n'est écrit" % chemin)
    perm = cfg.get("permissions") if isinstance(cfg.get("permissions"), dict) else {}
    allow_m, ask_m, deny_m = permissions_du_modele()
    voulues = {"allow": allow_m, "ask": ask_m, "deny": deny_m + regles_du_dossier_principal(dossier, home)}
    manque = {}
    for cle, regles in voulues.items():
        presentes = set(perm.get(cle) or [])
        manque[cle] = [r for r in regles if r not in presentes]
    pose = _garde_bash(cfg)
    # Un projet à garde propre garde ses règles : on ne sait pas ce que son garde lit.
    anciennes = {} if pose == "a_soi" else permissions_retirees()
    retirer = {cle: [r for r in (perm.get(cle) or []) if r in anciennes.get(cle, ()) and r not in voulues[cle]]
               for cle in ("ask", "deny")}
    script = os.path.join(dossier, GARDE)
    with open(os.path.join(MODELES, GARDE), encoding="utf-8") as f:
        garde_modele = f.read()
    actuel = _texte(script)
    garde = {"hook": pose is None or (pose == "notre" and _hook_a_jour(copy.deepcopy(cfg)) > 0), "script": pose != "a_soi" and actuel != garde_modele}
    if garde["script"] and (os.path.islink(script) or (os.path.exists(script)
                                                       and "plugin roadmap, #803" not in (actuel or ""))):
        raise Erreur("%s existe et n'est pas le garde du plugin : le renommer d'abord, rien n'est écrit" % script)
    garde["a_poser"] = garde["hook"] or garde["script"]
    ecarts = sum(len(v) for v in manque.values()) + sum(len(v) for v in retirer.values()) + garde["hook"] + garde["script"]
    res = {"dossier": dossier, "chemin": chemin, "a_ajouter": manque, "a_retirer": retirer, "garde": garde,
           "ecarts": ecarts, "complet": not ecarts}
    if appliquer and ecarts:
        for cle in ("allow", "ask", "deny"):
            regles = [r for r in (perm.get(cle) or []) if r not in retirer.get(cle, [])] + manque[cle]
            if regles or cle in perm:
                perm[cle] = regles
        cfg["permissions"] = perm
        if garde["hook"] and pose == "notre":
            _hook_a_jour(cfg)
        elif garde["hook"]:
            hooks = cfg.get("hooks") if isinstance(cfg.get("hooks"), dict) else {}
            hooks["PreToolUse"] = list(hooks.get("PreToolUse") or []) + [hook_du_garde()]
            cfg["hooks"] = hooks
        if garde["script"]:
            os.makedirs(os.path.dirname(script), exist_ok=True)
            with open(script, "w", encoding="utf-8") as f:
                f.write(garde_modele)
            os.chmod(script, os.stat(script).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        os.makedirs(os.path.dirname(chemin), exist_ok=True)
        with open(chemin, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
            f.write("\n")
        res["ecrit"] = chemin
    return res


def _norme(nom):
    return " ".join(str(nom).split()).lower()


def liste_de_connecteurs(dossier):
    """La liste `connecteurs` de `.claude/roadmap.json` (les noms que le projet garde), None si elle manque ou si le
    fichier ne se lit pas. Une valeur qui n'est pas une liste de textes lève `Erreur`."""
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            v = json.load(f).get("connecteurs")
    except (OSError, ValueError, AttributeError):
        return None
    if v is None:
        return None
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
        raise Erreur("`connecteurs` de .claude/roadmap.json doit être une liste de noms (textes), rien n'est écrit")
    return v


def partage_des_connecteurs(connus, garder):
    """Pure. Un connecteur de `connus` est gardé si son nom, sans casse ni espaces de bord, est dans `garder`, ou si
    son `url` (non vide) est celle d'un connecteur ainsi nommé (« Funnel » et « Funnel.io », un compte ou l'autre).
    {gardes, coupes}."""
    noms = {_norme(n) for n in garder}
    urls = {c["url"] for c in connus if c.get("url") and _norme(c["nom"]) in noms}
    gardes, coupes = [], []
    for c in connus:
        (gardes if _norme(c["nom"]) in noms or (c.get("url") and c["url"] in urls) else coupes).append(c)
    return {"gardes": gardes, "coupes": coupes}


def _roadmap_json(dossier):
    chemin = os.path.join(dossier, ".claude", "roadmap.json")
    try:
        with open(chemin, encoding="utf-8") as f:
            cfg = json.load(f)
    except OSError:
        raise Erreur("%s manque : le projet n'a pas de .claude/roadmap.json, rien n'est écrit" % chemin)
    except ValueError as e:
        raise Erreur("%s n'est pas du JSON valide, rien n'est écrit (%s)" % (chemin, e))
    if not isinstance(cfg, dict):
        raise Erreur("%s n'est pas un objet JSON, rien n'est écrit" % chemin)
    return chemin, cfg


def regler_connecteurs(dossier, connus, garder=None, ajouter=(), retirer=(), appliquer=False):
    """La liste de connecteurs gardés du projet (#328), en dict JSON : {dossier, liste, gardes, coupes[, ecrit]}.
    Liste de départ : `garder`, sinon la déclarée, sinon les noms de `connus` pas encore interdits. `ajouter` et `retirer` la
    modifient ; avec l'un d'eux, `garder` ou `appliquer`, elle s'écrit dans `.claude/roadmap.json` puis les règles
    `mcp__<id>` dans `.claude/settings.json` (coupés ajoutés, gardés rallumés ; une règle d'un id inconnu reste)."""
    declaree = liste_de_connecteurs(dossier) if garder is None else None
    ecrire = bool(garder is not None or ajouter or retirer or appliquer)
    if appliquer and garder is None and declaree is None:
        raise Erreur("aucune liste de connecteurs déclarée dans .claude/roadmap.json : poser d'abord --garder a,b")
    noms = []
    for c in connus:
        if _norme(c["nom"]) not in [_norme(n) for n in noms]:
            noms.append(c["nom"])
    connus_norm = {_norme(n): n for n in noms}
    for n in list(garder or []) + list(ajouter):
        if _norme(n) not in connus_norm:
            raise Erreur("connecteur inconnu « %s ». Connus : %s" % (n, ", ".join(sorted(noms)) or "aucun"))
    if garder is not None:
        liste = list(garder)
    elif declaree is not None:
        liste = list(declaree)
    else:
        interdits = set(connecteurs_coupes(dossier))
        liste = [n for n in noms if not any(c["id"] in interdits for c in connus if _norme(c["nom"]) == _norme(n))]
    liste = [connus_norm.get(_norme(n), n) for n in liste]
    for n in ajouter:
        n = connus_norm[_norme(n)]
        if _norme(n) not in [_norme(x) for x in liste]:
            liste.append(n)
    for n in retirer:
        if _norme(n) not in [_norme(x) for x in liste] and _norme(n) not in connus_norm:
            raise Erreur("connecteur inconnu « %s ». Connus : %s" % (n, ", ".join(sorted(noms)) or "aucun"))
    # Un même connecteur porte parfois deux noms, un par compte : le retirer retire tous ceux de son adresse.
    retires = {_norme(c["nom"]) for c in partage_des_connecteurs(connus, retirer)["gardes"]} | {_norme(n) for n in retirer}
    liste = [x for x in liste if _norme(x) not in retires]
    part = partage_des_connecteurs(connus, liste)
    j = {"dossier": dossier, "liste": liste, "gardes": part["gardes"], "coupes": part["coupes"]}
    if ecrire:
        chemin, cfg = _roadmap_json(dossier)
        reg = ecrire_connecteurs(dossier, [c["id"] for c in part["coupes"]], [c["id"] for c in part["gardes"]])
        cfg["connecteurs"] = liste
        with open(chemin, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
            f.write("\n")
        j["ecrit"] = [chemin, reg]
    return j


def connecteurs_connus(statut=None, home=None):
    """Les connecteurs connus du Mac : ceux des fiches de l'app, plus (d'un fichier `session_connectors_status`) ses
    `servers` de `kind` connector que les fiches n'ont pas."""
    connus = session_app.connecteurs_de_l_app(home)
    ids = {c["id"] for c in connus}
    servers = statut.get("servers", []) if isinstance(statut, dict) else (statut or [])
    for s in servers:
        i = s.get("id")
        if s.get("kind") == "connector" and i and i not in ids:
            ids.add(i)
            connus.append({"id": i, "nom": s.get("name", ""), "url": s.get("url") or "",
                           "outils": s.get("tool_count") or 0, "compte": ""})
    return sorted(connus, key=lambda c: c["nom"].lower())


def connecteurs_du_projet(dossier, connus, travail=None, garder=None, ajouter=(), retirer=(), appliquer=False):
    """La commande `connecteurs` (#328) : le partage du projet ; sans liste déclarée ni geste, ajoute `propose`, le
    jeu de familles de #672 pour le type de travail du dossier."""
    j = regler_connecteurs(dossier, connus, garder, ajouter, retirer, appliquer)
    j["travail"] = travail or travail_du_dossier(dossier)
    if liste_de_connecteurs(dossier) is None:
        statut = [{"id": c["id"], "name": c["nom"], "kind": "connector", "tool_count": c["outils"]} for c in connus]
        j["propose"] = jeu_de_connecteurs(statut, j["travail"], connecteurs_coupes(dossier))
    return j

# ---------------------------------------------------------------- ligne de commande


def inscrire_annuaire(dossier):
    """#683 : inscrit le projet dans l'annuaire des projets du Mac (maestro/scripts/annuaire.py). Rend la phrase à
    afficher ; une panne ou une copie du plugin sans annuaire.py se dit, sans faire échouer `init`."""
    try:
        if not os.path.isfile(os.path.join(ANNUAIRE_SCRIPTS, "annuaire.py")):
            raise ImportError("annuaire.py absent de %s" % ANNUAIRE_SCRIPTS)
        if ANNUAIRE_SCRIPTS not in sys.path:
            sys.path.insert(0, ANNUAIRE_SCRIPTS)
        import annuaire
        if annuaire.inscrire(dossier) is None:
            return "Pas inscrit dans l'annuaire des projets (dossier temporaire ou sans roadmap)."
        return "Inscrit dans l'annuaire des projets."
    except Exception as e:  # noqa: BLE001 : jamais faire échouer l'init
        return "Annuaire des projets : inscription impossible (%s)." % e


def main(argv=None):
    p = argparse.ArgumentParser(description="Onboarding d'un projet de code.")
    sub = p.add_subparsers(dest="cmd", required=True)
    px = sub.add_parser("exemple")
    px.add_argument("--sans-code", action="store_true", help="les réponses d'un dossier sans code")
    px.add_argument("--mode", choices=("code", "projet"), help=argparse.SUPPRESS)  # d'avant #176
    pi = sub.add_parser("init")
    pi.add_argument("dossier")
    pi.add_argument("--reponses", required=True)
    pi.add_argument("--manquants", action="store_true")
    pv = sub.add_parser("verifier")
    pv.add_argument("dossier")
    pr = sub.add_parser("regles")
    pr.add_argument("dossier")
    pr.add_argument("--outil", action="store_true", help="remplace la seule section « Règles de l'outil » par celle du modèle")
    ph = sub.add_parser("historique")
    ph.add_argument("dossier")
    ph.add_argument("--mois", type=int, default=6)
    ph.add_argument("--sans-gh", action="store_true")
    ph.add_argument("--par", choices=("auto", "commit", "jour"), default="auto")
    pe = sub.add_parser("historique-ecrire")
    pe.add_argument("dossier")
    pe.add_argument("--lignes", required=True)
    pa = sub.add_parser("analyser")
    pa.add_argument("fichier")
    pa.add_argument("--fait")
    pa.add_argument("--dossier")
    pa.add_argument("--qui")
    pa.add_argument("--requis")
    pm = sub.add_parser("importer")
    pm.add_argument("dossier")
    pm.add_argument("--analyse", required=True)
    pd = sub.add_parser("design")
    pd.add_argument("dossier")
    pd.add_argument("--poser")
    pf = sub.add_parser("prefixe")
    pf.add_argument("dossier")
    pf.add_argument("--poser")
    pp = sub.add_parser("plugins")
    pp.add_argument("dossier")
    pp.add_argument("--couts", action="store_true")
    pp.add_argument("--retirer")
    pp.add_argument("--garder")
    pp.add_argument("--appliquer", action="store_true")
    pp.add_argument("--home", help=argparse.SUPPRESS)  # pour les tests
    pc = sub.add_parser("connecteurs")
    pc.add_argument("dossier")
    pc.add_argument("--connecteurs", help="la réponse de session_connectors_status, en JSON (en plus des fiches de l'app)")
    pc.add_argument("--travail", choices=("code", "projet"))
    pc.add_argument("--garder")
    pc.add_argument("--ajouter")
    pc.add_argument("--retirer")
    pc.add_argument("--appliquer", action="store_true")
    pc.add_argument("--home", help=argparse.SUPPRESS)  # pour les tests
    pg = sub.add_parser("permissions")
    pg.add_argument("dossier")
    pg.add_argument("--appliquer", action="store_true")
    pg.add_argument("--home", help=argparse.SUPPRESS)  # pour les tests
    pn = sub.add_parser("cloud")
    pn.add_argument("dossier")
    pn.add_argument("--appliquer", action="store_true")
    a = p.parse_args(argv)
    try:
        if a.cmd == "cloud":
            poser_regles_cloud(a.dossier, a.appliquer)
        elif a.cmd == "permissions":
            print(json.dumps(permissions_du_projet(a.dossier, a.appliquer, a.home), ensure_ascii=False, indent=2))
        elif a.cmd == "connecteurs":
            statut = None
            if a.connecteurs:
                try:
                    with open(a.connecteurs, encoding="utf-8") as f:
                        statut = json.load(f)
                except (OSError, ValueError) as e:
                    raise Erreur("%s illisible (%s)" % (a.connecteurs, e))
            garder = _ids(a.garder) if a.garder is not None else None
            print(json.dumps(connecteurs_du_projet(a.dossier, connecteurs_connus(statut, a.home), a.travail, garder,
                                                   _ids(a.ajouter), _ids(a.retirer), a.appliquer),
                             ensure_ascii=False, indent=2))
        elif a.cmd == "plugins":
            print(json.dumps(plugins_du_projet(a.dossier, a.couts, _ids(a.retirer), _ids(a.garder), a.appliquer,
                                                home=a.home),
                             ensure_ascii=False, indent=2))
        elif a.cmd == "exemple":
            print(json.dumps(EXEMPLE_PROJET if a.sans_code or a.mode == "projet" else EXEMPLE, ensure_ascii=False, indent=2))
        elif a.cmd == "init":
            init(a.dossier, charger_reponses(a.reponses), a.manquants)
            print(inscrire_annuaire(a.dossier))
        elif a.cmd == "historique":
            print(json.dumps(relever(a.dossier, a.mois, not a.sans_gh, par=a.par), ensure_ascii=False, indent=2))
        elif a.cmd == "historique-ecrire":
            ecrire_historique(a.dossier, a.lignes)
        elif a.cmd == "analyser":
            qui, requis = reglages_import(a.dossier)
            requis = [x.strip() for x in a.requis.split(",") if x.strip()] if a.requis else requis
            print(json.dumps(importer.analyser(a.fichier, a.fait, a.qui or qui, requis), ensure_ascii=False, indent=2))
        elif a.cmd == "importer":
            importer.importer(a.dossier, a.analyse)
        elif a.cmd == "regles":
            poser_regles(a.dossier, outil=a.outil)
        elif a.cmd == "prefixe":
            if a.poser is None:
                print(json.dumps(prefixe(a.dossier), ensure_ascii=False, indent=2))
            else:
                prefixe(a.dossier, a.poser)
        elif a.cmd == "design":
            if a.poser is None:
                print(json.dumps(design(a.dossier), ensure_ascii=False, indent=2))
            else:
                design(a.dossier, a.poser)
        else:
            ecarts = verifier(a.dossier)
            if ecarts:
                print("Écarts au format (%d) :" % len(ecarts))
                for e in ecarts:
                    print("  - " + e)
                return 1
            print("Conforme au format.")
    except Erreur as e:
        print("ÉCHEC : %s" % e)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
