#!/usr/bin/env python3
"""La prise d'une task, unique (RM-896) : une branche `prise/<task>` de l'origin, sans aucun fichier, dont la tête dit qui
la tient. Elle fait foi ; la ligne de la roadmap s'écrit ensuite. Chaque changement est un commit posé sur celui qu'on a
lu : deux preneurs partis du même état, GitHub n'accepte que le premier, sans jamais forcer.

  python3 prise.py prendre DEPOT ID --branche B --lieu mac|cloud [--session S] [--reprendre PRISE]
  python3 prise.py etat    DEPOT ID [--bref]                  (--bref : qui tient, sans chercher le travail fait)
  python3 prise.py liberer DEPOT ID --vu PRISE | --session S
  python3 prise.py enlever DEPOT ID [ID…] [--branche B]       (à la clôture)

DEPOT est le dossier de la roadmap ; ID, le numéro (« 896 », « RM-896 ») ; PRISE, le début du commit que montre `etat`.
`--json` rend l'état en JSON. Code de retour : 0 c'est fait, 2 tenue par un autre (ou demande refusée), 3 GitHub n'a pas
répondu et rien n'est pris.

Même branche, même prise : le panneau puis Maestro prennent pour la même session cloud (#510). Une session connue ne se
remplace qu'en citant la prise qu'on a lue, même sur sa branche ; une mission, sans branche, ne part qu'une fois. Une
prise ne se libère jamais à l'heure, et jamais tant que sa branche porte du travail.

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
import uuid

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "skills", "maestro", "scripts"))
import numeros  # noqa: E402

MISSION = "mission"
DELAI = 30
ESSAIS = 4
LIEUX = {"mac": "Mac", "cloud": "cloud"}
QUI = {"GIT_AUTHOR_NAME": "roadmap", "GIT_AUTHOR_EMAIL": "roadmap@localhost",
       "GIT_COMMITTER_NAME": "roadmap", "GIT_COMMITTER_EMAIL": "roadmap@localhost"}


class Refus(Exception):
    """La task est tenue par un autre, ou la demande ne tient pas (code 2)."""


class Injoignable(Exception):
    """Rien n'a pu se lire ou s'écrire : rien n'est pris (code 3)."""


def _derniere(texte):
    lignes = [l.strip() for l in texte.split("\n") if l.strip()]
    return lignes[-1] if lignes else "sans message"


class Registre:
    """Où vivent les prises d'un projet : son origin, sinon son git, sinon un petit git à elles."""

    def __init__(self, depot):
        self.depot = depot
        self.prives = os.path.join(depot, ".claude", "prises.git")
        self.base = ["-C", depot]
        self.en_git = self.git("rev-parse", "--git-dir").returncode == 0
        url = self.git("remote", "get-url", "--push", "origin").stdout.strip() if self.en_git else ""
        self.distant = bool(url) and "PUSH-INTERDIT" not in url
        if not self.en_git:
            self.base = ["--git-dir", self.prives]

    def git(self, *args, entree=None):
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0", LC_ALL="C", **QUI)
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
            r = self.git("ls-remote", "origin", *refs)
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
            self.git("fetch", "-q", "--no-tags", "--no-write-fetch-head", "--refmap=", "origin", self.ref(nom))
            lu = self.git("cat-file", "commit", sha)
        try:
            donnees = json.loads(lu.stdout.strip().split("\n")[-1])
            return dict(donnees, etat=donnees["etat"], prise=sha)
        except (ValueError, KeyError, TypeError):
            raise Injoignable("la prise %s ne se lit pas (%s)" % (self.ref(nom), _derniere(lu.stderr)))

    def _preparer(self):
        """Le petit git des prises, créé à côté puis renommé : deux créateurs ensemble n'en font qu'un."""
        if self.en_git or os.path.isdir(self.prives):
            return
        os.makedirs(os.path.dirname(self.prives), exist_ok=True)
        neuf = tempfile.mkdtemp(prefix=".prises-", dir=os.path.dirname(self.prives))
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
            raise Injoignable(_derniere(r.stderr))
        if self.distant:
            r = self.git("push", "-q", "origin", "%s:%s" % (neuf, self.ref(nom)))
        else:
            r = self.git("update-ref", self.ref(nom), neuf, avant["prise"] if avant else "0" * len(neuf))
        return neuf, None if r.returncode == 0 else _derniere(r.stderr)

    def effacer(self, nom, prise):
        if self.distant:
            return self.git("push", "-q", "origin", ":%s" % self.ref(nom)).returncode == 0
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
    """Vrai s'il faut poser la prise `moi` par-dessus l'état lu `e`, faux si elle est déjà là ; Refus sinon."""
    if e is None or e["etat"] != "tenue":
        return True
    if e.get("branche") != moi["branche"]:
        raise Refus(tenue_par(nom, e) + (". Une reprise garde sa branche" if reprendre else ""))
    if reprendre:
        if not _cite(reprendre, e["prise"]):
            raise Refus("la prise a changé depuis ta lecture : " + tenue_par(nom, e))
        return True
    lui, soi = e.get("session"), moi.get("session")
    ailleurs = e.get("lieu") != moi["lieu"]
    if moi["branche"] == MISSION or (lui and lui != soi and (soi or ailleurs)):
        raise Refus("%s. Session arrêtée ? Reprends-la en citant la prise %s" % (tenue_par(nom, e), e["prise"][:12]))
    return ailleurs or bool(soi and not lui)


def prendre(reg, nom, branche, lieu, session=None, reprendre=None):
    """L'état tenu par ce preneur (`neuve` s'il vient de se poser) ; Refus si un autre tient la task, Injoignable si rien n'a pu se poser."""
    moi = {"etat": "tenue", "tache": nom, "branche": branche, "lieu": lieu, "depuis": _maintenant(),
           "jeton": uuid.uuid4().hex}
    if session:
        moi["session"] = session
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
    if not reg.en_git:
        return False, "pas de git dans ce dossier : aucune branche à lire"
    copie = ""
    for bloc in reg.git("worktree", "list", "--porcelain").stdout.split("\n\n"):
        lignes = bloc.split("\n")
        if "branch refs/heads/%s" % branche in lignes:
            copie = lignes[0][len("worktree "):]
    if copie and subprocess.run(["git", "-C", copie, "status", "--porcelain"], capture_output=True, text=True).stdout.strip():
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
            reg.git("fetch", "-q", "--no-tags", "--no-write-fetch-head", "--refmap=", "origin", *voulus)
    for tete in filter(None, tetes):
        r = reg.git("diff", "--name-only", "%s...%s" % (base, tete))
        if r.returncode != 0:
            return None, "%s ne se compare pas à la branche principale : %s" % (branche, _derniere(r.stderr))
        n = len(r.stdout.splitlines())
        if n:
            return True, "%s porte du travail (%d fichier%s changé%s)" % (branche, n, *("s" * (n > 1),) * 2)
    return _pr(reg, branche)


def _pr(reg, branche):
    url = reg.git("config", "--get", "remote.origin.url").stdout.strip() if reg.distant else ""
    m = re.search(r"github\.com[:/]([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    if m:
        try:
            r = subprocess.run(["gh", "api", "repos/%s/%s/pulls?head=%s:%s&state=all" % (m[1], m[2], m[1], branche)],
                               capture_output=True, text=True, timeout=DELAI)
            prs = json.loads(r.stdout) if r.returncode == 0 else None
        except (OSError, ValueError, subprocess.TimeoutExpired):
            prs = None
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
    relacher(reg, nom, e)
    return e


def refuser_travail(reg, branche):
    oui, pourquoi = travail(reg, branche)
    if oui:
        raise Refus("%s : reprends cette branche au lieu de la libérer" % pourquoi)
    if oui is None:
        raise Injoignable(pourquoi)


def relacher(reg, nom, e):
    """Passe la prise lue `e` à `libre`, sauf si un autre l'a changée entre-temps."""
    libre = {"etat": "libre", "tache": nom, "branche": e.get("branche"), "depuis": _maintenant(), "jeton": uuid.uuid4().hex}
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
             None: "On ne sait pas s'il y a du travail : ne libère rien, relis plus tard."}[e["travail"]]
    return "%s.\nPrise %s. %s. %s" % (tenue_par(nom, e), e["prise"][:12], e["pourquoi"], suite)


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
    sous.choices["etat"].add_argument("--bref", action="store_true", help="qui tient, sans chercher le travail fait")
    sous.choices["liberer"].add_argument("--vu", metavar="PRISE")
    a = p.parse_args(argv)
    e = {}
    try:
        noms = [nom_de(a.depot, i) for i in (a.id if isinstance(a.id, list) else [a.id])]
        nom, reg = noms[0], Registre(a.depot)
        if a.geste == "prendre":
            e = prendre(reg, nom, a.branche, a.lieu, a.session, a.reprendre)
            texte = "%s est à %s (prise %s)." % (nom, a.branche, e["prise"][:12])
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
