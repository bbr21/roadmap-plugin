#!/usr/bin/env python3
"""Une seule version en vigueur de chaque décision et de chaque règle (RM-913).

Les règles d'un projet vivent dans son dépôt : `CLAUDE.md`, `AGENTS.md`, `docs/regles/`, `docs/decisions/`. Claude et Codex
lisent les mêmes. Le projet l'allume par `docs/memoire.json` : `depuis` (le premier jour contrôlé), `personne` (le nom de
celle qui décide, ou une liste de ses noms) et, pour `scripts/check.mjs`, `script` (le chemin de cet outil dans le dépôt).

- **controle** refuse, avant qu'elle entre, une décision datée de `depuis` ou après qui ne dit pas ce qu'elle remplace, qui
  l'a prise et d'où elle vient ; qui laisse l'ancienne sans sa marque ; qui vient d'une IA et remplace celle de la
  personne ; ou qui tait une décision ou une règle du même sujet. Et, sur la branche, une règle neuve sans origine, ou une
  règle de la personne ôtée ou changée sans sa décision. Ce qu'une session ne peut pas trancher reste « en attente ».
- **voisines** donne, avant d'écrire, les décisions et les règles du même sujet.
- **lire**, une fois par semaine (`hebdo`), relit les mémoires de Claude et de Codex sur cet ordinateur : notes périmées,
  même sujet qu'une autre ou qu'une règle, plus vieilles qu'une décision, et ce que Codex n'atteint pas. Des candidats :
  un script ne juge pas le sens. N'écrit et n'efface rien. `ecarter` tait un point jusqu'à ce que sa note change.
- **sortir** déplace une note, sur le oui de la personne, dans `memory-sorties/<jour>/`. Jamais effacée.

    python3 memoire.py controle|hebdo|lire <dossier> [--json]
    python3 memoire.py voisines <dossier> <fichier>
    python3 memoire.py ecarter <dossier> <clé> [<clé> …]
    python3 memoire.py sortir <dossier> <note> [<note> …]

Le rapprochement se fait par mots rares partagés : mesuré sur les 421 décisions de Roadmap, il ne trouve pas tout
(docs/plans/feat-memoire-juste/spec.md). La lecture reste à faire.
"""
import argparse
import collections
import datetime
import glob
import hashlib
import json
import math
import os
import posixpath
import re
import subprocess
import sys
import unicodedata
import urllib.parse

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import audit  # noqa: E402
import frictions  # noqa: E402

Erreur = audit.Erreur
REGLAGE = "docs/memoire.json"
JOURNAL = "docs/decisions.md"
DOSSIER = "docs/decisions/"
RACINE = "~/.claude/projects"
CODEX = "~/.codex/memories"
ETAT = "roadmap-memoire.json"
JOUR = re.compile(r"\d{4}-\d\d-\d\d")

# Réglés sur le journal de Roadmap : 108 remplacements connus, 421 décisions, 126 règles.
SEUIL = 0.15          # part des mots rares partagés par deux décisions du même sujet
SEUIL_CITEE = 0.05    # la même, quand la neuve cite le numéro de l'ancienne
SEUIL_REGLE = 0.2
SEUIL_NOTE = 0.22
VOISINES_MAX = 5
CITEES_MAX = 8
MOTS_MIN = 3
JOURS_PROJET = 30

FORMES = {"Effet": "nouveau sujet | complète [titre](lien) | remplace [titre](lien) | remplace en partie [titre](lien) : ce qui ne vaut plus",
          "Qui": "%(qui)s, le AAAA-MM-JJ, <où> | la session, <modèle>",
          "Source": "<message, formulaire, mesure, fichier> | à vérifier"}
CHAMP = re.compile(r"^\s*(?:[-*]\s+)?\*\*([^*\n]+?)\s*[.:]?\*\*\s*:?\s*(.*)$")
EN_PUCES = ("Effet", "Sans rapport")  # un champ qui peut s'écrire en liste
MARQUE = re.compile(r"Remplacée\b(?P<partie> en partie)?(?P<suite>.*)", re.S)
LIEN = re.compile(r"\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*(<[^>]+>|[^)\s]+)\s*\)")
EFFET = re.compile(r"(complète|remplace en partie|remplace)\s+\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*(<[^>]+>|[^)\s]+)\s*\)"
                   r"(.*?)(?=\s*;\s*(?:complète|remplace)\b|$)", re.S)
NUMERO = re.compile(r"(?<![\w&/])(?!(?:UTF|ISO|SHA)-)(?:#|[A-Z]{2,4}-)(\d+)\b")
PUCE = re.compile(r"^\s*(?:[-*]|\d+\.)\s+")
ORIGINE = re.compile(r"(?<![\w&/])(?:#|[A-Z]{1,4}-?)\d+\b|\]\(|\d{4}-\d\d-\d\d|à vérifier")
# Ce qui retourne le sens d'une règle sans presque rien changer à ses mots.
SENS = {"jamais", "toujours", "seul", "seule", "seuls", "sans", "avec", "pas", "ne", "n", "ni", "aucun", "aucune", "non",
        "plus", "sauf", "hors", "avant", "apres", "interdit", "interdite", "refuse", "refusee", "libre", "attend"}


def _lire(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read()
    except (OSError, UnicodeDecodeError):
        return None


def reglage(dossier):
    """{depuis, personne: [noms], script}, ou None sans `docs/memoire.json` : le projet ne l'a pas allumé."""
    texte = _lire(os.path.join(dossier, REGLAGE))
    if texte is None:
        return None
    try:
        r = json.loads(texte)
    except ValueError:
        raise Erreur("JSON illisible")
    if not isinstance(r, dict) or not JOUR.fullmatch(str(r.get("depuis"))):
        raise Erreur("`depuis` attend une date AAAA-MM-JJ")
    noms = r.get("personne") if isinstance(r.get("personne"), list) else [r.get("personne")]
    if not noms or not all(isinstance(n, str) and n.strip() for n in noms):
        raise Erreur("`personne` attend le nom de celle qui décide")
    return dict(r, personne=noms)


# ---------------------------------------------------------------- le journal


def _cible(fichier, lien):
    """Le chemin visé par un lien, depuis la racine ; l'ancre ne compte que dans le journal, qui porte plusieurs décisions."""
    chemin, _, ancre = urllib.parse.unquote(lien.strip("<>")).partition("#")
    chemin = posixpath.normpath(posixpath.join(posixpath.dirname(fichier), chemin)) if chemin else fichier
    return "%s#%s" % (chemin, ancre) if ancre and chemin == JOURNAL else chemin


def _ancre(titre):
    """L'ancre d'un titre, comme `anchorsOf` de check.mjs : lettres, marques, chiffres et tirets bas restent."""
    t = re.sub(r"[`*]", "", re.sub(r"<[^>]+>", "", LIEN.sub(r"\1", titre))).lower()
    return "".join(c for c in t if c in " -" or unicodedata.category(c)[0] in "LMN" or unicodedata.category(c) == "Pc").replace(" ", "-")


def _champs(lignes):
    """Les lignes `**Champ** : …`, avec leur suite jusqu'à une ligne vide ou un autre champ ; un champ redit se cumule."""
    out, courant = {}, None

    def ajouter(texte, entre):
        out[courant] = entre.join(x for x in (out.get(courant, ""), texte.strip()) if x)

    for ligne in lignes:
        m = CHAMP.match(ligne)
        if m:
            courant = m.group(1).strip()
            ajouter(m.group(2), " ; ")
        elif PUCE.match(ligne) and courant in EN_PUCES:
            ajouter(PUCE.sub("", ligne), " ; ")
        elif not ligne.strip() or PUCE.match(ligne) or ligne.startswith(("#", ">")):
            courant = None
        elif courant:
            ajouter(ligne, " ")
    return out


def _marques(fichier, lignes):
    """Les marques « > Remplacée … » écrites sous le titre, avant le texte ; une seule peut tenir sur deux lignes."""
    blocs = []
    for ligne in lignes:
        if ligne.startswith(">"):
            texte = ligne[1:].strip()
            if texte.startswith("Remplacée") or not blocs:
                blocs.append(texte)
            else:
                blocs[-1] += " " + texte
        elif ligne.strip():
            break
    out = []
    for m in filter(None, map(MARQUE.match, blocs)):
        lien = LIEN.search(m.group("suite"))
        out.append({"entiere": not m.group("partie"), "cible": _cible(fichier, lien.group(2)) if lien else None,
                    "reste": m.group("suite")[lien.end():].strip(" :.") if lien else ""})
    return out


def _decision(fichier, ligne, titre, corps, cles):
    lignes = corps.split("\n")
    champs = _champs(lignes)
    date = JOUR.match(titre) if fichier == JOURNAL else JOUR.match(posixpath.basename(fichier))
    return {"ref": "%s:%d" % (fichier, ligne) if fichier == JOURNAL else fichier, "fichier": fichier, "titre": titre,
            "date": date.group(0) if date else "", "texte": corps, "champs": champs, "marques": _marques(fichier, lignes),
            "cles": cles, "sujet": "%s %s" % (JOUR.sub("", titre), champs.get("Décision") or corps[:600]),
            "numeros": set(NUMERO.findall(titre)) | set(re.findall(r"RM-(\d+)", posixpath.basename(fichier)))}


def _du_journal(texte):
    out, vues, lignes = [], collections.Counter(), (texte or "").split("\n")
    tetes = [i for i, l in enumerate(lignes) if l.startswith("## ")]
    for i, fin in zip(tetes, tetes[1:] + [len(lignes)]):
        titre = lignes[i][3:].strip()
        ancre = _ancre(titre)
        n = vues[ancre]
        vues[ancre] += 1
        if JOUR.match(titre):
            out.append(_decision(JOURNAL, i + 1, titre, "\n".join(lignes[i + 1:fin]),
                                 {"%s#%s" % (JOURNAL, ancre + ("-%d" % n if n else ""))}))
    return out


def _du_fichier(nom, texte):
    tete, _, corps = texte.partition("\n")
    return _decision(nom, 1, tete.lstrip("# ").strip(), corps, {nom})


def _fichiers_de_decision(dossier):
    return [DOSSIER + os.path.basename(c) for c in sorted(glob.glob(os.path.join(glob.escape(dossier), DOSSIER, "*.md")))
            if os.path.basename(c) != "README.md"]


def decisions(dossier):
    """Chaque décision du projet : une entrée de `docs/decisions.md` ou un fichier de `docs/decisions/`."""
    lus = ((nom, _lire(os.path.join(dossier, nom))) for nom in _fichiers_de_decision(dossier))
    return _du_journal(_lire(os.path.join(dossier, JOURNAL))) + [_du_fichier(n, t) for n, t in lus if t is not None]


def en_vigueur(d):
    """Remplacée en partie, une décision vaut encore pour le reste."""
    return not any(m["entiere"] for m in d["marques"])


def en_attente(d):
    return "en attente" in d["champs"].get("État", "").lower()


def _nomme(texte, noms):
    return any(re.search(r"(?<!\w)%s(?!\w)" % re.escape(n), texte or "") for n in noms)


def _signe(d, noms):
    """La décision est celle de la personne : `Qui` commence par son nom. La citer en passant ne suffit pas."""
    return any(re.match(r"%s(?!\w)" % re.escape(n), d["champs"].get("Qui", "")) for n in noms)


def effets(d):
    """[(verbe, cible, reste)], ou None quand `Effet` ne suit pas la forme ; « nouveau sujet » n'en a aucun."""
    texte = d["champs"].get("Effet", "").strip()
    if re.fullmatch(r"nouveau sujet\W*", texte):
        return []
    trouves = list(EFFET.finditer(texte))
    # Un lien que le verbe ne prend pas serait un remplacement tu : « remplace A et B ».
    if not trouves or trouves[0].start() != 0 or len(LIEN.findall(texte)) != len(trouves):
        return None
    return [(m.group(1), _cible(d["fichier"], m.group(2)), m.group(3).strip(" :;.")) for m in trouves]


# ---------------------------------------------------------------- les règles


def fichiers_de_regles(dossier):
    racine = os.path.join(glob.escape(dossier), "docs", "regles")
    return [f for f in ("CLAUDE.md", "AGENTS.md") if os.path.isfile(os.path.join(dossier, f))] + sorted(
        os.path.relpath(p, dossier).replace(os.sep, "/") for p in glob.glob(os.path.join(racine, "**", "*.md"), recursive=True))


def regles_de(texte):
    """Les règles d'un fichier, [(texte, appui)] : une puce et ses lignes de suite, hors blocs de code. L'appui : les puces
    qui la portent et la phrase qui ouvre la liste, où son origine peut être écrite."""
    out, pile, intro, code, vide = [], [], "", False, True
    for ligne in (texte or "").split("\n"):
        retrait = len(ligne) - len(ligne.lstrip())
        if re.match(r"\s*(```|~~~)", ligne):
            code = not code
        elif code:
            continue
        elif PUCE.match(ligne):
            pile = [x for x in pile if x[0] < retrait]
            out.append([PUCE.sub("", ligne).strip(), [x[1] for x in pile], intro])
            pile.append((retrait, len(out) - 1))
        elif not ligne.strip():
            vide = True
            continue
        elif re.match(r"#{1,6}\s|[|>]", ligne) or not pile or (vide and retrait <= pile[-1][0]):
            intro = ligne if vide or not intro or pile else intro + " " + ligne
            pile = []
        else:
            out[pile[-1][1]][0] += " " + ligne.strip()
        vide = False
    return [(t, " ".join([intro] + [out[i][0] for i in parents])) for t, parents, intro in out]


def puces(texte):
    return [t for t, _ in regles_de(texte)]


# ---------------------------------------------------------------- le même sujet


def _mots(texte):
    return audit.mots_du_nom(LIEN.sub(r"\1", texte))


class Sujets:
    """Les mots de chaque texte, pesés par leur rareté : un nom propre ou un outil rapproche, « task » non."""

    def __init__(self, textes):
        self.mots = {k: _mots(t) for k, t in textes.items()}
        df = collections.Counter(w for m in self.mots.values() for w in m)
        n = len(self.mots)
        self.poids = {w: math.log(1 + n / c) ** 2 for w, c in df.items()}

    def proche(self, a, b):
        a, b = self.mots[a], self.mots[b]
        communs = a & b
        if len(communs) < MOTS_MIN:
            return 0.0
        p = lambda m: sum(self.poids[w] for w in m)  # noqa: E731
        return p(communs) / math.sqrt(p(a) * p(b))


def _sujets(dossier, ds, notes=()):
    textes = {("d", d["ref"]): d["sujet"] for d in ds}
    regles = {}
    for f in fichiers_de_regles(dossier):
        for i, p in enumerate(puces(_lire(os.path.join(dossier, f)))):
            regles[("r", f, i)] = p
    textes.update(regles)
    textes.update({("n", n["nom"]): n["sujet"] for n in notes})
    return Sujets(textes), regles


def _candidates(d, ds, sujets, regles):
    """Ce qui est en vigueur au même sujet que `d`, du plus proche au moins proche : des décisions, puis des fichiers de règles."""
    cites = set(NUMERO.findall(d["titre"] + " " + d["texte"]))
    rangees = sorted(((sujets.proche(("d", d["ref"]), ("d", c["ref"])), c["ref"], c) for c in ds
                      if c is not d and en_vigueur(c)), key=lambda x: (-x[0], x[1]))
    gardees = [(s, c) for s, _, c in rangees if s >= SEUIL][:VOISINES_MAX]
    gardees += [(s, c) for s, _, c in rangees if s >= SEUIL_CITEE and c["numeros"] & cites
                and not any(c is g for _, g in gardees)][:CITEES_MAX - len(gardees)]
    out = [{"ref": c["ref"], "titre": c["titre"], "score": round(s, 2), "cles": c["cles"], "decision": c} for s, c in gardees]
    meilleures = {}
    for k, texte in regles.items():
        s = sujets.proche(("d", d["ref"]), k)
        if s >= SEUIL_REGLE and s > meilleures.get(k[1], (0,))[0]:
            meilleures[k[1]] = (s, texte)
    return out + [{"ref": f, "titre": t[:160], "score": round(s, 2), "cles": {f}, "decision": None}
                  for f, (s, t) in sorted(meilleures.items(), key=lambda x: -x[1][0])]


def _nommees(d):
    """Les cibles que cite `d` dans `Effet` et `Sans rapport`."""
    return {_cible(d["fichier"], m.group(2)) for c in ("Effet", "Sans rapport") for m in LIEN.finditer(d["champs"].get(c, ""))}


def voisines(dossier, fichier):
    """Les décisions et les règles en vigueur au sujet de ce fichier de décision, et s'il les nomme déjà."""
    ds = decisions(dossier)
    nom = os.path.relpath(os.path.realpath(fichier), os.path.realpath(dossier)).replace(os.sep, "/")
    d = next((d for d in ds if d["ref"] == nom), None)
    if d is None:
        raise Erreur("%s n'est pas une décision de %s" % (fichier, DOSSIER))
    sujets, regles = _sujets(dossier, ds)
    return [{"ref": c["ref"], "titre": c["titre"], "score": c["score"], "nomme": bool(c["cles"] & _nommees(d))}
            for c in _candidates(d, ds, sujets, regles)]


# ---------------------------------------------------------------- le contrôle avant commit


def _etiquette(d):
    numero = re.search(r"[A-Z]{2,4}-\d+|#\d+", d["titre"] + " " + d["fichier"])
    return d["date"] + (", " + numero.group(0) if numero else "")


def _lien_vers(depuis, d):
    """Le lien Markdown vers la décision `d`, écrit depuis le fichier `depuis`."""
    chemin, _, ancre = sorted(d["cles"])[0].partition("#")
    rel = "" if chemin == depuis else posixpath.relpath(chemin, posixpath.dirname(depuis))
    return "[%s](%s%s)" % (_etiquette(d), rel, "#" + ancre if ancre else "")


def _forme(d, noms, dire):
    for c in ("Effet", "Qui", "Source"):
        if not d["champs"].get(c):
            dire(d["ref"], "il manque la ligne **%s** : %s" % (c, FORMES[c] % {"qui": noms[0]}))
    qui = d["champs"].get("Qui", "")
    if _signe(d, noms):
        if not JOUR.search(qui):
            dire(d["ref"], "**Qui** nomme %s sans la date de sa réponse : « %s, le AAAA-MM-JJ, <où> »" % (noms[0], noms[0]))
    elif qui and "session" not in qui.lower():
        dire(d["ref"], "**Qui** dit qui a décidé : %s" % FORMES["Qui"] % {"qui": noms[0]})


def _controler(d, ds, par_cle, dossier, noms, dire):
    """La forme de `d`, puis ce qu'elle remplace : la cible existe, porte sa marque, et `d` a le droit de la remplacer."""
    _forme(d, noms, dire)
    liste = effets(d)
    if liste is None:
        if d["champs"].get("Effet"):
            dire(d["ref"], "**Effet** attend : %s" % FORMES["Effet"])
        return
    for verbe, cible, reste in liste:
        vieille = par_cle.get(cible)
        if vieille is None and (cible.partition("#")[0] == JOURNAL or not os.path.isfile(os.path.join(dossier, cible))):
            dire(d["ref"], "**Effet** vise %s, introuvable : donner le fichier de la décision, ou son ancre dans %s" % (cible, JOURNAL))
            continue
        if verbe == "remplace en partie" and not reste:
            dire(d["ref"], "**Effet** : « remplace en partie » dit ce qui ne vaut plus, après « : »")
        if verbe == "complète" or vieille is None or en_attente(d):
            continue
        if not _signe(d, noms) and (_nomme(vieille["champs"].get("Qui"), noms) or not vieille["champs"].get("Qui")):
            de_qui = "une décision de %s" % noms[0] if vieille["champs"].get("Qui") else "une décision dont on ne sait pas qui l'a prise"
            dire(d["ref"], "la session remplace %s (%s) : écrire « **État** : en attente de %s », ôter la marque posée là-bas "
                           "et lui poser la question" % (de_qui, vieille["ref"], noms[0]))
            continue
        entiere = verbe == "remplace"
        marque = next((m for m in vieille["marques"] if m["cible"] in d["cles"]), None)
        if marque is None or marque["entiere"] != entiere:
            dire(vieille["ref"], "sous le titre, écrire « > Remplacée%s par %s%s »" % (
                "" if entiere else " en partie", _lien_vers(vieille["fichier"], d),
                "" if entiere else " : " + (reste or "ce qui ne vaut plus")))


def _marques_sans_appui(ds, neuves, dire):
    """Une marque posée vers une décision neuve que celle-ci n'assume pas, ou n'assume pas encore."""
    par_cle = {c: d for d in neuves for c in d["cles"]}
    for vieille in ds:
        for m in vieille["marques"]:
            d = par_cle.get(m["cible"])
            if d is None:
                continue
            if en_attente(d):
                dire(vieille["ref"], "marquée remplacée par %s, encore en attente : ôter la marque, l'ancienne vaut toujours" % d["ref"])
            elif not any(v != "complète" and c in vieille["cles"] for v, c, _ in effets(d) or []):
                dire(vieille["ref"], "marquée remplacée par %s, dont l'**Effet** ne le dit pas" % d["ref"])


def controle(dossier, base=None, jour=None):
    """{erreurs, alertes}, chacune {ou, quoi} avec le geste à faire ; vide sans `docs/memoire.json`. N'écrit rien.

    La forme et les marques valent pour toute décision depuis `depuis` ; le même sujet, seulement pour celles de la branche :
    une décision acceptée n'est pas rejugée quand le journal grandit."""
    dossier, out = os.path.realpath(dossier), {"erreurs": [], "alertes": []}
    dire = lambda ou, quoi: out["erreurs"].append({"ou": ou, "quoi": quoi})  # noqa: E731
    try:
        r = reglage(dossier)
    except Erreur as e:
        dire(REGLAGE, str(e))
        return out
    if r is None:
        return out
    ds, noms, base = decisions(dossier), r["personne"], base or "origin/main"
    depart = Depart.de(dossier, base)
    neuves = [d for d in ds if d["fichier"] != JOURNAL and d["date"] >= r["depuis"]]
    par_cle = {c: d for d in ds for c in d["cles"]}
    for d in neuves:
        _controler(d, ds, par_cle, dossier, noms, dire)
    _marques_sans_appui(ds, neuves, dire)
    de_la_branche = neuves if depart is None else [d for d in neuves if depart.change(d)]
    if de_la_branche:
        sujets, regles = _sujets(dossier, ds)
        for d in de_la_branche:
            dites = _nommees(d)
            for c in _candidates(d, ds, sujets, regles):
                if not c["cles"] & dites and not (c["decision"] and d["cles"] & _nommees(c["decision"])):
                    dire(d["ref"], "même sujet que %s (« %s ») : la lire, puis la nommer dans **Effet** (complète, remplace) ou "
                                   "dans « **Sans rapport** : %s »" % (c["ref"], c["titre"], _lien_vers(d["fichier"], c["decision"])
                                   if c["decision"] else "[%s](%s)" % (posixpath.basename(c["ref"]), posixpath.relpath(
                                       c["ref"], posixpath.dirname(d["fichier"])))))
    if (jour or datetime.date.today().isoformat()) < r["depuis"]:
        return out
    for nom in _fichiers_de_decision(dossier):
        if _lire(os.path.join(dossier, nom)) is None:
            dire(nom, "illisible : l'enregistrer en UTF-8")
        elif not JOUR.match(posixpath.basename(nom)) and (depart is None or nom not in depart.suivis):
            dire(nom, "un fichier de décision s'appelle AAAA-MM-JJ-<numéro>.md")
    if depart is None:
        out["alertes"].append({"ou": "docs/regles/", "quoi": "règles et anciennes décisions pas comparées : %s est introuvable ici" % base})
        return out
    if any(d["fichier"] != JOURNAL and d["fichier"] not in depart.suivis and "" < d["date"] < r["depuis"] for d in ds):
        return out  # une branche ouverte avant l'interrupteur livre encore l'ancienne forme
    permis = {c for d in de_la_branche if not en_attente(d) and _signe(d, noms) for _, c, _ in effets(d) or []}
    _regles_changees(dossier, depart, noms, permis, dire)
    _anciennes_touchees(depart, par_cle, noms, permis, dire)
    return out


def _git(dossier, *args):
    try:
        res = subprocess.run(["git", "-C", dossier, *args], capture_output=True, encoding="utf-8", errors="replace", timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    return res.stdout if res.returncode == 0 else None


class Depart:
    """Le projet au point où la branche a quitté `base` : ses fichiers, et ceux qui ont changé depuis, commités ou non."""

    SUIVIS = ("CLAUDE.md", "AGENTS.md", "docs/regles", JOURNAL, "docs/decisions")

    def __init__(self, dossier, commit, suivis, changes):
        self.dossier, self.commit, self.suivis = dossier, commit, suivis
        self.changes = {f: self.lire(f) for f in changes & suivis if f.endswith(".md")}
        self.decisions = {c: d for f, t in self.changes.items() if t is not None and (f == JOURNAL or f.startswith(DOSSIER))
                          for d in (_du_journal(t) if f == JOURNAL else [_du_fichier(f, t)]) for c in d["cles"]}

    @classmethod
    def de(cls, dossier, base):
        """None quand le départ ne se lit pas (ni git, ni `base`, ni ancêtre commun)."""
        commit = (_git(dossier, "merge-base", "HEAD", base) or "").strip()
        suivis = commit and _git(dossier, "ls-tree", "-r", "-z", "--name-only", commit, "--", *cls.SUIVIS)
        changes = commit and _git(dossier, "diff", "-z", "--name-only", "--no-renames", "--relative", commit, "--", *cls.SUIVIS)
        if not commit or suivis is None or changes is None:
            return None
        return cls(dossier, commit, set(suivis.split("\0")) - {""}, set(changes.split("\0")) - {""})

    def lire(self, fichier):
        return _git(self.dossier, "show", "%s:./%s" % (self.commit, fichier))

    def change(self, d):
        """Écrite ou récrite par la branche ; une marque posée sous son titre ne compte pas."""
        if d["fichier"] not in self.suivis:
            return True
        vieille = self.decisions.get(d["fichier"])
        return vieille is not None and any(vieille[k] != d[k] for k in ("sujet", "champs"))


def _jetons(texte):
    """Les mots d'un texte, sans ses numéros de task ni ses dates : les ajouter ne change pas une règle."""
    return re.findall(r"[a-z0-9]+", audit._sans_accents(NUMERO.sub(" ", JOUR.sub(" ", LIEN.sub(r"\1", texte)))).lower())


def _sens(texte):
    return collections.Counter(j for j in _jetons(texte) if j in SENS or j.isdigit())


def _ressemble(a, b):
    a, b = _mots(a), _mots(b)
    return len(a & b) / len(a | b) if a | b else 1.0


def _phrases(texte):
    return [" ".join(j) for j in map(_jetons, re.split(r"[.;:()\n]+(?:\s|$)|[()]", texte)) if j]


def _gardee(ancien, neufs):
    """Le sens d'une règle tient encore : récrite à peine, ou toutes ses phrases retrouvées telles quelles, même dans deux
    règles ou suivies d'un ajout."""
    if any(_sens(ancien) == _sens(n) and _ressemble(ancien, n) >= 0.75 for n in neufs):
        return True
    phrases = {p for n in neufs for p in _phrases(n)}
    return all(p in phrases for p in _phrases(ancien))


def _regles_changees(dossier, depart, noms, permis, dire):
    """Les règles de la branche contre celles de son départ : une neuve dit son origine, une de la personne ne part ni ne
    change de sens sans sa décision. Un déplacement d'un fichier à l'autre n'est pas un changement."""
    est_regle = lambda f: f in ("CLAUDE.md", "AGENTS.md") or f.startswith("docs/regles/")  # noqa: E731
    presents = [f for f in fichiers_de_regles(dossier) if f in depart.changes or f not in depart.suivis]
    avant = [(f, t) for f, texte in depart.changes.items() if est_regle(f) for t in puces(texte)]
    apres = [(f, t, appui) for f in presents for t, appui in regles_de(_lire(os.path.join(dossier, f)))]
    textes_avant, textes_apres = {t for _, t in avant}, {t for _, t, _ in apres}
    parties = [(f, t) for f, t in avant if t not in textes_apres]
    venues = [(f, t, appui) for f, t, appui in apres if t not in textes_avant]
    for f, t, appui in venues:
        origine = t + " " + appui
        if not ORIGINE.search(origine) and not _nomme(origine, noms) and not any(_ressemble(t, q) >= 0.5 for _, q in parties):
            dire(f, "règle neuve « %s » : dire d'où elle vient (numéro de task, lien, date, ou « à vérifier »)" % t[:90])
    for f, t in parties:
        if f not in permis and _nomme(t, noms) and not _gardee(t, [q for _, q, _ in venues]):
            dire(f, "règle de %s ôtée ou changée, « %s » : la remettre, ou écrire sa décision, dont l'**Effet** vise ce fichier"
                 % (noms[0], t[:90]))


def _anciennes_touchees(depart, par_cle, noms, permis, dire):
    """Une décision reste au journal telle qu'elle a été prise ; une marque posée par la branche mène à celle qui la remplace."""
    for cle, avant in depart.decisions.items():
        d = par_cle.get(cle)
        if d is None:
            dire(cle, "décision supprimée, ou son titre changé : la remettre, et la marquer « > Remplacée par … »")
            continue
        if _nomme(avant["champs"].get("Qui"), noms) and cle not in permis and (
                not _nomme(d["champs"].get("Qui"), noms) or not _gardee(avant["sujet"], [d["sujet"]])):
            dire(d["ref"], "décision de %s récrite en place : la remettre, et en écrire une neuve qui la remplace" % noms[0])
        for m in d["marques"]:
            if m in avant["marques"]:
                continue
            neuve = par_cle.get(m["cible"])
            if neuve is None:
                dire(d["ref"], "marquée remplacée %s : viser la décision qui la remplace, avec son ancre dans %s" % (
                    "sans lien" if m["cible"] is None else "par %s, introuvable" % m["cible"], JOURNAL))


# ---------------------------------------------------------------- les notes de Claude et de Codex


def _principal(dossier):
    """Le dossier principal du projet, même depuis une copie de travail."""
    commun = (_git(dossier, "rev-parse", "--path-format=absolute", "--git-common-dir") or "").strip()
    return os.path.dirname(commun) if os.path.basename(commun) == ".git" else os.path.realpath(dossier)


def memoire_de(dossier, racine=RACINE):
    """La mémoire de Claude pour ce projet : celle de son dossier principal."""
    return os.path.join(os.path.expanduser(racine), re.sub(r"[^A-Za-z0-9]", "-", _principal(dossier)), "memory")


def _notes(memoire, pas_lu, prefixe=""):
    """Les notes d'une mémoire ; chez Claude, `MEMORY.md` n'est que l'index, chez Codex il porte les notes."""
    out = []
    for chemin in sorted(glob.glob(os.path.join(glob.escape(memoire), "*.md"))):
        texte = _lire(chemin)
        nom = os.path.basename(chemin)[:-3]
        if texte is None:
            pas_lu.append("%s%s, pas en UTF-8" % (prefixe, nom))
        if texte is None or (nom == "MEMORY" and not prefixe):
            continue
        m = re.match(r"---\n(.*?)\n---\n", texte, re.S)
        tete, corps = (m.group(1), texte[m.end():]) if m else ("", texte)
        cle = lambda k: (re.search(r"^\s*%s:\s*(.*)$" % k, tete, re.M) or [None, ""])[1].strip(" \"'")  # noqa: E731
        # La date que dit la note : celle de son en-tête, ou une plus récente écrite dans son texte.
        dates = [x for x in JOUR.findall(cle("modified") + " " + corps) if x <= datetime.date.today().isoformat()]
        out.append({"nom": prefixe + nom, "type": cle("type"), "corps": corps, "sujet": "%s %s %s" % (
            nom.replace("-", " "), cle("description"), corps.strip().split("\n\n")[0]),
            "date": max(dates) if dates else datetime.date.fromtimestamp(os.path.getmtime(chemin)).isoformat(),
            "empreinte": hashlib.sha1(texte.encode()).hexdigest()[:8]})
    return out


def _tasks(dossier):
    """(ouvertes, closes), les numéros de la roadmap."""
    try:
        rdir = audit.situer(dossier, lecture=True)[1]
    except Erreur:
        return set(), set()
    lus = [set(re.findall(r"\bid:(?:[A-Z]{2,4}-)?(\d+)", _lire(os.path.join(rdir, f)) or ""))
           for f in (audit.FICHIER_OUVERT, audit.FICHIER_FAIT)]
    return lus[0], lus[1] - lus[0]


DEPART = re.compile(r"(?:supprimer|effacer|retirer|sortir|jeter|caduque|périmée?)[^.\n]*?\b(?:quand|une fois|dès|après)\b[^.\n]*", re.I)


def _perime(n, closes, ds, jour):
    """Pourquoi cette note ne sert plus, ou None."""
    cites = set(NUMERO.findall(n["corps"]))
    for m in DEPART.finditer(n["corps"]):
        attend = set(NUMERO.findall(m.group(0)))
        if attend and attend <= closes:
            return "dit partir une fois %s close" % ", ".join("#" + x for x in sorted(attend))
    if n["type"] == "project" and cites and cites <= closes and n["date"] < frictions._moins(jour, JOURS_PROJET):
        return "note de projet de plus de %d jours, toutes ses tasks sont closes" % JOURS_PROJET
    for x in sorted(cites):
        de_x = [d for d in ds if x in d["numeros"]]
        if de_x and not any(en_vigueur(d) for d in de_x):
            return "s'appuie sur #%s, décision remplacée (%s)" % (x, de_x[0]["ref"])
    return None


def _manque_codex(dossier):
    """Ce que Claude lit et que Codex n'atteint pas : il part d'`AGENTS.md`."""
    regles = [f for f in fichiers_de_regles(dossier) if f.startswith("docs/regles/")]
    claude, agents = (_lire(os.path.join(dossier, f)) for f in ("CLAUDE.md", "AGENTS.md"))
    if claude is None:
        return []
    if agents is None:
        return [{"quoi": "AGENTS.md", "pourquoi": "absent : Codex ne reçoit ni CLAUDE.md ni les règles qu'il cite"}]
    if "CLAUDE.md" in agents:
        return []
    return [{"quoi": f, "pourquoi": "cité par CLAUDE.md, pas par AGENTS.md"} for f in regles if f in claude and f not in agents]


def _etat(dossier, etat):
    return etat or os.path.join(os.path.dirname(frictions.etat_par_defaut(dossier)), ETAT)


def lire(dossier, jour=None, memoire=None, codex=None, etat=None):
    """Les candidats de la semaine, à lire : n'écrit et n'efface rien."""
    dossier = os.path.realpath(dossier)
    jour = jour or datetime.date.today().isoformat()
    memoire, codex = memoire or memoire_de(dossier), os.path.expanduser(codex or CODEX)
    out = {"perimes": [], "doublons": [], "contradictions": [], "codex": _manque_codex(dossier),
           "journal": controle(dossier, jour=jour)["erreurs"], "pas_lu": [], "notes": 0}
    for qui, ou in (("Claude pour ce projet", memoire), ("Codex", codex)):
        if not os.path.isdir(ou):
            out["pas_lu"].append("la mémoire de %s : %s n'existe pas ici" % (qui, ou))
    notes = _notes(memoire, out["pas_lu"]) + _notes(codex, out["pas_lu"], "codex/")
    ds, (_, closes) = decisions(dossier), _tasks(dossier)
    sujets, regles = _sujets(dossier, ds, notes)
    tus = frictions._du_dossier(frictions._lire_etat(_etat(dossier, etat)), _principal(dossier)).get("ecartees") or {}

    def ajouter(sorte, n, avec="", empreinte="", nom=None, **plus):
        cle = ":".join(x for x in (sorte[:-1], n["nom"], nom or avec, n["empreinte"] + empreinte) if x).replace(" ", "")
        if cle not in tus:
            out[sorte].append(dict({"note": n["nom"], "cle": cle}, **(dict(plus, avec=avec) if avec else plus)))

    for i, n in enumerate(notes):
        raison = _perime(n, closes, ds, jour)
        if raison:
            ajouter("perimes", n, pourquoi=raison)
        k = ("n", n["nom"])
        for autre in notes[i + 1:]:
            if sujets.proche(k, ("n", autre["nom"])) >= SEUIL_NOTE:
                ajouter("doublons", n, autre["nom"], autre["empreinte"])
        proches = {}
        for r, texte in regles.items():
            s = sujets.proche(k, r)
            if s >= SEUIL_NOTE and s > proches.get(r[1], (0,))[0]:
                proches[r[1]] = (s, texte)
        for f, (_, texte) in sorted(proches.items()):
            ajouter("doublons", n, f, texte=texte[:200])
        cites = set(NUMERO.findall(n["corps"]))
        for d in ds:
            if d["date"] > n["date"] and en_vigueur(d) and not en_attente(d) and not d["numeros"] & cites \
                    and sujets.proche(k, ("d", d["ref"])) >= SEUIL_NOTE:
                ajouter("contradictions", n, d["ref"], nom=min(d["cles"]), texte=d["titre"])
    out["notes"] = len(notes)
    return out


def hebdo(dossier, jour=None, etat=None):
    """La relecture de la semaine est-elle à faire pour ce projet ? Une fois tous les 7 jours ; la date se retient ici."""
    dossier = os.path.realpath(dossier)
    if reglage(dossier) is None:
        return {"due": False, "raison": "%s absent : ce projet ne l'a pas allumé" % REGLAGE}
    jour, etat, principal = jour or datetime.date.today().isoformat(), _etat(dossier, etat), _principal(dossier)
    data = frictions._lire_etat(etat)
    derniere = frictions._du_dossier(data, principal).get("hebdo")
    derniere = derniere if JOUR.fullmatch(str(derniere)) else None
    if derniere and frictions._moins(jour, frictions.SEMAINE) < derniere:
        return {"due": False, "derniere": derniere, "prochaine": (
            datetime.date.fromisoformat(derniere) + datetime.timedelta(days=frictions.SEMAINE)).isoformat()}
    frictions._du_dossier(data, principal)["hebdo"] = jour
    frictions._ecrire_etat(etat, data)
    return {"due": True}


def ecarter(dossier, cles, jour=None, etat=None):
    """La personne garde la note : le point se tait jusqu'à ce que la note change."""
    dossier = os.path.realpath(dossier)
    etat = _etat(dossier, etat)
    data = frictions._lire_etat(etat)
    frictions._du_dossier(data, _principal(dossier)).setdefault("ecartees", {}).update(
        {c: jour or datetime.date.today().isoformat() for c in cles})
    frictions._ecrire_etat(etat, data)


def sortir(notes, memoire, jour=None):
    """Déplace ces notes, et leur ligne d'index, dans `memory-sorties/<jour>/` à côté de la mémoire. Tout ou rien."""
    noms = list(dict.fromkeys(n[:-3] if n.endswith(".md") else n for n in notes))
    dest = os.path.join(os.path.dirname(os.path.abspath(memoire)), "memory-sorties", jour or datetime.date.today().isoformat())
    for n in noms:
        if os.path.basename(n) != n or n.lower() == "memory" or n + ".md" not in os.listdir(memoire):
            raise Erreur("« %s » n'est pas une note de %s" % (n, memoire))
        if os.path.exists(os.path.join(dest, n + ".md")):
            raise Erreur("« %s » est déjà dans %s : rien n'est écrasé" % (n, dest))
    index = os.path.join(memoire, "MEMORY.md")
    lignes = (_lire(index) or "").splitlines(True)
    citees = [{os.path.basename(c).lower() for c in re.findall(r"\]\(<?([^)>#]+\.md)", l)} for l in lignes]
    parties = [l for l, c in zip(lignes, citees) if c and c <= {n.lower() + ".md" for n in noms}]
    os.makedirs(dest, exist_ok=True)
    if parties:
        with open(os.path.join(dest, "MEMORY.md"), "a", encoding="utf-8") as f:
            f.write("".join(parties))
        tmp = "%s.%d.tmp" % (index, os.getpid())
        with open(tmp, "w", encoding="utf-8") as f:
            f.write("".join(l for l in lignes if l not in parties))
        os.replace(tmp, index)
    for n in noms:
        os.rename(os.path.join(memoire, n + ".md"), os.path.join(dest, n + ".md"))
    return [os.path.join(dest, n + ".md") for n in noms]


# ---------------------------------------------------------------- la commande


def rendre(lu):
    out = ["Mémoires relues : %d note%s." % (lu["notes"], "s"[:lu["notes"] > 1])]
    out += ["Pas lu : %s." % p for p in lu["pas_lu"]]
    for titre, cle, forme in (
            ("Périmées, sans doute", "perimes", "%(note)s : %(pourquoi)s"),
            ("Même sujet, à lire : doublon ou contradiction", "doublons", "%(note)s · %(avec)s"),
            ("Plus vieilles qu'une décision du même sujet, à lire", "contradictions", "%(note)s · %(avec)s (« %(texte)s »)"),
            ("Ce que Codex n'atteint pas", "codex", "%(quoi)s : %(pourquoi)s"),
            ("Refusé par le contrôle", "journal", "%(ou)s : %(quoi)s")):
        if lu[cle]:
            out += ["", "%s (%d) :" % (titre, len(lu[cle]))]
            out += ["- " + forme % p + ("  [%s]" % p["cle"] if "cle" in p else "") for p in lu[cle]]
    if len(out) == 1:
        out.append("Rien à signaler.")
    return "\n".join(out)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("action", choices=("controle", "voisines", "hebdo", "lire", "ecarter", "sortir"))
    p.add_argument("dossier")
    p.add_argument("reste", nargs="*")
    p.add_argument("--json", action="store_true")
    p.add_argument("--base", help="la branche de départ (origin/main)")
    p.add_argument("--memoire", help=argparse.SUPPRESS)
    p.add_argument("--codex", help=argparse.SUPPRESS)
    p.add_argument("--etat", help=argparse.SUPPRESS)
    p.add_argument("--jour", help=argparse.SUPPRESS)
    a = p.parse_args(argv)
    try:
        if a.action in ("voisines", "ecarter", "sortir") and not a.reste:
            raise Erreur("%s demande %s" % (a.action, {"voisines": "le fichier de la décision", "ecarter": "une clé",
                                                       "sortir": "une note"}[a.action]))
        if a.action == "controle":
            r = controle(a.dossier, a.base, a.jour)
            texte = "\n".join(["%(ou)s : %(quoi)s" % e for e in r["erreurs"]] + ["alerte : %(ou)s : %(quoi)s" % e for e in r["alertes"]])
        elif a.action == "voisines":
            r = voisines(a.dossier, a.reste[0])
            texte = "\n".join("%s %.2f %s · %s" % ("✓" if v["nomme"] else "·", v["score"], v["ref"], v["titre"]) for v in r)
        elif a.action == "lire":
            r = lire(a.dossier, a.jour, a.memoire, a.codex, a.etat)
            texte = rendre(r)
        elif a.action == "hebdo":
            r = hebdo(a.dossier, a.jour, a.etat)
            texte = "À lire : la semaine n'a pas encore été relue." if r["due"] else r.get("raison") or (
                "Déjà lu le %(derniere)s, la prochaine fois le %(prochaine)s." % r)
        elif a.action == "ecarter":
            r = ecarter(a.dossier, a.reste, a.jour, a.etat)
            texte = "Noté."
        else:
            r = sortir(a.reste, a.memoire or memoire_de(a.dossier), a.jour)
            texte = "\n".join(r)
    except Erreur as e:
        print("memoire.py : %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(r, ensure_ascii=False, indent=1) if a.json else texte or "Rien à signaler.")
    return 1 if a.action == "controle" and r["erreurs"] else 0


if __name__ == "__main__":
    sys.exit(main())
