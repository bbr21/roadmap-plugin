#!/usr/bin/env python3
"""Qui tient la PR : la trace des prises entre Maestro, son gardien et un relecteur (#723).

Une PR prête n'est tenue que par une session, le gardien s'il est ouvert, sinon Maestro. Qui la tient s'écrit ici
avant de fusionner (le livreur de `livrer_serie.py` aussi, `par: "script"`, RM-881) ; le panneau lit ce fichier, refuse `gh pr merge N` à l'autre et réveille la tenante coupée.

  python3 prise_pr.py prendre DOSSIER --pr PR --id ID --par gardien|maestro|script [--reprendre]
  python3 prise_pr.py prendre DOSSIER --pr PR --id ID --par relecteur --session NOM
  python3 prise_pr.py etape DOSSIER --pr PR fusionnee|publiee
  python3 prise_pr.py lacher DOSSIER --pr PR [--session NOM]      (un relecteur ne lâche que la sienne)
  python3 prise_pr.py lire DOSSIER [--par gardien|maestro|script]

RM-898 : avec un origin où pousser, les prises y vivent, dans la branche sans fichier `prise/pr`, par le registre de
`scripts/prise.py` : chaque changement est un commit posé sur celui qu'on a lu, GitHub n'accepte que le premier, et rien ne
s'écrit dans `.git` (un bac à sable peut le fermer). Le fichier du panneau en est alors la copie, remise à jour à chaque
commande quand il peut s'écrire (`en_ligne` nomme les prises qu'il recopie ; une autre, d'avant RM-898, tient encore).
Sans origin, il fait foi.

Le fichier est `DOSSIER/.git/roadmap-prises-pr.json`, sinon `DOSSIER/.claude/roadmap-prises-pr.json` :
`{"prises": {"<N ou owner/repo#N>": {"id", "par", "depuis", "etape", "maj"}}}` (dates en UTC). `--reprendre` prend la PR de l'autre
(sa tenante est fermée, ou arrêtée depuis plus de 15 minutes, RM-857) et note `reprise: <ancienne tenante>`. Un fichier absent ou illisible vaut « aucune prise ».

RM-898 : une PR que le contrôle réserve à la personne (permissions, protections, haut risque) ne se prend pas, à aucun
rôle, `--reprendre` compris : `prendre` lit d'abord ses fichiers et les règles de sa base sur GitHub
(`controle_prete.reservee`). Une PR à relire (code 4 du contrôle) ou déjà fusionnée se prend. Rien de lisible : rien n'est pris.

`PR` : `N`, `owner/repo#N` ou l'adresse GitHub d'une PR (RM-443). Le dépôt principal (`depot` de
.claude/roadmap.json, sinon le remote origin) garde la clé `N`, un autre `owner/repo#N`, comparée sans la casse.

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
    if any(a_risque(c, regles["protections"]) for c in chemins):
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
    """Le fichier des prises : sous .git/ sinon sous .claude/, sinon None."""
    for sous in (".git", ".claude"):
        if os.path.isdir(os.path.join(dossier, sous)):
            return os.path.join(dossier, sous, FICHIER)
    return None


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
    """Les prises de PR d'un projet : celles de l'origin, recopiées dans le fichier du panneau, sinon le fichier (RM-898).
    Lève `prise.Injoignable` quand l'origin ne répond pas : rien n'a changé."""

    ESSAIS = 6

    def __init__(self, dossier):
        self.chemin = chemin_du(dossier)
        self.registre = prise.Registre(dossier) if os.path.exists(os.path.join(dossier, ".git")) else None
        self.distant = bool(self.registre and self.registre.distant)

    def _fichier(self):
        """(les prises du fichier, celles qui n'y sont pas une copie de l'origin)."""
        prises = lire_prises(self.chemin)
        try:
            with open(self.chemin, encoding="utf-8") as f:
                copiees = json.load(f).get("en_ligne")
        except (OSError, ValueError, AttributeError):
            copiees = None
        copiees = copiees if isinstance(copiees, list) else []
        return prises, {k: v for k, v in prises.items() if k not in copiees}

    def _lire(self):
        """(prises, tête du registre) à l'instant."""
        fichier, siennes = self._fichier()
        if not self.distant:
            return fichier, None
        tete = self.registre.lire(REGISTRE)
        lues = tete.get("prises") if tete else {}
        lues = {k: v for k, v in lues.items() if CLE.match(k) and isinstance(v, dict)} if isinstance(lues, dict) else {}
        connues = {k.lower() for k in lues}
        return dict({k: v for k, v in siennes.items() if k.lower() not in connues}, **lues), tete

    def _recopier(self, prises, en_ligne):
        """La copie du panneau ; un dossier fermé en écriture ne retient rien, l'origin fait foi."""
        if self.distant and self._fichier() == (prises, {k: v for k, v in prises.items() if k not in en_ligne}):
            return
        try:
            ecrire_prises(self.chemin, prises, en_ligne)
        except OSError:
            if not self.distant:
                raise

    def lire(self):
        prises, tete = self._lire()
        if self.distant:
            self._recopier(prises, [k for k in prises if k in (tete or {}).get("prises", {})])
        return prises

    def copie(self):
        """Le fichier seul, quand l'origin ne répond pas."""
        return lire_prises(self.chemin)

    def changer(self, geste):
        """`geste(prises)` rend (prises, code, message) ; un code l'arrête. Refait sur l'état neuf quand un autre a écrit
        entre-temps. Rend (prises, code, message)."""
        raison = ""
        for essai in range(self.ESSAIS):
            if essai:  # sinon des preneurs partis ensemble se gênent à chaque essai
                time.sleep(random.uniform(0, 0.2 * essai))
            prises, tete = self._lire()
            avant = json.dumps(prises, sort_keys=True)
            prises, code, message = geste(prises)
            if code:
                return prises, code, message
            change = json.dumps(prises, sort_keys=True) != avant
            if not self.distant and not change:
                return prises, 0, message
            if self.distant and (change or self._fichier()[1]):
                _, raison = self.registre.poser(REGISTRE, {"etat": "registre", "prises": prises}, tete)
                if raison is not None:
                    continue
            self._recopier(prises, prises if self.distant else ())
            return prises, 0, message
        raise prise.Injoignable(raison)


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
            livre.changer(tombe)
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

    _, code, message = livre.changer(geste)
    print(message, file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
