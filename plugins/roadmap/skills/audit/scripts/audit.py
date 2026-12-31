#!/usr/bin/env python3
"""Audit du contenu de la roadmap (#103) : un relevé mécanique (paquets et leurs fragments, trous,
doublons possibles), puis l'application des propositions validées (découpages, regroupements,
fusions, fermetures, dépendances, valeurs), tout ou rien, sauvegardée et prouvée par un bilan qui
retrouve chaque fragment du texte d'origine.

`apply` écrit sous le verrou de la porte (RM-897), puis enlève la prise des lignes qu'il a closes (RM-896).

python3 audit.py survey FOLDER [--day YYYY-MM-DD] > survey.json
python3 audit.py apply FOLDER --proposals proposals.json [--day YYYY-MM-DD]
python3 audit.py pending FOLDER [--add questions.json] [--resolve KEY ...]
python3 audit.py report --survey survey.json --verdicts verdicts.json

Python 3.9 et plus, bibliothèque standard seulement. Lit la grammaire avec `importer.py` de la skill
onboarding, pour que les deux skills lisent une ligne de la même façon.
"""

import csv
import datetime
import hashlib
import io
import itertools
import json
import os
import re
import shlex
import shutil
import sys
import unicodedata

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "onboarding", "scripts"))
import importer as im  # noqa: E402
import onboarding as ob  # noqa: E402

# RM-896, RM-897 : plugins/roadmap/scripts, où vivent prise.py et porte.py.
SCRIPTS_PLUGIN = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "scripts"))
sys.path.append(SCRIPTS_PLUGIN)
import porte  # noqa: E402

Erreur = im.Erreur
FICHIER_OUVERT, FICHIER_FAIT = im.FICHIER_OUVERT, im.FICHIER_FAIT

# Comme le panneau (#99) : sans `relance` dans roadmap.json, une attente se relance à 14 jours.
RELANCE_JOURS = 14
REQUIS_PROJET = ["id", "ouvert", "due", "resp", "parent", "après"]
SEUIL_DOUBLON = 0.3
# #159 : un fichier d'un lieu de preuve qui porte cette part des mots du libellé est une piste.
SEUIL_PREUVE = 0.6
# Au-delà de ce retard, l'audit recommande la pause plutôt qu'une date de plus.
RETARD_PAUSE = 30
# La reprise d'une tâche en pause : le lundi qui suit ce nombre de jours.
JOURS_PAUSE = 28
FICHIER_QUESTIONS = "ROADMAP-questions.json"
TEXTES_PREUVE = (".md", ".txt", ".eml", ".html", ".htm", ".json", ".csv")
MAX_ENTREES_PREUVE = 5000

# Les mots qu'une reformulation change sans rien perdre du sens : articles et déterminants,
# prépositions, conjonctions. Une liste fermée ; tout autre mot compte dans le bilan, la négation
# (« ne », « pas », « sans ») comprise.
MOTS_VIDES = frozenset("""
a au aux avec ce ces cet cette d de des du en et l la le les leur leurs ou par pour puis qu que
sa ses son sur un une dans sous chez vers entre ni mais donc car the of to and for in on at with by from
""".split())


def _sans_accents(texte):
    return "".join(c for c in unicodedata.normalize("NFD", texte) if unicodedata.category(c) != "Mn")


def mots(texte):
    """Les mots d'un texte qui comptent : lettres et chiffres, en minuscules, sans accents, hors
    mots vides et lettres seules (l', d', qu')."""
    jetons = re.findall(r"[a-z0-9]+", _sans_accents(texte or "").lower())
    return {j for j in jetons if j not in MOTS_VIDES and (len(j) > 1 or j.isdigit())}


def fragments(libelle):
    """Le libellé coupé à chaque « ; » hors parenthèses (une parenthèse est un seul aparté), espaces
    réduits, morceaux vides retirés. Une parenthèse jamais refermée : coupé à chaque « ; »."""
    libelle = libelle or ""
    morceaux, debut, prof = [], 0, 0
    for i, c in enumerate(libelle):
        prof += (c == "(") - (c == ")" and prof > 0)
        if c == ";" and prof == 0:
            morceaux.append(libelle[debut:i])
            debut = i + 1
    morceaux.append(libelle[debut:])
    if prof:
        morceaux = libelle.split(";")
    return [m for m in (re.sub(r"\s+", " ", m).strip() for m in morceaux) if m]


def _lire_fichier(chemin):
    if not os.path.isfile(chemin):
        return None
    with open(chemin, encoding="utf-8") as f:
        return f.read()


def empreinte(rdir):
    """L'empreinte des deux fichiers de la roadmap : elle change dès que l'un d'eux change."""
    h = hashlib.sha256()
    for nom in (FICHIER_OUVERT, FICHIER_FAIT):
        h.update(nom.encode() + b"\0" + (_lire_fichier(os.path.join(rdir, nom)) or "").encode("utf-8") + b"\0")
    return h.hexdigest()


def _cfg(dossier):
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
        return cfg if isinstance(cfg, dict) else {}
    except (OSError, ValueError):
        return {}


def _me(perso):
    try:
        with open(os.path.expanduser(perso), encoding="utf-8") as f:
            me = (json.load(f) or {}).get("me") or []
    except (OSError, ValueError, AttributeError):
        return []
    return [me] if isinstance(me, str) else [x for x in me if isinstance(x, str)]


def situer(dossier, lecture=False):
    """(dossier du projet, dossier de la roadmap, travail). Un projet de code (#176) se lit dans son
    dossier principal, sur `main` ; un dossier sans code, tel quel. `lecture` : qui ne fait que lire
    (le relevé) passe aussi hors de main (#570, une session cloud vit sur sa branche)."""
    dossier = os.path.abspath(os.path.expanduser(dossier))
    mode = ob.travail_du_dossier(dossier)
    if mode == "code":
        dossier = ob.principal(dossier)
        mode = ob.travail_du_dossier(dossier)
        branche = hors_main(dossier) if mode == "code" else None
        if branche and not lecture:
            raise Erreur("le dossier principal %s n'est pas sur main (%s) : la roadmap ne s'écrit que sur main"
                         % (dossier, branche))
    rdir = ob.trouver_roadmap(dossier)
    if not rdir or not os.path.isfile(os.path.join(rdir, FICHIER_OUVERT)):
        raise Erreur("pas de ROADMAP.md dans %s : lance d'abord l'onboarding" % dossier)
    return dossier, rdir, mode


def hors_main(dossier):
    """La branche d'un dossier de code qui n'est pas sur main, sinon None (sans git aussi)."""
    res = ob.git(dossier, "rev-parse", "--abbrev-ref", "HEAD")
    branche = res.stdout.strip() if res.returncode == 0 else ""
    return branche if branche and branche != "main" else None


# #813 : une seule grammaire des numéros de task, écrite dans importer.py et reprise ici. Au-dedans, la clé d'une
# task est son numéro en chaîne (« 815 ») : `RM-815`, `815`, `#815`, `id:RM-815` désignent la même task du projet.
PREFIXE_RE, ref_tache, numero_local = im.PREFIXE_RE, im.ref_tache, im.numero_local
etiquette, valeur_id = im.etiquette, im.valeur_id
# Le préfixe du projet en cours de lecture ou d'écriture (`releve`, `_Preparation`) : None sans clé `prefixe`, où une
# référence préfixée se lit comme du projet (la lecture des deux formes ne dépend pas de la config).
PREFIXE_COURANT = None


def prefixe_du_projet(dossier):
    """Le préfixe de numéro que déclare `.claude/roadmap.json` (`prefixe`, 2 à 4 majuscules), None sans clé ou invalide."""
    p = _cfg(dossier).get("prefixe")
    return p if isinstance(p, str) and PREFIXE_RE.match(p) else None


def fixer_prefixe(dossier):
    """Pose `PREFIXE_COURANT` d'après le dossier du projet ; rend le préfixe."""
    global PREFIXE_COURANT
    PREFIXE_COURANT = prefixe_du_projet(dossier)
    return PREFIXE_COURANT


def nom_tache(numero):
    """Comment un texte nomme une task d'ici (#813) : `RM-815` avec le préfixe du projet en cours, `#815` sans ; ce qui n'est pas un numéro garde son `#`."""
    n = str(numero).strip().lstrip("#")
    return etiquette(n, PREFIXE_COURANT) if n.isdigit() else "#" + n


def _ref_locale(token):
    """Le numéro d'une référence du projet (`815`, `#815`, `RM-815`), la référence telle quelle sinon (« - », un
    préfixe étranger, un texte) : un `après:` vers un autre projet n'est jamais lu comme une task d'ici."""
    ref = ref_tache(token)
    if ref is None:
        return token
    if ref[0] is None or PREFIXE_COURANT is None or ref[0] == PREFIXE_COURANT:
        return ref[1]
    return token


def _normaliser(cle, valeur):
    """La valeur d'un champ `id:`, `parent:` ou `après:` en numéros (`RM-12, 13` → `12, 13`) ; les autres, telles quelles."""
    if valeur is None or cle not in ("id", "parent", "après"):
        return valeur
    return ",".join(_ref_locale(x.strip()) for x in valeur.split(",")) if cle == "après" else _ref_locale(valeur.strip())


def citations(texte, prefixe=None):
    """Les numéros de task que cite un texte : `#12`, `id:12`, `#RM-12`, `id:RM-12`, et `RM-12` seul quand c'est
    le préfixe du projet ; un préfixe étranger (`#AB-12`) n'est pas une task d'ici."""
    trouves = []
    for m in CITATION.finditer(texte or ""):
        p, n = (m.group(1), m.group(2)) if m.group(2) else (m.group(3), m.group(4))
        if p is None or prefixe is None and m.group(2) or p == prefixe:
            trouves.append(n)
    return trouves


def _dico(t):
    return {k: _normaliser(k, v) for k, v in t["champs"] if v is not None}


def _jours(de, a):
    try:
        return (datetime.date.fromisoformat(a) - datetime.date.fromisoformat(de)).days
    except ValueError:
        return None


def _signifiants(texte, longueur, exclus):
    """Les mots qui disent le sujet : hors parenthèses (attributions, dates de qui a parlé), hors
    nombres et noms de la personne, d'au moins `longueur` lettres."""
    texte = re.sub(r"\([^)]*\)", " ", texte)
    return {m for m in mots(texte) if len(m) >= longueur and not m.isdigit()} - exclus


def _jaccard(a, b):
    return len(a & b) / len(a | b) if a and b else 0.0


# ---------------------------------------------------------------- #284 : regrouper par sujet

# Un axe se regroupe à partir de ce nombre de tâches à plat (ni mère, ni enfant).
MIN_A_PLAT = 4
# Une expression portée par plus que cette part des tâches à plat de l'axe (et plus de PLAFOND_MIN)
# est le thème de l'axe, pas un sujet (« écriture mcp » partout sur l'axe mcp).
PART_MAX_SUJET = 0.25
PLAFOND_MIN = 6
# Une expression dans les TETE premiers mots signifiants du libellé dit le sujet : bonus.
TETE = 6
BONUS_TETE = 3
# Des mots qui reviennent partout sans dire de sujet : jamais dans une expression.
MOTS_GENERIQUES = frozenset("""
qui quoi dont aujourd hui plus tout tous toute toutes chaque faire fait etre avoir comme une deux trois
pas sans lors afin ainsi aussi deja encore puis tant fois
""".split())
CITATION = re.compile(r"(?:\bid:|#)(?:([A-Z]{2,4})-)?(\d+)\b|(?<![\w-])([A-Z]{2,4})-(\d+)\b")
# Le complément d'agent : « par » et ce qui le suit, article compris, jusqu'aux mots en majuscule.
PAR_QUI = re.compile(r"\bpar\s+(?:(?:le|la|les)\s+|l['’]\s*)?[^\W\d_]+(?:\s+[A-Z][^\W_]*)*")


def _jetons(libelle, noms):
    """Les mots signifiants du sujet d'un libellé, dans l'ordre, avec leur place : (racine, début, fin).
    Le premier fragment seul (le reste est contexte), parenthèses et code blanchis sans décaler le
    texte ; un pluriel en -s ou -x ramené au singulier (« pages » = « page »)."""
    texte = fragments(libelle)[0] if fragments(libelle) else ""
    blanc = lambda m: " " * len(m.group(0))  # noqa: E731
    texte = re.sub(r"\([^)]*\)|`[^`]*`", blanc, texte)
    # « par Claude Code », « par le MCP » : qui le fait, pas le sujet.
    vu = re.sub(PAR_QUI, blanc, texte)
    sortie, en_tete = [], True
    for m in re.finditer(r"[^\W_]+", vu):
        mot = _sans_accents(m.group(0)).lower()
        # Les verbes d'action en tête (« Faire construire… ») ne disent pas le sujet.
        if en_tete and len(mot) > 3 and mot[-2:] in ("er", "ir", "re"):
            continue
        en_tete = False
        if len(mot) <= 2 or mot.isdigit() or mot in MOTS_VIDES or mot in MOTS_GENERIQUES or mot in noms:
            continue
        if len(mot) > 4 and mot[-1] in "sx":
            mot = mot[:-1]
        sortie.append((mot, m.start(), m.end()))
    return texte, sortie


def _expressions(libelle, noms):
    """{expression: (rang, nom tel qu'écrit)} : deux mots signifiants consécutifs du sujet."""
    texte, jetons = _jetons(libelle, noms)
    exp = {}
    for k, (a, b) in enumerate(zip(jetons, jetons[1:])):
        exp.setdefault(a[0] + " " + b[0], (k, texte[a[1]:b[2]]))
    return exp


# ---------------------------------------------------------------- RM-833 : la phrase d'état d'un thème

# La grammaire de `parseState` (hooks/lecture.ts), à l'identique.
ETAT_MAX = 140
ETAT_RE = re.compile(r"([0-9]{4}-[0-9]{2}-[0-9]{2} (?:[01][0-9]|2[0-3]):[0-5][0-9]) +(.+)")


def _numeros_cites(prefixe=None):
    """Les numéros de task d'un texte : `#12`, `id:12`, et ceux au préfixe du projet (`RM-12`)."""
    debut = r"(?<![A-Za-z0-9_])"
    motif = r"(?:#|%sid:\s*)(?:[A-Z]{2,4}-)?[0-9]+" % debut
    return re.compile(motif + (r"|%s%s-[0-9]+" % (debut, prefixe) if prefixe else ""))


def lire_etat(valeur, prefixe=None):
    """(moment, phrase) d'une valeur `état:` ; None quand elle est mal formée, trop longue ou cite un numéro."""
    m = ETAT_RE.fullmatch((valeur or "").strip())
    if not m:
        return None
    try:
        datetime.date.fromisoformat(m.group(1)[:10])  # un jour impossible se refuse, comme par check.mjs
    except ValueError:
        return None
    phrase = m.group(2).strip()
    if len(phrase) > ETAT_MAX or _numeros_cites(prefixe).search(phrase):
        return None
    return m.group(1), phrase


def etat_perime(moment, taches_du_theme):
    """La phrase est-elle dépassée (`stateStale`) ? `taches_du_theme` : les champs de ses tasks, ouvertes et
    closes. Oui quand l'une s'est close après elle (au jour pour un `fait:` sans heure) ou ouverte un jour d'après."""
    return any((c.get("fait") or "") > moment[:len(c.get("fait") or "")] or (c.get("ouvert") or "") > moment[:10]
               for c in taches_du_theme)


def _sans_numeros(texte):
    """Un nom montré sans aucun numéro de task, ni les parenthèses qu'ils laissent vides."""
    cite = _numeros_cites(PREFIXE_COURANT)
    # Une parenthèse qui cite un numéro part entière.
    texte = re.sub(r"\([^()]*\)", lambda m: "" if cite.search(m.group()) else m.group(), texte)
    texte = cite.sub("", texte)
    return re.sub(r"\s+", " ", re.sub(r"\([\s,;/]*\)", "", texte)).strip()


def axe_du_theme(axes):
    """L'axe d'un thème neuf : le plus fréquent de ses tasks, à égalité celui de la première."""
    return max(axes, key=axes.count) if axes else None


def regroupements(taches, noms=frozenset(), axes_libres=False):
    """Les tâches à plat d'un axe groupées par sujet : des pistes de mères, que Claude nomme et
    valide. Un groupe naît d'une tâche citée par deux tâches à plat ou plus (« (id:213) » : elle en
    est la mère), puis d'une expression partagée, la plus large d'abord (couverture gloutonne).
    Jamais à cheval sur deux axes, sauf axes libres (projet sans code, RM-833) : un seul passage, sous
    la clé `tous`, chaque piste portant ses `axes`."""
    ouvertes = {t["id"]: t for t in taches}
    parent_de = {t["id"]: _normaliser("parent", t["parent"] or "") or None for t in taches}
    meres = {p for p in parent_de.values() if p}
    a_plat = [t for t in taches if not parent_de[t["id"]] and t["id"] not in meres]
    sortie = {"axes_a_plat": {}, "regroupements": [], "seules": {}}
    if axes_libres:
        passes = [("tous", a_plat)]
    else:
        passes = [(axe, [t for t in a_plat if t["axe"] == axe]) for axe in sorted({t["axe"] for t in a_plat})]
    for axe, plats in passes:
        if len(plats) < MIN_A_PLAT:
            continue
        sortie["axes_a_plat"][axe] = [t["id"] for t in plats]
        ids_plats = {t["id"] for t in plats}
        pris, groupes = set(), []
        # Les citations : une tâche de l'axe citée par deux tâches à plat ou plus en est la mère.
        citees = {}
        for t in plats:
            for n in set(citations(t["libelle"] + " " + (t["note"] or ""), PREFIXE_COURANT)):
                c = ouvertes.get(n)
                if c and n != t["id"] and (axes_libres or c["axe"] == axe) and not parent_de[n]:
                    citees.setdefault(n, []).append(t["id"])
        for n in sorted(citees, key=lambda n: (-len(citees[n]), int(n))):
            enfants = [i for i in citees[n] if i not in pris and i != n]
            if len(enfants) < 2 or n in pris:
                continue
            pris.update(enfants + [n])
            groupes.append({"sujet": None, "nom": None, "mere": n, "enfants": enfants})
        # Les expressions partagées, la plus large d'abord.
        exp = {t["id"]: _expressions(t["libelle"], noms) for t in plats}
        plafond = max(PLAFOND_MIN, PART_MAX_SUJET * len(plats))
        porteurs = {}
        for t in plats:
            for e in exp[t["id"]]:
                porteurs.setdefault(e, []).append(t["id"])
        candidates = {e: ids for e, ids in porteurs.items() if 2 <= len(ids) <= plafond}
        while True:
            meilleure = None
            for e, ids in candidates.items():
                libres = [i for i in ids if i not in pris]
                if len(libres) < 2:
                    continue
                score = sum(1 + (BONUS_TETE if exp[i][e][0] < TETE else 0) for i in libres)
                cle = (-score, -len(libres), e)
                if meilleure is None or cle < meilleure[0]:
                    meilleure = (cle, e, libres)
            if meilleure is None:
                break
            _, e, libres = meilleure
            pris.update(libres)
            nom = exp[libres[0]][e][1]
            mere = next((m for m in sorted(meres, key=lambda m: (len(m), m)) if m in ouvertes and (axes_libres or ouvertes[m]["axe"] == axe)
                         and not parent_de[m] and e in _expressions(ouvertes[m]["libelle"], noms)), None)
            groupes.append({"sujet": e, "nom": nom[:1].upper() + nom[1:], "mere": mere, "enfants": libres})
        for g in groupes:
            dedans = set(g["enfants"])
            hors = []
            for i in g["enfants"]:
                for n in (ouvertes[i]["champs"].get("après") or "").split(","):
                    n = n.strip().lstrip("#")
                    if n in ouvertes and n not in dedans:
                        hors.append({"id": i, "apres": n})
            piste = dict(g, axe=axe, apres_hors_groupe=hors)
            if axes_libres:
                membres = g["enfants"] + ([g["mere"]] if g["mere"] else [])
                piste["axes"] = sorted({ouvertes[i]["axe"] for i in membres})
            sortie["regroupements"].append(piste)
        sortie["seules"][axe] = [i for i in sorted(ids_plats - pris, key=int)]
    return sortie


# ---------------------------------------------------------------- #598 : noms distincts entre mère et filles

# Les petits mots qui mènent un mot du sujet (« de la fiche », « depuis la fiche ») : les mots vides,
# et ceux que la liste fermée des mots vides laisse compter dans un bilan.
PETITS_MOTS = frozenset(MOTS_VIDES | {"depuis", "des", "avant", "apres"})
JETON_NOM = re.compile(r"[^\W\d_]+['’]|[\w-]+|\S")


def _racine_du_mot(mot):
    """Le mot d'un nom ramené à sa racine de sujet, ou None s'il ne dit pas le sujet : plus de deux
    lettres, pas un nombre, pas un mot vide, un -s ou -x final ôté au-delà de quatre lettres."""
    m = _sans_accents(mot).lower()
    if len(m) <= 2 or m.isdigit() or m in MOTS_VIDES:
        return None
    return m[:-1] if len(m) > 4 and m[-1] in "sx" else m


def mots_du_nom(nom):
    """Les mots du sujet d'un nom : ses mots signifiants, sans accents, un pluriel ramené au singulier
    (« fiches » = « fiche », mais « fichiers » n'est pas « fiche »)."""
    return {r for r in (_racine_du_mot(m) for m in mots(nom)) if r}


def _texte_normalise(nom):
    return " ".join(re.findall(r"[a-z0-9]+", _sans_accents(nom or "").lower()))


def noms_confondus(nom_mere, nom_fille):
    """None si le nom de la fille ne reprend aucun mot du sujet de la mère ; sinon {"egal", "repris"} :
    `egal` quand, ces mots ôtés, il ne lui reste aucun mot du sujet à elle."""
    mere, fille = mots_du_nom(nom_mere), mots_du_nom(nom_fille)
    if not fille:
        if _texte_normalise(nom_mere) and _texte_normalise(nom_mere) == _texte_normalise(nom_fille):
            return {"egal": True, "repris": []}
        return None
    repris = sorted(mere & fille)
    if not repris:
        return None
    return {"egal": not (fille - mere), "repris": repris}


def _petit(jeton):
    """Un jeton qui n'est qu'un petit mot (« de », « d' », « depuis »), ou de la ponctuation."""
    brut = _sans_accents(jeton).lower().replace("'", "").replace("’", "")
    return brut in PETITS_MOTS or not re.search(r"\w", brut)


def nom_distinct(nom_mere, nom_fille):
    """Le nom proposé à la fille : le sien sans les mots de la mère ni les petits mots qui les menaient,
    la majuscule remise. None si rien du sujet ne reste, ou si le résultat se confond encore."""
    mere = mots_du_nom(nom_mere)
    gardes, texte_fille = [], nom_fille or ""
    # Chaque jeton garde l'espace qui le précédait dans le nom (« /config » reste collé).
    for m in JETON_NOM.finditer(texte_fille):
        jeton, espace = m.group(0), m.start() > 0 and texte_fille[m.start() - 1].isspace()
        if not jeton.endswith(("'", "’")) and _racine_du_mot(jeton) in mere:
            while gardes and _petit(gardes[-1][0]):
                gardes.pop()
            continue
        gardes.append((jeton, espace))
    while gardes and _petit(gardes[0][0]):
        gardes.pop(0)
    while gardes and _petit(gardes[-1][0]):
        gardes.pop()
    texte = "".join((" " if espace and k else "") + jeton for k, (jeton, espace) in enumerate(gardes))
    texte = texte[:1].upper() + texte[1:]
    if not mots_du_nom(texte) or noms_confondus(nom_mere, texte):
        return None
    return texte


def _titre_de_mere(libelle):
    """Le nom d'une mère sans `nom:` : le titre court de `tasks.py` (cinq mots, coupés au mot sous 40 caractères)."""
    sortie = []
    for m in libelle.replace("`", "").split()[:5]:
        if len(" ".join(sortie + [m])) > 40:
            break
        sortie.append(m)
    return " ".join(sortie) or libelle[:40]


def familles_confondues(taches):
    """Par mère ouverte, ses filles ouvertes au `nom:` écrit qui redisent le sien : [{"mere", "nom_mere",
    "filles": [{"id", "nom", "egal", "repris", "propose"}]}], par numéro de mère. Les autres filles
    n'ont rien à refuser."""
    par_id = {t["id"]: t for t in taches}
    familles = []
    for mere in sorted((t for t in taches if t["enfants"]), key=lambda t: _num(t["id"])):
        nom_mere = (mere["champs"].get("nom") or "").strip() or _titre_de_mere(mere["libelle"])
        filles = []
        for i in mere["enfants"]:
            nom = ((par_id[i]["champs"].get("nom") or "").strip()) if i in par_id else ""
            conf = noms_confondus(nom_mere, nom) if nom else None
            if conf:
                filles.append({"id": i, "nom": nom, "egal": conf["egal"], "repris": conf["repris"],
                               "propose": nom_distinct(nom_mere, nom)})
        if filles:
            familles.append({"mere": mere["id"], "nom_mere": nom_mere, "filles": filles})
    return familles


def questions_de_noms(familles, taches, jour):
    """Une question par famille confondue : renommer les filles (la recommandation) ou garder les noms."""
    par_id = {t["id"]: t for t in taches}
    questions = []
    for f in familles:
        renommer = [x for x in f["filles"] if x["propose"]]
        if renommer:
            premiere = {"label": "Renommer : " + ", ".join("%s « %s »" % (nom_tache(x["id"]), x["propose"]) for x in renommer)
                        + " (recommandé)",
                        "operations": [{"op": "update", "id": x["id"], "fields": {"nom": x["propose"]}}
                                       for x in renommer]}
        else:
            premiere = {"label": "Les nommer à la main (recommandé)", "operations": []}
        redites = ", ".join("%s « %s »" % (nom_tache(x["id"]), x["nom"]) for x in f["filles"])
        questions.append({
            "key": "noms-%s" % f["mere"], "task": f["mere"], "kind": "name",
            "priority": _priorite(par_id[f["mere"]], par_id), "asked": jour,
            "question": "Les tasks du thème %s « %s » redisent son nom (%s) : les nommer par ce qui les distingue ?"
                        % (nom_tache(f["mere"]), f["nom_mere"], redites),
            "options": [premiere, {"label": "Garder les noms", "operations": []}]})
    return questions


# ---------------------------------------------------------------- #567 : l'audit selon les règles du projet

# Le grain d'un projet (#566) : la section « Grain » de son fichier de règles, une puce `- <réglage> : <valeur>` par
# réglage. `niveau` fixe les autres d'un mot ; une autre puce est une exception au niveau. Sans section : équilibré.
# Le « ; » d'un libellé ne décide d'aucun découpage (BBR, 2026-11-13) : découper est une lecture, pas un compte.
SECTION_GRAIN = "Grain"
NIVEAU_DEFAUT = "équilibré"
GRAIN_NIVEAUX = {
    "regroupé": {"etape": "versée", "regroupement": "large", "sessions": "regroupées"},
    "équilibré": {"etape": "versée", "regroupement": "strict", "sessions": "regroupées"},
    "découpé": {"etape": "fille", "regroupement": "strict", "sessions": "une par tâche"},
}
# Le réglage tel qu'il s'écrit → (sa clé dans le grain, ses valeurs admises ; None : un nombre).
GRAIN_REGLAGES = {
    "niveau": ("niveau", tuple(GRAIN_NIVEAUX)),
    "étape d'un sujet suivi": ("etape", ("versée", "fille")),
    "regroupement": ("regroupement", ("strict", "large")),
    "filles au plus": ("filles_max", None),
    "sessions": ("sessions", ("regroupées", "une par tâche")),
}
FILLES_MIN, FILLES_MAX = 2, 8
# Un libellé plus long se lit avant d'être jugé : une piste, jamais une proposition de découpage.
# À 400, elle sortait sur plus de la moitié des tasks ouvertes ; à 1500, sur moins d'une sur dix (RM-412, lot D).
LIBELLE_LONG = 1500


def _forme_grain(texte):
    """Un mot de la section « Grain » sans casse, accents, apostrophe courbe ni espaces en trop."""
    return re.sub(r"\s+", " ", _sans_accents(str(texte).replace("’", "'")).lower()).strip()


def lire_grain(texte):
    """Les réglages de la section « Grain » d'un fichier de règles (hors bloc de code) : ({clé: valeur}, erreurs).
    Fonction pure. Une puce fautive (réglage inconnu, valeur hors liste, doublon) est ignorée et dite ; None quand
    le fichier n'a pas de section."""
    reglages = {_forme_grain(k): (k, v) for k, v in GRAIN_REGLAGES.items()}
    lus, erreurs, dedans, vue, en_code = {}, [], False, False, False
    for ligne in (texte or "").split("\n"):
        ligne = ligne.rstrip("\r")
        if ligne.lstrip().startswith(("```", "~~~")):
            en_code = not en_code
            continue
        if en_code:
            continue
        if ligne.startswith("## "):
            dedans = _forme_grain(ligne[3:]) == _forme_grain(SECTION_GRAIN)
            vue = vue or dedans
            continue
        if not dedans or not ligne.startswith("- "):
            continue
        nom, sep, valeur = ligne[2:].partition(":")
        connu = reglages.get(_forme_grain(nom.replace("`", "")))
        valeur = valeur.strip().strip("`").strip()
        if not sep or connu is None:
            erreurs.append("réglage inconnu « %s » (admis : %s)" % (nom.strip(), ", ".join(GRAIN_REGLAGES)))
            continue
        ecrit, (cle, admises) = connu
        if cle in lus:
            erreurs.append("« %s » écrit deux fois : le premier vaut" % ecrit)
            continue
        if admises is None:
            m = re.match(r"^(\d+)(?:\s+t[aâ]ches?)?$", valeur, re.I)
            if not m or int(m.group(1)) < FILLES_MIN:
                erreurs.append("« %s : %s » : un nombre de %d au moins attendu" % (ecrit, valeur, FILLES_MIN))
                continue
            lus[cle] = int(m.group(1))
            continue
        trouvee = next((a for a in admises if _forme_grain(a) == _forme_grain(valeur)), None)
        if trouvee is None:
            erreurs.append("« %s : %s » : valeur hors liste (%s)" % (ecrit, valeur, ", ".join(admises)))
            continue
        lus[cle] = trouvee
    return (lus, erreurs) if vue else None
NOM_MAX = 40
# Les contrôles de conformité, dans l'ordre : (clé, niveau, la règle qu'il voit).
CONTROLES = (
    ("champ_requis", "ecart", "une tâche porte les champs que le projet exige"),
    ("prise_hors_en_cours", "ecart", "une ligne prise (branche:) est dans « En cours »"),
    ("axe_inconnu", "ecart", "l'axe est l'un de ceux que déclare l'en-tête"),
    ("nom_trop_long", "ecart", "nom: tient en %d caractères" % NOM_MAX),
    ("parent_introuvable", "ecart", "parent: mène à une tâche qui existe"),
    ("mere_close", "ecart", "parent: mène à une tâche ouverte"),
    ("trois_niveaux", "ecart", "deux niveaux au plus : un thème n'est pas rangé sous un autre"),
    ("axe_autre_que_mere", "ecart", "une task a l'axe de son thème"),
    ("apres_introuvable", "ecart", "après: mène à une tâche qui existe"),
    ("apres_boucle", "ecart", "une chaîne d'après: ne revient pas sur elle-même"),
    ("apres_hors_famille", "ecart", "après: relie deux tasks d'un même thème, ou deux tâches hors thème"),
    ("libelle_a_lire", "piste", "un libellé long se lit en entier (mission, fiche, fichiers) avant d'être jugé"),
    ("grain_trop_de_filles", "ecart", "un thème n'a pas trop de tasks ouvertes"),
    ("grain_fille_unique", "piste", "un thème a assez de tasks pour exister"),
    ("mere_sans_nom", "piste", "un thème porte un nom:"),
    ("sujet_sans_etat", "piste", "un thème dit en une phrase où en est son sujet (état:)"),
    ("etat_perime", "piste", "la phrase d'un thème suit les dernières clôtures et ouvertures de ses tasks"),
    ("sans_source", "piste", "une tâche dit d'où elle vient"),
)
# Ce qui dit d'où vient une tâche : une attribution, un nom et une date entre parenthèses, une date,
# une tâche citée.
SOURCE_TEXTE = re.compile(
    r"demande\s+de\b|demandé\s+par\b|retour\s+de\b|retour\s+d['’]un|vu\s+par\b|validé\s+par\b"
    r"|\([^()]*,\s*\d{1,2}/\d{1,2}(?:/\d{4})?\s*\)|\d{4}-\d{2}-\d{2}|\b\d{1,2}/\d{1,2}\b|#(?:[A-Z]{2,4}-)?\d+|\bid:(?:[A-Z]{2,4}-)?\d+",
    re.I)
# RM-833 : les contrôles d'un projet sans code seulement.
CONTROLES_SUJETS = ("sujet_sans_etat", "etat_perime")
VERDICTS = ("tenue", "ecarts", "sans_objet", "non_verifiee")
VERDICTS_A_NOTE = ("ecarts", "non_verifiee")


def lire_regles(dossier, cfg):
    """Les règles du projet, une par puce de premier niveau (hors bloc de code), numérotées R1…Rn."""
    lieu = ob.chemin_regles(dossier, cfg)
    sortie = {"chemin": lieu["chemin"] if lieu else "", "existe": False, "total": 0, "liste": []}
    texte = _lire_fichier(lieu["absolu"]) if lieu else None
    if texte is None:
        return sortie
    sortie["existe"] = True
    section = sous = ""
    courante, en_code = None, False
    for ligne in texte.split("\n"):
        ligne = ligne.rstrip("\r")
        if ligne.lstrip().startswith(("```", "~~~")):
            en_code, courante = not en_code, None
            continue
        if en_code:
            continue
        if ligne.startswith("## "):
            section, sous, courante = ligne[3:].strip(), "", None
        elif ligne.startswith("### "):
            sous, courante = ligne[4:].strip(), None
        elif ligne.startswith("- "):
            courante = {"n": "R%d" % (len(sortie["liste"]) + 1), "section": section, "sous_section": sous,
                        "texte": ligne[2:].strip()}
            sortie["liste"].append(courante)
        elif courante and ligne[:1] in (" ", "\t") and ligne.strip():
            courante["texte"] += " " + ligne.strip()
        else:
            courante = None
    sortie["total"] = len(sortie["liste"])
    return sortie


def grain_du_projet(dossier, cfg):
    """Le grain que les contrôles et l'écriture appliquent (#566), et d'où il vient : `source` (`projet` quand le
    fichier de règles porte une section « Grain », sinon `tronc`), `niveau`, `etape`, `regroupement`, `sessions`,
    `filles_min`, `filles_max`, `exceptions` (les réglages écrits en plus du niveau), `erreurs` (les puces
    ignorées) et `message`, la phrase du compte rendu."""
    lieu = ob.chemin_regles(dossier, cfg)
    lu = lire_grain(_lire_fichier(lieu["absolu"])) if lieu else None
    lus, erreurs = lu if lu else ({}, [])
    if lu and "niveau" not in lus:
        erreurs = ["« niveau » absent : %s s'applique" % NIVEAU_DEFAUT] + erreurs
    niveau = lus.get("niveau", NIVEAU_DEFAUT)
    grain = dict(GRAIN_NIVEAUX[niveau], source="projet" if lu else "tronc", niveau=niveau,
                 filles_min=FILLES_MIN, filles_max=FILLES_MAX)
    base = dict(grain)
    grain.update({k: v for k, v in lus.items() if k != "niveau"})
    ecrits = {cle: ecrit for ecrit, (cle, _) in GRAIN_REGLAGES.items()}
    grain["exceptions"] = [cle for cle in lus if cle != "niveau" and grain[cle] != base[cle]]
    grain["erreurs"] = erreurs
    if not lu:
        message = "aucun réglage de grain dans ce projet : le niveau %s s'applique" % NIVEAU_DEFAUT
    else:
        message = "niveau %s (%s)" % (niveau, lieu["chemin"])
        if grain["exceptions"]:
            message += ", %s : %s" % ("exception" if len(grain["exceptions"]) == 1 else "exceptions", ", ".join(
                "%s %s" % (ecrits[cle], grain[cle]) for cle in grain["exceptions"]))
        if erreurs:
            message += " ; %s : %s" % ("puce ignorée" if len(erreurs) == 1 else "puces ignorées", " ; ".join(erreurs))
    grain["message"] = message
    return grain


def _num(valeur):
    """Un numéro de tâche d'un `parent:` ou d'un `après:`, « # » de tête toléré ; None pour « - » ou vide."""
    v = _ref_locale((valeur or "").strip().lstrip("#").strip()) if valeur else ""
    return None if v in ("", "-") else v


def _numeros(valeur):
    return [n for n in (_num(x) for x in (valeur or "").split(",")) if n]


def _chemin_boucle(depart, apres):
    """Le chemin d'après: qui part de `depart` et y revient, ou None."""
    pile, vus = [(depart, [depart])], set()
    while pile:
        n, chemin = pile.pop()
        for m in apres.get(n, []):
            if m == depart:
                return chemin + [m]
            if m not in vus:
                vus.add(m)
                pile.append((m, chemin + [m]))
    return None


def conformite(ouvertes, closes, requis, sur, axes_declares, grain, axes_libres=False):
    """La conformité de chaque tâche ouverte (#567) : `ouvertes` et `closes` sont les tâches lues par
    `im.lire_checklist`. Fonction pure ; rend l'objet `conformite` du relevé."""
    champs = {im.champ(t, "id"): _dico(t) for t in ouvertes + closes if im.champ(t, "id")}
    ouv = [t for t in ouvertes if im.champ(t, "id")]
    ids = [im.champ(t, "id") for t in ouv]
    ids_ouverts, ids_clos = set(ids), {im.champ(t, "id") for t in closes if im.champ(t, "id")}
    parent = {i: _num(c.get("parent")) for i, c in champs.items()}
    filles_ouv, filles_tot = {}, {}
    for i in champs:
        if parent[i]:
            filles_tot[parent[i]] = filles_tot.get(parent[i], 0) + 1
            if i in ids_ouverts:
                filles_ouv.setdefault(parent[i], []).append(i)
    apres = {i: _numeros(champs[i].get("après")) for i in ids}
    entre_ouvertes = {i: [n for n in apres[i] if n in ids_ouverts] for i in ids}
    # Pas de source : la tâche, avant d'excuser la fille dont la mère ouverte a la sienne.
    sans = {i for t, i in zip(ouv, ids) if not (champs[i].get("src") or champs[i].get("feedback")
                                                 or SOURCE_TEXTE.search(t["libelle"] + " " + t["note"]))}
    axe = {i: t["axe"] for t, i in zip(ouv, ids)}
    manques = {}

    def ajouter(i, cle, dit):
        manques.setdefault(i, []).append((cle, dit))

    for t, i in zip(ouv, ids):
        c, p = champs[i], parent[i]
        if sur != "lancees" or "qui" in c or "branche" in c:
            mere = bool(filles_ouv.get(i)) and "tous" not in c
            absents = [k for k in requis if not c.get(k) and not (k == "due" and mere)]
            if absents:
                ajouter(i, "champ_requis", "champ exigé absent : " + ", ".join(absents))
        if c.get("branche") and t["section"] != "En cours":
            ajouter(i, "prise_hors_en_cours", "ligne prise (branche:%s) hors de « En cours » (section « %s »)"
                    % (c["branche"], t["section"]))
        if axes_declares and t["axe"] and t["axe"] not in axes_declares:
            ajouter(i, "axe_inconnu", "axe « %s » absent de ceux de l'en-tête (%s)" % (t["axe"], ", ".join(axes_declares)))
        if len(c.get("nom") or "") > NOM_MAX:
            ajouter(i, "nom_trop_long", "nom: de %d caractères (%d au plus)" % (len(c["nom"]), NOM_MAX))
        if p:
            if p in ids_clos:
                ajouter(i, "mere_close", "parent:%s est close" % p)
            elif p not in ids_ouverts:
                ajouter(i, "parent_introuvable", "parent:%s introuvable" % p)
            if p in champs and parent[p]:
                ajouter(i, "trois_niveaux", "parent:%s est lui-même rangé sous %s : trois niveaux" % (p, nom_tache(parent[p])))
            if not axes_libres and p in ids_ouverts and t["axe"] and axe[p] and t["axe"] != axe[p]:
                ajouter(i, "axe_autre_que_mere", "axe « %s » autre que celui de son thème %s (« %s »)" % (t["axe"], nom_tache(p), axe[p]))
        for n in apres[i]:
            if n not in ids_ouverts and n not in ids_clos:
                ajouter(i, "apres_introuvable", "après:%s introuvable" % n)
            elif n in ids_ouverts and parent[n] != p:
                ajouter(i, "apres_hors_famille", "après:%s pointe hors de son thème (%s est %s)" % (
                    n, nom_tache(n), "sous %s" % nom_tache(parent[n]) if parent[n] else "hors thème"))
        boucle = _chemin_boucle(i, entre_ouvertes)
        if boucle:
            ajouter(i, "apres_boucle", "après: revient sur lui-même (%s)" % " → ".join(nom_tache(n) for n in boucle))
        if len(filles_ouv.get(i, [])) > grain["filles_max"]:
            ajouter(i, "grain_trop_de_filles", "%d tasks ouvertes (%d au plus)" % (len(filles_ouv[i]), grain["filles_max"]))
        if filles_tot.get(i) and filles_tot[i] < grain["filles_min"]:
            ajouter(i, "grain_fille_unique", "%d task seulement (%d au moins pour un thème)" % (filles_tot[i], grain["filles_min"]))
        if filles_ouv.get(i) and not c.get("nom"):
            ajouter(i, "mere_sans_nom", "thème sans nom:")
        if axes_libres and filles_ouv.get(i):
            etat = lire_etat(c.get("état"), PREFIXE_COURANT)
            if etat is None:
                ajouter(i, "sujet_sans_etat", "sujet sans phrase d'état (état:)")
            elif etat_perime(etat[0], [champs[f] for f in champs if parent[f] == i]):
                ajouter(i, "etat_perime", "phrase d'état dépassée : « %s »" % etat[1])
        if i in sans and not (p in ids_ouverts and p not in sans):
            ajouter(i, "sans_source", "aucune source")
        if len(t["libelle"]) > LIBELLE_LONG:
            ajouter(i, "libelle_a_lire", "libellé de %d caractères : à lire en entier avant de juger son découpage"
                    % len(t["libelle"]))
    niveau = {cle: n for cle, n, _ in CONTROLES}
    rang = {cle: k for k, (cle, _, _) in enumerate(CONTROLES)}
    taches, par_controle = {}, {}
    for i in ids:
        if i in manques:
            taches[i] = [{"controle": cle, "niveau": niveau[cle], "dit": dit}
                         for cle, dit in sorted(manques[i], key=lambda m: rang[m[0]])]
            for cle in dict.fromkeys(m["controle"] for m in taches[i]):
                par_controle.setdefault(cle, []).append(i)
    par_controle = {cle: par_controle[cle] for cle, _, _ in CONTROLES if cle in par_controle}
    avec_ecart = sum(1 for m in taches.values() if any(x["niveau"] == "ecart" for x in m))
    return {"controles": [{"cle": cle, "niveau": n, "regle": regle} for cle, n, regle in CONTROLES
                          if axes_libres or cle not in CONTROLES_SUJETS],
            "taches": taches, "par_controle": par_controle, "total": len(ids),
            "conformes": len(ids) - len(taches), "avec_ecart": avec_ecart,
            "avec_piste_seule": len(taches) - avec_ecart}


_TITRE_LOTS = re.compile(r"^#{1,6}\s+Lots\s*#*\s*$")
_TITRE_MD = re.compile(r"^#{1,6}\s")
_LIGNE_LOT = re.compile(r"^\s*[-*]\s+\[([ xX])\]\s+([A-Z])\s+·\s+(.+?)(?:\s+—\s+fini quand\s*:\s*(.+?))?\s*$")
_LIGNE_A_TOI = re.compile(r"^\s*À toi\s+·\s+lot\s+([A-Z])\s*:\s*(.+?)\s*$")
# « lot B de #20 », « lot B de id:20 » (la lettre en majuscule, le reste insensible à la casse), ou « lot B » seul.
_LOT_DE = re.compile(r"(?i:\blot)\s+([A-Z])\b(?:\s+(?i:de)\s+(?:#|(?i:id\s*:\s*))(?:[A-Z]{2,4}-)?(\d+))?")


# #793 : `— après : A, C` (ou `-` : aucun prérequis), avant ou après `— fini quand`, tel un morceau de nom ou de critère.
_APRES_LOT = re.compile(r"\s*—\s+après\s*:\s*(-|[A-Z](?:[,\s]+[A-Z])*)\s*(?=—|$)")


def _separer_apres(texte):
    """(texte sans la partie `— après : …`, lettres) : `["B", "C"]`, `[]` pour `après : -`, None si la partie est absente."""
    if texte is None:
        return None, None
    m = _APRES_LOT.search(texte)
    if not m:
        return texte, None
    reste = (texte[:m.start()] + (" " if texte[m.end():].strip() else "") + texte[m.end():]).strip()
    return reste, ([] if m.group(1) == "-" else re.findall(r"[A-Z]", m.group(1)))


def lots_de_fiche(texte):
    """#774 : la section « Lots » d'une fiche (un titre Markdown `Lots`, tout niveau, jusqu'au titre suivant) :
    {"lots": [{lettre, nom, fini_quand ou None, apres, coche, ligne (1 = première ligne du texte)}], "a_toi":
    {lettre, texte} ou None}. Seule une ligne `- [ ] C · Nom` (avec `— fini quand : …` et `— après : A, C` facultatifs,
    dans l'ordre qu'on veut) est un lot. `apres` : liste de lettres, `[]` pour `après : -` (aucun prérequis), None
    quand la partie est absente (#793) ; elle ne reste ni dans `nom` ni dans `fini_quand`. Sans section :
    None. Fonction pure, sans disque. La seule grammaire des lots en Python : `tasks.lots_de_fiche` la reprend (F239)."""
    lots, a_toi, dedans = [], None, False
    trouvee = False
    for n, ligne in enumerate((texte or "").split("\n"), 1):
        if _TITRE_LOTS.match(ligne):
            dedans = trouvee = True
            continue
        if dedans and _TITRE_MD.match(ligne):
            break
        if not dedans:
            continue
        m = _LIGNE_LOT.match(ligne)
        if m:
            nom, apres = _separer_apres(m.group(3))
            fini, apres_fini = _separer_apres(m.group(4))
            lots.append({"lettre": m.group(2), "nom": nom, "fini_quand": fini or None,
                         "apres": apres if apres is not None else apres_fini,
                         "coche": m.group(1) in "xX", "ligne": n})
            continue
        m = _LIGNE_A_TOI.match(ligne)
        if m and a_toi is None:
            a_toi = {"lettre": m.group(1), "texte": m.group(2)}
    return {"lots": lots, "a_toi": a_toi} if trouvee else None


def _lots_de_fiche(texte):
    """Les seuls lots de `lots_de_fiche` : [{lettre, nom, fini_quand, coche, ligne}], None sans section."""
    lu = lots_de_fiche(texte)
    return None if lu is None else lu["lots"]


def _fiche_du_projet(dossier, rdir, chemin):
    """Le texte de la fiche `chemin` (relatif au dossier du projet, sinon à celui de la roadmap), ou None."""
    chemin = (chemin or "").split("#")[0].strip()
    if not chemin:
        return None
    for base in (dossier, rdir):
        texte = _lire_fichier(os.path.join(base, chemin))
        if texte is not None:
            return texte
    return None


def lots_possibles(taches, closes):
    """Les thèmes ouverts dont au moins deux tasks ouvertes libres forment les étapes d'un même résultat (#792) :
    reliées entre elles par `après:` (`chaine`), ou sous un `spec:` commun au thème ou à deux d'entre elles (`spec`).
    Une task est prise quand elle a `qui:` et `branche:`. Un thème qui porte `lots:` n'est pas une piste."""
    ouvertes = {t["id"]: t for t in taches}
    filles = {}
    for t in taches:
        if t["parent"] and _num(t["parent"]) in ouvertes:
            filles.setdefault(_num(t["parent"]), []).append(t)
    pistes = []
    for theme_id in sorted(filles, key=lambda n: (int(n) if n.isdigit() else 10 ** 9, n)):
        theme = ouvertes[theme_id]
        if "lots" in theme["champs"]:
            continue
        libres = [t for t in filles[theme_id] if not (t["champs"].get("qui") and t["champs"].get("branche"))]
        if len(libres) < 2:
            continue
        ids = {t["id"] for t in libres}
        raisons = []
        if any(n in ids for t in libres for n in _numeros(t["champs"].get("après"))):
            raisons.append("chaine")
        specs = [t["champs"]["spec"] for t in libres if t["champs"].get("spec")]
        if theme["champs"].get("spec") or len(specs) > len(set(specs)):
            raisons.append("spec")
        if not raisons:
            continue
        pistes.append({
            "theme": theme_id, "nom": _nom_court(theme), "taches": [t["id"] for t in libres],
            "prises": [t["id"] for t in filles[theme_id] if t["id"] not in ids],
            "closes": [im.champ(c, "id") for c in closes if _num(im.champ(c, "parent")) == theme_id],
            "raisons": raisons})
    return pistes


def lots_attendus(taches, dossier, rdir):
    """Les tasks ouvertes dont le libellé ou la note nomme un lot pas coché d'une autre task à lots (#792) :
    « lot B de #20 », « lot B de id:20 », ou « lot B » quand la task a `après:` N. Le lot se lit dans la section
    « Lots » de la fiche de N."""
    ouvertes = {t["id"]: t for t in taches}
    cache, pistes = {}, []
    for t in taches:
        vus = set()
        for m in _LOT_DE.finditer(t["libelle"] + " " + t["note"]):
            lettre, n = m.group(1), m.group(2)
            if n is None:
                cibles = [x for x in _numeros(t["champs"].get("après")) if x in ouvertes]
            else:
                cibles = [n]
            for cible in cibles:
                if cible == t["id"] or cible not in ouvertes or (cible, lettre) in vus:
                    continue
                if cible not in cache:
                    fiche = ouvertes[cible]["champs"].get("fiche")
                    cache[cible] = _lots_de_fiche(_fiche_du_projet(dossier, rdir, fiche)) if fiche else None
                lot = next((x for x in cache[cible] or [] if x["lettre"] == lettre and not x["coche"]), None)
                if lot:
                    vus.add((cible, lettre))
                    pistes.append({"task": t["id"], "attend": cible, "lettre": lettre, "nom": lot["nom"],
                                   "fini_quand": lot["fini_quand"]})
    return sorted(pistes, key=lambda p: (int(p["task"]) if p["task"].isdigit() else 10 ** 9, p["task"], p["lettre"]))


# RM-412, lot H : « lot A » dans un libellé, et ce qui en fait le lot d'une autre task : un complément (« du chat
# unique », « de #774 »), un numéro entre parenthèses, ou devant lui une attente ou le numéro de l'autre.
_MENTION_LOT = re.compile(r"(?i:\blot)\s+([A-Z])\b(?!['’])")
_LOT_D_AILLEURS_APRES = re.compile(r"\s*,?\s*(?:(?:de|du|des)\b|d['’]|\(\s*(?:#|id\s*:\s*|[A-Z]{2,4}-)\s*[A-Z\d])")
_LOT_D_AILLEURS_AVANT = re.compile(r"(?:(?i:attend\w*|après|depuis|dès|suite)\s+(?:du\s+|le\s+)?"
                                   r"|(?:#|id\s*:\s*|\b[A-Z]{2,4}-)(?:[A-Z]{2,4}-)?\d+\s*[,:]?\s*(?:le\s+)?)$")
_CITATION = re.compile(r"«[^»]*»|`[^`]*`")


def lots_enumeres(libelle):
    """Les lettres des lots qu'un libellé énumère pour sa propre task (« lot A … ; lot B … »), triées ; [] sous deux.
    Le lot d'une autre task ne compte pas, ni sa lettre redite plus loin ; un texte entre guillemets non plus."""
    texte = _CITATION.sub(" ", libelle or "")
    siennes, ailleurs = set(), set()
    for m in _MENTION_LOT.finditer(texte):
        dehors = _LOT_D_AILLEURS_APRES.match(texte, m.end()) or _LOT_D_AILLEURS_AVANT.search(texte[:m.start()])
        (ailleurs if dehors else siennes).add(m.group(1))
    siennes -= ailleurs
    return sorted(siennes) if len(siennes) > 1 else []


def lots_montres(champs, texte):
    """Vrai quand le panneau montre les lots d'une ligne : `fiche:`, `lots:` et une section « Lots » qui en a un.
    `texte` None (fiche introuvable, peut-être encore sur sa branche) : le doute profite à la ligne."""
    if not champs.get("fiche") or not champs.get("lots"):
        return False
    return texte is None or bool(_lots_de_fiche(texte))


def lots_dans_le_libelle(taches, dossier, rdir):
    """Les tasks ouvertes dont le libellé énumère des lots que le panneau ne montre pas (RM-412, lot H)."""
    pistes = []
    for t in taches:
        lettres, c = lots_enumeres(t["libelle"]), t["champs"]
        if lettres and not lots_montres(c, _fiche_du_projet(dossier, rdir, c.get("fiche"))):
            pistes.append({"task": t["id"], "lettres": lettres, "prise": bool(c.get("qui") and c.get("branche"))})
    return pistes


def resume_ecrit(rdir, ident):
    """Le résumé que porte la fiche d'une task (#790), vide si elle n'en a pas."""
    return lire_fiche(_lire_fichier(chemin_fiche(rdir, ident)))["resume"]


def resumes(taches, rdir):
    """Les tasks ouvertes sans résumé (RM-412, lot C). `tenus` : le dossier `fiches/` existe, chaque ligne ouverte en
    doit donc un, prises comprises (`check.mjs`) ; sinon, le premier résumé écrit pose cette exigence."""
    return {"tenus": os.path.isdir(os.path.join(rdir, DOSSIER_FICHES)), "manquent": [
        {"task": t["id"], "nom": _nom_court(t), "prise": bool(t["champs"].get("qui") and t["champs"].get("branche"))}
        for t in taches if not resume_ecrit(rdir, t["id"])]}


def _sujets(ouvertes, closes):
    """Les sujets d'un projet sans code : chaque thème ouvert qui range une task ouverte, avec sa phrase."""
    lues = [(t, _dico(t), _num(im.champ(t, "parent"))) for t in ouvertes + closes]
    sortie = []
    for theme in ouvertes:
        i = im.champ(theme, "id")
        ses_taches = [(t, c) for t, c, p in lues if p == i]
        ouverts = [t for t, _ in ses_taches if not t["fait"]]
        if not ouverts:
            continue
        etat = lire_etat(im.champ(theme, "état"), PREFIXE_COURANT)
        sortie.append({"id": i, "nom": _nom_court({"champs": _dico(theme), "libelle": theme["libelle"]}),
                       "axes": sorted({t["axe"] for t in ouverts}), "taches": [im.champ(t, "id") for t in ouverts],
                       "etat": etat[1] if etat else None,
                       "perime": bool(etat) and etat_perime(etat[0], [c for _, c in ses_taches])})
    return sortie


def releve(dossier, jour=None, perso="~/.claude/roadmap-perso.json"):
    """Le relevé du contenu de la roadmap (le JSON de la spec). Lecture seule."""
    jour = jour or datetime.date.today().isoformat()
    dossier, rdir, mode = situer(dossier, lecture=True)
    cfg = _cfg(dossier)
    prefixe = fixer_prefixe(dossier)
    # Les champs exigés se déclarent (#176) ; un ancien `mode: "projet"` garde ceux du mode Projet.
    requis, requis_sur = ob.requis_du_dossier(dossier, cfg)
    relance = cfg.get("relance") if isinstance(cfg.get("relance"), int) else RELANCE_JOURS
    me = _me(perso)
    texte_o = _lire_fichier(os.path.join(rdir, FICHIER_OUVERT)) or ""
    texte_f = _lire_fichier(os.path.join(rdir, FICHIER_FAIT)) or ""
    ecarts = im.ecarts_ids(texte_o, texte_f, exiger=True)
    if ecarts:
        raise Erreur("numérotation incomplète (%s) : lance d'abord l'import (skill onboarding)" % " ; ".join(ecarts))
    ouvertes = [t for t in im.lire_checklist(texte_o)[0] if not t["fait"]]
    closes = [t for t in im.lire_checklist(texte_o)[0] if t["fait"]] + im.lire_checklist(texte_f)[0]
    grain = grain_du_projet(dossier, cfg)
    tous_ids = {im.champ(t, "id") for t in ouvertes + closes}
    enfants = {}
    for t in ouvertes + closes:
        p = im.champ(t, "parent")
        if p and p != "-":
            enfants.setdefault(p, []).append(t)

    taches = []
    for t in ouvertes:
        i = im.champ(t, "id")
        p = im.champ(t, "parent")
        taches.append({
            "id": i, "ligne": t["ligne"], "libelle": t["libelle"], "note": t["note"], "axe": t["axe"],
            "champs": _dico(t), "fragments": fragments(t["libelle"]),
            "parent": p if p and p != "-" else None,
            "enfants": [im.champ(e, "id") for e in enfants.get(i, [])],
        })

    trous = {k: [] for k in ("sans_due", "en_retard", "sans_resp", "a_relancer",
                             "mere_sans_enfant_ouvert", "parent_introuvable")}
    # Un parent qui a un enfant ouvert est daté par lui (#125) : il n'est pas « sans date ».
    meres_ouvertes = {t["parent"] for t in taches if t["parent"]}
    for t in taches:
        c, i = t["champs"], t["id"]
        if not c.get("due"):
            if i not in meres_ouvertes:
                trous["sans_due"].append(i)
        elif c["due"] < jour:
            trous["en_retard"].append(i)
        if "resp" in requis and not c.get("resp"):
            trous["sans_resp"].append(i)
        qui = (c.get("attend") or "").split(",")[0].strip()
        if qui and qui not in me:
            attente = _jours(c.get("relance") or c.get("ouvert") or jour, jour)
            if attente is not None and attente >= relance:
                trous["a_relancer"].append(i)
        if t["enfants"] and all(e["fait"] for e in enfants[i]):
            trous["mere_sans_enfant_ouvert"].append(i)
        if t["parent"] and t["parent"] not in tous_ids:
            trous["parent_introuvable"].append(i)

    noms = mots(" ".join(me))
    corps = {t["id"]: _signifiants(t["libelle"], 4, noms) for t in taches}
    sujets = {t["id"]: _signifiants(t["libelle"].split(" : ")[0] if " : " in t["libelle"] else "", 3, noms)
              for t in taches}
    doublons = []
    for a, b in itertools.combinations(taches, 2):
        notes = [(_jaccard(x[a["id"]], x[b["id"]]), x[a["id"]] & x[b["id"]]) for x in (corps, sujets)]
        score, communs = max(notes, key=lambda n: n[0])
        if score >= SEUIL_DOUBLON:
            # La plus précise se garde, l'autre se ferme : ses mots absents de la gardée sont à reprendre.
            garde, part = (a, b) if len(corps[a["id"]]) >= len(corps[b["id"]]) else (b, a)
            doublons.append({"a": a["id"], "b": b["id"], "score": round(score, 2), "mots": sorted(communs),
                             "garder": garde["id"], "a_reprendre": sorted(corps[part["id"]] - corps[garde["id"]])})
    doublons.sort(key=lambda d: -d["score"])

    # Les clés qu'une sous-tâche reprend de sa mère, à valider : `fiche:` (où vit le sujet) et les clés
    # déclarées dont une valeur revient sur plusieurs tâches (une catégorie, pas un identifiant).
    declarees = cfg.get("cles") if isinstance(cfg.get("cles"), dict) else {}
    heritage = {"fiche"} if any(t["champs"].get("fiche") for t in taches) else set()
    for k in declarees:
        valeurs = [t["champs"][k] for t in taches if t["champs"].get(k)]
        if len(valeurs) > len(set(valeurs)):
            heritage.add(k)

    pistes = pistes_preuve(taches, ob.declarations(dossier, cfg), dossier, jour, noms)
    noms_confus = familles_confondues(taches)
    # Hors de main (#570) : le relevé dit la branche lue, celle où rien ne s'écrira.
    branche = hors_main(dossier) if mode == "code" else None
    libres = mode == "projet"  # RM-833 : axes libres
    return dict(regroupements(taches, noms, libres), **({"lu_sur": branche} if branche else {}),
                **({"sujets": _sujets(ouvertes, closes)} if libres else {}), **{
        "roadmap": os.path.join(rdir, FICHIER_OUVERT), "fait": os.path.join(rdir, FICHIER_FAIT),
        "dossier": dossier, "jour": jour, "mode": mode, "requis": requis, "me": me, "relance": relance,
        "prefixe": prefixe, "empreinte": empreinte(rdir), "taches": taches,
        "paquets": [t["id"] for t in taches if len(t["fragments"]) > 1],
        "trous": trous, "doublons_possibles": doublons, "heritage": sorted(heritage),
        "cles": sorted(declarees),
        "pistes_preuve": pistes,
        "questions": questions_par_tache(taches, trous, pistes, jour) + questions_de_noms(noms_confus, taches, jour),
        "noms_confondus": noms_confus,
        "en_attente": _en_attente(_lire_questions(rdir), taches)[0],
        "frictions": _frictions(dossier, jour), "mesures": _mesures(dossier, jour),
        "regles": lire_regles(dossier, cfg), "grain": grain,
        "conformite": conformite(ouvertes, closes, requis, requis_sur, ob._axes_declares(texte_o), grain, libres),
        "lots_possibles": lots_possibles(taches, closes),
        "lots_attendus": lots_attendus(taches, dossier, rdir),
        "lots_dans_le_libelle": lots_dans_le_libelle(taches, dossier, rdir),
        "resumes": resumes(taches, rdir),
    })


def _nom_court(tache):
    """Le nom d'une tâche pour le compte rendu : son `nom:`, sinon son libellé coupé à 60 caractères."""
    nom = (tache["champs"].get("nom") or "").strip()
    if nom and nom != "-":
        return nom
    lib = re.sub(r"\s+", " ", tache["libelle"]).strip()
    return lib if len(lib) <= 60 else lib[:59].rstrip() + "…"


def _accord(n, singulier, pluriel):
    return "%d %s" % (n, singulier if n == 1 else pluriel)


def _tri_regles(ns):
    return sorted(ns, key=lambda n: (int(n[1:]) if re.fullmatch(r"R\d+", n) else 10 ** 9, n))


def compte_rendu(releve, verdicts):
    """Le compte rendu de l'audit selon les règles (#567), en Markdown ; `Erreur` si une règle n'a pas
    son verdict, si un numéro est inconnu, un verdict hors liste ou une note exigée absente."""
    regles, conf = releve.get("regles"), releve.get("conformite")
    if not isinstance(regles, dict) or not isinstance(conf, dict) or not isinstance(releve.get("grain"), dict):
        raise Erreur("le relevé ne porte ni regles, ni grain, ni conformite : relance audit.py survey")
    if not isinstance(verdicts, dict):
        raise Erreur("les verdicts : un objet JSON {\"R1\": {\"verdict\": …, \"note\": …}} attendu")
    liste = regles["liste"]
    connues = {r["n"] for r in liste}
    sans = [r["n"] for r in liste if r["n"] not in verdicts]
    inconnues = [n for n in verdicts if n not in connues]
    lus = {n: v for n, v in verdicts.items() if n in connues}
    hors_liste = [n for n, v in lus.items() if not isinstance(v, dict) or v.get("verdict") not in VERDICTS]
    sans_note = [n for n, v in lus.items() if n not in hors_liste and v["verdict"] in VERDICTS_A_NOTE
                 and not str(v.get("note") or "").strip()]
    refus = [(txt, _tri_regles(ns)) for txt, ns in (
        ("sans verdict", sans), ("inconnue", inconnues),
        ("verdict hors liste (%s)" % ", ".join(VERDICTS), hors_liste),
        ("note exigée (%s)" % ", ".join(VERDICTS_A_NOTE), sans_note)) if ns]
    if refus:
        raise Erreur("verdicts de l'audit : " + " ; ".join("%s : %s" % (txt, ", ".join(ns)) for txt, ns in refus))

    nom = {t["id"]: _nom_court(t) for t in releve["taches"]}
    cmp = {k: sum(1 for v in lus.values() if v["verdict"] == k) for k in VERDICTS}
    morceaux = [m for n, m in (
        (cmp["tenue"], _accord(cmp["tenue"], "tenue", "tenues")),
        (cmp["ecarts"], _accord(cmp["ecarts"], "avec écart", "avec écarts")),
        (cmp["sans_objet"], "%d sans objet" % cmp["sans_objet"]),
        (cmp["non_verifiee"], _accord(cmp["non_verifiee"], "non vérifiée", "non vérifiées"))) if n]
    if regles["existe"]:
        lues = "Règles lues : %d sur %d (%s)%s." % (len(lus), regles["total"], regles["chemin"],
                                                    " : " + ", ".join(morceaux) if morceaux else "")
    else:
        lues = "Règles lues : aucun fichier de règles (%s)." % (regles["chemin"] or "pas de roadmap")
    n, c = conf["total"], conf["conformes"]
    sortie = ["# Audit selon les règles (%s)" % releve["jour"], "", lues, "Grain : %s." % releve["grain"]["message"],
              "%s : %d, dont %s, %d avec un écart, %d avec une piste seulement." % (
                  "Tâche ouverte" if n == 1 else "Tâches ouvertes", n, _accord(c, "conforme", "conformes"),
                  conf["avec_ecart"], conf["avec_piste_seule"])]
    for titre, niveau in (("Ce qui manque, par tâche", "ecart"), ("Pistes à lire", "piste")):
        sortie += ["", "## " + titre, ""]
        lignes = []
        for t in releve["taches"]:
            dits = [m["dit"] for m in conf["taches"].get(t["id"], []) if m["niveau"] == niveau]
            if dits:
                lignes.append("- %s %s : %s" % (nom_tache(t["id"]), nom[t["id"]], " ; ".join(dits)))
        sortie += lignes or ["Rien."]
    sortie += ["", "## Règles", ""]
    if liste:
        sortie += ["| Règle | Section | Verdict | Note |", "|---|---|---|---|"]
        for r in liste:
            v = lus[r["n"]]
            lieu = " · ".join(x for x in (r["section"], r["sous_section"]) if x)
            note = re.sub(r"\s+", " ", str(v.get("note") or "")).strip().replace("|", "\\|")
            sortie.append(("| %s | %s | %s | %s |" % (r["n"], lieu.replace("|", "\\|"), v["verdict"], note)).replace("|  |", "| |"))
    else:
        sortie.append("Rien.")
    return "\n".join(sortie) + "\n"


def _lire_json(chemin, quoi):
    try:
        with open(os.path.expanduser(chemin), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError) as e:
        raise Erreur("%s illisible (%s) : %s" % (quoi, chemin, e))


def _frictions(dossier, jour):
    """La lecture des frictions des bilans (#462), questions comprises ; une panne ne fait pas tomber l'audit."""
    import frictions  # tasks.py importe audit : frictions, qui importe tasks, se charge ici
    try:
        return frictions.lire(dossier, jour=jour)
    except Exception as e:  # noqa: BLE001
        return {"erreur": "lecture des frictions impossible : %s" % e, "propositions": []}


def _mesures(dossier, jour):
    """La lecture du journal des mesures (RM-732), sans question ; une panne ne fait pas tomber l'audit."""
    sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tasks", "scripts"))
    import mesures  # il importe audit : chargé ici, comme frictions
    try:
        return mesures.lire(dossier, jour=jour)
    except Exception as e:  # noqa: BLE001
        return {"erreur": "lecture des mesures impossible : %s" % e, "roles": []}


# ---------------------------------------------------------------- #159 : preuves et questions


def _date_du_fichier(chemin):
    m = re.search(r"(\d{4}-\d{2}-\d{2})", os.path.basename(chemin))
    if m:
        try:
            return datetime.date.fromisoformat(m.group(1)).isoformat()
        except ValueError:
            pass
    return datetime.date.fromtimestamp(os.path.getmtime(chemin)).isoformat()


def _fichiers_de(lieu):
    if os.path.isfile(lieu):
        yield lieu
        return
    # Le lieu est déclaré par le projet lui-même ; le parcours reste borné (chaque entrée visitée
    # compte) et ne suit pas les liens symboliques.
    n = 0
    for racine, dossiers, noms in os.walk(lieu):
        dossiers[:] = sorted(d for d in dossiers if not d.startswith("."))
        n += len(dossiers) + len(noms)
        if n > MAX_ENTREES_PREUVE:
            return
        for nom in sorted(noms):
            if nom.lower().endswith(TEXTES_PREUVE) and not os.path.islink(os.path.join(racine, nom)):
                yield os.path.join(racine, nom)


def pistes_preuve(taches, decl, dossier, jour, noms=frozenset()):
    """Les fichiers des lieux `chemin` de `preuves`, datés entre l'ouverture d'une tâche et le jour,
    qui portent au moins SEUIL_PREUVE des mots de son libellé : des pistes, que Claude lit."""
    lieux = [p["absolu"] for p in decl.get("preuves") or [] if p.get("type") == "chemin" and p.get("existe")]
    fichiers = []
    for lieu in lieux:
        for chemin in _fichiers_de(lieu):
            try:
                with open(chemin, encoding="utf-8", errors="replace") as f:
                    texte = f.read(50000)
            except OSError:
                continue
            fichiers.append((chemin, _date_du_fichier(chemin), mots(os.path.basename(chemin) + " " + texte)))
    meres = {t["parent"] for t in taches if t["parent"]}
    pistes = []
    for t in taches:
        cible = _signifiants(t["libelle"], 4, noms)
        if len(cible) < 2 or t["id"] in meres:
            continue
        ouvert = t["champs"].get("ouvert") or ""
        for chemin, date, portes in fichiers:
            score = len(cible & portes) / len(cible)
            if score >= SEUIL_PREUVE and ouvert <= date <= jour:
                pistes.append({"tache": t["id"], "fichier": os.path.relpath(chemin, dossier), "date": date,
                               "score": round(score, 2)})
    pistes.sort(key=lambda p: (int(p["tache"]) if p["tache"].isdigit() else 0, -p["score"], p["date"]))
    return pistes


def lundi_apres(jour, jours=0):
    """Le premier lundi strictement après `jour` + `jours` (AAAA-MM-JJ)."""
    d = datetime.date.fromisoformat(jour) + datetime.timedelta(days=jours)
    return (d + datetime.timedelta(days=7 - d.weekday())).isoformat()


def _jj_mm(date):
    return datetime.date.fromisoformat(date).strftime("%d/%m")


def prioritaire(champs):
    """#300 : `prio:oui`, ou `prio:1` de l'ancienne échelle (#130), que `tasks.py prio-oui` migre ; 2 et 3 non."""
    return champs.get("prio") in ("oui", "1")


def _priorite(t, par_id):
    """« oui » pour une tâche prioritaire, ou l'enfant d'un parent prioritaire ; sinon rien."""
    mere = par_id.get(t["parent"])
    return "oui" if prioritaire(t["champs"]) or (mere is not None and prioritaire(mere["champs"])) else None


def questions_par_tache(taches, trous, pistes, jour):
    """Une question par tâche en retard ou sans date (#159), la recommandation en premier, chaque
    option avec ses opérations de `tasks.py write` ; les prioritaires d'abord (#300)."""
    par_id = {t["id"]: t for t in taches}
    meres = {t["parent"] for t in taches if t["parent"]}
    piste_de = {}
    for p in pistes:
        piste_de.setdefault(p["tache"], p)
    le = _jj_mm(jour)
    questions = []

    def poser(t, kind, texte, options):
        options[0] = dict(options[0], label=options[0]["label"] + " (recommandé)")
        questions.append({"key": "%s-%s" % (kind, t["id"]), "task": t["id"], "kind": kind,
                          "priority": _priorite(t, par_id), "asked": jour, "question": texte, "options": options})

    for kind, ids in (("late", trous["en_retard"]), ("undated", trous["sans_due"])):
        for i in ids:
            t = par_id[i]
            c = t["champs"]
            nom = "« %s » (%s)" % (t["libelle"], nom_tache(i))
            lundi = lundi_apres(jour)
            dater = {"label": "%s au lundi %s" % ("Redater" if kind == "late" else "Dater", _jj_mm(lundi)),
                     "operations": [{"op": "reschedule", "id": i, "due": lundi}]}
            if i in meres:
                # Un parent à enfant ouvert ne se coche, ne s'abandonne ni ne se met en pause : on le redate.
                loin = lundi_apres(jour, JOURS_PAUSE)
                options = [dater, {"label": "Repousser au lundi %s" % _jj_mm(loin),
                                   "operations": [{"op": "reschedule", "id": i, "due": loin}]}]
            else:
                p = piste_de.get(i)
                if p:
                    faite = {"label": "Faite le %s" % _jj_mm(p["date"]), "operations": [
                        {"op": "done", "id": i, "date": p["date"], "proof": "piste de l'audit : %s" % p["fichier"]}]}
                else:
                    faite = {"label": "Faite", "operations": [
                        {"op": "done", "id": i, "date": jour, "proof": "confirmée à l'audit du %s" % le}]}
                reprise = lundi_apres(jour, JOURS_PAUSE)
                pause = {"label": "En pause jusqu'au lundi %s" % _jj_mm(reprise), "operations": [
                    {"op": "pause", "id": i, "until": reprise, "reason": "décidé à l'audit du %s" % le}]}
                abandon = {"label": "Abandonner", "operations": [
                    {"op": "drop", "id": i, "reason": "abandonnée à l'audit du %s" % le}]}
                retard = _jours(c["due"], jour) if c.get("due") else 0
                if p:
                    options = [faite, dater, pause, abandon]
                elif retard is not None and retard > RETARD_PAUSE:
                    options = [pause, dater, faite, abandon]
                else:
                    options = [dater, faite, pause, abandon]
                if c.get("qui") and c.get("branche"):
                    options = [o for o in options if o is dater or o is faite]
            if kind == "late":
                texte = "%s est en retard depuis le %s : que fait-on ?" % (nom, _jj_mm(c["due"]))
            else:
                texte = "%s n'a pas d'échéance : que fait-on ?" % nom
            poser(t, kind, texte, options)

    questions.sort(key=lambda q: (0 if q["priority"] == "oui" else 1, int(q["task"]) if q["task"].isdigit() else 0))
    return questions


# ---------------------------------------------------------------- #159 : les questions en attente


def _lire_questions(rdir):
    texte = _lire_fichier(os.path.join(rdir, FICHIER_QUESTIONS))
    if texte is None:
        return []
    try:
        data = json.loads(texte)
        questions = data["questions"]
        assert isinstance(questions, list)
    except (ValueError, KeyError, TypeError, AssertionError):
        raise Erreur("%s illisible : un objet {\"version\": 1, \"questions\": [...]} attendu" % FICHIER_QUESTIONS)
    return questions


def _verifier_question(q):
    if not isinstance(q, dict):
        raise Erreur("question en attente : un objet, pas %r" % (q,))
    for k in ("key", "kind", "question"):
        if not isinstance(q.get(k), str) or not q[k].strip():
            raise Erreur("question en attente : %s manque (%r)" % (k, q.get("key")))
    options = q.get("options")
    if not isinstance(options, list) or not options:
        raise Erreur("question %s : options doit être une liste non vide" % q["key"])
    for o in options:
        if not isinstance(o, dict) or not isinstance(o.get("label"), str) or not (
                isinstance(o.get("operations"), list) or isinstance(o.get("proposals"), dict)):
            raise Erreur("question %s : chaque option a un label et des operations (ou des proposals)" % q["key"])


def _en_attente(questions, taches):
    """(questions encore valables, clés retirées) : une question dont la tâche n'est plus ouverte part."""
    ouvertes = {t["id"] for t in taches}
    gardees = [q for q in questions if not q.get("task") or str(q["task"]) in ouvertes]
    return gardees, [q["key"] for q in questions if q not in gardees]


def compter(questions):
    compte = {"total": len(questions), "prioritaires": 0, "sans priorité": 0}
    for q in questions:
        # Une question gardée d'avant #300 peut porter « 1 » : prioritaire, comme sa ligne.
        compte["prioritaires" if q.get("priority") in ("oui", "1") else "sans priorité"] += 1
    parts = ["%s : %d" % (k, n) for k, n in compte.items() if k != "total" and n]
    resume = "Questions en attente : %d" % compte["total"] + (" (%s)" % ", ".join(parts) if parts else "")
    return compte, resume


def attente(dossier, ajouter=None, resoudre=(), jour=None, perso="~/.claude/roadmap-perso.json"):
    """Lit, complète (`ajouter` : un fichier JSON, liste de questions ; même `key` : la dernière gagne)
    et résout (`resoudre` : des clés) les questions en attente de ROADMAP-questions.json ; retire
    celles dont la tâche n'est plus ouverte. Rend les questions, leur compte par priorité, le résumé.
    Sans ajout ni résolution, il ne fait que lire : hors de main aussi, et rien ne s'écrit (RM-412, lot E)."""
    lecture = not ajouter and not resoudre
    dossier, rdir, mode = situer(dossier, lecture=lecture)
    texte_o = _lire_fichier(os.path.join(rdir, FICHIER_OUVERT)) or ""
    taches = [{"id": im.champ(t, "id")} for t in im.lire_checklist(texte_o)[0] if not t["fait"]]
    avant = _lire_questions(rdir)
    questions = list(avant)
    if ajouter:
        try:
            with open(ajouter, encoding="utf-8") as f:
                nouvelles = json.load(f)
        except (OSError, ValueError) as e:
            raise Erreur("questions illisibles (%s) : %s" % (ajouter, e))
        if isinstance(nouvelles, dict):
            nouvelles = nouvelles.get("questions")
        if not isinstance(nouvelles, list):
            raise Erreur("questions : une liste attendue (%s)" % ajouter)
        for q in nouvelles:
            _verifier_question(q)
        cles = {q["key"] for q in nouvelles}
        questions = [q for q in questions if q.get("key") not in cles] + nouvelles
    connues = {q.get("key") for q in questions}
    for k in resoudre:
        if k not in connues:
            raise Erreur("question %s inconnue de %s" % (k, FICHIER_QUESTIONS))
    questions = [q for q in questions if q.get("key") not in set(resoudre)]
    questions, retirees = _en_attente(questions, taches)
    chemin = os.path.join(rdir, FICHIER_QUESTIONS)
    if questions != avant and not lecture:
        texte = json.dumps({"version": 1, "questions": questions}, ensure_ascii=False, indent=2) + "\n"
        im._ecrire_tout({chemin: texte})
    compte, resume = compter(questions)
    res = {"chemin": chemin, "questions": questions, "retirees": retirees, "compte": compte, "resume": resume}
    branche = hors_main(dossier) if mode == "code" else None
    if branche:
        res["lu_sur"] = branche
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return res


# ---------------------------------------------------------------- appliquer

# L'ordre des champs d'une ligne écrite par l'audit : celui de la grammaire, puis les autres.
ORDRE = ["id", "nom", "ouvert", "due", "resp", "parent", "après", "attend", "relance", "prio"]
# Ce qu'une proposition ne pose jamais dans `champs` : le numéro, la session, la clôture, et les
# liens que l'audit écrit lui-même (`parent:` par découpage ou regroupement, `après:` par `apres`).
CHAMPS_INTERDITS = {"id", "qui", "branche", "verrou", "fait", "parent", "après"}
# #747 : les clés que check.mjs et le panneau admettent aussi (lieu #408, skill, vérifié et essai #634) ;
# tools/test_check.py compare les trois listes.
CLES_PANNEAU = set(im.CLES_GRAMMAIRE) | {"tous", "relance", "lieu", "skill", "vérifié", "essai"}
SKILL = re.compile(r"^[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)?$")
# Le nom court choisi à la main (#235) : 40 caractères au plus, comme le contrôle du panneau.
NON_HERITES = {"id", "ouvert", "parent", "après", "qui", "branche", "verrou", "fait", "ref"}
# Les clés permises dans proposals.json, par niveau : une faute de frappe perdrait un choix validé.
# Le contrat est en anglais, comme la skill (#159) ; le code garde le vocabulaire de l'audit.
SCHEMA = {
    "": {"survey", "splits", "groups", "merges", "closures", "after", "values", "inherit", "lots", "unlots",
         "states"},
    "splits": {"id", "parent", "parent_fragments", "children"},
    "splits.parent": {"label", "note", "fields"},
    "splits.children": {"key", "label", "note", "fragments", "fields", "resume", "notes"},
    "groups": {"parent", "children", "state"},
    "states": {"id", "text"},
    "groups.parent": {"key", "label", "note", "axis", "fields", "resume", "notes"},
    "merges": {"keep", "drop", "label", "reason"},
    "closures": {"id"},
    "after": {"id", "after", "drop"},
    "values": {"id", "field", "value"},
    # #792 : des lignes deviennent les lots d'une task ; un lot redevient une task.
    "lots": {"task", "fiche", "lots"},
    "lots.task": {"key", "label", "note", "axis", "fields", "resume", "notes"},
    "lots.lots": {"id", "name", "done_when"},
    "unlots": {"task", "letter", "key", "label", "note", "fields", "resume", "notes"},
}
VALEURS_PERMISES = ("due", "resp", "relance", "attend", "prio", "ouvert", "parent")


def attente_en_phrase(valeur):
    """RM-872 : une attente écrite en phrase, « : » hors parenthèses et hors d'un `id:12`, ou un nom de plus de 40
    caractères ; la même règle que check.mjs et `attendPhrase` de hooks/lecture.ts."""
    qui = re.sub(r"\s*\([^)]*\)?", "", valeur)
    return ":" in re.sub(r"\bid:(?=(?:[A-Z]{2,4}-)?\d)", "", qui) or any(len(n.strip()) > 40 for n in qui.split(","))


class _Tache:
    """Une tâche de ROADMAP.md en cours de préparation : ses champs dans l'ordre, et si elle change."""

    def __init__(self, t=None, **kw):
        t = t or {}
        self.id = im.champ(t, "id") if t else kw.get("id")
        # #813 : au-dedans, `id:`, `parent:` et `après:` sont des numéros ; `rendre` les écrit préfixés.
        self.id_prefixe = bool(t) and bool(re.match(r"^[A-Z]{2,4}-", dict(t.get("champs", [])).get("id") or ""))
        self.fait = t.get("fait", False)
        self.libelle = t.get("libelle", kw.get("libelle", ""))
        self.origine = self.libelle
        self.note = t.get("note", kw.get("note", ""))
        self.axe = t.get("axe", kw.get("axe", ""))
        self.champs = [(k, _normaliser(k, v)) for k, v in t.get("champs", kw.get("champs", []))]
        self.ligne = t.get("ligne")
        self.ancre = None  # pour une tâche créée : la ligne sous laquelle elle s'écrit
        self.brut = t.get("brut")
        self.touche = not t
        self.origine_neuve = not t

    def get(self, k):
        return next((v for c, v in self.champs if c == k), None)

    def set(self, k, v):
        v = _normaliser(k, v)
        if k in ("parent", "après") and v:
            avant = (self.get(k) or "").split(",")
            for x in v.split(","):
                ref = ref_tache(x)
                if ref and ref[0] and ref[0] != PREFIXE_COURANT and x not in avant:
                    raise Erreur("%s : %s est une task d'un autre projet (préfixe %s, ce projet : %s) : un lien "
                                 "ne va jamais d'un projet à l'autre" % (k, x, ref[0], PREFIXE_COURANT or "aucun"))
        self.touche = True
        for n, (c, _) in enumerate(self.champs):
            if c == k:
                self.champs[n] = (k, v)
                return
        # Le nom court (#235) se place juste après id:.
        if k == "nom" and self.champs and self.champs[0][0] == "id":
            self.champs.insert(1, (k, v))
            return
        self.champs.append((k, v))

    def texte(self):
        """Le libellé, la note et les valeurs des champs : ce où un mot peut se retrouver."""
        return " ".join([self.libelle, self.note] + [v for _, v in self.champs if v])

    def rendre(self):
        if not self.touche:
            return self.brut
        retrait = self.brut[:len(self.brut) - len(self.brut.lstrip())] if self.brut else ""
        return retrait + im.rendre_ligne(self.fait, self.libelle, self.axe, self.champs_ecrits(), self.note)

    def champs_ecrits(self):
        """Les champs tels qu'ils s'écrivent (#813) : avec un préfixe de projet, `id:` d'une ligne neuve (ou déjà
        préfixée), `parent:` et `après:` portent `RM-815` ; une ligne ancienne garde son `id:` nu."""
        return ecrire_champs(self.champs, self.origine_neuve or self.id_prefixe)


def ecrire_champs(champs, avec_id=True, prefixe=None):
    """Les champs (id, parent, après en numéros) écrits avec le préfixe du projet ; `avec_id` faux laisse `id:` nu."""
    prefixe = prefixe or PREFIXE_COURANT
    if not prefixe:
        return list(champs)

    def un(x):
        x = x.strip()
        return valeur_id(x, prefixe) if x.isdigit() else x
    sortie = []
    for k, v in champs:
        if v is not None and k == "id" and avec_id and v.isdigit():
            v = valeur_id(v, prefixe)
        elif v is not None and k == "parent":
            v = un(v)
        elif v is not None and k == "après":
            v = ",".join(un(x) for x in v.split(","))
        sortie.append((k, v))
    return sortie


def _propre(v):
    return im.valeur_propre(str(v)) if v is not None else ""


def _ordonnes(champs):
    """Les champs dans l'ordre de la grammaire, puis ceux qui n'y sont pas, dans l'ordre donné."""
    connus = [(k, champs[k]) for k in ORDRE if k in champs]
    return connus + [(k, v) for k, v in champs.items() if k not in ORDRE]


def _charger_props(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            props = json.load(f)
        with open(props["survey"], encoding="utf-8") as f:
            return props, json.load(f)
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise Erreur("propositions ou relevé illisibles (%s) : %s" % (chemin, e))


def _bornes_lots(lignes):
    """(début, fin) de la section « Lots » d'une fiche en lignes (le titre, puis le titre suivant ou la fin), None
    sans section. Même découpe que `_lots_de_fiche`."""
    debut = next((i for i, l in enumerate(lignes) if _TITRE_LOTS.match(l)), None)
    if debut is None:
        return None
    fin = next((i for i in range(debut + 1, len(lignes))
                if _TITRE_MD.match(lignes[i]) and not _TITRE_LOTS.match(lignes[i])), len(lignes))
    return debut, fin


# Le titre court tiré d'un libellé (#288) : ses premiers mots, comme `fallbackTitle` du panneau.
NOM_MOTS = 5


def titre_court(libelle):
    """Le titre court proposé à une mère : ses cinq premiers mots, coupés au mot sous 40 caractères."""
    mots, sortie = libelle.replace("`", "").split()[:NOM_MOTS], []
    for m in mots:
        if len(" ".join(sortie + [m])) > NOM_MAX:
            break
        sortie.append(m)
    return " ".join(sortie) or libelle[:NOM_MAX]


DOSSIER_FICHES = "fiches"
_TITRE_FICHE = re.compile(r"^##\s+(.+?)\s*$")


def chemin_fiche(dossier_roadmap, ident):
    """La fiche d'une task (#790) : `fiches/<id>.md`, à côté de la roadmap."""
    return os.path.join(dossier_roadmap, DOSSIER_FICHES, "%s.md" % _ref_locale(ident))


def _sections_fiche(texte):
    """L'en-tête et les sections `## Titre` d'une fiche, dans l'ordre : [(titre ou None, lignes)]."""
    sections = [(None, [])]
    for ligne in (texte or "").split("\n"):
        m = _TITRE_FICHE.match(ligne)
        if m:
            sections.append((m.group(1), []))
        else:
            sections[-1][1].append(ligne)
    return sections


def lire_fiche(texte):
    """Le résumé et les notes d'une fiche (#790) : le texte sous « ## Résumé » et sous « ## Notes », vides sinon."""
    lu = {"resume": "", "notes": ""}
    for titre, lignes in _sections_fiche(texte):
        cle = {"résumé": "resume", "notes": "notes"}.get((titre or "").lower())
        if cle and not lu[cle]:
            lu[cle] = "\n".join(lignes).strip()
    return lu


def texte_fiche(ident, nom, resume, notes="", ancien=None):
    """Le texte d'une fiche (#790) : son titre, « ## Résumé », puis « ## Notes » s'il y en a ; les autres sections
    d'une fiche déjà écrite (`ancien`) sont gardées telles quelles, après."""
    blocs = ["# %s · %s" % (etiquette(_ref_locale(ident), PREFIXE_COURANT), nom), "## Résumé\n\n" + resume.strip()]
    if notes and notes.strip():
        blocs.append("## Notes\n\n" + notes.strip())
    for titre, lignes in _sections_fiche(ancien)[1:]:
        if titre.lower() not in ("résumé", "notes"):
            blocs.append(("## %s\n%s" % (titre, "\n".join(lignes))).rstrip())
    return "\n\n".join(blocs) + "\n"


_LOT_SORTI = re.compile(r"^\s*[-*]\s+Lot\s+([A-Z])\s+sorti\b")


def _lettres_prises(texte):
    """Les lettres déjà prises dans la section « Lots » d'une fiche : un lot, ou un lot « sorti en task »."""
    lignes = (texte or "").split("\n")
    b = _bornes_lots(lignes)
    if b is None:
        return []
    prises = []
    for l in lignes[b[0] + 1:b[1]]:
        m = _LIGNE_LOT.match(l) or _LOT_SORTI.match(l)
        if m:
            prises.append(m.group(2) if _LIGNE_LOT.match(l) else m.group(1))
    return prises


def _inserer_lots(texte, titre, lignes):
    """La fiche avec ses nouvelles lignes de lot : créée (titre, section), section ajoutée à la fin, ou lignes
    insérées après le dernier lot de la section."""
    if texte is None:
        return "# %s\n\n## Lots\n\n%s\n" % (titre, "\n".join(lignes))
    morceaux = texte.split("\n")
    b = _bornes_lots(morceaux)
    if b is None:
        return texte.rstrip("\n") + "\n\n## Lots\n\n" + "\n".join(lignes) + "\n"
    derniere = max([i for i in range(b[0] + 1, b[1]) if _LIGNE_LOT.match(morceaux[i]) or _LOT_SORTI.match(morceaux[i])],
                   default=None)
    if derniere is None:
        return "\n".join(morceaux[:b[0] + 1] + [""] + lignes + morceaux[b[0] + 1:])
    return "\n".join(morceaux[:derniere + 1] + lignes + morceaux[derniere + 1:])


# Qui attend un lot versé (RM-412, lot I), en fin de son nom : le panneau et les skills le montrent sans rien relire.
_ATTEND_LOT = re.compile(r"\s*\(attend ([^()]+)\)$")


def attente_du_lot(nom):
    """(nom sans sa marque, qui le lot attend ou None) : « Socle (attend Linda) » → (« Socle », « Linda »)."""
    m = _ATTEND_LOT.search(nom)
    return (nom[:m.start()], m.group(1).strip()) if m else (nom, None)


def sans_a_toi(texte, lettre, seulement=None):
    """La fiche sans les lignes « À toi » du lot `lettre` ; `seulement` : celles qui portent ce texte exact, donc
    jamais un geste écrit à la main, qui peut rester dû une fois le lot coché."""
    morceaux = texte.split("\n")
    b = _bornes_lots(morceaux)
    if b is None:
        return texte
    def part(i):
        m = _LIGNE_A_TOI.match(morceaux[i]) if b[0] < i < b[1] else None
        return bool(m) and m.group(1) == lettre and seulement in (None, m.group(2))
    return "\n".join(l for i, l in enumerate(morceaux) if not part(i))


def _ajouter_gestes(texte, gestes):
    """La fiche avec ces lignes « À toi » après celles qu'elle a déjà : le panneau montre la première, qui reste la
    même ; sans aucune, après le dernier lot, une ligne vide avant."""
    morceaux = texte.split("\n")
    b = _bornes_lots(morceaux)
    dedans = range(b[0] + 1, b[1])
    deja = [i for i in dedans if _LIGNE_A_TOI.match(morceaux[i])]
    if deja:
        return "\n".join(morceaux[:deja[-1] + 1] + gestes + morceaux[deja[-1] + 1:])
    n = max(i for i in dedans if _LIGNE_LOT.match(morceaux[i]))
    return "\n".join(morceaux[:n + 1] + [""] + gestes + morceaux[n + 1:])


def _remplacer_lot(texte, lettre, ligne):
    """La fiche dont la ligne du lot `lettre` (section « Lots ») devient `ligne`."""
    morceaux = texte.split("\n")
    b = _bornes_lots(morceaux)
    for i in range(b[0] + 1, b[1]):
        m = _LIGNE_LOT.match(morceaux[i])
        if m and m.group(2) == lettre:
            morceaux[i] = ligne
            break
    return "\n".join(morceaux)


class _Preparation:
    def __init__(self, releve, props):
        self.r, self.p = releve, props
        # RM-833 : dans un projet sans code, une task garde son axe sous un thème d'un autre axe.
        self.axes_libres = releve.get("mode") == "projet"
        self.maintenant = None
        self.etats_poses = set()
        self.rdir = os.path.dirname(releve["roadmap"])
        self.prefixe = PREFIXE_COURANT if releve.get("dossier") is None else fixer_prefixe(releve["dossier"])
        self.jour = releve["jour"]
        self.requis = releve.get("requis") or []
        self.me = releve.get("me") or []
        self.heritage = [k for k in props.get("inherit", releve.get("heritage") or []) if k not in NON_HERITES]
        self.declarees = set(releve.get("cles") or [])
        self.gardes = set()
        # #284 : les tâches dont l'audit change `parent:` ou `après:`, pour le contrôle des fratries.
        self.liens = set()
        self.texte_o = _lire_fichier(releve["roadmap"]) or ""
        self.texte_f = _lire_fichier(releve["fait"])
        self.lignes = self.texte_o.split("\n")
        self.taches = {}
        for t in im.lire_checklist(self.texte_o)[0]:
            if not t["fait"]:
                self.taches[im.champ(t, "id")] = _Tache(t)
        self.par_ligne = {t.ligne: t for t in self.taches.values()}
        self.apres_ligne = {}  # numéro de ligne → tâches nouvelles écrites dessous
        self.avant_ligne = {}  # numéro de ligne → mères nouvelles écrites dessus
        self.vers_fait, self.bilans, self.decoupees = [], [], set()
        ids = [int(im.champ(t, "id")) for texte in (self.texte_o, self.texte_f or "")
               for t in im.lire_checklist(texte)[0] if (im.champ(t, "id") or "").isdigit()]
        self.prochain = max(ids or [0]) + 1
        self.ids_fait = {im.champ(t, "id") for t in im.lire_checklist(self.texte_f or "")[0]} | \
            {im.champ(t, "id") for t in im.lire_checklist(self.texte_o)[0] if t["fait"]}
        self.cles = {}
        self.fiches_audit = {}  # #792 : chemin absolu d'une fiche -> son texte préparé (lots, unlots)
        self._closes_lues = None
        self.taches_a_lots = []
        self.bilan = {"decoupages": 0, "enfants": 0, "fragments": {"verifies": 0, "total": 0},
                      "regroupements": 0, "nouvelles_meres": 0, "fusions": 0, "fermetures": 0, "apres": 0, "valeurs": 0,
                      "taches_a_lots": 0, "taches_a_lots_neuves": 0, "lots_verses": 0, "lots_coches": 0,
                      "lots_sortis": 0, "fiches": [],
                      "ids_crees": [], "non_repris": {}}
        self.themes_avant = self._taches_des_themes()

    # -- aides

    def champ_propose(self, k, v, quoi, interdits=CHAMPS_INTERDITS):
        """Une valeur proposée, contrôlée comme le panneau la contrôlerait ; `Erreur` sinon."""
        val = _propre(v)
        if k == "état":
            raise Erreur("%s : état: ne se pose pas en champ : states (audit) ou l'op state (tasks)" % quoi)
        if k in interdits:
            raise Erreur("%s : le champ %s ne se pose pas par l'audit" % (quoi, k))
        if k not in CLES_PANNEAU and k not in self.declarees:
            raise Erreur("%s : clé inconnue %s (ni de la grammaire, ni déclarée dans roadmap.json)" % (quoi, k))
        if k in ("due", "relance", "ouvert"):
            try:
                datetime.date.fromisoformat(val)
                assert im.DATE.match(val)
            except (ValueError, AssertionError):
                raise Erreur("%s : date invalide %s:%r (AAAA-MM-JJ)" % (quoi, k, val))
        if k == "nom" and len(val) > NOM_MAX:
            raise Erreur("%s : nom:%s dépasse %d caractères (un nom court, clair)" % (quoi, val, NOM_MAX))
        if k == "attend" and attente_en_phrase(val):
            raise Erreur("%s : attend: un nom, ou plusieurs séparés par des virgules, sa précision entre parenthèses ; "
                         "la consigne va dans la fiche (« %s »)" % (quoi, val[:50]))
        if k == "prio" and val != "oui":
            raise Erreur("%s : prio vaut oui, pas %r (une tâche prioritaire, #300)" % (quoi, val))
        if k == "optim" and val != "oui":
            raise Erreur("%s : optim vaut oui, pas %r (une tâche d'optimisation, #739)" % (quoi, val))
        if k == "lots":
            m = re.fullmatch(r"(\d+)/(\d+)", val)
            if not m or int(m.group(2)) < 1 or int(m.group(1)) > int(m.group(2)):
                raise Erreur("%s : lots:%s : <faits>/<total> attendu, faits au plus total (#774)" % (quoi, val))
        # #747 : les mêmes contrôles que check.mjs.
        if k == "lieu" and val != "cloud":
            raise Erreur("%s : lieu vaut cloud, pas %r (une tâche en session cloud, #408)" % (quoi, val))
        if k == "skill" and not SKILL.match(val):
            raise Erreur("%s : skill:%s, un nom de skill attendu (nom ou plugin:nom)" % (quoi, val))
        if k == "vérifié" and val != "non":
            if not im.DATE.match(val):
                raise Erreur("%s : vérifié vaut non ou une date AAAA-MM-JJ, pas %r (#634)" % (quoi, val))
            if val > self.jour:
                raise Erreur("%s : vérifié:%s, date dans le futur (aujourd'hui : %s)" % (quoi, val, self.jour))
        if not val:
            raise Erreur("%s : valeur vide pour %s" % (quoi, k))
        return val

    def champs_proposes(self, champs, quoi):
        return {k: self.champ_propose(k, v, quoi) for k, v in (champs or {}).items()}

    def tache(self, ref, quoi):
        ref = str(ref)
        if ref not in self.cles:
            r = ref_tache(ref)
            if r and r[0] and r[0] != PREFIXE_COURANT:
                raise Erreur("%s : %s est une task d'un autre projet (préfixe %s, ce projet : %s) : un lien ne va "
                             "jamais d'un projet à l'autre" % (quoi, ref, r[0], PREFIXE_COURANT or "aucun"))
            ref = _ref_locale(ref)
        t = self.cles.get(ref) or self.taches.get(ref)
        if t is None:
            raise Erreur("%s : tâche %s inconnue dans ROADMAP.md (ouverte)" % (quoi, nom_tache(ref)))
        if getattr(t, "retiree", False):
            raise Erreur("%s : %s est déjà fusionnée ou fermée par cet audit : vise la tâche gardée" % (quoi, nom_tache(t.id)))
        return t

    def libre(self, t, quoi):
        if t.get("qui") and t.get("branche"):
            raise Erreur("%s : %s est prise par une session (qui:%s) : on n'y touche pas" % (quoi, nom_tache(t.id), t.get("qui")))

    def numero(self, cle):
        if not cle or cle in self.cles or cle.isdigit():
            raise Erreur("clé de tâche nouvelle absente, en double ou numérique : %r" % cle)
        i = str(self.prochain)
        self.prochain += 1
        self.bilan["ids_crees"].append(i)
        return i

    def poser_qui(self, champs, qui, quoi):
        """`qui:` d'une ligne neuve (#255, #346) : la personne (`me`), donnée ou posée quand le projet l'exige ;
        une ligne neuve n'est jamais prise, `qui:<branche>` avec `branche:` se pose à la prise."""
        if qui is not None:
            val = _propre(qui)
            if val not in self.me:
                raise Erreur("%s : qui ne vaut que la personne (%s) sur une ligne neuve ; une session prend sa ligne "
                             "à la main, qui:<branche> et branche:<branche>" % (quoi, ", ".join(self.me) or "aucune déclarée"))
            champs["qui"] = val
        elif "qui" in self.requis:
            if not self.me:
                raise Erreur("%s : champ exigé qui sans valeur : déclare la personne (me) dans .claude/roadmap.json"
                             % quoi)
            champs["qui"] = self.me[0]

    def completer(self, champs, mere, quoi, sauf=()):
        """Les champs exigés qui manquent, pris à la mère (`après:` à `-`) ; refus s'il en manque encore.
        `sauf` : ceux que la ligne n'exige pas (une mère est datée par ses enfants, #125)."""
        for k in self.requis:
            if k in champs or k == "id" or k in sauf:
                continue
            v = "-" if k == "après" else (mere.get(k) if mere else None)
            if not v:
                raise Erreur("%s : champ exigé %s sans valeur (ni proposée ni à hériter)" % (quoi, k))
            champs[k] = v

    def poser_resume(self, t, op, quoi, exige):
        """#790 : écrit `fiches/<id>.md` avec le résumé (et les notes) de l'opération ; `exige` : un ajout sans
        résumé est refusé dès que le projet tient ses fiches (le dossier `fiches/` existe à côté de la roadmap)."""
        resume, notes = op.get("resume"), op.get("notes")
        for cle, v in (("resume", resume), ("notes", notes)):
            if v is not None and not isinstance(v, str):
                raise Erreur("%s : %s est un texte" % (quoi, cle))
        chemin = chemin_fiche(self.rdir, t.id)
        if resume is None and notes is None:
            if exige and os.path.isdir(os.path.dirname(chemin)):
                raise Erreur("%s : resume manque : deux ou trois phrases simples qui disent ce qu'on veut faire et "
                             "pourquoi, pour quelqu'un qui débarque (#790)" % quoi)
            return
        ancien = self.fiches_audit.get(chemin)
        if ancien is None and os.path.isfile(chemin):
            ancien = _lire_fichier(chemin)
        lu = lire_fiche(ancien)
        resume = lu["resume"] if resume is None else resume
        if not resume.strip():
            raise Erreur("%s : resume est vide : deux ou trois phrases simples (#790)" % quoi)
        nom = _propre(t.get("nom")) or titre_court(t.libelle)
        self.fiches_audit[chemin] = texte_fiche(t.id, nom, resume, lu["notes"] if notes is None else notes, ancien)

    # -- opérations

    def deux_niveaux(self, mere, quoi):
        """#125 : deux niveaux au plus ; une tâche qui a déjà un parent ne reçoit pas d'enfants."""
        p = (mere.get("parent") or "-").lstrip("#")
        if p != "-":
            raise Erreur("%s : %s est déjà rangée sous %s, ses tasks feraient un troisième niveau "
                         "(deux niveaux au plus : propose-les à côté d'elle, sous %s)" % (quoi, nom_tache(mere.id), nom_tache(p), nom_tache(p)))

    def decouper(self, d):
        mere = self.tache(d.get("id"), "découpage")
        quoi = "découpage de %s" % nom_tache(mere.id)
        self.libre(mere, quoi)
        self.deux_niveaux(mere, quoi)
        frags = fragments(mere.libelle)
        avant_mere = mere.libelle + " " + mere.note
        m = d.get("parent") or {}
        if m.get("label"):
            mere.libelle = _propre(m["label"])
            mere.touche = True
        if "note" in m and m["note"] is not None:
            mere.note = _propre(m["note"])
            mere.touche = True
        for k, v in self.champs_proposes(m.get("fields"), quoi).items():
            mere.set(k, v)
        cibles = {}
        for n in d.get("parent_fragments") or []:
            cibles.setdefault(n, []).append(mere)
        enfants = []
        for e in d.get("children") or []:
            champs = self.champs_proposes(e.get("fields"), quoi)
            champs.update({"ouvert": mere.get("ouvert") or self.jour, "parent": mere.id})
            for k in self.heritage:
                if k not in champs and mere.get(k):
                    champs[k] = mere.get(k)
            self.completer(champs, mere, quoi)
            champs["id"] = self.numero(e.get("key"))
            enfant = _Tache(id=champs["id"], libelle=_propre(e.get("label")), note=_propre(e.get("note")),
                            axe=mere.axe, champs=_ordonnes(champs))
            enfant.ancre = mere.ligne
            self.cles[e["key"]] = enfant
            self.poser_resume(enfant, e, quoi, exige=True)
            enfants.append(enfant)
            for n in e.get("fragments") or []:
                cibles.setdefault(n, []).append(enfant)
        for n in cibles:
            if not isinstance(n, int) or not 0 <= n < len(frags):
                raise Erreur("%s : fragment %r inexistant (%d fragments)" % (quoi, n, len(frags)))
        for n, frag in enumerate(frags):
            if n not in cibles:
                raise Erreur("%s : fragment %d sans cible : « %s »" % (quoi, n, frag[:80]))
            if len(cibles[n]) > 1:
                raise Erreur("%s : fragment %d attribué deux fois : « %s »" % (quoi, n, frag[:80]))
            manque = mots(frag) - mots(cibles[n][0].texte()) - mots(mere.texte())
            if manque:
                raise Erreur("%s : fragment %d, mot perdu « %s » : « %s »" % (quoi, n, sorted(manque)[0], frag[:80]))
        manque = mots(avant_mere) - mots(" ".join([mere.texte()] + [e.texte() for e in enfants]))
        if manque:
            raise Erreur("%s : mot perdu « %s » du libellé ou de la note d'origine" % (quoi, sorted(manque)[0]))
        self.apres_ligne.setdefault(mere.ligne, []).extend(enfants)
        self.liens.update(e.id for e in enfants)
        self.decoupees.add(mere.id)
        self.bilan["decoupages"] += 1
        self.bilan["enfants"] += len(enfants)
        self.bilan["fragments"]["verifies"] += len(frags)
        self.bilan["fragments"]["total"] += len(frags)

    def regrouper(self, g):
        m = g.get("parent")
        if isinstance(m, dict):
            quoi = "regroupement sous « %s »" % (m.get("label") or "")[:40]
            enfants = [self.tache(e, quoi) for e in g.get("children") or []]
            if not enfants:
                raise Erreur("%s : aucune task" % quoi)
            # #284 : sans axe donné, la mère nouvelle prend celui de ses enfants (axes libres : le plus fréquent).
            axes = [e.axe for e in enfants if e.axe]
            if not self.axes_libres and not _propre(m.get("axis")) and len(set(axes)) > 1:
                raise Erreur("%s : tasks sur deux axes (%s) : donne l'axe du thème (axis), "
                             "ou regroupe-les à part" % (quoi, ", ".join(sorted(set(axes)))))
            brut = dict(m.get("fields") or {})
            qui = brut.pop("qui", None)
            champs = self.champs_proposes(brut, quoi)
            champs.setdefault("ouvert", self.jour)
            for k in ("parent", "après"):
                if k in self.requis:
                    champs.setdefault(k, "-")
            # #346 : `qui:` la personne, et pas de due: exigée d'une mère, datée par ses enfants (#125).
            self.poser_qui(champs, qui, quoi)
            self.completer(champs, None, quoi, sauf=("due",))
            champs["id"] = self.numero(m.get("key"))
            mere = _Tache(id=champs["id"], libelle=_propre(m.get("label")), note=_propre(m.get("note")),
                          axe=_propre(m.get("axis")) or axe_du_theme(axes) or "dossier", champs=_ordonnes(champs))
            self.cles[m["key"]] = mere
            self.poser_resume(mere, m, quoi, exige=True)
            ancre = min(t.ligne or t.ancre for t in enfants)
            self.avant_ligne.setdefault(ancre, []).append(mere)
            self.bilan["nouvelles_meres"] += 1
        else:
            mere = self.tache(m, "regroupement")
            enfants = [self.tache(e, "regroupement sous %s" % nom_tache(mere.id)) for e in g.get("children") or []]
            # Son parent parmi les enfants regroupés : une boucle, que la relecture nomme.
            if (mere.get("parent") or "-").lstrip("#") not in [e.id for e in enfants]:
                self.deux_niveaux(mere, "regroupement sous %s" % nom_tache(mere.id))
        for e in enfants:
            if e is mere:
                raise Erreur("regroupement : %s ne peut pas être son propre thème" % nom_tache(e.id))
            if not self.axes_libres and e.axe and mere.axe and e.axe != mere.axe:
                raise Erreur("regroupement sous %s : %s est sur l'axe %s, son thème %s sur %s : une task prend "
                             "l'axe de son thème (regroupe-le ailleurs, ou change son axe d'abord)"
                             % (nom_tache(mere.id), nom_tache(e.id), e.axe, nom_tache(mere.id), mere.axe))
            e.set("parent", mere.id)
            self.liens.add(e.id)
        self.bilan["regroupements"] += 1
        return mere

    # -- la phrase d'état (RM-833)

    def _taches_des_themes(self):
        """{numéro du thème: {numéro: ce que dit sa task ouverte}}, pour comparer avant et après."""
        themes = {}
        for t in self.ouvertes():
            p = _num(t.get("parent"))
            if p:
                themes.setdefault(p, {})[t.id] = (t.libelle, t.note, t.axe, tuple(t.champs))
        return themes

    def poser_etat(self, t, texte, quoi):
        """Écrit `état:` sur le thème `t`, daté du moment de l'écriture."""
        if not self.axes_libres:
            raise Erreur("%s : la phrase d'état ne s'écrit que dans un projet sans code" % quoi)
        if texte is not None and not isinstance(texte, str):
            raise Erreur("%s : la phrase d'état est un texte" % quoi)
        phrase = _propre(texte or "")
        if not phrase:
            raise Erreur("%s : phrase d'état vide" % quoi)
        if len(phrase) > ETAT_MAX:
            raise Erreur("%s : phrase d'état de %d caractères (%d au plus)" % (quoi, len(phrase), ETAT_MAX))
        if _numeros_cites(PREFIXE_COURANT).search(phrase):
            raise Erreur("%s : la phrase d'état ne cite aucun numéro de task (« %s »)" % (quoi, phrase[:60]))
        if not any(e is not t and _num(e.get("parent")) == t.id for e in self.ouvertes()):
            raise Erreur("%s : %s n'a aucune task ouverte rangée sous elle : pas de sujet à dire" % (quoi, nom_tache(t.id)))
        moment = (self.maintenant.strftime("%Y-%m-%d %H:%M") if self.maintenant
                  else "%s %s" % (self.jour, datetime.datetime.now().strftime("%H:%M")))
        t.set("état", "%s %s" % (moment, phrase))
        self.etats_poses.add(t.id)

    def retirer_etats(self):
        """Un thème dont les tasks changent sans phrase neuve perd `état:`, jamais une phrase fausse. Rend les
        sujets à phrase manquante [{"id", "nom"}] : ouverts, avec une task ouverte, dans un projet sans code."""
        apres = self._taches_des_themes()
        par_id = {t.id: t for t in self.ouvertes()}
        manquants = []
        for i in sorted(set(self.themes_avant) | set(apres), key=lambda i: (len(i), i)):
            theme = par_id.get(i)
            if theme is None or i in self.etats_poses or self.themes_avant.get(i) == apres.get(i):
                continue
            if theme.get("état") is not None:
                theme.champs = [(k, v) for k, v in theme.champs if k != "état"]
                theme.touche = True
            if self.axes_libres and apres.get(i):
                manquants.append({"id": i, "nom": _nom_court({"champs": dict(theme.champs), "libelle": theme.libelle})})
        return manquants

    def _clore(self, t, suffixe, souci):
        t.retiree = True
        champs = [(k, v) for k, v in t.champs if k not in ("fait", "état")] + [("fait", self.jour)]
        libelle = t.libelle + suffixe
        self.vers_fait.append(im.rendre_ligne(True, libelle, t.axe, ecrire_champs(champs, t.origine_neuve or t.id_prefixe), t.note))
        self.bilans.append([self.jour, t.id, t.libelle, souci, "", "", "", ""])

    def fusionner(self, f):
        if str(f.get("drop")) in self.cles:
            raise Erreur("fusion : %s est créée par cet audit, elle ne se fusionne pas" % nom_tache(f.get("drop")))
        part = self.tache(f.get("drop"), "fusion")
        garde = self.tache(f.get("keep"), "fusion de %s" % nom_tache(part.id))
        quoi = "fusion de %s dans %s" % (nom_tache(part.id), nom_tache(garde.id))
        if part is garde:
            raise Erreur("%s : une tâche ne se fusionne pas dans elle-même" % quoi)
        if part.id in self.decoupees:
            raise Erreur("%s : %s est déjà découpée" % (quoi, nom_tache(part.id)))
        self.libre(part, quoi)
        raison = _propre(f.get("reason"))
        if not raison:
            raise Erreur("%s : la raison manque (reason) : pourquoi %s s'abandonne, écrite sur la tâche close "
                         "et dans son bilan" % (quoi, nom_tache(part.id)))
        if f.get("label"):
            nouveau = _propre(f["label"])
            manque = mots(garde.libelle) - mots(nouveau + " " + garde.note)
            if manque:
                raise Erreur("%s : le nouveau libellé perd « %s »" % (quoi, sorted(manque)[0]))
            garde.libelle, garde.touche = nouveau, True
        dates = [d for d in (garde.get("ouvert"), part.get("ouvert")) if d]
        if dates and min(dates) != garde.get("ouvert"):
            garde.set("ouvert", min(dates))
        # Ce que la close disait et que la gardée ne dit pas : à reprendre en l'étoffant (label), ou perdu.
        perdus = sorted(_signifiants(part.libelle, 4, frozenset()) - mots(garde.texte()))
        if perdus:
            self.bilan["non_repris"][part.id] = perdus
        self._clore(part, " (fusionnée dans %s : %s)" % (nom_tache(garde.id), raison),
                    "Fusionnée dans %s par l'audit : %s" % (nom_tache(garde.id), raison))
        for t in self.ouvertes():
            for k in ("parent", "après"):
                v = t.get(k)
                if not v or part.id not in [x.strip() for x in v.split(",")]:
                    continue
                nums = []
                for x in v.split(","):
                    x = garde.id if x.strip() == part.id else x.strip()
                    if x not in nums and x != t.id:
                        nums.append(x)
                t.set(k, ",".join(nums) or "-")
                self.liens.add(t.id)
        self.gardes.add(garde.id)
        self.bilan["fusions"] += 1

    # -- lots (#792)

    def _fiche(self, rel, quoi):
        """(chemin absolu, texte ou None) d'une fiche : le texte déjà préparé par cet audit, sinon celui du disque
        (dossier du projet, puis dossier de la roadmap) ; absente, elle se crée dans le dossier du projet."""
        rel = (rel or "").split("#")[0].strip()
        if not rel or os.path.isabs(rel) or ".." in rel.replace("\\", "/").split("/"):
            raise Erreur("%s : fiche %r refusée (un chemin relatif au dossier du projet, sans « .. »)" % (quoi, rel))
        dossier = self.r["dossier"]
        for base in (dossier, self.rdir):
            chemin = os.path.join(base, rel)
            if chemin in self.fiches_audit:
                return chemin, self.fiches_audit[chemin]
            texte = _lire_fichier(chemin)
            if texte is not None:
                return chemin, texte
        return os.path.join(dossier, rel), None

    def _close_lue(self, ident):
        """La ligne close `ident` (ROADMAP-fait.md ou case cochée de ROADMAP.md), telle que le parseur la lit."""
        if self._closes_lues is None:
            self._closes_lues = {}
            for texte in (self.texte_f or "", self.texte_o):
                for t in im.lire_checklist(texte)[0]:
                    if t["fait"] and im.champ(t, "id"):
                        self._closes_lues[im.champ(t, "id")] = t
        return self._closes_lues.get(ident)

    def _fils_ouverts(self, t):
        return [c for c in self.ouvertes() if c is not t and (c.get("parent") or "-").lstrip("#") == t.id]

    def verser(self, l):
        """`lots` : des lignes deviennent les lots d'une task (#792)."""
        ref = l.get("task")
        neuve = isinstance(ref, dict)
        quoi = "lots de la task « %s »" % (_propre(ref.get("label"))[:40] if neuve else nom_tache(ref))
        if not neuve:
            task = self.tache(ref, quoi)
            quoi = "lots de %s" % nom_tache(task.id)
            self.libre(task, quoi)
        entrees = l.get("lots") or []
        if not entrees:
            raise Erreur("%s : aucun lot" % quoi)
        lots, vus = [], set()  # [(id, nom, fini_quand, ligne ouverte ou None, coche)]
        for e in entrees:
            ident = _ref_locale(str(e.get("id") if e.get("id") is not None else "").lstrip("#"))
            if not ident:
                raise Erreur("%s : un lot sans id" % quoi)
            if ident in vus:
                raise Erreur("%s : lot %s donné deux fois" % (quoi, nom_tache(ident)))
            vus.add(ident)
            if not neuve and ident == task.id:
                raise Erreur("%s : la task %s ne peut pas être son propre lot" % (quoi, nom_tache(ident)))
            if ident in self.ids_fait and ident not in self.taches:
                c = self._close_lue(ident)
                nom = e.get("name") or im.champ(c, "nom") or c["libelle"]
                ouverte = None
            else:
                if ident in self.cles:
                    raise Erreur("%s : %s est créée par cet audit, elle ne devient pas un lot" % (quoi, nom_tache(ident)))
                ouverte = self.tache(ident, quoi)
                self.libre(ouverte, quoi)
                fils = self._fils_ouverts(ouverte)
                if fils:
                    raise Erreur("%s : %s a des tasks ouvertes sous elle (%s) : une ligne qui a des tasks "
                                 "ne devient pas un lot" % (quoi, nom_tache(ident), nom_tache(fils[0].id)))
                nom = e.get("name") or ouverte.get("nom") or ouverte.libelle
            nom = re.sub(r"\s*—\s*", " - ", _propre(nom))
            fini = re.sub(r"\s*—\s*", " - ", _propre(e.get("done_when"))) or None
            lots.append((ident, nom, fini, ouverte))
        ouverts = [o for _, _, _, o in lots if o is not None]
        if neuve:
            if not ouverts:
                raise Erreur("%s : une task neuve s'écrit au-dessus de la première ligne de ses lots : "
                             "au moins un lot doit être une ligne ouverte" % quoi)
            brut = dict(ref.get("fields") or {})
            qui = brut.pop("qui", None)
            champs = self.champs_proposes(brut, quoi)
            champs.setdefault("ouvert", self.jour)
            for k in ("parent", "après"):
                if k in self.requis:
                    champs.setdefault(k, "-")
            self.poser_qui(champs, qui, quoi)
            self.completer(champs, None, quoi, sauf=("due",))
            if not _propre(ref.get("label")):
                raise Erreur("%s : le libellé de la task neuve manque (label)" % quoi)
            champs["id"] = self.numero(ref.get("key"))
            axes = [o.axe for o in ouverts if o.axe]
            task = _Tache(id=champs["id"], libelle=_propre(ref.get("label")), note=_propre(ref.get("note")),
                          axe=_propre(ref.get("axis")) or (axes[0] if axes else "dossier"), champs=_ordonnes(champs))
            self.cles[ref["key"]] = task
            self.poser_resume(task, ref, quoi, exige=True)
            self.avant_ligne.setdefault(min(o.ligne for o in ouverts), []).append(task)
            self.bilan["taches_a_lots_neuves"] += 1
            quoi = "lots de %s" % nom_tache(task.id)
        rel = task.get("fiche") or _propre(l.get("fiche"))
        if not rel:
            raise Erreur("%s : la task n'a pas de fiche: : donne fiche" % quoi)
        chemin, texte = self._fiche(rel, quoi)
        if not task.get("fiche"):
            task.set("fiche", rel)
        # Les lettres suivent la plus grande déjà prise dans la section, lot ou « sorti en task ».
        deja = _lettres_prises(texte)
        depart = max([ord(x) - 64 for x in deja] or [0])
        if depart + len(lots) > 26:
            raise Erreur("%s : plus de 26 lots (la fiche en est à %s, %d à ajouter)"
                         % (quoi, chr(64 + depart) if depart else "aucun", len(lots)))
        lignes, lettres, gestes = [], {}, []
        for n, (ident, nom, fini, ouverte) in enumerate(lots):
            lettre = chr(65 + depart + n)
            lettres[ident] = lettre
            # Lot I (F315) : la ligne versée se ferme, son `attend:` passe sur le lot.
            qui = re.sub(r"[()]", " ", _propre(ouverte.get("attend"))).strip() if ouverte is not None else ""
            if qui and qui != "-":
                nom = attente_du_lot(nom)[0]
                if qui.lower() in {x.lower() for x in self.me}:
                    gestes.append("À toi · lot %s : %s" % (lettre, nom))
                nom = "%s (attend %s)" % (nom, qui)
            lignes.append("- [%s] %s · %s%s" % (" " if ouverte is not None else "x", lettre, nom,
                                                " — fini quand : %s" % fini if fini else ""))
        nouveau = _inserer_lots(texte, task.libelle, lignes)
        if gestes:
            nouveau = _ajouter_gestes(nouveau, gestes)
        self.fiches_audit[chemin] = nouveau
        faits = _lots_de_fiche(nouveau) or []
        attendus = {attente_du_lot(x["nom"])[1] for x in faits if not x["coche"]}
        if len(attendus) == 1 and None not in attendus and task.get("attend") in (None, "", "-"):
            task.set("attend", attendus.pop())
        task.set("lots", "%d/%d" % (sum(1 for x in faits if x["coche"]), len(faits)))
        ids_lots = set(lettres)
        ids_ouverts = {o.id for o in ouverts}
        # Les `après:` des lignes versées qui visent hors des lots passent sur la task.
        passent = []
        for o in ouverts:
            for n in _numeros(o.get("après")):
                if n not in ids_lots and n != task.id and n not in passent:
                    passent.append(n)
        for o in ouverts:
            self._clore(o, " (devenue le lot %s de %s)" % (lettres[o.id], nom_tache(task.id)),
                        "Devenue le lot %s de %s par l'audit" % (lettres[o.id], nom_tache(task.id)))
        if passent:
            nums = [x for x in _numeros(task.get("après"))]
            task.set("après", ",".join(nums + [n for n in passent if n not in nums]))
            self.liens.add(task.id)
        for x in self.ouvertes():
            nums = _numeros(x.get("après"))
            if not set(nums) & ids_ouverts:
                continue
            neufs = []
            for n in nums:
                n = task.id if n in ids_ouverts else n
                if n not in neufs and n != x.id:
                    neufs.append(n)
            x.set("après", ",".join(neufs) or "-")
            self.liens.add(x.id)
        if task not in self.taches_a_lots:
            self.taches_a_lots.append(task)
        self.bilan["taches_a_lots"] += 1
        self.bilan["lots_verses"] += len(ouverts)
        self.bilan["lots_coches"] += len(lots) - len(ouverts)

    def controler_lots(self):
        """Après tous les `lots` : une task qui était un thème ne garde aucune task ouverte hors de ses lots."""
        for task in self.taches_a_lots:
            gardees = self._fils_ouverts(task)
            if gardees:
                raise Erreur("lots de %s : %s garderait la task %s hors de ses lots : verse-la aussi, ou "
                             "range-la ailleurs (values parent)" % (nom_tache(task.id), nom_tache(task.id), nom_tache(gardees[0].id)))

    def sortir(self, u):
        """`unlots` : un lot (pas coché) de la fiche d'une task redevient une task (#792)."""
        task = self.tache(u.get("task"), "lot sorti")
        quoi = "lot %s sorti de %s" % (u.get("letter"), nom_tache(task.id))
        self.libre(task, quoi)
        lettre = u.get("letter")
        if not isinstance(lettre, str) or not re.fullmatch(r"[A-Z]", lettre):
            raise Erreur("%s : lettre de lot attendue (une majuscule, A à Z)" % quoi)
        if task.ligne is None:
            raise Erreur("%s : %s est créée par cet audit, elle n'a pas encore de fiche" % (quoi, nom_tache(task.id)))
        rel = task.get("fiche")
        if not rel:
            raise Erreur("%s : %s n'a pas de fiche:, donc pas de lots" % (quoi, nom_tache(task.id)))
        chemin, texte = self._fiche(rel, quoi)
        lots = _lots_de_fiche(texte)
        if lots is None:
            raise Erreur("%s : la fiche %s n'a pas de section « Lots »" % (quoi, rel))
        lot = next((x for x in lots if x["lettre"] == lettre), None)
        if lot is None:
            raise Erreur("%s : pas de lot %s dans la fiche %s" % (quoi, lettre, rel))
        if lot["coche"]:
            raise Erreur("%s : le lot %s est déjà coché : un lot fait ne sort pas en task" % (quoi, lettre))
        nom, attendu = attente_du_lot(lot["nom"])
        brut = dict(u.get("fields") or {})
        if attendu:
            brut.setdefault("attend", attendu)
        qui = brut.pop("qui", None)
        champs = self.champs_proposes(brut, quoi)
        champs.setdefault("ouvert", self.jour)
        champs.update({"parent": (task.get("parent") or "-").lstrip("#") or "-", "après": "-"})
        self.poser_qui(champs, qui, quoi)
        self.completer(champs, task, quoi)
        champs["id"] = self.numero(u.get("key"))
        libelle = _propre(u.get("label")) or (nom + (" ; fini quand %s" % lot["fini_quand"]
                                                           if lot["fini_quand"] else ""))
        nouvelle = _Tache(id=champs["id"], libelle=libelle, note=_propre(u.get("note")), axe=task.axe,
                          champs=_ordonnes(champs))
        nouvelle.ancre = task.ligne
        self.cles[u["key"]] = nouvelle
        self.poser_resume(nouvelle, u, quoi, exige=True)
        self.apres_ligne.setdefault(task.ligne, []).append(nouvelle)
        self.liens.add(nouvelle.id)
        nouveau = _remplacer_lot(texte, lettre, "- Lot %s sorti en task %s : %s" % (lettre, nom_tache(nouvelle.id), nom))
        nouveau = sans_a_toi(nouveau, lettre)
        self.fiches_audit[chemin] = nouveau
        restants = _lots_de_fiche(nouveau) or []
        if restants:
            task.set("lots", "%d/%d" % (sum(1 for x in restants if x["coche"]), len(restants)))
        else:
            task.champs = [(k, v) for k, v in task.champs if k != "lots"]
            task.touche = True
        self.bilan["lots_sortis"] += 1

    def fermer(self, f):
        t = self.tache(f.get("id"), "fermeture")
        quoi = "fermeture de %s" % nom_tache(t.id)
        if t.id not in (self.r.get("trous") or {}).get("mere_sans_enfant_ouvert", []):
            raise Erreur("%s : seul un thème dont toutes les tasks sont faites se ferme par l'audit" % quoi)
        if t.id in self.decoupees:
            raise Erreur("%s : %s est déjà découpée" % (quoi, nom_tache(t.id)))
        if t.id in self.gardes:
            raise Erreur("%s : %s vient de recevoir une fusion, son travail n'est pas fait" % (quoi, nom_tache(t.id)))
        ouverts = [e.id for e in self.ouvertes() if e is not t and e.get("parent") == t.id]
        if ouverts:
            raise Erreur("%s : %s a une task ouverte (%s)" % (quoi, nom_tache(t.id), nom_tache(ouverts[0])))
        self.libre(t, quoi)
        self._clore(t, "", "Close par l'audit : toutes ses tasks faites")
        self.bilan["fermetures"] += 1

    def dependre(self, a):
        t = self.tache(a.get("id"), "dépendance")
        nums = [x.strip() for x in (t.get("après") or "-").split(",") if x.strip() not in ("-", "")]
        for ref in a.get("after") or []:
            n = self.tache(ref, "dépendance de %s" % nom_tache(t.id)).id
            if n == t.id:
                raise Erreur("dépendance : %s ne peut pas venir après elle-même" % nom_tache(t.id))
            if n not in nums:
                nums.append(n)
        # #284 : `drop` retire un lien (vers une tâche d'une autre fratrie, par exemple).
        for ref in a.get("drop") or []:
            n = self.cles[str(ref)].id if str(ref) in self.cles else _ref_locale(str(ref).lstrip("#"))
            if n not in nums:
                raise Erreur("dépendance : %s n'est pas après %s : rien à retirer" % (nom_tache(t.id), nom_tache(n)))
            nums.remove(n)
        t.set("après", ",".join(nums) or "-")
        self.liens.add(t.id)
        self.bilan["apres"] += 1

    def valoir(self, v):
        t = self.tache(v.get("id"), "valeur")
        k = v.get("field")
        quoi = "valeur %s de %s" % (k, nom_tache(t.id))
        if k not in VALEURS_PERMISES:
            raise Erreur("%s : seuls %s se posent par l'audit" % (quoi, ", ".join(VALEURS_PERMISES)))
        val = self.champ_propose(k, v.get("value"), quoi, interdits=set())
        if k == "parent":
            self.liens.add(t.id)
        if k == "parent" and val != "-":
            if val in self.ids_fait:
                pass  # une mère close : permis, la tâche existe
            else:
                val = self.tache(val, quoi).id
        t.set(k, val)
        self.bilan["valeurs"] += 1

    def ouvertes(self):
        nouvelles = [e for l in list(self.apres_ligne.values()) + list(self.avant_ligne.values()) for e in l]
        return [t for t in list(self.taches.values()) + nouvelles if not getattr(t, "retiree", False)]

    def boucles(self):
        apres = {t.id: [x.strip() for x in (t.get("après") or "-").split(",") if x.strip() not in ("-", "")]
                 for t in self.ouvertes()}
        etat = {}

        def visiter(n, chemin):
            if etat.get(n) == 1:
                raise Erreur("boucle de dépendances : %s" % " → ".join(nom_tache(x) for x in chemin + [n]))
            if etat.get(n) == 2 or n not in apres:
                return
            etat[n] = 1
            for m in apres[n]:
                visiter(m, chemin + [n])
            etat[n] = 2

        for n in sorted(apres):
            visiter(n, [])
        parents = {t.id: t.get("parent") for t in self.ouvertes()}
        for n in sorted(parents):
            vus, x = [n], parents[n]
            while x and x != "-" and x in parents:
                if x in vus:
                    raise Erreur("boucle de thèmes : %s" % " → ".join(nom_tache(y) for y in vus + [x]))
                vus.append(x)
                x = parents[x]

    def fratries(self):
        """#125, #284 : `après:` relie deux sœurs, ou deux tâches sans parent. Contrôlé sur les liens que
        l'audit pose ou change ; une tâche close ne compte plus."""
        ouvertes = {t.id: t for t in self.ouvertes()}
        parent = lambda t: (t.get("parent") or "-").lstrip("#")  # noqa: E731
        for t in ouvertes.values():
            for n in (t.get("après") or "-").split(","):
                c = ouvertes.get(_ref_locale(n.strip().lstrip("#")))
                if c is None or not (t.id in self.liens or c.id in self.liens) or parent(t) == parent(c):
                    continue
                raise Erreur("après : %s après %s relierait une task d'un thème à une tâche d'un autre (après: "
                             "relie deux tasks d'un même thème, ou deux tâches hors thème) : rentre-les sous le même thème, ou "
                             "retire le lien (after, drop)" % (nom_tache(t.id), nom_tache(c.id)))

    # -- rendu et contrôles

    def rendre_ouvert(self):
        sortie = []
        for n, ligne in enumerate(self.lignes, 1):
            t = self.par_ligne.get(n)
            sortie.extend(m.rendre() for m in self.avant_ligne.get(n, []))
            if t is None:
                sortie.append(ligne)
            elif not getattr(t, "retiree", False):
                sortie.append(t.rendre())
            sortie.extend(e.rendre() for e in self.apres_ligne.get(n, []))
        return "\n".join(sortie)

    def rendre_fait(self):
        if not self.vers_fait:
            return self.texte_f
        if self.texte_f is None:
            return "# Roadmap : fait\n\n## Fait\n\n" + "\n".join(self.vers_fait) + "\n"
        lignes = self.texte_f.split("\n")
        h = next((i for i, l in enumerate(lignes) if l.strip() == "## Fait"), None)
        if h is None:
            return self.texte_f.rstrip("\n") + "\n\n## Fait\n\n" + "\n".join(self.vers_fait) + "\n"
        at = h + 2 if h + 1 < len(lignes) and lignes[h + 1].strip() == "" else h + 1
        return "\n".join(lignes[:at] + self.vers_fait + lignes[at:])

    def rendre_bilans(self, chemin):
        texte = _lire_fichier(chemin)
        if texte is None or not self.bilans:
            return texte
        sortie = io.StringIO()
        csv.writer(sortie, lineterminator="\n").writerows(self.bilans)
        return texte + ("" if texte.endswith("\n") or not texte else "\n") + sortie.getvalue()

    def controler(self, apres_o, apres_f):
        comptes = {}
        b = self.bilan
        # #792 : des tasks à lots neuves et des lots sortis s'ouvrent ; les lignes versées en lots se closent.
        verses = b.get("lots_verses", 0)
        attendu = {FICHIER_OUVERT: ("ouvertes", b["enfants"] + b["nouvelles_meres"] + b.get("taches_a_lots_neuves", 0)
                                    + b.get("lots_sortis", 0) - b["fusions"] - b["fermetures"] - verses),
                   FICHIER_FAIT: ("closes", b["fusions"] + b["fermetures"] + verses)}
        for nom, avant, apres in ((FICHIER_OUVERT, self.texte_o, apres_o), (FICHIER_FAIT, self.texte_f or "", apres_f)):
            ca, cp = im._comptes(avant), im._comptes(apres)
            comptes[nom] = {"avant": ca, "apres": cp}
            cle, delta = attendu[nom]
            autre = "closes" if cle == "ouvertes" else "ouvertes"
            if cp[cle] != ca[cle] + delta or cp[autre] != ca[autre]:
                raise Erreur("%s : %d %s attendues, %d après : une ligne se perdrait"
                             % (nom, ca[cle] + delta, cle, cp[cle]))
        # Les libellés qui ne sont ni découpés, ni fusionnés, ni fermés restent identiques.
        touches = {t.origine for t in self.taches.values() if t.touche or getattr(t, "retiree", False)}
        gardes = sorted(t["libelle"] for t in im.lire_checklist(self.texte_o)[0] if t["libelle"] not in touches)
        apres_lib = [t["libelle"] for t in im.lire_checklist(apres_o)[0]]
        for lib in gardes:
            if lib not in apres_lib:
                raise Erreur("%s : libellé perdu ou changé : « %s »" % (FICHIER_OUVERT, lib[:80]))
        ecarts = im.ecarts_ids(apres_o, apres_f, exiger=True)
        if ecarts:
            raise Erreur("numérotation : %s" % " ; ".join(ecarts))
        for t in im.lire_checklist(apres_o)[0] + im.lire_checklist(apres_f)[0]:
            if not t["meta"]:
                raise Erreur("ligne hors grammaire après l'audit : %s" % t["brut"][:80])
        # Une référence déjà cassée avant l'audit est un trou du relevé ; l'audit n'en casse aucune.
        cassees = _references_cassees(apres_o, apres_f) - _references_cassees(self.texte_o, self.texte_f or "")
        if cassees:
            i, k, v = sorted(cassees)[0]
            raise Erreur("%s : %s:%s ne mène à aucune tâche" % (nom_tache(i), k, v))
        self.bilan["comptes"] = comptes


LISTES = {"states", "splits", "groups", "merges", "closures", "after", "values", "inherit",
          "splits.children", "splits.parent_fragments", "splits.children.fragments",
          "groups.children", "after.after", "after.drop", "lots", "lots.lots", "unlots"}
DICOS = {"splits.parent", "splits.parent.fields", "splits.children.fields", "groups.parent.fields",
         "lots.task.fields", "unlots.fields"}


def _verifier_schema(props):
    def types(obj, niveau):
        for k, v in obj.items():
            sous = "%s.%s" % (niveau, k) if niveau else k
            if sous in LISTES and not isinstance(v, list):
                raise Erreur("propositions : %s doit être une liste, pas %r" % (sous, v))
            if sous in DICOS and not isinstance(v, dict):
                raise Erreur("propositions : %s doit être un objet, pas %r" % (sous, v))
            if sous.endswith("fragments"):
                if not all(isinstance(n, int) and not isinstance(n, bool) for n in v):
                    raise Erreur("propositions : %s doit lister des numéros de fragment" % sous)
            if sous.endswith(".fields"):
                types(v, sous)

    def voir(obj, niveau):
        if not isinstance(obj, dict):
            if niveau:
                raise Erreur("propositions : un élément de %s doit être un objet, pas %r" % (niveau, obj))
            raise Erreur("propositions : un objet JSON attendu")
        types(obj, niveau)
        inconnues = set(obj) - SCHEMA[niveau]
        if inconnues:
            raise Erreur("propositions : clé inconnue %s%s (admises : %s)" % (
                ", ".join(sorted(inconnues)), " dans %s" % niveau if niveau else "", ", ".join(sorted(SCHEMA[niveau]))))
        for k, v in obj.items():
            sous = "%s.%s" % (niveau, k) if niveau else k
            if sous in SCHEMA and not (sous in ("groups.parent", "lots.task") and not isinstance(v, dict)):
                for x in (v if isinstance(v, list) else [v]):
                    voir(x, sous)

    voir(props, "")


def _references_cassees(*textes):
    """Les (id, clé, numéro) dont `parent:` ou `après:` ne mène à aucune tâche des fichiers donnés."""
    lues = [t for texte in textes for t in im.lire_checklist(texte)[0]]
    ids = {im.champ(t, "id") for t in lues}
    return {(im.champ(t, "id"), k, v.strip()) for t in lues for k in ("parent", "après")
            for v in (_normaliser(k, im.champ(t, k)) or "-").split(",") if v.strip() not in ("-", "") and v.strip() not in ids}


def preparer(releve, props, maintenant=None):
    """Les fichiers préparés ({chemin: texte}) et le bilan ; `Erreur` au premier écart, rien d'écrit.
    `maintenant` date les phrases d'état."""
    rdir = os.path.dirname(releve["roadmap"])
    if empreinte(rdir) != releve.get("empreinte"):
        raise Erreur("la roadmap a changé depuis le relevé : relance le relevé, puis refais les propositions")
    _verifier_schema(props)
    prep = _Preparation(releve, props)
    prep.maintenant = maintenant
    etats = []  # (thème ou sa référence, phrase) : posés après toutes les opérations
    for d in props.get("splits") or []:
        prep.decouper(d)
    for g in props.get("groups") or []:
        theme = prep.regrouper(g)
        if g.get("state") is not None:
            etats.append((theme, g["state"]))
    for f in props.get("merges") or []:
        prep.fusionner(f)
    for f in props.get("closures") or []:
        prep.fermer(f)
    for u in props.get("unlots") or []:
        prep.sortir(u)
    for a in props.get("after") or []:
        prep.dependre(a)
    for v in props.get("values") or []:
        prep.valoir(v)
    # En dernier : il redirige les `après:` déjà posés.
    for l in props.get("lots") or []:
        prep.verser(l)
    prep.controler_lots()
    prep.boucles()
    prep.fratries()
    etats += [(prep.tache(e.get("id"), "phrase d'état"), e.get("text")) for e in props.get("states") or []]
    for theme, texte in etats:
        prep.poser_etat(theme, texte, "phrase d'état de %s" % nom_tache(theme.id))
    prep.bilan["etats_a_ecrire"] = prep.retirer_etats()
    apres_o = prep.rendre_ouvert()
    apres_f = prep.rendre_fait()
    prep.controler(apres_o, apres_f or "")
    fichiers = {releve["roadmap"]: apres_o}
    if apres_f is not None:
        fichiers[releve["fait"]] = apres_f
    chemin_bilans = os.path.join(rdir, "ROADMAP-bilans.csv")
    bilans = prep.rendre_bilans(chemin_bilans)
    if bilans is not None:
        fichiers[chemin_bilans] = bilans
    # Les fiches préparées s'écrivent et se sauvegardent avec la roadmap, tout ou rien.
    fichiers.update(prep.fiches_audit)
    ecrits = {p: t for p, t in fichiers.items() if _lire_fichier(p) != t}
    prep.bilan["fiches"] = sorted(os.path.relpath(p, releve["dossier"]) for p in prep.fiches_audit if p in ecrits)
    return ecrits, prep.bilan


def lieu_de_sauvegarde(dossier, rdir):
    """Où se sauvegarde la roadmap avant d'écrire (audit, tasks ; #262) : `_to_delete/` s'il existe,
    sinon à côté d'elle."""
    corbeille = os.path.join(dossier, "_to_delete")
    return corbeille if os.path.isdir(corbeille) else rdir


def _sauvegarder(rdir, maintenant, chemins, prefixe="sauvegarde-audit-", noms=None):
    """Copie `chemins` dans un dossier daté de `rdir`, par leur nom de fichier ; `noms` (chemin -> nom de la copie)
    en donne un autre à une fiche, pour qu'elle n'écrase pas la copie d'un fichier de la roadmap."""
    base = os.path.join(rdir, prefixe + maintenant.strftime("%Y-%m-%d-%H%M%S"))
    sauvegarde, n = base, 1
    while os.path.exists(sauvegarde):
        n += 1
        sauvegarde = "%s-%d" % (base, n)
    os.makedirs(sauvegarde)
    for p in sorted(chemins):
        if os.path.isfile(p):
            shutil.copy2(p, os.path.join(sauvegarde, (noms or {}).get(p) or os.path.basename(p)))
    purger_sauvegardes(rdir, prefixe, maintenant)
    return sauvegarde


# Les sauvegardes gardées (#413) : toute sauvegarde de moins de `GARDE_JOURS` jours, et les
# `GARDE_NOMBRE` plus récentes quel que soit leur âge.
GARDE_JOURS = 7
GARDE_NOMBRE = 20


def purger_sauvegardes(rdir, prefixe, maintenant):
    """Supprime dans `rdir` les dossiers `<prefixe>AAAA-MM-JJ-HHMMSS[-N]` à la fois plus vieux que
    `GARDE_JOURS` jours et hors des `GARDE_NOMBRE` plus récents (#413). La date se lit dans le nom ;
    un nom illisible, un fichier ou un autre préfixe ne se touche pas. Rend les dossiers supprimés."""
    motif = re.compile(re.escape(prefixe) + r"(\d{4}-\d{2}-\d{2}-\d{6})(?:-(\d+))?$")
    datees = []
    for nom in os.listdir(rdir):
        m = motif.match(nom)
        chemin = os.path.join(rdir, nom)
        if not m or os.path.islink(chemin) or not os.path.isdir(chemin):
            continue
        try:
            quand = datetime.datetime.strptime(m.group(1), "%Y-%m-%d-%H%M%S")
        except ValueError:
            continue
        datees.append((quand, int(m.group(2) or 1), chemin))
    datees.sort(reverse=True)
    limite = maintenant - datetime.timedelta(days=GARDE_JOURS)
    parties = []
    for quand, _, chemin in datees[GARDE_NOMBRE:]:
        if quand < limite:
            shutil.rmtree(chemin)
            parties.append(chemin)
    return parties


def _enlever_prises(depot, ids):
    """RM-896 : enlève les branches `prise/<task>` de ces lignes, en un seul appel ; rend les noms de celles qui en
    avaient une. Lève quand ça rate (`prise.Refus`, `prise.Injoignable`, OSError)."""
    import prise  # ici : seule une écriture qui clôt ou rend une ligne en a besoin
    return prise.enlever(prise.Registre(depot), [prise.nom_de(depot, i) for i in ids])


# Remplaçable en test : un essai ne parle jamais à origin.
ENLEVER_PRISES = _enlever_prises


def enlever_les_prises(dossier, ids, enlever):
    """RM-896 : la prise de ces lignes s'enlève, sans jamais lever (la roadmap est écrite) ; rend ce que la sortie en
    dit. `tasks.py` passe par ici aussi."""
    if not ids:
        return []
    try:
        faites = enlever(dossier, ids)
    except Exception as e:  # noqa: BLE001 : une prise restée ne défait pas l'écriture
        noms = [nom_tache(i).lstrip("#") for i in ids]
        commande = " ".join(["python3", shlex.quote(os.path.join(SCRIPTS_PLUGIN, "prise.py")), "enlever",
                             shlex.quote(dossier)] + noms)
        raison = " ".join(str(e).split()).rstrip(".") or type(e).__name__
        return ["Prise pas enlevée (%s) : %s. À refaire : %s" % (raison, ", ".join(noms), commande)]
    return ["Prise enlevée : %s." % ", ".join(faites)] if faites else []


def _ouvertes(texte):
    return {_num(im.champ(t, "id")) for t in im.lire_checklist(texte or "")[0] if not t["fait"]} - {None}


def lignes_changees(avant, apres):
    vues = set((avant or "").split("\n"))
    return [l for l in apres.split("\n") if l.strip() and l not in vues]


def appliquer(dossier, chemin_props, maintenant=None):
    """Prépare, vérifie, sauvegarde puis écrit les propositions validées ; affiche et rend le bilan.
    Quand le projet écrit sa roadmap par son outil (`ecriture`, #159), montre les lignes sans écrire."""
    maintenant = maintenant or datetime.datetime.now()
    closes = []
    props, rel = _charger_props(chemin_props)
    projet, rdir, _ = situer(dossier)
    if os.path.realpath(os.path.dirname(rel["roadmap"])) != os.path.realpath(rdir):
        raise Erreur("le relevé porte sur %s, pas sur la roadmap de %s" % (rel["roadmap"], dossier))
    # RM-897 : le contrôle « a changé depuis le relevé », la sauvegarde et l'écriture ne se séparent pas.
    with porte.verrou(rdir):
        decl = ob.declarations(projet)
        if decl["ecriture_illisible"]:
            raise Erreur("ecriture de .claude/roadmap.json est illisible : rien ne s'écrit tant qu'elle n'est pas "
                         "corrigée (skill doctor)")
        fichiers, bilan = preparer(rel, props, maintenant)
        bilan.update(sauvegarde=None, ecrit=False, ecriture=decl["ecriture"],
                     lignes={(os.path.relpath(p, projet) if os.path.relpath(p, projet) in bilan["fiches"] else os.path.basename(p)):
                            lignes_changees(_lire_fichier(p), t) for p, t in fichiers.items()})
        if fichiers and not decl["ecriture"]:
            # Une fiche se copie sous son chemin relatif au projet (`/` devient `__`), une fiche neuve a son dossier à créer.
            fiches = {p: os.path.relpath(p, projet).replace(os.sep, "__") for p in fichiers
                      if os.path.relpath(p, projet) in bilan["fiches"]}
            bilan["sauvegarde"] = _sauvegarder(lieu_de_sauvegarde(projet, rdir), maintenant, fichiers, noms=fiches)
            closes = sorted(_ouvertes(_lire_fichier(rel["roadmap"]))
                            - _ouvertes(fichiers.get(rel["roadmap"], _lire_fichier(rel["roadmap"]))), key=int)
            for p in fichiers:
                os.makedirs(os.path.dirname(p), exist_ok=True)
            im._ecrire_tout(fichiers)
            bilan["ecrit"] = True
    afficher_bilan(bilan)
    for ligne in enlever_les_prises(projet, closes, ENLEVER_PRISES):
        print(ligne)
    return bilan


def lignes_etats(bilan):
    """RM-833 : les sujets dont la phrase reste à écrire."""
    return ["Phrase d'état à écrire (op state) : « %s » (%s)" % (s["nom"], nom_tache(s["id"]))
            for s in bilan.get("etats_a_ecrire") or []]


# Les sections d'un rangement montré (`arrange`) : ce qui range et dit, rien qui ferme ou découpe.
SECTIONS_RANGEMENT = {"survey", "groups", "after", "states", "inherit"}


def montrer_rangement(dossier, chemin_props, maintenant=None):
    """Prépare le rangement sans rien écrire et le montre par sujet : son nom, sa phrase, ses tasks, puis les
    tasks sans sujet, sans aucun numéro. Refuse un sujet qui resterait sans phrase."""
    props, rel = _charger_props(chemin_props)
    _verifier_schema(props)
    autres = sorted(set(props) - SECTIONS_RANGEMENT)
    if autres:
        raise Erreur("arrange ne montre qu'un rangement (%s), pas %s"
                     % (", ".join(sorted(SECTIONS_RANGEMENT - {"survey"})), ", ".join(autres)))
    _, rdir, _ = situer(dossier, lecture=True)
    if os.path.realpath(os.path.dirname(rel["roadmap"])) != os.path.realpath(rdir):
        raise Erreur("le relevé porte sur %s, pas sur la roadmap de %s" % (rel["roadmap"], dossier))
    fichiers, _ = preparer(rel, props, maintenant)
    texte_o = fichiers.get(rel["roadmap"]) or _lire_fichier(rel["roadmap"]) or ""
    texte_f = fichiers.get(rel["fait"]) or _lire_fichier(rel["fait"]) or ""
    toutes = im.lire_checklist(texte_o)[0] + im.lire_checklist(texte_f)[0]
    ouvertes = [t for t in im.lire_checklist(texte_o)[0] if not t["fait"]]

    def nom(t):
        return _sans_numeros(_nom_court({"champs": _dico(t), "libelle": _sans_numeros(t["libelle"])}))

    blocs, ranges, muets = [], set(), []
    for theme in ouvertes:
        i = im.champ(theme, "id")
        ses_taches = [t for t in toutes if _num(im.champ(t, "parent")) == i]
        ouverts = [t for t in ses_taches if not t["fait"]]
        if not ouverts:
            continue
        ranges.update([i] + [im.champ(t, "id") for t in ouverts])
        etat = lire_etat(im.champ(theme, "état"), PREFIXE_COURANT)
        if etat is None or etat_perime(etat[0], [_dico(t) for t in ses_taches]):
            muets.append(nom(theme))
            continue
        blocs.append([nom(theme), "  « %s »" % etat[1]] + ["  - " + nom(t) for t in ouverts])
    if muets:
        raise Erreur("sujet sans phrase : %s ; donne-la (groups[].state ou states)"
                     % ", ".join("« %s »" % n for n in muets))
    seules = ["  - " + nom(t) for t in ouvertes if im.champ(t, "id") not in ranges]
    blocs.append(["Sans sujet"] + (seules or ["  Rien."]))
    print("Rangement proposé, rien n'est écrit.")
    for bloc in blocs:
        print()
        print("\n".join(bloc))


def afficher_bilan(bilan):
    print("Bilan de l'audit :")
    print("  Paquets découpés : %d, tasks créées : %d ; fragments retrouvés : %d sur %d" % (
        bilan["decoupages"], bilan["enfants"], bilan["fragments"]["verifies"], bilan["fragments"]["total"]))
    print("  Regroupements : %d ; fusions : %d ; fermetures : %d ; dépendances : %d ; valeurs : %d" % (
        bilan["regroupements"], bilan["fusions"], bilan["fermetures"], bilan["apres"], bilan["valeurs"]))
    if any(bilan.get(k) for k in ("taches_a_lots", "lots_verses", "lots_coches", "lots_sortis")):
        print("  Tasks à lots : %d, lignes versées en lots : %d, lots repris cochés : %d, lots sortis en task : %d" % (
            bilan.get("taches_a_lots", 0), bilan.get("lots_verses", 0), bilan.get("lots_coches", 0),
            bilan.get("lots_sortis", 0)))
    for nom, c in bilan.get("comptes", {}).items():
        print("  %s : %d ouvertes, %d closes avant ; %d ouvertes, %d closes après" % (
            nom, c["avant"]["ouvertes"], c["avant"]["closes"], c["apres"]["ouvertes"], c["apres"]["closes"]))
    for i, perdus in sorted(bilan.get("non_repris", {}).items()):
        print("  Non repris de %s (fusionnée) : %s" % (nom_tache(i), ", ".join(perdus)))
    if bilan["ids_crees"]:
        print("  Numéros créés : %s" % nom_tache(", #".join(bilan["ids_crees"])))
    print("  Numéros uniques, thèmes et dépendances valides, chaque ligne dans la grammaire.")
    e = bilan.get("ecriture")
    if e and any(bilan.get("lignes", {}).values()):
        print("Rien n'est écrit : ce projet écrit sa roadmap par %s (%s). Passe-lui ces lignes :" % (e["outil"], e["consigne"]))
        for nom, lignes in bilan["lignes"].items():
            print("  %s :" % nom)
            for l in lignes:
                print("    %s" % l)
    else:
        print("Sauvegarde : %s" % bilan["sauvegarde"] if bilan["sauvegarde"] else "Rien à changer.")
    for ligne in lignes_etats(bilan):
        print(ligne)


def main(argv=None):
    import argparse
    p = argparse.ArgumentParser(prog="audit.py", description="Audit du contenu de la roadmap (#103).")
    sous = p.add_subparsers(dest="commande", required=True)
    r = sous.add_parser("survey", help="the roadmap's survey, as JSON, writing nothing")
    r.add_argument("dossier")
    a = sous.add_parser("apply", help="apply the validated proposals, all or nothing")
    a.add_argument("dossier")
    a.add_argument("--proposals", dest="propositions", required=True)
    g = sous.add_parser("arrange", help="show the proposed filing by subject, writing nothing")
    g.add_argument("dossier")
    g.add_argument("--proposals", dest="propositions", required=True)
    q = sous.add_parser("pending", help="the questions waiting in ROADMAP-questions.json: add, resolve, count")
    q.add_argument("dossier")
    q.add_argument("--add", dest="ajouter", help="a JSON file: a list of questions (the survey's format)")
    q.add_argument("--resolve", dest="resoudre", nargs="+", default=[], help="keys of answered questions")
    c = sous.add_parser("report", help="the report of the audit by the project's rules, from the survey and the verdicts")
    c.add_argument("--survey", required=True, help="the survey JSON (audit.py survey)")
    c.add_argument("--verdicts", required=True, help="a JSON file: {\"R1\": {\"verdict\": …, \"note\": …}}")
    for s in (r, a, q, g):
        s.add_argument("--day", dest="jour", help="YYYY-MM-DD (today by default)")
        s.add_argument("--perso", default="~/.claude/roadmap-perso.json", help=argparse.SUPPRESS)
    args = p.parse_args(argv)
    try:
        if args.commande == "survey":
            print(json.dumps(releve(args.dossier, args.jour, args.perso), ensure_ascii=False, indent=2))
        elif args.commande == "report":
            sys.stdout.write(compte_rendu(_lire_json(args.survey, "le relevé"), _lire_json(args.verdicts, "les verdicts")))
        elif args.commande == "pending":
            attente(args.dossier, args.ajouter, args.resoudre, args.jour, args.perso)
        else:
            maintenant = datetime.datetime.now()
            if args.jour:
                maintenant = datetime.datetime.combine(datetime.date.fromisoformat(args.jour), maintenant.time())
            geste = montrer_rangement if args.commande == "arrange" else appliquer
            geste(args.dossier, args.propositions, maintenant)
    except (Erreur, porte.Refus) as e:
        print("Refusé : %s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
