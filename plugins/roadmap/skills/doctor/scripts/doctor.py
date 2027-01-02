#!/usr/bin/env python3
"""Doctor d'un projet de code : tout ce qu'il faut pour que la roadmap, le panneau et Maestro
marchent, ligne par ligne, OK, KO ou À voir, avec la commande qui corrige.

  python3 doctor.py [DOSSIER]          le dossier du projet (défaut : le dossier courant)
  python3 doctor.py [DOSSIER] --json   le même diagnostic en JSON
  python3 doctor.py [DOSSIER] --grammaire   contrôle aussi la grammaire de chaque ligne de la roadmap (#694)
  python3 doctor.py [DOSSIER] --a-froid   contrôle aussi qu'une session sans mémoire trouve son chemin par l'entrée seule (#700)
  python3 doctor.py [DOSSIER] --jours 30 --seuil 10   la fenêtre et le seuil des hooks en échec (défaut 7 et 10, #660)

« Autoriser le cloud » sur Off (RM-625, ~/.claude/reglages-session.json) : la ligne « Cloud » est OK et le dit, sans
ligne « Permissions cloud ». Le code de retour ne change pas.

Lecture seule : il ne change rien, ni au projet ni à la machine. Il lit sur le réseau les empreintes
publiées du plugin roadmap (CHECKSUMS.txt du dépôt public, par curl, #274). Code de retour 1 s'il y a un KO.
Ce qu'il exige (outils, skills de Superpowers, skill iOS) est dans references/requis.json : la liste
des skills y suit celle que le plugin cite (hooks/parse.ts), et un test le garde.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import calendar
import glob
import hashlib
import json
import os
import pathlib
import re
import shlex
import shutil
import subprocess
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
REQUIS = os.path.join(os.path.dirname(HERE), "references", "requis.json")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), "onboarding", "scripts"))
import onboarding as ob  # noqa: E402
sys.path.insert(0, HERE)
import codex_hook  # noqa: E402
import session_app  # noqa: E402

try:  # #683 : une copie du plugin sans annuaire.py ne casse pas le doctor, la ligne « Annuaire » manque
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), "maestro", "scripts"))
    import annuaire  # noqa: E402
except ImportError:
    annuaire = None
try:  # RM-625 : une copie du plugin sans cloud_permis.py vaut un cloud permis
    import cloud_permis  # noqa: E402
except ImportError:
    cloud_permis = None
try:  # #746 : la copie unique du gardien, que la ligne « Copies hors de l'app » ne signale jamais
    import copie_gardien  # noqa: E402
except ImportError:
    copie_gardien = None

OK, KO, VOIR = "OK", "KO", "À voir"
MARQUE = {OK: "✅", KO: "❌", VOIR: "⚠️"}
IGNORES = {".git", "node_modules", ".build", "Pods", "DerivedData", "build", "dist", ".venv", "venv"}
# Le magasin de plugins de l'app de bureau, sous le home : <compte>/<org>/rpm/manifest.json.
MAGASIN = ("Library", "Application Support", "Claude", "local-agent-mode-sessions")
# Les réglages gérés de la machine (managed-settings.json, managed-settings.d/, managed-mcp.json).
GERE = "/Library/Application Support/ClaudeCode" if sys.platform == "darwin" else "/etc/claude-code"
# Le plugin intégré de sécurité de Claude Code, sous ses deux noms (#116).
SEC_DEFAULT = ("sec-default@builtin", "cc-plugin-sec-default@builtin")
# Les empreintes de chaque version, publiées avec le miroir public du plugin (#271, #274).
DEPOT_PUBLIC = "bbr21/roadmap-plugin"
CHECKSUMS_MAIN = "https://raw.githubusercontent.com/%s/main/CHECKSUMS.txt" % DEPOT_PUBLIC
CHECKSUMS_AU = "https://raw.githubusercontent.com/" + DEPOT_PUBLIC + "/%s/CHECKSUMS.txt"
COMMITS_API = "https://api.github.com/repos/%s/commits?path=CHECKSUMS.txt&per_page=100" % DEPOT_PUBLIC



DEPOT_GITHUB = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*$")
ADRESSE_GITHUB = re.compile(
    r"^(?:git@github\.com:|(?:ssh://git@|https?://|git://)github\.com[:/])"
    r"[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*?(?:\.git)?/?$"
)


def depot_valide(v):
    """`depot` de roadmap.json (#444) : la même lecture que `depotOf` du panneau."""
    return isinstance(v, str) and bool(DEPOT_GITHUB.match(v.strip()) or ADRESSE_GITHUB.match(v.strip()))

def charger_requis():
    with open(REQUIS, encoding="utf-8") as f:
        return json.load(f)


def lancer(args, cwd=None, timeout=60):
    try:
        r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return r


def ligne(statut, sujet, detail, correction=""):
    return {"statut": statut, "sujet": sujet, "detail": detail, "correction": correction}


# ---------------------------------------------------------------- machine


def outils(requis, mode="code", est_git=True):
    """Les outils du mode : en Code, git, node, python3 et gh connecté ; en Projet (#76), python3,
    et git seulement si le dossier est un dépôt."""
    if mode == "projet":
        voulus = dict(requis["projet"]["outils"])
        if est_git:
            voulus["git"] = requis["outils"]["git"]
    else:
        voulus = requis["outils"]
    out, manquants = [], []
    for nom, installe in voulus.items():
        if not shutil.which(nom):
            manquants.append((nom, installe))
    if manquants:
        out.append(ligne(KO, "Outils", "absents : " + ", ".join(n for n, _ in manquants),
                         " ; ".join(c for _, c in manquants)))
    else:
        out.append(ligne(OK, "Outils", ", ".join(voulus)))
    if mode == "projet":
        return out
    if shutil.which("gh"):
        jeton = lancer(["gh", "auth", "token"])
        if jeton is None or jeton.returncode != 0:
            out.append(ligne(KO, "GitHub CLI", "gh n'est connecté à aucun compte", "gh auth login"))
        else:
            qui = lancer(["gh", "config", "get", "-h", "github.com", "user"])
            compte = qui.stdout.strip() if qui is not None and qui.returncode == 0 else ""
            out.append(ligne(OK, "GitHub CLI", "connecté" + (" (%s)" % compte if compte else "")))
    return out


def _json(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def plugins_de_l_app(home, env=None):
    """Les plugins que charge l'app de bureau, lus dans son magasin (rpm/manifest.json), au format
    de `claude plugin list --json` avec la portée `app` ; None sans magasin lisible.

    Le magasin est celui du compte de la session (variables d'environnement d'une session de l'app),
    sinon le plus récemment mis à jour : un terminal n'a pas ces variables."""
    env = os.environ if env is None else env
    racine = os.path.join(home, *MAGASIN)
    manifestes = []
    try:
        for compte in sorted(os.listdir(racine)):
            for org in sorted(os.listdir(os.path.join(racine, compte))):
                chemin = os.path.join(racine, compte, org, "rpm", "manifest.json")
                if os.path.isfile(chemin):
                    manifestes.append(((compte, org), chemin))
    except OSError:
        return None
    voulu = (env.get("CLAUDE_CODE_ACCOUNT_UUID"), env.get("CLAUDE_CODE_ORGANIZATION_UUID"))
    lus = [(cle, chemin, _json(chemin)) for cle, chemin in manifestes]
    lus = [(cle, chemin, m) for cle, chemin, m in lus if isinstance(m, dict) and isinstance(m.get("plugins"), list)]
    if not lus:
        return None
    du_compte = [l for l in lus if l[0] == voulu]
    _, chemin, manifeste = du_compte[0] if du_compte else max(lus, key=lambda l: l[2].get("lastUpdated") or 0)
    rpm = os.path.dirname(chemin)
    out = []
    for p in manifeste["plugins"]:
        base = os.path.join(rpm, str(p.get("id", "")))
        decl = _json(os.path.join(base, ".claude-plugin", "plugin.json")) or {}
        out.append({"id": "%s@%s" % (p.get("name", "?"), p.get("marketplaceName", "?")),
                    "version": decl.get("version", "?") if isinstance(decl, dict) else "?",
                    "enabled": True, "installPath": base, "lastUpdated": p.get("updatedAt"), "scope": "app"})
    return out


def fusionner(app, terminal):
    """Les plugins de l'app d'abord ; du terminal, tout sauf sa copie `synced` des plugins de l'app,
    rafraîchie seulement au démarrage de `claude` dans un terminal, donc parfois en retard."""
    if app is None:
        return terminal
    return app + [p for p in terminal or [] if p.get("scope") != "synced"]


def lire_plugins(home):
    return fusionner(plugins_de_l_app(home), plugins_du_terminal())


def plugins_du_terminal():
    """La liste de `claude plugin list --json`, ou None quand la commande manque ou échoue."""
    if not shutil.which("claude"):
        return None
    r = lancer(["claude", "plugin", "list", "--json"], timeout=90)
    if r is None or r.returncode != 0:
        return None
    try:
        data = json.loads(r.stdout)
    except ValueError:
        return None
    return data if isinstance(data, list) else None


def _nom(p):
    return str(p.get("id", "")).split("@")[0]


def _catalogue(p):
    ident = str(p.get("id", ""))
    return ident.split("@", 1)[1] if "@" in ident else ""


def _de_l_app(p):
    """Un plugin du compte, que l'app installe et met à jour : lu dans son magasin, ou dans la
    copie `synced` du terminal quand le magasin manque."""
    return p.get("scope") in ("app", "synced")


def _source(p):
    if p.get("scope") == "app":
        return "magasin de l'app"
    if p.get("scope") == "synced":
        return "copie synced du terminal, peut-être en retard sur l'app"
    return "installé par le terminal"


def _version(p):
    return tuple(int(n) for n in re.findall(r"\d+", str(p.get("version", ""))))


def _retirer(p):
    """Le geste qui retire cette copie : dans claude.ai pour un plugin du compte, sinon au terminal."""
    if _de_l_app(p):
        return "claude.ai, Réglages, Plugins : retirer %s (plugin du compte)" % p.get("id")
    portee = p.get("scope") if p.get("scope") in ("user", "project", "local") else "user"
    return "claude plugin uninstall %s --scope %s" % (p.get("id"), portee)


def python_intercepte(plugins, which=None):
    """Un shim `python3` posé par un plugin en tête du PATH (modern-python de trailofbits, #279) :
    il refuse `python3 <script>`, la forme de toutes les skills du plugin roadmap, et avec pyenv
    réglé sur « system » les deux shims se renvoient la main sans fin. `which` : la recherche du
    `python3` de la machine, seulement quand le doctor juge les outils (sinon le PATH du test)."""
    actifs = [p for p in plugins or [] if p.get("enabled") and _nom(p) == "modern-python"]
    if actifs:
        return ligne(KO, "Python", "%s pose un shim python3 qui refuse « python3 <script> » des skills, et se fige "
                     "avec pyenv : le retirer" % ", ".join(str(p.get("id")) for p in actifs),
                     " ; ".join(_retirer(p) for p in actifs))
    trouve = which("python3") if which else None
    if trouve and "/.claude/plugins/" in trouve.replace(os.sep, "/"):
        return ligne(KO, "Python", "le python3 du PATH est le shim d'un plugin (%s) : les scripts des skills "
                     "peuvent être refusés" % trouve, "retirer le plugin qui le pose (which -a python3)")
    return None


def roadmap_en_double(roadmap):
    """Deux copies actives du plugin roadmap (#229) : le moteur renomme alors leurs options
    roadmap@<source>.<champ> (#227). On garde la copie locale (BBR, RM-412) : une publication y vaut aussitôt, alors que
    celle du compte la masque et attend sa synchro (#547) ; à défaut, la plus récente. Le doctor dit les gestes, sans
    les faire."""
    actifs = [p for p in roadmap if p.get("enabled")]
    if len(actifs) < 2:
        return None
    garde = max(actifs, key=lambda p: (not _de_l_app(p), _version(p)))
    autres = [p for p in actifs if p is not garde]
    locale = not _de_l_app(garde) and any(_de_l_app(p) for p in autres)
    detail = "%d copies actives : %s ; leurs options se renomment (roadmap@<source>.<champ>). Garder %s, %s" % (
        len(actifs), ", ".join("%s %s (%s)" % (p.get("id"), p.get("version", "?"), _source(p)) for p in actifs),
        garde.get("id"), "la copie locale : celle du compte passe devant elle et cache ses mises à jour" if locale
        else "la plus récente")
    gestes = [_retirer(p) for p in autres]
    if any(_version(p) > _version(garde) for p in autres):
        detail += " ; elle est en retard, la mettre à jour d'abord"
        gestes.insert(0, "claude plugin update %s" % garde.get("id"))
    return ligne(VOIR, "Plugin roadmap en double", detail, " ; ".join(gestes))


STORE_PLUGIN = os.path.join(".claude", "plugins", "store")
CLE_OPTIONS = "options-absentes"  # MISSING_OPTIONS_KEY de hooks/reglages.tsx


def _options_notees(dossier, home):
    """La dernière note du volet Réglages pour ce projet, dans le store de chaque copie du plugin ; None sans note."""
    notes = []
    for chemin in glob.glob(os.path.join(home, STORE_PLUGIN, "roadmap_*.json")):
        try:
            with open(chemin, encoding="utf-8") as f:
                par_projet = json.load(f).get(CLE_OPTIONS)
        except (OSError, ValueError, AttributeError):
            continue
        for projet, n in (par_projet.items() if isinstance(par_projet, dict) else ()):
            if isinstance(n, dict) and isinstance(n.get("at"), (int, float)) and os.path.realpath(projet) == os.path.realpath(dossier):
                notes.append(n)
    return max(notes, key=lambda n: n["at"]) if notes else None


def options_absentes(dossier, plugins, home):
    """Le volet Réglages n'a trouvé aucune option de roadmap dans /config (RM-412, lot F) : la cause et le geste.
    Le volet l'écrit au store et l'efface quand la liste revient ; sans note, aucune ligne."""
    note = _options_notees(dossier, home)
    if note is None:
        return None
    copies = [p for p in plugins or [] if _nom(p) == "roadmap"]
    actives = [p for p in copies if p.get("enabled")]
    racine = str(note.get("root") or "")
    # Une mise à jour change le dernier dossier (la version) : c'est la même copie.
    chargee = any(racine and os.path.dirname(racine) == os.path.dirname(str(p.get("installPath") or "")) for p in actives)
    geste = "ouvrir une nouvelle session, puis le volet Réglages : la note s'efface quand les options reviennent"
    if len(actives) > 1:
        cause, geste = "deux copies de roadmap sont actives", "régler d'abord la ligne « Plugin roadmap en double », puis " + geste
    elif copies and not actives:
        cause = "aucune copie de roadmap n'est active, la session en chargeait une hors de la liste"
        geste = "claude plugin enable %s, puis %s" % (copies[0].get("id"), geste)
    elif actives and actives[0].get("installPath") and not chargee:
        cause = "la copie chargée (%s) n'est pas la copie active (%s)" % (racine or "inconnue", actives[0]["installPath"])
    else:
        cause = "cause non trouvée, la copie chargée est bien la copie active" if chargee else "cause non trouvée"
        geste = "/reload-plugins, puis rouvrir le volet Réglages ; toujours rien : " + geste
    if note.get("error"):
        cause += " ; /config a répondu « %s »" % note["error"]
    quand = time.strftime("%d/%m à %H:%M", time.localtime(note["at"] / 1000))
    return ligne(VOIR, "Options du plugin", "le %s, /config ne listait aucun réglage de roadmap : %s" % (quand, cause), geste)


def plugins_et_skills(requis, plugins, home, skills=None, facultatif=False):
    """`skills` : les skills de méthode exigées ; par défaut celles du brief d'une session de code.
    `facultatif` (dossier sans code, #94) : le brief propose ces skills sans les exiger, donc Superpowers
    absent, éteint ou incomplet est À voir, pas KO."""
    out = []
    manque_sp = VOIR if facultatif else KO
    if plugins is None:
        out.append(ligne(VOIR, "Plugins", "liste illisible : `claude plugin list --json` ne répond pas ici",
                         "lancer le doctor depuis un terminal où la commande claude marche"))
        return out
    roadmap = [p for p in plugins if _nom(p) == "roadmap"]
    if not roadmap:
        out.append(ligne(KO, "Plugin roadmap", "absent", "l'ajouter depuis son catalogue (réglages des plugins)"))
    elif not any(p.get("enabled") for p in roadmap):
        out.append(ligne(KO, "Plugin roadmap", "installé mais éteint", "claude plugin enable %s" % roadmap[0].get("id")))
    else:
        actif = next(p for p in roadmap if p.get("enabled"))
        out.append(ligne(OK, "Plugin roadmap", "version %s (%s)" % (actif.get("version", "?"), _source(actif))))
        double = roadmap_en_double(roadmap)
        if double:
            out.append(double)

    sp = requis["superpowers"]
    trouves = [p for p in plugins if _nom(p) == sp["plugin"]]
    installer = "claude plugin marketplace add %s && claude plugin install %s@%s" % (sp["depot"], sp["plugin"], sp["catalogue"])
    if not trouves:
        out.append(ligne(manque_sp, "Superpowers",
                         "absent : facultatif dans un dossier sans code, le brief propose plan et brainstorm à la demande" if facultatif
                         else "absent : les sessions lancées citent ses skills de méthode", installer))
        return out
    actif = next((p for p in trouves if p.get("enabled")), None)
    if actif is None:
        out.append(ligne(manque_sp, "Superpowers", "installé mais éteint", "claude plugin enable %s" % trouves[0].get("id")))
        return out
    cat = _catalogue(actif)
    out.append(ligne(OK, "Superpowers", "version %s (%s, catalogue %s)" % (actif.get("version", "?"), _source(actif), cat or "?")))
    base = actif.get("installPath") or ""
    voulues = sp["skills"] if skills is None else skills
    manque = [s for s in voulues if not os.path.isfile(os.path.join(base, "skills", s, "SKILL.md"))]
    if manque:
        out.append(ligne(manque_sp, "Skills de méthode", "introuvables dans Superpowers %s : %s (renommées ou retirées ?)" % (
            actif.get("version", "?"), ", ".join(manque)),
            "claude plugin update %s ; si elles restent introuvables, mettre à jour leur liste dans le plugin roadmap "
            "(hooks/parse.ts et la skill doctor)" % actif.get("id")))
    else:
        out.append(ligne(OK, "Skills de méthode", "%d sur %d présentes" % (len(voulues), len(voulues))))
    depuis = (actif.get("lastUpdated") or "")[:10]
    if _de_l_app(actif):
        # known_marketplaces.json ne connaît que les catalogues du terminal : un plugin de l'app
        # suit le catalogue du compte, que l'app synchronise elle-même.
        out.append(ligne(OK, "Mise à jour de Superpowers", "suivie par l'app (%s)%s" % (
            "catalogue %s du compte" % cat if cat and cat != "synced" else "plugin du compte",
            ", dernière le %s" % depuis if depuis else "")))
        return out
    auto = None
    try:
        with open(os.path.join(home, ".claude", "plugins", "known_marketplaces.json"), encoding="utf-8") as f:
            auto = (json.load(f).get(cat) or {}).get("autoUpdate")
    except (OSError, ValueError, AttributeError):
        auto = None
    if auto is True:
        out.append(ligne(OK, "Mise à jour de Superpowers", "automatique"))
    else:
        out.append(ligne(VOIR, "Mise à jour de Superpowers",
                         "pas automatique (réglage par défaut d'un catalogue tiers)%s" % (
                             ", dernière le %s" % depuis if depuis else ""),
                         "/plugin, Marketplaces, %s, Enable auto-update ; ou à la main : claude plugin update %s" % (
                             cat, actif.get("id"))))
    return out


# ---------------------------------------------------------------- empreintes (#274)
# La lecture de CHECKSUMS.txt est celle de tools/securite.py (parse_checksums), qui n'est pas installé ;
# le relevé des fichiers est plus strict que le sien (rien n'est sauté) : un test du dépôt les compare.


class Injoignable(Exception):
    """Les empreintes publiées n'ont pas pu être lues (réseau, curl absent, limite de GitHub)."""


def _bruit(rel):
    """Ce que le Finder pose partout : rien qui se charge."""
    base = os.path.basename(rel)
    return base == ".DS_Store" or base.startswith("._")


def fichiers_installes(dossier):
    """Tout ce que contient une copie installée du plugin, chemins relatifs, triés : fichiers et liens
    symboliques (un dossier lié compte pour une entrée, jamais suivi). Seuls le bruit du Finder et le
    dossier `.in_use` que l'app pose à la racine sont laissés : un fichier caché dans un cache, un
    `node_modules` ou un test compte (revue de sécurité de #274)."""
    out = []
    for base, dirs, files in os.walk(dossier):
        if base == dossier:
            dirs[:] = [d for d in dirs if d != ".in_use"]
        for nom in dirs + files:
            chemin = os.path.join(base, nom)
            if nom in files or os.path.islink(chemin):
                rel = os.path.relpath(chemin, dossier).replace(os.sep, "/")
                if not _bruit(rel):
                    out.append(rel)
    return sorted(out)


def _cache_admis(rel, voulues):
    """Le cache que Python écrit lui-même à côté d'un script publié qu'il a lancé :
    <dossier>/__pycache__/<module>.<interpréteur>.pyc, seulement si <dossier>/<module>.py est publié."""
    m = re.match(r"^(?:(.*)/)?__pycache__/([A-Za-z_][A-Za-z0-9_]*)\.[A-Za-z0-9_-]+\.pyc$", rel)
    return bool(m) and ("%s/%s.py" % (m.group(1), m.group(2)) if m.group(1) else "%s.py" % m.group(2)) in voulues


def lire_empreintes(texte):
    """CHECKSUMS.txt : {nom: (version, {chemin: sha256})}."""
    out, courant = {}, None
    for l in texte.split("\n"):
        tete = re.match(r"^# (\S+) (\d+\.\d+\.\d+) : ", l)
        if tete:
            courant = tete.group(1)
            out[courant] = (tete.group(2), {})
        elif courant and re.match(r"^[0-9a-f]{64}  ", l):
            out[courant][1][l[66:]] = l[:64]
    return out


def _sha256(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        for bloc in iter(lambda: f.read(65536), b""):
            h.update(bloc)
    return h.hexdigest()


def _curl(url):
    """Le texte d'une adresse publique, par curl (aucun shell) ; None si la lecture échoue."""
    if not shutil.which("curl"):
        raise Injoignable("curl absent")
    r = lancer(["curl", "-fsSL", "--max-time", "20", url], timeout=30)
    return r.stdout if r is not None and r.returncode == 0 else None


def empreintes_publiees(version, nom="roadmap", curl=None):
    """{chemin: sha256} de `version`, lu dans CHECKSUMS.txt du dépôt public : celui de main, sinon
    celui du commit « <nom> <version> » du miroir. None si la version n'a pas d'empreintes publiées
    (avant 0.176.0) ; lève Injoignable si le dépôt public ne répond pas."""
    curl = curl or _curl
    texte = curl(CHECKSUMS_MAIN)
    if texte is None:
        raise Injoignable("CHECKSUMS.txt du dépôt public %s illisible" % DEPOT_PUBLIC)
    trouve = lire_empreintes(texte).get(nom)
    if trouve and trouve[0] == version:
        return trouve[1]
    liste = curl(COMMITS_API)
    try:
        commits = json.loads(liste) if liste is not None else None
    except ValueError:
        commits = None
    if not isinstance(commits, list):
        raise Injoignable("historique du dépôt public %s illisible (limite de l'API GitHub ?)" % DEPOT_PUBLIC)
    voulu = "%s %s" % (nom, version)
    sha = next((c.get("sha") for c in commits if isinstance(c, dict)
                and str((c.get("commit") or {}).get("message", "")).split("\n")[0].strip() == voulu), None)
    if not sha:
        return None
    texte = curl(CHECKSUMS_AU % sha)
    if texte is None:
        raise Injoignable("CHECKSUMS.txt de %s illisible" % voulu)
    trouve = lire_empreintes(texte).get(nom)
    return trouve[1] if trouve and trouve[0] == version else None


def _reinstaller(p):
    if _de_l_app(p):
        return "claude.ai, Réglages, Plugins : retirer puis réajouter %s (plugin du compte)" % p.get("id")
    portee = p.get("scope") if p.get("scope") in ("user", "project", "local") else "user"
    return "claude plugin uninstall %s --scope %s && claude plugin install %s --scope %s" % (
        p.get("id"), portee, p.get("id"), portee)


def _liste(fichiers, n=5):
    return ", ".join(fichiers[:n]) + (" et %d autres" % (len(fichiers) - n) if len(fichiers) > n else "")


def empreintes(roadmap, chercher):
    """Une ligne par copie installée du plugin roadmap : identique aux empreintes publiées de sa
    version, ou les fichiers changés, en trop et manquants. `chercher(version)` : {chemin: sha256},
    None sans empreintes publiées, ou lève Injoignable ; lu une fois par version."""
    out, lus = [], {}
    sujet = "Empreintes du plugin roadmap"
    for p in roadmap:
        base = p.get("installPath") or ""
        if not base or not os.path.isdir(base):
            continue
        version = str(p.get("version", "?"))
        copie = "%s %s" % (_source(p), version)
        if version not in lus:
            try:
                lus[version] = chercher(version)
            except Injoignable as e:
                lus[version] = e
        voulues = lus[version]
        if isinstance(voulues, Injoignable):
            out.append(ligne(VOIR, sujet, "%s : empreintes publiées injoignables (%s)" % (copie, voulues),
                             "relancer le doctor avec le réseau ; à la main : plugins/roadmap/SECURITE.md, "
                             "« Vérifier que ta copie est une vraie version »"))
            continue
        if voulues is None:
            out.append(ligne(VOIR, sujet, "%s : aucune empreinte publiée pour cette version "
                             "(CHECKSUMS.txt existe depuis la 0.176.0)" % copie,
                             "mettre le plugin à jour, puis relancer le doctor"))
            continue
        avoir = fichiers_installes(base)
        liens = [f for f in avoir if os.path.islink(os.path.join(base, f))]
        avoir = [f for f in avoir if f not in liens]
        changes = [f for f in avoir if f in voulues and voulues[f] != _sha256(os.path.join(base, f))]
        en_trop = [f for f in avoir if f not in voulues and not _cache_admis(f, voulues)]
        manquants = sorted(f for f in voulues if f not in avoir and f not in liens)
        if not (liens or changes or en_trop or manquants):
            out.append(ligne(OK, sujet, "%s : identique aux empreintes publiées (%d fichiers)" % (copie, len(voulues))))
            continue
        ecarts = []
        for mots, fichiers in ((("lien symbolique", "liens symboliques"), liens), (("changé", "changés"), changes),
                               (("en trop", "en trop"), en_trop), (("manquant", "manquants"), manquants)):
            if fichiers:
                ecarts.append("%d %s (%s)" % (len(fichiers), mots[len(fichiers) > 1], _liste(fichiers)))
        out.append(ligne(KO, sujet, "%s : différente de la version publiée, %s" % (copie, " ; ".join(ecarts)),
                         _reinstaller(p)))
    return out


# ---------------------------------------------------------------- projet


def est_ios(dossier, profondeur=4):
    """Un projet Swift : un .xcodeproj, un Package.swift ou un fichier .swift, hors dossiers de build."""
    base = os.path.abspath(dossier)
    for racine, dirs, fichiers in os.walk(base):
        niveau = racine[len(base):].count(os.sep)
        if any(d.endswith(".xcodeproj") for d in dirs) or "Package.swift" in fichiers or any(f.endswith(".swift") for f in fichiers):
            return True
        dirs[:] = [d for d in dirs if d not in IGNORES and not d.startswith(".")] if niveau < profondeur else []
    return False


def plugins_du_projet(main, travail, ios, effectifs, session=None):
    """La ligne « Plugins du projet » (#659) : les plugins d'une famille qui ne sert pas le projet, et ceux
    chargés sans choix, d'après la liste effective (`claude plugin list --json` lancé depuis le projet) ;
    None sans `claude`."""
    cmd = "python3 %s plugins %s" % (os.path.join(os.path.dirname(os.path.abspath(ob.__file__)), "onboarding.py"), main)
    # Un plugin éteint par le projet dont la dernière session de l'app a pourtant des skills (#328) : l'app passe
    # les plugins du compte par dossier (`<nom>@inline`), que `claude plugin list` ne voit pas.
    choix = ob.reglages_du_projet(main).get("enabledPlugins") or {}
    eteints = {k.split("@")[0] for k, v in choix.items() if v is False} - {k.split("@")[0] for k, v in choix.items() if v}
    vus = {n: c for n, c in sorted(((session or {}).get("skills") or {}).items()) if n in eteints}
    charges = ["%s (%d skills)" % (n, c) for n, c in vus.items()]
    if charges:
        geste = ("ouvrir une session neuve dans ce projet, puis relancer le doctor"
                 if all(choix.get(n + "@inline") is False for n in vus)
                 else "%s --appliquer (complète les @inline), puis une session neuve" % cmd)
        extra = "éteints par le projet mais chargés dans la dernière session de l'app : %s" % ", ".join(charges)
    if effectifs is None:
        if not charges:
            return None
        return ligne(VOIR, "Plugins du projet", extra, geste)
    # Les plugins du compte chargés par la session sans que `claude plugin list` les liste (#711).
    effectifs = ob.avec_la_session(effectifs, session, ob.reglages_du_projet(main))
    j = ob.jeu_de_plugins(effectifs, travail, ios, ob.reglages_du_projet(main))
    if not j["couper"] and not j["a_choisir"]:
        if charges:
            return ligne(VOIR, "Plugins du projet", extra, geste)
        return ligne(OK, "Plugins du projet", "aucun plugin chargé dont ce projet n'a pas l'usage")
    detail, corr = [], []
    if charges:
        detail.append(extra)
        corr.append(geste)
    if j["couper"]:
        detail.append("chargés sans servir ce projet : %s (leurs listes de skills et d'outils sont relues à chaque appel)"
                      % ", ".join(j["couper"]))
        corr.append("%s --appliquer" % cmd)
    if j["a_choisir"]:
        detail.append("chargés sans choix pour ce projet : %s" % ", ".join(j["a_choisir"]))
        corr.append("%s --couts, puis --retirer id,id ou --garder id,id avec --appliquer" % cmd)
    return ligne(VOIR, "Plugins du projet", " ; ".join(detail), " ; ".join(corr))


def _epoch_utc(iso):
    """Un horodatage ISO en Z du journal de l'app, en secondes epoch (None s'il ne se lit pas)."""
    try:
        return calendar.timegm(time.strptime(re.sub(r"\.\d+", "", iso).rstrip("Z"), "%Y-%m-%dT%H:%M:%S"))
    except (ValueError, TypeError, AttributeError):
        return None


def connecteurs_du_projet(main, home=None, session="lire", connus="lire"):
    """La ligne « Connecteurs du projet » (#328) : jugée d'après la dernière vraie session de l'app ouverte dans le
    projet (ses outils différés), jamais d'après les seules règles. `session` : `session_app.derniere_session` ;
    `connus` : `session_app.connecteurs_de_l_app`."""
    sujet = "Connecteurs du projet"
    onb = os.path.join(os.path.dirname(os.path.abspath(ob.__file__)), "onboarding.py")
    cmd = "python3 %s connecteurs %s" % (onb, main)
    if session == "lire":
        session = session_app.derniere_session(main, home)
    if connus == "lire":
        connus = session_app.connecteurs_de_l_app(home)
    try:
        liste = ob.liste_de_connecteurs(main)
    except ob.Erreur:
        return ligne(VOIR, sujet, "`connecteurs` de .claude/roadmap.json n'est pas une liste de noms",
                     "la remettre en liste de textes, par exemple %s --garder \"Claude Docs\"" % cmd)
    if session is None:
        return ligne(VOIR, sujet, "pas vérifié : aucune session de l'app ouverte dans ce projet ne se lit dans ses journaux",
                     "ouvrir une session dans ce projet, puis relancer le doctor")
    noms = {c["id"]: c["nom"] for c in connus}
    nom = lambda i: noms.get(i) or i[:8]
    coupes = set(ob.connecteurs_coupes(main))
    gardes = {c["id"] for c in ob.partage_des_connecteurs(connus, liste or [])["gardes"]}
    charges = session.get("connecteurs") or {}
    en_trop = sorted(i for i in charges if i not in gardes and i not in coupes)
    interdits = sorted(i for i in charges if i in coupes)
    detail, corr = [], []
    if en_trop:
        detail.append("chargés sans être gardés ni interdits : %s" % ", ".join("%s (%d outils)" % (nom(i), charges[i]) for i in en_trop))
        corr.append("%s --appliquer" % cmd if liste is not None else '%s --garder "<noms à garder>"' % cmd)
    if interdits:
        debut = _epoch_utc(session.get("debut"))
        try:
            regle = os.path.getmtime(os.path.join(main, ".claude", "settings.json"))
        except OSError:
            regle = None
        liste_i = ", ".join("%s (%d outils)" % (nom(i), charges[i]) for i in interdits)
        if debut is not None and regle is not None and debut < regle:
            detail.append("interdits mais chargés dans la dernière session, ouverte avant la règle : %s" % liste_i)
            corr.append("ouvrir une session neuve : la règle n'agit qu'à l'ouverture")
        else:
            detail.append("interdits mais chargés dans une session ouverte après la règle, qui reste sans effet : %s" % liste_i)
            corr.append("%s --appliquer, puis une session neuve ; la règle ne coupe pas ce connecteur : le dire" % cmd)
    if detail:
        return ligne(VOIR, sujet, " ; ".join(detail), " ; ".join(corr))
    return ligne(OK, sujet, "la dernière session de l'app (%s) n'a chargé aucun connecteur en trop" % (session.get("debut") or "?")[:10])


def skill_ios(requis, plugins, home):
    nom = requis["ios"]["skill"]
    if os.path.isfile(os.path.join(home, ".claude", "skills", nom, "SKILL.md")):
        return ligne(OK, "Skill %s" % nom, "installée (~/.claude/skills)")
    for p in plugins or []:
        base = p.get("installPath") or ""
        if p.get("enabled") and (_nom(p) == nom or os.path.isfile(os.path.join(base, "skills", nom, "SKILL.md"))):
            return ligne(OK, "Skill %s" % nom, "installée (%s)" % p.get("id"))
    return ligne(KO, "Skill %s" % nom, "absente : le brief des sessions l'exige sur un écran SwiftUI",
                 "l'installer dans ~/.claude/skills/%s" % nom)


def pile_du_projet(main, requis):
    """La pile que déclare le `package.json` de la racine : {react, base}, comme `projectStack` de
    hooks/lecture.ts (#737) ; illisible ou absent : ni React ni base."""
    rel = requis["relecture"]
    try:
        with open(os.path.join(main, "package.json"), encoding="utf-8") as f:
            pkg = json.load(f)
    except (OSError, ValueError):
        return {"react": False, "base": False}
    noms = set()
    if isinstance(pkg, dict):
        for cle in ("dependencies", "devDependencies"):
            if isinstance(pkg.get(cle), dict):
                noms |= set(pkg[cle])
    return {"react": any(d in noms for d in rel["react"]), "base": any(d in noms for d in rel["base"])}


def skills_de_relecture(main, requis, plugins, home):
    """Les skills de relecture que le brief et le rappel de fin de tour exigent selon les fichiers changés (#737) :
    une ligne par skill qui s'applique au projet (React et base selon `pile_du_projet`), OK ou « À voir » avec le
    geste ; jamais KO, la session les remplace au besoin par une relecture à la main. Une skill d'un plugin que le
    `.claude/settings.json` du projet coupe (`enabledPlugins`) compte comme absente (cas d'Adbricks Cowork)."""
    pile = pile_du_projet(main, requis)
    coupes = {i for i, v in ((ob.reglages_du_projet(main).get("enabledPlugins") or {}).items()) if v is False}
    out = []
    for s in requis["relecture"]["skills"]:
        nom, sujet = s["skill"], "Skill %s" % s["skill"]
        if s["quand"] != "toujours" and not pile.get(s["quand"]):
            continue
        pourquoi = "le brief et le rappel de fin de tour l'exigent sur %s (#737)" % s["sur"]
        if s.get("integree"):
            out.append(ligne(OK, sujet, "intégrée à Claude Code"))
            continue
        ou = next((d for d in (os.path.join(home, ".claude", "skills"), os.path.join(main, ".claude", "skills"))
                   if os.path.isfile(os.path.join(d, nom, "SKILL.md"))), None)
        if ou:
            out.append(ligne(OK, sujet, "installée (%s)" % ("~/.claude/skills" if ou.startswith(home) else ".claude/skills du projet")))
            continue
        if plugins is None:
            out.append(ligne(VOIR, sujet, "pas vérifié : liste des plugins illisible ; %s" % pourquoi,
                             "lancer le doctor depuis un terminal où la commande claude marche"))
            continue
        porteurs = [p for p in plugins if _nom(p) == nom
                    or os.path.isfile(os.path.join(p.get("installPath") or "", "skills", nom, "SKILL.md"))]
        actif = next((p for p in porteurs if p.get("enabled")), None)
        if actif is not None and actif.get("id") in coupes:
            out.append(ligne(VOIR, sujet, "coupée par le projet (%s à false) ; %s" % (actif.get("id"), pourquoi),
                             "retirer \"%s\": false de enabledPlugins dans %s/.claude/settings.json" % (actif.get("id"), main)))
        elif actif is not None:
            out.append(ligne(OK, sujet, "installée (%s)" % actif.get("id")))
        elif porteurs:
            out.append(ligne(VOIR, sujet, "installée mais éteinte ; %s" % pourquoi,
                             "claude plugin enable %s" % porteurs[0].get("id")))
        else:
            out.append(ligne(VOIR, sujet, "absente ; %s" % pourquoi, s["installer"]))
    return out


def git(dossier, *args):
    """Une lecture gardée (`ob.LECTURES_GARDEES`) ne se lance qu'une fois par diagnostic (#724)."""
    def une_fois():
        r = lancer(["git", "-C", dossier] + list(args))
        return r if r is not None else subprocess.CompletedProcess(args, 1, "", "")
    return ob.git_garde(dossier, args, une_fois)


def depot(dossier):
    out = []
    if git(dossier, "rev-parse", "--git-dir").returncode != 0:
        out.append(ligne(KO, "Dépôt git", "le dossier n'est pas un dépôt git", "la skill onboarding le crée"))
        return out, dossier
    main = ob.principal(dossier)
    branche = git(main, "branch", "--show-current").stdout.strip()
    if branche and branche != "main":
        out.append(ligne(KO, "Dépôt git", "dossier principal sur la branche %s, pas sur main" % branche,
                         "git -C %s checkout main" % main))
    else:
        out.append(ligne(OK, "Dépôt git", "dossier principal %s, sur main" % main))
    url = git(main, "remote", "get-url", "origin").stdout.strip()
    nom = os.path.basename(main.rstrip("/")).lower()
    if not url:
        out.append(ligne(KO, "GitHub", "aucun dépôt distant : la roadmap n'est pas sur GitHub",
                         "gh repo create <compte>/%s --private --source %s --push" % (nom, main)))
        return out, main
    if "github.com" not in url:
        out.append(ligne(VOIR, "GitHub", "dépôt distant hors de GitHub : %s" % url))
    else:
        out.append(ligne(OK, "GitHub", url.replace("https://github.com/", "").replace("git@github.com:", "").replace(".git", "")))
    if git(main, "rev-parse", "--verify", "-q", "refs/remotes/origin/main").returncode != 0:
        out.append(ligne(VOIR, "main poussé", "origin/main inconnu : main n'a jamais été poussé (ou pas encore récupéré)",
                         "git -C %s push -u origin main" % main))
    else:
        compte = git(main, "rev-list", "--left-right", "--count", "origin/main...main").stdout.split()
        derriere, devant = (int(compte[0]), int(compte[1])) if len(compte) == 2 else (0, 0)
        if devant:
            out.append(ligne(VOIR, "main poussé", "%d commit(s) de main pas encore sur GitHub (d'après le dernier fetch)" % devant,
                             "git -C %s push" % main))
        elif derriere:
            out.append(ligne(VOIR, "main poussé", "GitHub a %d commit(s) de plus que main ici" % derriere,
                             "git -C %s pull --ff-only" % main))
        else:
            out.append(ligne(OK, "main poussé", "à jour avec origin/main (d'après le dernier fetch)"))
    return out, main


def roadmap(main):
    out = []
    rdir = ob.trouver_roadmap(main)
    if rdir is None:
        out.append(ligne(KO, "Roadmap", "introuvable : ni .claude/roadmap.json, ni ROADMAP.md à la racine ; Maestro n'a rien à lire",
                         "lancer la skill onboarding sur %s" % main))
        return out
    if not os.path.isfile(os.path.join(rdir, "ROADMAP.md")):
        out.append(ligne(KO, "Roadmap", ".claude/roadmap.json désigne %s, qui n'a pas de ROADMAP.md" % rdir,
                         "corriger dir dans .claude/roadmap.json, ou la skill onboarding"))
        return out
    ou = "racine du dépôt" if os.path.normpath(rdir) == os.path.normpath(main) else os.path.relpath(rdir, main) + "/"
    if os.path.relpath(rdir, main).startswith(".."):
        ou = rdir + " (hors du dépôt : pas sur GitHub)"

    def compte(fichier, marque):
        try:
            with open(os.path.join(rdir, fichier), encoding="utf-8") as f:
                return sum(1 for l in ob.lignes_de_taches(f.read()) if l.startswith(marque))
        except OSError:
            return None
    ouvertes, faites = compte("ROADMAP.md", "- [ ]"), compte("ROADMAP-fait.md", "- [x]")
    statut = VOIR if ou.endswith("(hors du dépôt : pas sur GitHub)") else OK
    out.append(ligne(statut, "Roadmap", "%s : %d ouverte(s), %s faite(s)" % (ou, ouvertes or 0, faites if faites is not None else "fichier des faites absent")))
    ecarts = ob.verifier(main)
    if ecarts:
        out.append(ligne(VOIR, "Structure", "%d écart(s) au format, dont : %s" % (len(ecarts), ecarts[0]),
                         "lancer la skill onboarding (projet existant) : elle complète sans rien écraser"))
    else:
        out.append(ligne(OK, "Structure", "conforme au format (CLAUDE.md, roadmap, hook de démarrage, scripts)"))
    requis, sur = ob.requis_du_dossier(main)
    if requis:
        out.append(champs_exiges(rdir, requis, lancees=sur == "lancees"))
    out.append(priorites(rdir))
    check = os.path.join(main, "scripts", "check.mjs")
    if os.path.isfile(check) and shutil.which("node"):
        r = lancer(["node", "scripts/check.mjs"], cwd=main, timeout=120)
        if r is None:
            out.append(ligne(VOIR, "Contrôle du projet", "node scripts/check.mjs ne répond pas"))
        elif r.returncode == 0:
            out.append(ligne(OK, "Contrôle du projet", "node scripts/check.mjs : tout est en ordre"))
        else:
            erreurs = [l.strip() for l in r.stdout.splitlines() if l.startswith("    ")]
            out.append(ligne(KO, "Contrôle du projet", "node scripts/check.mjs : %d erreur(s), dont %s" % (
                len(erreurs), erreurs[0] if erreurs else r.stdout.strip()[-200:]), "corriger les lignes citées, puis relancer"))
    return out


def sauvegardes_ignorees(main):
    """RM-740 : tasks, audit et l'import posent `sauvegarde-*/` à côté de la roadmap ; git doit les ignorer.
    Aucune ligne hors de git, sans roadmap dans le dépôt, ou quand git ne tranche pas (code autre que 0 et 1)."""
    rdir = ob.trouver_roadmap(main)
    if rdir is None or not os.path.isfile(os.path.join(rdir, "ROADMAP.md")):
        return None
    rel = os.path.relpath(rdir, main).replace(os.sep, "/")
    if rel.split("/")[0] == "..":
        return None
    motif = ("" if rel == "." else rel + "/") + "sauvegarde-*/"
    # `lancer` et non `git` : celui-ci rend 1, « pas ignoré », quand git ne répond pas.
    r = lancer(["git", "-C", main, "check-ignore", "-q", motif.replace("*/", "essai/x")])
    if r is None or r.returncode not in (0, 1):
        return None
    if r.returncode == 0:
        return ligne(OK, "Sauvegardes", "les copies %s sont ignorées par git" % motif)
    return ligne(VOIR, "Sauvegardes", "git n'ignore pas %s : les copies de la roadmap partiraient dans un commit" % motif,
                 "ajouter à %s la ligne « %s »" % (os.path.join(main, ".gitignore"), motif))


# ---------------------------------------------------------------- grammaire des lignes (#694)

LECTURE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), "hooks", "lecture.ts")

# Le programme que node exécute : il lit sur l'entrée standard {lecture, ouvertes, faites, regles} et répond
# par {ouvertes: [...], faites: [...]}, les problèmes de `lintRoadmap` du panneau, sans règle réécrite ici.
_PROGRAMME_GRAMMAIRE = """
import { readFileSync } from 'node:fs'
const e = JSON.parse(readFileSync(0, 'utf8'))
const m = await import(e.lecture)
const axes = m.declaredAxes(e.ouvertes)
const closed = new Set(m.parseRoadmap(e.faites, 'ROADMAP-fait.md').map(t => t.id).filter(Boolean))
const base = { axes, requis: e.regles.requis, requiredOn: e.regles.requiredOn, cles: e.regles.cles, today: e.regles.today, freeAxes: e.regles.freeAxes }
const sortie = { ouvertes: m.lintRoadmap(e.ouvertes, false, { ...base, closed }), faites: [] }
if (e.faites !== '') sortie.faites = m.lintRoadmap(e.faites, true, base)
process.stdout.write(JSON.stringify(sortie))
"""


def _lire_texte(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return None


def grammaire_des_lignes(main, node="auto", lecture=LECTURE, aujourdhui=None):
    """La grammaire de chaque ligne de ROADMAP.md et de ROADMAP-fait.md, par la règle du panneau (`lintRoadmap`
    de hooks/lecture.ts, lue par node : le doctor n'en écrit pas une seconde, #694). Une ligne, avec `refus` :
    fichier, ligne, texte, raison, doux. None : pas de roadmap (une autre ligne le dit)."""
    rdir = ob.trouver_roadmap(main)
    if rdir is None:
        return None
    ouvertes = _lire_texte(os.path.join(rdir, "ROADMAP.md"))
    if ouvertes is None:
        return None
    faites = _lire_texte(os.path.join(rdir, "ROADMAP-fait.md"))
    if node == "auto":
        node = shutil.which("node")

    def voir(detail, correction):
        l = ligne(VOIR, "Grammaire", detail, correction)
        l["refus"] = []
        return l
    installer = "installer node 22.6 ou plus (nodejs.org), puis relancer doctor.py --grammaire"
    if not node:
        return voir("node est absent : la règle du panneau (hooks/lecture.ts) ne peut pas être lue", installer)
    if not os.path.isfile(lecture):
        return voir("la règle du panneau (hooks/lecture.ts) est introuvable : %s" % lecture,
                    "réinstaller le plugin roadmap, puis relancer doctor.py --grammaire")
    requis, sur = ob.requis_du_dossier(main)
    cfg = _json(os.path.join(main, ".claude", "roadmap.json"))
    cles = {k: v for k, v in (cfg.get("cles") if isinstance(cfg, dict) and isinstance(cfg.get("cles"), dict) else {}).items()
            if isinstance(v, list) and all(isinstance(x, str) for x in v)}
    donnees = {"lecture": pathlib.Path(os.path.abspath(lecture)).as_uri(), "ouvertes": ouvertes, "faites": faites or "",
               "regles": {"requis": requis, "requiredOn": "launched" if sur == "lancees" else "open", "cles": cles,
                          "today": aujourdhui or time.strftime("%Y-%m-%d"),
                          "freeAxes": ob.nature_du_projet(main)[0] == "projet"}}
    try:
        r = subprocess.run(["node", "--no-warnings", "--input-type=module", "-e", _PROGRAMME_GRAMMAIRE],
                           input=json.dumps(donnees), capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired) as e:
        return voir("node n'a pas pu lire la règle du panneau (%s)" % (e.__class__.__name__,), installer)
    try:
        if r.returncode != 0:
            raise ValueError
        lues = json.loads(r.stdout)
        refus = [{"fichier": f, "ligne": p["line"], "texte": p["text"], "raison": p["why"], "doux": bool(p.get("soft"))}
                 for f, cle in (("ROADMAP.md", "ouvertes"), ("ROADMAP-fait.md", "faites")) for p in lues[cle]]
    except (ValueError, KeyError, TypeError):
        fin = (r.stderr.strip().splitlines() or ["sans message"])[-1]
        return voir("node n'a pas pu lire la règle du panneau (%s)" % fin, installer)
    total = len(ob.lignes_de_taches(ouvertes)) + (len(ob.lignes_de_taches(faites)) if faites else 0)
    if not refus:
        out = ligne(OK, "Grammaire", "%d ligne(s) lue(s), aucune refusée (la règle du panneau, hooks/lecture.ts)" % total)
    else:
        # Un avertissement (`soft` du panneau : l'échéance d'une fille après celle de sa mère) n'est pas un refus.
        franc = [x for x in refus if not x["doux"]]
        doux = len(refus) - len(franc)
        premier = (franc or refus)[0]
        compte = ("%d ligne(s) refusée(s)" % len(franc) if franc else "") + (" et " if franc and doux else "") + (
            "%d avertissement(s)" % doux if doux else "")
        out = ligne(KO if franc else VOIR, "Grammaire", "%s sur %d ligne(s), dont %s:%d : %s" % (
            compte, total, premier["fichier"], premier["ligne"], premier["raison"]),
            "corriger chaque ligne citée (skill tasks, ou à la main), puis relancer doctor.py --grammaire")
    out["refus"] = refus
    return out


# ---------------------------------------------------------------- test à froid (#700)

PLAFOND_PROJET = 60
PLAFOND_CODE = 150
BUDGET_CONTRAT = 32 * 1024
PARAGRAPHE_MIN = 80
RUBRIQUES_CONTRAT = ("Lit", "Fait", "Produit", "Vérifié par")
RESERVES_TRAVAIL = ("_fixe", "etapes", "passes", "livrables", "roadmap", ".claude")

_LIEN_MD = re.compile(r"\[[^\]]*\]\(([^)]*)\)")
_ACCENTS = re.compile(r"`([^`]+)`")
_LIGNE_TABLEAU = re.compile(r"^\s*\|\s*`([^`|]+)`\s*\|\s*(.*?)\s*(?:\|\s*)?$")
_PUCE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+")
_TITRE = re.compile(r"^#{1,6}\s")
_ADRESSE = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]+:")


def _lire_md(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read()
    except (OSError, UnicodeDecodeError):
        return None


def _relatif(chemin, base):
    return os.path.relpath(chemin, base).replace(os.sep, "/")


def _hors_code(texte):
    """Les lignes du texte (numéro à partir de 1, ligne), sans les blocs ```."""
    bloc = False
    for n, l in enumerate(texte.splitlines(), 1):
        if l.strip().startswith("```"):
            bloc = not bloc
        elif not bloc:
            yield n, l


def _racine_de_travail(main, nature):
    """Le dossier où vit le travail : le dossier pour `projet` ; `travail/` s'il existe pour `code` et `hybride` ;
    sinon None (l'onboarding le pose pour l'hybride, #701)."""
    if nature == "projet":
        return main
    racine = os.path.join(main, "travail")
    return racine if os.path.isdir(racine) else None


def _plafond_entree(nature):
    """Le plafond de lignes de l'entrée (la mesure de #699)."""
    return PLAFOND_PROJET if nature == "projet" else PLAFOND_CODE


def _mentions(texte):
    """Les chemins que le texte nomme : cibles des liens Markdown et contenus entre accents graves, hors blocs ```."""
    out = set()
    for _, l in _hors_code(texte):
        out.update(c.strip() for c in _ACCENTS.findall(l))
        for c in _LIEN_MD.findall(_ACCENTS.sub("", l)):
            c = c.strip().split(" ")[0]
            if c:
                out.add(c)
    return out


def _chemin_nomme(mention):
    """Une mention ramenée à un chemin comparable : sans `./`, sans « / » final, sans ancre."""
    m = mention.strip().split("#")[0]
    while m.startswith("./"):
        m = m[2:]
    return m.rstrip("/")


def _dossiers_nommes(entree):
    """Les dossiers que la première colonne d'un tableau de l'entrée nomme entre accents graves : [(mention telle
    qu'écrite, annoncé)] ; annoncé quand la cellule suivante commence par « naît »."""
    out = []
    for _, l in _hors_code(entree):
        m = _LIGNE_TABLEAU.match(l)
        if m and m.group(1).endswith("/") and "<" not in m.group(1):
            out.append((m.group(1), m.group(2).startswith("naît")))
    return out


def _dossiers_de_travail(main, racine, entree, defauts):
    """Chaque sous-dossier de `etapes/` et chaque dossier nommé en première colonne de l'entrée, sauf les
    réservés et les annoncés ; un dossier nommé et absent est un défaut. Rend les chemins absolus, triés."""
    trouves = set()
    etapes = os.path.join(racine, "etapes")
    if os.path.isdir(etapes):
        trouves.update(os.path.join(etapes, n) for n in os.listdir(etapes)
                       if not n.startswith(".") and os.path.isdir(os.path.join(etapes, n)))
    for mention, annonce in _dossiers_nommes(entree):
        chemin = os.path.normpath(os.path.join(main, _chemin_nomme(mention)))
        rel = _relatif(chemin, racine)
        if rel == "." or rel.startswith("..") or rel.split("/")[0] in RESERVES_TRAVAIL:
            continue
        if os.path.isdir(chemin):
            trouves.add(chemin)
        elif not annonce:
            defauts.append({"fichier": mention, "ligne": 0, "raison": "nommé par l'entrée, absent", "doux": False})
    return sorted(trouves)


def _passer(racine, rdir, nom, parent):
    """Un dossier que la marche du travail ne lit jamais : passes, livrables, caché, ignoré, la roadmap."""
    chemin = os.path.join(parent, nom)
    return (nom in ("passes", "livrables") or nom.startswith(".") or nom in IGNORES
            or (os.path.abspath(chemin) == rdir and rdir != racine))


def _contrats(racine, rdir):
    """Chaque CONTRAT.md sous la racine de travail, hors passes, livrables, la roadmap et les dossiers cachés."""
    out = []
    for parent, dossiers, fichiers in os.walk(racine):
        dossiers[:] = sorted(d for d in dossiers if not _passer(racine, rdir, d, parent))
        if "CONTRAT.md" in fichiers:
            out.append(os.path.join(parent, "CONTRAT.md"))
    return out


def _md_sous(dossier, racine, rdir, recursif=True):
    out = []
    for parent, dossiers, fichiers in os.walk(dossier):
        dossiers[:] = sorted(d for d in dossiers if recursif and not _passer(racine, rdir, d, parent))
        out += [os.path.join(parent, f) for f in sorted(fichiers) if f.endswith(".md")]
    return out


def _fichiers_du_travail(entree_chemin, racine, rdir, dossiers, contrats):
    """L'entrée, puis les .md de `_fixe/`, de `etapes/`, des dossiers de travail et des dossiers des contrats."""
    vus, autres = {entree_chemin}, set()
    if racine:
        sources = [os.path.join(racine, "_fixe"), os.path.join(racine, "etapes")] + list(dossiers)
        sources += [os.path.dirname(c) for c in contrats if os.path.dirname(c) != racine]
        for s in sources:
            if os.path.isdir(s):
                autres.update(_md_sous(s, racine, rdir))
        autres.update(contrats)
    return [entree_chemin] + sorted(autres - vus)


def _liens_morts(chemin, texte):
    """Les liens Markdown relatifs qui ne se résolvent pas : [(ligne, cible telle qu'écrite)]. Une adresse, une
    ancre seule, une cible à gabarit (`<`) ne se contrôle pas ; un lien en bloc de code ou entre accents graves non plus."""
    morts = []
    for n, l in _hors_code(texte):
        for cible in _LIEN_MD.findall(_ACCENTS.sub("", l)):
            cible = (cible.strip().split(" ") or [""])[0]
            if (not cible or "://" in cible or cible.startswith(("mailto:", "#")) or "<" in cible
                    or _ADRESSE.match(cible)):
                continue
            nu = re.split(r"[#?]", cible)[0]
            if nu and not os.path.exists(os.path.join(os.path.dirname(chemin), urllib.parse.unquote(nu))):
                morts.append((n, cible))
    return morts


def _rubrique(texte, nom):
    """(ligne du titre ou 0, texte dessous) d'une rubrique `## <nom>` ; (0, None) si elle manque."""
    lignes = texte.splitlines()
    for i, l in enumerate(lignes):
        if re.match(r"^##\s+%s\s*$" % re.escape(nom), l):
            fin = next((j for j in range(i + 1, len(lignes)) if _TITRE.match(lignes[j])), len(lignes))
            return i + 1, "\n".join(lignes[i + 1:fin])
    return 0, None


def _defauts_de_rubriques(rel, texte):
    out = []
    for nom in RUBRIQUES_CONTRAT:
        n, dessous = _rubrique(texte, nom)
        if dessous is None:
            out.append({"fichier": rel, "ligne": 0, "raison": "rubrique « %s » absente" % nom, "doux": False})
        elif not dessous.strip():
            out.append({"fichier": rel, "ligne": n, "raison": "rubrique « %s » vide" % nom, "doux": False})
    return out


def _atteint(rel_contrat, mentions):
    """Deux lectures : l'entrée nomme le contrat, son dossier, ou le dossier qui contient son dossier."""
    dossier = os.path.dirname(rel_contrat)
    parent = os.path.dirname(dossier)
    return any(m and m in mentions for m in (rel_contrat, dossier, parent))


def _paragraphes(texte):
    """Les paragraphes d'un texte : [(ligne de début, texte resserré)], d'au moins PARAGRAPHE_MIN caractères. Un bloc
    entre lignes vides ou un élément de liste ; ni titre, ni ligne de tableau, ni bloc de code."""
    blocs, courant = [], None
    for n, l in _hors_code(texte):
        s = l.strip()
        if not s or s.startswith("|") or _TITRE.match(s):
            courant = None
            continue
        puce = _PUCE.match(l)
        if puce:
            courant = [n, [l[puce.end():].strip()], True]
            blocs.append(courant)
        elif courant is None or (courant[2] and not l[:1].isspace()):
            # Une ligne non indentée après un élément de liste ouvre un autre bloc (pas de continuation paresseuse).
            courant = [n, [s], False]
            blocs.append(courant)
        else:
            courant[1].append(s)
    out = []
    for n, morceaux, _ in blocs:
        t = re.sub(r"\s+", " ", " ".join(morceaux)).strip()
        if len(t) >= PARAGRAPHE_MIN:
            out.append((n, t))
    return out


def _defauts_recopies(fichiers, textes, main, racine):
    """Un même paragraphe dans deux fichiers : le défaut (doux) va sur le second, dans l'ordre de lecture. Un
    paragraphe d'un gabarit (`_fixe/modeles/`) ne compte jamais."""
    gabarits = set()
    for f in fichiers:
        if racine and _relatif(f, racine).startswith("_fixe/modeles/"):
            gabarits.update(t for _, t in _paragraphes(textes[f]))
    premier, out = {}, []
    for f in fichiers:
        deja = set()
        for n, t in _paragraphes(textes[f]):
            if t in gabarits or t in deja:
                continue
            deja.add(t)
            if t in premier:
                out.append({"fichier": _relatif(f, main), "ligne": n, "doux": True,
                            "raison": "paragraphe recopié de `%s` : « %s… »" % (_relatif(premier[t], main), t[:40])})
            else:
                premier[t] = f
    return out


def _defaut_de_budget(contrat, texte, main, racine=None):
    """Le contrat et les fichiers que sa rubrique « Lit » nomme et qui existent (depuis la racine de travail, sinon
    celle du dossier : `travail/_fixe/` d'un hybride, #701) : au-delà de BUDGET_CONTRAT, à voir."""
    _, lit = _rubrique(texte, "Lit")
    lus = {contrat}
    for m in _ACCENTS.findall(lit or ""):
        for base in dict.fromkeys([racine or main, main]):
            chemin = os.path.normpath(os.path.join(base, _chemin_nomme(m)))
            if os.path.isfile(chemin):
                lus.add(chemin)
                break
    total = sum(os.path.getsize(c) for c in lus)
    if total <= BUDGET_CONTRAT:
        return None
    return {"fichier": _relatif(contrat, main), "ligne": 0, "doux": True,
            "raison": "%d Ko avec ses entrées, au-delà de 32 Ko (~8 000 tokens)" % round(total / 1024)}


def a_froid_du_projet(main):
    """Le test à froid (#700) : une session sans mémoire trouve son chemin par l'entrée seule. Une ligne « À froid »
    avec `defauts` : fichier (relatif au dossier), ligne (0 : le fichier entier), raison, doux."""
    main = os.path.abspath(main)
    entree_chemin = os.path.join(main, "CLAUDE.md")
    entree = _lire_md(entree_chemin)
    corriger = "corriger chaque défaut cité, puis relancer doctor.py --a-froid"
    if entree is None:
        l = ligne(KO, "À froid", "entrée absente : CLAUDE.md",
                  "poser CLAUDE.md (skill onboarding), puis relancer doctor.py --a-froid")
        l["defauts"] = [{"fichier": "CLAUDE.md", "ligne": 0, "raison": "entrée absente", "doux": False}]
        return l
    nature = ob.nature_du_projet(main)[0]
    racine = _racine_de_travail(main, nature)
    rdir = ob.trouver_roadmap(main)
    rdir = os.path.abspath(rdir) if rdir else None
    defauts, ancienne = [], False

    nlignes, plafond = len(entree.splitlines()), _plafond_entree(nature)
    if nlignes > plafond:
        defauts.append({"fichier": "CLAUDE.md", "ligne": 0, "doux": False,
                        "raison": "%d lignes, plafond %d (%s)" % (
                            nlignes, plafond, "projet sans code" if nature == "projet" else "projet de code")})
    if nature == "projet" and "Où vit quoi" not in ob.titres(entree, 2):
        if all(s in ob.titres(entree, 2) for s in ob.SECTIONS_CLAUDE_PROJET_AVANT):
            ancienne = True
            defauts.append({"fichier": "CLAUDE.md", "ligne": 0, "doux": True,
                            "raison": "entrée à l'ancienne forme (avant #699) : elle ne route pas"})
        else:
            defauts.append({"fichier": "CLAUDE.md", "ligne": 0, "doux": False,
                            "raison": "l'entrée ne dit pas où vit quoi"})

    dossiers, contrats = [], []
    if racine:
        dossiers = _dossiers_de_travail(main, racine, entree, defauts)
        contrats = _contrats(racine, rdir)
        for d in dossiers:
            if not os.path.isfile(os.path.join(d, "CONTRAT.md")):
                defauts.append({"fichier": _relatif(d, main), "ligne": 0, "raison": "sans CONTRAT.md", "doux": False})
    fichiers = _fichiers_du_travail(entree_chemin, racine, rdir, dossiers, contrats)
    textes = {f: (_lire_md(f) or "") for f in fichiers}

    for c in contrats:
        defauts += _defauts_de_rubriques(_relatif(c, main), textes.get(c) or _lire_md(c) or "")
    for f in fichiers:
        for n, cible in _liens_morts(f, textes[f]):
            defauts.append({"fichier": _relatif(f, main), "ligne": n, "raison": "lien mort : `%s`" % cible, "doux": False})
    mentions = {_chemin_nomme(m) for m in _mentions(entree)}
    atteints = 0
    for c in contrats:
        rel = _relatif(c, main)
        if _atteint(rel, mentions):
            atteints += 1
        else:
            defauts.append({"fichier": rel, "ligne": 0, "doux": False,
                            "raison": "hors d'atteinte en deux lectures depuis l'entrée"})
    defauts += _defauts_recopies(fichiers, textes, main, racine)
    for c in contrats:
        d = _defaut_de_budget(c, textes.get(c) or "", main, racine)
        if d:
            defauts.append(d)

    if ancienne:
        for d in defauts:
            d["doux"] = True
    francs = [d for d in defauts if not d["doux"]]
    if not defauts:
        l = ligne(OK, "À froid", "CLAUDE.md, %d lignes sur %d ; %d contrat(s) atteint(s) ; %d fichier(s) lu(s)" % (
            nlignes, plafond, atteints, len(fichiers)))
    else:
        doux = len(defauts) - len(francs)
        premier = (francs or defauts)[0]
        l = ligne(KO if francs else VOIR, "À froid", "%d défaut(s)%s ; le premier, %s : %s" % (
            len(defauts), " dont %d à voir" % doux if doux else "", premier["fichier"], premier["raison"]),
            "réécrire CLAUDE.md au modèle de l'entrée qui route (Où vit quoi, Selon ce qui arrive, Règles), "
            "puis relancer doctor.py --a-froid" if ancienne else corriger)
    l["defauts"] = defauts
    return l


# ---------------------------------------------------------------- dossier sans code (#76, #176)

def reglages_projet(main):
    """Les réglages de `.claude/roadmap.json` que le panneau ne comprendrait pas : il les ignore."""
    chemin = os.path.join(main, ".claude", "roadmap.json")
    if not os.path.exists(chemin):
        # #176 : un dossier sans code peut s'en passer (Life Cowork, sa roadmap à la racine).
        return ligne(OK, "Réglages", "pas de .claude/roadmap.json : les défauts"), {}
    try:
        with open(chemin, encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return ligne(KO, "Réglages", ".claude/roadmap.json illisible", "corriger son JSON, ou la skill onboarding"), {}
    if not isinstance(cfg, dict):
        return ligne(KO, "Réglages", ".claude/roadmap.json n'est pas un objet JSON", "la skill onboarding"), {}
    soucis = []
    # #238 : le panneau s'ouvre par sujet dans tout projet ; `vue` ne sert plus.
    if "vue" in cfg:
        soucis.append("vue ignorée depuis #238 (le panneau s'ouvre par sujet) : la retirer")
    cles = cfg.get("cles") or {}
    if not isinstance(cles, dict):
        soucis.append("cles n'est pas un objet")
        cles = {}
    for k, v in cles.items():
        if k in ob.CLES_GRAMMAIRE or not ob.CLE_DECLAREE.match(k):
            soucis.append("clé déclarée « %s » ignorée (clé de la grammaire ou mal écrite)" % k)
        elif not isinstance(v, list):
            soucis.append("cles.%s n'est pas une liste" % k)
    # #125 : les clés montrées en pastilles et la clé de rangement doivent être déclarées.
    visibles = cfg.get("cles_visibles", [])
    if not isinstance(visibles, list):
        soucis.append("cles_visibles n'est pas une liste")
    else:
        non_declarees = [str(k) for k in visibles if k not in cles]
        if non_declarees:
            soucis.append("cles_visibles : %s non déclarée(s) dans cles, ignorée(s)" % ", ".join(non_declarees))
    ranger = cfg.get("ranger_par")
    if ranger is not None and ranger not in cles:
        soucis.append("ranger_par « %s » non déclarée dans cles, ignorée" % ranger)
    # #278 : le cadre Mission de la fiche, en phrase (défaut) ou en puces.
    mission = cfg.get("mission")
    if mission is not None and mission not in ("phrase", "puces"):
        soucis.append("mission « %s » inconnue (phrase ou puces), le panneau montre la phrase" % mission)
    # #444 : le dépôt GitHub du code d'une roadmap qui vit hors de lui, `owner/repo` ou son adresse GitHub.
    depot = cfg.get("depot")
    if depot is not None and not depot_valide(depot):
        soucis.append("depot « %s » illisible (owner/repo d'un dépôt GitHub), ignoré : la carte cloud part de "
                      "l'origine git du dossier" % depot)
    # #277 : les ref: des coquilles « à preuve », dont les étapes de semaine ne passent pas seules.
    a_preuve = cfg.get("a_preuve")
    if a_preuve is not None and not (isinstance(a_preuve, list) and all(isinstance(r, str) and r.strip() for r in a_preuve)):
        soucis.append("a_preuve n'est pas une liste de ref: de coquilles, ignorée : toutes les étapes de semaine passent seules")
    soucis += soucis_de_risque(cfg)
    rangement = cfg.get("rangement")
    if rangement is not None and not (isinstance(rangement, dict) and isinstance(rangement.get("skill"), str) and rangement["skill"]):
        soucis.append("rangement sans skill, ignoré : l'archivage ne l'attend pas")
    soucis += ob.soucis_controles(cfg.get("controles"))  # RM-623 : la carte d'impact perdrait le contrôle
    soucis += soucis_de_mode(cfg)
    requis = cfg.get("requis", ob.requis_du_dossier(main, cfg)[0])
    if not isinstance(requis, list):
        soucis.append("requis n'est pas une liste")
    else:
        inconnues = [k for k in requis if k not in ob.CLES_GRAMMAIRE and k not in cles]
        if inconnues:
            soucis.append("requis : %s ni de la grammaire ni déclarée(s), ignorée(s)" % ", ".join(map(str, inconnues)))
    if soucis:
        return ligne(VOIR, "Réglages", " ; ".join(soucis), "corriger .claude/roadmap.json : le panneau ignore ces réglages"), cfg
    return ligne(OK, "Réglages", "%d clé(s) déclarée(s)" % len(cles)), cfg


def champs_exiges(rdir, requis, lancees=False):
    """Les tâches ouvertes à qui manque un champ exigé : écrites hors de Claude Code, ou avant.

    `lancees` (#80, `requis_sur`, #176) : seules comptent les tâches lancées, qui portent `qui:` ou `branche:`.
    """
    try:
        with open(os.path.join(rdir, "ROADMAP.md"), encoding="utf-8") as f:
            lignes = [l for l in ob.lignes_de_taches(f.read()) if l.startswith("- [ ]")]
    except OSError:
        return ligne(KO, "Champs exigés", "ROADMAP.md illisible")
    quelles = "lancée(s)" if lancees else "ouverte(s)"
    # #125 : la date d'un parent se calcule sur ses enfants ; due: ne s'y exige pas, sauf récurrent.
    parents = set(re.findall(r"\|\s*parent:\s*#?(?:[A-Z]{2,4}-)?([1-9]\d*)\s*[|\]]", "\n".join(lignes)))
    comptees, incompletes, manquants = 0, 0, set()
    for l in lignes:
        bloc = re.findall(r"`\[([^`]*)\]`", l)
        champs = {}
        for f in (bloc[-1].split("|")[1:] if bloc else []):
            k, _, v = f.strip().partition(":")
            champs[k.strip()] = v.strip()
        if lancees and "qui" not in champs and "branche" not in champs:
            continue
        comptees += 1
        ref = ob.importer.ref_tache(champs.get("id"))  # #813 : « RM-2 » est la mère des filles `parent:2`
        parent = bool(ref) and ref[1] in parents and "tous" not in champs
        absents = [k for k in requis if not champs.get(k) and not (k == "due" and parent)]
        if absents:
            incompletes += 1
            manquants.update(absents)
    if incompletes:
        return ligne(VOIR, "Champs exigés", "%d tâche(s) %s incomplète(s) sur %d (manquent : %s)" % (
            incompletes, quelles, comptees, ", ".join(k for k in requis if k in manquants)),
            "compléter ces lignes : le panneau ne signale que les lignes écrites dans Claude Code")
    return ligne(OK, "Champs exigés", "%d tâche(s) %s, toutes complètes" % (comptees, quelles))


ENFANTS_MAX = 8


def _champs_de(ligne_, prefixe=None):
    """Les champs d'une ligne ; `id`, `parent` et `après` ramenés au numéro nu (#813), sauf le préfixe d'un autre
    projet que `prefixe` (sans préfixe déclaré, tout préfixe se lit)."""
    def nu(v):
        ref = ob.importer.ref_tache(v)
        return (ref and ob.importer.numero_local(v, prefixe or ref[0])) or v
    bloc = re.findall(r"`\[([^`]*)\]`", ligne_)
    champs = {}
    for f in (bloc[-1].split("|")[1:] if bloc else []):
        k, _, v = f.strip().partition(":")
        champs[k.strip()] = v.strip()
    for k in ("id", "parent", "après"):
        if champs.get(k):
            champs[k] = ",".join(nu(x.strip()) for x in champs[k].split(","))
    return champs


def parents_enfants(rdir, prefixe=None):
    """#125 : les règles du modèle seule, parent, enfant, signalées sans rien refuser."""
    def lire(nom):
        try:
            with open(os.path.join(rdir, nom), encoding="utf-8") as f:
                return ob.lignes_de_taches(f.read())
        except OSError:
            return []
    ouvertes = [_champs_de(l, prefixe) for l in lire("ROADMAP.md") if l.startswith("- [ ]")]
    faites = [_champs_de(l, prefixe) for l in lire("ROADMAP-fait.md") if l.startswith("- [x]")]
    par_id = {c["id"]: c for c in ouvertes if c.get("id")}
    parent_de = lambda c: c.get("parent") if c.get("parent") not in (None, "", "-") else None
    enfants = {}
    for c in ouvertes:
        if parent_de(c):
            enfants.setdefault(parent_de(c), []).append(c)
    soucis = []
    for c in ouvertes:
        p = par_id.get(parent_de(c) or "")
        if p and parent_de(p):
            soucis.append("troisième niveau : #%s sous #%s, lui-même rangé sous #%s" % (c.get("id", "?"), p["id"], parent_de(p)))
        for n in re.split(r"[,\s]+", c.get("après", "")):
            if n in par_id and parent_de(par_id[n]) != parent_de(c):
                soucis.append("après: hors du thème : #%s après #%s" % (c.get("id", "?"), n))
        if p and p.get("due") and c.get("due") and c["due"] > p["due"]:
            soucis.append("#%s dû après l'échéance de son thème #%s" % (c.get("id", "?"), p["id"]))
    faits_par_parent = {parent_de(c) for c in faites if parent_de(c)}
    for i, c in par_id.items():
        if i in faits_par_parent and i not in enfants:
            soucis.append("#%s ouvert, toutes ses tasks faites : le cocher" % i)
        if len(enfants.get(i, [])) > ENFANTS_MAX:
            soucis.append("#%s a %d tasks ouvertes : des étapes plus larges ?" % (i, len(enfants[i])))
    if soucis:
        return ligne(VOIR, "Thèmes et tasks", " ; ".join(soucis[:3]) + (" (et %d autre(s))" % (len(soucis) - 3) if len(soucis) > 3 else ""),
                     "corriger ces lignes, ou la skill audit : deux niveaux, après: entre tasks d'un même thème ou entre thèmes")
    nb_enfants = sum(len(v) for k, v in enfants.items() if k in par_id)
    return ligne(OK, "Thèmes et tasks", "%d thème(s), %d task(s) rangée(s)" % (len([k for k in enfants if k in par_id]), nb_enfants))


def _prio_migree(texte):
    """#308 : la grammaire en tête (son exemple en bloc de code, ou sa prose) dit prio:oui : la roadmap est migrée (#300)."""
    bloc = False
    for l in texte.split("\n"):
        if l.lstrip().startswith("```"):
            bloc = not bloc
        if (bloc or not l.startswith("- [")) and "prio:oui" in l:
            return True
    return False


def priorites(rdir):
    """#300 : la priorité est oui ou non ; `prio:1`, `2`, `3` (l'échelle de #130) se migrent par la skill tasks."""
    try:
        with open(os.path.join(rdir, "ROADMAP.md"), encoding="utf-8") as f:
            texte = f.read()
    except OSError:
        texte = ""
    ouvertes = [_champs_de(l) for l in ob.lignes_de_taches(texte) if l.startswith("- [ ]")]
    anciennes = sum(1 for c in ouvertes if c.get("prio") in ("1", "2", "3"))
    oui = sum(1 for c in ouvertes if c.get("prio") == "oui")
    if anciennes and _prio_migree(texte):
        return ligne(KO, "Priorités", "%d ligne(s) revenue(s) à l'ancienne échelle après la migration (la grammaire dit prio:oui)" % anciennes,
                     "skill tasks : python3 scripts/tasks.py prio-oui <dossier>, puis write ; la ligne s'écrit prio:oui ou sans prio:")
    if anciennes:
        return ligne(VOIR, "Priorités", "%d ligne(s) à l'ancienne échelle prio:1, 2, 3 ; la priorité est oui ou non" % anciennes,
                     "skill tasks : python3 scripts/tasks.py prio-oui <dossier>, puis write (prio:1 devient oui, 2 et 3 s'effacent)")
    return ligne(OK, "Priorités", "%d tâche(s) prioritaire(s) (prio:oui)" % oui)


def roadmap_projet(main):
    out = []
    rdir = ob.trouver_roadmap(main)
    if rdir is None or not os.path.isfile(os.path.join(rdir, "ROADMAP.md")):
        out.append(ligne(KO, "Roadmap", "introuvable : .claude/roadmap.json ne désigne pas de ROADMAP.md",
                         "lancer la skill onboarding sur %s" % main))
        return out
    ou = "racine du dossier" if os.path.normpath(rdir) == os.path.normpath(main) else os.path.relpath(rdir, main) + "/"
    with open(os.path.join(rdir, "ROADMAP.md"), encoding="utf-8") as f:
        ouvertes = sum(1 for l in ob.lignes_de_taches(f.read()) if l.startswith("- [ ]"))
    out.append(ligne(OK, "Roadmap", "%s : %d ouverte(s)" % (ou, ouvertes)))
    ecarts = ob.verifier(main)
    if ecarts:
        out.append(ligne(VOIR, "Structure", "%d écart(s) au format, dont : %s" % (len(ecarts), ecarts[0]),
                         "lancer la skill onboarding : elle complète sans rien écraser"))
    else:
        out.append(ligne(OK, "Structure", "conforme au format sans code (CLAUDE.md, roadmap, .claude/roadmap.json)"))
    reglages, cfg = reglages_projet(main)
    out.append(reglages)
    requis, sur = ob.requis_du_dossier(main, cfg)
    out.append(champs_exiges(rdir, requis, lancees=sur == "lancees"))
    out.append(parents_enfants(rdir, cfg.get("prefixe") if isinstance(cfg, dict) else None))
    out.append(priorites(rdir))
    return out


def soucis_de_mode(cfg):
    """`mode` et `requis_sur` que le panneau ne connaît pas (« Projet », « toutes ») : il les ignore sans rien dire.
    `mode` est une ancienne forme (#508) : sans `travail`, la ligne Travail le dit déjà, pas de double message."""
    soucis = []
    mode = cfg.get("mode")
    if mode is not None and ob.nature_declaree(cfg) and mode not in ("auto",) + ob.MODES_FORCES:
        soucis.append("mode « %s » inconnu (auto, code ou projet) : le travail se déduit du dossier" % mode)
    sur = cfg.get("requis_sur")
    if sur is not None and sur not in ob.REQUIS_SUR:
        soucis.append("requis_sur « %s » inconnu (%s), ignoré" % (sur, " ou ".join(ob.REQUIS_SUR)))
    return soucis


def reglages_inconnus(main):
    """Les réglages inconnus d'un projet de code, en une ligne « À voir » ; rien s'il n'y en a pas."""
    try:
        with open(os.path.join(main, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return None
    soucis = soucis_de_mode(cfg) if isinstance(cfg, dict) else []
    if not soucis:
        return None
    return ligne(VOIR, "Réglages", " ; ".join(soucis), "corriger .claude/roadmap.json")


def travail(main, home=None):
    """La nature du projet (#482, #508) : `travail` (code, projet ou hybride) des réglages qu'une session ouverte
    dans le projet lirait (`reglages_effectifs` : .claude/roadmap.json, sinon l'entrée de roadmap-perso.json). KO
    s'il manque (le geste donne la valeur que le dossier propose, les anciennes formes `mode` et `cloud` citées),
    s'il est inconnu, ou pour un projet hybride sans `cles.travail` qui admette code et projet."""
    eff, ou, _ = reglages_effectifs(main, home) if home else (None, None, None)
    cfg = eff if isinstance(eff, dict) else ob._reglages_du_dossier(main)
    ou = ou or ".claude/roadmap.json"
    brut = cfg.get("travail")
    if "travail" in cfg and ob.nature_declaree(cfg) is None:
        return ligne(KO, "Travail", "travail « %s » inconnu (code, projet ou hybride) : la nature n'est pas déclarée" % brut,
                     "corriger \"travail\" dans %s : code, projet ou hybride" % ou)
    if ob.nature_declaree(cfg) is None:
        t, raison = ob.nature_de_reglages(cfg, lambda: ob.detecter_travail(main))
        anciennes = ["%s: %s" % (k, json.dumps(cfg[k], ensure_ascii=False)) for k in ("mode", "cloud") if k in cfg]
        if anciennes:
            vu = "lu pour l'instant comme %s d'après l'ancienne forme %s" % (t, ", ".join(anciennes))
        else:
            vu = "le dossier propose %s (%s)" % (t, raison)
        return ligne(KO, "Travail", "travail absent de %s : %s" % (ou, vu),
                     "ajouter \"travail\": \"%s\" à %s" % (t, ou))
    nature = ob.nature_declaree(cfg)
    if nature == "hybride":
        cles = cfg.get("cles") if isinstance(cfg.get("cles"), dict) else {}
        valeurs = cles.get("travail")
        if not (isinstance(valeurs, list) and (not valeurs or {"code", "projet"} <= set(valeurs))):
            return ligne(KO, "Travail", "Hybride (déclaré), mais cles.travail n'admet pas code et projet : "
                         "une ligne ne peut pas dire sa nature",
                         "ajouter \"cles\": {\"travail\": [\"code\", \"projet\"]} à %s" % ou)
    detail = "%s (déclaré)" % nature.capitalize()
    if "sessions" in cfg:
        detail += " ; sessions:cloud, ancienne forme sans effet, à retirer"
    return ligne(OK, "Travail", detail)


# ---------------------------------------------------------------- hooks en échec

JOURS_HOOKS = 7
SEUIL_HOOKS = 10
MARQUE_ECHEC = '"hook_non_blocking_error"'
JOURS_COPIES = 3  # #746, choix de BBR du 2026-12-09 : trois jours sans rien qui bouge, ce n'est pas normal
SCRIPT_DE_HOOK = re.compile(r"([^\s\"'/\\]+)\.(?:cjs|mjs|js|ts|py|sh|rb|pl)\b")


def dossier_des_journaux(dossier):
    """Le nom que Claude Code donne au dossier des journaux d'un projet sous ~/.claude/projects : son chemin,
    tout ce qui n'est ni lettre ni chiffre remplacé par un tiret."""
    return re.sub(r"[^A-Za-z0-9]", "-", dossier)


def _instant(iso):
    """Un horodatage de journal (« 2026-11-25T10:00:00.000Z », UTC) en secondes ; None s'il est illisible."""
    try:
        return calendar.timegm(time.strptime(str(iso)[:19], "%Y-%m-%dT%H:%M:%S"))
    except ValueError:
        return None


def _nom_du_hook(commande):
    """Le script que lance la commande, sans dossier ni extension (les copies d'un même script, posées sous
    des chemins temporaires différents, n'en font qu'un) ; à défaut, la commande elle-même."""
    m = SCRIPT_DE_HOOK.findall(commande)
    return m[-1] if m else commande.strip()[:60]


def _journaux_du_projet(main, home):
    """Les dossiers de journaux du projet : le sien, ceux des worktrees de l'app (`--claude-worktrees-…`) et
    ceux de ses worktrees git ; jamais un projet voisin dont le nom commence pareil."""
    racine = os.path.join(home, ".claude", "projects")
    nom = dossier_des_journaux(main)
    noms = {nom}
    r = git(main, "worktree", "list", "--porcelain")
    if r.returncode == 0:
        noms |= {dossier_des_journaux(l[9:].strip()) for l in r.stdout.splitlines() if l.startswith("worktree ")}
    try:
        presents = os.listdir(racine)
    except OSError:
        return []
    return sorted(os.path.join(racine, d) for d in presents if d in noms or d.startswith(nom + "--claude-worktrees-"))


def hooks_en_echec(main, home, jours=JOURS_HOOKS, seuil=SEUIL_HOOKS, maintenant=None):
    """Les hooks qui échouent à répétition (#660) : les pièces jointes `hook_non_blocking_error` des journaux
    du projet sur les `jours` derniers jours, regroupées par événement et par script ; une ligne « À voir » par
    hook qui atteint `seuil` échecs, le pire d'abord, avec son nom, sa commande et le dernier échec. Chaque
    échec injecte son erreur dans le contexte de la session, à chaque appel d'outil, sans que personne le voie
    (lego-gitnexus-guard, des semaines sur adBricks, plan #656). Ne retient que le nom du hook, sa commande et
    la date : jamais la sortie du hook ni le contenu d'un message. Un journal que rien n'a touché depuis la
    fenêtre ne s'ouvre pas, et une entrée recopiée d'une session reprise ne compte qu'une fois."""
    fin = _instant(maintenant) if maintenant else time.time()
    debut = fin - jours * 86400
    vus = set()
    hooks = {}
    for d in _journaux_du_projet(main, home):
        for f in glob.glob(os.path.join(d, "*.jsonl")):
            try:
                if os.path.getmtime(f) < debut:
                    continue
                with open(f, encoding="utf-8", errors="replace") as fh:
                    for brut in fh:
                        if MARQUE_ECHEC not in brut:
                            continue
                        try:
                            e = json.loads(brut)
                        except ValueError:
                            continue
                        a = e.get("attachment") if isinstance(e, dict) else None
                        if not isinstance(a, dict) or a.get("type") != "hook_non_blocking_error":
                            continue
                        t = _instant(e.get("timestamp"))
                        if t is None or t < debut or t > fin + 86400:
                            continue
                        uid = e.get("uuid")
                        if uid:
                            if uid in vus:
                                continue
                            vus.add(uid)
                        commande = str(a.get("command") or "")
                        cle = (str(a.get("hookName") or a.get("hookEvent") or "?"), _nom_du_hook(commande))
                        h = hooks.setdefault(cle, {"n": 0, "dernier": 0, "commandes": {}})
                        h["n"] += 1
                        h["dernier"] = max(h["dernier"], t)
                        h["commandes"][commande] = h["commandes"].get(commande, 0) + 1
            except OSError:
                continue
    lignes = []
    for (evenement, nom), h in sorted(hooks.items(), key=lambda kv: (-kv[1]["n"], kv[0])):
        if h["n"] < seuil:
            continue
        commande = max(h["commandes"].items(), key=lambda kv: (kv[1], kv[0]))[0]
        chemins = " (%d chemins)" % len(h["commandes"]) if len(h["commandes"]) > 1 else ""
        lignes.append(ligne(
            VOIR, "Hooks en échec",
            "%s · %s : %d échecs sur %d jours, le dernier le %s ; commande%s : %s" % (
                evenement, nom, h["n"], jours, time.strftime("%Y-%m-%d", time.localtime(h["dernier"])), chemins,
                commande if len(commande) <= 200 else commande[:200] + "…"),
            "réparer ou retirer ce hook là où il est déclaré (hooks de ~/.claude/settings.json, du .claude/settings.json "
            "du projet, ou du plugin qui le pose) : chaque échec ajoute son erreur au contexte de la session"))
    return lignes


def _taille(chemin):
    """La place que prend un dossier sur le disque, en octets, par `du -sk` ; None s'il ne répond pas."""
    r = lancer(["du", "-sk", chemin], timeout=120)
    try:
        return int(r.stdout.split()[0]) * 1024 if r and r.returncode == 0 else None
    except (IndexError, ValueError):
        return None


def _octets(n):
    """« 3,9 Go », « 512 Mo », « 12 Ko » : une taille lisible, à la française."""
    for unite, pas in (("Go", 1024 ** 3), ("Mo", 1024 ** 2), ("Ko", 1024)):
        if n >= pas:
            v = n / pas
            return ("%.1f" % v).replace(".", ",") + " " + unite if v < 10 else "%d %s" % (round(v), unite)
    return "%d Ko" % max(1, round(n / 1024))


def _derniere_activite(copie):
    """L'instant du dernier mouvement d'une copie git, sans parcourir ses fichiers (3 à 4 Go) : son dernier
    commit, son HEAD, son index et son journal de HEAD (un checkout, un add, un status les touchent), son dossier
    et ce qu'il contient au premier niveau."""
    instants = []
    r = git(copie, "log", "-1", "--format=%ct")
    if r.returncode == 0 and r.stdout.strip().isdigit():
        instants.append(int(r.stdout.strip()))
    r = git(copie, "rev-parse", "--absolute-git-dir")
    chemins = [copie]
    if r.returncode == 0:
        gitdir = r.stdout.strip()
        chemins += [os.path.join(gitdir, x) for x in ("HEAD", "index", os.path.join("logs", "HEAD"))]
    try:
        chemins += [os.path.join(copie, x) for x in os.listdir(copie)]
    except OSError:
        pass
    for c in chemins:
        try:
            instants.append(os.lstat(c).st_mtime)
        except OSError:
            continue
    return max(instants) if instants else None


def copies_hors_app(main, home, jours=JOURS_COPIES, maintenant=None):
    """Les copies git du projet faites hors de l'app (#746) : ni sous `.claude/worktrees` (l'app les retire à
    l'archivage de leur session), ni la copie unique du gardien (`Gardien-<projet>`, réutilisée d'une PR à l'autre).
    Une ligne « À voir » par copie où aucune session ouverte de l'app ne travaille et où rien n'a bougé depuis
    `jours` jours, avec sa taille et la commande qui la retire sans perte. Lecture seule : rien ne se supprime."""
    fin = maintenant or time.time()
    principal = os.path.realpath(main)
    r = git(principal, "worktree", "list", "--porcelain")
    if r.returncode != 0:
        return []
    de_l_app = os.path.join(principal, ".claude", "worktrees") + os.sep
    gardien = copie_gardien.copie_du_gardien(principal) if copie_gardien else None
    ouvertes = session_app.dossiers_des_sessions_ouvertes(home)
    lignes = []
    blocs = [b for b in r.stdout.split("\n\n") if b.strip()]
    for bloc in blocs:
        champs = bloc.splitlines()
        if not champs or not champs[0].startswith("worktree ") or any(c.startswith("prunable") for c in champs):
            continue
        copie = os.path.realpath(champs[0][9:].strip())
        if copie == principal or (copie + os.sep).startswith(de_l_app) or copie == gardien or not os.path.isdir(copie):
            continue
        if any(d == copie or d.startswith(copie + os.sep) for d in ouvertes):
            continue
        derniere = _derniere_activite(copie)
        if derniere is None or fin - derniere < jours * 86400:
            continue
        taille = _taille(copie)
        lignes.append(ligne(
            VOIR, "Copies hors de l'app",
            "%s : %s, inactive depuis %s, aucune session ouverte n'y travaille" % (
                copie, _octets(taille) if taille is not None else "taille inconnue",
                "%d jour%s" % (int((fin - derniere) // 86400), "s" if (fin - derniere) >= 2 * 86400 else "")),
            "la retirer sans perte : python3 \"%s\" retirer \"%s\" (ses commits orphelins vont dans une branche "
            "sauvegarde/…, puis git worktree remove sans --force, qui refuse s'il reste du travail non commité)" % (
                os.path.join(os.path.dirname(os.path.dirname(HERE)), "maestro", "scripts", "copie_gardien.py"), copie)))
    return lignes


# ---------------------------------------------------------------- ensemble


def nom_utilisateur(home):
    """Le nom de l'utilisateur dans ~/.claude/roadmap-perso.json (#79) : sans lui, Claude dit
    « l'utilisateur » et rien ne compte « À moi ». Le réglage `me` du plugin, que le doctor ne lit
    pas, peut aussi le donner : d'où À voir, pas KO."""
    chemin = os.path.join(home, ".claude", "roadmap-perso.json")
    donnees = _json(chemin)
    me = donnees.get("me") if isinstance(donnees, dict) else None
    noms = [me] if isinstance(me, str) else me if isinstance(me, list) else []
    noms = [n.strip() for n in noms if isinstance(n, str) and n.strip()]
    if noms:
        return ligne(OK, "Nom de l'utilisateur", "%s (~/.claude/roadmap-perso.json)" % ", ".join(noms))
    return ligne(VOIR, "Nom de l'utilisateur", "aucun nom : Claude dira « l'utilisateur » et rien ne comptera « À moi »",
                 "écrire {\"me\": [\"Ton nom\"]} dans ~/.claude/roadmap-perso.json (l'onboarding le fait), "
                 "ou remplir le réglage « Tes noms dans les roadmaps » du plugin")


def _est_roadmap(plugin_id):
    return plugin_id.startswith("roadmap@")


def _place(liste, est):
    """La place du premier id de `liste` qui vérifie `est`, ou la longueur de la liste."""
    return next((i for i, p in enumerate(liste or []) if isinstance(p, str) and est(p)), len(liste or []))


def sec_default(home, gere=None):
    """sec-default (#116) : Claude Code pose son plugin intégré cc-plugin-sec-default devant les plugins
    installés sur une machine aux réglages gérés et pour une organisation Team ou Enterprise, sauf si
    des réglages gérés posent prependPlugins. Il saute alors les hooks classiques du plugin roadmap, qui
    passe par ses voies de secours : À voir, jamais KO. L'admin peut poser le plugin en appendPlugins."""
    gere = GERE if gere is None else gere
    fichiers = [os.path.join(gere, "managed-settings.json")] + sorted(glob.glob(os.path.join(gere, "managed-settings.d", "*.json")))
    # Les réglages gérés à distance (console d'admin), que Claude Code garde dans ~/.claude.
    fichiers.append(os.path.join(home, ".claude", "remote-settings.json"))
    lus = [_json(f) for f in fichiers if os.path.isfile(f)]
    reglages = [d.get("settings") if isinstance(d.get("settings"), dict) else d for d in lus if isinstance(d, dict)]
    # Les ajouts de managed-settings.d passent après le fichier de base : le dernier qui pose une clé l'emporte.
    prepend = append = None
    for d in reglages:
        if isinstance(d.get("prependPlugins"), list):
            prepend = d["prependPlugins"]
        if isinstance(d.get("appendPlugins"), list):
            append = d["appendPlugins"]
    # Posé en appendPlugins, le plugin est au rang où sec-default rend la main ; en prependPlugins,
    # seulement devant sec-default (derrière lui, il serait sauté comme un plugin installé).
    if _place(append, _est_roadmap) < len(append or []):
        return ligne(OK, "Hooks du plugin", "roadmap posé par l'admin en appendPlugins : tous ses hooks tournent")
    if _place(prepend, _est_roadmap) < _place(prepend, lambda p: p in SEC_DEFAULT):
        return ligne(OK, "Hooks du plugin", "roadmap posé par l'admin en prependPlugins : tous ses hooks tournent")
    compte = _json(os.path.join(home, ".claude.json"))
    org = (compte.get("oauthAccount") or {}).get("organizationType") if isinstance(compte, dict) else None
    if prepend is not None and not any(p in SEC_DEFAULT for p in prepend):
        return ligne(OK, "Hooks du plugin", "les réglages gérés posent prependPlugins sans sec-default : tous les hooks tournent")
    if prepend is not None:
        raison = "listé dans prependPlugins"
    elif org in ("claude_team", "claude_enterprise"):
        raison = "compte %s" % ("Enterprise" if org == "claude_enterprise" else "Team")
    elif reglages or os.path.isfile(os.path.join(gere, "managed-mcp.json")):
        raison = "réglages gérés sur cette machine"
    else:
        return ligne(OK, "Hooks du plugin", "ni réglages gérés ni compte Team ou Enterprise : pas de sec-default")
    return ligne(VOIR, "Hooks du plugin",
                 "sec-default (%s) saute les hooks classiques du plugin, qui passe par ses voies de secours : "
                 "après une compaction, les réglages de session complets ne reviennent pas, et le rappel de fin "
                 "de tour arrive en message, un tour de plus" % raison,
                 "rien d'obligatoire ; pour tout retrouver, l'admin de l'organisation ajoute aux réglages gérés "
                 "\"enabledPlugins\": {\"roadmap@roadmap\": true} et \"appendPlugins\": [\"roadmap@roadmap\"] "
                 "(catalogue bbr21/roadmap-plugin), sec-default restant en place")


def chez_codex(home):
    """Codex reçoit-il la méthode de Roadmap, et voit-il ses skills (RM-910, RM-911) ? Aucune ligne sans Codex ; jamais
    KO : Claude reçoit tout du plugin. L'approbation du hook ne se lit pas ici : elle se voit dans l'app de Codex."""
    etat, detail = codex_hook.etat(home)
    if etat == "sans-codex":
        return []
    if etat == "posé":
        lignes = [ligne(OK, "Méthode chez Codex", detail)]
    else:
        lignes = [ligne(VOIR, "Méthode chez Codex", detail, {
            "illisible": "réparer ce fichier à la main : rien ne l'écrase",
            "sans-script": "claude plugin marketplace update roadmap",
        }.get(etat, "avec l'accord de la personne : python3 %s poser, puis elle approuve le hook dans l'app de Codex"
              % shlex.quote(os.path.abspath(codex_hook.__file__))))]
    etat, detail, geste = codex_hook.liens(home)
    if etat == "posé":
        lignes.append(ligne(OK, "Skills chez Codex", detail))
    elif etat != "sans-skills":
        lignes.append(ligne(VOIR, "Skills chez Codex", detail,
                            "la personne lance : %s" % geste if geste else "regarder ce lien avant d'y toucher"))
    return lignes


def design_system(main):
    """Le design system que déclare `.claude/roadmap.json` (#129), sur lequel s'appuie toute maquette.

    Dans les deux modes. Absent : « À voir », avec ce que le projet a déjà (un `design/`, un modèle de
    deck) ou la proposition d'en poser un. Un chemin local doit exister ; une adresse ne se vérifie pas.
    """
    commande = 'python3 "<dossier de la skill onboarding>/scripts/onboarding.py" design %s --poser \'[…]\'' % main
    try:
        with open(os.path.join(main, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        cfg = None
    design = cfg.get("design") if isinstance(cfg, dict) else None
    if design == "aucun":
        return ligne(OK, "Design system", "aucun, choisi : les maquettes ne proposent pas d'en poser un")
    if design is None or design == []:
        candidats = ob.reperer_design(main)
        if candidats:
            return ligne(VOIR, "Design system", "pas déclaré ; déjà là : %s" % ", ".join(candidats[:5]),
                         "le déclarer pour que toute maquette s'y appuie : " + commande)
        return ligne(VOIR, "Design system", "pas déclaré, et aucun trouvé dans le projet",
                     "en poser un (composants et variables, ou modèles de document et de deck), puis le déclarer : "
                     + commande + ' ; ou « "aucun" » si le projet s\'en passe')
    try:
        entrees = ob.normaliser_design(design)
    except ob.Erreur as e:
        return ligne(VOIR, "Design system", "illisible, ignoré par le panneau : %s" % e, "corriger « design » : " + commande)
    absents = [e["chemin"] for e in entrees if not re.match(r"^https?://", e["chemin"])
               and not os.path.exists(os.path.join(main, os.path.expanduser(e["chemin"])))]
    if absents:
        return ligne(VOIR, "Design system", "introuvable(s) : %s" % ", ".join(absents),
                     "corriger le chemin dans « design » : " + commande)
    return ligne(OK, "Design system", ", ".join(e["chemin"] for e in entrees))


def prefixe_du_projet(main):
    """La ligne « Préfixe » (#813) : le préfixe de numéro que déclare `.claude/roadmap.json` (`prefixe`, 2 à 4
    majuscules, `id:RM-815`). Déclaré et valide : OK ; déclaré et invalide : KO ; absent : une information, pas une
    erreur (les numéros restent nus). Dans les deux modes."""
    try:
        with open(os.path.join(main, ".claude", "roadmap.json"), encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return ligne(OK, "Préfixe", "aucun : les numéros restent nus (#815)")
    declare = cfg.get("prefixe") if isinstance(cfg, dict) else None
    if declare is None:
        proposition = ob.proposer_prefixe(cfg.get("name") if isinstance(cfg.get("name"), str) else os.path.basename(main))
        return ligne(OK, "Préfixe", "aucun : les numéros restent nus (#815)%s" % (
            " ; pour qu'ils portent le projet (id:%s-815) : onboarding.py prefixe %s --poser %s" % (
                proposition, main, proposition) if proposition else ""))
    if not isinstance(declare, str) or not ob.PREFIXE_RE.match(declare):
        return ligne(KO, "Préfixe", "« %s » : 2 à 4 lettres majuscules attendues (RM)" % declare,
                     "corriger « prefixe » dans .claude/roadmap.json, ou le retirer (les numéros redeviennent nus)")
    return ligne(OK, "Préfixe", "%s : les lignes neuves portent id:%s-N" % (declare, declare))


def regles_du_projet(main):
    """Les règles de la roadmap (#167) et ce que le projet déclare sur elle (#158 : `regles`,
    `ecriture`, `preuves`), dans les deux modes. Le fichier des règles manque, ou une écriture
    illisible bloque la skill tasks : KO. Ni roadmap ni rien de déclaré : pas de ligne."""
    d = ob.declarations(main)
    if d["regles"] is None and d["ecriture"] is None and not d["ecriture_illisible"] and not d["preuves"] and not d["soucis"]:
        return None
    correction = "corriger .claude/roadmap.json (regles, ecriture {outil, consigne}, preuves), ou poser le fichier qui manque"
    regles = d["regles"]
    if regles and not regles["existe"]:
        pose = "python3 %s regles %s" % (os.path.abspath(ob.__file__), main)
        correction = (pose if regles["defaut"]
                      else "corriger « regles » de .claude/roadmap.json, ou y poser le fichier : " + pose)
        return ligne(KO, "Règles du projet", " ; ".join(d["soucis"]), correction)
    if d["ecriture_illisible"]:
        return ligne(KO, "Règles du projet", " ; ".join(d["soucis"]), correction)
    if d["soucis"]:
        return ligne(VOIR, "Règles du projet", " ; ".join(d["soucis"]), correction)
    parties = []
    if regles:
        parties.append("règles %s" % regles["chemin"])
    if d["ecriture"]:
        parties.append("écriture par %s" % d["ecriture"]["outil"])
    if d["preuves"]:
        parties.append("preuves : %s" % ", ".join(p["lieu"] for p in d["preuves"]))
    return ligne(OK, "Règles du projet", " ; ".join(parties))


def regles_de_l_outil(main):
    """La section « Règles de l'outil » du fichier des règles (#290), comparée à celle du modèle du mode :
    à jour, OK ; absente ou différente, « À voir », avec la commande qui la pose seule. Sans fichier des
    règles, pas de ligne : « Règles du projet » est déjà KO, avec la commande qui pose le fichier entier."""
    e = ob.etat_regles_outil(main)
    if e is None:
        return None
    mode = "Projet" if e["mode"] == "projet" else "Code"
    if e["etat"] == "a_jour":
        return ligne(OK, "Règles de l'outil", "%s : à jour avec le modèle du mode %s" % (e["chemin"], mode))
    pose = "python3 %s regles --outil %s" % (os.path.abspath(ob.__file__), main)
    quoi = "absente" if e["etat"] == "absente" else "différente du modèle du mode %s" % mode
    return ligne(VOIR, "Règles de l'outil", "%s : section « Règles de l'outil » %s" % (e["chemin"], quoi),
                 pose + " (la seule section, les règles du projet gardées)")


# Les couleurs d'axe du panneau (#286), dans l'ordre de `AXIS_NAMES` de hooks/parse.ts.
COULEURS_AXE = ("bleu", "orange", "vert", "jaune", "violet", "turquoise", "rose", "gris")
SLUG_AXE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
NOM_AXE_MAX = 40


def axes_declares(main, home=None):
    """`axes` (#286) de `.claude/roadmap.json`, sinon de l'entrée de `~/.claude/roadmap-perso.json` dont un
    `match` contient le dossier ; et d'où il vient. Rien de déclaré : (None, None)."""
    chemin = os.path.join(main, ".claude", "roadmap.json")
    if os.path.isfile(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            cfg = None
        if isinstance(cfg, dict) and "axes" in cfg:
            return cfg["axes"], ".claude/roadmap.json"
        return None, None
    perso = os.path.join(home or os.path.expanduser("~"), ".claude", "roadmap-perso.json")
    try:
        with open(perso, encoding="utf-8") as f:
            sources = (json.load(f) or {}).get("sources") or []
    except (OSError, ValueError, AttributeError):
        return None, None
    principal = os.path.normpath(main)
    for src in sources if isinstance(sources, list) else []:
        if not isinstance(src, dict) or "axes" not in src:
            continue
        matchs = [m for m in src.get("match") or [] if isinstance(m, str) and m]
        if any(principal.startswith(os.path.normpath(os.path.expanduser(m))) for m in matchs):
            return src["axes"], "roadmap-perso.json (source %s)" % src.get("name", "?")
    return None, None


def axes_portes(rdir):
    """Les axes que portent les lignes de ROADMAP.md et ROADMAP-fait.md."""
    out = set()
    for nom in ("ROADMAP.md", "ROADMAP-fait.md"):
        try:
            with open(os.path.join(rdir, nom), encoding="utf-8") as f:
                lignes = ob.lignes_de_taches(f.read())
        except OSError:
            continue
        for l in lignes:
            bloc = re.findall(r"`\[([^`]*)\]`", l)
            if bloc:
                out.add(bloc[-1].split("|")[0].strip())
    return out


def axes_du_projet(main, home=None):
    """La couleur et le nom choisis des axes (#286, `axes`), que le panneau ignore sans rien dire quand ils
    sont mal écrits : une clé qui n'est pas un slug, une couleur inconnue, un nom vide ; un nom de plus de
    40 caractères, il le coupe. Un axe qu'aucune ligne ne porte ne se voit nulle part. Rien de déclaré : pas de ligne."""
    axes, ou = axes_declares(main, home)
    if axes is None:
        return None
    correction = "corriger « axes » de %s, ou rééditer l'axe au crayon du panneau" % ou
    if not isinstance(axes, dict):
        return ligne(VOIR, "Axes", "axes n'est pas un objet (slug d'axe → { couleur, nom }), ignoré", correction)
    rdir = ob.trouver_roadmap(main)
    portes = axes_portes(rdir) if rdir else set()
    soucis = []
    for axe, style in axes.items():
        if not SLUG_AXE.match(axe):
            soucis.append("« %s » n'est pas un slug d'axe (minuscules, chiffres, tirets), ignoré" % axe)
            continue
        if not isinstance(style, dict):
            soucis.append("%s : ni couleur ni nom (un objet { couleur, nom } attendu), ignoré" % axe)
            continue
        couleur = style.get("couleur")
        if couleur is not None and couleur not in COULEURS_AXE:
            soucis.append("%s : couleur « %s » inconnue (%s), ignorée" % (axe, couleur, ", ".join(COULEURS_AXE)))
        nom = style.get("nom")
        if nom is not None:
            if not isinstance(nom, str) or not nom.strip():
                soucis.append("%s : nom vide, ignoré" % axe)
            elif len(" ".join(nom.split())) > NOM_AXE_MAX:
                soucis.append("%s : nom de plus de 40 caractères, coupé par le panneau" % axe)
        if rdir and axe not in portes:
            soucis.append("« %s » : aucune ligne ne le porte (axe renommé ou retiré ?)" % axe)
    if soucis:
        return ligne(VOIR, "Axes", " ; ".join(soucis), correction)
    return ligne(OK, "Axes", "%d axe(s) à couleur ou nom choisi, dans %s" % (len(axes), ou))


# ---------------------------------------------------------------- réglage cloud (#408, #444, #453)

PERSO = "~/.claude/roadmap-perso.json"
# Les clés d'une entrée de roadmap-perso.json qui ne se recopient pas d'un .claude/roadmap.json : elles disent où.
CLES_DE_PLACE = ("dir", "name", "match")


def depot_de(v):
    """`owner/repo` d'un `depot` ou d'une adresse GitHub, comme `depotOf` du panneau ; None sinon."""
    if not isinstance(v, str):
        return None
    v = v.strip()
    if DEPOT_GITHUB.match(v):
        return re.sub(r"\.git$", "", v)
    if ADRESSE_GITHUB.match(v):
        return re.sub(r"(\.git)?/?$", "", re.split(r"github\.com[:/]", v, maxsplit=1)[1])
    return None


def _chemin(p):
    return os.path.normpath(os.path.expanduser(p))


def _dans(p, racine):
    return p == racine or p.startswith(racine.rstrip(os.sep) + os.sep)


def sources_perso(home):
    """Les entrées lisibles de `sources` de ~/.claude/roadmap-perso.json, comme `parseSources` du panneau."""
    try:
        with open(os.path.join(home, ".claude", "roadmap-perso.json"), encoding="utf-8") as f:
            sources = (json.load(f) or {}).get("sources") or []
    except (OSError, ValueError, AttributeError):
        return []
    return [s for s in sources if isinstance(s, dict) and isinstance(s.get("name"), str)
            and isinstance(s.get("dir"), str) and isinstance(s.get("match"), list)]


def _matchs(src):
    return [_chemin(m) for m in src.get("match") or [] if isinstance(m, str) and m]


def entrees_du_projet(main, home):
    """Les entrées de roadmap-perso.json du même projet : leur roadmap ou l'un de leurs dossiers est dans `main`."""
    racine = _chemin(main)
    return [s for s in sources_perso(home)
            if _dans(_chemin(s["dir"]), racine) or any(_dans(m, racine) for m in _matchs(s))]


def reglages_effectifs(main, home):
    """Les réglages que lit une session ouverte dans `main`, dans l'ordre du panneau (`localSource`) :
    `.claude/roadmap.json`, sinon l'entrée de roadmap-perso.json au plus long préfixe. Et où les écrire."""
    chemin = os.path.join(main, ".claude", "roadmap.json")
    if os.path.isfile(chemin):
        try:
            with open(chemin, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            return None, None, None
        return (cfg, ".claude/roadmap.json", None) if isinstance(cfg, dict) else (None, None, None)
    racine, meilleure = _chemin(main), None
    for src in sources_perso(home):
        for m in _matchs(src):
            if _dans(racine, m) and (meilleure is None or len(m) > meilleure[0]):
                meilleure = (len(m), src)
    if meilleure:
        src = meilleure[1]
        return src, "l'entrée « %s » de %s" % (src["name"], PERSO), src
    return {}, ".claude/roadmap.json", None


def _origine(dossier):
    return depot_de(git(dossier, "remote", "get-url", "origin").stdout.strip()) if os.path.isdir(dossier) else None


def clone_local(depot, candidats):
    """Le premier dossier des candidats dont l'origine git est `depot` (sans tenir à la casse)."""
    for c in candidats:
        o = _origine(c)
        if o and o.lower() == depot.lower():
            return c
    return None


def _cle(k, v):
    texte = json.dumps(v, ensure_ascii=False)
    return "%s: %s" % (json.dumps(k), texte if len(texte) <= 60 else "…")


def _cloud_permis(home):
    """« Autoriser le cloud » (RM-625), lu dans le réglage de la personne sous `home`."""
    return cloud_permis is None or cloud_permis.permis(os.path.join(home, ".claude", "reglages-session.json"))


def _regles_cloud(clone, depot):
    """(ce qui ne va pas, le geste) des règles communes de `clone` (RM-870), ou None si elles sont à jour, ou plus
    récentes que ce plugin (posées depuis un autre poste)."""
    e = ob.etat_regles_cloud(clone)
    if e["etat"] in ("a_jour", "plus_recent"):
        return None
    if e["etat"] == "casse":
        return ("%s : les marqueurs des règles communes de docs/session-cloud.md sont abîmés" % depot,
                "réparer ou retirer les lignes « <!-- roadmap:regles-cloud … --> » de %s" % e["chemin"])
    quoi = {"absent": "sans docs/session-cloud.md : une session cloud n'y trouve pas ses règles",
            "sans_bloc": "docs/session-cloud.md sans les règles communes du plugin",
            "en_retard": "règles communes de docs/session-cloud.md en retard (v%s, le plugin a la v%d)" % (e["version"], e["modele"]),
            "modifie": "règles communes de docs/session-cloud.md retouchées sur place"}[e["etat"]]
    return ("%s, %s" % (depot, quoi) if e["etat"] == "absent" else "%s : %s" % (depot, quoi),
            "python3 %s cloud %s --appliquer (la partie du projet est gardée), puis committer et pousser" % (
                os.path.abspath(ob.__file__), clone))


def controles_du_projet(main):
    """RM-870 : un projet de code sans `controles` ne dit pas à ses sessions quel contrôle lancer avant « prête » ;
    une liste vide est une réponse. Un projet sans code n'a pas de ligne."""
    cfg = ob._reglages_du_dossier(main)
    if not cfg or "controles" in cfg or ob.nature_du_projet(main)[0] == "projet":
        return None
    return ligne(VOIR, "Contrôles", "controles non déclaré : ni la carte d'impact ni une session cloud ne savent quel "
                 "contrôle du projet lancer avant « prête »",
                 "ajouter à .claude/roadmap.json \"controles\": [\"<la commande>\"], ou [] s'il n'y en a aucun")


def cloud_du_projet(main, home):
    """Le cloud du projet (#453, #482, #508) : ouvert à tout projet, sans réglage ; la ligne dit ce qu'il y faut selon
    la nature (`travail`). Projet : le dépôt porte (`depot` ou origine git), sans lui « À voir » (le ▶ Cloud
    refusera). Code ou hybride : sans dépôt GitHub, local seulement ; avec lui, docs/session-cloud.md (« À voir »
    avec le geste de copie s'il manque ou si aucun clone local ne le montre). Une ligne, avec le geste, écrit là
    où la session lit ses réglages. Coupé par la personne (RM-625) : une seule ligne OK qui le dit."""
    if not _cloud_permis(home):
        return ligne(OK, "Cloud", "coupé par la personne (volet Réglages, « Autoriser le cloud ») : tout part en local")
    eff, ou, entree = reglages_effectifs(main, home)
    if eff is None:
        return None  # .claude/roadmap.json illisible : la ligne Réglages le dit déjà.
    nature, _ = ob.nature_de_reglages(eff, lambda: ob.detecter_travail(main))
    depot_declare = depot_de(eff.get("depot"))
    depot = depot_declare or _origine(main)
    candidats = [main] + [m for e in ([entree] if entree else entrees_du_projet(main, home)) for m in _matchs(e)]
    if nature == "projet":
        if depot:
            # Un projet sans code dont le dépôt porte quand même des règles cloud (adBricks) les garde à jour.
            clone = clone_local(depot, candidats)
            souci = _regles_cloud(clone, depot) if clone and os.path.isfile(os.path.join(clone, ob.DOC_CLOUD)) else None
            if souci:
                return ligne(VOIR, "Cloud", "missions cloud depuis %s" % souci[0], souci[1])
            return ligne(OK, "Cloud", "missions cloud depuis le dépôt porte %s : ni branche, ni PR, ni "
                         "docs/session-cloud.md (réglage lu dans %s)" % (depot, ou))
        return ligne(VOIR, "Cloud", "projet sans dépôt porte sur GitHub (ni depot, ni origine git) : le ▶ Cloud refusera, "
                     "la carte de mission n'a rien d'où partir",
                     "créer le dépôt porte privé et vide, sans rien y pousser (gh repo create <compte>/<nom>-porte "
                     "--private ; dans %s : .gitignore à *, git init -b main, git remote add origin "
                     "https://github.com/<compte>/<nom>-porte.git), puis ajouter \"depot\": \"<compte>/<nom>-porte\" "
                     "à %s" % (main, ou))
    # Code ou hybride : un hybride a du code, et ses lignes travail:projet partent d'un dépôt, le même.
    mission = " ; ses lignes travail:projet partent en mission depuis ce même dépôt" if nature == "hybride" else ""
    if not depot:
        return ligne(OK, "Cloud", "local seulement : pas de dépôt GitHub, rien à cloner%s" % (
            " (une ligne travail:projet a besoin d'un dépôt pour partir en mission)" if nature == "hybride" else ""))
    if depot_declare:
        clone = clone_local(depot, candidats)
    else:
        clone = main
    if not clone:
        return ligne(VOIR, "Cloud", "cloud ouvert sur %s : aucun clone local, docs/session-cloud.md non vérifié%s" % (depot, mission),
                     "cloner %s, puis python3 %s cloud <le clone>" % (depot, os.path.abspath(ob.__file__)))
    souci = _regles_cloud(clone, depot)
    if souci:
        return ligne(VOIR, "Cloud", "cloud ouvert sur %s%s" % (souci[0], mission), souci[1])
    # RM-443 : un catalogue que le dépôt déclare n'est pas ajouté en VM (doc de Claude Code, « cloud environments »).
    plugin = (" ; le dépôt ne charge pas le plugin dans la VM : le compactage au seuil demande le script de "
              "l'environnement ou le compte claude.ai, non vérifiés d'ici")
    return ligne(OK, "Cloud", "cloud ouvert sur %s, docs/session-cloud.md à jour%s (réglage lu dans %s)%s" % (depot, mission, ou, plugin))


def depots_cloud(main, home):
    """Les dépôts où le projet lance ses sessions cloud, avec leur clone local (#758) : [(owner/repo, clone ou None)].
    Le dépôt principal (`depot` des réglages effectifs, sinon l'origine git ; son clone est `main` sans `depot`
    déclaré), puis chaque entrée valide de `depots`, sans doublon (casse ignorée)."""
    eff, _, entree = reglages_effectifs(main, home)
    if eff is None:
        return []
    candidats = [main] + [m for e in ([entree] if entree else entrees_du_projet(main, home)) for m in _matchs(e)]
    declare = depot_de(eff.get("depot"))
    noms = [(declare or _origine(main), None if declare else main)]
    noms += [(depot_de(d), None) for d in (eff.get("depots") if isinstance(eff.get("depots"), list) else [])]
    vus, res = set(), []
    for nom, clone in noms:
        if not nom or nom.lower() in vus:
            continue
        vus.add(nom.lower())
        res.append((nom, clone or clone_local(nom, candidats)))
    return res


def soucis_de_risque(cfg):
    """RM-844 : un `risque` mal écrit ne protège rien, et personne ne le verrait."""
    risque = cfg.get("risque")
    if risque is None:
        return []
    if not isinstance(risque, dict):
        return ["risque n'est pas un objet, ignoré : aucune PR ne revient à la personne"]
    soucis = ["risque.%s inconnu, ignoré (fichiers, protections, avant_clients ou prod_ouverte)" % k
              for k in sorted(set(risque) - {"fichiers", "protections", "avant_clients", "prod_ouverte"})]
    listes = {}
    for cle in ("fichiers", "protections"):
        dits = risque.get(cle, [])
        dits = [dits] if isinstance(dits, str) else dits
        listes[cle] = isinstance(dits, list) and all(isinstance(x, str) and x.strip() for x in dits) and dits
        if listes[cle] is False or (not listes[cle] and dits != []):
            soucis.append("risque.%s n'est pas une liste de chemins : ce qui n'en est pas un ne protège rien" % cle)
    for cle in ("avant_clients", "prod_ouverte"):
        if not isinstance(risque.get(cle, False), bool):
            soucis.append("risque.%s n'est ni true ni false, ignoré" % cle)
    if risque.get("avant_clients") is True and not listes["protections"]:  # RM-890 : un doute retient
        soucis.append("risque.avant_clients sans risque.protections lisible : ignoré, le gardien ne fusionne aucune PR à "
                      "haut risque")
    return soucis


def permissions_cloud(main, home):
    """La ligne « Permissions cloud » (#758) : chaque dépôt des sessions cloud d'un projet de code ou hybride doit
    porter, dans son clone local, la liste allow du modèle de l'onboarding. Règle manquante ou clone absent :
    « À voir ». Pas de ligne pour un projet sans code, sans dépôt, aux réglages illisibles, ou cloud coupé (RM-625)."""
    if not _cloud_permis(home):
        return None
    eff, _, _ = reglages_effectifs(main, home)
    if eff is None:
        return None
    nature, _ = ob.nature_de_reglages(eff, lambda: ob.detecter_travail(main))
    if nature == "projet":
        return None
    depots = depots_cloud(main, home)
    if not depots:
        return None
    onb = os.path.join(os.path.dirname(os.path.abspath(ob.__file__)), "onboarding.py")
    ok, a_voir, a_completer = [], [], []
    for nom, clone in depots:
        if not clone:
            a_voir.append("%s : aucun clone local, liste allow non vérifiée" % nom)
            continue
        try:
            n = ob.permissions_du_projet(clone, home=home)["ecarts"]
        except ob.Erreur as e:
            a_voir.append("%s : %s" % (nom, e))
            continue
        if n:  # règles à ajouter, anciens interdits à retirer, garde des gestes irréparables à poser (#803)
            a_voir.append("%s : %d écart(s) à la liste des sessions cloud dans %s" % (nom, n, clone))
            a_completer.append(clone)
        else:
            ok.append(nom)
    if not a_voir:
        return ligne(OK, "Permissions cloud", "liste des sessions cloud présente dans %s ; une publication d'Artifact "
                     "garde un clic en cloud (#758)" % ", ".join(ok))
    gestes = ["python3 %s permissions %s --appliquer" % (onb, c) for c in a_completer]
    correction = ("%s, puis committer .claude/settings.json et pousser" % " ; ".join(gestes) if gestes
                  else "cloner le dépôt, puis relancer le doctor")
    return ligne(VOIR, "Permissions cloud", " ; ".join(a_voir), correction)


def reglages_masques(main, home):
    """Une clé de .claude/roadmap.json sans effet dans les sessions ouvertes hors de `main` que couvre l'entrée
    du même projet dans roadmap-perso.json : là, l'entrée fait foi (cas d'adBricks, 2026-11-11). « À voir »."""
    eff, ou, entree = reglages_effectifs(main, home)
    if not eff or ou != ".claude/roadmap.json":
        return None
    racine = _chemin(main)
    soucis, gestes = [], []
    for src in entrees_du_projet(main, home):
        dehors = [m for m in _matchs(src) if not _dans(m, racine)]
        cles = [k for k in eff if k not in CLES_DE_PLACE and src.get(k) != eff[k]]
        if not dehors or not cles:
            continue
        soucis.append("%s de .claude/roadmap.json sans effet dans les sessions ouvertes de %s : l'entrée « %s » de %s "
                      "y fait foi" % (", ".join(cles), ", ".join(dehors), src["name"], PERSO))
        gestes.append("copier dans l'entrée « %s » de %s : %s" % (src["name"], PERSO, ", ".join(_cle(k, eff[k]) for k in cles)))
    if not soucis:
        return None
    return ligne(VOIR, "Réglages masqués", " ; ".join(soucis), " ; ".join(gestes))


def annuaire_du_projet(main, home, reparer=False):
    """#683 : les projets branchés sont inscrits dans l'annuaire des projets du Mac, et aucune inscription ne
    pointe un dossier disparu. Lecture seule ; `reparer` inscrit les manquants (seule écriture du doctor)."""
    if annuaire is None:
        return None
    try:
        manquants = annuaire.manquants(main, home)
        faits = []
        if reparer:
            restes = []
            for d in manquants:
                e = annuaire.inscrire(d, home, annuaire._source_de(d, home))
                if e:
                    faits.append(e["nom"])
                else:
                    restes.append(d)
            manquants = restes
        inscrits = annuaire.projets(home)
    except Exception as e:  # noqa: BLE001 : le doctor ne casse pas sur l'annuaire
        return ligne(VOIR, "Annuaire", "annuaire des projets illisible (%s)" % e, "")
    disparus = [p["nom"] for p in inscrits if not os.path.isdir(p["dossier"])]
    soucis, gestes = [], []
    if disparus:
        soucis.append("inscrit(s) dont le dossier n'existe plus : %s" % ", ".join(disparus))
        gestes.append("retirer leur dossier de %s (un sous-dossier par projet)" % annuaire.racine(home))
    if manquants:
        soucis.append("pas inscrit(s) : %s" % ", ".join(os.path.basename(d) or d for d in manquants))
        gestes.append("python3 %s %s --reparer" % (shlex.quote(os.path.abspath(__file__)), shlex.quote(main)))
    if soucis:
        return ligne(VOIR, "Annuaire", " ; ".join(soucis), " ; ".join(gestes))
    if faits:
        return ligne(OK, "Annuaire", "%d inscrit(s) à l'instant : %s" % (len(faits), ", ".join(faits)))
    return ligne(OK, "Annuaire", "%d projet(s) inscrit(s)" % len(inscrits))


def diagnostiquer(dossier, plugins="lire", home=None, avec_outils=True, gere=None, empreintes_de=None,
                  jours=JOURS_HOOKS, seuil=SEUIL_HOOKS, plugins_effectifs=None, grammaire=False, a_froid=False, reparer=False):
    """`plugins_effectifs` : la liste de `claude plugin list --json` depuis le projet (#659) ; lue si absente et
    si les outils sont jugés. `grammaire` : ajoute la ligne « Grammaire » (#694). `a_froid` : ajoute, après elle, la ligne « À froid » (#700). `empreintes_de` : la lecture des empreintes publiées ; par défaut le réseau, seulement quand le
    doctor juge les outils de la machine. Les lectures git qui ne changent pas en cours de route ne se lancent
    qu'une fois par diagnostic (#724, `ob.lectures_git_gardees`)."""
    with ob.lectures_git_gardees():
        return _diagnostic(dossier, plugins, home, avec_outils, gere, empreintes_de, jours, seuil, plugins_effectifs,
                           grammaire, a_froid, reparer)


def _diagnostic(dossier, plugins, home, avec_outils, gere, empreintes_de, jours, seuil, plugins_effectifs, grammaire,
                a_froid, reparer):
    dossier = os.path.abspath(os.path.expanduser(dossier))
    home = home or os.path.expanduser("~")
    requis = charger_requis()
    if plugins == "lire":
        plugins = lire_plugins(home)
    if empreintes_de is None and avec_outils:
        empreintes_de = empreintes_publiees
    copies = empreintes([p for p in plugins or [] if _nom(p) == "roadmap"], empreintes_de) if empreintes_de else []
    lignes = []
    principal = ob.principal(dossier)
    session = session_app.derniere_session(principal, home)
    if plugins_effectifs is None and avec_outils:
        plugins_effectifs = ob.plugins_effectifs(principal)
    if ob.travail_du_dossier(principal) == "projet":
        # Un dossier sans code (#76, #176) : ni GitHub, ni check.mjs, ni swiftui-pro ; la roadmap et ses champs.
        est_git = git(principal, "rev-parse", "--git-dir").returncode == 0
        if avec_outils:
            lignes += outils(requis, "projet", est_git)
        lignes.append(travail(principal, home))
        lignes += roadmap_projet(principal)
        lignes += [l for l in [sauvegardes_ignorees(principal)] if l]
        lignes += [l for l in [grammaire_des_lignes(principal) if grammaire else None] if l]
        lignes += [a_froid_du_projet(principal)] if a_froid else []
        lignes += [l for l in [regles_du_projet(principal), regles_de_l_outil(principal), axes_du_projet(principal, home),
                               cloud_du_projet(principal, home), permissions_cloud(principal, home), reglages_masques(principal, home),
                               annuaire_du_projet(principal, home, reparer)] if l]
        lignes.append(design_system(principal))
        lignes.append(prefixe_du_projet(principal))
        lignes += plugins_et_skills(requis, plugins, home, requis["projet"]["skills"], facultatif=True)
        lignes += [l for l in [options_absentes(principal, plugins, home)] if l]
        lignes += copies
        lignes += [l for l in [python_intercepte(plugins, shutil.which if avec_outils else None)] if l]
        lignes.append(sec_default(home, gere))
        lignes += chez_codex(home)
        lignes += hooks_en_echec(principal, home, jours, seuil)
        if est_git:
            lignes += copies_hors_app(principal, home)
        lignes.append(nom_utilisateur(home))
        lignes += [l for l in [plugins_du_projet(principal, "projet", est_ios(principal), plugins_effectifs, session),
                               connecteurs_du_projet(principal, home, session)] if l]
        return {"dossier": principal, "lignes": lignes,
                "ko": sum(1 for l in lignes if l["statut"] == KO), "a_voir": sum(1 for l in lignes if l["statut"] == VOIR)}
    if avec_outils:
        lignes += outils(requis)
    lignes.append(travail(principal, home))
    inconnu = reglages_inconnus(principal)
    if inconnu:
        lignes.append(inconnu)
    faits, main = depot(dossier)
    lignes += faits
    if git(dossier, "rev-parse", "--git-dir").returncode == 0:
        lignes += roadmap(main)
    lignes += [l for l in [sauvegardes_ignorees(main)] if l]
    lignes += [l for l in [grammaire_des_lignes(main) if grammaire else None] if l]
    lignes += [a_froid_du_projet(main)] if a_froid else []
    lignes += [l for l in [regles_du_projet(main), regles_de_l_outil(main), axes_du_projet(main, home),
                           controles_du_projet(main), cloud_du_projet(main, home), permissions_cloud(main, home), reglages_masques(main, home),
                           annuaire_du_projet(main, home, reparer)] if l]
    lignes.append(design_system(main))
    lignes.append(prefixe_du_projet(main))
    lignes += plugins_et_skills(requis, plugins, home)
    lignes += [l for l in [options_absentes(main, plugins, home)] if l]
    lignes += copies
    lignes += [l for l in [python_intercepte(plugins, shutil.which if avec_outils else None)] if l]
    lignes.append(sec_default(home, gere))
    lignes += chez_codex(home)
    lignes += hooks_en_echec(main, home, jours, seuil)
    lignes += copies_hors_app(main, home)
    lignes.append(nom_utilisateur(home))
    if est_ios(main):
        lignes.append(skill_ios(requis, plugins, home))
    lignes += skills_de_relecture(main, requis, plugins, home)
    lignes += [l for l in [plugins_du_projet(main, "code", est_ios(main), plugins_effectifs, session),
                           connecteurs_du_projet(main, home, session)] if l]
    return {"dossier": main, "lignes": lignes,
            "ko": sum(1 for l in lignes if l["statut"] == KO), "a_voir": sum(1 for l in lignes if l["statut"] == VOIR)}


def texte(d):
    out = ["Doctor · %s" % d["dossier"]]
    for l in d["lignes"]:
        out.append("%s %-7s %s : %s" % (MARQUE[l["statut"]], l["statut"], l["sujet"], l["detail"]))
        if l["correction"] and l["statut"] != OK:
            out.append("           → %s" % l["correction"])
        if l["statut"] != OK:
            for r in l.get("refus") or []:
                out.append("           %s:%d · %s%s" % (r["fichier"], r["ligne"], r["raison"],
                                                       " (avertissement)" if r["doux"] else ""))
            for x in l.get("defauts") or []:
                out.append("           %s%s · %s%s" % (x["fichier"], ":%d" % x["ligne"] if x["ligne"] else "",
                                                       x["raison"], " (à voir)" if x["doux"] else ""))
    if d["ko"] == 0 and d["a_voir"] == 0:
        out.append("Verdict : tout est branché, Maestro peut tourner.")
    else:
        out.append("Verdict : %d KO, %d à voir." % (d["ko"], d["a_voir"]))
    return "\n".join(out)


def main(argv=None):
    p = argparse.ArgumentParser(description="Doctor d'un projet de code (plugin roadmap).")
    p.add_argument("dossier", nargs="?", default=".")
    p.add_argument("--json", action="store_true")
    p.add_argument("--jours", type=int, default=JOURS_HOOKS,
                   help="hooks en échec : la fenêtre des journaux lus, en jours (défaut %d)" % JOURS_HOOKS)
    p.add_argument("--seuil", type=int, default=SEUIL_HOOKS,
                   help="hooks en échec : le nombre d'échecs à partir duquel un hook se signale (défaut %d)" % SEUIL_HOOKS)
    p.add_argument("--grammaire", action="store_true",
                   help="contrôle aussi la grammaire de chaque ligne de la roadmap, par la règle du panneau (#694)")
    p.add_argument("--a-froid", dest="a_froid", action="store_true",
                   help="contrôle aussi qu'une session sans mémoire trouve son chemin par l'entrée seule (#700)")
    p.add_argument("--reparer", action="store_true",
                   help="inscrit dans l'annuaire des projets les projets branchés qui n'y sont pas (#683) : seule écriture du doctor")
    a = p.parse_args(argv)
    d = diagnostiquer(a.dossier, jours=a.jours, seuil=a.seuil, grammaire=a.grammaire, a_froid=a.a_froid,
                      reparer=a.reparer)
    print(json.dumps(d, ensure_ascii=False, indent=2) if a.json else texte(d))
    return 1 if d["ko"] else 0


if __name__ == "__main__":
    sys.exit(main())
