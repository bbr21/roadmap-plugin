#!/usr/bin/env python3
"""L'annuaire des projets du Mac (#683) : un finding « Cross-projet : X » arrive seul dans la boîte du projet X.
Tout vit hors des projets et hors de git, un dossier par projet, sans fichier partagé à verrouiller :

  ~/.claude/roadmap-annuaire/<clé>/projet.json    {"nom", "dossier", "roadmap", "sujets"}
                                   maestro.json   {"session", "titre"}   écrit par le plugin
                                   boite/<id>.json  un finding ou une réponse en attente
                                   lus/<id>.json    le même, avec son sort

`<clé>` est le dossier principal du projet, chaque signe hors [A-Za-z0-9] changé en « - » (même règle que le
module de hooks). `$ROADMAP_ANNUAIRE` remplace la racine `~/.claude/roadmap-annuaire`.

  python3 annuaire.py liste [--json]                                  les projets inscrits
  python3 annuaire.py inscrire DOSSIER                                inscrit le projet (un worktree donne son principal)
  python3 annuaire.py boite DOSSIER [--json]                          ce qui attend dans la boîte du projet
  python3 annuaire.py sort DOSSIER ID (--ligne N | --rattache N | --ecarte RAISON | --lu)

`sort` déplace l'élément de `boite/` vers `lus/` avec `"sort": {"quoi", "valeur", "le"}`. Pour un finding dont le
projet d'origine est inscrit, il dépose aussi une réponse (« #N ouverte chez X ») dans la boîte d'origine, que sa
ligne `attend:` attend ; `--lu` ne répond jamais, ni un finding du projet lui-même (déposé par une de ses sessions
que Maestro n'a pas lancée, RM-551). Les identifiants et les clés se valident avant tout chemin.
Un JSON illisible est ignoré à la lecture et jamais écrasé. Écritures atomiques. Heure locale.

Code de retour 2 : entrée refusée, élément introuvable ou illisible. Python 3.9 et plus, bibliothèque standard
seulement ; le seul programme lancé est `git`, en liste d'arguments.
"""

import argparse
import datetime
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numeros  # noqa: E402

ID = re.compile(r"^[a-z0-9-]{1,64}$")
CLE = re.compile(r"^[A-Za-z0-9-]+$")
NUM = re.compile(r"^[0-9]{1,9}$")
TEMPORAIRES = ("/tmp/", "/private/tmp/", "/var/folders/", "/private/var/folders/")
QUOI = ("ligne", "rattache", "ecarte", "lu")


class Erreur(Exception):
    """Ce qui arrête la commande, code 2."""


def _maintenant():
    return datetime.datetime.now().strftime("%Y-%m-%dT%H:%M:%S")


def _abs(dossier):
    d = os.path.abspath(os.path.expanduser(dossier))
    return d if d == "/" else d.rstrip("/")


def racine(home=None):
    env = os.environ.get("ROADMAP_ANNUAIRE")
    if env:
        return _abs(env)
    return os.path.join(_abs(home or "~"), ".claude", "roadmap-annuaire")


def cle(dossier):
    return re.sub(r"[^A-Za-z0-9]", "-", _abs(dossier))


def _temporaire(chemin):
    r = os.path.realpath(chemin) + "/"
    return r.startswith(TEMPORAIRES) or "/scratch-workspaces/" in r


def _lire(chemin):
    """Un objet JSON, ou None s'il manque ou ne se lit pas."""
    try:
        with open(chemin, encoding="utf-8") as f:
            v = json.load(f)
    except (OSError, ValueError):
        return None
    return v if isinstance(v, dict) else None


def _ecrire(chemin, valeur):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    tmp = "%s.%d.tmp" % (chemin, os.getpid())
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(valeur, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, chemin)


def _git(dossier, *args):
    try:
        return subprocess.run(["git", "-C", dossier] + list(args), capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.SubprocessError):
        return None


def principal(dossier):
    """Le dossier principal d'un dépôt (premier worktree listé), sinon le dossier lui-même."""
    dossier = _abs(dossier)
    res = _git(dossier, "worktree", "list", "--porcelain")
    if res is not None and res.returncode == 0:
        for ligne in res.stdout.splitlines():
            if ligne.startswith("worktree "):
                return _abs(ligne[len("worktree "):].strip())
    return dossier


def _copie_de_travail(dossier):
    return os.path.isfile(os.path.join(dossier, ".git"))


def _texte(v):
    return v if isinstance(v, str) and v.strip() else None


def entree(dossier):
    """L'entrée d'annuaire d'un dossier principal, lue de `.claude/roadmap.json` (name, dir, subjects), sinon de
    ROADMAP.md à sa racine. None : pas de roadmap."""
    dossier = _abs(dossier)
    cfg = _lire(os.path.join(dossier, ".claude", "roadmap.json"))
    nom, rel, sujets = None, None, []
    if cfg is not None:
        nom, rel = _texte(cfg.get("name")), _texte(cfg.get("dir"))
        s = cfg.get("subjects")
        if isinstance(s, list) and s and all(isinstance(x, str) for x in s):
            sujets = list(s)
    if rel:
        road = _abs(rel if rel.startswith(("/", "~")) else os.path.join(dossier, rel))
    else:
        road = dossier
    if not os.path.isfile(os.path.join(road, "ROADMAP.md")):
        return None
    return {"nom": nom or os.path.basename(dossier), "dossier": dossier, "roadmap": road, "sujets": sujets}


def projets(home=None):
    """Les projet.json lisibles de l'annuaire, triés par nom."""
    base = racine(home)
    try:
        noms = sorted(os.listdir(base))
    except OSError:
        return []
    sortie = []
    for n in noms:
        p = _lire(os.path.join(base, n, "projet.json"))
        if p is not None and isinstance(p.get("nom"), str) and isinstance(p.get("dossier"), str):
            sortie.append(p)
    return sorted(sortie, key=lambda p: p["nom"].casefold())


def _sources(home):
    """Les entrées lisibles de `sources` de ~/.claude/roadmap-perso.json."""
    perso = _lire(os.path.join(_abs(home or "~"), ".claude", "roadmap-perso.json")) or {}
    src = perso.get("sources")
    if not isinstance(src, list):
        return []
    return [s for s in src if isinstance(s, dict) and isinstance(s.get("name"), str)
            and isinstance(s.get("dir"), str)]


def _dossier_de(source):
    return _abs(source.get("root") if isinstance(source.get("root"), str) and source.get("root")
                else source["dir"])


def _source_de(dossier, home=None):
    d = _abs(dossier)
    for s in _sources(home):
        if _dossier_de(s) == d:
            return s
    return None


def _construire(dossier, source=None):
    """L'entrée d'un dossier : sa propre config d'abord, sinon celle de la source perso."""
    dossier = _abs(dossier)
    e = entree(dossier) if os.path.isfile(os.path.join(dossier, ".claude", "roadmap.json")) else None
    if e is not None or source is None:
        return e if e is not None else entree(dossier)
    road = _abs(source["dir"])
    if not os.path.isfile(os.path.join(road, "ROADMAP.md")):
        return None
    s = source.get("subjects")
    sujets = list(s) if isinstance(s, list) and s and all(isinstance(x, str) for x in s) else []
    return {"nom": source["name"], "dossier": dossier, "roadmap": road, "sujets": sujets}


def branches(main, home=None):
    """Les dossiers branchés : `main`, ceux des sources de roadmap-perso.json, et leurs voisins qui portent
    `.claude/roadmap.json`. Sans copie de travail ni dossier absent, sans doublon."""
    depart = [_abs(main)] + [_dossier_de(s) for s in _sources(home)]
    voulus = list(depart)
    for d in depart:
        parent = os.path.dirname(d)
        try:
            noms = sorted(os.listdir(parent))
        except OSError:
            continue
        for n in noms:
            c = os.path.join(parent, n)
            if os.path.isfile(os.path.join(c, ".claude", "roadmap.json")):
                voulus.append(c)
    vus, sortie = set(), []
    for d in voulus:
        r = os.path.realpath(d)
        if r in vus or not os.path.isdir(d) or _copie_de_travail(d):
            continue
        vus.add(r)
        sortie.append(d)
    return sortie


def inscrire(dossier, home=None, source=None):
    """Écrit projet.json du projet, s'il manque ou diffère. None : pas de roadmap, copie de travail, ou dossier
    temporaire alors que la racine de l'annuaire ne l'est pas."""
    dossier = _abs(source["root"] if source and isinstance(source.get("root"), str) and source.get("root")
                   else source["dir"] if source else dossier)
    if _copie_de_travail(dossier):
        return None
    base = racine(home)
    if _temporaire(dossier) and not _temporaire(base):
        return None
    e = _construire(dossier, source)
    if e is None:
        return None
    chemin = os.path.join(base, cle(dossier), "projet.json")
    if _lire(chemin) != e:
        _ecrire(chemin, e)
    return e


def manquants(main, home=None):
    """Les dossiers branchés qui ont une roadmap et pas de projet.json lisible."""
    sortie = []
    for d in branches(main, home):
        if _construire(d, _source_de(d, home)) is None:
            continue
        if _lire(os.path.join(racine(home), cle(d), "projet.json")) is None:
            sortie.append(d)
    return sortie


def boite(dossier, home=None):
    """Les éléments lisibles de la boîte d'arrivée, du plus ancien au plus récent."""
    base = os.path.join(racine(home), cle(dossier), "boite")
    try:
        noms = os.listdir(base)
    except OSError:
        return []
    items = []
    for n in noms:
        if not n.endswith(".json"):
            continue
        v = _lire(os.path.join(base, n))
        if v is not None and isinstance(v.get("id"), str) and ID.match(v["id"]):
            items.append(v)
    return sorted(items, key=lambda i: (str(i.get("le", "")), i["id"]))


def sort(dossier, id_, quoi, valeur=None, home=None):
    """Classe un élément de la boîte : il passe de boite/ à lus/ avec son sort, et un finding reçoit une réponse
    chez son projet d'origine quand il est inscrit."""
    if not isinstance(id_, str) or not ID.match(id_):
        raise Erreur("identifiant refusé : %r" % (id_,))
    if quoi not in QUOI:
        raise Erreur("sort inconnu : %r" % (quoi,))
    if quoi in ("ligne", "rattache"):
        if isinstance(valeur, str):
            try:  # #813 : « RM-820 » vaut « 820 » ; RM-840 : un préfixe d'un autre projet est refusé en le disant
                valeur = numeros.numero_du_projet(valeur, numeros.prefixe_du_projet(dossier))
            except numeros.NumeroEtranger as e:
                raise Erreur(str(e))
        if not isinstance(valeur, str) or not NUM.match(valeur):
            raise Erreur("numéro de tâche attendu (chiffres) : %r" % (valeur,))
    elif quoi == "ecarte":
        if not isinstance(valeur, str) or not valeur.strip():
            raise Erreur("raison vide")
        valeur = valeur.strip()
    else:
        valeur = None
    base = os.path.join(racine(home), cle(dossier))
    src = os.path.join(base, "boite", id_ + ".json")
    if not os.path.isfile(src):
        raise Erreur("rien dans la boîte sous l'identifiant %s" % id_)
    item = _lire(src)
    if item is None:
        raise Erreur("élément illisible, laissé tel quel : %s" % src)
    de = item.get("de") if isinstance(item.get("de"), dict) else {}
    origine = de.get("cle") if item.get("sorte") == "finding" else None
    if origine is not None and (not isinstance(origine, str) or not CLE.match(origine)):
        if origine != "":
            raise Erreur("clé d'origine refusée : %r" % (origine,))
        origine = None
    item["sort"] = {"quoi": quoi, "valeur": valeur, "le": _maintenant()}
    _ecrire(os.path.join(base, "lus", id_ + ".json"), item)
    os.remove(src)
    if origine and quoi != "lu" and origine != cle(dossier):
        _repondre(base, dossier, home, origine, id_, item, quoi, valeur)
    return item


def _repondre(base, dossier, home, origine, id_, item, quoi, valeur):
    chez = os.path.join(racine(home), origine)
    if _lire(os.path.join(chez, "projet.json")) is None:
        return
    moi = _lire(os.path.join(base, "projet.json")) or {}
    nom = moi.get("nom") if isinstance(moi.get("nom"), str) else os.path.basename(_abs(dossier))
    # #813 : chaque projet nomme ses tasks à sa façon : celle de la ligne ouverte ici, par le préfixe d'ici ; celle d'origine, par le sien
    ici = numeros.prefixe_du_projet(dossier)
    if quoi == "ligne":
        tete = "%s ouverte chez %s" % (numeros.etiquette(valeur, ici), nom)
    elif quoi == "rattache":
        tete = "rattaché à %s chez %s" % (numeros.etiquette(valeur, ici), nom)
    else:
        tete = "écarté chez %s : %s" % (nom, valeur)
    texte = str(item.get("texte", "")).strip().splitlines()
    de = item.get("de") if isinstance(item.get("de"), dict) else {}
    suite = " · " + texte[0].strip() if texte else ""
    tache = de.get("tache")
    if isinstance(tache, str) and tache.strip():
        origine_prefixe = de.get("prefixe") if isinstance(de.get("prefixe"), str) and numeros.audit.PREFIXE_RE.match(de["prefixe"]) else None
        suite += " (tâche d'origine %s)" % numeros.etiquette(tache.strip().lstrip("#"), origine_prefixe)
    rid = ("r-" + id_)[:64]
    if os.path.isfile(os.path.join(chez, "lus", rid + ".json")):
        return
    _ecrire(os.path.join(chez, "boite", rid + ".json"),
            {"id": rid, "sorte": "reponse", "de": {"projet": nom, "cle": cle(dossier)},
             "le": _maintenant(), "texte": tete + suite})



def main(argv=None):
    p = argparse.ArgumentParser(description="L'annuaire des projets du Mac (#683).")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("liste")
    s.add_argument("--json", action="store_true")
    s = sub.add_parser("inscrire")
    s.add_argument("dossier")
    s = sub.add_parser("boite")
    s.add_argument("dossier")
    s.add_argument("--json", action="store_true")
    s = sub.add_parser("sort")
    s.add_argument("dossier")
    s.add_argument("id")
    g = s.add_mutually_exclusive_group(required=True)
    g.add_argument("--ligne")
    g.add_argument("--rattache")
    g.add_argument("--ecarte")
    g.add_argument("--lu", action="store_true")
    a = p.parse_args(argv)
    try:
        if a.cmd == "liste":
            ps = projets()
            if a.json:
                print(json.dumps(ps, ensure_ascii=False, indent=1))
            else:
                for e in ps:
                    print("%s  %s" % (e["nom"], e["dossier"]))
        elif a.cmd == "inscrire":
            d = principal(a.dossier)
            e = inscrire(d, source=_source_de(d))
            print("Inscrit : %s (%s)" % (e["nom"], e["dossier"]) if e
                  else "Rien à inscrire : pas de roadmap, copie de travail ou dossier temporaire.")
        elif a.cmd == "boite":
            items = boite(principal(a.dossier))
            if a.json:
                print(json.dumps(items, ensure_ascii=False, indent=1))
            else:
                for i in items:
                    print("[%s] %s · %s" % (i["id"], i.get("sorte", "?"),
                                            (str(i.get("texte", "")).strip().splitlines() or [""])[0]))
        else:
            if a.ligne is not None:
                quoi, v = "ligne", a.ligne
            elif a.rattache is not None:
                quoi, v = "rattache", a.rattache
            elif a.ecarte is not None:
                quoi, v = "ecarte", a.ecarte
            else:
                quoi, v = "lu", None
            sort(principal(a.dossier), a.id, quoi, v)
            print("Classé : %s (%s)" % (a.id, quoi))
    except Erreur as e:
        print("annuaire : %s" % e, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
