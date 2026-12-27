#!/usr/bin/env python3
"""Le contrôle du gardien avant la fusion (RM-844) : une « prête » dit ce qui a été essayé en vrai et nomme ses tests.

  python3 controle_prete.py DEPOT --pr N [--repo owner/nom] [--renvoyer] [--json]
  python3 controle_prete.py DEPOT --rapport FICHIER|- [--tete REF] [--base REF] [--json]

Deux choses sont vérifiées : la puce « Essayé en vrai » du bloc `**Compte rendu**` (mêmes cas que `triedGap` du
panneau, tests/essai-cas.ts), quand le diff change du code hors tests ; et chaque test nommé par la carte d'impact,
présent dans le repli « Tests lancés » ou couvert par un contrôle du projet cité dans le compte rendu.

`--pr` lit la PR et ses commentaires par REST (`gh api` : GraphQL est refusé dans une VM cloud) et calcule la carte
dans une copie détachée temporaire de sa tête, retirée ensuite. Rien du contenu de la PR n'est exécuté : la carte
lit des fichiers, les crochets git sont coupés. `--renvoyer` poste le commentaire de renvoi ; lui seul écrit.
`--rapport` contrôle un texte local contre la branche courante, avant de dire « prête », sans GitHub.

Une PR qui touche les permissions des sessions, ou un fichier que le projet déclare à haut risque (`risque.fichiers` de
`.claude/roadmap.json`), se fusionne par la personne : code 3, une fois complète. La liste se lit sur la base, jamais
dans la PR, et dans chaque projet du Mac dont `depot` nomme ce dépôt (RM-886) : les listes s'ajoutent.

Codes : 0 rien ne manque ; 1 à renvoyer à sa session ; 2 PR, dépôt ou carte illisibles ; 3 à fusionner par la personne.

Python 3.9 et plus, bibliothèque standard seulement.
"""
import argparse
import contextlib
import fnmatch
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "impact", "scripts")]
import annuaire  # noqa: E402
import impact  # noqa: E402
import prise_pr  # noqa: E402
import suite_cloud  # noqa: E402
import suivi_cloud  # noqa: E402

TITRE_BLOC = re.compile(r"^(?:#{1,4}\s+)?\*{0,2}compte rendu\*{0,2}\s*:?$", re.I)
PUCE = re.compile(r"^[-*•]\s+\*\*([^*\n]+?)\s*:?\s*\*\*\s*:?\s*(.*)$")
SOUS_PUCE = re.compile(r"^[-*•]\s+(.*)$")
ETAT = re.compile(r"\b(?:vue?s? en vrai|testee?s?|pas prouvee?s?)\b")
VU = re.compile(r"\bvue?s? en vrai\b")
MOTS_VIDES = {"", "rien", "aucun", "aucune", "neant", "non", "sans code"}
TETE_DITE = re.compile(r"\btête\s+`?([0-9a-f]{7,40})\b")
REPLI = re.compile(r"<details[^>]*>\s*<summary[^>]*>(.*?)</summary>(.*?)(?:</details>|\Z)", re.I | re.S)
PAS_LANCE = re.compile(r"^pas lanc[ée]e?s?\s*:?\s*(.*?)\s*(?:\((.*)\))?\s*\.?$", re.I)
AU_PLUS = 20  # sans repli, au-delà, le compte seul ; avec un repli, chaque test absent se nomme
ESSAIS = 4  # d'un fetch dont la référence est verrouillée, à une seconde d'intervalle
FORME_DU_REPLI = ("```\n<details><summary>Tests lancés</summary>\n\n<chaque fichier de test lancé, par son nom>\n"
                  "pas lancé : <fichier> (<raison>)\n\n</details>\n```")
PHRASES_ESSAI = {"absente": "manque", "vide": "est vide", "sans-reponse": "ne répond pas à chaque critère"}


class Illisible(Exception):
    """La PR, le dépôt ou la carte ne se lisent pas : aucun verdict."""


# ---------------------------------------------------------------- analyse (pure)


def nu(texte):
    """Sans accents ni casse."""
    return "".join(c for c in unicodedata.normalize("NFD", texte) if not unicodedata.combining(c)).lower()


def bloc_compte_rendu(texte):
    """(puces `{"nom", "texte", "sous"}`, lignes brutes) du bloc `**Compte rendu**`, ou ([], [])."""
    lignes = (texte or "").splitlines()
    debut = next((i for i, l in enumerate(lignes) if TITRE_BLOC.match(l.strip())), None)
    puces, brutes = [], []
    if debut is None:
        return puces, brutes
    for i in range(debut + 1, len(lignes)):
        brute, ligne = lignes[i], lignes[i].strip()
        retrait = brute[:1].isspace()
        if not ligne:
            suite = next((l.strip() for l in lignes[i + 1:] if l.strip()), "")
            if puces and not PUCE.match(suite):
                break
            continue
        puce = None if retrait else PUCE.match(ligne)
        sous = SOUS_PUCE.match(ligne)
        if puce:
            puces.append({"nom": puce.group(1).strip(), "texte": puce.group(2).strip(), "sous": []})
        elif puces and sous:
            puces[-1]["sous"].append(sous.group(1).strip())
        elif puces and retrait and not ligne.startswith(("#", ">", "|")):
            if puces[-1]["sous"]:
                puces[-1]["sous"][-1] += " " + ligne
            else:
                puces[-1]["texte"] = (puces[-1]["texte"] + " " + ligne).strip()
        else:
            break
        brutes.append(brute)
    return puces, brutes


def manque_essai(rapport):
    """« absente », « vide », « sans-reponse » ou None : ce qui manque à la puce « Essayé en vrai »."""
    puce = next((p for p in bloc_compte_rendu(rapport)[0] if nu(p["nom"]) == "essaye en vrai"), None)
    if puce is None:
        return "absente"
    sous = [nu(s) for s in puce["sous"]]
    vide = nu(puce["texte"]).strip(" .!*_«»\"'") in MOTS_VIDES
    if sous:
        if not all(ETAT.search(s) for s in sous):
            return "sans-reponse"
        return "vide" if vide and not any(VU.search(s) for s in sous) else None
    if ETAT.search(nu(puce["texte"])):
        return None
    return "vide" if vide else "sans-reponse"


def replis(texte):
    """Le contenu des blocs `<details>` titrés « Tests lancés »."""
    return [m.group(2) for m in REPLI.finditer(texte or "") if "tests lances" in nu(m.group(1))]


def noms(texte):
    """Les noms de fichiers d'une ligne, coupée aux virgules et aux espaces."""
    bruts = (n.replace("`", "").rstrip(".;:") for n in re.split(r"[,\s]+", texte))
    return [n[2:] if n.startswith("./") else n for n in bruts if re.search(r"\w", n)]


def noms_du_repli(rapport):
    """([noms lancés], [(nom, raison) dits pas lancés]) ; « pas lancé » sans raison ne donne rien."""
    lances, pas = [], []
    for ligne in "\n".join(replis(rapport)).splitlines():
        ligne = re.sub(r"^\s*(?:[-*•+]|\d+\.)\s+", "", ligne).strip()
        m = PAS_LANCE.match(ligne.replace("`", "").replace("**", ""))
        if not m:
            lances += noms(ligne)
        elif m.group(2):
            pas += [(n, m.group(2).strip()) for n in noms(m.group(1))]
    return lances, pas


def couvre(nom, test):
    if "*" in nom:
        return fnmatch.fnmatchcase(test, nom)
    if nom.endswith("/"):
        return test.startswith(nom)
    return test == nom or test.endswith("/" + nom)


def couverture(donnes, tests):
    """({test: nom qui le couvre}, tests dont le nom nu est partagé par plusieurs)."""
    couverts, ambigus = {}, set()
    for nom in donnes:
        touches = [t for t in tests if couvre(nom, t)]
        if "/" not in nom and "*" not in nom and len(touches) > 1:
            ambigus.update(touches)
        else:
            couverts.update({t: nom for t in touches})
    return couverts, ambigus - set(couverts)


def par_les_controles(rapport, controles, tests):
    """Les tests qu'un contrôle du projet, cité dans le bloc du compte rendu, lance déjà."""
    lignes = [l for l in bloc_compte_rendu(rapport)[1] if "pas lance" not in nu(l)]
    couverts = set()
    for c in controles:
        commande = c["command"]
        court = commande[len("python3 "):] if commande.startswith("python3 ") else commande
        if not c.get("tests") or not any(court in l for l in lignes):
            continue
        oui = [m for m in c["tests"] if not m.startswith("!")]
        non = [m[1:] for m in c["tests"] if m.startswith("!")]
        couverts.update(t for t in tests if any(fnmatch.fnmatchcase(t, m) for m in oui)
                        and not any(fnmatch.fnmatchcase(t, m) for m in non))
    return couverts


def tests_de(carte):
    nommes = {t for cle in ("files", "symbols", "hooks") for e in carte.get(cle, []) for t in e["tests"]}
    return sorted(nommes | {e["test"] for e in carte.get("texts", [])})


def controler(rapport, carte, fichiers):
    """Le verdict : `{"code", "essai", "repli", "manquants", "ambigus", "dits", "couverts"}`."""
    code = any(impact.is_code(f) and not impact.is_test(f) for f in fichiers)
    tests = tests_de(carte)
    lances, pas = noms_du_repli(rapport)
    couverts, ambigus = couverture(lances, tests)
    couverts = set(couverts) | par_les_controles(rapport, carte.get("controls", []), tests)
    raisons = dict(pas)
    dits = {t: raisons[nom] for t, nom in couverture(raisons, tests)[0].items() if t not in couverts}
    ambigus -= couverts | set(dits)
    return {"code": code, "essai": manque_essai(rapport) if code else None, "repli": bool(lances or pas),
            "manquants": [t for t in tests if t not in couverts and t not in dits and t not in ambigus],
            "ambigus": sorted(ambigus), "dits": [{"test": t, "raison": dits[t]} for t in sorted(dits)],
            "couverts": sorted(couverts)}


def fichiers_de(depot, avant, sha):
    """Les fichiers que change `avant...sha`, un renommage comptant pour ses deux noms (`changed_files` ne dit que le
    neuf) et chaque nom tel quel (sans `-z`, git met un nom accentué entre guillemets)."""
    return impact.split_z(impact.run_git(depot, "-c", "core.hooksPath=%s" % os.devnull, "diff", "--no-renames",
                                         "--name-only", "-z", "%s...%s" % (avant, sha)))


def a_la_personne(fichiers, motifs):
    """`{"pourquoi", "fichiers"}` quand la fusion revient à la personne, sinon None : le diff entier, là où le panneau
    ne lit que les 100 premiers fichiers de la PR."""
    pourquoi = prise_pr.revient_a_la_personne({"files": [{"path": f} for f in fichiers]}, motifs)
    vus = [f for f in fichiers if prise_pr.fichier_de_permissions(f) or prise_pr.a_risque(f, motifs)]
    return {"pourquoi": pourquoi, "fichiers": sorted(vus)} if pourquoi else None


def a_renvoyer(r, sans_compte_rendu):
    return bool(sans_compte_rendu or r["essai"] or r["manquants"] or r["ambigus"])


def commentaire(r, sans_compte_rendu):
    """Le commentaire de renvoi, fini par la marque du gardien."""
    sortie = ["Renvoyée à sa session : %s." % (
        "pas de compte rendu « prête » sur la PR" if sans_compte_rendu
        else "il manque de quoi prouver la « prête » avant la fusion")]
    if r["essai"]:
        sortie += ["", "La puce « Essayé en vrai » du compte rendu %s. Elle dit ce que tu as lancé et vu, ou pourquoi "
                       "tu n'as pas pu, puis une sous-puce par critère : vu en vrai, testé ou pas prouvé, avec sa "
                       "preuve." % PHRASES_ESSAI[r["essai"]]]
    absents = ["- `%s`" % t for t in r["manquants"]]
    if absents and r["repli"]:
        sortie += ["", "Tests nommés par la carte d'impact, absents du repli « Tests lancés » :"] + absents
    elif absents:
        s = "s" if len(absents) > 1 else ""
        sortie += ["", "Le repli « Tests lancés » manque, et la carte d'impact nomme %d test%s. Sa forme :"
                   % (len(absents), s), "", FORME_DU_REPLI] + (absents if len(absents) <= AU_PLUS else [])
    if r["ambigus"]:
        sortie += ["", "Nom partagé par plusieurs tests, écris-le avec son dossier :"]
        sortie += ["- `%s`" % t for t in r["ambigus"]]
    if r["manquants"] or r["ambigus"]:
        sortie += ["", "Lance-les, puis redis « prête » avec le repli « Tests lancés »."]
    else:
        sortie += ["", "Complète le compte rendu, puis redis « prête »."]
    return "\n".join(sortie) + "\n\n" + suivi_cloud.MARQUE_GARDIEN


# ---------------------------------------------------------------- entrées-sorties


def git(depot, *args):
    return impact.run_git(depot, "-c", "core.hooksPath=%s" % os.devnull, *args).strip()


def ramener(depot, ref):
    """`git fetch origin <ref>`, repris quand une autre session du même dépôt tient le verrou de la référence."""
    for essai in range(1, ESSAIS + 1):
        try:
            return git(depot, "fetch", "-q", "origin", ref)
        except impact.GitError as e:
            if essai == ESSAIS or ".lock" not in str(e) and "cannot lock ref" not in str(e):
                raise
            time.sleep(1)


def motifs_du_projet(depot, base, repo):
    """(motifs, où une liste a été trouvée : "base" ou le dossier d'un projet). RM-886 : la configuration d'un projet
    peut vivre hors du dépôt de son code, dans un dossier du Mac dont `depot` nomme `repo`."""
    try:
        motifs = prise_pr.motifs_de(json.loads(git(depot, "show", base + ":" + prise_pr.REGLAGES)))
    except (ValueError, impact.GitError):
        motifs = []
    sources, vus = ["base"] if motifs else [], set()
    for dossier in [p["dossier"] for p in annuaire.projets()] + annuaire.branches(depot):
        reel = os.path.realpath(dossier)
        if reel in vus:
            continue
        vus.add(reel)
        if (suivi_cloud.depot_github(dossier) or "").lower() != repo.lower():
            continue
        siens = prise_pr.motifs_a_risque(dossier)
        if siens:
            motifs, sources = motifs + siens, sources + [dossier]
    return motifs, sources


def carte_de(depot, base, tete=None):
    """(carte, fichiers changés) de la copie de travail contre `base`, ou de `tete` contre `base` dans une copie
    détachée temporaire, retirée même après une erreur. Les tests supprimés ne se réclament pas."""
    temporaire = tempfile.mkdtemp(prefix="controle-prete-") if tete else None
    dossier = depot
    try:
        if tete:
            dossier = os.path.join(temporaire, "copie")
            git(depot, "worktree", "add", "-q", "--detach", dossier, tete)
        dossier_git = git(dossier, "rev-parse", "--show-toplevel")
        fichiers = impact.changed_files(dossier_git, base)
        if not fichiers:
            raise Illisible("le diff est vide : rien à contrôler")
        carte = impact.impact(dossier_git, base)
        existe = {t for t in tests_de(carte) if os.path.isfile(os.path.join(dossier_git, t))}
        for cle in ("files", "symbols", "hooks"):
            for e in carte[cle]:
                e["tests"] = [t for t in e["tests"] if t in existe]
        carte["texts"] = [e for e in carte["texts"] if e["test"] in existe]
        return carte, fichiers
    except Illisible:
        raise
    except Exception as e:  # la carte lit le contenu d'une PR : toute panne vaut « illisible »
        raise Illisible("carte d'impact illisible : %s" % e)
    finally:
        if temporaire:
            if os.path.isdir(dossier) and dossier != depot:
                subprocess.run(["git", "-C", depot, "worktree", "remove", "--force", dossier], capture_output=True)
            shutil.rmtree(temporaire, ignore_errors=True)


def gh_json(depot, adresse, run):
    try:
        return json.loads(run(["gh", "api", adresse], depot))
    except (OSError, subprocess.SubprocessError, ValueError) as e:
        raise Illisible("GitHub illisible (%s) : %s" % (adresse, e))


def lire_pr(depot, repo, numero, run):
    """(PR, comptes rendus de la session : `suivi_cloud._comptes_rendus`)."""
    pr = gh_json(depot, "repos/%s/pulls/%d" % (repo, numero), run)
    commentaires, page, lus = [], 1, 100
    while lus == 100:
        lot = gh_json(depot, "repos/%s/issues/%d/comments?per_page=100&page=%d" % (repo, numero, page), run)
        if not isinstance(lot, list):
            raise Illisible("commentaires de la PR %d illisibles" % numero)
        commentaires += lot
        lus, page = len(lot), page + 1
    try:
        vue = {"author": pr["user"], "comments": [{"body": c["body"], "author": c["user"]} for c in commentaires]}
        return pr, suivi_cloud._comptes_rendus(vue)
    except (KeyError, TypeError):
        raise Illisible("PR %d illisible" % numero)


def rapport_de(comptes, sha):
    """Le dernier compte rendu « prête » avec le repli le plus récent de la session, ou None. Un « prête » sans bloc
    laisse parler le dernier qui en a un, si la tête qu'il nomme est encore celle de la PR (`sha`)."""
    pretes = [c["body"] for c in reversed(comptes) if suivi_cloud.mot_du_compte_rendu(c["body"]) == "prête"]
    if not pretes:
        return None
    entier = next((p for p in pretes if bloc_compte_rendu(p)[0]), "")
    a_jour = any(sha.startswith(t) for t in TETE_DITE.findall(entier))
    prete = entier if a_jour else pretes[0]
    repli = next((c["body"] for c in reversed(comptes) if replis(c["body"])), "")
    return "%s\n\n%s" % (REPLI.sub("", prete),
                         "\n".join("<details><summary>Tests lancés</summary>\n%s\n</details>" % r
                                   for r in replis(repli)))


def controle_de_pr(depot, repo, numero, run):
    """(verdict, sans compte rendu) de la PR."""
    pr, comptes = lire_pr(depot, repo, numero, run)
    try:
        tete, sha, base = pr["head"]["ref"], pr["head"]["sha"], pr["base"]["ref"]
        fusion = pr.get("merge_commit_sha") if pr.get("merged") else None
        if not re.match(r"[0-9a-f]{40}\Z", sha) or tete.startswith("-") or base.startswith("-"):
            raise Illisible("tête ou base de la PR %d douteuse" % numero)
    except (KeyError, TypeError, AttributeError):
        raise Illisible("PR %d illisible" % numero)
    try:
        ramener(depot, base)
        try:
            ramener(depot, tete)
        except impact.GitError:
            if not fusion:
                raise
            # Fusionnée, sa branche est partie. La tête est arrivée avec la base, sauf en squash ou en rebase.
            with contextlib.suppress(impact.GitError):
                ramener(depot, "refs/pull/%d/head" % numero)
        # Fusionnée, la base porte déjà la tête : on compare à la base d'avant la fusion.
        avant = fusion + "^1" if fusion else "origin/" + base
        contre = git(depot, "merge-base", avant, sha)
    except impact.GitError as e:
        raise Illisible("dépôt illisible pour la PR %d : %s" % (numero, e))
    carte, fichiers = carte_de(depot, contre, sha)
    rapport = rapport_de(comptes, sha)
    try:
        motifs, listes = motifs_du_projet(depot, avant, repo)
        personne = a_la_personne(fichiers_de(depot, avant, sha), motifs)
    except impact.GitError as e:
        raise Illisible("dépôt illisible pour la PR %d : %s" % (numero, e))
    r = dict(controler(rapport or "", carte, fichiers), personne=personne, repo=repo, listes=listes)
    if personne:
        r["option"] = prise_pr.option_de_fusion(repo, run, depot)
    return r, rapport is None


def controle_local(depot, chemin, tete, base):
    try:
        if chemin == "-":
            rapport = sys.stdin.read()
        else:
            with open(chemin, encoding="utf-8") as f:
                rapport = f.read()
        base = base or git(depot, "merge-base", "origin/main", tete or "HEAD")
    except (OSError, ValueError, impact.GitError) as e:
        raise Illisible("rapport ou base illisible : %s" % e)
    return controler(rapport, *carte_de(depot, base, tete)), False


def pour_la_personne(r, pr):
    p = r["personne"]
    noms = ", ".join("`%s`" % f for f in p["fichiers"][:5]) + (
        " et %d autres" % (len(p["fichiers"]) - 5) if len(p["fichiers"]) > 5 else "")
    return "À la personne, ni à Maestro ni au gardien : la PR touche %s (%s). Donne-lui `gh pr merge %d -R %s %s`." % (
        noms, "les permissions des sessions" if p["pourquoi"] == "permissions"
        else "déclaré à haut risque par le projet", pr, r["repo"], r["option"])


def verdict(r, sans, pr):
    """La sortie terminal."""
    s = "s" if len(r["couverts"]) > 1 else ""
    sortie = ["%s : %d test%s couvert%s." % ("PR %d" % pr if pr else "Rapport", len(r["couverts"]), s, s)]
    if r["dits"]:
        sortie += ["Dits pas lancés, à toi de juger :"] + ["- %(test)s (%(raison)s)" % d for d in r["dits"]]
    fin = commentaire(r, sans) if a_renvoyer(r, sans) else "Côté essai et tests, rien ne manque."
    if r.get("personne") and not a_renvoyer(r, sans):
        fin += "\n" + pour_la_personne(r, pr)
    if r.get("listes") == [] and not a_renvoyer(r, sans):
        fin += ("\nAucune liste de fichiers à haut risque trouvée pour %s, ni dans le dépôt ni dans un projet dont "
                "`depot` le nomme." % r["repo"])
    return "\n".join(sortie + [fin])


def poster(depot, repo, numero, texte, run):
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".md", delete=False) as f:
        f.write(texte)
    try:
        run(["gh", "api", "repos/%s/issues/%d/comments" % (repo, numero), "-F", "body=@" + f.name], depot)
    except (OSError, subprocess.SubprocessError) as e:
        raise Illisible("renvoi pas posté : %s\n%s" % (e, texte))
    finally:
        os.remove(f.name)


def main(argv=None, run=None):
    p = argparse.ArgumentParser(prog="controle_prete", description="Le contrôle du gardien avant la fusion (RM-844).")
    p.add_argument("depot")
    quoi = p.add_mutually_exclusive_group(required=True)
    quoi.add_argument("--pr", type=int)
    quoi.add_argument("--rapport", metavar="FICHIER|-")
    p.add_argument("--repo", help="owner/nom (défaut : `depot` du projet, sinon origin)")
    p.add_argument("--tete", help="avec --rapport : la réf à contrôler (défaut : la copie de travail)")
    p.add_argument("--base", help="avec --rapport : la base du diff (défaut : merge-base avec origin/main)")
    p.add_argument("--renvoyer", action="store_true", help="poste le commentaire de renvoi sur la PR")
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    if a.renvoyer and a.pr is None:
        p.error("--renvoyer demande --pr")
    run = run or suivi_cloud.run_gh
    depot = os.path.abspath(a.depot)
    try:
        if not os.path.isdir(depot):
            raise Illisible("dépôt introuvable : %s" % depot)
        if a.pr is None:
            r, sans = controle_local(depot, a.rapport, a.tete, a.base)
        else:
            repo = a.repo or suite_cloud.depot_github(depot)
            if not repo or not suivi_cloud.DEPOT_GITHUB.match(repo):
                raise Illisible("dépôt GitHub introuvable : passe --repo owner/nom")
            r, sans = controle_de_pr(depot, repo, a.pr, run)
        if a.renvoyer and a_renvoyer(r, sans):
            poster(depot, repo, a.pr, commentaire(r, sans), run)
    except Illisible as e:
        print("controle_prete : %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(dict(r, sans_compte_rendu=sans), ensure_ascii=False, indent=2) if a.json
          else verdict(r, sans, a.pr))
    return 1 if a_renvoyer(r, sans) else 3 if r.get("personne") else 0


if __name__ == "__main__":
    sys.exit(main())
