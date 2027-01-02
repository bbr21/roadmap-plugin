#!/usr/bin/env python3
"""Qui tient la PR : la trace des prises entre Maestro, son gardien et un relecteur (#723).

Une PR prête n'est tenue que par une session, le gardien s'il est ouvert, sinon Maestro. Qui la tient s'écrit ici
avant de fusionner (le livreur de `livrer_serie.py` aussi, `par: "script"`, RM-881) ; le panneau lit ce fichier, refuse `gh pr merge N` à l'autre et réveille la tenante coupée.

  python3 prise_pr.py prendre DOSSIER --pr PR --id ID --par gardien|maestro|script [--reprendre]
  python3 prise_pr.py prendre DOSSIER --pr PR --id ID --par relecteur --session NOM
  python3 prise_pr.py etape DOSSIER --pr PR fusionnee|publiee
  python3 prise_pr.py lacher DOSSIER --pr PR [--session NOM]      (un relecteur ne lâche que la sienne)
  python3 prise_pr.py lire DOSSIER [--par gardien|maestro|script]

RM-898 : avec un origin où pousser, les prises vivent en ligne, dans la branche sans fichier `prise/pr`, par le registre
de `scripts/prise.py` : chaque changement est un commit posé sur celui qu'on a lu, GitHub n'accepte que le premier, et rien
ne s'écrit dans `.git` (un bac à sable peut le fermer). Le fichier du panneau en est alors la copie, remise à jour à chaque
commande quand il peut s'écrire (`en_ligne` nomme les prises qu'il recopie ; une autre, d'avant RM-898, tient encore).
Sans origin où pousser, il fait foi.

RM-903 : une prise vit dans `prise/pr` du dépôt de sa PR (`adresse_de`), d'où qu'on la prenne. `prise/pr` de l'origin du
DOSSIER, l'ancien registre, se lit encore : ce qu'il tient passe chez la PR au premier changement qui touche ce dépôt.

Le fichier est `DOSSIER/.git/roadmap-prises-pr.json` (le git commun pour un worktree ou un sous-module), sinon
`DOSSIER/.claude/roadmap-prises-pr.json` :
`{"prises": {"<N ou owner/repo#N>": {"id", "par", "depuis", "etape", "maj"}}}` (dates en UTC). `--reprendre` prend la PR de l'autre
(sa tenante est fermée, ou arrêtée depuis plus de 15 minutes, RM-857) et note `reprise: <ancienne tenante>`. Un fichier absent ou illisible vaut « aucune prise ».

RM-898 : une PR que le contrôle réserve à la personne (permissions, protections, haut risque) ne se prend pas, à aucun
rôle, `--reprendre` compris : `prendre` lit d'abord ses fichiers et les règles de sa base sur GitHub
(`controle_prete.reservee`). Une PR à relire (code 4 du contrôle) ou déjà fusionnée se prend. Rien de lisible : rien n'est pris.

`PR` : `N`, `owner/repo#N` ou l'adresse GitHub d'une PR (RM-443). Le dépôt principal (`depot` de
.claude/roadmap.json, sinon le remote origin) garde la clé `N`, un autre `owner/repo#N`, comparée sans la casse.

RM-880 : `reservee DOSSIER --pr PR` (ou `--branche NOM [--depot owner/repo]`) répond sans rien prendre,
`{"pr": "N"}`, avec `refus` quand elle revient à la personne : la garde du panneau le demande avant toute fusion.

Un relecteur (un autre modèle, `relecteur.py`) tient la PR sous sa `session`, ne reprend celle de personne ; le gardien et
Maestro reprennent la sienne.

Codes : 0 ; 2 sans `.git` ni `.claude` dans DOSSIER, arguments invalides, PR illisible ou GitHub muet (rien ne change) ; 3 prise refusée (PR
tenue par l'autre, ou réservée à la personne) ou étape d'une PR sans prise.

#808 : `fichier_de_permissions` et `touche_permissions`, jumelles de `permissionFile` et `touchesPermissions` de
`hooks/prise-pr.ts` (#807) : une PR qui touche les permissions des sessions n'est prise ni par Maestro ni par le
gardien, elle revient à la personne ; `suivi_cloud.py` la dit « à BBR ».

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import datetime
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.parse

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.append(os.path.join(ICI, "..", "..", "..", "scripts"))
import numeros  # noqa: E402
import prise  # noqa: E402

FICHIER = "roadmap-prises-pr.json"  # lu par le panneau (PRISES_PR_FILE de hooks/prise-pr.ts)
FORMAT_DATE = "%Y-%m-%dT%H:%M:%SZ"
NOMS = {"gardien": "le gardien", "maestro": "Maestro", "script": "le livreur", "relecteur": "un relecteur"}
REGISTRE = "pr"  # la branche `prise/pr` de l'origin

# #808 : la même règle que `permissionFile` de hooks/prise-pr.ts (#807), `.claude/settings.json` ou
# `.claude/settings.local.json` à la racine comme dans un sous-dossier, et `managed-settings.json`.
REGLAGES = ".claude/roadmap.json"
# RM-443 : les formes de `--pr`, et les clés que le fichier garde (`N`, `owner/repo#N`).
CLE = re.compile(r"(?:[A-Za-z0-9][\w.-]*/[A-Za-z0-9][\w.-]*#)?[1-9]\d*\Z", re.A)
ADRESSE_PR = re.compile(r"https?://github\.com/([^/\s#]+/[^/\s#]+)/pull/([1-9]\d*)(?:[/?#]\S*)?\Z", re.I)
PERMISSIONS = re.compile(r"(?:^|/)(?:\.claude/settings(?:\.local)?\.json|managed-settings\.json)\Z")


def plie(chemin):
    """Le chemin sans sa casse : sur un disque de Mac, `.claude/Settings.json` écrase `.claude/settings.json` (RM-881)."""
    return chemin.casefold()


def fichier_de_permissions(chemin):
    """Le fichier règle-t-il ce que les sessions Claude ont le droit de faire ? Pas une chaîne : non."""
    return isinstance(chemin, str) and PERMISSIONS.search(plie(chemin)) is not None


def touche_permissions(pr):
    """La PR (`gh pr list --json files` : `files: [{path}]`) touche-t-elle un fichier de permissions ? Illisible : non."""
    fichiers = pr.get("files") if isinstance(pr, dict) else None
    return isinstance(fichiers, list) and any(
        isinstance(f, dict) and fichier_de_permissions(f.get("path")) for f in fichiers)


# Les protections de Claude d'office, dès que le projet déclare des fichiers ou des protections.
PROTECTIONS = [".claude/hooks", ".githooks", REGLAGES]
# RM-880 : les hooks de Claude d'un sous-dossier valent ceux de la racine.
HOOKS_DE_CLAUDE = re.compile(r"(?:^|/)\.claude/hooks(?:/|\Z)")


def _chemins(dits):
    """(chemins, rien d'illisible laissé de côté) d'un chemin ou d'une liste, sans `./` ni `/` au bord."""
    dits = dits if isinstance(dits, list) else [] if dits is None else [dits]
    chemins = [re.sub(r"^(?:\./|/)+|/+$", "", m.strip()) if isinstance(m, str) else "" for m in dits]
    chemins = [m for m in chemins if m]
    return chemins, len(chemins) == len(dits)


def regles_de(reglages):
    """Les règles de `risque` des réglages d'un projet (`.claude/roadmap.json`), `{"fichiers", "protections",
    "avant_clients"}`. `avant_clients` ne vaut que s'il est exactement `true` et que `protections` nomme au moins un
    chemin, sans rien d'illisible : un doute retient (RM-890). Jumelle de `riskRules` de hooks/lecture.ts."""
    risque = reglages.get("risque") if isinstance(reglages, dict) else None
    risque = risque if isinstance(risque, dict) else {}
    fichiers = _chemins(risque.get("fichiers"))[0]
    siennes, nettes = _chemins(risque.get("protections"))
    return {"fichiers": fichiers, "protections": siennes + PROTECTIONS if fichiers or siennes else [],
            "avant_clients": risque.get("avant_clients") is True and bool(siennes) and nettes}


def regles_du_projet(depot):
    """`regles_de` du DEPOT/.claude/roadmap.json : celui du dossier principal, jamais celui de la PR."""
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            return regles_de(json.load(f))
    except (OSError, ValueError):
        return regles_de(None)


def a_risque(chemin, motifs):
    """Le fichier suit-il un motif ? `*` traverse les dossiers, un dossier vaut tout ce qu'il contient."""
    def regle(motif):
        return "".join({"*": r"[\s\S]*", "?": r"[\s\S]"}.get(m[:1], re.escape(m))
                       for m in re.split(r"(\*+|\?)", motif))
    return isinstance(chemin, str) and any(
        re.match(regle(plie(m)) + r"(?:/[\s\S]*)?\Z", plie(chemin)) for m in motifs)


def qui_fusionne(pr, regles=None):
    """Ce qui retient la fusion de la PR : "permissions" (#807), "protections" ou "risque" (RM-844) sont à la personne ;
    "relecture", un fichier à haut risque avant les premiers clients, au gardien après une relecture de sécurité
    (RM-890) ; None, au gardien. Jumelle de `personGate` de hooks/prise-pr.ts."""
    if touche_permissions(pr):
        return "permissions"
    regles = regles or regles_de(None)
    fichiers = pr.get("files") if isinstance(pr, dict) else None
    chemins = [f.get("path") for f in fichiers if isinstance(f, dict)] if isinstance(fichiers, list) else []
    if any(a_risque(c, regles["protections"]) for c in chemins) or (regles["protections"] and any(
            isinstance(c, str) and HOOKS_DE_CLAUDE.search(plie(c)) for c in chemins)):
        return "protections"
    if any(a_risque(c, regles["fichiers"]) for c in chemins):
        return "relecture" if regles["avant_clients"] else "risque"
    return None


def option_de_fusion(repo, run, cwd):
    """L'option de `gh pr merge` que le dépôt permet (RM-886) : `--merge`, sinon `--squash`, sinon `--rebase` ;
    `--merge` quand GitHub ne le dit pas. `run(cmd, cwd)` rend la sortie de `gh`."""
    try:
        dit = json.loads(run(["gh", "api", "repos/%s" % repo], cwd))
    except (OSError, subprocess.SubprocessError, ValueError):
        dit = None
    if isinstance(dit, dict):
        for cle, option in (("allow_merge_commit", "--merge"), ("allow_squash_merge", "--squash"),
                            ("allow_rebase_merge", "--rebase")):
            if dit.get(cle) is True:
                return option
    return "--merge"


def chemin_du(dossier):
    """Le fichier des prises : sous .git/ (le git commun quand .git est un fichier) sinon sous .claude/, sinon None."""
    git = os.path.join(dossier, ".git")
    if os.path.isdir(git):
        return os.path.join(git, FICHIER)
    if os.path.isfile(git):
        try:
            commun = subprocess.run(["git", "-C", dossier, "rev-parse", "--path-format=absolute", "--git-common-dir"],
                                    capture_output=True, text=True, timeout=prise.DELAI, check=True).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            commun = ""
        if os.path.isdir(commun):
            return os.path.join(commun, FICHIER)
    claude = os.path.join(dossier, ".claude")
    return os.path.join(claude, FICHIER) if os.path.isdir(claude) else None


def adresse_de(dossier, repo, pousser=False):
    """L'adresse de `repo` avec les accès de l'origin de `dossier`, lue du config, avant `insteadOf` ; None quand l'origin
    est ce dépôt, manque, ou est un chemin local, qui ne dit pas son dépôt. Un hôte ssh sans point est un alias, gardé."""
    def config(cle):
        try:
            return subprocess.run(["git", "-C", dossier, "config", "--get", "remote.origin." + cle],
                                  capture_output=True, text=True, timeout=prise.DELAI).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            return ""
    url = (pousser and config("pushurl")) or config("url")
    if url.startswith("file://") or not ("://" in url or re.match(r"[^/]+:", url)):
        return None
    m = re.match(r"(.*[/:])([^/:]+/[^/:]+?)(\.git)?/*\Z", url)
    if not m or m.group(2).lower() == repo.lower():
        return None
    avant, suffixe = m.group(1), m.group(3) or ""
    hote = avant.split("://", 1)[-1].split("/")[0].split("@")[-1].split(":")[0]
    ssh = url.startswith("ssh://") or "://" not in url
    if "github" in hote.lower() or (ssh and "." not in hote) or ("://" in url and avant.endswith("/git/")):
        return avant + repo + suffixe
    return "https://github.com/%s.git" % repo


def lire_prises(chemin):
    """Les prises du fichier ; absent ou illisible vaut vide."""
    try:
        with open(chemin, encoding="utf-8") as f:
            lu = json.load(f)
        prises = lu.get("prises") if isinstance(lu, dict) else None
        if isinstance(prises, dict):
            return {k: v for k, v in prises.items() if CLE.match(k) and isinstance(v, dict)}
    except (OSError, ValueError):
        pass
    return {}


def en_ligne_de(chemin):
    """Les clés que le fichier recopie de l'origin."""
    try:
        with open(chemin, encoding="utf-8") as f:
            cles = json.load(f).get("en_ligne")
    except (OSError, ValueError, AttributeError):
        return []
    return cles if isinstance(cles, list) else []


def ecrire_prises(chemin, prises, en_ligne=()):
    """Écriture atomique : fichier temporaire dans le même dossier, puis remplacement."""
    temporaire = "%s.%d.tmp" % (chemin, os.getpid())
    contenu = {"prises": prises}
    if en_ligne:
        contenu["en_ligne"] = sorted(en_ligne)
    with open(temporaire, "w", encoding="utf-8") as f:
        json.dump(contenu, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    os.replace(temporaire, chemin)


class Livre:
    """Les prises de PR d'un projet : celles des dépôts de ses PR, recopiées dans le fichier du panneau, sinon le fichier
    (RM-898, RM-903). Lève `prise.Injoignable` quand un dépôt à lire ne répond pas."""

    ESSAIS = 6

    def __init__(self, dossier):
        import suite_cloud  # à l'appel : suite_cloud importe suivi_cloud, qui importe ce module
        self.dossier = dossier
        self.chemin = chemin_du(dossier)
        # Un worktree a pu garder son fichier dans .claude/ : repris, puis retiré.
        vieux = os.path.join(dossier, ".claude", FICHIER)
        self.vieux = vieux if os.path.isfile(os.path.join(dossier, ".git")) and vieux != self.chemin else None
        self.registre = prise.Registre(dossier) if os.path.exists(os.path.join(dossier, ".git")) else None
        self.distant = bool(self.registre and self.registre.distant)
        self.principal = suite_cloud.depot_github(dossier)
        self.registres = {}
        self.muets = []

    def _fichier(self):
        """(les prises du fichier, celles qui n'y sont pas une copie de l'origin)."""
        prises = lire_prises(self.chemin)
        copiees = en_ligne_de(self.chemin)
        siennes = {k: v for k, v in prises.items() if k not in copiees}
        if self.vieux and os.path.isfile(self.vieux):
            copiees = en_ligne_de(self.vieux)
            connues = {k.lower() for k in prises}
            repris = {k: v for k, v in lire_prises(self.vieux).items() if k not in copiees and k.lower() not in connues}
            prises.update(repris)
            siennes.update(repris)
        return prises, siennes

    def _ecrire(self, prises, en_ligne=()):
        ecrire_prises(self.chemin, prises, en_ligne)
        if self.vieux:
            try:
                os.remove(self.vieux)
            except OSError:
                pass

    def _depot_de(self, cle):
        return cle.rpartition("#")[0] or self.principal

    def _est_principal(self, depot):
        return bool(self.principal) and depot.lower() == self.principal.lower()

    def _registre_de(self, depot):
        """Le registre des PR de `depot` : celui de l'origin du dossier, sauf quand un autre dépôt a son adresse."""
        if not depot:
            return self.registre
        if depot.lower() not in self.registres:
            lire = adresse_de(self.dossier, depot)
            pousser = adresse_de(self.dossier, depot, True)
            self.registres[depot.lower()] = (prise.Registre(self.dossier, lire, pousser) if lire or pousser
                                             else self.registre)
        return self.registres[depot.lower()]

    def _brutes(self, reg):
        """(les prises de `reg` telles quelles, sa tête)."""
        tete = reg.lire(REGISTRE)
        brutes = tete.get("prises") if tete else None
        return brutes if isinstance(brutes, dict) else {}, tete

    def _le_meme(self, tete, ancienne):
        """Les deux registres n'en font-ils qu'un ? Un dépôt renommé répond à ses deux noms. `ancienne`, lue après `tete`,
        en descend alors, même si un autre a écrit entre les deux."""
        return bool(tete and ancienne) and self.registre.git(
            "merge-base", "--is-ancestor", tete["prise"], ancienne["prise"]).returncode == 0

    def _vues(self, brutes, depot=None):
        """{clé pliée: (clé du projet, nom gardé, prise)}. `depot` : celui d'un registre à part, où `N` est sa PR ;
        None pour l'ancien registre et le fichier, où `N` est celle du principal."""
        vues = {}
        for nom in sorted(brutes, key=lambda k: ("#" in k, k)):
            if not (CLE.match(nom) and isinstance(brutes[nom], dict)):
                continue
            de, _, numero = nom.rpartition("#")
            if depot is None:
                cle = numero if de and self._est_principal(de) else nom
            elif de and de.lower() != depot.lower():
                continue
            elif self._est_principal(depot):
                cle = numero
            else:
                cle = nom if de else "%s#%s" % (depot, numero)
            vues.setdefault(cle.lower(), (cle, nom, brutes[nom]))
        return vues

    def _recopier(self, prises, en_ligne):
        """La copie du panneau ; un dossier fermé en écriture ne retient rien, l'origin fait foi."""
        if (self.distant and not (self.vieux and os.path.isfile(self.vieux))
                and self._fichier() == (prises, {k: v for k, v in prises.items() if k not in en_ligne})):
            return
        try:
            self._ecrire(prises, en_ligne)
        except OSError:
            if not self.distant:
                raise

    def lire(self):
        """Toutes les prises, vues du projet ; `muets` nomme les dépôts secondaires qui n'ont pas répondu."""
        self.muets = []
        fichier, siennes = self._fichier()
        if not self.distant:
            if self.vieux and os.path.isfile(self.vieux):
                self._recopier(fichier, ())
            return fichier
        import suivi_cloud  # à l'appel : suivi_cloud importe ce module
        ancien = self._vues(self._brutes(self.registre)[0])
        copie = self._vues(fichier)
        vues = dict(self._vues(siennes), **ancien)
        en_ligne = set(ancien)
        depots = [self.principal] + suivi_cloud.depots_suivis(self.dossier)
        depots += [self._depot_de(cle) for cle, _, _ in list(copie.values()) + list(ancien.values())]
        lus = set()
        for depot in depots:
            if not depot or depot.lower() in lus:
                continue
            lus.add(depot.lower())
            reg = self._registre_de(depot)
            if reg is self.registre:
                continue
            try:
                chez = self._vues(self._brutes(reg)[0], depot)
            except prise.Injoignable:
                if self._est_principal(depot):
                    raise
                self.muets.append(depot)
                for c, v in copie.items():
                    if (self._depot_de(v[0]) or "").lower() == depot.lower() and v[0] not in siennes:
                        vues[c] = v
                        en_ligne.add(c)
                continue
            vues.update(chez)
            en_ligne.update(chez)
        prises = {cle: v for cle, _, v in vues.values()}
        self._recopier(prises, [vues[c][0] for c in en_ligne])
        return prises

    def copie(self):
        """Le fichier seul, quand l'origin ne répond pas."""
        return self._fichier()[0]

    def changer(self, geste, pr=None):
        """`geste(prises)` rend (prises, code, message) ; un code l'arrête. Refait sur l'état neuf quand un autre a écrit
        entre-temps. Rend (prises, code, message). `pr`, la clé du projet, dit le dépôt visé (défaut : le principal) ;
        `geste` ne change que des clés de son registre, sinon ValueError."""
        if not self.distant:
            fichier = self._fichier()[0]
            avant = json.dumps(fichier, sort_keys=True)
            prises, code, message = geste(fichier)
            if not code and (json.dumps(prises, sort_keys=True) != avant
                             or (self.vieux and os.path.isfile(self.vieux))):
                self._recopier(prises, ())
            return prises, code, message
        depot = self._depot_de(pr) if pr else self.principal
        reg = self._registre_de(depot)
        a_part = reg is not self.registre

        def d_ici(cle):
            return self._registre_de(self._depot_de(cle)) is reg

        raison = ""
        for essai in range(self.ESSAIS):
            if essai:  # sinon des preneurs partis ensemble se gênent à chaque essai
                time.sleep(random.uniform(0, 0.2 * essai))
            fichier, siennes = self._fichier()
            brutes, tete = self._brutes(reg)
            chez = self._vues(brutes, depot if a_part else None)
            ancien, seules = {}, self._vues(siennes)
            if a_part:
                anciennes, ancienne = self._brutes(self.registre)
                if not self._le_meme(tete, ancienne):
                    ancien = {c: v for c, v in self._vues(anciennes).items() if d_ici(v[0])}
                seules = {c: v for c, v in seules.items() if d_ici(v[0])}
            vues = dict(seules, **ancien)
            vues.update(chez)
            avant = {cle: dict(v) for cle, _, v in vues.values()}
            prises, code, message = geste({cle: dict(v) for cle, _, v in vues.values()})
            if code:
                return prises, code, message
            touchees = [k for k in set(avant) | set(prises) if avant.get(k) != prises.get(k)]
            if not all(d_ici(k) for k in touchees):
                raise ValueError("un geste ne change que les prises d'un dépôt : %s" % ", ".join(sorted(touchees)))
            noms = {k.lower(): k for k in prises}
            a_ecrire = {k.lower() for k in touchees}
            a_ecrire |= {c for c, v in vues.items() if c not in chez and d_ici(v[0])}  # venues de l'ancien ou du fichier
            neuves = dict(brutes)
            for c in a_ecrire:
                if c in chez:
                    neuves.pop(chez[c][1], None)
                if c in noms:
                    neuves[chez[c][1] if c in chez else noms[c]] = prises[noms[c]]
            if neuves != brutes:
                _, raison = reg.poser(REGISTRE, {"etat": "registre", "prises": neuves}, tete)
                if raison is not None:
                    continue
            # Une ancienne masquée par une autre prise reste : elle reparaît quand celle de la PR part.
            retirer = {c: v for c, v in ancien.items() if c not in chez or chez[c][2] == v[2]}
            if retirer:
                raison = self._retirer(retirer.values())
                if raison is not None and any(c in retirer and c not in noms for c in (k.lower() for k in touchees)):
                    continue  # la prise lâchée reste dans l'ancien registre : rien n'est fait tant qu'elle y est
            self._recopier(*self._copie_apres(fichier, siennes, neuves, depot if a_part else None,
                                              {c: v for c, v in ancien.items() if c not in retirer}, d_ici))
            return prises, 0, message
        raise prise.Injoignable(raison)

    def _retirer(self, venues):
        """Ôte de l'ancien registre les prises passées chez leur PR, si elles n'y ont pas bougé ; sinon la raison."""
        raison = ""
        for _ in range(3):
            try:
                brutes, tete = self._brutes(self.registre)
                bouge = any(brutes.get(nom, v) != v for _, nom, v in venues)
                restent = dict(brutes)
                for _, nom, v in venues:
                    if restent.get(nom) == v:
                        del restent[nom]
                if restent != brutes:
                    _, raison = self.registre.poser(REGISTRE, {"etat": "registre", "prises": restent}, tete)
                    if raison is not None:
                        continue
                return "l'ancien registre a changé" if bouge else None
            except prise.Injoignable as e:
                raison = str(e)
        return raison

    def _copie_apres(self, fichier, siennes, neuves, depot, masquees, d_ici):
        """(prises, clés en ligne) de la copie après un changement : les dépôts pas relus restent tels quels."""
        relues = self._vues(neuves, depot)
        copie = {c: v for c, v in self._vues(fichier).items() if not d_ici(v[0])}
        en_ligne = {c for c, v in copie.items() if v[0] not in siennes}
        if depot is None:  # l'ancien registre relu : ce qu'il tient d'un autre dépôt retient encore
            for c, v in relues.items():
                if not d_ici(v[0]) and c not in copie:
                    copie[c] = v
                    en_ligne.add(c)
        for c, v in dict(masquees, **relues).items():
            if d_ici(v[0]):
                copie[c] = v
                en_ligne.add(c)
        return {cle: v for cle, _, v in copie.values()}, [copie[c][0] for c in en_ligne]


def maintenant_de(valeur):
    """L'heure donnée (ISO, pour les tests) ou l'heure UTC courante, au format du fichier."""
    if valeur:
        return valeur
    return datetime.datetime.now(datetime.timezone.utc).strftime(FORMAT_DATE)


def tenante(prise_lue):
    """« le gardien », « un relecteur (codex-1) »."""
    nom = NOMS.get(prise_lue.get("par"), prise_lue.get("par"))
    return "%s (%s)" % (nom, prise_lue["session"]) if prise_lue.get("session") else nom


def prendre(prises, pr, id_tache, par, reprendre, maintenant, prefixe=None, session=None):
    """Rend (prises, code, message d'erreur). Ne touche pas `prises` quand la prise est refusée."""
    cle = str(pr)
    actuelle = prises.get(cle)
    neuve = {"id": id_tache, "par": par, "depuis": maintenant, "etape": "prise", "maj": maintenant}
    if session:
        neuve["session"] = session
    if actuelle is None:
        prises[cle] = neuve
        return prises, 0, ""
    if actuelle.get("par") == par and actuelle.get("session") == session:
        if id_tache:
            actuelle["id"] = id_tache
        return prises, 0, ""
    if not reprendre:
        return prises, 3, (
            "prise_pr : la PR %s (%s) est tenue par %s depuis %s, étape %s ; ne la fusionne pas. Fermé, ou arrêté depuis plus de 15 min ? `--reprendre`."
            % (cle, numeros.etiquette(actuelle.get("id", id_tache), prefixe), tenante(actuelle), actuelle.get("depuis"),
               actuelle.get("etape"))
        )
    prises[cle] = dict(neuve, reprise=actuelle.get("par"))
    return prises, 0, ""


def pr_dite(texte):
    """`N`, `owner/repo#N` ou l'adresse d'une PR GitHub, ramenée à `N` ou `owner/repo#N`."""
    adresse = ADRESSE_PR.match(texte)
    cle = "%s#%s" % adresse.groups() if adresse else texte
    if not CLE.match(cle):
        raise argparse.ArgumentTypeError("« %s » n'est pas une PR (N, owner/repo#N ou son adresse GitHub)" % texte)
    return cle


def cle_de(pr, dossier, prises):
    """La clé de la PR : `N` pour le dépôt principal, sinon `owner/repo#N`, sous la casse déjà au fichier."""
    depot, diese, numero = pr.rpartition("#")
    if diese:
        import suite_cloud  # à l'appel : suite_cloud importe suivi_cloud, qui importe ce module
        principal = suite_cloud.depot_github(dossier)
        if principal and principal.lower() == depot.lower():
            return numero
    return next((k for k in prises if k.lower() == pr.lower()), pr)


def demande_reservee(dossier, cle, branche=None, depot=None, run=None):
    """({"pr": clé, "refus"?: phrase}, "") ou (None, raison) : la PR nommée par sa clé, ou par sa branche, revient-elle à
    la personne ? Rien n'est pris (RM-880, F412) : le panneau le demande avant la fusion d'une PR que personne ne tient."""
    import controle_prete  # à l'appel : controle_prete importe ce module
    import suite_cloud
    import suivi_cloud
    run = run or suivi_cloud.run_gh
    if cle:
        de, _, numero = cle.rpartition("#")
    else:
        de, numero = depot or "", None
    principal = suite_cloud.depot_github(dossier)
    de = de or principal
    if not de:
        return None, "dépôt GitHub introuvable : passe la PR en `owner/repo#N`."
    try:
        if numero is None:
            tete = branche if ":" in branche else "%s:%s" % (de.split("/")[0], branche)
            ouvertes = controle_prete.gh_json(dossier, "repos/%s/pulls?state=open&head=%s" % (
                de, urllib.parse.quote(tete, safe=":/")), run)
            if not isinstance(ouvertes, list) or len(ouvertes) != 1 or not isinstance(ouvertes[0], dict) \
                    or not isinstance(ouvertes[0].get("number"), int):
                return None, "pas une seule PR ouverte pour la branche « %s » : donne son numéro." % branche
            numero = ouvertes[0]["number"]
        qui = controle_prete.reservee(dossier, de, int(numero), run)
    except controle_prete.Illisible as e:
        return None, str(e)
    dit = {"pr": str(numero) if principal and de.lower() == principal.lower() else "%s#%s" % (de, numero)}
    if qui:
        dit["refus"] = controle_prete.pour_la_personne(qui, int(numero))
    return dit, ""


def refus_reservee(dossier, cle, run=None):
    """(code, message) qui refuse la prise d'une PR réservée à la personne (3) ou illisible (2), sinon (0, "") (RM-898)."""
    import controle_prete  # à l'appel : controle_prete importe ce module
    import suite_cloud
    import suivi_cloud
    depot, _, numero = cle.rpartition("#")
    depot = depot or suite_cloud.depot_github(dossier)
    if not depot:
        return 2, "prise_pr : dépôt GitHub introuvable, rien n'est pris : passe la PR en `owner/repo#N`."
    try:
        qui = controle_prete.reservee(dossier, depot, int(numero), run or suivi_cloud.run_gh)
    except controle_prete.Illisible as e:
        return 2, "prise_pr : %s ; rien n'est pris." % e
    if qui:
        return 3, "prise_pr : rien n'est pris. %s" % controle_prete.pour_la_personne(qui, int(numero))
    return 0, ""


def session_dite(texte):
    if not re.match(r"[\w.-]{1,60}\Z", texte):
        raise argparse.ArgumentTypeError("« %s » n'est pas un nom de session (lettres, chiffres, point, tiret)" % texte)
    return texte


def chiffres(texte):
    if not texte.isdigit() and not numeros.ref_tache(texte):
        raise argparse.ArgumentTypeError("« %s » n'est pas un numéro de tâche (700, #700, RM-700)" % texte)
    return texte


def parseur():
    p = argparse.ArgumentParser(prog="prise_pr", description="Qui tient la PR (#723).")
    sous = p.add_subparsers(dest="commande", required=True)

    def commun(s):
        s.add_argument("dossier")
        s.add_argument("--maintenant", help=argparse.SUPPRESS)

    a = sous.add_parser("prendre", help="écrit la prise d'une PR")
    commun(a)
    a.add_argument("--pr", type=pr_dite, required=True)
    a.add_argument("--id", type=chiffres, required=True)
    a.add_argument("--par", choices=tuple(NOMS), required=True)
    a.add_argument("--session", type=session_dite, help="avec --par relecteur : son nom, le même à chaque geste")
    a.add_argument("--reprendre", action="store_true", help="prend la PR de l'autre, dont la tenante est fermée, ou arrêtée depuis plus de 15 min")
    e = sous.add_parser("etape", help="avance l'étape d'une prise")
    commun(e)
    e.add_argument("--pr", type=pr_dite, required=True)
    e.add_argument("etape", choices=("fusionnee", "publiee"))
    la = sous.add_parser("lacher", help="retire la prise")
    commun(la)
    la.add_argument("--pr", type=pr_dite, required=True)
    la.add_argument("--session", type=session_dite, help="ne lâche la prise que si ce relecteur la tient")
    r = sous.add_parser("reservee", help="la PR revient-elle à la personne ? n'écrit rien")
    r.add_argument("dossier")
    quelle = r.add_mutually_exclusive_group(required=True)
    quelle.add_argument("--pr", type=pr_dite)
    quelle.add_argument("--branche")
    r.add_argument("--depot", help="avec --branche : son dépôt, sinon le principal")
    li = sous.add_parser("lire", help="écrit les prises en JSON")
    commun(li)
    li.add_argument("--par", choices=tuple(NOMS))
    return p


def main(argv=None, run=None):
    p = parseur()
    args = p.parse_args(argv)
    if args.commande == "prendre" and (args.par == "relecteur") != bool(args.session):
        p.error("--session va avec --par relecteur, et lui seul")
    if args.commande == "prendre" and args.par == "relecteur" and args.reprendre:
        p.error("un relecteur ne reprend la PR de personne")
    if args.commande == "reservee":  # ni fichier ni registre : la PR se lit sur GitHub seul
        dit, raison = demande_reservee(args.dossier, args.pr, args.branche, args.depot, run)
        if dit is None:
            print("prise_pr : %s" % raison, file=sys.stderr)
            return 2
        print(json.dumps(dit, ensure_ascii=False))
        return 0
    if chemin_du(args.dossier) is None:
        print("prise_pr : ni .git ni .claude dans %s" % args.dossier, file=sys.stderr)
        return 2
    try:
        return faire(args, Livre(args.dossier), run)
    except prise.Injoignable as e:
        print("prise_pr : l'origin ne répond pas (%s), rien n'est changé." % str(e).rstrip("."), file=sys.stderr)
        return 2
    except OSError as e:  # sans origin, le fichier fait foi : un bac à sable qui le ferme ne laisse rien prendre
        print("prise_pr : %s ne s'écrit pas (%s), rien n'est changé." % (chemin_du(args.dossier), e.strerror), file=sys.stderr)
        return 2


def faire(args, livre, run=None):
    """La commande, une fois ses arguments lus."""
    if args.commande == "lire":
        try:
            prises = livre.lire()
        except prise.Injoignable as e:
            print("prise_pr : l'origin ne répond pas (%s) ; voici la copie de ce Mac, peut-être en retard."
                  % str(e).rstrip("."), file=sys.stderr)
            prises = livre.copie()
        if livre.muets:
            print("prise_pr : %s ne répond pas ; ses prises viennent de la copie de ce Mac, peut-être en retard."
                  % ", ".join(livre.muets), file=sys.stderr)
        if args.par:
            prises = {k: v for k, v in prises.items() if v.get("par") == args.par}
        print(json.dumps({"prises": prises}, ensure_ascii=False, indent=2, sort_keys=True))
        return 0
    maintenant, prefixe = maintenant_de(args.maintenant), numeros.prefixe_du_projet(args.dossier)
    if args.commande == "prendre":
        ref = numeros.ref_tache(args.id)  # #813 : « RM-700 » et « #700 » gardent « 700 » dans la prise
        if ref:
            args.id = numeros.numero_local(args.id, prefixe or ref[0])
            if args.id is None:
                print("prise_pr : « %s-%s » porte le préfixe d'un autre projet" % ref, file=sys.stderr)
                return 2
        code, erreur = refus_reservee(args.dossier, cle_de(args.pr, args.dossier, {}), run)
        if code == 3:  # devenue réservée depuis sa prise, qui tombe
            def tombe(prises):
                cle = cle_de(args.pr, args.dossier, prises)
                if prises.get(cle, {}).get("par") == args.par and prises[cle].get("session") == args.session:
                    del prises[cle]
                return prises, 0, ""
            livre.changer(tombe, cle_de(args.pr, args.dossier, {}))
        if code:
            print(erreur, file=sys.stderr)
            return code

    def geste(prises):
        cle = cle_de(args.pr, args.dossier, prises)
        if args.commande == "prendre":
            prises, code, erreur = prendre(prises, cle, args.id, args.par, args.reprendre, maintenant, prefixe,
                                           args.session)
            return prises, code, erreur or "PR %s prise par %s (%s)" % (
                cle, args.par, numeros.etiquette(prises[cle]["id"], prefixe))
        if args.commande == "etape":
            if cle not in prises:
                return prises, 3, "prise_pr : la PR %s n'a pas de prise ; prends-la d'abord (`prendre`)." % cle
            prises[cle].update(etape=args.etape, maj=maintenant)
            return prises, 0, "PR %s : étape %s" % (cle, args.etape)
        if args.session and cle in prises and prises[cle].get("session") != args.session:
            return prises, 3, "prise_pr : la PR %s est tenue par %s, pas par %s." % (cle, tenante(prises[cle]), args.session)
        prises.pop(cle, None)
        return prises, 0, "PR %s lâchée" % cle

    _, code, message = livre.changer(geste, cle_de(args.pr, args.dossier, {}))
    print(message, file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
