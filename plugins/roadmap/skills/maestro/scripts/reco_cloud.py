#!/usr/bin/env python3
"""La cible recommandée d'une tâche (#416) : « cloud » sauf quand il y faut une ressource du Mac (le simulateur iOS,
le volet navigateur pour un vrai site, le trousseau, launchd…), avec sa raison en une ligne. Maquettes et preuve de
fidélité se font depuis le cloud depuis #409 : une tâche qui n'a besoin que d'elles part en cloud, avec sa raison à
elle (#427). Le Mac chargé ou non n'y entre pas. Maestro la lit avant de poser une carte ; BBR choisit la cible.

  python3 reco_cloud.py DEPOT ID

Lit la ligne #ID de DEPOT/roadmap/ROADMAP.md (ou DEPOT/ROADMAP.md), sa spec (`spec.md` du dossier, ou le fichier)
et sa fiche, et écrit `#ID · cloud · <raison>` ou `#ID · local · <raison>` (le lieu se dit « local », #509 ; la valeur `mac` du cache et de la carte ne change pas). Lecture seule. Code de retour 2 pour une
ligne absente ou une roadmap introuvable. Les marqueurs sont ceux de `CLOUD_MAC_MARKERS` et `CLOUD_RENDER_MARKERS`
de hooks/parse.ts, le panneau : `test_reco_cloud.py` vérifie qu'ils restent les mêmes.

Avant la règle des mots, le verdict du modèle (#430) : le panneau fait juger chaque tâche ouverte sur la tâche entière
(ligne, note, spec, fiche, fichiers nommés) et le garde dans DEPOT/.git/roadmap-reco.json ; tant que le libellé de la
ligne est celui qu'il a jugé, ce verdict répond, suivi de « (jugée sur la tâche entière) ». Sans lui (panneau fermé,
modèle indisponible, ligne changée), la règle répond, suivie de « (règle des mots : pas encore jugée) ».

La reco rend un profil de besoins (#461), liste fermée de BESOINS (celle de RECO_NEEDS du panneau) : état du Mac,
vrai rendu, ressource unique, secrets, autre dépôt (RM-443 :
lire ou essayer hors des dépôts du projet), maquettes, code seul ; le lieu en découle (`lieu_des_besoins`).

Avec `--carte` (#458), la carte que Maestro pose, en JSON : `target` « cloud » quand la reco dit cloud, « mac » sinon
(#482, #508 : le cloud est ouvert à tout projet, sans réglage ; `"sessions": "cloud"` ne règle plus rien) ; `titre` « ☁️ #ID · <nom:> » (sans
aucun signe pour le Mac, RM-862 ; l'axe devant le numéro pour une tâche de projet), coupé à 58 signes, le nom finissant par « … »,
comme `targetTitle` du panneau ; `branche`, celle que nommeront le brief
(`brief_cloud.py --branche`) et la prise (`prendre_cloud.py`) pour une carte cloud, sinon null ; `mission`, vrai pour
une carte cloud dont le travail est « projet » (#476, #508, #776) : la nature que déclare `travail` dans
DEPOT/.claude/roadmap.json (anciennes formes `cloud: "missions"` puis `mode`, sinon la détection du dossier ; même
règle que `nature_du_projet` d'onboarding.py) : « code » jamais, « hybride » si la clé de ligne `travail` vaut
`projet` ; « projet » : la clé de ligne `travail:code` ou `travail:projet` tranche, sans clé la mission ne vaut que
si le dossier n'a pas de code (`detecter_travail`), un dossier de code donnant une carte à branche (#776). Le brief
vient alors de `mission_cloud.py carte`, la ligne se prend en `qui` « mission » et `lieu:cloud`, sans branche, et
`qui` le dit ; `reco`, `besoins`, `raison` et `par` ; `impose` (RM-860), vrai quand le hook `start_session` du panneau
refuse une carte de Maestro à l'autre lieu (#465), une seule fois par task : la task est jugée, ou aucun dépôt n'est
joignable (le cloud se refuse alors toujours). Faux, « pas encore jugée » : `target` n'est qu'un conseil, les deux lieux passent.

#490 : la reco rend aussi la charge de la tâche, lue sur son libellé (`charge`) : « retouche » (un gras, une croix,
un libellé, une couleur), « lourde » (architecture, refonte, migration, contrat ; elle l'emporte), sinon « normale ».
Le modèle et l'effort en découlent (`modele`, MODELES ; la version : modeles.py) : Sonnet en high pour une retouche,
Opus en medium pour une normale, en high pour une lourde. La carte les porte (`model`, `effort`, `charge`, et `options`, les mots à
choisir dans les Options d'une carte cloud, que `start_session` ne règle pas). Les mots sont ceux de
TASK_CHARGE_MARKERS de hooks/parse.ts, les modèles ceux de CHARGE_MODELS.

#492 : le juge du panneau rend aussi la charge, sur la tâche entière (profondeur de réflexion et connecteurs à croiser
compris), champ facultatif `charge` du verdict gardé. Tant que le libellé est celui qu'il a jugé, elle l'emporte sur les
mots ; un ancien verdict sans elle, ou une valeur inconnue, laisse les mots répondre. Un projet sans dossier .git garde
son cache dans DEPOT/.claude/roadmap-reco.json.

#614 : un projet sans dépôt joignable (ni `depot` dans .claude/roadmap.json, ni remote `origin` GitHub) ne reçoit
jamais la reco cloud, le cloud ne pouvant pas prendre sa tâche : le lieu devient « mac », la raison `SANS_DEPOT`
(le texte de NO_REPO_WHY du panneau), les besoins restent ceux lus ; vaut pour la sortie texte et pour `--carte`.

RM-625 : « Autoriser le cloud » sur Off (`cloud_permis.py`), dépôt joignable ou non : lieu « mac », raison
`cloud_permis.RAISON`, besoins gardés, `impose` vrai, sans interroger git.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import json
import os
import re
import subprocess
import sys
import unicodedata

# La nature du projet (#508) se lit par onboarding.py, la même règle que le doctor et l'audit.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "onboarding", "scripts"))
import onboarding  # noqa: E402

import cloud_permis
import modeles
import numeros
import prendre_cloud
import suivi_cloud

# Le profil de besoins (#461) : chaque besoin et son lieu, dans l'ordre de RECO_NEEDS du panneau.
BESOINS = {
    "etat_mac": "mac",
    "vrai_rendu": "mac",
    "ressource_unique": "mac",
    "secrets": "mac",
    "autre_depot": "mac",
    "maquettes": "cloud",
    "code_seul": "cloud",
}
MARQUEURS = [
    {"need": "vrai_rendu", "words": ["simulateur", "simulator", "xcode", "ios\\b", "iphone"], "why": "le simulateur iOS et Xcode sont sur le Mac"},
    {"need": "vrai_rendu", "words": ["volet navigateur", "browser pane", "preview_start", "vrai site", "site reel"], "why": "le volet navigateur, pour un vrai site, est sur le Mac"},
    {"need": "secrets", "words": ["trousseau", "keychain"], "why": "les secrets et le trousseau sont sur le Mac"},
    {"need": "ressource_unique", "words": ["base locale", "appareil branche", "verrou:"], "why": "une ressource unique du Mac (verrou, base locale, appareil)"},
    {"need": "etat_mac", "words": ["launchd", "osascript", "computer-use", "reglages systeme", "installed_plugins", "plugins installes", "version chargee", "catalogue local", "claude plugin update", "main\\.log"], "why": "état du Mac (~/.claude, plugins installés, version chargée par Claude, launchd) : lisible sur le Mac seul"},
    {"need": "vrai_rendu", "words": ["au mac\\b", "sur le mac\\b", "app de bureau", "depuis le bureau"], "why": "une étape se fait au Mac, sur le bureau (Maestro, le panneau en direct) : le cloud ne la voit pas"},
]
RENDU = {"words": ["maquette", "mockup", "capture", "fidelite", "screenshot"], "why": "maquettes et preuve de fidélité : faites depuis le cloud (Artifact, capture collée, #409)"}
# RM-443 : un autre dépôt (`autre_depot`). Classes ASCII : Python et TS lisent pareil.
REF_DEPOT = re.compile(r"(?<![a-z0-9_./@~-])[a-z0-9][a-z0-9-]*/[a-z0-9](?:[a-z0-9._-]*[a-z0-9_-])?"
                       r"(?=#\d|[^a-z0-9_/.-]|\.(?:\s|$)|$)", re.ASCII)
VERBE_DEPOT = (r"\b(?:lire|relire|essayer|tester|prouver|verifier|comparer|mesurer|rejouer|se li(?:t|sent)"
               r"|s['’]essaie(?:nt)?|a lire)\b")
AUTRE_DEPOT = "la task lit ou essaie sur %s, un autre dépôt : la VM cloud n'y a pas accès sans un clic"
# #490 : la charge d'une tâche, lue sur son libellé ; « lourde » l'emporte sur « retouche », sans mot : « normale ».
CHARGES = [
    {"charge": "lourde", "words": ["architecture", "refonte", "refondre", "migration", "migrer", "concurren", "contrat", "securite", "tronc"]},
    {"charge": "retouche", "words": ["gras\\b", "libelle", "renommer", "croix", "couleur", "typo", "coquille", "faute\\b", "icone", "glyphe", "marge", "espacement", "alignement", "police", "style\\b", "cosmetique", "retouche", "reformuler"]},
]
# Le modèle et l'effort de chaque charge (CHARGE_MODELS du panneau, avec les réglages par défaut).
MODELES = {
    "retouche": (modeles.IDS["sonnet"], "high"),
    "normale": (modeles.IDS["opus"], "medium"),
    "lourde": (modeles.IDS["opus"], "high"),
}
NOMS_MODELES = {ident: modeles.NOMS[famille] for famille, ident in modeles.IDS.items()}
CACHE = "roadmap-reco.json"
# #614 : le même texte que NO_REPO_WHY du panneau (hooks/depart.ts).
SANS_DEPOT = "aucun dépôt joignable (ni depot dans .claude/roadmap.json, ni remote GitHub) : le cloud ne peut pas prendre la tâche"
LOGIQUE = "tâche de logique : ni simulateur, ni volet navigateur pour un vrai site, ni ressource du Mac"


def plier(texte):
    """Le texte en minuscules, sans accents (comme `foldText` du panneau)."""
    return "".join(c for c in unicodedata.normalize("NFD", texte) if not unicodedata.combining(c)).lower()


def charge(libelle):
    """La charge d'une tâche d'après son libellé (#490) : « lourde », « retouche » ou « normale »."""
    t = plier(libelle)
    for c in CHARGES:
        if any(re.search(r"\b" + w, t) for w in c["words"]):
            return c["charge"]
    return "normale"


def charge_de_ligne(depot, id_, libelle):
    """La charge de la ligne #id_ (#575) : celle que le modèle a jugée (#492, verdict gardé sur ce libellé), sinon les
    mots du libellé. La carte (`carte`) et le brief cloud (`brief_cloud.py`) la lisent ainsi tous deux."""
    v = verdict(depot, str(id_), libelle)
    return (v or {}).get("charge") or charge(libelle)


def modele(charge_):
    """(identifiant du modèle, effort) d'une charge (#490)."""
    return MODELES.get(charge_, MODELES["normale"])


def options(charge_):
    """Les mots des Options d'une carte cloud (#490) : « Model <nom du modèle>, Effort high »."""
    m, e = modele(charge_)
    return "Model %s, Effort %s" % (NOMS_MODELES[m], e)


def lieu_des_besoins(besoins):
    """Le lieu qui découle d'un profil (#461) : « mac » dès qu'un besoin du Mac y est, sinon « cloud »."""
    return "mac" if any(BESOINS.get(b) == "mac" for b in besoins) else "cloud"


def autre_depot(textes, siens):
    """Le dépôt autre que ceux du projet (`siens`, `owner/repo`) que la task lit ou essaie, ou None (RM-443, jumelle
    d'`otherRepoIn` du panneau). Cité en `owner/repo` (même propriétaire qu'un des siens, ou suivi de `#N`), il ne compte
    que si « fini quand » le nomme comme objet, ou si une phrase porte un verbe de lecture ou d'essai puis lui ; jamais
    dans une phrase « cross-projet ». Sans `siens`, rien : jamais « mac » faute de savoir."""
    miens = [s.lower() for s in siens]
    if not miens:
        return None
    texte = re.sub(r"[^\S\n]+", " ", plier("\n".join(textes)))
    proprietaires = {s.split("/")[0] for s in miens}
    cites = set()
    for m in REF_DEPOT.finditer(texte):
        depot = re.sub(r"\.git$", "", m.group(0))
        qui = depot.split("/")[0]
        if depot in miens or qui == "owner":
            continue
        if qui in proprietaires or re.match(r"#\d", texte[m.end():], re.ASCII):
            cites.add(depot)
    buts = [p for p in (re.split(r"[;\n]", b)[0] for b in texte.split("fini quand")[1:]) if "cross-projet" not in p]
    phrases = [p for p in re.split(r"[\n;]|\. ", texte) if "cross-projet" not in p]
    for depot in sorted(cites):
        plein = re.escape(depot)
        objet = (r"(?:\b(?:prs?|depots?|repos?|branches?|code) +(?:[a-z0-9_'’]+ +){0,2}(?:%s|%s)(?![a-z0-9_-])"
                 r"|(?<![a-z0-9_/])%s(?![a-z0-9_-]))") % (plein, re.escape(depot.split("/")[1]), plein)
        nomme = re.compile(objet, re.ASCII)
        lu = re.compile(VERBE_DEPOT + r"[^;\n]{0,80}?" + objet, re.ASCII)
        if any(nomme.search(p) for p in buts) or any(lu.search(p) for p in phrases):
            return depot
    return None


def reco(*textes, siens=()):
    """`{"lieu": "cloud"|"mac", "why": …, "besoins": [...]}` d'après le libellé et les documents de la tâche : tous les
    besoins lus, le lieu en découle, la raison est celle du premier marqueur du Mac (#461), sinon de l'autre dépôt
    (`siens` : ceux du projet, `autre_depot`)."""
    t = plier("\n".join(textes))
    trouves = [m for m in MARQUEURS if any(re.search(r"\b" + w, t) for w in m["words"])]
    besoins = []
    for m in trouves:
        if m["need"] not in besoins:
            besoins.append(m["need"])
    autre = autre_depot(textes, siens)
    if autre:
        besoins.append("autre_depot")
    if any(re.search(r"\b" + w, t) for w in RENDU["words"]):
        besoins.append("maquettes")
    if not besoins:
        besoins.append("code_seul")
    why = trouves[0]["why"] if trouves else AUTRE_DEPOT % autre if autre else (RENDU["why"] if "maquettes" in besoins else LOGIQUE)
    return {"lieu": lieu_des_besoins(besoins), "why": why, "besoins": besoins}


def _lire(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def documents(depot, cles):
    """Le texte de la spec et de la fiche de la ligne, puis du résumé `fiches/<id>.md` à côté de la roadmap (RM-443),
    ce qui s'en lit."""
    textes = []
    spec = cles.get("spec")
    if spec:
        chemin = os.path.join(depot, spec)
        textes.append(_lire(os.path.join(chemin, "spec.md")) if os.path.isdir(chemin) else _lire(chemin))
    if cles.get("fiche"):
        textes.append(_lire(os.path.join(depot, cles["fiche"])))
    if re.fullmatch(r"[\w-]+", cles.get("id") or ""):
        for dossier in (os.path.join(depot, "roadmap"), depot):
            if os.path.isfile(os.path.join(dossier, "ROADMAP.md")):
                resume = _lire(os.path.join(dossier, "fiches", "%s.md" % cles["id"]))
                if resume and resume not in textes:
                    textes.append(resume)
                break
    return textes


def chemin_cache(depot):
    """Le cache des verdicts : dans .git ; sans .git, dans .claude (#492, comme `loadRecoCache` du panneau)."""
    dossier = ".git" if os.path.isdir(os.path.join(depot, ".git")) else ".claude"
    return os.path.join(depot, dossier, CACHE)


def verdict(depot, id_, libelle):
    """Le verdict du modèle gardé par le panneau pour la ligne #id_ (#430), s'il porte sur ce libellé ; sinon None.
    Avec `charge` (#492) quand le verdict en porte une connue."""
    try:
        with open(chemin_cache(depot), encoding="utf-8") as f:
            v = json.load(f).get("recos", {}).get(id_)
    except (OSError, ValueError, AttributeError):
        return None
    if not isinstance(v, dict) or v.get("label") != libelle.strip():
        return None
    if not isinstance(v.get("why"), str) or not v["why"].strip():
        return None
    if isinstance(v.get("besoins"), list):
        # #461 : le profil fait foi, le lieu en découle ; un besoin inconnu tombe, une liste vide vaut « code seul ».
        besoins = [] if v["besoins"] else ["code_seul"]
        for b in v["besoins"]:
            if b in BESOINS and b not in besoins:
                besoins.append(b)
        if not besoins:
            return None
        r = {"lieu": lieu_des_besoins(besoins), "why": v["why"].strip(), "besoins": besoins}
    elif v.get("lieu") in ("cloud", "mac"):
        r = {"lieu": v["lieu"], "why": v["why"].strip()}
    else:
        return None
    if v.get("charge") in MODELES:
        r["charge"] = v["charge"]
    return r


def _reglages(depot):
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            r = json.load(f)
        return r if isinstance(r, dict) else {}
    except (OSError, ValueError):
        return {}


def nature_du_depot(depot):
    """La nature de DEPOT (#508) : `travail` de DEPOT/.claude/roadmap.json, sinon les anciennes formes, sinon la
    détection (`onboarding.nature_de_reglages`). La table de cas est celle de test_onboarding.py."""
    return onboarding.nature_de_reglages(_reglages(depot), lambda: onboarding.detecter_travail(depot))[0]


def mission_de_ligne(depot, ligne):
    """La ligne part-elle en mission (#508, #776) ? Selon la nature du projet :
    « code » : jamais ; « hybride » : si la clé de ligne `travail` vaut `projet` ;
    « projet » : la clé de ligne `travail:code` → non, `travail:projet` → oui ; sans clé, oui seulement si le dossier
    n'a pas de code (`onboarding.detecter_travail`) : un projet déclaré « projet » dont le dossier contient du code
    donne une carte à branche, prise au départ (cas adBricks #740 : la session avait codé et ouvert une PR sur une
    mission sans branche, la ligne n'était jamais prise)."""
    valeur = (ligne["cles"].get("travail") or "").split(",")[0].strip()
    nature = nature_du_depot(depot)
    # #780 : la règle vit dans `travail_de_ligne`, la jumelle de `taskWork` ; la détection ne part que si la ligne
    # d'un projet « projet » ne tranche pas.
    return onboarding.travail_de_ligne(nature, valeur or None,
                                       lambda: onboarding.detecter_travail(depot)[0]) == "projet"


def nom_sans_axe(axe, nom):
    """Le nom sans l'axe qui le commence (mot entier, avec son séparateur), comme `nameWithoutAxis` du panneau (#643) ;
    réduit à rien, il reste entier."""
    reste = re.sub(r"^%s(?:\s*[·:\-–]\s*|\s+)" % re.escape(axe), "", nom, flags=re.IGNORECASE).strip()
    return reste or nom


# RM-858, RM-862 : le signe en tête du titre d'une session cloud, le même que `PLACE_SIGN` du panneau ; le Mac n'en a aucun.
SIGNES = {"cloud": "\u2601\ufe0f"}


def titre_carte(id_, nom, target, axe=None, projet=False, prefixe=None):
    """Le titre de la carte, comme `sessionTitleFor` et `targetTitle` du panneau : « ☁️ #N · nom » en cloud, « #N · nom »
    au Mac (#436, RM-858, RM-862) ; pour une tâche de projet (#643) l'axe précède le numéro, « ☁️ <axe> #N · nom »."""
    axe = re.sub(r"[#·\n]", " ", axe or "").strip()[:40] if projet else ""
    signe = SIGNES["cloud"] + " " if target == "cloud" else ""
    base = "%s%s%s · %s" % (signe, axe + " " if axe else "", numeros.etiquette(id_, prefixe), nom_sans_axe(axe, nom) if axe else nom)
    return base if len(base) <= 58 else base[:57].rstrip() + "…"


def carte(depot, id_, ligne, r, par, juge, ok):
    """La carte de Maestro pour la ligne #id_ (#458) : cloud quand la reco le dit (ouvert à tout projet, #508).
    `juge` : le modèle a jugé la ligne ; `ok` : le cloud peut prendre la task (permis, dépôt joignable). `impose` (RM-860) en vient : le hook du
    panneau refuse l'autre lieu, jamais pour une ligne de travail « projet » dont le dépôt est joignable."""
    nom = ligne["cles"].get("nom") or ligne["libelle"]
    target = "cloud" if r["lieu"] == "cloud" else "mac"
    raison = r["why"]
    # #476, #508 : une ligne de travail « projet » part en mission (mission_cloud.py carte, prise en qui:mission), sans branche.
    projet = mission_de_ligne(depot, ligne)
    mission = target == "cloud" and projet
    tenue = ligne["cles"].get("branche") or ""
    carte_ = {
        "id": id_,
        "target": target,
        "titre": titre_carte(id_, nom, target, ligne.get("axe"), projet, numeros.prefixe_du_projet(depot)),
        # RM-443 : une task arrêtée repart sur la branche qu'elle tient ; un nom qui n'est pas simple n'entre dans aucune commande.
        "branche": (tenue if prendre_cloud.nom_simple(tenue) else prendre_cloud.branche_cloud(nom, id_)) if target == "cloud" and not mission else None,
        "mission": mission,
        "reco": r["lieu"],
        "besoins": r.get("besoins", []),
        "raison": raison,
        "par": par,
        "impose": not ok or (juge and not projet),
    }
    # #490 : le modèle et l'effort de la tâche ; en cloud, `options` dit ce qu'il faut choisir dans les Options.
    # #492 : la charge jugée par le modèle, sinon les mots du libellé.
    charge_ = r.get("charge") or charge(ligne["libelle"])
    carte_["charge"] = charge_
    carte_["model"], carte_["effort"] = modele(charge_)
    carte_["options"] = options(charge_)
    if mission:
        carte_["qui"] = "mission"
    return carte_


def depot_joignable(depot):
    """Le cloud peut-il joindre le dépôt de DEPOT (#614) ? `depot` de .claude/roadmap.json, sinon un remote `origin`
    qui est une adresse GitHub. Git absent, pas de .git, erreur ou délai de 5 s : non."""
    if suivi_cloud.depot_github(depot):
        return True
    try:
        sortie = subprocess.run(["git", "-C", depot, "remote", "get-url", "origin"], capture_output=True, text=True,
                                timeout=5, check=True).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return False
    return bool(suivi_cloud.ADRESSE_GITHUB.match(sortie))


def depots_du_projet(depot):
    """Les `owner/repo` du projet de DEPOT : le principal (`depot` de .claude/roadmap.json, sinon le remote `origin`)
    puis `depots` ; [] sans principal (RM-443)."""
    principal = suivi_cloud.depot_github(depot)
    if not principal:
        try:
            sortie = subprocess.run(["git", "-C", depot, "remote", "get-url", "origin"], capture_output=True,
                                    text=True, timeout=5, check=True).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            return []
        m = suivi_cloud.ADRESSE_GITHUB.match(sortie)
        if not m:
            return []
        principal = "%s/%s" % (m.group(1), m.group(2))
    return [principal] + [d for d in suivi_cloud.depots_suivis(depot) if d.lower() != principal.lower()]


def joignable(r, ok):
    """`r` inchangé si le dépôt est joignable, sinon une copie dite locale, de raison SANS_DEPOT (#614)."""
    if ok:
        return r
    return dict(r, lieu="mac", why=SANS_DEPOT)


def coupe(r):
    """Une copie de `r` dite locale, le cloud étant coupé par la personne (RM-625)."""
    return dict(r, lieu="mac", why=cloud_permis.RAISON)


def main(argv=None):
    p = argparse.ArgumentParser(description="La cible recommandée d'une tâche : cloud ou local.")
    p.add_argument("depot")
    p.add_argument("id")
    p.add_argument("--carte", action="store_true", help="la carte à poser, en JSON (#458)")
    a = p.parse_args(argv)
    try:
        texte = suivi_cloud.lire_roadmap(a.depot)
    except suivi_cloud.ErreurDepot as e:
        print("reco_cloud : %s" % e, file=sys.stderr)
        return 2
    prefixe = numeros.prefixe_du_projet(a.depot)
    try:
        id_ = numeros.numero_du_projet(a.id.lstrip("#"), prefixe)
    except numeros.NumeroEtranger as e:
        print("reco_cloud : %s" % e, file=sys.stderr)
        return 2
    for brut in texte.splitlines():
        ligne = suivi_cloud.lire_ligne(brut)
        if ligne and ligne["cles"].get("id") == id_:
            break
    else:
        print("reco_cloud : %s : ligne absente" % numeros.etiquette(id_, prefixe), file=sys.stderr)
        return 2
    r = verdict(a.depot, id_, ligne["libelle"])
    juge = r is not None
    par = "jugée sur la tâche entière" if juge else "règle des mots : pas encore jugée"
    permis = cloud_permis.permis()
    # RM-625 : cloud coupé, git n'est pas interrogé.
    r = r or reco(ligne["libelle"], *documents(a.depot, ligne["cles"]), siens=depots_du_projet(a.depot) if permis else ())
    r = joignable(r, r["lieu"] != "cloud" or depot_joignable(a.depot)) if permis else coupe(r)
    if a.carte:
        ok = permis and depot_joignable(a.depot)
        print(json.dumps(carte(a.depot, id_, ligne, r, par, juge, ok), ensure_ascii=False))
        return 0
    print("%s · %s · %s (%s)" % (numeros.etiquette(id_, prefixe), "cloud" if r["lieu"] == "cloud" else "local", r["why"], par))
    return 0


if __name__ == "__main__":
    sys.exit(main())
