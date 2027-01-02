#!/usr/bin/env python3
"""La prise d'une task, unique (RM-896) : une branche `prise/<task>` de l'origin, sans aucun fichier, dont la tête dit qui
la tient. Elle fait foi ; la ligne de la roadmap s'écrit ensuite. Chaque changement est un commit posé sur celui qu'on a
lu : deux preneurs partis du même état, GitHub n'accepte que le premier, sans jamais forcer.

  python3 prise.py prendre DEPOT ID --branche B --lieu mac|cloud [--session S] [--par LANCEUR] [--reprendre PRISE]
                                [--sans-ligne]
  python3 prise.py etat    DEPOT ID [--bref]                  (--bref : qui tient, sans chercher le travail fait)
  python3 prise.py liberer DEPOT ID --vu PRISE | --session S
  python3 prise.py enlever DEPOT ID [ID…] [--branche B]       (à la clôture)

DEPOT est le dossier de la roadmap ; ID, le numéro (« 896 », « RM-896 ») ; PRISE, le début du commit que montre `etat`.
`--json` rend l'état en JSON. Code de retour : 0 c'est fait, 2 tenue par un autre (ou demande refusée), 3 GitHub n'a pas
répondu et rien n'est pris.

`prendre` inscrit aussi la ligne de la task dans la roadmap, comme `prendre_cloud.py`, et donne la commande qui la committe
(RM-911) : une task prise à la main, par Codex comme par Claude, se voit aussitôt. Depuis une copie de travail, c'est la
roadmap du dossier principal. Une ligne close, absente ou tenue ailleurs refuse la prise ; une ligne qui ne s'écrit pas la
rend. `--sans-ligne` est au panneau, qui écrit la ligne lui-même. Un dossier sans ROADMAP.md n'a que la prise.

La branche ne prouve rien : deux Maestro qui lancent la même task ont la même. Une prise tenue ne repasse, sans rien
poser, que si le preneur montre qu'elle est la sienne : même lieu, et même `session` (au Mac) ou même `par`, la session
d'où la carte cloud est partie (le panneau puis Maestro, #510). Sinon il cite la prise qu'on a lue. Une mission ne part
qu'une fois. Une prise ne se libère jamais à l'heure, et jamais tant que sa branche porte du travail.

Avec un origin, rien ne s'écrit dans le git du projet : les objets naissent dans un dossier temporaire et partent sur
l'origin, pour le preneur qui ne peut pas écrire dans `.git`.

Sans origin où pousser (pas de GitHub, ou un dépôt « porte », #475), la même chaîne vit dans le git du dossier,
`refs/prises/<task>`, ou dans `.claude/prises.git` sans git : elle vaut pour cette machine.

Pourquoi pas une étiquette : docs/plans/feat-une-task-prise-par-une-seule-session/spec.md.
Python 3.9 et plus, bibliothèque standard seulement ; lancé par le panneau en `python3 -I`.
"""

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import uuid
import weakref

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "skills", "maestro", "scripts"))
import numeros  # noqa: E402

MISSION = "mission"
DELAI = 30
ESSAIS = 4
LIEUX = {"mac": "Mac", "cloud": "cloud"}
QUI = {"GIT_AUTHOR_NAME": "roadmap", "GIT_AUTHOR_EMAIL": "roadmap@localhost",
       "GIT_COMMITTER_NAME": "roadmap", "GIT_COMMITTER_EMAIL": "roadmap@localhost"}


class Refus(Exception):
    """La task est tenue par un autre, ou la demande ne tient pas (code 2). `prise` : celle à citer pour la reprendre."""

    def __init__(self, texte, prise=None):
        super().__init__(texte)
        self.prise = prise


class Injoignable(Exception):
    """Rien n'a pu se lire ou s'écrire : rien n'est pris (code 3)."""


def _derniere(texte):
    lignes = [l.strip() for l in texte.split("\n") if l.strip()]
    # Cette phrase de git vient après la vraie raison, celle du serveur ou d'un crochet du dossier.
    lignes = [l for l in lignes if not l.startswith("error: failed to push some refs")] or lignes
    return lignes[-1] if lignes else "sans message"


class Registre:
    """Où vivent les prises d'un projet : son origin, sinon son git, sinon un petit git à elles. `lire` et `pousser` :
    les adresses d'un autre dépôt à la place de l'origin, qui seul dit si l'on écrit en ligne (RM-903)."""

    def __init__(self, depot, lire=None, pousser=None):
        self.depot = depot
        self.source = lire or "origin"
        self.prives = os.path.join(depot, ".claude", "prises.git")
        self.base = ["-C", depot]
        self.objets = {}
        self.en_git = self.git("rev-parse", "--git-dir").returncode == 0
        self.url = self.git("remote", "get-url", "--push", "origin").stdout.strip() if self.en_git else ""
        self.distant = bool(self.url) and "PUSH-INTERDIT" not in self.url
        if not self.en_git:
            self.base = ["--git-dir", self.prives]
        if self.distant:
            self.url = pousser or self.url
            self._objets_a_part()

    def _dossier_git(self, *args):
        return os.path.realpath(os.path.join(self.depot, self.git("rev-parse", *args).stdout.strip()))

    def _objets_a_part(self):
        """Les objets de la prise naissent hors du projet, ceux du dépôt restent lisibles."""
        communs = [self._dossier_git("--git-path", "objects")]
        deja = os.environ.get("GIT_ALTERNATE_OBJECT_DIRECTORIES")
        try:
            temporaire = tempfile.mkdtemp(prefix="prise-objets-")
        except OSError as e:
            raise Injoignable("aucun dossier temporaire ne se crée (%s)" % e)
        # Retiré avec le registre, ou à la sortie, même après une erreur.
        weakref.finalize(self, shutil.rmtree, temporaire, True)
        self.objets = {"GIT_OBJECT_DIRECTORY": temporaire,
                       "GIT_ALTERNATE_OBJECT_DIRECTORIES": os.pathsep.join(communs + ([deja] if deja else []))}

    def git(self, *args, entree=None):
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0", LC_ALL="C", **QUI)
        env.update(self.objets)
        try:
            return subprocess.run(["git"] + self.base + list(args), input=entree, capture_output=True, text=True,
                                  encoding="utf-8", errors="replace", timeout=DELAI, env=env)
        except subprocess.TimeoutExpired:
            return subprocess.CompletedProcess(args, 124, "", "git n'a pas répondu en %d s" % DELAI)
        except OSError as e:
            raise Injoignable("git ne se lance pas (%s)" % e)

    def ref(self, nom):
        return ("refs/heads/prise/%s" if self.distant else "refs/prises/%s") % nom

    def tetes(self, noms):
        """{nom: commit} des prises posées parmi `noms`."""
        refs = {self.ref(n): n for n in noms}
        if self.distant:
            r = self.git("ls-remote", self.source, *refs)
        elif not self.en_git and not os.path.isdir(self.prives):
            return {}
        else:
            r = self.git("for-each-ref", "--format=%(objectname)\t%(refname)", *refs)
        if r.returncode != 0:
            raise Injoignable(_derniere(r.stderr))
        paires = (l.split("\t", 1) for l in r.stdout.splitlines() if "\t" in l)
        return {refs[ref]: sha for sha, ref in paires if ref in refs}

    def lire(self, nom):
        """La prise de `nom`, son commit sous `prise` ; None si elle n'existe pas."""
        sha = self.tetes([nom]).get(nom)
        if sha is None:
            return None
        lu = self.git("cat-file", "commit", sha)
        if lu.returncode != 0 and self.distant:
            # Ni FETCH_HEAD ni référence locale : rien ne bouge chez les autres sessions du dossier.
            self.chercher(self.ref(nom))
            lu = self.git("cat-file", "commit", sha)
        try:
            donnees = json.loads(lu.stdout.strip().split("\n")[-1])
            return dict(donnees, etat=donnees["etat"], prise=sha)
        except (ValueError, KeyError, TypeError):
            raise Injoignable("la prise %s ne se lit pas (%s)" % (self.ref(nom), _derniere(lu.stderr)))

    def chercher(self, *voulus):
        """Rapatrie sans écrire de référence, ni laisser git ranger le dépôt."""
        self.git("-c", "gc.auto=0", "-c", "maintenance.auto=false", "fetch", "-q", "--no-tags", "--no-write-fetch-head",
                 "--refmap=", self.source, *voulus)

    def _refus_d_ecrire(self, raison):
        """La raison d'un échec d'écriture ; sur ce Mac, elle nomme les dossiers qu'un bac à sable doit ouvrir."""
        if self.distant:
            return raison
        racine = self._dossier_git("--git-common-dir") if self.en_git else os.path.realpath(self.prives)
        return "%s (le registre des prises doit pouvoir s'écrire : %s et %s)" % (
            raison.rstrip("."), os.path.join(racine, "objects"), os.path.join(racine, "refs"))

    def _preparer(self):
        """Le petit git des prises, créé à côté puis renommé : deux créateurs ensemble n'en font qu'un."""
        if self.en_git or os.path.isdir(self.prives):
            return
        parent = os.path.dirname(self.prives)
        try:
            os.makedirs(parent, exist_ok=True)
            neuf = tempfile.mkdtemp(prefix=".prises-", dir=parent)
        except OSError as e:
            raise Injoignable("le registre des prises ne se crée pas, %s doit pouvoir s'écrire (%s)"
                              % (os.path.realpath(parent), e.strerror))
        subprocess.run(["git", "init", "-q", "--bare", neuf], capture_output=True, timeout=DELAI)
        try:
            os.rename(neuf, self.prives)
        except OSError:
            shutil.rmtree(neuf, ignore_errors=True)

    def poser(self, nom, donnees, avant):
        """Pose `donnees` par-dessus la prise lue (`avant`, ou None) : (commit, None), ou (commit, la raison du refus)."""
        self._preparer()
        arbre = self.git("mktree", entree="").stdout.strip()
        message = "prise %s : %s [skip ci]\n\n%s\n" % (nom, donnees["etat"], json.dumps(donnees, ensure_ascii=False))
        parent = ["-p", avant["prise"]] if avant else []
        r = self.git("commit-tree", arbre, *parent, entree=message)
        neuf = r.stdout.strip()
        if r.returncode != 0 or not neuf:
            raise Injoignable(self._refus_d_ecrire(_derniere(r.stderr)))
        if self.distant:
            # Par l'adresse et non par « origin » : git noterait dans le projet une référence vers un objet parti
            # avec le dossier temporaire.
            r = self.git("push", "-q", self.url, "%s:%s" % (neuf, self.ref(nom)))
        else:
            r = self.git("update-ref", self.ref(nom), neuf, avant["prise"] if avant else "0" * len(neuf))
        return neuf, None if r.returncode == 0 else self._refus_d_ecrire(_derniere(r.stderr))

    def effacer(self, nom, prise):
        if self.distant:
            return self.git("push", "-q", self.url, ":%s" % self.ref(nom)).returncode == 0
        return self.git("update-ref", "-d", self.ref(nom), prise).returncode == 0


def _maintenant():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def tenue_par(nom, e):
    """« RM-7 est tenue par feat/a (Mac, session s-1) depuis le 2026-12-31 à 16:02 UTC »."""
    ou = ", ".join([LIEUX.get(e.get("lieu"), "lieu inconnu")] + (["session %s" % e["session"]] if e.get("session") else []))
    depuis = str(e.get("depuis") or "")
    return "%s est tenue par %s (%s) depuis le %s à %s UTC" % (nom, e.get("branche"), ou, depuis[:10], depuis[11:16])


def _cite(vu, prise):
    return bool(vu) and len(vu) >= 7 and prise.startswith(vu)


def a_poser(nom, e, moi, reprendre=None):
    """Vrai s'il faut poser la prise `moi` par-dessus l'état lu `e`, faux si elle est prouvée sienne ; Refus sinon."""
    if e is None or e["etat"] != "tenue":
        return True
    if e.get("branche") != moi["branche"]:
        raise Refus(tenue_par(nom, e) + (". Une reprise garde sa branche" if reprendre else ""))
    if _cite(reprendre, e["prise"]):
        return True
    # Une reprise cloud se pose deux fois, par le panneau et par Maestro (RM-443) : le second cite une prise déjà remplacée.
    preuves = ("par",) if reprendre else ("session", "par")
    if (moi["branche"] != MISSION and e.get("lieu") == moi["lieu"]
            and any(moi.get(c) and e.get(c) == moi[c] for c in preuves)):
        return False
    if reprendre:
        raise Refus("la prise a changé depuis ta lecture : " + tenue_par(nom, e))
    raise Refus("%s. La tienne, ou sa session est arrêtée ? Reprends-la en citant la prise %s"
                % (tenue_par(nom, e), e["prise"][:12]), e["prise"][:12])


def prendre(reg, nom, branche, lieu, session=None, reprendre=None, par=None):
    """L'état tenu par ce preneur (`neuve` s'il vient de se poser) ; Refus si un autre tient la task, Injoignable si rien n'a pu se poser."""
    moi = {"etat": "tenue", "tache": nom, "branche": branche, "lieu": lieu, "depuis": _maintenant(),
           "jeton": uuid.uuid4().hex}
    moi.update((c, v) for c, v in (("session", session), ("par", par)) if v)
    pose, raison = set(), None
    for essai in range(ESSAIS):
        if essai:
            time.sleep(0.2 * essai)  # un refus peut précéder d'un instant la prise de l'autre
        e = reg.lire(nom)
        if e and e["prise"] in pose:
            return dict(e, neuve=True)  # la réponse s'était perdue, la prise était passée
        if not a_poser(nom, e, moi, reprendre):
            return e
        neuf, raison = reg.poser(nom, moi, e)
        if raison is None:
            return dict(moi, prise=neuf, neuve=True)
        pose.add(neuf)
    raise Injoignable(raison)  # personne d'autre n'a pris : le refus vient d'ailleurs (un droit, le réseau)


def travail(reg, branche):
    """(vrai, faux ou None si on n'a pas pu lire, pourquoi) : la branche tenue porte-t-elle du travail ?"""
    if branche == MISSION:
        return False, "une mission n'a pas de branche : relis sa fin avant de la libérer"
    oui, pourquoi = _travail_ici(reg, branche) if reg.en_git else (None, "pas de git dans ce dossier : aucune branche à lire")
    code = _depot_du_code(reg)
    return _travail_ailleurs(code, branche) if code and not oui else (oui, pourquoi)


def _depot_du_code(reg):
    """« owner/nom » quand `depot` de roadmap.json nomme un autre dépôt que celui de la roadmap : les branches y vivent."""
    try:
        with open(os.path.join(reg.depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            code = json.load(f).get("depot")
    except (OSError, ValueError, AttributeError):
        return None
    if not isinstance(code, str) or not re.fullmatch(r"[\w-][\w.-]*/[\w-][\w.-]*", code):
        return None
    return None if code.lower() == _depot_github(reg).lower() else code


def _depot_github(reg):
    url = reg.git("config", "--get", "remote.origin.url").stdout.strip() if reg.distant else ""
    m = re.search(r"github\.com[:/]([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    return "%s/%s" % m.groups() if m else ""


def _travail_ailleurs(code, branche):
    """Vrai ou None, jamais faux : ce qui n'est pas poussé ne se voit pas d'ici."""
    oui, pourquoi = _pr(code, branche)
    if oui:
        return True, "%s dans %s" % (pourquoi, code)
    vu = _gh("repos/%s/compare/HEAD...%s" % (code, urllib.parse.quote(branche)))
    n = len(vu.get("files") or []) if isinstance(vu, dict) else 0
    if n:
        return True, "%s porte du travail (%s dans %s)" % (branche, _fichiers(n), code)
    return None, "rien de %s ne se voit dans %s, et un travail pas poussé ne se lit pas d'ici" % (branche, code)


def _fichiers(n):
    return "%d fichier%s changé%s" % (n, *("s" * (n > 1),) * 2)


def _travail_ici(reg, branche):
    copie = ""
    for bloc in reg.git("worktree", "list", "--porcelain").stdout.split("\n\n"):
        lignes = bloc.split("\n")
        if "branch refs/heads/%s" % branche in lignes:
            copie = lignes[0][len("worktree "):]
    if copie and subprocess.run(["git", "--no-optional-locks", "-C", copie, "status", "--porcelain"],
                                capture_output=True, text=True).stdout.strip():
        return True, "%s a du travail pas commité dans %s" % (branche, copie)
    tetes = [reg.git("rev-parse", "-q", "--verify", "refs/heads/%s" % branche).stdout.strip()]
    base = next((s for s in (reg.git("rev-parse", "-q", "--verify", b).stdout.strip()
                             for b in ("refs/heads/main", "refs/heads/master")) if s), "")
    if reg.distant:
        r = reg.git("ls-remote", "--symref", "origin", "HEAD", "refs/heads/%s" % branche)
        if r.returncode != 0:
            return None, "origin ne répond pas : %s" % _derniere(r.stderr)
        lus = dict(reversed(l.split("\t", 1)) for l in r.stdout.splitlines() if "\t" in l and not l.startswith("ref:"))
        base = lus.get("HEAD") or base
        tetes.append(lus.get("refs/heads/%s" % branche, ""))
        voulus = [s for s in (base, tetes[-1]) if s]
        if any(reg.git("cat-file", "-e", s).returncode for s in voulus):
            reg.chercher(*voulus)
    for tete in filter(None, tetes):
        r = reg.git("diff", "--name-only", "%s...%s" % (base, tete))
        if r.returncode != 0:
            return None, "%s ne se compare pas à la branche principale : %s" % (branche, _derniere(r.stderr))
        n = len(r.stdout.splitlines())
        if n:
            return True, "%s porte du travail (%s)" % (branche, _fichiers(n))
    return _pr(_depot_github(reg), branche)


def _gh(chemin):
    """La réponse de GitHub, None si elle ne se lit pas."""
    try:
        r = subprocess.run(["gh", "api", chemin], capture_output=True, text=True, timeout=DELAI)
        return json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def _pr(github, branche):
    if github:
        prs = _gh("repos/%s/pulls?head=%s:%s&state=all" % (github, github.split("/")[0], urllib.parse.quote(branche)))
        if not isinstance(prs, list):
            return None, "les PR de %s ne se lisent pas" % branche
        for pr in prs:
            if pr.get("state") == "open" or pr.get("merged_at"):
                return True, "PR %s %s" % (pr.get("number"), "ouverte" if pr.get("state") == "open" else "fusionnée")
    return False, "%s ne porte aucun travail" % branche


def liberer(reg, nom, vu=None, session=None):
    """La prise passe à `libre` ; rend l'état d'avant. Une autre session que celle qui tient cite la prise lue."""
    e = reg.lire(nom)
    if e is None or e["etat"] != "tenue":
        return e or {"etat": "absente"}
    if not (session and session == e.get("session")):
        if not _cite(vu, e["prise"]):
            raise Refus("%s. Pour la libérer, cite la prise lue : %s" % (tenue_par(nom, e), e["prise"][:12]))
        refuser_travail(reg, e["branche"])
    relacher(reg, nom, e, jugee=True)
    return e


def refuser_travail(reg, branche, issue="Reprends la même branche (--reprendre cite la prise)"):
    """`issue` : que faire quand le travail ne se voit pas."""
    oui, pourquoi = travail(reg, branche)
    if oui:
        raise Refus("%s : reprends cette branche au lieu de la libérer" % pourquoi)
    if oui is None and reg.en_git and not _depot_du_code(reg):
        raise Injoignable(pourquoi)
    if oui is None:
        # Relire plus tard n'y changerait rien : la reprise, elle, garde la branche.
        raise Refus("%s : seule la session qui tient la task la libère. Est-elle arrêtée ? %s" % (pourquoi, issue))


def relacher(reg, nom, e, jugee=False):
    """Passe la prise lue `e` à `libre`, sauf si un autre l'a changée entre-temps. `jugee` : le tenant la rend, ou
    le travail a été cherché."""
    libre = {"etat": "libre", "tache": nom, "branche": e.get("branche"), "depuis": _maintenant(), "jeton": uuid.uuid4().hex,
             "jugee": jugee}
    _, raison = reg.poser(nom, libre, e)
    if raison is None:
        return
    apres = reg.lire(nom)
    if apres and apres["prise"] != e["prise"] and apres["etat"] == "tenue":
        raise Refus("la prise a changé pendant ce temps : " + tenue_par(nom, apres))
    if apres and apres["etat"] == "tenue":
        raise Injoignable(raison)


def enlever(reg, noms, branche=None):
    """Les prises de tasks closes, effacées ; à défaut (une session cloud ne supprime rien, 403), libres.
    Rend leurs noms, en disant la branche qui reste."""
    faites = []
    for nom in reg.tetes(noms):
        e = reg.lire(nom)
        if e is None:
            continue
        if branche and e["etat"] == "tenue" and e.get("branche") != branche:
            raise Refus(tenue_par(nom, e))
        if reg.effacer(nom, e["prise"]):
            faites.append(nom)
            continue
        if e["etat"] == "tenue":
            relacher(reg, nom, e)
        faites.append("%s (libre, mais sa branche prise/%s reste : GitHub a refusé de la supprimer)" % (nom, nom))
    return faites


def nom_de(depot, texte):
    """« RM-896 » dans un projet à préfixe, « 896 » sinon : le nom de la task dans sa prise."""
    prefixe = numeros.prefixe_du_projet(depot)
    try:
        n = numeros.numero_du_projet(texte, prefixe).lstrip("#")
    except numeros.NumeroEtranger as e:
        raise Refus(str(e))
    if not n.isdigit():
        raise Refus("« %s » n'est pas un numéro de task" % texte)
    return numeros.etiquette(n, prefixe).lstrip("#")


def etat(reg, nom, bref=False):
    e = reg.lire(nom) or {"etat": "absente"}
    if e["etat"] == "tenue" and not bref:
        e["travail"], e["pourquoi"] = travail(reg, e["branche"])
    return e


def dire_etat(nom, e):
    if e["etat"] != "tenue":
        return "%s n'est tenue par personne." % nom
    if "travail" not in e:
        return tenue_par(nom, e)
    suite = {True: "Du travail existe : reprends la même branche.", False: "Rien à garder : elle peut se libérer.",
             None: "On ne sait pas s'il y a du travail : ne libère rien. Session arrêtée : reprends la même branche."}[e["travail"]]
    if e["branche"] == MISSION:
        return "%s.\nPrise %s. %s." % (tenue_par(nom, e), e["prise"][:12], e["pourquoi"][:1].upper() + e["pourquoi"][1:])
    return "%s.\nPrise %s. %s. %s" % (tenue_par(nom, e), e["prise"][:12], e["pourquoi"], suite)


def _inscripteur(reg):
    """(`prendre_cloud`, le dossier où vit la ligne), ou None sans ROADMAP.md. Chargé ici : il importe ce module."""
    sys.modules.setdefault("prise", sys.modules[__name__])
    import prendre_cloud
    principal = re.match(r"worktree (.+)", reg.git("worktree", "list", "--porcelain").stdout) if reg.en_git else None
    for depot in ([principal.group(1)] if principal else []) + [reg.depot]:
        try:
            prendre_cloud.chemin_roadmap(depot)
            return prendre_cloud, depot
        except prendre_cloud.ErreurPrise:
            continue
    return None


def _prendre_avec_sa_ligne(a, ident, nom, reg):
    """(l'état tenu, ce qu'on en dit) ; les refus de la ligne deviennent ceux de la prise."""
    ou = None if a.sans_ligne else _inscripteur(reg)
    if ou is None:
        e = prendre(reg, nom, a.branche, a.lieu, a.session, a.reprendre, a.par)
        return e, "%s est à %s (prise %s)." % (nom, a.branche, e["prise"][:12])
    pc, depot = ou
    try:
        e, ligne, ecrite = pc.prendre_et_inscrire(depot, ident, a.branche, a.lieu, a.session, a.par, a.reprendre)
    except (pc.ErreurPrise, pc.porte.Refus) as r:
        raise Refus(str(r))
    return e, pc.dire_prise(depot, ident, a.branche, a.lieu, ligne, ecrite)


def main(argv=None):
    p = argparse.ArgumentParser(description="La prise unique d'une task (RM-896).")
    sous = p.add_subparsers(dest="geste", required=True)
    for geste in ("prendre", "etat", "liberer", "enlever"):
        s = sous.add_parser(geste)
        s.add_argument("depot")
        s.add_argument("id", nargs="+" if geste == "enlever" else None)
        s.add_argument("--json", action="store_true", dest="en_json")
        if geste in ("prendre", "enlever"):
            s.add_argument("--branche", required=geste == "prendre")
        if geste in ("prendre", "liberer"):
            s.add_argument("--session")
    sous.choices["prendre"].add_argument("--lieu", choices=sorted(LIEUX), required=True)
    sous.choices["prendre"].add_argument("--reprendre", metavar="PRISE")
    sous.choices["prendre"].add_argument("--par", metavar="LANCEUR", help="la session d'où la carte cloud est partie")
    sous.choices["prendre"].add_argument("--sans-ligne", action="store_true", help="la prise seule : l'appelant écrit la ligne")
    sous.choices["etat"].add_argument("--bref", action="store_true", help="qui tient, sans chercher le travail fait")
    sous.choices["liberer"].add_argument("--vu", metavar="PRISE")
    a = p.parse_args(argv)
    e = {}
    try:
        noms = [nom_de(a.depot, i) for i in (a.id if isinstance(a.id, list) else [a.id])]
        nom, reg = noms[0], Registre(a.depot)
        if a.geste == "prendre":
            e, texte = _prendre_avec_sa_ligne(a, nom.rsplit("-", 1)[-1], nom, reg)
        elif a.geste == "etat":
            e = etat(reg, nom, a.bref)
            texte = dire_etat(nom, e)
        elif a.geste == "liberer":
            liberer(reg, nom, a.vu, a.session)
            texte = "%s est libre." % nom
        else:
            faites = enlever(reg, noms, a.branche)
            texte = "Prise enlevée : %s." % ", ".join(faites) if faites else "Aucune prise à enlever."
        code = 0
    except Refus as r:
        code, texte = 2, "%s." % str(r).rstrip(".")
    except Injoignable as r:
        code, texte = 3, "La prise ne se lit pas ou ne se pose pas, rien n'est pris : %s." % str(r).rstrip(".")
    if a.en_json:
        print(json.dumps(dict(e, code=code, texte=texte), ensure_ascii=False))
    else:
        print(texte, file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
