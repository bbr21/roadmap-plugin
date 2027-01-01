#!/usr/bin/env python3
"""Le contrôle du gardien avant la fusion (RM-844) : une « prête » dit ce qui a été essayé en vrai et nomme ses tests.

  python3 controle_prete.py DEPOT --pr N [--repo owner/nom] [--renvoyer] [--json]
  python3 controle_prete.py DEPOT --rapport FICHIER|- [--tete REF] [--base REF] [--json]
  python3 controle_prete.py DEPOT --pr N --relecture FICHIER --tete SHA [--bloquee] [--repo owner/nom]

Deux choses sont vérifiées : la puce « Essayé en vrai » du bloc `**Compte rendu**` (mêmes cas que `triedGap` du
panneau, tests/essai-cas.ts), quand le diff change du code hors tests ; et chaque test nommé par la carte d'impact,
présent dans le repli « Tests lancés » ou couvert par un contrôle du projet cité dans le compte rendu.

`--pr` lit la PR et ses commentaires par REST (`gh api` : GraphQL est refusé dans une VM cloud) et calcule la carte
dans un git à part et temporaire (`atelier`), qui lit les objets du dépôt sans rien y écrire : un bac à sable qui ferme
`.git` n'empêche rien (RM-898). Rien du contenu de la PR n'est exécuté : la carte lit des fichiers, et les crochets du
dépôt ne sont pas réglés dans l'atelier. `--renvoyer` poste le commentaire de renvoi ; lui seul écrit.
`--rapport` contrôle un texte local contre la branche courante, avant de dire « prête », sans GitHub.

Une PR qui touche les permissions des sessions, une protection de Claude (`.claude/hooks`, `.githooks`,
`.claude/roadmap.json`, `risque.protections`) ou un fichier que le projet déclare à haut risque (`risque.fichiers`) se
fusionne par la personne : code 3, une fois complète. Les règles se lisent sur la base, jamais dans la PR, et dans chaque
projet du Mac dont `depot` ou `depots` nomme ce dépôt (RM-886) : chacun juge avec les siennes, la plus stricte
l'emporte. Des réglages présents mais illisibles, sur la base ou dans DEPOT : code 2.

RM-890 : avec `risque.avant_clients`, un fichier à haut risque va au gardien après une relecture de sécurité (code 4).
Sa preuve est un commentaire du compte de `gh` sur ce Mac, fini par la marque du gardien, qui porte la ligne « Relecture de
sécurité : rien de bloquant · tête <sha> » (ou « bloquée ») ; `--relecture` l'écrit et le poste. Toutes les sessions
écrivent sous le même compte : la marque évite une erreur, elle n'arrête pas une session qui tricherait.

Codes : 0 rien ne manque ; 1 à renvoyer à sa session, ou relecture bloquée ; 2 PR, dépôt ou carte illisibles ; 3 à
fusionner par la personne ; 4 au gardien, après une relecture de sécurité.

Python 3.9 et plus, bibliothèque standard seulement.
"""
import argparse
import base64
import contextlib
import fnmatch
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.parse

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "impact", "scripts")]
import annuaire  # noqa: E402
import impact  # noqa: E402
import prise_pr  # noqa: E402
import suite_cloud  # noqa: E402
import suivi_cloud  # noqa: E402

TITRE_BLOC = re.compile(r"^(?:#{1,4}\s+)?\*{0,2}compte rendu\*{0,2}\s*:?$", re.I)
PUCE = re.compile(r"^[-*•]\s+\*\*([^*\n]+?)\s*:?\s*\*\*\s*:?\s*(.*)$")
SOUS_PUCE = re.compile(r"^[-*•]\s+(.*)$")
ETAT = re.compile(r"\b(?:vue?s? en vrai|testee?s?|pas prouvee?s?)\b")
VU = re.compile(r"\bvue?s? en vrai\b")
MOTS_VIDES = {"", "rien", "aucun", "aucune", "neant", "non", "sans code"}
TETE_DITE = re.compile(r"\btête\s+`?([0-9a-f]{7,40})\b")
REPLI = re.compile(r"<details[^>]*>\s*<summary[^>]*>(.*?)</summary>(.*?)(?:</details>|\Z)", re.I | re.S)
# La parenthèse d'une route (`app/(dash)/`) suit un « / » : elle n'ouvre pas la raison.
PAS_LANCE = re.compile(r"^pas lanc[ée]e?s?\s*:?\s*(.*?)(?:\s*(?<!/)\((.*)\))?\s*\.?$", re.I)
EXTRAIT_MAX = 140  # d'un texte venu d'une PR, dans un message
AU_PLUS = 20  # sans repli, au-delà, le compte seul ; avec un repli, chaque test absent se nomme
RANG = ("permissions", "protections", "risque", "relecture")  # ce qui retient une fusion, du plus strict au moins strict
RELECTURE_FAITE = "Relecture de sécurité : rien de bloquant"
RELECTURE_BLOQUEE = "Relecture de sécurité : bloquée"
FORME_DU_REPLI = ("```\n<details><summary>Tests lancés</summary>\n\n<chaque fichier de test lancé, par son nom>\n"
                  "pas lancé : <fichier> (<raison>)\n\n</details>\n```")
PHRASES_ESSAI = {"absente": "manque", "vide": "est vide", "sans-reponse": "ne répond pas à chaque critère"}


class Illisible(Exception):
    """La PR, le dépôt ou la carte ne se lisent pas : aucun verdict."""


# ---------------------------------------------------------------- analyse (pure)


def nu(texte):
    """Sans accents ni casse."""
    return "".join(c for c in unicodedata.normalize("NFD", texte) if not unicodedata.combining(c)).lower()


def propre(texte):
    """Un texte venu d'une PR (nom de fichier, extrait), bon à mettre dans un message : une ligne, sans accent grave ni
    caractère de contrôle ou invisible (retournement de texte compris), `EXTRAIT_MAX` caractères au plus."""
    ligne = " ".join(str(texte).replace("`", "").split())
    return " ".join("".join(c for c in ligne if unicodedata.category(c)[0] != "C").split())[:EXTRAIT_MAX]


def bloc_compte_rendu(texte):
    """(puces `{"nom", "texte", "sous"}`, lignes brutes) du bloc `**Compte rendu**`, ou ([], [])."""
    lignes = (texte or "").splitlines()
    debut = next((i for i, l in enumerate(lignes) if TITRE_BLOC.match(l.strip())), None)
    puces, brutes = [], []
    if debut is None:
        return puces, brutes
    for i in range(debut + 1, len(lignes)):
        brute, ligne = lignes[i], lignes[i].strip()
        retrait = brute[:1].isspace()
        if not ligne:
            suite = next((l.strip() for l in lignes[i + 1:] if l.strip()), "")
            if puces and not PUCE.match(suite):
                break
            continue
        puce = None if retrait else PUCE.match(ligne)
        sous = SOUS_PUCE.match(ligne)
        if puce:
            puces.append({"nom": puce.group(1).strip(), "texte": puce.group(2).strip(), "sous": []})
        elif puces and sous:
            puces[-1]["sous"].append(sous.group(1).strip())
        elif puces and retrait and not ligne.startswith(("#", ">", "|")):
            if puces[-1]["sous"]:
                puces[-1]["sous"][-1] += " " + ligne
            else:
                puces[-1]["texte"] = (puces[-1]["texte"] + " " + ligne).strip()
        else:
            break
        brutes.append(brute)
    return puces, brutes


def manque_essai(rapport):
    """« absente », « vide », « sans-reponse » ou None : ce qui manque à la puce « Essayé en vrai »."""
    puce = next((p for p in bloc_compte_rendu(rapport)[0] if nu(p["nom"]) == "essaye en vrai"), None)
    if puce is None:
        return "absente"
    sous = [nu(s) for s in puce["sous"]]
    vide = nu(puce["texte"]).strip(" .!*_«»\"'") in MOTS_VIDES
    if sous:
        if not all(ETAT.search(s) for s in sous):
            return "sans-reponse"
        return "vide" if vide and not any(VU.search(s) for s in sous) else None
    if ETAT.search(nu(puce["texte"])):
        return None
    return "vide" if vide else "sans-reponse"


def replis(texte):
    """Le contenu des blocs `<details>` titrés « Tests lancés »."""
    return [m.group(2) for m in REPLI.finditer(texte or "") if "tests lances" in nu(m.group(1))]


def noms(texte):
    """Les noms de fichiers d'une ligne, coupée aux virgules et aux espaces."""
    bruts = (n.replace("`", "").rstrip(".;:") for n in re.split(r"[,\s]+", texte))
    return [n[2:] if n.startswith("./") else n for n in bruts if re.search(r"\w", n)]


def noms_du_repli(rapport):
    """([noms lancés], [(nom, raison) dits pas lancés]) ; « pas lancé » sans raison ne donne rien."""
    lances, pas = [], []
    for ligne in "\n".join(replis(rapport)).splitlines():
        ligne = re.sub(r"^\s*(?:[-*•+]|\d+\.)\s+", "", ligne).strip()
        m = PAS_LANCE.match(ligne.replace("`", "").replace("**", ""))
        if not m:
            lances += noms(ligne)
        elif m.group(2):
            pas += [(n, m.group(2).strip()) for n in noms(m.group(1))]
    return lances, pas


def couvre(nom, test):
    if "*" in nom:
        return fnmatch.fnmatchcase(test, nom)
    if nom.endswith("/"):
        return test.startswith(nom)
    return test == nom or test.endswith("/" + nom)


def couverture(donnes, tests):
    """({test: nom qui le couvre}, tests dont le nom nu est partagé par plusieurs)."""
    couverts, ambigus = {}, set()
    for nom in donnes:
        touches = [nom] if nom in tests else [t for t in tests if couvre(nom, t)]
        if "/" not in nom and "*" not in nom and len(touches) > 1:
            ambigus.update(touches)
        else:
            couverts.update({t: nom for t in touches})
    return couverts, ambigus - set(couverts)


def par_les_controles(rapport, controles, tests):
    """Les tests qu'un contrôle du projet, cité dans le bloc du compte rendu, lance déjà."""
    lignes = [l for l in bloc_compte_rendu(rapport)[1] if "pas lance" not in nu(l)]
    couverts = set()
    for c in controles:
        commande = c["command"]
        court = commande[len("python3 "):] if commande.startswith("python3 ") else commande
        if not c.get("tests") or not any(court in l for l in lignes):
            continue
        oui = [m for m in c["tests"] if not m.startswith("!")]
        non = [m[1:] for m in c["tests"] if m.startswith("!")]
        couverts.update(t for t in tests if any(fnmatch.fnmatchcase(t, m) for m in oui)
                        and not any(fnmatch.fnmatchcase(t, m) for m in non))
    return couverts


def tests_de(carte):
    nommes = {t for cle in ("files", "symbols", "hooks") for e in carte.get(cle, []) for t in e["tests"]}
    return sorted(nommes | {e["test"] for e in carte.get("texts", [])})


def controler(rapport, carte, fichiers):
    """Le verdict : `{"code", "essai", "repli", "manquants", "ambigus", "dits", "couverts"}`."""
    code = any(impact.is_code(f) and not impact.is_test(f) for f in fichiers)
    tests = tests_de(carte)
    lances, pas = noms_du_repli(rapport)
    couverts, ambigus = couverture(lances, tests)
    couverts = set(couverts) | par_les_controles(rapport, carte.get("controls", []), tests)
    raisons = dict(pas)
    dits = {t: raisons[nom] for t, nom in couverture(raisons, tests)[0].items() if t not in couverts}
    ambigus -= couverts | set(dits)
    return {"code": code, "essai": manque_essai(rapport) if code else None, "repli": bool(lances or pas),
            "manquants": [t for t in tests if t not in couverts and t not in dits and t not in ambigus],
            "ambigus": sorted(ambigus), "dits": [{"test": t, "raison": dits[t]} for t in sorted(dits)],
            "couverts": sorted(couverts)}


def fichiers_de(depot, avant, sha):
    """Les fichiers que change `avant...sha`, un renommage comptant pour ses deux noms (`changed_files` ne dit que le
    neuf) et chaque nom tel quel (sans `-z`, git met un nom accentué entre guillemets). Un sous-module compte même si
    `.gitmodules` demande de l'ignorer."""
    return impact.split_z(impact.run_git(depot, "diff", "--no-renames", "--ignore-submodules=none", "--name-only", "-z",
                                         "%s...%s" % (avant, sha)))


def a_qui(fichiers, regles):
    """`{"pourquoi", "fichiers"}` de ce qui retient la fusion, sinon None : le diff entier, là où le panneau ne lit que
    les 100 premiers fichiers de la PR. Chaque règle de `regles` juge, la plus stricte l'emporte ; `fichiers` ne nomme
    que ceux de la raison dite."""
    dits = {}
    for f in fichiers:
        vus = [prise_pr.qui_fusionne({"files": [{"path": f}]}, r) for r in regles or [None]]
        vus = [v for v in vus if v]
        if vus:
            dits[f] = min(vus, key=RANG.index)
    if not dits:
        return None
    pourquoi = min(dits.values(), key=RANG.index)
    return {"pourquoi": pourquoi, "fichiers": sorted(f for f, v in dits.items() if v == pourquoi)}


def ligne_de_relecture(sha, bloquee):
    return "%s · tête %s" % (RELECTURE_BLOQUEE if bloquee else RELECTURE_FAITE, sha)


def relecture_de(commentaires, sha):
    """« faite », « bloquée » ou None pour la tête `sha`, des commentaires de `compte_du_mac` finis par la marque du
    gardien ; la dernière ligne de la tête l'emporte. Un doute retient : « faite » veut la ligne exacte, « bloquée » se
    lit aussi en gras ou suivie d'un mot."""
    etat = None
    for c in commentaires:
        corps = (c.get("body") or "").rstrip()
        if not corps.endswith(suivi_cloud.MARQUE_GARDIEN):
            continue
        for ligne in corps.splitlines():
            if ligne.rstrip() == ligne_de_relecture(sha, False):
                etat = "faite"
                continue
            libre = unicodedata.normalize("NFC", re.sub(r"[*_`]", "", ligne)).strip().lstrip("-•+> ").casefold()
            if re.match(r"relecture de sécurité\s*:\s*bloquée\b", libre) and sha in libre:
                etat = "bloquée"
    return etat


def a_renvoyer(r, sans_compte_rendu):
    return bool(sans_compte_rendu or r["essai"] or r["manquants"] or r["ambigus"])


def commentaire(r, sans_compte_rendu):
    """Le commentaire de renvoi, fini par la marque du gardien."""
    sortie = ["Renvoyée à sa session : %s." % (
        "pas de compte rendu « prête » sur la PR" if sans_compte_rendu
        else "il manque de quoi prouver la « prête » avant la fusion")]
    if r["essai"]:
        sortie += ["", "La puce « Essayé en vrai » du compte rendu %s. Elle dit ce que tu as lancé et vu, ou pourquoi "
                       "tu n'as pas pu, puis une sous-puce par critère : vu en vrai, testé ou pas prouvé, avec sa "
                       "preuve." % PHRASES_ESSAI[r["essai"]]]
    absents = ["- `%s`" % propre(t) for t in r["manquants"]]
    if absents and r["repli"]:
        sortie += ["", "Tests nommés par la carte d'impact, absents du repli « Tests lancés » :"] + absents
    elif absents:
        s = "s" if len(absents) > 1 else ""
        sortie += ["", "Le repli « Tests lancés » manque, et la carte d'impact nomme %d test%s. Sa forme :"
                   % (len(absents), s), "", FORME_DU_REPLI] + (absents if len(absents) <= AU_PLUS else [])
    if r["ambigus"]:
        sortie += ["", "Nom partagé par plusieurs tests, écris-le avec son dossier :"]
        sortie += ["- `%s`" % propre(t) for t in r["ambigus"]]
    if r["manquants"]:
        sortie += ["", "Un test qui a déjà tourné sur cette tête ne se rejoue pas : `tests_lances.py prete` complète le "
                       "repli. Lance les autres, puis redis « prête » avec le repli « Tests lancés »."]
    elif r["ambigus"]:
        sortie += ["", "Lance-les, puis redis « prête » avec le repli « Tests lancés »."]
    else:
        sortie += ["", "Complète le compte rendu, puis redis « prête »."]
    return "\n".join(sortie) + "\n\n" + suivi_cloud.MARQUE_GARDIEN


# ---------------------------------------------------------------- entrées-sorties


def git(depot, *args, env=None):
    return impact.run_git(depot, *args, env=env).strip()


@contextlib.contextmanager
def atelier(depot):
    """Un dépôt git à part et temporaire (`preparer_atelier`), retiré à la sortie."""
    temporaire = tempfile.mkdtemp(prefix="controle-prete-")
    try:
        copie = os.path.join(temporaire, "copie")
        preparer_atelier(depot, copie)
        yield copie
    finally:
        shutil.rmtree(temporaire, ignore_errors=True)


def preparer_atelier(depot, copie):
    """Un dépôt git vide dans `copie`, qui lit les objets de `depot` : une tête s'y pose et s'y compare sans rien écrire dans
    `depot`. Les réglages de `depot` n'y valent pas, ses crochets non plus."""
    try:
        subprocess.run(["git", "init", "-q", "--template=", copie], check=True, capture_output=True)
        lancerait = _lancerait(copie)
        if lancerait:
            raise Illisible("%s est réglé pour tout ce compte : il partirait sur la copie de la PR, et pourrait lancer un "
                            "script qu'elle porte" % lancerait)
        os.makedirs(os.path.join(copie, ".git", "info"), exist_ok=True)
        with open(os.path.join(copie, ".git", "info", "attributes"), "w", encoding="utf-8") as f:
            f.write("* -filter -ident -text -working-tree-encoding !diff !merge\n")  # tels que git les garde, sans pilote
        objets = _dossier_git(depot, "objects")
        siens = os.environ.get("GIT_ALTERNATE_OBJECT_DIRECTORIES")
        with open(os.path.join(copie, ".git", "objects", "info", "alternates"), "w", encoding="utf-8") as f:
            f.write("".join(o + "\n" for o in [objets] + (siens.split(os.pathsep) if siens else [])))
        with contextlib.suppress(FileNotFoundError):  # un clone superficiel : l'histoire s'arrête aux mêmes commits
            shutil.copy(_dossier_git(depot, "shallow"), os.path.join(copie, ".git", "shallow"))
    except (OSError, subprocess.SubprocessError) as e:
        raise Illisible("copie à part impossible : %s" % e)


# Les crochets que git lance quand une tête se pose dans l'atelier.
CROCHETS_DE_POSE = ("post-checkout", "post-index-change", "reference-transaction")


def _lancerait(copie):
    """Le réglage du compte qui ferait partir un programme dans l'atelier, ou None. Il se constate, il ne se coupe pas : le
    couper d'ici serait passer outre le garde d'un projet (RM-898)."""
    def lu(*args):
        try:
            return git(copie, "config", *args)
        except impact.GitError:  # pas réglé
            return ""
    crochets = lu("--type=path", "--get", "core.hooksPath")
    if crochets and (not os.path.isabs(crochets) or any(
            os.access(os.path.join(crochets, c), os.X_OK) for c in CROCHETS_DE_POSE)):
        return "core.hooksPath (%s)" % crochets
    crochet = lu("--name-only", "--get-regexp", r"^hook\..*\.command$")
    if crochet:
        return crochet.splitlines()[0]
    if lu("--get", "core.fsmonitor").lower() not in ("", "true", "false", "yes", "no", "on", "off", "1", "0"):
        return "core.fsmonitor"
    return None


def _dossier_git(depot, nom):
    return os.path.realpath(os.path.join(depot, git(depot, "rev-parse", "--git-path", nom)))


def ou_lu(depot, repo):
    """D'où `rapatrier` lit, pour un message."""
    return "dans %s" % repo if prise_pr.adresse_de(depot, repo) else "sur origin"


def rapatrier(depot, copie, *refs, repo=None):
    """Ramène dans `copie` ces références de `repo` (défaut, et dépôt de l'origin : l'origin de `depot`), et rend
    `{référence: commit}` de celles qui existent. Le fetch part de `depot`, avec ses accès, mais n'y laisse ni objet, ni
    référence, ni FETCH_HEAD."""
    source = (prise_pr.adresse_de(depot, repo) if repo else None) or "origin"
    vues = {r: c for c, r in (l.split("\t", 1) for l in git(depot, "ls-remote", source, *refs).splitlines())}
    vues = {r: vues[r] for r in refs if r in vues}
    if vues:
        env = dict(os.environ, GIT_OBJECT_DIRECTORY=os.path.join(copie, ".git", "objects"),
                   GIT_ALTERNATE_OBJECT_DIRECTORIES=_dossier_git(depot, "objects"))
        entier = []
        with contextlib.suppress(impact.GitError):  # un clone partiel : l'atelier ne saurait pas chercher ce qui lui manque
            if source == "origin" and git(depot, "config", "--get-regexp",
                                          r"^remote\.origin\.(promisor|partialclonefilter)$"):
                entier = ["--no-filter", "--refetch"]
        git(depot, "-c", "gc.auto=0", "-c", "maintenance.auto=false", "fetch", "-q", "--no-tags", "--no-recurse-submodules",
            "--no-write-fetch-head", "--refmap=", *entier, source, *vues, env=env)
    return vues


def regles_des_projets(depot, base, repo):
    """(règles, où elles ont été trouvées : "base" ou le dossier d'un projet) ; `base` : le texte de `.claude/roadmap.json`
    sur la base de la PR, None sans ce fichier. RM-886 : la configuration d'un projet
    peut vivre hors du dépôt de son code, dans un dossier du Mac dont `depot` ou `depots` nomme `repo`. Le dossier
    contrôlé compte toujours. Des réglages présents mais illisibles, sur la base ou dans ce dossier, sont une panne :
    les prendre pour « rien de déclaré » laisserait passer ce qu'ils retiennent (RM-890)."""
    def declare(r):
        return bool(r["fichiers"] or r["protections"])

    def lire(texte, ou):
        try:
            reglages = json.loads(texte)
        except ValueError:
            reglages = None
        if not isinstance(reglages, dict):
            raise Illisible("%s illisible %s : répare-le, la règle de fusion s'y lit" % (prise_pr.REGLAGES, ou))
        return prise_pr.regles_de(reglages)

    regles, sources, vus = [], [], {os.path.realpath(depot)}
    if base is not None:
        lues = lire(base, "sur la base")
        if declare(lues):
            regles, sources = [lues], ["base"]
    ici = os.path.join(depot, *prise_pr.REGLAGES.split("/"))
    if os.path.exists(ici):
        try:
            with open(ici, encoding="utf-8") as f:
                lues = lire(f.read(), "dans %s" % depot)
        except (OSError, UnicodeDecodeError) as e:
            raise Illisible("%s illisible : %s" % (ici, e))
        if declare(lues) and lues not in regles:
            regles, sources = regles + [lues], sources + [depot]
    for dossier in [p["dossier"] for p in annuaire.projets()] + annuaire.branches(depot):
        reel = os.path.realpath(dossier)
        if reel in vus:
            continue
        vus.add(reel)
        siens = [suivi_cloud.depot_github(dossier) or ""] + suivi_cloud.depots_suivis(dossier)
        if repo.lower() not in (d.lower() for d in siens):
            continue
        siennes = prise_pr.regles_du_projet(dossier)
        if declare(siennes):
            regles, sources = regles + [siennes], sources + [dossier]
    return regles, sources


def juger(depot, avant, sha, repo, lu=None):
    """(ce qui retient la fusion de `sha`, `a_qui`, ou None ; où les règles ont été trouvées), lu à l'instant. `lu` : le git
    qui porte les deux commits, quand ce n'est pas `depot`."""
    lu = lu or depot
    try:
        base = None
        if git(lu, "ls-tree", "--full-tree", "--name-only", avant, "--", prise_pr.REGLAGES):
            base = git(lu, "show", avant + ":" + prise_pr.REGLAGES)
        regles, sources = regles_des_projets(depot, base, repo)
        return a_qui(fichiers_de(lu, avant, sha), regles), sources
    except impact.GitError as e:
        raise Illisible("dépôt illisible pour %s : %s" % (sha[:7], e))


def carte_de(depot, base, tete=None):
    """(carte, fichiers changés) de la copie de travail contre `base`, ou de `tete` contre `base` dans un atelier. Les tests
    supprimés ne se réclament pas."""
    if not tete:
        return _carte(depot, base)
    with atelier(depot) as copie:
        try:
            base, tete = (git(depot, "rev-parse", "--verify", r + "^{commit}") for r in (base, tete))
        except impact.GitError as e:
            raise Illisible("carte d'impact illisible : %s" % e)
        return _carte(copie, base, tete)


def _carte(dossier, base, tete=None):
    try:
        if tete:
            git(dossier, "checkout", "-q", "--detach", tete)
        dossier = git(dossier, "rev-parse", "--show-toplevel")
        fichiers = impact.changed_files(dossier, base)
        if not fichiers:
            raise Illisible("le diff est vide : rien à contrôler")
        carte = impact.impact(dossier, base)
        existe = {t for t in tests_de(carte) if os.path.isfile(os.path.join(dossier, t))}
        for cle in ("files", "symbols", "hooks"):
            for e in carte[cle]:
                e["tests"] = [t for t in e["tests"] if t in existe]
        carte["texts"] = [e for e in carte["texts"] if e["test"] in existe]
        return carte, fichiers
    except Illisible:
        raise
    except Exception as e:  # la carte lit le contenu d'une PR : toute panne vaut « illisible »
        raise Illisible("carte d'impact illisible : %s" % e)


def gh_json(depot, adresse, run):
    try:
        return json.loads(run(["gh", "api", adresse], depot))
    except (OSError, subprocess.SubprocessError, ValueError) as e:
        raise Illisible("GitHub illisible (%s) : %s" % (adresse, e))


def reservee(depot, repo, numero, run):
    """Ce qui réserve la PR à la personne (`{"personne", "repo", "option"}`, pour `pour_la_personne`), ou None : au gardien,
    après une relecture de sécurité ou non, ou déjà fusionnée. Tout se lit sur GitHub, sans git : `prise_pr.py prendre` le
    demande avant d'écrire une prise (RM-898). Un doute (fichiers pas tous lus, réglages illisibles) lève `Illisible`."""
    pr = gh_json(depot, "repos/%s/pulls/%d" % (repo, numero), run)
    try:
        if pr["merged"] is True:
            return None
        base, attendus = pr["base"]["ref"], int(pr["changed_files"])
        fichiers, page, lus = [], 1, 100
        while lus == 100:
            lot = gh_json(depot, "repos/%s/pulls/%d/files?per_page=100&page=%d" % (repo, numero, page), run)
            fichiers += [[f["filename"], f.get("previous_filename") or f["filename"]] for f in lot]
            lus, page = len(lot), page + 1
    except (KeyError, TypeError, ValueError):
        raise Illisible("PR %d illisible" % numero)
    if len(fichiers) != attendus:
        raise Illisible("la PR %d change %d fichiers, GitHub en liste %d : à juger sur le diff entier" % (
            numero, attendus, len(fichiers)))
    regles, _ = regles_des_projets(depot, _reglages_de_la_base(depot, repo, base, run), repo)
    qui = a_qui([nom for noms_du_fichier in fichiers for nom in noms_du_fichier], regles)
    if not qui or qui["pourquoi"] == "relecture":
        return None
    return {"personne": qui, "repo": repo, "option": prise_pr.option_de_fusion(repo, run, depot)}


def _reglages_de_la_base(depot, repo, base, run):
    """Le texte de `.claude/roadmap.json` sur la branche `base`, lu sur GitHub ; None quand il n'existe pas."""
    adresse = "repos/%s/contents/%s?ref=%s" % (repo, prise_pr.REGLAGES, urllib.parse.quote(base, safe="/"))
    try:
        lu = json.loads(run(["gh", "api", adresse], depot))
        return base64.b64decode(lu["content"]).decode("utf-8")
    except subprocess.CalledProcessError as e:
        if "HTTP 404" in str(e.stderr):  # sans ce fichier, ou une branche, un accès qui manquent ? la branche se lit, ou lève
            gh_json(depot, "repos/%s/git/ref/heads/%s" % (repo, urllib.parse.quote(base, safe="/")), run)
            return None
        raise Illisible("GitHub illisible (%s) : %s" % (adresse, e))
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError) as e:
        raise Illisible("GitHub illisible (%s) : %s" % (adresse, e))


def compte_du_mac(depot, run):
    """Le compte GitHub de `gh` sur ce Mac, celui qui poste la relecture : l'auteur d'une PR ne se relit pas lui-même."""
    dit = gh_json(depot, "user", run)
    if not isinstance(dit, dict) or not isinstance(dit.get("login"), str) or not dit["login"]:
        raise Illisible("compte GitHub de ce Mac illisible")
    return dit["login"]


def relecture_du_mac(depot, commentaires, sha, run):
    """`relecture_de`, sur les seuls commentaires du compte de ce Mac."""
    compte = compte_du_mac(depot, run)
    return relecture_de([c for c in commentaires if (c.get("user") or {}).get("login") == compte], sha)


def lire_fil(depot, repo, numero, run):
    """(PR, tous ses commentaires)."""
    pr = gh_json(depot, "repos/%s/pulls/%d" % (repo, numero), run)
    commentaires, page, lus = [], 1, 100
    while lus == 100:
        lot = gh_json(depot, "repos/%s/issues/%d/comments?per_page=100&page=%d" % (repo, numero, page), run)
        if not isinstance(lot, list):
            raise Illisible("commentaires de la PR %d illisibles" % numero)
        commentaires += lot
        lus, page = len(lot), page + 1
    return pr, commentaires


def comptes_de(pr, commentaires, numero):
    """Les comptes rendus de la session (`suivi_cloud._comptes_rendus`)."""
    try:
        vue = {"author": pr["user"], "comments": [{"body": c["body"], "author": c["user"]} for c in commentaires]}
        return suivi_cloud._comptes_rendus(vue)
    except (KeyError, TypeError):
        raise Illisible("PR %d illisible" % numero)


def lire_pr(depot, repo, numero, run):
    """(PR, comptes rendus de la session)."""
    pr, commentaires = lire_fil(depot, repo, numero, run)
    return pr, comptes_de(pr, commentaires, numero)


def rapport_de(comptes, sha):
    """Le dernier compte rendu « prête » avec le repli le plus récent de la session, ou None. Un « prête » sans bloc
    laisse parler le dernier qui en a un, si la tête qu'il nomme est encore celle de la PR (`sha`)."""
    pretes = [c["body"] for c in reversed(comptes) if suivi_cloud.mot_du_compte_rendu(c["body"]) == "prête"]
    if not pretes:
        return None
    entier = next((p for p in pretes if bloc_compte_rendu(p)[0]), "")
    a_jour = any(sha.startswith(t) for t in TETE_DITE.findall(entier))
    prete = entier if a_jour else pretes[0]
    repli = next((c["body"] for c in reversed(comptes) if replis(c["body"])), "")
    return "%s\n\n%s" % (REPLI.sub("", prete),
                         "\n".join("<details><summary>Tests lancés</summary>\n%s\n</details>" % r
                                   for r in replis(repli)))


def controle_de_pr(depot, repo, numero, run):
    """(verdict, sans compte rendu) de la PR."""
    pr, commentaires = lire_fil(depot, repo, numero, run)
    comptes = comptes_de(pr, commentaires, numero)
    try:
        tete, sha, base = pr["head"]["ref"], pr["head"]["sha"], pr["base"]["ref"]
        fusion = pr.get("merge_commit_sha") if pr.get("merged") else None
        if not re.match(r"[0-9a-f]{40}\Z", sha) or tete.startswith("-") or base.startswith("-"):
            raise Illisible("tête ou base de la PR %d douteuse" % numero)
    except (KeyError, TypeError, AttributeError):
        raise Illisible("PR %d illisible" % numero)
    base, tete = "refs/heads/" + base, "refs/heads/" + tete
    with atelier(depot) as copie:
        try:
            # Fusionnée, sa branche est partie. La tête arrive avec la base, sauf en squash ou en rebase.
            vues = rapatrier(depot, copie, base, tete, *(["refs/pull/%d/head" % numero] if fusion else []), repo=repo)
            if base not in vues or not fusion and tete not in vues:
                raise impact.GitError("%s n'est plus %s" % (base if base not in vues else tete, ou_lu(depot, repo)))
            # Fusionnée, la base porte déjà la tête : on compare à la base d'avant la fusion.
            avant = fusion + "^1" if fusion else vues[base]
            contre = git(copie, "merge-base", avant, sha)
        except impact.GitError as e:
            raise Illisible("dépôt illisible pour la PR %d : %s" % (numero, e))
        carte, fichiers = _carte(copie, contre, sha)
        qui, listes = juger(depot, avant, sha, repo, copie)
    rapport = rapport_de(comptes, sha)
    personne, relecture = qui, None
    if qui and qui["pourquoi"] == "relecture":
        personne, relecture = None, {"etat": relecture_du_mac(depot, commentaires, sha, run), "fichiers": qui["fichiers"]}
    r = dict(controler(rapport or "", carte, fichiers), personne=personne, relecture=relecture, tete=sha, repo=repo,
             listes=listes)
    if qui:
        r["option"] = prise_pr.option_de_fusion(repo, run, depot)
    return r, rapport is None


def controle_local(depot, chemin, tete, base):
    try:
        if chemin == "-":
            rapport = sys.stdin.read()
        else:
            with open(chemin, encoding="utf-8") as f:
                rapport = f.read()
        base = base or git(depot, "merge-base", "origin/main", tete or "HEAD")
    except (OSError, ValueError, impact.GitError) as e:
        raise Illisible("rapport ou base illisible : %s" % e)
    return controler(rapport, *carte_de(depot, base, tete)), False


def noms_dits(fichiers):
    return ", ".join("`%s`" % propre(f) for f in fichiers[:5]) + (
        " et %d autres" % (len(fichiers) - 5) if len(fichiers) > 5 else "")


def pour_la_personne(r, pr):
    p = r["personne"]
    raison = {"permissions": "les permissions des sessions", "protections": "les protections de Claude",
              "risque": "déclaré à haut risque par le projet"}[p["pourquoi"]]
    return "À la personne, ni à Maestro ni au gardien : la PR touche %s (%s). Donne-lui `gh pr merge %d -R %s %s`." % (
        noms_dits(p["fichiers"]), raison, pr, r["repo"], r["option"])


def au_gardien(r, pr, depot, suite=None):
    """Quoi faire d'une PR à relire, relue ou bloquée (RM-890). `suite` : le geste après la relecture, à la place de
    la fusion à la main (le livreur)."""
    etat, fichiers = r["relecture"]["etat"], noms_dits(r["relecture"]["fichiers"])
    fusion = suite or "`gh pr merge %d -R %s %s --match-head-commit %s`" % (pr, r["repo"], r["option"], r["tete"])
    if etat == "faite":
        return "Au gardien : la PR touche %s, sa relecture de sécurité est faite sur cette tête. %s." % (fichiers, fusion)
    if etat == "bloquée":
        return ("Relecture de sécurité bloquée sur la tête %s : ne la fusionne pas, rends-la à sa session. Un commit de "
                "plus demande une autre relecture." % r["tete"])
    return ("Au gardien, après une relecture de sécurité : la PR touche %s (à haut risque, avant les premiers clients). "
            "Lance un agent neuf qui n'a pas écrit la PR, avec la skill `security-review`, écris son texte dans un "
            "fichier, puis `python3 \"%s\" \"%s\" --pr %d --repo %s --relecture FICHIER --tete %s` (ajoute "
            "--bloquee s'il trouve un défaut bloquant), puis %s." % (
                fichiers, os.path.abspath(__file__), depot, pr, r["repo"], r["tete"], fusion))


def verdict(r, sans, pr, depot=""):
    """La sortie terminal."""
    s = "s" if len(r["couverts"]) > 1 else ""
    sortie = ["%s : %d test%s couvert%s." % ("PR %d" % pr if pr else "Rapport", len(r["couverts"]), s, s)]
    if r["dits"]:
        sortie += ["Dits pas lancés, à toi de juger :"] + ["- %s (%s)" % (propre(d["test"]), propre(d["raison"])) for d in r["dits"]]
    fin = commentaire(r, sans) if a_renvoyer(r, sans) else "Côté essai et tests, rien ne manque."
    if r.get("personne") and not a_renvoyer(r, sans):
        fin += "\n" + pour_la_personne(r, pr)
    if r.get("relecture") and not a_renvoyer(r, sans):
        fin += "\n" + au_gardien(r, pr, depot)
    if r.get("listes") == [] and not a_renvoyer(r, sans):
        fin += ("\nAucune liste de fichiers à haut risque trouvée pour %s, ni dans le dépôt ni dans un projet dont "
                "`depot` ou `depots` le nomme." % r["repo"])
    return "\n".join(sortie + [fin])


def poster(depot, repo, numero, texte, run):
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".md", delete=False) as f:
        f.write(texte)
    try:
        run(["gh", "api", "repos/%s/issues/%d/comments" % (repo, numero), "-F", "body=@" + f.name], depot)
    except (OSError, subprocess.SubprocessError) as e:
        raise Illisible("commentaire pas posté : %s\n%s" % (e, texte))
    finally:
        os.remove(f.name)


def poster_relecture(depot, repo, numero, fichier, tete, bloquee, run):
    """Poste la preuve de la relecture de sécurité (RM-890) : le texte du fichier, la ligne, la marque. Rien si la tête
    de la PR n'est plus `tete` : la relecture ne vaut que pour celle qui a été lue."""
    try:
        with open(fichier, encoding="utf-8") as f:
            texte = f.read().strip()
    except (OSError, ValueError) as e:
        raise Illisible("relecture illisible : %s" % e)
    if not texte:
        raise Illisible("relecture vide : %s" % fichier)
    pr = gh_json(depot, "repos/%s/pulls/%d" % (repo, numero), run)
    try:
        sha = pr["head"]["sha"]
    except (KeyError, TypeError):
        raise Illisible("PR %d illisible" % numero)
    if sha != tete:
        raise Illisible("la tête de la PR %d est %s, pas %s : relis la nouvelle tête" % (numero, sha, tete))
    ligne = ligne_de_relecture(tete, bloquee)
    poster(depot, repo, numero, "%s\n\n%s\n\n%s" % (texte, ligne, suivi_cloud.MARQUE_GARDIEN), run)
    return ligne


def main(argv=None, run=None):
    p = argparse.ArgumentParser(prog="controle_prete", description="Le contrôle du gardien avant la fusion (RM-844).")
    p.add_argument("depot")
    quoi = p.add_mutually_exclusive_group(required=True)
    quoi.add_argument("--pr", type=int)
    quoi.add_argument("--rapport", metavar="FICHIER|-")
    p.add_argument("--repo", help="owner/nom (défaut : `depot` du projet, sinon origin)")
    p.add_argument("--tete", help="avec --rapport : la réf à contrôler (défaut : la copie de travail) ; avec "
                                  "--relecture : le sha entier de la tête relue")
    p.add_argument("--relecture", metavar="FICHIER", help="avec --pr : poste la relecture de sécurité de la tête --tete")
    p.add_argument("--bloquee", action="store_true", help="avec --relecture : un défaut bloquant")
    p.add_argument("--base", help="avec --rapport : la base du diff (défaut : merge-base avec origin/main)")
    p.add_argument("--renvoyer", action="store_true", help="poste le commentaire de renvoi sur la PR")
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    if a.renvoyer and a.pr is None:
        p.error("--renvoyer demande --pr")
    if a.relecture is not None and (a.pr is None or a.renvoyer or not re.match(r"[0-9a-f]{40}\Z", a.tete or "")):
        p.error("--relecture demande --pr et --tete SHA (40 chiffres), sans --renvoyer")
    if a.bloquee and a.relecture is None:
        p.error("--bloquee demande --relecture")
    run = run or suivi_cloud.run_gh
    depot = os.path.abspath(a.depot)
    try:
        if not os.path.isdir(depot):
            raise Illisible("dépôt introuvable : %s" % depot)
        if a.pr is None:
            r, sans = controle_local(depot, a.rapport, a.tete, a.base)
        else:
            repo = a.repo or suite_cloud.depot_github(depot)
            if not repo or not suivi_cloud.DEPOT_GITHUB.match(repo):
                raise Illisible("dépôt GitHub introuvable : passe --repo owner/nom")
            if a.relecture is not None:
                print("Posté sur la PR %d : %s" % (a.pr, poster_relecture(depot, repo, a.pr, a.relecture, a.tete,
                                                                          a.bloquee, run)))
                return 0
            r, sans = controle_de_pr(depot, repo, a.pr, run)
        if a.renvoyer and a_renvoyer(r, sans):
            poster(depot, repo, a.pr, commentaire(r, sans), run)
    except Illisible as e:
        print("controle_prete : %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(dict(r, sans_compte_rendu=sans), ensure_ascii=False, indent=2) if a.json
          else verdict(r, sans, a.pr, depot))
    if a_renvoyer(r, sans):
        return 1
    if r.get("personne"):
        return 3
    return {None: 4, "bloquée": 1, "faite": 0}[r["relecture"]["etat"]] if r.get("relecture") else 0


if __name__ == "__main__":
    sys.exit(main())
