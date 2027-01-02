#!/usr/bin/env python3
"""La prise d'une ligne de roadmap, la même pour tous (#458, RM-896) : une session du Mac pour elle-même, Maestro pour la
session cloud que la personne vient de démarrer (au message de l'app « The user started your suggested background task
"<titre>" in a separate cloud session », jamais avant : une ligne prise d'avance bloque le ▶ du panneau).

  python3 prendre_cloud.py DEPOT ID|TITRE BRANCHE [--mac [--session S]] [--reprendre PRISE]
  python3 prendre_cloud.py DEPOT ID|TITRE --mission
  python3 prendre_cloud.py DEPOT ID|TITRE --etat
  python3 prendre_cloud.py DEPOT ID|TITRE --liberer [PRISE] [--session S]

La prise s'obtient d'abord (`scripts/prise.py` : une branche `prise/<task>` d'origin, que GitHub n'accorde qu'au premier),
la ligne s'écrit ensuite. Un autre la tient : rien ne s'écrit, et le refus dit qui, où et depuis quand. `--mac` : la
session du Mac prend pour elle-même, sans `lieu:cloud`, à son identifiant (`--session`, sinon `CLAUDE_CODE_SESSION_ID`).
En cloud, cet identifiant est celui du lancement (`par`) : le panneau et Maestro de la même session prennent deux fois sans
rien changer. La même branche ne suffit pas : sans cette preuve, le refus donne la commande `--reprendre` à lancer.
`--etat` : qui tient la task, et si du travail existe. Après une panne, `--reprendre` garde la branche, `--liberer` rend la
task (refusé si du travail existe) ; les deux citent la prise que montre `--etat`.

Une mission (projet sans code, #476) se prend de même au départ, sans branche : `qui:mission | lieu:cloud`, comme
`takeMissionLine` du panneau (#510).

ID est le numéro de la tâche (« 458 », « #458 ») ou le titre de la carte, que redit le message de l'app
(« ☁️ #458 · Ligne prise au départ ») ; BRANCHE est celle que nomme le brief de la carte (`brief_cloud.py
--branche`). La ligne est celle du panneau (`takeCloudLine` de hooks/parse.ts) : `qui:` et `branche:` à la branche,
`lieu:cloud`, `ouvert:` (aujourd'hui) et `après:-` s'ils manquent, et elle monte au bas de « En cours ». Une ligne
close, absente, tenue par une autre branche ou par le `qui:` d'une session est refusée ; un nom de personne (`qui:BBR`)
reste prenable ; déjà prise en cloud par cette branche, rien ne change ; tenue par elle sans `lieu:cloud` (task arrêtée,
RM-443), la branche reste et le lieu s'ajoute.

Écrit DEPOT/roadmap/ROADMAP.md (ou DEPOT/ROADMAP.md) sous le verrou de la porte (RM-897), puis donne la commande
`tasks.py commit … --pousser` qui committe la seule ligne de la task et la pousse par la porte. Code de retour : 0 c'est fait, 2 (message sur stderr) un refus ou une roadmap introuvable, 3 GitHub n'a pas
répondu et rien n'est pris.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import datetime
import os
import re
import shlex
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numeros  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "scripts"))
import porte  # noqa: E402
import prise  # noqa: E402

TASKS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tasks", "scripts",
                                      "tasks.py"))
MISSION = "mission"  # le qui: d'une mission (MISSION_QUI du panneau)


class ErreurPrise(Exception):
    """La ligne ne se prend pas."""


def _champs(brut):
    i = brut.rfind("`[")
    fin = -2 if brut.endswith("]`") else len(brut)
    return i, [f.strip() for f in brut[i + 2:fin].split("|")]


def _champ(champs, cle):
    return next((f[len(cle):].strip() for f in champs if f.startswith(cle)), "")


def session_tient(qui):
    """Un `qui:` qui dit une branche, un titre de session ou une mission, pas un nom de personne (`heldBySession`)."""
    return bool(re.search(r"/|(?:#|\b[A-Z]{2,4}-)\d|^mission$", qui))


def _refuser_tenue(champs, ident, prefixe, branche=None):
    """ErreurPrise si une autre session que `branche` tient la ligne, par sa `branche:` ou par son seul `qui:` (RM-896)."""
    nom, qui = numeros.etiquette(ident, prefixe), _champ(champs, "qui:")
    tenue = _champ(champs, "branche:") or (qui if session_tient(qui) else "")
    if tenue == MISSION:
        raise ErreurPrise("%s est déjà partie en mission" % nom)
    if tenue and tenue != branche:
        raise ErreurPrise("%s est déjà tenue par %s" % (nom, tenue))


def _trouver(lignes, ident):
    motif = re.compile(r"\| id:(?:[A-Z]{2,4}-)?%s( |\|)" % re.escape(ident))
    for n, l in enumerate(lignes):
        if l.startswith("- [ ] ") and motif.search(l[l.rfind("`["):] + " "):
            return n
    return -1


def _deplacer(texte, ident, aujourdhui, revendiquer, prefixe=None):
    """Le déplacement commun des prises, comme `takeLine` du panneau : `revendiquer(champs)` rend les champs à poser
    (ou None : la ligne reste telle quelle) ou lève ErreurPrise ; les anciens `qui:` et `lieu:` partent, `ouvert:` et
    `après:-` s'ajoutent s'ils manquent, et la ligne monte au bas de « En cours »."""
    lignes = texte.split("\n")
    at = _trouver(lignes, ident)
    if at < 0:
        raise ErreurPrise("%s introuvable dans la roadmap" % numeros.etiquette(ident, prefixe))
    brut = lignes[at]
    coupe, champs = _champs(brut)
    poses = revendiquer(champs)
    if poses is None:
        return texte, brut
    gardes = [f for f in champs if not re.match(r"^(qui|lieu):", f)]
    if not any(f.startswith("ouvert:") for f in gardes):
        gardes.append("ouvert:%s" % aujourdhui)
    if not any(f.startswith("après:") for f in gardes):
        gardes.append("après:-")
    gardes += poses
    ligne = "%s`[%s]`" % (brut[:coupe], " | ".join(gardes))
    del lignes[at]
    tete = next((n for n, l in enumerate(lignes) if re.match(r"^## En cours\s*$", l)), -1)
    if tete < 0:
        lignes.insert(at, ligne)
        return "\n".join(lignes), ligne
    fin = tete + 1
    while fin < len(lignes) and not lignes[fin].startswith("## "):
        fin += 1
    dernier = fin - 1
    while dernier > tete and lignes[dernier].strip() == "":
        dernier -= 1
    lignes[dernier + 1:dernier + 1] = ["", ligne] if dernier == tete else [ligne]
    return "\n".join(lignes), ligne


def prendre(texte, ident, branche, aujourdhui, prefixe=None, mac=False):
    """(texte réécrit, ligne prise), comme `takeCloudLine` ; ErreurPrise sinon. Déjà prise au même lieu par cette
    branche : rien ne change ; tenue par elle ailleurs, la reprise d'une task arrêtée (RM-443). `mac` : sans `lieu:`."""
    lieu = [] if mac else ["lieu:cloud"]

    def revendiquer(champs):
        _refuser_tenue(champs, ident, prefixe, branche)
        if not _champ(champs, "branche:"):
            return ["qui:%s" % branche, "branche:%s" % branche] + lieu
        return None if ("lieu:cloud" in champs) != mac else ["qui:%s" % branche] + lieu
    return _deplacer(texte, ident, aujourdhui, revendiquer, prefixe)


def prendre_mission(texte, ident, aujourdhui, prefixe=None):
    """(texte réécrit, ligne prise) pour une mission (#476, #510), comme `takeMissionLine` : `qui:mission` et
    `lieu:cloud`, jamais de `branche:` ; une ligne tenue, déjà en mission, close ou absente est refusée."""
    def revendiquer(champs):
        _refuser_tenue(champs, ident, prefixe)
        return ["qui:%s" % MISSION, "lieu:cloud"]
    return _deplacer(texte, ident, aujourdhui, revendiquer, prefixe)


def rendre(texte, ident, prefixe=None):
    """(texte réécrit, ligne rendue, qui la tenait), comme `releaseCloudLine`, au Mac aussi : `qui:`, `branche:` et `lieu:`
    partent, la ligne passe en tête de « Prochain ». ErreurPrise si aucune session ne la tient."""
    lignes = texte.split("\n")
    tenue = tenue_a_la_ligne(texte, ident, prefixe)
    if not tenue:
        raise ErreurPrise("%s n'est tenue par personne" % numeros.etiquette(ident, prefixe))
    at = _trouver(lignes, ident)
    coupe, champs = _champs(lignes[at])
    ligne = "%s`[%s]`" % (lignes.pop(at)[:coupe], " | ".join(f for f in champs if not re.match(r"^(qui|branche|lieu):", f)))
    tete = next((n for n, l in enumerate(lignes) if re.match(r"^## Prochain\s*$", l)), -1)
    if tete >= 0:
        at = tete + 1
        while at < len(lignes) and not lignes[at].strip():
            at += 1
    lignes.insert(at, ligne)
    return "\n".join(lignes), ligne, tenue


def tenue_a_la_ligne(texte, ident, prefixe=None):
    """La branche (ou la session) que dit la ligne ouverte, "" si elle est libre ; ErreurPrise si elle est absente."""
    lignes = texte.split("\n")
    at = _trouver(lignes, ident)
    if at < 0:
        raise ErreurPrise("%s introuvable dans la roadmap" % numeros.etiquette(ident, prefixe))
    champs = _champs(lignes[at])[1]
    qui = _champ(champs, "qui:")
    return _champ(champs, "branche:") or (qui if session_tient(qui) else "")


def id_de(texte, prefixe=None):
    """Le numéro de tâche d'un « 458 », « #458 » ou d'un titre « ☁️ #458 · … » (signe du lieu, RM-858), « #458 (C) · … »,
    « #458 · … » (les anciennes formes) ou « Revlon #458 · … » ; None sans numéro ; `numeros.NumeroEtranger` pour le numéro d'un autre
    projet que `prefixe` (RM-829)."""
    t = texte.strip()
    m = re.fullmatch(r"#?(?:([A-Z]{2,4})-)?(\d+)", t)
    # #643 : un axe facultatif devant « #N · » (sans « # » ni « · », 40 signes au plus), comme `SESSION_PREFIX` du panneau.
    m = m or re.match(r"^(?:[\u2328\u2601]\ufe0f?\s*)?(?:[^#·\s][^#·\n]{0,39}?\s+)?(?=[#A-Z])#?(?:([A-Z]{2,4})-)?(\d+)\s*(?:\([CL]\)\s*)?·", t)
    if not m:
        return None
    numeros.refuser_etranger(m.group(1), m.group(2), prefixe)
    return m.group(2)


def nom_simple(branche):
    """Un nom de branche qui peut entrer tel quel dans une commande (jumelle d'`isPlainBranch`, RM-443)."""
    return bool(re.match(r"[A-Za-z0-9][A-Za-z0-9._/-]*\Z", branche)) and ".." not in branche


def branche_cloud(nom, ident):
    """La branche cloud d'une tâche, comme `cloudBranchOf` du panneau : `feat/` et le slug de son nom court
    (sinon de son libellé), 40 signes au plus, coupés à un tiret."""
    slug = "".join(c for c in unicodedata.normalize("NFD", nom) if not unicodedata.combining(c)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")
    coupe = slug if len(slug) <= 40 else re.sub(r"-[^-]*$", "", slug[:40])
    return "feat/%s" % (coupe or "tache-%s" % ident)


def chemin_roadmap(depot):
    for rel in ("roadmap/ROADMAP.md", "ROADMAP.md"):
        if os.path.isfile(os.path.join(depot, rel)):
            return rel
    raise ErreurPrise("roadmap introuvable dans %s" % depot)


def _lire(chemin):
    with open(chemin, encoding="utf-8") as f:
        return f.read()


def _ecrire(chemin, texte):
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(texte)


def _commandes(depot, ident, message):
    """La branche vient de la roadmap : tout s'échappe, la commande se lance telle quelle."""
    mots = ["python3", TASKS, "commit", depot, "--ids", ident, "-m", "roadmap: " + message, "--pousser"]
    return "Committe sa seule ligne et pousse-la :\n%s" % " ".join(shlex.quote(m) for m in mots)


def prendre_et_inscrire(depot, ident, qui, lieu, session=None, par=None, reprendre=None):
    """(la prise tenue, sa ligne, vrai si elle vient de s'écrire). La prise d'abord, la ligne ensuite, relue après la
    prise : elle a pu changer pendant l'échange avec GitHub. Une ligne qui ne s'écrit pas rend la prise. `qui` : la
    branche, ou « mission ». `prise.py prendre` passe par ici aussi (RM-911)."""
    jour, prefixe = datetime.date.today().isoformat(), numeros.prefixe_du_projet(depot)
    chemin = os.path.join(depot, chemin_roadmap(depot))

    def reecrire():
        texte = _lire(chemin)
        nouveau, ligne = (prendre_mission(texte, ident, jour, prefixe) if qui == MISSION
                          else prendre(texte, ident, qui, jour, prefixe, lieu == "mac"))
        return nouveau if nouveau != texte else None, ligne

    reg, tache = prise.Registre(depot), prise.nom_de(depot, ident)
    try:
        reecrire()
    except ErreurPrise as e:
        try:
            tenue = reg.lire(tache)
        except prise.Injoignable:
            tenue = None
        if tenue and tenue["etat"] == "tenue":
            raise ErreurPrise("%s\n%s" % (e, prise.tenue_par(tache, tenue)))
        raise
    tenue = prise.prendre(reg, tache, qui, lieu, session, reprendre, par)
    try:
        with porte.verrou(os.path.dirname(chemin)):
            nouveau, ligne = reecrire()
            if nouveau is not None:
                _ecrire(chemin, nouveau)
    except (ErreurPrise, OSError, porte.Refus) as e:
        if tenue.get("neuve") and not reprendre:
            prise.relacher(reg, tache, tenue)
        if isinstance(e, OSError):
            raise prise.Injoignable("la ligne ne s'écrit pas dans %s (%s)" % (chemin, e.strerror))
        raise
    return tenue, ligne, nouveau is not None


def dire_prise(depot, ident, qui, lieu, ligne, ecrite):
    nom, mac = numeros.etiquette(ident, numeros.prefixe_du_projet(depot)), lieu == "mac"
    if not ecrite:
        return "%s déjà prise %s par %s : rien à écrire.\n%s" % (nom, "au Mac" if mac else "en cloud", qui, ligne)
    take = "take %s (%s%s)" % (re.sub(r"^feat/", "", qui), nom, "" if mac else ", cloud")
    return "%s prise pour %s (lieu:%s) dans %s :\n%s\n\n%s" % (nom, qui, lieu, chemin_roadmap(depot), ligne,
                                                         _commandes(depot, ident, take))


def _prendre_en_vrai(a, ident):
    qui, lieu, ici = MISSION if a.mission else a.branche, "mac" if a.mac else "cloud", os.environ.get("CLAUDE_CODE_SESSION_ID")
    # En cloud, la session d'ici n'est pas celle qui travaille : elle n'est que le lancement.
    session, par = (a.session or ici, None) if a.mac else (None, ici)
    try:
        _, ligne, ecrite = prendre_et_inscrire(a.depot, ident, qui, lieu, session, par, a.reprendre)
    except prise.Refus as r:
        if not r.prise:
            raise
        raise prise.Refus("%s.\n%s" % (r, _reprise(a, ident, r.prise)))
    return dire_prise(a.depot, ident, qui, lieu, ligne, ecrite)


def _reprise(a, ident, vu):
    """La commande entière, à copier : la branche et la session viennent d'ailleurs, tout s'échappe."""
    mots = ["python3", os.path.abspath(__file__), a.depot, ident]
    mots += ["--mission"] if a.mission else [a.branche]
    mots += ["--mac"] if a.mac else []
    mots += ["--session", a.session] if a.session else []
    return " ".join(shlex.quote(m) for m in mots + ["--reprendre", vu])


def _dire_etat(a, ident, prefixe, chemin):
    reg, tache = prise.Registre(a.depot), prise.nom_de(a.depot, ident)
    e = prise.etat(reg, tache)
    dit = prise.dire_etat(tache, e)
    ligne = tenue_a_la_ligne(_lire(chemin), ident, prefixe)
    if ligne and e["etat"] != "tenue":
        dit += " Mais sa ligne dit %s (prise d'avant RM-896) : %s." % (ligne, prise.travail(reg, ligne)[1])
    return dit


def _liberer(a, ident, nom, prefixe, chemin, rel):
    """La prise d'abord, la ligne ensuite. Une ligne d'avant RM-896 n'a pas de prise : seule sa branche se contrôle.
    Une prise que son tenant a déjà rendue, au nom de cette branche : il ne reste que la ligne."""
    reg, tache = prise.Registre(a.depot), prise.nom_de(a.depot, ident)
    ligne = tenue_a_la_ligne(_lire(chemin), ident, prefixe)
    avant = prise.liberer(reg, tache, a.liberer, a.session or os.environ.get("CLAUDE_CODE_SESSION_ID"))
    jugee = avant["etat"] == "libre" and avant.get("jugee") and avant.get("branche") == ligne
    if avant["etat"] != "tenue" and ligne and not jugee:
        # Aucune prise à citer : la reprendre d'abord donne la preuve qui manque.
        mots = ["python3", os.path.abspath(__file__), a.depot, ident, ligne, "--mac"]
        mots += ["--session", a.session] if a.session else []
        prise.refuser_travail(reg, ligne, "Reprends la même branche : %s ; puis --liberer depuis cette même session"
                              " (sans CLAUDE_CODE_SESSION_ID, ajoute le même --session S aux deux)"
                              % " ".join(shlex.quote(m) for m in mots))
    if not ligne and avant["etat"] == "tenue":
        return "%s est libre ; sa ligne l'était déjà." % nom
    with porte.verrou(os.path.dirname(chemin)):
        nouveau, rendue, qui = rendre(_lire(chemin), ident, prefixe)
        _ecrire(chemin, nouveau)
    return "%s est libre, rendue par %s dans %s :\n%s\n\n%s" % (
        nom, qui, rel, rendue, _commandes(a.depot, ident, "release %s (%s)" % (re.sub(r"^feat/", "", qui), nom)))


def main(argv=None):
    p = argparse.ArgumentParser(description="Prendre, relire ou rendre la ligne d'une task : un seul preneur.")
    p.add_argument("depot")
    p.add_argument("id", help="le numéro (458, #458) ou le titre de la carte (« ☁️ #458 · … »)")
    p.add_argument("branche", nargs="?", help="la branche du brief ; absente avec --mission")
    p.add_argument("--mission", action="store_true", help="une mission (#476, #510) : qui:mission, sans branche")
    p.add_argument("--mac", action="store_true", help="une session du Mac prend pour elle-même, sans lieu:cloud")
    p.add_argument("--session", metavar="S", help="avec --mac ou --liberer : l'identifiant de la session, à défaut CLAUDE_CODE_SESSION_ID")
    p.add_argument("--reprendre", metavar="PRISE", help="après une panne : la prise que montre --etat")
    p.add_argument("--etat", action="store_true", help="qui tient la task, et si du travail existe ; n'écrit rien")
    p.add_argument("--liberer", metavar="PRISE", nargs="?", const="", help="rendre la task : la prise que montre --etat")
    a = p.parse_args(argv)
    prefixe = numeros.prefixe_du_projet(a.depot)  # #813 : « RM-458 » dans les textes, `id:458` reste dans la ligne
    try:
        ident = id_de(a.id, prefixe)
        if ident is None:
            raise ErreurPrise("« %s » ne donne aucun #N" % a.id)
        lire = a.etat or a.liberer is not None
        if a.session and not (a.mac or a.liberer is not None):
            raise ErreurPrise("--session ne va qu'avec --mac ou --liberer")
        if lire and (a.branche or a.mission or a.mac or a.reprendre or (a.etat and a.liberer is not None)):
            raise ErreurPrise("--etat et --liberer s'emploient seuls")
        if not lire and bool(a.mission) == bool(a.branche):
            raise ErreurPrise("une BRANCHE, ou --mission sans branche")
        if a.mission and a.mac:
            raise ErreurPrise("une mission part en cloud, jamais avec --mac")
        nom, rel = numeros.etiquette(ident, prefixe), chemin_roadmap(a.depot)
        chemin = os.path.join(a.depot, rel)
        if a.etat:
            dit = _dire_etat(a, ident, prefixe, chemin)
        elif lire:
            dit = _liberer(a, ident, nom, prefixe, chemin, rel)
        else:
            dit = _prendre_en_vrai(a, ident)
    except (ErreurPrise, numeros.NumeroEtranger, prise.Refus, porte.Refus) as e:
        print("prendre_cloud : %s" % e, file=sys.stderr)
        return 2
    except prise.Injoignable as e:
        print("prendre_cloud : rien n'est pris ni changé : %s" % e, file=sys.stderr)
        return 3
    print(dit)
    return 0


if __name__ == "__main__":
    sys.exit(main())
