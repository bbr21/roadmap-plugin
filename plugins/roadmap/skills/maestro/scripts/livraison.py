#!/usr/bin/env python3
"""Le verdict et le bilan d'une PR à livrer par un script (RM-881) : tout est pur, seul `reglages` lit un fichier.

`livrer_serie.py` s'en sert : quoi faire d'une PR prête (livrer, renvoyer à sa session, faire relire, rendre à la
personne), le bilan que la session écrit dans son repli `Bilan`, et le message et le niveau de la version. Le texte
d'une PR est une donnée : rien n'en est exécuté, un extrait mis dans une raison est coupé.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import datetime
import fnmatch
import json
import os
import re
import shlex
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "tasks", "scripts")]
import controle_prete  # noqa: E402
import numeros  # noqa: E402
import prise_pr  # noqa: E402
import suivi_cloud  # noqa: E402
import tasks  # noqa: E402

nu = controle_prete.nu
propre = controle_prete.propre

# Le repli vide que la session remplit : un champ laissé entre chevrons vaut vide, comme les trois choix recopiés.
FORME_DU_BILAN = """<details><summary>Bilan</summary>

fait : <ce qui a été fait, 140 caractères au plus>
souci : <le souci, ou aucun>
ressenti : fluide | accroché | bloqué
cause : <une cause de la liste, aucune si fluide>
note : <une phrase>
type : code | doc | rendu | sans-code
niveau : patch | minor
change : <zone> : <ce qui change, pour l'historique>
reste : <ce qui reste à faire, ou aucun>
fiche : <seulement pour bug-outil ou environnement>

</details>"""
_LIGNES_DE_LA_FORME = [l.split(" : ", 1) for l in FORME_DU_BILAN.splitlines() if " : " in l]
CLES_DU_BILAN = [cle for cle, _ in _LIGNES_DE_LA_FORME]
_A_REMPLIR = {cle: valeur for cle, valeur in _LIGNES_DE_LA_FORME}
NIVEAUX = ["patch", "minor"]
EXIGEES = ("fait", "ressenti", "cause", "note", "type", "change")
RIENS = tasks.SANS_SOUCI | tasks.SANS_MANQUE
PROCHES = ("OWNER", "MEMBER", "COLLABORATOR")  # `author_association` de qui peut aussi retenir une PR
MESSAGE_MAX = 300
A_VERIFIER = re.compile(r"^\s*(?:[-*•]\s+)?\*{0,2}[àÀ] v[ée]rifier\s*\*{0,2}\s*:\s*\*{0,2}\s*(.*(?:→|->).*)$",
                        re.I | re.M)
PAS_PROUVE = re.compile(r"\bpas prouvee?s?\b")


# Jumelles de `HOLD_LINE`, `HOLD_LIFTED` (hooks/reveil-cloud.ts) et `waitedTasks` (hooks/lecture.ts).
RETENUE = re.compile(r"^(?:[^:]{0,80}:\s*)?(?:(?:la )?pr #?\d+\s+(?:est\s+)?)?retenue\s*(?:[:,(]|(?:par|tant|jusqu)\b)")
RETENUE_LEVEE = re.compile(r"\b(?:retenue\s+levee|n'est plus retenue)\b")
REF = r"(?:(?:id:|#)(?:[A-Z]{2,4}-)?|\b[A-Z]{2,4}-)[1-9]\d*\b"
ATTENDUES = re.compile(r"\b[Aa]ttend(?:re)?\b([^#.:;,\n]{0,40}?)(%s(?:(?:\s*,\s*|\s+et\s+)%s)*)" % (REF, REF))


def _attendues(texte, prefixe):
    """Les numéros des tasks qu'un texte dit attendre ; une PR, une réponse ou un autre projet n'en est pas une."""
    m = ATTENDUES.search(texte)
    if not m or re.search(r"\bPR\s*$|r[ée]ponse", m.group(1), re.I):
        return []
    return [n for p, n in re.findall(r"(?:([A-Z]{2,4})-)?(\d+)", m.group(2)) if not (p and prefixe and p != prefixe)]


def retenue(commentaires, prete_le, ouvertes, prefixe, ident):
    """La cause qui retient la PR, ou None (jumelle de `heldPr`). `commentaires` : `{"body", "createdAt"}` du compte de
    la PR ; seuls ceux de Maestro ou du gardien comptent. « attend #N » tient tant que #N est dans `ouvertes`, une autre
    cause jusqu'à une « prête » (`prete_le`) plus neuve ; les deux se cumulent, « retenue levée » lève tout."""
    attente = defaut = None
    for c in sorted(commentaires, key=lambda c: c["createdAt"]):
        if not suivi_cloud.commentaire_maestro(c["body"]):
            continue
        for brute in str(c["body"]).split("\n"):
            nue = re.sub(r"^[>\s\-•+]+", "", re.sub(r"[*_]", "", brute)).strip()
            ligne = controle_prete.nu(nue)
            if RETENUE_LEVEE.search(ligne):
                attente = defaut = None
            elif RETENUE.search(ligne):
                cause = re.sub(r"<!--.*?-->", "", nue[re.search("retenue", nue, re.I).end():]).strip(" :,.")
                cause = propre(cause) or "sans cause dite"
                attendues = [i for i in _attendues(brute, prefixe) if i != ident]
                if attendues:
                    attente = (attendues, cause)
                else:
                    defaut = (c["createdAt"], cause)
    if attente and any(i in ouvertes for i in attente[0]):
        return attente[1]
    return defaut[1] if defaut and prete_le <= defaut[0] else None


def lus(bruts, auteur):
    """(commentaires de la session, commentaires où chercher une retenue), en `{"body", "createdAt"}`, depuis ceux de
    l'API. Seul le compte de la PR parle pour la session ; un proche du dépôt peut aussi la retenir."""
    def forme(gardes):
        return [{"body": c["body"], "createdAt": c["created_at"]} for c in gardes]

    siens = [c for c in bruts if (c.get("user") or {}).get("login") == auteur]
    proches = [c for c in bruts if c not in siens and c.get("author_association") in PROCHES
               and suivi_cloud.commentaire_maestro(c["body"])]
    return (forme([c for c in siens if not suivi_cloud.commentaire_maestro(c["body"])]), forme(siens + proches))


def _etat_dit(corps):
    """L'état qu'un commentaire de la session dit, « en cours » compris, ou None."""
    mot = suivi_cloud.mot_du_compte_rendu(corps)
    tete = suivi_cloud._NUMERO_EN_TETE.sub("", suivi_cloud._ligne_etat(corps))
    return mot or ("en cours" if tete.startswith("en cours") else None)


def perimee(commentaires, sha, date_tete):
    """Pourquoi la « prête » ne vaut plus pour la tête `sha` (commit daté `date_tete`, en secondes), ou None.
    `commentaires` : ceux de la session. Sans aucune « prête », c'est le verdict qui le dit."""
    dits = [(c, _etat_dit(c["body"])) for c in sorted(commentaires, key=lambda c: c["createdAt"])]
    dits = [(c, mot) for c, mot in dits if mot]
    if not any(mot == "prête" for _, mot in dits):
        return None
    dernier, mot = dits[-1]
    if mot != "prête":
        return "tu as dit « %s » après ta « prête »" % mot
    nommees = controle_prete.TETE_DITE.findall(dernier["body"])
    if nommees:
        if any(sha.startswith(t) for t in nommees):
            return None
        return "ta « prête » nomme %s, la tête est %s" % (nommees[0][:7], sha[:7])
    dite = datetime.datetime.strptime(dernier["createdAt"], prise_pr.FORMAT_DATE)
    if dite.replace(tzinfo=datetime.timezone.utc).timestamp() >= date_tete:
        return None
    return "ta « prête » date d'avant le commit de tête %s" % sha[:7]


def motifs_a_relire(dit):
    """Les motifs de `livraison.relire` des réglages `dit` (lus sur la base) ; [] sans la clé, None mal formée."""
    cle = dit.get("livraison") if isinstance(dit, dict) else None
    motifs = cle.get("relire", []) if isinstance(cle, dict) else []
    bien = isinstance(motifs, list) and all(isinstance(m, str) and m for m in motifs)
    return motifs if bien else None


def _reglages_avant(dit, relire):
    """La forme d'un projet où fusionner met en prod (RM-894) : le contrôle complet `avant` la fusion, puis `en_ligne`, la
    commande qui attend la réponse de la mise en ligne. None mal formée, ou mêlée à l'autre forme."""
    def textes(valeur):
        return isinstance(valeur, list) and all(isinstance(v, str) and v for v in valeur)

    code, en_ligne = dit.get("code", "/"), dit.get("en_ligne", "{sha}")
    bons, sans = dit.get("en_ligne_bons", [0]), dit.get("sans_en_ligne", [])
    if relire is None or any(k in dit for k in ("chemins", "suite", "publier")):
        return None
    if not all(isinstance(v, str) for v in (dit["avant"], code, en_ligne)) or not textes(sans):
        return None
    if not (isinstance(bons, list) and bons and all(type(b) is int and 0 <= b <= 255 for b in bons)):
        return None
    avant = shlex.split(dit["avant"])
    if not avant or not os.path.isabs(code) or "{sha}" not in en_ligne:
        return None
    return {"avant": avant, "code": dit.get("code"), "en_ligne": shlex.split(en_ligne) if "en_ligne" in dit else None,
            "en_ligne_bons": bons, "sans_en_ligne": sans, "relire": relire, "chemins": []}


def reglages(depot):
    """La clé `livraison` de `.claude/roadmap.json`, commandes découpées sans shell, ou None (absente, mal formée). Deux
    formes : `chemins`, `suite` et `publier` (RM-881), ou `avant` (`_reglages_avant`)."""
    try:
        with open(os.path.join(depot, prise_pr.REGLAGES), encoding="utf-8") as f:
            tout = json.load(f)
        dit, relire = tout["livraison"], motifs_a_relire(tout)
        if "avant" in dit:
            return _reglages_avant(dit, relire)
        chemins = dit["chemins"]
        if not (isinstance(chemins, list) and chemins and all(isinstance(c, str) and c for c in chemins)):
            return None
        if not all(isinstance(dit[k], str) for k in ("suite", "publier")):
            return None
        suite, publier = shlex.split(dit["suite"]), shlex.split(dit["publier"])
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if relire is None or not suite or not all(any(v in mot for mot in publier) for v in ("{niveau}", "{message}")):
        return None
    return {"chemins": chemins, "suite": suite, "publier": publier, "relire": relire}


def _cle(texte):
    return nu(texte).strip()


def lire_bilan(rapport):
    """(valeurs de `CLES_DU_BILAN`, nettoyées ; ce qui manque ou est faux, en phrases) du dernier repli `Bilan`.
    Mêmes refus que le bilan d'une clôture dans `tasks.py` ; l'existence de `fiche` sur le disque reste à lui."""
    b = {cle: "" for cle in CLES_DU_BILAN}
    replis = [m.group(2) for m in controle_prete.REPLI.finditer(rapport or "")
              if _cle(re.sub(r"<[^>]*>|\*", "", m.group(1))) == "bilan"]
    if not replis:
        return b, ["le repli « Bilan » manque"]
    manques = []
    for brute in replis[-1].splitlines():
        ligne = re.sub(r"^\s*(?:[-*•+]|\d+\.)\s+", "", brute).replace("**", "").strip()
        if not ligne:
            continue
        cle, deux_points, valeur = ligne.partition(":")
        if not deux_points:
            manques.append("ligne sans clé : « %s » (chaque valeur tient sur sa ligne)" % propre(ligne))
        elif _cle(cle) not in b:
            manques.append("clé inconnue : « %s »" % propre(cle.strip()))
        else:
            cle, valeur = _cle(cle), valeur.strip()
            a_remplir = valeur == _A_REMPLIR[cle] or (valeur.startswith("<") and valeur.endswith(">"))
            b[cle] = "" if a_remplir else valeur

    for cle in ("souci", "reste", "fiche"):
        if _cle(b[cle]).strip(" .!") in RIENS and (cle != "fiche" or b["cause"] not in tasks.CAUSES_A_LECON):
            b[cle] = ""
    manques += ["%s manque" % cle for cle in EXIGEES if not b[cle]]
    for cle, admises in (("ressenti", tasks.RESSENTIS), ("cause", tasks.CAUSES), ("type", tasks.TYPES),
                         ("niveau", NIVEAUX)):
        if b[cle] and b[cle] not in admises:
            manques.append("%s : « %s » hors des valeurs admises (%s)" % (cle, propre(b[cle]), ", ".join(admises)))
    fluide = b["ressenti"] == "fluide"
    if b["ressenti"] and b["cause"] and fluide != (b["cause"] == "aucune"):
        manques.append("ressenti « fluide » va avec cause « aucune », et seulement lui")
    if fluide and b["souci"]:
        manques.append("souci : un ressenti fluide n'en a pas ; dis-le dans note, ou change ressenti et cause")
    elif b["ressenti"] and not fluide and not b["souci"]:
        manques.append("souci manque : un ressenti autre que fluide en dit un, en une ligne")
    for cle in ("fait", "souci", "reste"):
        if len(b[cle]) > tasks.CONCLUSION_MAX:
            manques.append("%s : %d caractères, %d au plus" % (cle, len(b[cle]), tasks.CONCLUSION_MAX))
    fiche = b["fiche"]
    if b["cause"] in tasks.CAUSES_A_LECON and _cle(fiche).strip(" .!") in RIENS | {""}:
        manques.append("fiche manque : un chemin du projet, ou « %s »" % tasks.RIEN_A_RANGER)
    elif fiche and (os.path.isabs(fiche) or ".." in fiche.split("/")):
        manques.append("fiche : un chemin relatif au projet, ou « %s »" % tasks.RIEN_A_RANGER)
    return b, manques


def a_verifier(rapport):
    """« <où> → <quoi> » de la ligne « À vérifier » du compte rendu, ou None."""
    m = A_VERIFIER.search(rapport or "")
    return propre(m.group(1)) if m else None


def pas_prouve(rapport):
    """Les sous-puces « pas prouvé » de « Essayé en vrai » ; sans sous-puce, la puce elle-même."""
    puces = controle_prete.bloc_compte_rendu(rapport)[0]
    puce = next((p for p in puces if nu(p["nom"]) == "essaye en vrai"), None)
    if puce is None:
        return []
    return [s for s in puce["sous"] or [puce["texte"]] if PAS_PROUVE.search(nu(s))]


def verdict(controle, sans_rapport, rapport, fichiers, relue, manques_bilan=(), motifs_relire=()):
    """`{"sort": "livrer" | "renvoyer" | "relire" | "personne", "raisons"}` ; `controle` est le dictionnaire de
    `controle_prete.controle_de_pr`. `relue` : le gardien a jugé ce qui était dit pas lancé ou pas prouvé, et les
    fichiers de `motifs_relire`, le code qui fait le contrôle ou la publication. Une PR qui attend sa relecture de
    sécurité (RM-890) ne se livre qu'avec la preuve « faite » : `relue` ne la remplace pas."""
    relecture = controle.get("relecture")
    etat = None if relecture is None else relecture.get("etat")
    if controle_prete.a_renvoyer(controle, sans_rapport) or manques_bilan or etat == "bloquée":
        raisons = ["pas de compte rendu « prête »"] if sans_rapport else []
        if controle["essai"]:
            raisons.append("la puce « Essayé en vrai » %s" % controle_prete.PHRASES_ESSAI[controle["essai"]])
        raisons += ["test absent du repli « Tests lancés » : %s" % propre(t) for t in controle["manquants"]]
        raisons += ["nom partagé par plusieurs tests : %s" % propre(t) for t in controle["ambigus"]]
        if etat == "bloquée":
            raisons.append("la relecture de sécurité est bloquée sur cette tête")
        return {"sort": "renvoyer", "raisons": raisons + list(manques_bilan)}
    personne = controle.get("personne")
    if personne or prise_pr.REGLAGES in map(prise_pr.plie, fichiers):
        pourquoi = (personne or {}).get("pourquoi")
        return {"sort": "personne", "raisons": [
            "la PR touche les permissions des sessions" if pourquoi == "permissions"
            else "la PR touche une protection de Claude" if pourquoi == "protections"
            else "la PR touche un fichier à haut risque" if pourquoi
            else "la PR change %s" % prise_pr.REGLAGES]}
    doutes = ["pas lancé : %s (%s)" % (propre(d["test"]), propre(d["raison"])) for d in controle["dits"]]
    doutes += ["pas prouvé : %s" % propre(s) for s in pas_prouve(rapport)]
    relus = [f for f in fichiers
             if any(fnmatch.fnmatchcase(prise_pr.plie(f), prise_pr.plie(m)) for m in motifs_relire)]
    if relus:
        doutes.append("change le contrôle ou la publication : %s%s" % (
            ", ".join(propre(f) for f in relus[:5]), " et %d autres" % (len(relus) - 5) if len(relus) > 5 else ""))
    if relecture is not None and etat != "faite":
        return {"sort": "relire", "raisons": ["relecture de sécurité à faire avant la fusion"]
                + ([] if relue else doutes)}
    if doutes and not relue:
        return {"sort": "relire", "raisons": doutes}
    return {"sort": "livrer", "raisons": []}


def soupconnees(prs, echecs):
    """Les PR soupçonnées d'une suite rouge : celles dont un test nommé a échoué, sinon toutes."""
    nommees = [p["pr"] for p in prs
               if any(controle_prete.couvre(e, t) or controle_prete.couvre(t, e) for e in echecs for t in p["tests"])]
    return nommees if len(prs) > 1 and nommees else [p["pr"] for p in prs]


def message_version(lignes, bilans, prefixe):
    """« change (RM-N) ; change (RM-M) » : `lignes` (formes de `serie_main.lignes_roadmap`) et `bilans` vont par
    paire. Au-delà de 300 caractères, les noms des lignes, puis les seuls numéros."""
    etiquettes = [numeros.etiquette(l["cles"]["id"], prefixe) for l in lignes]

    def dire(textes):
        return " ; ".join("%s (%s)" % (" ".join(t.replace("`", "").split()), e) for t, e in zip(textes, etiquettes))

    for textes in ([b.get("change") or l["nom"] for l, b in zip(lignes, bilans)], [l["nom"] for l in lignes]):
        message = dire(textes)
        if len(message) <= MESSAGE_MAX:
            return message
    # En parenthèse : `release.py` ne note `livré:` que pour les numéros d'une parenthèse.
    seuls = ", ".join(dict.fromkeys(etiquettes))
    if len(seuls) > MESSAGE_MAX - 2:
        seuls = seuls[:MESSAGE_MAX - 1].rsplit(", ", 1)[0]
    return "(%s)" % seuls


def niveau(bilans, branches):
    """« minor » si un bilan le dit, ou si un bilan sans `niveau` va avec une branche `feat/` ; sinon « patch »."""
    mineur = any((b.get("niveau") or ("minor" if str(br).startswith("feat/") else "patch")) == "minor"
                 for b, br in zip(bilans, branches))
    return "minor" if mineur else "patch"
