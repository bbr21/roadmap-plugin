#!/usr/bin/env python3
"""La copie unique où le gardien teste les PR, et le retrait sans perte d'une copie git (#746).

  python3 copie_gardien.py preparer <dossier principal> --pr N [--ref <ref distante>]
      met la copie `Gardien-<projet>`, posée à côté du dossier principal, sur la tête de la PR N (refs/pull/N/head
      d'origin, ou --ref) ; la crée au premier appel, la reprend ensuite. Refuse (code 3) une copie au travail non
      commité. Un commit de la copie qu'aucune branche ne porte est d'abord sauvé dans `sauvegarde/<copie>-<date>`.
  python3 copie_gardien.py retirer <copie>
      sauve ses commits orphelins dans `sauvegarde/<copie>-<date>`, puis `git worktree remove` sans --force, qui
      refuse (code 3) s'il reste du travail non commité ou un fichier non suivi : rien ne se perd.

Le 2026-12-09, quinze copies `Gardien-<PR>` de 3 à 4 Go chacune, une par PR testée par le gardien d'adBricks,
avaient fait tomber le disque du Mac à 5 Go libres. Une seule copie, remise sur la tête de chaque PR l'une après
l'autre (le gardien fusionne une branche à la fois), garde ses dépendances installées d'un test à l'autre.

Codes : 0 fait, 2 appel invalide, 3 refusé pour ne rien perdre. Python 3.9 et plus, bibliothèque standard seulement.
"""
import argparse
import os
import subprocess
import sys
import time


ETAT_POSE = "refs/gardien/livraison"


def git(dossier, *args):
    return subprocess.run(["git", "-C", dossier, *args], capture_output=True, text=True)


def copie_du_gardien(principal):
    """Le chemin de la copie unique du gardien : `Gardien-<nom du dossier principal>`, à côté de lui."""
    principal = os.path.realpath(principal)
    return os.path.join(os.path.dirname(principal), "Gardien-" + os.path.basename(principal))


def principal_de(copie):
    """Le dossier principal du dépôt dont `copie` est une copie git ; None hors d'un dépôt."""
    r = git(copie, "rev-parse", "--path-format=absolute", "--git-common-dir")
    if r.returncode:
        return None
    return os.path.dirname(r.stdout.strip())


def non_commite(copie):
    """Le travail non commité de la copie (fichiers modifiés ou non suivis), tel que `git status` le liste."""
    return git(copie, "status", "--porcelain").stdout.strip()


def sauver_orphelins(copie):
    """Pose `sauvegarde/<copie>-<date>` sur la tête de la copie quand aucune branche ni étiquette ne la porte
    (un commit fait dans une copie détachée ; la tête d'une PR testée est portée par `refs/gardien/pr-N`). Rend le nom de la branche, ou None s'il n'y avait rien à sauver."""
    tete = git(copie, "rev-parse", "HEAD").stdout.strip()
    if not tete:
        return None
    porteurs = git(copie, "for-each-ref", "--contains", tete, "--format=%(refname)",
                   "refs/heads", "refs/remotes", "refs/tags", "refs/gardien").stdout.split()
    if porteurs:
        return None
    nom = "sauvegarde/%s-%s" % (os.path.basename(os.path.realpath(copie)), time.strftime("%Y-%m-%d-%H%M%S"))
    r = git(copie, "branch", nom, tete)
    if r.returncode:
        raise RuntimeError(r.stderr.strip())
    return nom


class Refus(Exception):
    """La copie n'a pas changé : son texte dit pourquoi."""


def _detacher(principal, commit):
    """Met la copie, créée au besoin, sur `commit` ; rend (copie, branche de ses commits orphelins sauvés ou None)."""
    copie, sauvee = copie_du_gardien(principal), None
    if os.path.isdir(copie):
        reste = non_commite(copie)
        if reste:
            raise Refus("Refusé : la copie %s a du travail non commité ; rien n'a changé.\n%s" % (copie, reste))
        sauvee = sauver_orphelins(copie)
        r = git(copie, "checkout", "-q", "--detach", commit)
    else:
        git(principal, "worktree", "prune")
        r = git(principal, "worktree", "add", "-q", "--detach", copie, commit)
    if r.returncode:
        raise Refus("Échec : %s" % r.stderr.strip())
    return copie, sauvee


def poser(principal, commit):
    """`_detacher` pour un commit que rien ne porte, l'état fusionné que contrôle le livreur (RM-894) : `ETAT_POSE` le
    porte ensuite, pour qu'il ne soit pas pris pour un commit orphelin à sauver."""
    principal = os.path.realpath(principal)
    rendu = _detacher(principal, commit)
    r = git(principal, "update-ref", ETAT_POSE, commit)
    if r.returncode:
        raise Refus("Échec : %s" % r.stderr.strip())
    return rendu


def preparer(principal, pr, ref=None):
    principal = os.path.realpath(principal)
    ref = ref or "refs/pull/%d/head" % pr
    locale = "refs/gardien/pr-%d" % pr
    r = git(principal, "fetch", "-q", "origin", "+%s:%s" % (ref, locale))
    if r.returncode:
        print("La PR %d est introuvable sur origin (%s) : %s" % (pr, ref, r.stderr.strip()), file=sys.stderr)
        return 3
    tete = git(principal, "rev-parse", locale).stdout.strip()
    try:
        copie, sauvee = _detacher(principal, tete)
    except Refus as e:
        print(e, file=sys.stderr)
        return 3
    print("Copie du gardien : %s, sur la tête de la PR %d (%s)." % (copie, pr, tete[:9]))
    if sauvee:
        print("Commits orphelins de la PR précédente sauvés dans %s." % sauvee)
    return 0


def retirer(copie):
    copie = os.path.realpath(copie)
    principal = principal_de(copie)
    if not principal:
        print("%s n'est pas une copie git." % copie, file=sys.stderr)
        return 2
    if os.path.realpath(principal) == copie:
        print("%s est le dossier principal : il ne se retire pas." % copie, file=sys.stderr)
        return 2
    reste = non_commite(copie)
    if reste:
        print("Refusé : %s a du travail non commité ; rien n'a été retiré.\n%s" % (copie, reste), file=sys.stderr)
        return 3
    sauvee = sauver_orphelins(copie)
    r = git(principal, "worktree", "remove", copie)
    if r.returncode:
        print("Refusé par git : %s" % r.stderr.strip(), file=sys.stderr)
        return 3
    print("Retirée : %s.%s" % (copie, " Ses commits orphelins sont dans %s." % sauvee if sauvee else ""))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description="La copie unique du gardien et le retrait sans perte (#746).")
    sous = p.add_subparsers(dest="cmd", required=True)
    a = sous.add_parser("preparer")
    a.add_argument("principal")
    a.add_argument("--pr", type=int, required=True)
    a.add_argument("--ref")
    b = sous.add_parser("retirer")
    b.add_argument("copie")
    try:
        x = p.parse_args(argv)
    except SystemExit:
        return 2
    if x.cmd == "preparer":
        return preparer(x.principal, x.pr, x.ref)
    return retirer(x.copie)


if __name__ == "__main__":
    sys.exit(main())
