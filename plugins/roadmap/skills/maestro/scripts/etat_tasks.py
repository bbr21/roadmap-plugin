#!/usr/bin/env python3
"""L'état de chaque task prise, sans l'app (RM-899) : qui la tient, où, avec quel modèle, si sa session vit, sa branche,
sa PR, ce qu'elle attend. Un Claude ou un Codex neuf retrouve les travaux en cours sans lire une conversation.

  python3 etat_tasks.py DEPOT [--json]

Lecture seule : rien n'est écrit dans le dépôt, `~/.claude` ni `~/.codex` ; aucun titre, résumé ni commentaire n'est
montré. Une session « arrêtée » exige une trace d'elle sur ce Mac et un registre lu en entier ; sinon « inconnue ».
Spec : docs/plans/feat-beautiful-fermat-1f99bb/spec.md. Code de retour : 0, ou 2 sans roadmap.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import calendar
import ctypes
import datetime
import errno
import glob
import json
import os
import re
import sqlite3
import struct
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True  # « rien ne s'écrit » vaut aussi pour les __pycache__ du plugin
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", "..", "..", "scripts"))
import numeros  # noqa: E402
import prendre_cloud  # noqa: E402
import prise  # noqa: E402
import suivi_cloud  # noqa: E402

VIVANTS = {"busy": "au travail", "waiting": "attend une réponse"}
ECART_DEPART = 2
FRAIS = 600  # un tour Codex « en cours » dont le journal n'a pas bougé depuis 10 min ne prouve plus rien
LOCAL = re.compile(r"local_[A-Za-z0-9-]+\Z")
IDENTIFIANT = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{7,}\Z")
# Le modèle que signe un commit ; une signature d'une personne n'est pas lue.
SIGNATURE = re.compile(r"^Co-Authored-By:\s*((?:Claude|Codex|GPT)\b[^<\n]*)<", re.I | re.M)
ATTENTE_PR = {"prête": "sa PR est prête : à fusionner", "rouges": "contrôles de sa PR rouges",
              "en cours": "contrôles de sa PR en cours", "attend une réponse": "une réponse, dite sur sa PR",
              "bloquée": "déblocage, dit sur sa PR",
              "fusionnée": "sa PR est fusionnée : relire son « fini quand » avant de clore",
              "fermée": "sa PR est fermée sans fusion", "inconnu": "PR pas lue"}
LIEUX = {"mac": "au Mac", "cloud": "en cloud", "inconnu": "lieu inconnu"}


def depart_du_processus(pid):
    """Les secondes du départ d'un processus (`sysctl kern.proc.pid`, permis dans le bac à sable de Codex, où `ps` et
    `kill` sont refusés) ; None s'il n'existe pas, OSError si cela ne se lit pas."""
    if sys.platform != "darwin":
        raise OSError("sysctl : macOS seulement")
    libc = ctypes.CDLL(None, use_errno=True)
    mib = (ctypes.c_int * 4)(1, 14, 1, pid)  # CTL_KERN, KERN_PROC, KERN_PROC_PID
    taille = ctypes.c_size_t(0)
    tampon = None
    for _ in range(2):  # la taille d'abord, le contenu ensuite
        if libc.sysctl(mib, 4, tampon, ctypes.byref(taille), None, 0) != 0:
            raise OSError(ctypes.get_errno(), os.strerror(ctypes.get_errno()))
        if not taille.value:
            return None
        tampon = tampon or ctypes.create_string_buffer(taille.value)
    return struct.unpack_from("q", tampon)[0]


def _iso(secondes):
    if not isinstance(secondes, (int, float)):
        return None
    try:
        return datetime.datetime.fromtimestamp(secondes, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (OverflowError, OSError, ValueError):
        return None


def _ms(valeur):
    return _iso(valeur / 1000) if isinstance(valeur, (int, float)) else None


def _date(texte):
    """Les secondes d'un « 2026-12-31T15:45:20Z » ou d'un « 2026-12-31 », sinon None."""
    for forme in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d"):
        try:
            return calendar.timegm(time.strptime(texte, forme))
        except (ValueError, TypeError):
            continue
    return None


def _modele(modele, effort):
    if not isinstance(modele, str) or not modele:
        return None
    return propre("%s (%s)" % (modele, effort) if isinstance(effort, str) and effort else modele)


def propre(texte, borne=200):
    """Une chaîne venue d'ailleurs : sans caractère de contrôle, et bornée."""
    texte = "".join(c if c.isprintable() else " " for c in str(texte))
    return texte if len(texte) <= borne else texte[:borne - 1].rstrip() + "…"


def _session(etat, pourquoi=None, ident=None, signe=None, modele=None, bloquee=False, trace=True,
             etat_depuis=None):
    """`trace` : une session a été trouvée sur ce Mac. `etat_depuis` : quand une session Claude vivante a pris cet état
    (le registre ne note rien d'autre) ; ce n'est pas un signe de vie."""
    return {"etat": etat, "pourquoi": pourquoi, "id": ident, "signe": signe, "modele": modele, "bloquee": bloquee,
            "trace": trace, "etat_depuis": etat_depuis}


class Mac:
    """Les registres des sessions de ce Mac, lus seulement."""

    def __init__(self, maison, projet, depart=depart_du_processus):
        self.maison, self.projet, self.depart = maison, projet, depart
        self.entrees, self.probleme = self._registre()

    def _registre(self):
        """(les entrées de `~/.claude/sessions/*.json`, chacune avec `vie` : True, False ou None ; pourquoi le
        registre n'est pas lu en entier, ou None). Jamais les fichiers `.key` à côté."""
        dossier = os.path.join(self.maison, ".claude", "sessions")
        try:
            noms = sorted(n for n in os.listdir(dossier) if n.endswith(".json"))
        except OSError:
            return [], "registre des sessions absent ou illisible"
        entrees, probleme = [], None
        for nom in noms:
            try:
                with open(os.path.join(dossier, nom), encoding="utf-8") as f:
                    e = json.load(f)
                pid, _ = int(e["pid"]), str(e["sessionId"])
            except FileNotFoundError:
                continue  # sa session vient de finir
            except (OSError, ValueError, KeyError, TypeError):
                probleme = "un fichier du registre des sessions ne se lit pas"
                continue
            entrees.append(dict(e, vie=self._vie(pid, e.get("procStart"))))
        return entrees, probleme

    def _vie(self, pid, procstart):
        """True : le processus est celui de l'entrée ; False : absent, ou son numéro a resservi ; None : on ne sait pas."""
        try:
            lu = self.depart(pid)
            if lu is None:
                return False
            note = calendar.timegm(time.strptime(procstart, "%a %b %d %H:%M:%S %Y"))
        except (OSError, ValueError, TypeError, OverflowError):
            return None
        return abs(lu - note) <= ECART_DEPART

    def _index(self):
        """{numéro: « local_… »} du projet, d'après chaque copie du store du plugin."""
        rendu = {}
        for chemin in sorted(glob.glob(os.path.join(glob.escape(self.maison), ".claude", "plugins", "store",
                                                    "roadmap_*.json"))):
            try:
                with open(chemin, encoding="utf-8") as f:
                    index = json.load(f).get(suivi_cloud.INDEX_SESSIONS)
            except (OSError, ValueError, AttributeError):
                continue
            if isinstance(index, dict) and isinstance(index.get("value"), dict):
                index = index["value"]
            for cle, ident in index.items() if isinstance(index, dict) else ():
                projet, _, n = cle.rpartition(":")
                if projet == self.projet and n.isdigit() and isinstance(ident, str) and LOCAL.match(ident):
                    rendu[n] = ident
        return rendu

    def _fiches(self, ident="*"):
        return glob.glob(os.path.join(glob.escape(self.maison), "Library", "Application Support", "Claude",
                                      "claude-code-sessions", "*", "*", "%s.json" % ident))

    def _fiche_de(self, session_id, depuis):
        """La fiche qui porte `session_id`, parmi celles modifiées depuis `depuis` : elles sont des milliers et
        lourdes, ses octets se cherchent avant tout `json.loads`."""
        seuil = (_date(depuis) or 0) - 60
        voulu, trouvees = session_id.encode(), []
        for chemin in self._fiches():
            try:
                quand = os.path.getmtime(chemin)
                if quand < seuil:
                    continue
                with open(chemin, "rb") as f:
                    octets = f.read()
                if voulu not in octets:
                    continue
                d = json.loads(octets.decode("utf-8"))
                anciens = d.get("priorCliSessionIds") or []
                if session_id in [d.get("cliSessionId"), d.get("lastAssistantCliSessionId")] + list(anciens):
                    trouvees.append((d.get("cliSessionId") == session_id, quand, d))
            except (OSError, ValueError, AttributeError, TypeError):
                continue
        return max(trouvees, key=lambda t: t[:2])[2] if trouvees else None

    def _lire_fiche(self, ident):
        for chemin in self._fiches(ident):
            try:
                with open(chemin, encoding="utf-8") as f:
                    d = json.load(f)
                if isinstance(d, dict):
                    return d
            except (OSError, ValueError):
                continue
        return None

    def _base_codex(self, motif):
        """(la base `motif_<n>.sqlite` de plus grand n, ouverte en lecture seule) ou None."""
        dossier = os.path.join(self.maison, ".codex")
        trouvees = []
        for chemin in glob.glob(os.path.join(glob.escape(dossier), motif + "_*.sqlite")):
            m = re.search(r"_(\d+)\.sqlite\Z", chemin)
            if m:
                trouvees.append((int(m.group(1)), chemin))
        if not trouvees:
            return None
        chemin = max(trouvees)[1]
        # Sans fichier -wal, `immutable` évite que la lecture en crée un.
        fige = "" if os.path.exists(chemin + "-wal") else "&immutable=1"
        return sqlite3.connect("file:%s?mode=ro%s" % (urllib.request.pathname2url(chemin), fige), uri=True, timeout=2)

    def _fil_codex(self, session_id, branche):
        """La session Codex `session_id`, ou à défaut le dernier fil ouvert par la personne sur `branche` ; None sans
        fil ; sqlite3.Error si la base ne se lit pas. Jamais le titre ni les messages."""
        if not session_id and (not branche or branche in ("main", "master", "mission")):
            return None
        etats = self._base_codex("state")
        if etats is None:
            return None
        try:
            colonnes = "select id, rollout_path, model, reasoning_effort, archived, updated_at from threads where "
            if session_id:
                fil = etats.execute(colonnes + "id = ?", (session_id,)).fetchone()
            else:
                fil = etats.execute(colonnes + "git_branch = ? and thread_source = 'user' order by updated_at desc",
                                    (branche,)).fetchone()
        finally:
            etats.close()
        if fil is None:
            return None
        ident, journal, modele, effort, archive, maj = fil
        suite = {"ident": ident, "signe": _iso(maj), "modele": _modele(modele, effort)}
        if archive:
            return _session("archivée", **suite)
        tours = self._base_codex("thread_history")
        if tours is None:
            return _session("inconnue", "aucun historique Codex", **suite)
        try:
            tour = tours.execute("select status from thread_turns where thread_id = ? order by rollout_ordinal desc",
                                 (ident,)).fetchone()
        except sqlite3.Error:
            return _session("inconnue", "historique Codex illisible", **suite)
        finally:
            tours.close()
        if tour is None:
            return _session("inconnue", "son fil Codex n'a aucun tour noté", **suite)
        if tour[0] != "inProgress":
            return _session("au repos", **suite)
        try:
            recent = time.time() - os.path.getmtime(journal) < FRAIS
        except (OSError, TypeError, ValueError):
            recent = False
        if recent:
            return _session("au travail", **suite)
        return _session("inconnue", "son dernier tour Codex est resté en cours, sans rien de neuf", **suite)

    def portees(self):
        """Les numéros des tasks du projet que porte une session vivante, d'après l'index."""
        hotes = {e.get("hostSessionId") for e in self.entrees if e["vie"]}
        return {int(n) for n, local in self._index().items() if local in hotes}

    def session(self, ident, session_id, branche, depuis):
        """L'état de la session qui tient la task `ident` : son `session_id` (celui de la prise), sinon l'index."""
        local = None
        if session_id and LOCAL.match(session_id):
            local, session_id = session_id, None
        elif session_id and not IDENTIFIANT.match(session_id):
            return _session("inconnue", "l'identifiant de sa session ne se lit pas")
        elif not session_id:
            local = self._index().get(ident)

        miennes = [e for e in self.entrees if (session_id and e.get("sessionId") == session_id)
                   or (local and e.get("hostSessionId") == local)]
        vivante = next((e for e in miennes if e["vie"]), None)
        if vivante and not local:
            hote = vivante.get("hostSessionId")
            local = hote if isinstance(hote, str) and LOCAL.match(hote) else None
        fiche = self._lire_fiche(local) if local else None
        if not fiche and not local and session_id:
            fiche = self._fiche_de(session_id, depuis)
        if fiche:
            local = local or fiche.get("sessionId")
            # Une session reprise change d'identifiant : sa fiche garde l'ancien, le registre porte le neuf.
            miennes += [e for e in self.entrees if e not in miennes and
                        (e.get("hostSessionId") == local or e.get("sessionId") == fiche.get("cliSessionId"))]
            vivante = vivante or next((e for e in miennes if e["vie"]), None)

        codex_illisible = False
        if not fiche and not miennes:
            try:
                fil = self._fil_codex(session_id, branche)
            except sqlite3.Error:
                fil, codex_illisible = None, True
            if fil:
                return fil

        connu = local or session_id
        suite = self._de_la_fiche(fiche)
        if vivante:
            return _session(VIVANTS.get(vivante.get("status"), "au repos"), ident=connu,
                            etat_depuis=_ms(vivante.get("updatedAt")), **suite)
        journal = session_id and glob.glob(os.path.join(glob.escape(self.maison), ".claude", "projects", "*",
                                                        "%s.jsonl" % session_id))
        if not fiche and not journal:
            pourquoi = "aucune trace d'elle sur ce Mac" if connu else "aucune session connue pour cette task"
            return _session("inconnue", "base Codex illisible" if codex_illisible else pourquoi, connu, trace=False)
        doute = self.probleme or (any(e["vie"] is None for e in miennes)
                                  and "le départ de son processus ne se lit pas")
        if doute:
            return _session("inconnue", doute, connu, **suite)
        if fiche and fiche.get("isArchived"):
            return _session("archivée", ident=connu, **suite)
        return _session("arrêtée", "aucun processus ne la porte", connu, **suite)

    @staticmethod
    def _de_la_fiche(fiche):
        """Des états et des dates seulement : le reste d'une fiche est du texte de conversation."""
        if not fiche:
            return {"signe": None, "modele": None, "bloquee": False}
        resume = fiche.get("postTurnSummary")
        return {"signe": _ms(fiche.get("lastActivityAt")),
                "modele": _modele(fiche.get("model"), fiche.get("effort")),
                "bloquee": isinstance(resume, dict) and resume.get("status_category") == "blocked"}


class Prises(prise.Registre):
    """Toutes les prises posées, en un relevé et un rapatriement : `Registre` les lit une par une."""

    releve = None

    def tetes(self, noms):
        if self.releve is None:
            return super().tetes(noms)
        return {n: self.releve[n] for n in noms if n in self.releve}

    def _relever(self):
        motif = self.ref("*")
        if self.distant:
            r = self.git("ls-remote", "origin", motif)
        elif not self.en_git and not os.path.isdir(self.prives):
            return {}
        else:
            r = self.git("for-each-ref", "--format=%(objectname)\t%(refname)", motif)
        if r.returncode != 0:
            raise prise.Injoignable(prise._derniere(r.stderr))
        paires = (l.split("\t", 1) for l in r.stdout.splitlines() if "\t" in l)
        return {ref[len(motif) - 1:]: sha for sha, ref in paires if ref.startswith(motif[:-1])}

    def toutes(self):
        """({nom: prise tenue}, [ce qui ne se lit pas])."""
        self.releve = self._relever()
        manquantes = [self.ref(n) for n, sha in self.releve.items() if self.git("cat-file", "-e", sha).returncode]
        if manquantes and self.distant:
            self.chercher(*manquantes)
        prises, illisibles = {}, []
        for nom in self.releve:
            try:
                e = self.lire(nom)
            except prise.Injoignable as r:
                illisibles.append(str(r))
                continue
            if e and e["etat"] == "tenue":
                prises[nom] = e
        return prises, illisibles


def signature(depot, repo, branche, run):
    """(date du dernier commit propre à `branche`, modèle que signe le dernier commit signé) ; (None, None) pour une
    branche pas poussée. Lève quand GitHub ne répond pas."""
    chemin = "repos/%s/compare/HEAD...%s" % (repo, urllib.parse.quote(branche))
    try:
        vu = json.loads(run(["gh", "api", chemin], depot))
        commits, total = vu.get("commits") or [], vu.get("total_commits")
        if isinstance(total, int) and total > len(commits):  # GitHub rend les plus anciens d'abord : la dernière page
            vu = json.loads(run(["gh", "api", "%s?per_page=100&page=%d" % (chemin, (total + 99) // 100)], depot))
            commits = vu.get("commits") or []
    except subprocess.CalledProcessError as e:
        if "HTTP 404" in (e.stderr or ""):
            return None, None
        raise
    date = modele = None
    for c in reversed(commits):
        commit = c.get("commit") or {}
        date = date or (commit.get("committer") or {}).get("date")
        signe = SIGNATURE.search(commit.get("message") or "")
        if signe:
            modele = propre(signe.group(1).strip(), 60)
            break
    return date, modele


def attentes(ligne, session, pr, ouvertes):
    """Ce que la task attend. `ligne` : sa ligne ouverte ou None ; `ouvertes` : {numéro: nom} des lignes ouvertes."""
    rendu = []
    cles = ligne["cles"] if ligne else {}
    if cles.get("attend"):
        rendu.append(propre(cles["attend"]))
    rendu += ["après %s" % ouvertes[n] for n in cles.get("après", "").split(",") if n in ouvertes]
    etat_pr = pr["etat"] if pr else None
    if etat_pr in ATTENTE_PR:
        rendu.append(ATTENTE_PR[etat_pr])
    if session["etat"] == "attend une réponse":
        rendu.append("une réponse dans sa session")
    if session.get("bloquee") and session["etat"] != "au travail":  # dit à la fin de son dernier tour
        rendu.append("sa session se dit bloquée")
    if session["etat"] in ("arrêtée", "archivée") and etat_pr not in ("prête", "fusionnée"):
        rendu.append("sa session est arrêtée : à reprendre sur la même branche")
    if not ligne:
        rendu.append("prise à enlever : aucune ligne ouverte")
    return rendu


def _chaine(valeur):
    return valeur if isinstance(valeur, str) and valeur else None


def _lignes(depot, prefixe):
    """({numéro: ligne ouverte}, les numéros des lignes closes)."""
    ouvertes, closes = {}, set()
    for brut in (suivi_cloud.lire_roadmap(depot) + "\n" + suivi_cloud.lire_fait(depot)).splitlines():
        ligne = suivi_cloud.lire_ligne(brut, prefixe)
        n = ligne["cles"].get("id") if ligne else None
        if not n or not n.isdigit():  # l'exemple de grammaire en tête de roadmap porte « id:N »
            continue
        if ligne["close"]:
            closes.add(n)
        else:
            ouvertes[n] = ligne
    return ouvertes, closes


def _tenant(ligne):
    """Ce qui tient la ligne : sa `branche:`, sinon un `qui:` de session ; None pour une personne."""
    qui = ligne["cles"].get("qui", "")
    return ligne["cles"].get("branche") or (qui if prendre_cloud.session_tient(qui) else None)


def etat(depot, maison=None, run=None, depart=depart_du_processus):
    """{"tasks": [...], "pas_lu": [...]} ; ErreurDepot sans roadmap."""
    maison, run = maison or os.path.expanduser("~"), run or suivi_cloud.run_gh
    prefixe = numeros.prefixe_du_projet(depot)
    ouvertes, closes = _lignes(depot, prefixe)
    pas_lu = []

    def noter(quoi):
        if quoi not in pas_lu:
            pas_lu.append(quoi)

    reg, prises = None, {}
    try:
        reg = Prises(depot)
        prises, illisibles = reg.toutes()
        for raison in illisibles:
            noter(propre("une prise (%s)" % raison))
    except prise.Injoignable as r:
        noter(propre("les prises (%s) : seules les lignes sont dites" % r))
    mac = Mac(maison, suivi_cloud.nom_projet(depot), depart)
    if mac.probleme:
        noter(mac.probleme)

    tenues = {}  # numéro -> (source, prise)
    for nom, p in prises.items():
        try:
            n = numeros.numero_du_projet(nom, prefixe)
        except numeros.NumeroEtranger:
            n = nom
        tenues[n] = ("prise", p)
    for n, ligne in ouvertes.items():
        if _tenant(ligne):
            tenues.setdefault(n, ("ligne", None))
    for n in mac.portees():
        if str(n) in ouvertes:
            tenues.setdefault(str(n), ("session", None))

    tasks = []
    for n in sorted(tenues, key=lambda n: (not n.isdigit(), int(n) if n.isdigit() else 0, n)):
        source, p = tenues[n]
        ligne = ouvertes.get(n)
        cles = ligne["cles"] if ligne else {}
        if p:
            tenant, depuis = _chaine(p.get("branche")), _chaine(p.get("depuis"))
            lieu = p.get("lieu") if p.get("lieu") in ("mac", "cloud") else "inconnu"
        else:
            tenant, depuis = _tenant(ligne) if source == "ligne" else None, None
            lieu = "cloud" if cles.get("lieu") == "cloud" else "inconnu"
        branche = tenant if tenant and prendre_cloud.nom_simple(tenant) else None
        if tenant and not branche:
            tenant = "une session (le qui: de sa ligne)"  # un titre de session ne se montre pas
        if lieu == "cloud":
            session = _session("inconnue", "session cloud, rien sur ce Mac ne dit si elle vit", trace=False)
        else:
            session = mac.session(n, _chaine(p.get("session")) if p else None, branche, depuis)
            if not p and session["trace"]:
                lieu = "mac"
        nom = (propre(cles.get("nom") or ligne["libelle"], 80) if ligne
               else "(ligne close)" if n in closes else "(aucune ligne)")
        tasks.append({"tache": numeros.etiquette(n, prefixe) if n.isdigit() else propre(n, 20), "numero": n,
                      "nom": nom, "ligne": "ouverte" if ligne else "close" if n in closes else "absente",
                      "source": source, "tenue_par": tenant, "lieu": lieu, "depuis": depuis, "session": session,
                      "branche": branche})

    repo = suivi_cloud.depot_github(depot) or (prise._depot_github(reg) if reg else "")
    secondaires = suivi_cloud.depots_suivis(depot)

    def github(branche):
        """(la PR de `branche`, la date de son dernier commit, le modèle signé, ce qui n'a pas pu se lire)."""
        pr = suivi_cloud.pr_de_depots(depot, branche, run, repo or None, secondaires)
        muet = "les PR de GitHub" if pr["etat"] == "inconnu" else None
        date = modele = None
        for depot_code in [pr["depot"]] if pr.get("depot") else [r for r in [repo] + secondaires if r]:
            try:
                date, modele = signature(depot, depot_code, branche, run)
            except (OSError, subprocess.SubprocessError, ValueError, AttributeError, TypeError):
                muet = muet or "les commits des branches, sur GitHub"
            if date:
                break
        return {c: pr[c] for c in ("etat", "numero", "url")}, date, modele, muet

    branches = sorted({t["branche"] for t in tasks if t["branche"] and t["branche"] != prendre_cloud.MISSION})
    with ThreadPoolExecutor(max_workers=suivi_cloud.MAX_FILS) as fils:
        lus = dict(zip(branches, fils.map(github, branches)))

    libelles = {n: numeros.etiquette(n, prefixe) for n in ouvertes}
    for t in tasks:
        pr, date, signe, muet = lus.get(t["branche"], (None, None, None, None))
        if muet:
            noter(muet)
        session = t["session"]
        t.update(pr=pr, dernier_commit=date, modele=session["modele"] or signe,
                 attend=attentes(ouvertes.get(t.pop("numero")), session, pr, libelles))
        t["session"] = {c: session[c] for c in ("etat", "pourquoi", "etat_depuis", "signe", "id")}
    return {"tasks": tasks, "pas_lu": pas_lu}


def _local(iso, forme="%Y-%m-%d à %H:%M"):
    secondes = _date(iso)
    return time.strftime(forme, time.localtime(secondes)) if secondes is not None else propre(iso, 30)


def _bloc(t):
    if t["source"] == "session":
        tenue = "pas réservée : une session ouverte la porte"
    else:
        tenue = "%s, %s" % (propre(t["tenue_par"] or "inconnu"), LIEUX[t["lieu"]])
        if t["depuis"]:
            tenue += ", depuis le %s" % _local(t["depuis"])
        if t["source"] == "ligne":
            tenue += " (d'après la ligne, sans réservation)"
    s = t["session"]
    session = s["etat"] + (" : %s" % s["pourquoi"] if s["etat"] in ("inconnue", "arrêtée") and s["pourquoi"] else "")
    if s["etat_depuis"]:
        session += ", depuis le %s" % _local(s["etat_depuis"])
    elif s["signe"]:
        session += " · dernier signe le %s" % _local(s["signe"])
    pr = t["pr"]
    if pr is None:
        dite = "sans objet (mission)" if t["branche"] == prendre_cloud.MISSION else "pas cherchée (aucune branche)"
    elif pr["numero"] is None:
        dite = pr["etat"]
    else:
        dite = "n° %s, %s · %s" % (pr["numero"], pr["etat"], propre(pr["url"]))
    if t["dernier_commit"]:
        dite += " · dernier commit le %s" % _local(t["dernier_commit"])
    return "\n".join(["%s · %s" % (t["tache"], t["nom"]), "  tenue   : " + tenue, "  session : " + session,
                      "  modèle  : " + (t["modele"] or "inconnu"), "  PR      : " + dite,
                      "  attend  : " + (" ; ".join(t["attend"]) or "rien")])


def texte(rendu, projet=None):
    tete = "État des tasks prises%s, lu le %s. Lecture seule." % (
        " de %s" % propre(projet, 60) if projet else "", time.strftime("%Y-%m-%d à %H:%M"))
    blocs = [tete] + ([_bloc(t) for t in rendu["tasks"]] or ["Aucune task prise."])
    if rendu["pas_lu"]:
        blocs.append("Pas pu lire : %s." % " ; ".join(p.rstrip(".") for p in rendu["pas_lu"]))
    return "\n\n".join(blocs)


def main(argv=None):
    p = argparse.ArgumentParser(description="L'état de chaque task prise, en lecture seule (RM-899).")
    p.add_argument("depot", help="le dossier de la roadmap (le dossier principal)")
    p.add_argument("--json", action="store_true", dest="en_json")
    a = p.parse_args(argv)
    try:
        rendu = etat(a.depot)
    except (suivi_cloud.ErreurDepot, OSError, UnicodeDecodeError) as e:
        print("etat_tasks : %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(rendu, ensure_ascii=False) if a.en_json else texte(rendu, suivi_cloud.nom_projet(a.depot)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
