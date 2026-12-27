#!/usr/bin/env python3
"""Suivi des sessions cloud de Maestro : pour chaque ligne de roadmap prise avec `lieu:cloud`, la PR de sa branche,
son état (aucune, ouverte, en cours, rouges, prête, fusionnée, fermée, ou inconnu si `gh` ne répond pas ; sur une
PR ouverte, « attend une réponse » ou « bloquée » quand la session le dit en tête de son dernier compte rendu, #580) et la
première phrase de son dernier commentaire, l'état que dit la session elle-même (skill maestro, « Mode cloud »).
Une session cloud n'envoie aucune note et n'est pas dans list_sessions : on la suit par sa PR (#408).
Une session cloud lancée hors du ▶ du panneau (carte native, Options puis cloud) n'a pas de ligne prise : une PR dont le
titre porte « #N » en tête (ou « (#N) » en fin) la rattache à la tâche N ouverte et non prise, sa branche tenant lieu
de `branche:` (#445) ; la ligne texte le dit « sans ligne prise ». Une tâche que porte une session du Mac ne se
rattache pas (#573) : la PR « #N » d'un correctif, ouverte par sa session du Mac, n'en fait pas une session cloud. Ces
tâches se lisent dans l'index `task-session-ids` du store du plugin (`~/.claude/plugins/store/roadmap_*.json`, clés
`<projet>:<id>`, archivées comprises), que le panneau tient et applique à sa bande (`macHeldIds`, #571).

#621 (réveil manqué, gardien au repos) : quatre lectures de plus, jumelles de celles du panneau (`reveil-cloud.ts`,
`parse.ts`). (1) `mot_du_compte_rendu` lit l'état aussi sur la dernière ligne ENTIÈRE du bloc de fin « #N prête à
fusionner, PR M » (ou « bloquée », « attend une réponse »), sans Markdown ni accents, une ligne citée (`>`) exceptée,
quand la tête du compte rendu ne le dit pas (« L'étude #428 est livrée … »). (2) `titre_id` lit aussi « N · … » en tête
et « (id:N) » en fin. (3) `lignes_rattachees` rattache aussi une tâche libre à la PR dont la branche est
`prendre_cloud.branche_cloud(nom, id)`, la branche du brief, quel que soit le titre. (4) Avec `avec_orphelines`
(`suivre`, et `main` toujours), une PR OUVERTE (pas d'un fork) que rien ne rattache (sa branche n'est celle d'aucune
ligne, son titre ne donne ni tâche du Mac ni ligne cloud suivie) et dont le dernier compte rendu de son auteur, hors
Maestro, dit un état, se liste : entrée `{"id": None, "orpheline": True, "nom": <titre>, "branche", "etat", …}`, ligne
« PR 51 sans ligne · prête · « … » · <url> ». `suivre` sans `avec_orphelines` ne rend jamais d'entrée à `id` None :
`brief_cloud`, `reco_cloud`, `repli_mac`, `suite_cloud` et `findings` n'en demandent pas. Une entrée prête (état de
la PR ou mot du compte rendu, contrôles rouges ou en cours exceptés) dont le dernier compte rendu prêt a 2 h ou plus
porte `pret_depuis` (la date ISO de ce commentaire, None sinon) et le texte dit « prête depuis 3 h » (heures sous
48 h, puis « depuis 2 j ») ; le « maintenant » s'injecte (`suivre(maintenant=)`, `ligne_texte(t, maintenant)`).

#782 (cas #738 d'adBricks, 2026-12-17) : une PR dont le dernier compte rendu de son auteur dit « attend une réponse :
clôture de la ligne #N » rattache la tâche N ouverte et non prise, quels que soient son titre et sa branche
(`id_cloture_demandee`) ; ouverte, ou demande de 7 jours au plus. La PR 1003, titrée « #667 · … », a attendu 24 h.

#678 (sommeil d'une session qui attend) : une PR « attend une réponse » depuis plus d'une heure se dit « en sommeil
possible (point de reprise : oui) » ou « … : non) » ; le JSON porte `sommeil: True` et `reprise` (le bloc
`**Point de reprise**` du compte rendu, lu par `point_de_reprise`, s'y trouve ou non).

#808 (finding F250 de #807) : une PR prête qui touche les permissions des sessions (`.claude/settings.json`, la règle
de `prise_pr.fichier_de_permissions`, jumelle de `permissionFile` du panneau) n'est fusionnée ni par Maestro ni par le
gardien ; de même une protection de Claude ou un fichier que le projet déclare à haut risque (`risque`, RM-844). Avant
les premiers clients (`risque.avant_clients`, RM-890), ce dernier porte `relecture: True` : au gardien, après une
relecture de sécurité, sans commande. Son entrée porte `permissions: True`
(ou `protections: True`, ou `risque: True`), et son détail, au lieu de « Maestro fusionne », la dit à la personne
avec la commande à lui donner : « prête · à BBR : touche les permissions des sessions (.claude/settings.json), ni
Maestro ni le gardien ; gh pr merge 352 --merge ». Le nom est le premier de `me` (`brief_cloud.nom_de_la_personne`,
comme `person()` du panneau), « l'utilisateur » sans nom ; `suivre(personne=)` l'injecte.

RM-886. `gh pr list` s'arrête à 100 fichiers : une prête coupée (`changedFiles`) sans raison connue est lue en entier
par `gh api …/pulls/N/files`, sinon son détail dit « pas lue en entier » (`partielle: True`). La commande donnée à la
personne prend l'option que le dépôt permet (`prise_pr.option_de_fusion`).

RM-443, jumelle du panneau. (1) Bon projet : avec le préfixe du projet (`prefixe`), un titre de PR ou un `id:` d'un
autre préfixe n'est pas le nôtre ; un numéro nu, ou un projet sans préfixe, passe. (2) Toutes les PR d'une task : chaque
PR ouverte de plus, titrée du numéro d'une ligne cloud suivie, sur une branche qu'aucune ligne ne porte, a son entrée
`autre: True` (`autres_prs`), dite « autre PR (<branche>) » ; deux entrées peuvent donc porter le même `id`. (3) Une PR
en brouillon n'est « prête » que si son dernier compte rendu le dit. (4) Une ligne de ROADMAP-fait.md `lieu:cloud`,
close depuis moins de 7 jours, qui a une PR ouverte après sa clôture, a une entrée `reprise_close: True`, dite « ligne
close, reprise » ; sa ligne reste close. Une task que porte une session du Mac n'a ni l'une ni l'autre.

  python3 suivi_cloud.py DEPOT [--json]

Lit DEPOT/roadmap/ROADMAP.md (ou DEPOT/ROADMAP.md) et lance `gh pr list --head <branche> --state all --json …`
pour chaque ligne, dans DEPOT, avec un délai de 20 s. Les appels partent en même temps (8 au plus), en deux phases :
les titres des PR et la PR de chaque ligne cloud, puis la PR de chaque tâche rattachée ; l'ordre du résultat reste
celui de la roadmap. Si DEPOT/.claude/roadmap.json nomme un dépôt GitHub (`depot`, une
roadmap qui vit hors de son dépôt de code, #444), `gh` le vise par `-R`. `depots` (#722) en nomme d'autres, secondaires : leurs PR (titres, ouvertes, PR d'une branche, tant
que le principal n'en a pas) se lisent aussi, l'entrée trouvée dans l'un porte `depot` et le texte dit « PR 3 de
owner/repo » ; relevé des findings et comparaisons de numéros ne valent que pour le principal. Lecture seule : rien n'est écrit, aucune PR n'est touchée. `gh`
absent, non connecté, trop lent ou illisible : l'état de la ligne est « inconnu », rien ne lève. Code de retour 2
quand le dépôt ou sa roadmap sont introuvables. Sortie en texte, une ligne par tâche :

  #413 Purger les vieilles sauvegardes · prête · Maestro fusionne · « Prête à fusionner (tests : verts). » · <url>

Une PR dont les comptes rendus portent des findings (#531, `findings.py`) le dit : « 2 findings : findings.py
relever --pr 107 » ; le JSON en donne le nombre (`findings`). Une PR fusionnée ou fermée que le registre ne dit pas
relevée depuis (#558, la trace de `findings.py relever --pr`) le dit aussi, findings ou non : « à relever avant la
clôture : findings.py relever --pr 147 », la clôture de sa ligne étant refusée d'ici là (`tasks.py`) ; le JSON le
donne par `releve`.

Le texte dit le mot du vocabulaire (`mots_etat.mot_pr`, #509) et son détail ; le JSON garde le champ `etat` (le code
d'avant : aucune, ouverte, en cours, rouges, prête, fusionnée, fermée, inconnu, attend une réponse, bloquée) et ajoute
`mot` et `detail`. Un commentaire de Maestro (même compte GitHub que la session) n'est pas son compte rendu : il est
sauté pour `dit`, l'état et les findings (#580).

L'analyse (`etat_pr`, `lignes_cloud`) est pure : elle se teste sur des sorties de `gh` gardées, la commande est
injectée (`run=`).

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor

import numeros
from findings import lire as lire_findings
from mots_etat import ROUGES, mot_pr
from prendre_cloud import branche_cloud
from prise_pr import option_de_fusion, qui_fusionne, regles_du_projet

DELAI = 20
MAX_FILS = 8  # appels `gh` simultanés au plus
CHAMPS = ("number,url,state,isDraft,mergeable,statusCheckRollup,createdAt,mergedAt,comments,author,isCrossRepository,"
          "files,changedFiles")  # #808 : les fichiers, pour une PR de permissions ; RM-886 : leur nombre
# ROUGES vient de mots_etat (#509) : une seule liste des contrôles rouges, celle du panneau.
EN_ATTENTE = {"PENDING", "EXPECTED"}
LIGNE = re.compile(r"^- \[( |x|X)\] (.*)$")
# #445 : le « #N » d'un titre de PR, en tête (« #500 · … », « [#500] … ») ou « (#N) » en fin ; même règle que
# `cloudTitleId` du panneau (hooks/parse.ts).
# RM-858 : le signe du lieu (⌨️, ☁️) peut ouvrir le titre, avec ou sans U+FE0F.
TITRE_TETE = re.compile(r"^\s*(?:[\u2328\u2601]\ufe0f?\s*)?\[?(?:#(?:[A-Z]{2,4}-)?|[A-Z]{2,4}-)([1-9]\d*)(?![\d\w])")
TITRE_FIN = re.compile(r"\((?:#(?:[A-Z]{2,4}-)?|[A-Z]{2,4}-)([1-9]\d*)\)\s*$")
# #621 : un numéro nu en tête suivi de « · » (« 428 · Solo mode … ») et « (id:N) » en fin (« … (id:429) »), comme `cloudTitleId`.
TITRE_NU = re.compile(r"^\s*(?:[\u2328\u2601]\ufe0f?\s*)?(?:[A-Z]{2,4}-)?([1-9]\d*)\s*·")
TITRE_ID_FIN = re.compile(r"\(id:(?:[A-Z]{2,4}-)?([1-9]\d*)\)\s*$")
# #621 : la ligne d'état du bloc de fin d'un compte rendu, entière : « #428 prête à fusionner, PR 50 ».
LIGNE_ETAT = re.compile(r"^(?:#|[a-z]{2,4}-)\d+\s+(prete a fusionner|bloquee|attend une reponse)\s*,\s*pr\s+\d+$")
MOTS_ETAT = {"prete a fusionner": "prête", "bloquee": "bloquée", "attend une reponse": "attend une réponse"}
PRETE_APRES_S = 2 * 3600  # une prête plus vieille que ça dit son âge (#621)
# #782 : `comments` et `author` pour la clôture qu'une PR demande (`id_cloture_demandee`).
CHAMPS_TITRES = "headRefName,title,state,createdAt,isCrossRepository,number,comments,author"
CHAMPS_OUVERTES = ("number,url,title,headRefName,state,isDraft,createdAt,comments,author,isCrossRepository,files,"
                   "changedFiles")
ADOPTION_S = 7 * 24 * 3600
SOMMEIL_APRES = 3600  # une PR « attend une réponse » depuis plus d'une heure peut s'endormir (#678)
# #678 : le bloc « Point de reprise » d'un compte rendu, jumeau de `resumePointOf` (hooks/sommeil.ts).
TETE_REPRISE = re.compile(r"^[\s>*_#-]*point de reprise[\s*_:]*$", re.I)
PUCE_REPRISE = re.compile(r"^[\s>]*[-*•]\s*[*_]*\s*([^:]+?)\s*[*_]*\s*:\s*[*_]*\s*(.*?)\s*$")
CLES_REPRISE = {"question": "question", "où": "ou", "ou": "ou", "branche": "ou", "dossier": "ou",
                "ensuite": "ensuite", "étape suivante": "ensuite", "etape suivante": "ensuite"}
# #573 : le store du plugin, un fichier par copie (`roadmap_<source>.json`), et la clé de son index des sessions du Mac.
STORE = os.path.expanduser("~/.claude/plugins/store")
INDEX_SESSIONS = "task-session-ids"


class ErreurDepot(Exception):
    """Le dépôt ou sa roadmap ne se lisent pas : aucun suivi ne vaut."""


# ---------------------------------------------------------------- analyse (pure)


def lire_ligne(texte, prefixe=None):
    """Une ligne de roadmap en `{"close", "libelle", "cles", "brut"}`, ou None. Seul le dernier bloc entre accents
    graves (`[axe | clé:valeur | …]`) fait foi ; le libellé peut citer d'autres blocs. Avec `prefixe`, celui du projet,
    un `id:` d'un autre préfixe reste tel quel (« AB-12 ») : ce n'est pas un numéro d'ici."""
    m = LIGNE.match(texte.rstrip())
    if not m:
        return None
    reste = m.group(2)
    if not reste.endswith("]`"):
        return None
    i = reste.rfind("`[")
    if i < 0:
        return None
    cles = {}
    axe = ""
    for n, champ in enumerate(reste[i + 2:-2].split("|")):
        champ = champ.strip()
        if n == 0 and ":" not in champ:
            axe = champ
        if ":" in champ:
            k, v = champ.split(":", 1)
            cles[k.strip()] = v.strip()
    return {"close": m.group(1) != " ", "libelle": reste[:i].strip(), "cles": numeros.normaliser_champs(cles, prefixe), "axe": axe, "brut": texte.rstrip()}


def lignes_cloud(texte_roadmap, prefixe=None):
    """Les lignes non cochées, prises (`branche:`), avec `lieu:cloud` (cette valeur seule) : id, nom, branche."""
    rendu = []
    for brut in texte_roadmap.splitlines():
        ligne = lire_ligne(brut, prefixe)
        if not ligne or ligne["close"]:
            continue
        c = ligne["cles"]
        if c.get("lieu") != "cloud" or not c.get("branche"):
            continue
        try:
            ident = int(c.get("id", ""))
        except ValueError:
            continue
        rendu.append({"id": ident, "nom": c.get("nom") or ligne["libelle"], "branche": c["branche"]})
    return rendu


def titre_id(titre, prefixe=None):
    """Le numéro de tâche d'un titre de PR (#445), ou None : « #N » en tête, « (#N) » en fin et, depuis #621, « N · » nu
    en tête et « (id:N) » en fin. None quand le numéro porte un autre préfixe que `prefixe`, celui du projet. Même règle
    que `cloudTitleId` du panneau."""
    if not isinstance(titre, str):
        return None
    m = TITRE_TETE.match(titre) or TITRE_NU.match(titre) or TITRE_FIN.search(titre) or TITRE_ID_FIN.search(titre)
    if not m:
        return None
    lu = re.search(r"([A-Z]{2,4})-[1-9]", m.group(0))
    if lu and prefixe and lu.group(1) != prefixe:
        return None
    return int(m.group(1))


def _date(texte):
    try:
        return datetime.datetime.strptime(texte, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=datetime.timezone.utc).timestamp()
    except (TypeError, ValueError):
        return None


def lignes_rattachees(texte_roadmap, prs, maintenant, tenues=frozenset(), prefixe=None):
    """Les tâches ouvertes non prises (sans `branche:`) qu'une PR rattache par le « #N » de son titre (#445) ou, depuis
    #621, par sa branche, celle que le brief a donnée (`branche_cloud` du `nom:` de la ligne, sinon de son libellé) : id,
    nom, branche de la PR. Pas une PR d'un fork, ni celle d'une branche qu'une ligne porte déjà ; l'ouverte l'emporte, sinon
    la plus récente ; une close de plus de 7 jours ne rattache plus. `tenues` : les numéros des tâches qu'une session
    du Mac porte (`tenues_mac`), qu'aucune PR ne rattache (#573 : les correctifs de #510, ouverts par sa session du Mac
    archivée, la listaient en session cloud). #782 : ou par la clôture que demande son dernier compte rendu
    (`id_cloture_demandee`). Même règle que `cloudAdopted` du panneau, et `closureAsks` de reveil-cloud.ts."""
    libres, prises, par_branche = {}, set(), {}
    for brut in texte_roadmap.splitlines():
        ligne = lire_ligne(brut, prefixe)
        if not ligne:
            continue
        c = ligne["cles"]
        if c.get("branche"):
            prises.add(c["branche"])
            continue
        if ligne["close"]:
            continue
        try:
            ident = int(c.get("id", ""))
        except ValueError:
            continue
        if ident not in tenues:
            libres[ident] = c.get("nom") or ligne["libelle"]
            par_branche.setdefault(branche_cloud(libres[ident], ident), ident)
    meilleure, demandees = {}, {}
    for p in prs if isinstance(prs, list) else []:
        if not isinstance(p, dict) or p.get("isCrossRepository"):
            continue
        tete = p.get("headRefName")
        ouverte = p.get("state") == "OPEN"
        # #782 : la PR dont le dernier compte rendu demande la clôture d'une ligne libre s'y rattache, quels que soient son
        # titre et sa branche (PR 1003 d'adBricks, titrée #667, pour #738) ; ouverte, ou demande de 7 jours au plus.
        comptes = _comptes_rendus(p)
        demande = id_cloture_demandee(comptes[-1].get("body")) if comptes else None
        if demande in libres and isinstance(tete, str) and tete and tete not in prises:
            quand = _date(comptes[-1].get("createdAt"))
            if ouverte or (quand is not None and maintenant - quand <= ADOPTION_S):
                rang = (1 if ouverte else 0, quand if quand is not None else float("-inf"))
                if demande not in demandees or rang > demandees[demande][0]:
                    demandees[demande] = (rang, tete)
        ident = titre_id(p.get("title"), prefixe)
        if ident not in libres and isinstance(tete, str):
            ident = par_branche.get(tete)
        if ident not in libres or not isinstance(tete, str) or not tete or tete in prises:
            continue
        quand = _date(p.get("createdAt"))
        if not ouverte and (quand is None or maintenant - quand > ADOPTION_S):
            continue
        rang = (1 if ouverte else 0, quand if quand is not None else float("-inf"))
        if ident not in meilleure or rang > meilleure[ident][0]:
            meilleure[ident] = (rang, tete)
    for ident, choix in demandees.items():  # le titre ou la branche l'emportent
        meilleure.setdefault(ident, choix)
    return [{"id": i, "nom": libres[i], "branche": meilleure[i][1], "rattachee": True} for i in sorted(meilleure)]


def _prs_titrees(prs, prefixe):
    """(numéro du titre, branche, PR) des PR ouvertes, hors fork, dont le titre nomme une task d'ici, par `createdAt`."""
    ouvertes = [p for p in (prs if isinstance(prs, list) else []) if isinstance(p, dict)
                and p.get("state") == "OPEN" and not p.get("isCrossRepository")
                and isinstance(p.get("headRefName"), str) and p["headRefName"]]
    for p in sorted(ouvertes, key=lambda p: p.get("createdAt") or ""):
        ident = titre_id(p.get("title"), prefixe)
        if ident is not None:
            yield ident, p["headRefName"], p


def autres_prs(texte_roadmap, prs, lignes, prefixe=None):
    """RM-443 : les PR de plus des lignes cloud suivies (`lignes` : prises et rattachées), une entrée `{"id", "nom",
    "branche", "autre": True}` par PR ouverte, hors fork, titrée du numéro de la ligne, sur une branche que ni cette
    ligne ni aucune `branche:` de la roadmap ne porte. Jumelle de `cloudExtraHeads` de hooks/parse.ts."""
    noms = {l["id"]: l["nom"] for l in lignes}
    vues = branches_prises(texte_roadmap) | {l["branche"] for l in lignes}
    rendu = []
    for ident, tete, _ in _prs_titrees(prs, prefixe):
        if ident in noms and tete not in vues:
            vues.add(tete)
            rendu.append({"id": ident, "nom": noms[ident], "branche": tete, "autre": True})
    return rendu


def _cloture(fait):
    """(date et heure locales, avec heure) d'un `fait:` (« 2026-12-25 » ou « 2026-12-25 20:11 »), ou None."""
    for forme, avec_heure in (("%Y-%m-%d %H:%M", True), ("%Y-%m-%d", False)):
        try:
            return datetime.datetime.strptime(fait or "", forme), avec_heure
        except ValueError:
            continue
    return None


def _apres_cloture(cree, cloture):
    """La PR (`createdAt`, UTC) est-elle née après la clôture, en heure locale ? Sans heure dans `fait:`, seulement
    si son jour local suit celui de `fait:`."""
    quand = _date(cree)
    if quand is None:
        return False
    locale = datetime.datetime.fromtimestamp(quand)
    moment, avec_heure = cloture
    return locale > moment if avec_heure else locale.date() > moment.date()


def lignes_reprises(texte_roadmap, texte_fait, prs, maintenant, prefixe=None):
    """RM-443 : les lignes closes `lieu:cloud` depuis moins de 7 jours qu'une PR ouverte après leur clôture, titrée de
    leur numéro, reprend : une entrée `{"id", "nom", "branche", "reprise_close": True}` par PR. Pas une ligne que
    ROADMAP.md porte encore ouverte, ni une branche qu'une de ses lignes tient. Jumelle de `resumedClosed` de
    hooks/parse.ts."""
    ouvertes = set()
    for brut in texte_roadmap.splitlines():
        ligne = lire_ligne(brut, prefixe)
        if ligne and not ligne["close"]:
            ouvertes.add(ligne["cles"].get("id"))
    closes, maintenant_local = {}, datetime.datetime.fromtimestamp(maintenant)
    for brut in texte_fait.splitlines():
        ligne = lire_ligne(brut, prefixe)
        if not ligne:
            continue
        c = ligne["cles"]
        cloture = _cloture(c.get("fait"))
        if c.get("lieu") != "cloud" or not cloture or c.get("id") in ouvertes:
            continue
        moment, avec_heure = cloture
        age = maintenant_local - moment if avec_heure else maintenant_local.date() - moment.date()
        if age >= datetime.timedelta(days=7):
            continue
        try:
            closes[int(c.get("id", ""))] = (c.get("nom") or ligne["libelle"], cloture)
        except ValueError:
            continue
    vues, rendu = branches_prises(texte_roadmap), []
    for ident, tete, p in _prs_titrees(prs, prefixe):
        if ident in closes and tete not in vues and _apres_cloture(p.get("createdAt"), closes[ident][1]):
            vues.add(tete)
            rendu.append({"id": ident, "nom": closes[ident][0], "branche": tete, "reprise_close": True})
    return rendu


def premiere_phrase(corps):
    """La première phrase d'un commentaire, sans le Markdown de tête (`**`, `#`, `>`), ou « »."""
    for ligne in (corps or "").splitlines():
        ligne = ligne.replace("*", "").strip().lstrip("#> ").strip()
        if not ligne:
            continue
        m = re.search(r"[.!?…](\s|$)", ligne)
        return ligne[:m.start() + 1].strip() if m else ligne
    return ""


def _controles(pr):
    """(rouge, en cours) d'après `statusCheckRollup` : des CheckRun (status, conclusion) et des StatusContext (state)."""
    rouge = attente = False
    for c in pr.get("statusCheckRollup") or []:
        etat = (c.get("state") or "").upper()
        conclusion = (c.get("conclusion") or "").upper()
        if conclusion in ROUGES or etat in ROUGES:
            rouge = True
        elif etat in EN_ATTENTE or (etat == "" and conclusion == ""):
            attente = True
    return rouge, attente


def _tete(corps):
    """La première ligne non vide d'un commentaire, sans Markdown (`*`, `_`, `>`, `#` de titre) ni accents, en minuscules
    (même lecture que `headLine` de hooks/reveil-cloud.ts)."""
    for ligne in (corps or "").splitlines():
        ligne = ligne.replace("*", "").replace("_", "").strip()
        ligne = re.sub(r"^[>\s]+", "", ligne)
        ligne = re.sub(r"^#+\s+", "", ligne).strip()
        if ligne:
            sans = unicodedata.normalize("NFD", ligne)
            return "".join(c for c in sans if not unicodedata.combining(c)).lower()
    return ""


MARQUE_MAESTRO = "<!-- roadmap:maestro -->"  # la marque invisible qui finit chaque commentaire de Maestro (#721)
MARQUE_GARDIEN = "<!-- roadmap:gardien -->"  # celle du gardien de Maestro (#721)
# Le corps, espaces de fin retirés, finit exactement par une marque : une citation au milieu ou entre accents graves ne compte pas.
MARQUE_EN_FIN = re.compile(r"<!--\s*roadmap:(?:maestro|gardien)\s*-->\s*\Z")


def commentaire_maestro(corps):
    """Vrai quand le commentaire est de Maestro et non de la session (#580) : Maestro commente sous le même compte
    GitHub que la session (PR 156 de #566, « Maestro → session de #566 : … » ; PR 164). Il l'est quand le corps finit par
    la marque invisible `MARQUE_MAESTRO` ou `MARQUE_GARDIEN` (#721 : « Ordre de fusion (Maestro, par le gardien) … » ou
    « #710 (PR 261) est fusionnée » cachaient une « prête » faute de début reconnu), ou quand sa première ligne commence
    par « Maestro » ou « Gardien », par « ligne close par Maestro » (#483) ou par « #N publiée » (#409) : les anciens
    commentaires sans marque. Jumelle de `isMaestroComment` de hooks/reveil-cloud.ts."""
    if isinstance(corps, str) and MARQUE_EN_FIN.search(corps):
        return True
    t = _tete(corps)
    return bool(re.match(r"(maestro|gardien)\b", t) or t.startswith("ligne close par maestro")
                or re.match(r"(?:#|[a-z]{2,4}-)\d+\s+publiee\b", t))


_NUMERO_EN_TETE = re.compile(r"^(?:#|[a-z]{2,4}-)\d+\s*[·:-]?\s*")


def _ligne_etat(corps):
    """La ligne d'un commentaire qui porte son état, sans Markdown ni accents : la première ; sinon (RM-870, PR 320),
    sous un verdict tout en gras qui ne dit pas d'état, la suivante, quand elle s'ouvre par un état suivi d'un « : »,
    d'une parenthèse ou de sa fin. Un verdict « En cours » a déjà dit l'état ; une ligne citée (`>`) ne compte pas.
    Jumelle de `stateLine` de hooks/reveil-cloud.ts."""
    premiere = _tete(corps)
    lignes = [l.strip() for l in (corps or "").split("\n") if l.strip()]
    if len(lignes) < 2 or not re.match(r"\*\*[^*]+\*\*$", lignes[0]) or lignes[1].startswith(">"):
        return premiere
    dit = _NUMERO_EN_TETE.sub("", premiere)
    if dit.startswith(("en cours",) + tuple(MOTS_ETAT)):
        return premiere
    seconde = _tete(lignes[1])
    if re.match(r"(?:%s)\s*(?:[:,.(]|$)" % "|".join(MOTS_ETAT), _NUMERO_EN_TETE.sub("", seconde)):
        return seconde
    return premiere


def mot_du_compte_rendu(corps):
    """L'état que dit la session en tête de son compte rendu (`_ligne_etat`) : « prête », « bloquée », « attend une réponse », ou None.
    Un « #N » de tête se tolère (« #576 attend une réponse, PR 164 »). Sinon (#621), la dernière ligne ENTIÈRE du bloc de
    fin de la forme « #N prête à fusionner, PR M » (ou « bloquée », « attend une réponse »), sans Markdown ni accents :
    la première phrase d'un compte rendu ne dit pas toujours l'état (« L'étude #428 est livrée … »). Une ligne citée
    (`>`) ne compte pas. Jumelle de `wakeWordOf` de reveil-cloud.ts."""
    t = _NUMERO_EN_TETE.sub("", _ligne_etat(corps))
    for debut, mot in (("attend une reponse", "attend une réponse"), ("bloquee", "bloquée"),
                       ("prete a fusionner", "prête")):
        if t.startswith(debut):
            return mot
    trouve = None
    for ligne in (corps or "").splitlines():
        if ligne.strip().startswith(">"):
            continue
        ligne = unicodedata.normalize("NFD", ligne.replace("*", "").replace("_", "").strip())
        m = LIGNE_ETAT.match("".join(c for c in ligne if not unicodedata.combining(c)).lower())
        if m:
            trouve = MOTS_ETAT[m.group(1)]
    return trouve


CLOTURE_DEMANDEE = re.compile(r"(?:^|[^a-z])cloture de la ligne (?:#(?:[a-z]{2,4}-)?|[a-z]{2,4}-)([1-9]\d*)(?!\d)")


def id_cloture_demandee(corps):
    """#782 (cas #738 d'adBricks, 2026-12-17) : le numéro de la ligne dont un commentaire demande la clôture, « attend une
    réponse : clôture de la ligne #N » (la forme que donne le brief, #761). Il faut le mot « attend une réponse »
    (`mot_du_compte_rendu`) et la demande sur la ligne qui le porte (`_ligne_etat`), sans accents ni majuscules ; « #N » sans chiffres (le
    gabarit) ne compte pas. None sinon. Jumelle de `closureAskId` de hooks/reveil-cloud.ts."""
    if mot_du_compte_rendu(corps) != "attend une réponse":
        return None
    m = CLOTURE_DEMANDEE.search(_ligne_etat(corps))
    return int(m.group(1)) if m else None


def point_de_reprise(corps):
    """Le bloc `**Point de reprise**` d'un commentaire de PR (#678) : une ligne « Point de reprise » (Markdown, `>` et
    deux-points tolérés), puis des puces « Question : », « Où : » / « Branche : » / « Dossier : », « Ensuite : » /
    « Étape suivante : » (casse libre). Le bloc s'arrête à la première ligne ni puce ni vide après les puces. Rend
    `{"question", "ou", "ensuite"}` des seules clés trouvées, ou None sans bloc ou sans question."""
    trouve, dans_bloc, puces = {}, False, False
    for ligne in (corps or "").splitlines():
        if not dans_bloc:
            dans_bloc = bool(TETE_REPRISE.match(ligne))
            continue
        if not ligne.strip(" >"):
            continue
        m = PUCE_REPRISE.match(ligne)
        if not m:
            if puces:
                break
            continue
        puces = True
        cle = CLES_REPRISE.get(m.group(1).strip().lower())
        if cle and m.group(2) and cle not in trouve:
            trouve[cle] = m.group(2)
    return trouve if trouve.get("question") else None


def _comptes_rendus(pr):
    """Les commentaires de l'auteur de la PR (le compte par lequel la session pousse), hors Maestro, dans l'ordre. Seul
    l'auteur parle pour la session : le commentaire d'un tiers ne passe pas pour son compte rendu."""
    auteur = ((pr.get("author") or {}).get("login")) or None
    return [c for c in (pr.get("comments") or [])
            if isinstance(c, dict) and auteur and (c.get("author") or {}).get("login") == auteur
            and not commentaire_maestro(c.get("body"))]


def _pret_depuis(commentaires):
    """La date ISO du dernier compte rendu qui dit « prête », ou None (#621)."""
    for c in reversed(commentaires):
        if mot_du_compte_rendu(c.get("body")) == "prête":
            return c.get("createdAt")
    return None


def _a_qui(pr, regles):
    """`permissions` (#808), `protections` et `risque` (RM-844) d'une entrée : pourquoi sa fusion revient à la personne ;
    `relecture` (RM-890) : au gardien, après une relecture de sécurité. Sans raison pour la personne et avec plus de
    fichiers que lus, `coupee` (lus, total), que `_lire_le_reste` consomme (RM-886)."""
    pourquoi = qui_fusionne(pr, regles)
    rendu = {cle: pourquoi == cle for cle in ("permissions", "protections", "risque", "relecture")}
    lus, total = len(pr.get("files") or []), pr.get("changedFiles")
    if pourquoi in (None, "relecture") and isinstance(total, int) and total > lus:
        rendu["coupee"] = (lus, total)
    return rendu


def _lire_le_reste(t, depot, repo, run):
    """RM-886 : retire `coupee` de l'entrée ; prête, tous les fichiers de sa PR se lisent, anciens noms compris. La
    liste reste incomplète (lecture en échec, ou GitHub qui s'arrête à 3 000) sans raison trouvée : `partielle`."""
    coupee = t.pop("coupee", None)
    if not coupee or t.get("mot") != mot_pr("prête")[0]:
        return
    lus, total = coupee
    fichiers, page = [], 1
    try:
        while True:
            lot = json.loads(run(["gh", "api", "repos/%s/pulls/%s/files?per_page=100&page=%d"
                                  % (t.get("depot") or repo, t["numero"], page)], depot))
            if not isinstance(lot, list):
                break
            fichiers += [f for f in lot if isinstance(f, dict)]
            if len(lot) < 100:
                break
            page += 1
    except (OSError, subprocess.SubprocessError, ValueError):
        pass
    chemins = [{"path": f.get(cle)} for f in fichiers for cle in ("filename", "previous_filename")]
    t.update(_a_qui({"files": chemins}, regles_du_projet(depot)))
    if not _a_la_main_de_la_personne(t) and len(fichiers) < total:
        t["partielle"], t["relecture"] = True, False
        t["detail"] = ("pas lue en entier (%d fichiers sur %d) : controle_prete.py dit à qui revient la fusion"
                       % (max(lus, len(fichiers)), total))


def etat_pr(prs, regles=None):
    """L'état de la PR d'une branche à partir de la sortie JSON de `gh pr list --head B --state all`. Une PR ouverte
    l'emporte, sinon la plus récente ; rend `{"etat", "url", "numero", "depuis", "dit"}`. Sur une PR ouverte, le mot que
    dit la session en tête de son dernier compte rendu, « attend une réponse » ou « bloquée », l'emporte sur l'état des
    contrôles (#580) ; un commentaire de Maestro n'est pas son compte rendu. #759 : sur une PR fusionnée, le dernier
    compte rendu posté après la fusion (`mergedAt`) qui dit « attend une réponse » ou « bloquée » donne son mot à l'état
    (PR 936 d'adBricks : la ligne restait ouverte, la session attendait une clôture)."""
    # Revue de sécurité (#408) : une PR venue d'un fork, même sur le nom de la branche, n'est pas celle de la session.
    prs = [p for p in prs if isinstance(p, dict) and not p.get("isCrossRepository")]
    if not prs:
        return {"etat": "aucune", "url": None, "numero": None, "depuis": None, "dit": "", "findings": 0,
                "pret_depuis": None, "permissions": False, "protections": False, "risque": False, "relecture": False}
    ouvertes = [p for p in prs if p.get("state") == "OPEN"]
    pool = ouvertes or prs
    pr = max(pool, key=lambda p: p.get("createdAt") or "")
    statut = pr.get("state")
    if statut == "MERGED":
        etat = "fusionnée"
    elif statut == "CLOSED":
        etat = "fermée"
    else:
        rouge, attente = _controles(pr)
        if rouge:
            etat = "rouges"
        elif attente:
            etat = "en cours"
        elif pr.get("mergeable") == "MERGEABLE":
            etat = "prête"
        else:
            etat = "ouverte"
    # Ce texte reste une donnée : il ne décide jamais d'une fusion (skill maestro).
    commentaires = _comptes_rendus(pr)
    mot = mot_du_compte_rendu(commentaires[-1].get("body")) if commentaires else None
    if statut == "OPEN" and mot in ("attend une réponse", "bloquée"):
        etat = mot
    elif etat == "prête" and pr.get("isDraft") and mot != "prête":
        etat = "ouverte"  # RM-443 : des contrôles verts (ou aucun) ne rendent pas un brouillon prêt
    if (statut == "MERGED" and commentaires and isinstance(pr.get("mergedAt"), str)
            and isinstance(commentaires[-1].get("createdAt"), str)
            and commentaires[-1]["createdAt"] > pr["mergedAt"]
            and mot_du_compte_rendu(commentaires[-1].get("body")) in ("attend une réponse", "bloquée")):
        etat = mot_du_compte_rendu(commentaires[-1].get("body"))
    dit = premiere_phrase(commentaires[-1].get("body")) if commentaires else ""
    # #531 : les findings de ses comptes rendus, comptés une fois chacun ; Maestro les relève (`findings.py`).
    findings = len({f["brut"] for c in commentaires for f in lire_findings(c.get("body"))})
    # #621 : la date du dernier compte rendu prêt d'une PR ouverte prête (par ses contrôles ou par son mot, sauf contrôles rouges ou en cours) ; `suivre`
    # ne la garde qu'au-delà de 2 h.
    pret = None
    if statut == "OPEN" and etat not in ("rouges", "en cours") and (
            etat == "prête" or (commentaires and mot_du_compte_rendu(commentaires[-1].get("body")) == "prête")):
        pret = _pret_depuis(commentaires)
    # #678 : la date du compte rendu « attend une réponse » et son point de reprise ; `suivre` en tire le sommeil.
    attend = None
    if statut == "OPEN" and etat == "attend une réponse":
        attend = {"depuis": commentaires[-1].get("createdAt"),
                  "reprise": point_de_reprise(commentaires[-1].get("body")) is not None}
    return {"etat": etat, "url": pr.get("url"), "numero": pr.get("number"), "depuis": pr.get("createdAt"), "dit": dit,
            "findings": findings, "pret_depuis": pret, "attend": attend, **_a_qui(pr, regles)}


# Le cloud a calé (#416) : la session se dit bloquée par sa VM (environnement, quota, outil absent, réseau), pas
# par une question. Maestro replie alors la tâche sur le Mac (`repli_mac.py`), sa branche gardée.
CALEE = re.compile(r"environnement|quota|limite d'usage|usage|outil absent|introuvable|absent|vm\b|réseau|reseau|"
                   r"installation|non installé|command not found")


def calee(dit):
    """Vrai quand le compte rendu de la session cloud dit qu'elle est bloquée par le cloud lui-même."""
    t = (dit or "").strip().lower()
    return t.startswith("bloquée") and bool(CALEE.search(t))


# ---------------------------------------------------------------- entrées-sorties


def run_gh(cmd, cwd):
    """Lance la commande et rend sa sortie ; lève si elle échoue, est absente ou dépasse le délai."""
    return subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True, timeout=DELAI).stdout


def _chemin_roadmap(depot):
    for rel in (os.path.join("roadmap", "ROADMAP.md"), "ROADMAP.md"):
        chemin = os.path.join(depot, rel)
        if os.path.isfile(chemin):
            return chemin
    raise ErreurDepot("roadmap introuvable dans %s" % depot)


def lire_roadmap(depot):
    with open(_chemin_roadmap(depot), encoding="utf-8") as f:
        return f.read()


def lire_fait(depot):
    """ROADMAP-fait.md, à côté de ROADMAP.md ; « » absent ou illisible."""
    try:
        with open(os.path.join(os.path.dirname(_chemin_roadmap(depot)), "ROADMAP-fait.md"), encoding="utf-8") as f:
            return f.read()
    except (OSError, UnicodeDecodeError):
        return ""


DEPOT_GITHUB = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*$")
ADRESSE_GITHUB = re.compile(
    r"^(?:git@github\.com:|(?:ssh://git@|https?://|git://)github\.com[:/])"
    r"([A-Za-z0-9][A-Za-z0-9_.-]*)/([A-Za-z0-9][A-Za-z0-9_.-]*?)(?:\.git)?/?$"
)


def depot_github(depot):
    """`owner/repo` que nomme `depot` de DEPOT/.claude/roadmap.json (#444) ; None sans clé, ou valeur douteuse."""
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            v = json.load(f).get("depot")
    except (OSError, ValueError, AttributeError):
        return None
    if not isinstance(v, str):
        return None
    v = v.strip()
    if DEPOT_GITHUB.match(v):
        return re.sub(r"\.git$", "", v)
    m = ADRESSE_GITHUB.match(v)
    return "%s/%s" % (m.group(1), m.group(2)) if m else None


def depots_suivis(depot):
    """Les `owner/repo` SECONDAIRES que nomme `depots` de DEPOT/.claude/roadmap.json (#722) : le code d'un projet peut
    vivre dans un second dépôt. Chaque entrée est validée comme `depot` (`depot_github`), les douteuses sont ignorées ;
    sans doublon (casse ignorée) ni le dépôt principal (`depot_github`), dans l'ordre ; [] sans clé ou fichier illisible."""
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            v = json.load(f).get("depots")
    except (OSError, ValueError, AttributeError):
        return []
    if not isinstance(v, list):
        return []
    principal = depot_github(depot)
    vus = {principal.lower()} if principal else set()
    rendu = []
    for entree in v:
        if not isinstance(entree, str):
            continue
        entree = entree.strip()
        if DEPOT_GITHUB.match(entree):
            repo = re.sub(r"\.git$", "", entree)
        else:
            m = ADRESSE_GITHUB.match(entree)
            repo = "%s/%s" % (m.group(1), m.group(2)) if m else None
        if repo and repo.lower() not in vus:
            vus.add(repo.lower())
            rendu.append(repo)
    return rendu


def nom_projet(depot):
    """Le nom du projet, celui des clés de l'index du store : `name` de DEPOT/.claude/roadmap.json, sinon le nom du
    dossier (même règle que le panneau, `parseProjectConfig`)."""
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            v = json.load(f).get("name")
    except (OSError, ValueError, AttributeError):
        v = None
    return v if isinstance(v, str) and v else os.path.basename(os.path.abspath(depot))


def tenues_mac(depot, store=None):
    """Les numéros des tâches du projet qu'une session du Mac porte, archivées comprises (#573) : les clés
    `<projet>:<id>` de l'index `task-session-ids`, dans chaque copie du store du plugin (`roadmap_*.json`). Une session
    cloud n'y entre jamais : le panneau ne le remplit que de `list_sessions`. Store absent ou illisible (une VM, un
    Mac sans le plugin) : aucune, rien ne lève."""
    store = STORE if store is None else store
    tete, rendu = nom_projet(depot) + ":", set()
    try:
        noms = sorted(os.listdir(store))
    except OSError:
        return rendu
    for nom in noms:
        if not (nom.startswith("roadmap_") and nom.endswith(".json")):
            continue
        try:
            with open(os.path.join(store, nom), encoding="utf-8") as f:
                index = json.load(f).get(INDEX_SESSIONS)
        except (OSError, ValueError, AttributeError):
            continue
        if isinstance(index, dict) and isinstance(index.get("value"), dict):
            index = index["value"]
        for cle in index if isinstance(index, dict) else ():
            if isinstance(cle, str) and cle.startswith(tete) and cle[len(tete):].isdigit():
                rendu.add(int(cle[len(tete):]))
    return rendu


def prs_relevees(depot):
    """Les numéros des PR relevées une fois fusionnées ou fermées (#558) : les traces du registre des findings.
    Registre absent ou illisible : aucune."""
    from findings import FINIE, REGISTRE, est_trace

    for rel in ("roadmap", ""):
        try:
            with open(os.path.join(depot, rel, REGISTRE), encoding="utf-8") as f:
                registre = json.load(f)
        except (OSError, ValueError):
            continue
        # RM-443 : la trace d'une PR d'un autre dépôt (`depot`) ne dit rien de la PR d'ici de même numéro.
        return {e["pr"] for e in registre
                if isinstance(e, dict) and est_trace(e) and not e.get("depot") and e.get("etat") in FINIE} \
            if isinstance(registre, list) else set()
    return set()


def pr_de(depot, branche, run, repo=None):
    cmd = ["gh", "pr", "list", "--head", branche, "--state", "all", "--limit", "20", "--json", CHAMPS]
    if repo:
        cmd += ["-R", repo]
    try:
        prs = json.loads(run(cmd, depot))
    except (OSError, subprocess.SubprocessError, ValueError):
        return {"etat": "inconnu", "url": None, "numero": None, "depuis": None, "dit": "", "findings": 0,
                "pret_depuis": None}
    if not isinstance(prs, list):
        return {"etat": "inconnu", "url": None, "numero": None, "depuis": None, "dit": "", "findings": 0,
                "pret_depuis": None}
    return etat_pr(prs, regles_du_projet(depot))


def pr_de_depots(depot, branche, run, repo, secondaires):
    """La PR d'une branche : le dépôt principal d'abord, puis chaque secondaire tant qu'aucune n'est trouvée (#722) ;
    l'entrée trouvée dans un secondaire porte `depot`. Rien trouvé : l'état du principal."""
    premier = pr_de(depot, branche, run, repo)
    if premier["numero"] is not None:
        return premier
    for second in secondaires:
        e = pr_de(depot, branche, run, second)
        if e["numero"] is not None:
            return dict(e, depot=second)
    return premier


def _marquees(prs, second):
    """Les PR lues sur un dépôt secondaire, chacune marquée de son `depot` (#722)."""
    return [dict(p, depot=second) if isinstance(p, dict) else p for p in prs]


def titres_prs(depot, run, repo=None):
    """Les PR du dépôt avec leur titre (#445), lues sur `repo` s'il est nommé (#444) ; [] si `gh` ne répond pas."""
    cmd = ["gh", "pr", "list", "--state", "all", "--limit", "100", "--json", CHAMPS_TITRES]
    if repo:
        cmd += ["-R", repo]
    try:
        prs = json.loads(run(cmd, depot))
    except (OSError, subprocess.SubprocessError, ValueError):
        return []
    return prs if isinstance(prs, list) else []


def prs_ouvertes(depot, run, repo=None):
    """Les PR ouvertes du dépôt avec leurs commentaires (#621) ; [] si `gh` ne répond pas, rien ne lève."""
    cmd = ["gh", "pr", "list", "--state", "open", "--limit", "100", "--json", CHAMPS_OUVERTES]
    if repo:
        cmd += ["-R", repo]
    try:
        prs = json.loads(run(cmd, depot))
    except (OSError, subprocess.SubprocessError, ValueError):
        return []
    return prs if isinstance(prs, list) else []


def _age_prete(pret_depuis, maintenant):
    """La date ISO du dernier compte rendu prêt si elle a 2 h ou plus, sinon None (#621)."""
    quand = _date(pret_depuis)
    return pret_depuis if quand is not None and maintenant - quand >= PRETE_APRES_S else None


def _sommeil(t, maintenant):
    """#678 : retire `attend` de l'entrée et, si le compte rendu « attend une réponse » a plus d'une heure, pose
    `sommeil: True` et `reprise` (le point de reprise s'y trouve-t-il)."""
    attend = t.pop("attend", None)
    quand = _date(attend["depuis"]) if attend else None
    if quand is not None and maintenant - quand > SOMMEIL_APRES:
        t["sommeil"], t["reprise"] = True, attend["reprise"]


def _orpheline(p, maintenant, regles=None):
    """L'entrée d'une PR ouverte sans ligne : son dernier compte rendu dit un état, sinon None (#621). `id` est None."""
    commentaires = _comptes_rendus(p)
    mot = mot_du_compte_rendu(commentaires[-1].get("body")) if commentaires else None
    if mot is None:
        return None
    t = {"id": None, "nom": p.get("title") or p["headRefName"], "branche": p["headRefName"], "orpheline": True,
         "etat": mot, "url": p.get("url"), "numero": p.get("number"), "depuis": p.get("createdAt"),
         "dit": premiere_phrase(commentaires[-1].get("body")),
         "findings": len({f["brut"] for c in commentaires for f in lire_findings(c.get("body"))}),
         "pret_depuis": _pret_depuis(commentaires) if mot == "prête" else None, "attend": None,
         **_a_qui(p, regles)}
    if mot == "attend une réponse":
        t["attend"] = {"depuis": commentaires[-1].get("createdAt"),
                       "reprise": point_de_reprise(commentaires[-1].get("body")) is not None}
    t["mot"], t["detail"] = mot_pr(mot)
    return t


def _a_la_main_de_la_personne(t):
    return bool(t.get("permissions") or t.get("protections") or t.get("risque"))


def _a_la_personne(t, qui, option="--merge", repo=None):
    """#808, RM-844 : une entrée prête dont la PR touche les permissions des sessions, une protection de Claude ou un
    fichier que le projet déclare à haut risque, prend le détail « à <qui> », avec la commande de fusion à lui donner (`bbrMergeNote` du
    panneau) ; une autre entrée ne change pas. `repo`, le `depot` déclaré : le dossier du projet n'est pas forcément ce
    dépôt, la commande le nomme (RM-886)."""
    if not _a_la_main_de_la_personne(t) or t.get("mot") != mot_pr("prête")[0]:
        return
    vise = t.get("depot") or repo
    cmd = "gh pr merge %s%s %s" % (t["numero"], " -R %s" % vise if vise else "", option)
    t["detail"] = "à %s : touche %s, ni Maestro ni le gardien ; %s" % (
        qui or "l'utilisateur", "les permissions des sessions (.claude/settings.json)" if t.get("permissions")
        else "les protections de Claude (hooks, .claude/roadmap.json, risque.protections)" if t.get("protections")
        else "un fichier que le projet déclare à haut risque (risque, .claude/roadmap.json)", cmd)


def _personne():
    """Le nom de la personne, comme `person()` du panneau ; à l'appel : `brief_cloud` importe ce module."""
    from brief_cloud import nom_de_la_personne
    return nom_de_la_personne()


def branches_prises(texte_roadmap):
    """Les `branche:` de toutes les lignes de la roadmap, closes comprises : la PR d'une ligne n'est jamais « sans ligne »."""
    rendu = set()
    for brut in texte_roadmap.splitlines():
        ligne = lire_ligne(brut)
        if ligne and ligne["cles"].get("branche"):
            rendu.add(ligne["cles"]["branche"])
    return rendu


def suivre(depot, run=None, maintenant=None, store=None, avec_orphelines=False, personne=None):
    """Une entrée par ligne `lieu:cloud` prise, puis par tâche non prise qu'une PR « #N » rattache (#445), sauf celle
    qu'une session du Mac porte (#573, `tenues_mac`, lu dans `store`) : id, nom, branche et l'état de sa PR ; puis les
    autres PR de ces tâches (`autres_prs`) et les closes reprises (`lignes_reprises`), sauf celles du Mac (RM-443). Avec
    `avec_orphelines` (#621), puis une entrée à `id` None (`orpheline: True`) par PR ouverte du dépôt que rien ne
    rattache (ni ligne, ni branche d'une ligne, ni titre, ni tâche du Mac) et dont le compte rendu dit un état ; les
    consommateurs d'entrées à `id` ne le demandent pas. `personne` : le nom à qui revient une PR de permissions
    (#808), lu dans roadmap-perso.json quand il n'est pas donné."""
    run = run or run_gh
    repo = depot_github(depot)
    secondaires = depots_suivis(depot)
    texte = lire_roadmap(depot)
    prefixe = numeros.prefixe_du_projet(depot)  # #813 : le nom d'une task à l'écran, « RM-413 » ou « #413 »
    cloud = lignes_cloud(texte, prefixe)
    vues = {l["id"] for l in cloud}
    quand = time.time() if maintenant is None else maintenant
    # Les appels `gh` partent en même temps (2,9 s à la suite, audit #514), en deux phases : les titres et la
    # PR de chaque ligne cloud ; puis la PR de chaque rattachée, qui dépend des titres. `map` garde l'ordre des lignes.
    with ThreadPoolExecutor(max_workers=max(1, min(MAX_FILS, len(cloud) + 2 * (1 + len(secondaires))))) as pool:
        futur_titres = pool.submit(titres_prs, depot, run, repo)
        futur_ouvertes = pool.submit(prs_ouvertes, depot, run, repo) if avec_orphelines else None
        # #722 : les titres et les PR ouvertes des dépôts secondaires, lus dans le même pool.
        titres_seconds = [pool.submit(titres_prs, depot, run, s) for s in secondaires]
        ouvertes_seconds = [pool.submit(prs_ouvertes, depot, run, s) for s in secondaires] if avec_orphelines else []
        etats = list(pool.map(lambda l: pr_de_depots(depot, l["branche"], run, repo, secondaires), cloud))
        titres = futur_titres.result()
        ouvertes = futur_ouvertes.result() if futur_ouvertes else []
        for s, f in zip(secondaires, titres_seconds):
            titres = titres + _marquees(f.result(), s)
        for s, f in zip(secondaires, ouvertes_seconds):
            ouvertes = ouvertes + _marquees(f.result(), s)
    rattachees = [l for l in lignes_rattachees(texte, titres, quand, prefixe=prefixe) if l["id"] not in vues]
    # Les titres s'arrêtent aux 100 dernières PR : une ouverte plus ancienne vient de la liste des ouvertes.
    autres = autres_prs(texte, titres + ouvertes, cloud + rattachees, prefixe)
    reprises = lignes_reprises(texte, lire_fait(depot), titres + ouvertes, quand, prefixe)
    tenues = None
    if rattachees or autres or reprises:  # #573 : le store ne se lit que si une PR ajouterait une entrée.
        tenues = tenues_mac(depot, store)
        rattachees, autres, reprises = ([l for l in ls if l["id"] not in tenues] for ls in (rattachees, autres, reprises))
    suite = rattachees + autres + reprises
    if suite:
        with ThreadPoolExecutor(max_workers=min(MAX_FILS, len(suite))) as pool:
            etats += list(pool.map(lambda l: pr_de_depots(depot, l["branche"], run, repo, secondaires), suite))
    rendu, relevees = [], prs_relevees(depot)
    options = {}

    def dire(t):
        """RM-886 : la suite d'une grosse PR, puis, à la personne, le détail et l'option lue une fois par dépôt."""
        nonlocal personne
        vise = t.get("depot") or repo or "{owner}/{repo}"
        _lire_le_reste(t, depot, vise, run)
        if t.get("relecture") and t.get("mot") == mot_pr("prête")[0]:
            t["detail"] = "au gardien, après une relecture de sécurité (RM-890)"
        if not _a_la_main_de_la_personne(t):
            return
        personne = _personne() if personne is None else personne
        if t.get("mot") == mot_pr("prête")[0]:
            if vise not in options:
                options[vise] = option_de_fusion(vise, run, depot)
            _a_la_personne(t, personne, options[vise], repo)

    for l, e in zip(cloud + suite, etats):
        t = dict(l, **e, **({"prefixe": prefixe} if prefixe else {}))
        # Le registre des findings est celui du dépôt principal : le numéro d'une PR d'un secondaire n'y vaut rien (#722).
        t["releve"] = t["numero"] in relevees if not t.get("depot") else None
        t["mot"], t["detail"] = mot_pr(t["etat"])
        dire(t)
        t["pret_depuis"] = _age_prete(t.get("pret_depuis"), quand)
        _sommeil(t, quand)
        rendu.append(t)
    if ouvertes:
        suivies = {t["branche"] for t in rendu} | branches_prises(texte)
        candidates = [p for p in ouvertes if isinstance(p, dict) and not p.get("isCrossRepository")
                      and p.get("state", "OPEN") == "OPEN" and isinstance(p.get("headRefName"), str)
                      and p["headRefName"] and p["headRefName"] not in suivies]
        regles = regles_du_projet(depot)
        orphelines = [(p, _orpheline(p, quand, regles)) for p in candidates]
        orphelines = [(p, t) for p, t in orphelines if t]
        for p, t in orphelines:
            if p.get("depot"):
                t["depot"] = p["depot"]
        if orphelines:
            if tenues is None:
                tenues = tenues_mac(depot, store)
            for p, t in orphelines:
                if titre_id(p.get("title"), prefixe) in tenues or titre_id(p.get("title"), prefixe) in vues:
                    continue  # la tâche d'une session du Mac (#573) ou d'une ligne cloud suivie : pas « sans ligne »
                dire(t)
                t["pret_depuis"] = _age_prete(t["pret_depuis"], quand)
                _sommeil(t, quand)
                rendu.append(t)
    return rendu


def _depuis(pret_depuis, maintenant):
    """« depuis 3 h » (heures en dessous de 48 h), puis « depuis 2 j » ; vide sans date (#621)."""
    quand = _date(pret_depuis)
    if quand is None:
        return ""
    s = max(0, (time.time() if maintenant is None else maintenant) - quand)
    return " depuis %d h" % (s // 3600) if s < 48 * 3600 else " depuis %d j" % (s // 86400)


def _texte_sommeil(t):
    """« en sommeil possible (point de reprise : oui) » (#678)."""
    return "en sommeil possible (point de reprise : %s)" % ("oui" if t.get("reprise") else "non")


def _de_depot(t):
    """« de owner/repo » pour une PR d'un dépôt secondaire (#722), vide pour le principal."""
    return " de %s" % t["depot"] if t.get("depot") else ""


def _cle(t):
    """Ce que `findings.py relever --pr` reçoit : `N`, ou `owner/repo#N` hors du dépôt principal (RM-443)."""
    return "%s#%s" % (t["depot"], t["numero"]) if t.get("depot") else t["numero"]


def ligne_texte(t, maintenant=None):
    """La ligne texte d'une entrée ; `maintenant` (secondes) sert à l'âge d'une prête (#621), l'heure courante sinon."""
    age = _depuis(t.get("pret_depuis"), maintenant)
    if t.get("orpheline"):
        parts = ["PR %s%s sans ligne" % (t["numero"], _de_depot(t)), (t["mot"] + age) if t["mot"] == "prête" else t["mot"], t["detail"]]
        if t.get("sommeil"):
            parts.append(_texte_sommeil(t))
        if t["dit"]:
            parts.append("« %s »" % t["dit"])
        if t.get("findings"):
            parts.append("%d finding%s : findings.py relever --pr %s" % (
                t["findings"], "s" if t["findings"] > 1 else "", _cle(t)))
        parts.append(t["url"] or t["branche"])
        return " · ".join(p for p in parts if p)
    parts = ["%s %s" % (numeros.etiquette(t["id"], t.get("prefixe")), t["nom"])]
    if t.get("rattachee"):
        parts.append("sans ligne prise (%s)" % t["branche"])
    if t.get("autre"):
        parts.append("autre PR (%s)" % t["branche"])
    if t.get("reprise_close"):
        parts.append("ligne close, reprise")
    mot, detail = mot_pr(t["etat"])
    propre = _a_la_main_de_la_personne(t) or t.get("relecture") or t.get("partielle")
    parts += [mot, t["detail"] if propre and t.get("detail") else detail]
    if t.get("depot"):
        parts.append("PR %s de %s" % (t["numero"], t["depot"]))
    if age and t["etat"] != "fusionnée":
        parts.append("prête" + age)
    if t.get("sommeil"):
        parts.append(_texte_sommeil(t))
    if t["etat"] not in ("aucune", "inconnu"):
        if t["dit"]:
            parts.append("« %s »" % t["dit"])
        if calee(t["dit"]):
            parts.append("calée : repli_mac.py")
        if t.get("findings"):
            parts.append("%d finding%s : findings.py relever --pr %s" % (
                t["findings"], "s" if t["findings"] > 1 else "", _cle(t)))
        elif t["etat"] in ("fusionnée", "fermée") and t.get("releve") is False and not t.get("depot"):
            parts.append("à relever avant la clôture : findings.py relever --pr %s" % t["numero"])
        if t["url"]:
            parts.append(t["url"])
    return " · ".join(parts)


def main(argv=None, run=None):
    p = argparse.ArgumentParser(description="Suivi des sessions cloud de Maestro, par leur PR.")
    p.add_argument("depot")
    p.add_argument("--json", action="store_true", dest="en_json")
    a = p.parse_args(argv)
    try:
        taches = suivre(a.depot, run=run, avec_orphelines=True)
    except ErreurDepot as e:
        print("suivi_cloud : %s" % e, file=sys.stderr)
        return 2
    if a.en_json:
        print(json.dumps(taches, ensure_ascii=False, indent=2))
    elif not taches:
        print("Aucune ligne lieu:cloud prise, ni PR « #N » d'une tâche non prise, ni PR ouverte sans ligne qui dise son état.")
    else:
        quand = time.time()
        print("\n".join(ligne_texte(t, quand) for t in taches))
    return 0


if __name__ == "__main__":
    sys.exit(main())
