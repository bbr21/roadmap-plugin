#!/usr/bin/env python3
"""La seule porte d'écriture de la roadmap (RM-897) : deux écritures qui se croisent arrivent toutes les deux sur
GitHub, et aucune fusion ne reste ouverte dans le dossier partagé.

Le rejeu se fait dans une copie de travail temporaire, à part : le dossier n'avance qu'une fois le résultat poussé.

  python3 porte.py envoyer DOSSIER [--sans-pousser] [--miens SHA…] [--json]   finit une écriture coupée et envoie ce
                                        qui attend ; `--miens` : les commits de l'appelant, à relire s'ils sont écartés
  python3 porte.py ecrire --json        (entrée de `commit_exact.py` sur stdin : écrit, enregistre, pousse)
  python3 porte.py fusion %O %A %B %P   (pilote de fusion de git : par task, par ligne pour un journal, par entrée
                                        pour le registre des findings, RM-898)

Code de retour : 0 c'est fait, 2 à relire, 3 pas partie (enregistrée ici), 1 refusé : `ecrire` n'a rien écrit ; pour
`envoyer`, les commits en attente restent où ils sont. La phrase dit la suite. Spec : docs/plans/feat-clever-wiles-cad2eb/spec.md. Python 3.9, bibliothèque standard seule, lancé par
`python3 -I`.
"""
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from collections import Counter, namedtuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import commit_exact  # noqa: E402

DELAI = 60
ESSAIS = 3
COPIE = "roadmap-porte-"
JOURNAL = "roadmap-porte.json"
REGISTRE = "ROADMAP-findings.json"
CODES = {"poussee": 0, "locale": 0, "a_relire": 2, "en_attente": 3, "refusee": 1}
OUVERTS = (("MERGE_HEAD", "une fusion"), ("rebase-merge", "un rebase"), ("rebase-apply", "un rebase"),
           ("CHERRY_PICK_HEAD", "un cherry-pick"), ("REVERT_HEAD", "un revert"))

Reponse = namedtuple("Reponse", "etat texte ecartes")
Depot = namedtuple("Depot", "dossier top gitdir commun dossiers")

TASK = re.compile(r"- \[[ xX]\] ")
# Le bloc des champs : le dernier de la ligne qui porte un `id:`, du texte peut le suivre (ROADMAP-fait).
CHAMPS = re.compile(r"`\[([^`]*)\]`")
NUMERO = re.compile(r"(?:^|\|)\s*id:\s*((?:[A-Z]{2,4}-)?\d+)\s*(?:\||$)")
# La phrase d'état d'un thème (RM-833) : chaque écriture sur une de ses tasks la refait.
ETAT = re.compile(r"état:\d{4}-\d\d-\d\d \d\d:\d\d ")
TITRE = re.compile(r"#{1,6}\s")
# Une capture jointe à une task (`captureRel`, hooks/capture-jointe.ts) : elle suit sa ligne.
CAPTURE = re.compile(r"(?:^|/)docs/retours/[A-Za-z0-9-]+/[^/]+\.(?:png|jpg|webp|gif)")


def _lignes(texte):
    return re.findall(r"[^\n]*\n|[^\n]+$", texte)


def _numero(ligne):
    for champs in reversed(CHAMPS.findall(ligne)) if TASK.match(ligne) else ():
        m = NUMERO.search(champs)
        if m:
            return m[1]
    return None


def _morceaux(texte):
    """[[numéro ou None, texte, section]] : une task est sa ligne et les lignes en retrait qui la suivent ; tout le
    reste va ligne par ligne. Rien n'est une task dans un bloc de code ou un commentaire."""
    sortie, section, cloture, commentaire, vus = [], "", None, False, Counter()
    for ligne in _lignes(texte):
        nu = ligne.strip()
        if sortie and sortie[-1][0] and ligne[:1] in " \t" and nu:
            sortie[-1][1] += ligne
            continue
        numero = None
        if cloture:
            cloture = None if nu.startswith(cloture) else cloture
        elif commentaire:
            commentaire = "-->" not in nu
        elif nu.startswith(("```", "~~~")):
            cloture = nu[:3]
        elif nu.startswith("<!--"):
            commentaire = "-->" not in nu
        elif TITRE.match(ligne):
            section = nu
        else:
            numero = _numero(ligne)
        if numero:
            vus[numero] += 1
            if vus[numero] > 1:
                numero = "%s (%d)" % (numero, vus[numero])
        sortie.append([numero, ligne, section])
    return sortie


def _valeurs(morceaux):
    return {k: (t.rstrip("\r\n"), s) for k, t, s in morceaux if k}


def _sans_etat(texte):
    """(la task sans sa phrase d'état, cette phrase ou "")."""
    ligne, saut, suite = texte.partition("\n")
    for m in reversed(list(CHAMPS.finditer(ligne))):
        if NUMERO.search(m[1]):
            champs = [c.strip() for c in m[1].split("|")]
            etats = [c for c in champs if ETAT.match(c)]
            reste = " | ".join(c for c in champs if c not in etats)
            return ligne[:m.start(1)] + reste + ligne[m.end(1):] + saut + suite, "".join(etats)
    return texte, ""


def _phrase_recente(x, y, z):
    """RM-901 : la version à garder d'un thème dont seule la phrase d'état a changé des deux côtés : la plus récente
    (une phrase ôtée cède à une phrase écrite ; à la même minute, le même choix des deux côtés). None : autre chose
    a changé."""
    if not (x and y and z):
        return None
    (rx, _), (ry, ey), (rz, ez) = (_sans_etat(v[0]) for v in (x, y, z))
    if (rx, x[1]) != (ry, y[1]) or (rx, x[1]) != (rz, z[1]):
        return None
    return y if ey > ez else z


def _hors(morceaux, vides=False):
    return [t.rstrip("\r\n") for k, t, _ in morceaux if not k and (vides or t.strip())]


def _coller(textes, modele):
    """Les morceaux bout à bout : aucun ne se colle au suivant, et la fin suit celle du modèle."""
    fin = "\r\n" if "\r\n" in modele else "\n"
    sortie = "".join(t if t.endswith("\n") or i == len(textes) - 1 else t + fin for i, t in enumerate(textes))
    return sortie + fin if modele.endswith("\n") and sortie and not sortie.endswith("\n") else sortie


def _place(morceaux, avant, section):
    """Où poser une task dans `section` : après la première de `avant` qui y est, sinon avant la première task de la
    section, sinon sous son titre. None : la section n'existe plus."""
    ici = {m[0]: i for i, m in enumerate(morceaux) if m[0] and m[2] == section}
    for numero in avant:
        if numero in ici:
            return ici[numero] + 1
    if ici:
        return min(ici.values())
    dedans = [i for i, m in enumerate(morceaux) if m[2] == section]
    if not dedans:
        return None if section else len(morceaux)
    i = max([i for i in dedans if morceaux[i][1].strip()] or dedans[:1]) + 1
    if TITRE.match(morceaux[i - 1][1]) and i < len(morceaux) and not morceaux[i][1].strip():
        i += 1
    return i


def fusionner(base, nous, eux):
    """(texte, []) ou (None, les numéros des tasks changées des deux côtés)."""
    if nous == eux or eux == base:
        return nous, []
    if nous == base:
        return eux, []
    mb, mn, me = _morceaux(base), _morceaux(nous), _morceaux(eux)
    b, n, e = _valeurs(mb), _valeurs(mn), _valeurs(me)
    conflits, voulu = [], {}
    for k in dict.fromkeys(list(b) + list(n) + list(e)):
        x, y, z = b.get(k), n.get(k), e.get(k)
        voulu[k] = z if y == x else y
        if y != z and x not in (y, z):
            voulu[k] = _phrase_recente(x, y, z)
            if voulu[k] is None:
                conflits.append(k)

    nb, nn, ne = _hors(mb), _hors(mn), _hors(me)
    if nn != nb and ne != nb and nn != ne:
        conflits.append("hors des tasks")
    # La mise en page vient du côté qui l'a changée ; les changements de l'autre se reposent dessus.
    nous_porte = nn != nb or (ne == nb and _hors(mn, True) != _hors(mb, True) and _hors(me, True) == _hors(mb, True))
    porteur, donneur = (mn, me) if nous_porte else (me, mn)

    # L'ordre, section par section, entre les tasks que les trois ont au même endroit : un déplacement d'une section
    # à l'autre est un changement de la task, pas de l'ordre.
    ordres = {}
    restees = [k for k in b if k in n and k in e and b[k][1] == n[k][1] == e[k][1]]
    for section in dict.fromkeys(b[k][1] for k in restees):
        avant = [k for k in restees if b[k][1] == section]
        chez_nous, chez_eux = ([m[0] for m in cote if m[0] in avant] for cote in (mn, me))
        if chez_nous != avant and chez_eux != avant and chez_nous != chez_eux:
            conflits.append("ordre (%s)" % section.lstrip("# "))
        elif chez_nous != avant or chez_eux != avant:
            ordres[section] = chez_nous if chez_nous != avant else chez_eux
    if conflits:
        return None, conflits

    sortie = []
    for k, t, s in porteur:
        if not k:
            sortie.append([k, t, s])
        elif voulu[k] and voulu[k][1] == s:
            sortie.append([k, voulu[k][0] + t[len(t.rstrip("\r\n")):], s])
    for ordre in ordres.values():
        cases = [i for i, m in enumerate(sortie) if m[0] in ordre]
        textes = {sortie[i][0]: sortie[i][1] for i in cases}
        for i, k in zip(cases, ordre):
            sortie[i] = [k, textes[k], sortie[i][2]]

    posees = {m[0] for m in sortie if m[0]}
    for rang, (k, t, s) in enumerate(donneur):
        if not k or k in posees or not voulu[k]:
            continue
        avant = [m[0] for m in reversed(donneur[:rang]) if m[0] and m[2] == s]
        i = _place(sortie, avant, s)
        if i is None:
            conflits.append(k)
            continue
        sortie.insert(i, [k, t, s])
        if i + 1 < len(sortie) and TITRE.match(sortie[i + 1][1]):
            sortie.insert(i + 1, [None, "\r\n" if "\r\n" in base else "\n", s])
    if conflits:
        return None, conflits
    return _coller([m[1] for m in sortie], "".join(m[1] for m in porteur)), []


def _enregistrements(texte):
    """Les enregistrements d'un CSV : un champ entre guillemets peut tenir sur plusieurs lignes."""
    sortie, ouvert = [], ""
    for ligne in _lignes(texte):
        ouvert += ligne
        if ouvert.count('"') % 2 == 0:
            sortie.append(ouvert)
            ouvert = ""
    return sortie + ([ouvert] if ouvert else [])


def fusionner_journal(base, nous, eux):
    """Un journal garde les lignes des deux côtés, sans conflit."""
    cle = lambda t: t.rstrip("\r\n")
    b, n, e = (_enregistrements(t) for t in (base, nous, eux))
    cb, cn, ce = (Counter(map(cle, x)) for x in (b, n, e))
    otees, neuves = cb - cn, (cn - cb) - (ce - cb)
    sortie = []
    for t in e:
        if otees[cle(t)]:
            otees[cle(t)] -= 1
        else:
            sortie.append(t)
    for t in n:
        if neuves[cle(t)]:
            neuves[cle(t)] -= 1
            sortie.append(t)
    return _coller(sortie, eux or nous)


def entrees(texte):
    """[(clé, entrée)] du registre des findings, ou None s'il est illisible. La clé d'un finding est sa task et sa ligne,
    celle d'une PR relevée son dépôt et son numéro ; le numéro `n`, lui, se donne sur chaque Mac."""
    try:
        lues = json.loads(texte) if texte.strip() else []
        if not isinstance(lues, list):
            return None
        sortie, vus = [], Counter()
        for e in lues:
            cle = (("finding", e.get("de"), e.get("brut")) if "n" in e
                   else ("pr", (e.get("depot") or "").lower(), e["pr"]))
            sortie.append(((*cle, vus[cle]), e))  # deux fois la même : la seconde a sa propre clé
            vus[cle] += 1
        return sortie
    except (ValueError, TypeError, KeyError, AttributeError):
        return None


def ecrire_entrees(liste):
    """Le texte du registre, tel que `findings.py` l'écrit."""
    return json.dumps(liste, ensure_ascii=False, indent=2) + "\n"


def fusionner_registre(base, nous, eux):
    """Le registre des deux côtés, entrée par entrée. Deux relevés d'une même PR : celui de la PR finie, puis le plus
    récent. Deux sorts différents du même finding : un conflit. Un numéro pris des deux côtés : le nôtre se refait."""
    lus = [entrees(t) for t in (base, nous, eux)]
    # Un registre vidé d'un coup est un fichier abîmé ; `[]`, lui, dit qu'il ne reste rien.
    if None in lus or base.strip() and not (nous.strip() and eux.strip()):
        return None, [REGISTRE + " illisible"]
    b, n, e = map(dict, lus)
    sans = lambda x: x and {k: v for k, v in x.items() if k != "n"}
    fini = lambda x: (x.get("etat") in ("MERGED", "CLOSED"), str(x.get("releve") or ""))
    sortie, conflits = [], []
    for cle, leur in e.items():
        avant, notre = sans(b.get(cle)), n.get(cle)
        if sans(notre) == avant or sans(notre) == sans(leur):
            garde = leur
        elif avant == sans(leur):
            garde = notre and dict(notre, **({"n": leur["n"]} if "n" in leur else {}))
        elif notre and cle[0] == "pr":
            garde = max(leur, notre, key=fini)
        elif notre:
            conflits.append("F%s" % leur["n"])
            continue
        else:
            garde = leur
        if garde:
            sortie.append(garde)
    pris = {x["n"] for x in sortie if "n" in x}
    for cle, notre in n.items():
        if cle in e or sans(notre) == sans(b.get(cle)):
            continue
        if notre.get("n") in pris:
            notre = dict(notre, n=max(pris) + 1)
        pris.update([notre["n"]] if "n" in notre else [])
        sortie.append(notre)
    return (None, conflits) if conflits else (ecrire_entrees(sortie), [])


def renumerotes(avant, apres):
    """« F1 devient F2 » : les findings que la fusion a renumérotés, d'un texte du registre à l'autre."""
    a, b = (dict(entrees(t or "") or ()) for t in (avant, apres))
    paires = [(e["n"], b[c]["n"]) for c, e in a.items() if c in b and "n" in e and e["n"] != b[c]["n"]]
    return ", ".join("F%s devient F%s" % p for p in sorted(paires))


def _fusion(chemin, base, nous, eux):
    if chemin.endswith(".csv"):
        return fusionner_journal(base, nous, eux), []
    if os.path.basename(chemin) == REGISTRE:
        return fusionner_registre(base, nous, eux)
    return fusionner(base, nous, eux)


def _lire(chemin):
    """Le texte du fichier, ses fins de ligne telles quelles ; None s'il n'existe pas."""
    try:
        with open(chemin, "rb") as f:
            return f.read().decode("utf-8", "surrogateescape")
    except FileNotFoundError:
        return None


def pilote(o, a, b, chemin):
    """`git merge-file` à notre façon : le résultat dans %A, sortie 1 en cas de conflit."""
    nous, eux = _lire(a) or "", _lire(b) or ""
    if os.path.basename(chemin) == REGISTRE:
        nous, eux = eux, nous  # %A est la version en ligne, dont les numéros restent ; %B, notre commit rejoué
    texte, conflits = _fusion(chemin, _lire(o) or "", nous, eux)
    if texte is None:
        note = os.environ.get("ROADMAP_PORTE_CONFLITS")
        if note:
            with open(note, "a", encoding="utf-8") as f:
                f.write("".join(k + "\n" for k in conflits))
        return 1
    with open(a, "wb") as f:
        f.write(texte.encode("utf-8", "surrogateescape"))
    return 0


class Refus(Exception):
    """Rien n'a bougé ; la phrase dit ce que la porte a vu."""


class Echec(Exception):
    """git a échoué en cours de route."""


def _panne(etape):
    """Pour les tests : le processus meurt là, sans rien ranger."""
    if os.environ.get("ROADMAP_PORTE_PANNE") == etape:
        os._exit(9)


def _git(dossier, *args, entree=None, conf=(), notes=None):
    """git dans `dossier`, sorties décodées sans toucher aux fins de ligne."""
    env = dict(os.environ, LC_ALL="C", GIT_TERMINAL_PROMPT="0", GIT_EDITOR=":")
    for cle in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"):
        env.pop(cle, None)
    if notes:
        env["ROADMAP_PORTE_CONFLITS"] = notes
    donnees = None if entree is None else entree.encode("utf-8", "surrogateescape")
    try:
        r = subprocess.run(["git", "-C", dossier, "-c", "core.quotePath=false"] + list(conf) + list(args),
                           input=donnees, capture_output=True, timeout=DELAI, env=env)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 124, "", "git n'a pas répondu en %d s" % DELAI)
    r.stdout, r.stderr = (x.decode("utf-8", "surrogateescape") for x in (r.stdout, r.stderr))
    return r


def _phrase(r):
    """Ce que git dit d'un échec : le refus du serveur s'il y en a un, sinon sa dernière ligne, qui est la raison
    d'un crochet du dossier : la phrase que git met après elle ne dit rien."""
    lignes = [l.strip() for l in (r.stderr + "\n" + r.stdout).split("\n") if l.strip()]
    lignes = [l for l in lignes if not l.startswith("error: failed to push some refs")] or lignes
    dites = [l for l in lignes if l.startswith(("remote:", "! [", "fatal:"))]
    return " ; ".join(dites[:3]) or (lignes[-1] if lignes else "sans message")


def _ok(dossier, *args, **kw):
    r = _git(dossier, *args, **kw)
    if r.returncode != 0:
        raise Echec("git %s : %s" % (args[0], _phrase(r)))
    return r.stdout.rstrip("\n")


def _sha(dossier, ref):
    r = _git(dossier, "rev-parse", "-q", "--verify", ref + "^{commit}")
    return r.stdout.strip() if r.returncode == 0 else None


def _depot(dossier):
    """Le dépôt où vit `dossier` (un sous-dossier convient), ou None hors de git."""
    if not os.path.isdir(dossier):
        raise Refus("le dossier %s n'existe pas" % dossier)
    r = _git(dossier, "rev-parse", "--show-toplevel", "--absolute-git-dir", "--git-common-dir", "--show-prefix")
    if r.returncode != 0:
        return None
    top, gitdir, commun, prefixe = (r.stdout.split("\n") + [""])[:4]
    commun = os.path.normpath(os.path.join(dossier, commun))
    # Où vivent les fichiers de la roadmap, depuis la racine du dépôt.
    dossiers = set()
    for base in ("", prefixe):
        try:
            with open(os.path.join(top, base, ".claude", "roadmap.json"), encoding="utf-8") as f:
                dossiers.add(os.path.normpath(os.path.join(base, json.load(f)["dir"])))
        except (OSError, ValueError, KeyError, TypeError):
            pass
    dossiers = dossiers or {prefixe.rstrip("/"), "."}
    return Depot(dossier, top, gitdir, commun, {"" if d in (".", "") else d for d in dossiers})


def _de_la_roadmap(d, chemin):
    for dossier in d.dossiers:
        pre = dossier + "/" if dossier else ""
        reste = chemin[len(pre):]
        if chemin.startswith(pre) and (reste.startswith("fiches/")
                                       or re.fullmatch(r"ROADMAP[^/]*\.(md|csv|json)", reste)):
            return True
    return False


_TENUS = {}


@contextlib.contextmanager
def verrou(dossier, attente=60):
    """Une écriture à la fois par dépôt, copies de travail comprises ; le système le rend si le processus meurt."""
    d = _depot(dossier)
    # Le dossier lui-même, ouvert en lecture : un bac à sable qui ferme `.git` ou `~/.claude` n'empêche rien.
    chemin = d.commun if d else os.path.realpath(dossier)
    cle = (os.getpid(), chemin)
    if cle in _TENUS:
        yield
        return
    try:
        f = os.open(chemin, os.O_RDONLY)
    except OSError as e:
        raise Refus("%s ne s'ouvre pas (%s) : rien n'est écrit" % (chemin, e.strerror))
    try:
        fin = time.monotonic() + attente
        while True:
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= fin:
                    raise Refus("une autre écriture tient %s depuis plus de %d s : rien n'est écrit" % (dossier, attente))
                time.sleep(0.05)
            except OSError as e:
                raise Refus("%s ne se verrouille pas (%s) : rien n'est écrit" % (chemin, e.strerror))
        _panne("verrou")
        _TENUS[cle] = True
        try:
            yield
        finally:
            del _TENUS[cle]
    finally:
        os.close(f)


def _controler(d):
    """Avant tout geste, sans rien modifier. (dépôt distant, branche de l'amont), ou None s'il n'y a rien où pousser."""
    for nom, quoi in OUVERTS:
        if os.path.exists(os.path.join(d.gitdir, nom)):
            raise Refus("%s est en cours dans %s : rien n'a bougé" % (quoi, d.top))
    if _ok(d.top, "ls-files", "-u"):
        raise Refus("des fichiers sont restés en conflit dans %s : rien n'a bougé" % d.top)
    branche = _git(d.top, "symbolic-ref", "-q", "--short", "HEAD").stdout.strip()
    if branche not in ("main", "master"):
        vu = "sur la branche %s" % branche if branche else "avec une HEAD détachée"
        raise Refus("%s est %s, pas sur main : rien n'a bougé" % (d.top, vu))
    distant, amont = (_git(d.top, "config", "--get", "branch.%s.%s" % (branche, k)).stdout.strip()
                      for k in ("remote", "merge"))
    if distant in ("", ".") or not amont:
        return None
    if "PUSH-INTERDIT" in _git(d.top, "remote", "get-url", "--push", distant).stdout:
        return None
    amont = amont[len("refs/heads/"):]
    if amont not in ("main", "master"):
        raise Refus("%s suit la branche %s, pas main : rien n'a bougé" % (d.top, amont))
    return distant, amont


def _ecrire_fichier(chemin, texte):
    """Tout ou rien : un fichier temporaire à côté, puis un renommage."""
    chemin = os.path.realpath(chemin)
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    fd, neuf = tempfile.mkstemp(prefix=".roadmap-porte-", dir=os.path.dirname(chemin))
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(texte.encode("utf-8", "surrogateescape"))
        try:
            mode = os.stat(chemin).st_mode & 0o777
        except FileNotFoundError:
            masque = os.umask(0)
            os.umask(masque)
            mode = 0o666 & ~masque
        os.chmod(neuf, mode)
        os.replace(neuf, chemin)
    finally:
        if os.path.exists(neuf):
            os.unlink(neuf)


def _noter(d, donnees):
    _ecrire_fichier(os.path.join(d.gitdir, JOURNAL), json.dumps(donnees))


def _oublier(d):
    with contextlib.suppress(FileNotFoundError):
        os.unlink(os.path.join(d.gitdir, JOURNAL))


def _ecarter_journal(d, pourquoi):
    garde = os.path.join(d.gitdir, "%s.%s" % (JOURNAL, time.strftime("%Y%m%d-%H%M%S")))
    os.replace(os.path.join(d.gitdir, JOURNAL), garde)
    return "Une écriture coupée n'a pas été reprise (%s) : elle est gardée dans %s." % (pourquoi, garde)


def _enregistrer(d, donnees):
    """Le commit exact (RM-740) ; rend son sha, ou None s'il n'y avait rien à enregistrer."""
    avant = _sha(d.top, "HEAD")
    tmp = tempfile.mkdtemp(prefix="roadmap-commit-")
    try:
        commit_exact.commit(dict(donnees, dir=d.top), tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    apres = _sha(d.top, "HEAD")
    return apres if apres != avant else None


def _defaire(dossier, fichiers):
    """Rend leur texte d'avant aux fichiers que l'écriture a posés."""
    for f in fichiers:
        complet = os.path.join(dossier, f["path"])
        if _lire(complet) == f["after"]:
            if f["before"] is None:
                os.unlink(complet)
            else:
                _ecrire_fichier(complet, f["before"])


def _finir(d):
    """L'écriture ou l'avance qu'une panne a coupée ; rend ce qu'il faut en dire."""
    brut = _lire(os.path.join(d.gitdir, JOURNAL))
    if brut is None:
        return ""
    try:
        journal = json.loads(brut)
        if "avance" in journal:
            return _appliquer(d, journal["avance"])
        donnees = journal["ecriture"]
        fichiers = donnees["files"]
    except (ValueError, KeyError, TypeError):
        return _ecarter_journal(d, "journal illisible")
    tete = _sha(d.top, "HEAD")
    for f in fichiers:
        permis = (f["before"], f["after"])
        disque = _lire(os.path.join(d.top, f["path"]))
        enregistre = commit_exact.entry(d.top, tete, f["path"])[1]
        if disque not in permis or enregistre not in [None if t is None else commit_exact.blob(d.top, f["path"], t)
                                                      for t in permis]:
            return _ecarter_journal(d, "%s a changé depuis" % f["path"])
    for f in fichiers:
        _ecrire_fichier(os.path.join(d.top, f["path"]), f["after"])
    try:
        _enregistrer(d, donnees)
    except (Echec, commit_exact.Refused) as e:
        _defaire(d.top, fichiers)  # sinon chaque écriture suivante buterait sur la même
        return _ecarter_journal(d, str(e))
    _oublier(d)
    return "Une écriture coupée a été achevée."


def _menage(d):
    """Les copies qu'une panne a laissées : les nôtres seulement, et de ce dépôt."""
    for bloc in _ok(d.top, "worktree", "list", "--porcelain").split("\n\n"):
        lignes = bloc.split("\n")
        chemin = lignes[0][len("worktree "):]
        if os.path.basename(chemin).startswith(COPIE) and "detached" in lignes:
            _git(d.top, "worktree", "remove", "--force", "--force", chemin)
            shutil.rmtree(chemin, ignore_errors=True)
            with contextlib.suppress(OSError):
                os.unlink(chemin + ".attrs")


def _changes(d, vieux, neuf):
    """[(chemin, lettre, (mode, objet) d'avant, (mode, objet) d'après)]."""
    champs = _ok(d.top, "diff-tree", "-r", "-z", "--no-renames", vieux, neuf).split("\0")
    sortie = []
    for meta, chemin in zip(champs[0::2], champs[1::2]):
        ma, mb, a, b, lettre = meta[1:].split()
        sortie.append((chemin, lettre, (ma, a), (mb, b)))
    return sortie


def _index(d, chemin):
    """(mode, objet) du fichier dans l'index, ou None."""
    r = _ok(d.top, "--literal-pathspecs", "ls-files", "-s", "-z", "--", chemin).split("\0")[0]
    return tuple(r.split("\t")[0].split()[:2]) if r else None


def _ranger(d, chemin, entree):
    """Pose `entree` (ou retire le chemin) dans l'index ; un index tenu un instant s'attend."""
    args = ["--add", "--cacheinfo", "%s,%s,%s" % (entree[0], entree[1], chemin)] if entree else ["--force-remove", "--",
                                                                                               chemin]
    _insister(d, "update-index", *args)


def _insister(d, *args):
    for essai in range(20):
        r = _git(d.top, *args)
        if r.returncode == 0:
            return
        if "index.lock" not in r.stderr:
            break
        time.sleep(0.1)
    raise Echec("git %s : %s" % (args[0], _phrase(r)))


def _objet_du_disque(d, chemin):
    if not os.path.isfile(os.path.join(d.top, chemin)):
        return None
    return _ok(d.top, "hash-object", "--", chemin)


def _avancer(d, vieux, neuf):
    """Mène le dossier de `vieux` à `neuf` sans perdre ce qui n'est pas enregistré. Rend "" ou pourquoi il n'avance pas."""
    _git(d.top, "update-index", "-q", "--refresh")
    sales = set()
    for cache in ((), ("--cached",)):
        sales.update(_ok(d.top, "diff-index", "-z", "--name-only", "--no-renames", *cache, vieux).split("\0"))
    montrer = lambda rev, chemin: _ok_brut(d, "cat-file", "--filters", "%s:%s" % (rev, chemin))
    disque, index = {}, {}
    for chemin, lettre, (_, ancien), (mode, sha) in _changes(d, vieux, neuf):
        sur_disque = _objet_du_disque(d, chemin)
        range_ = _index(d, chemin)
        existe = os.path.lexists(os.path.join(d.top, chemin))
        if lettre == "A" and existe and range_ is None and sur_disque != sha:
            if not (_de_la_roadmap(d, chemin) and chemin.endswith((".csv", REGISTRE))):
                return "%s existe ici sans être suivi par git" % chemin
            # Le premier relevé de chaque Mac crée ces fichiers : les deux se joignent (RM-898).
            ici = _lire(os.path.join(d.top, chemin))
            texte, conflits = _fusion(chemin, "", ici or "", montrer(neuf, chemin))
            if texte is None:
                return "%s n'est pas suivi par git et ne se joint pas à celui en ligne (%s)" % (chemin, ", ".join(conflits))
            disque[chemin] = {"avant": ici, "apres": texte}
            continue
        if chemin not in sales or (lettre == "D" and not existe):
            continue
        a_fusionner = sur_disque != sha
        prepare = range_ is None or range_[1] not in (ancien, sha)
        if lettre != "M" or range_ is None:
            if a_fusionner or prepare and range_ is not None:
                return "%s a un changement pas enregistré" % chemin
            continue
        if not (a_fusionner or prepare):
            continue
        if not (_de_la_roadmap(d, chemin) and chemin.endswith((".md", ".csv", REGISTRE))):
            return "%s a un changement pas enregistré" % chemin
        base, eux = montrer(vieux, chemin), montrer(neuf, chemin)
        if a_fusionner:
            ici = _lire(os.path.join(d.top, chemin))
            texte, conflits = _fusion(chemin, base, ici or "", eux)
            if ici is None or texte is None:
                return "une ligne pas enregistrée dans %s porte sur la même task (%s)" % (chemin, ", ".join(conflits))
            disque[chemin] = {"avant": ici, "apres": texte}
        if prepare:
            texte, conflits = _fusion(chemin, base, _ok_brut(d, "cat-file", "blob", range_[1]), eux)
            if texte is None:
                return "une ligne indexée dans %s porte sur la même task (%s)" % (chemin, ", ".join(conflits))
            index[chemin] = (mode, _ok(d.top, "hash-object", "-w", "--stdin", "--path=" + chemin, entree=texte))
    avance = {"vieux": vieux, "neuf": neuf, "disque": disque, "index": index}
    _noter(d, {"avance": avance})
    return _appliquer(d, avance)


def _ok_brut(d, *args):
    """La sortie entière, dernière fin de ligne comprise."""
    r = _git(d.top, *args)
    if r.returncode != 0:
        raise Echec("git %s : %s" % (args[0], _phrase(r)))
    return r.stdout


def _appliquer(d, avance):
    """L'avance notée au journal ; refaite telle quelle après une panne."""
    vieux, neuf = avance["vieux"], avance["neuf"]
    tete = _sha(d.top, "HEAD")
    if tete == vieux:
        _git(d.top, "update-index", "-q", "--refresh")
        anciens = {}
        try:
            for chemin, lettre, _, apres in _changes(d, vieux, neuf):
                # read-tree laisse tranquille un fichier dont l'index porte déjà la version d'arrivée.
                if chemin in avance["disque"] or chemin in avance["index"] or _objet_du_disque(d, chemin) == apres[1]:
                    anciens[chemin] = _index(d, chemin)
                    _ranger(d, chemin, apres)
                elif lettre == "D" and not os.path.lexists(os.path.join(d.top, chemin)):
                    anciens[chemin] = _index(d, chemin)
                    _ranger(d, chemin, None)
            _insister(d, "read-tree", "-m", "-u", vieux, neuf)
            _panne("avance-arbre")
            r = _git(d.top, "update-ref", "-m", "roadmap: porte", "HEAD", neuf, vieux)
            if r.returncode != 0:
                _insister(d, "read-tree", "-m", "-u", neuf, vieux)
                raise Echec(_phrase(r))
        except Echec as e:
            for chemin, entree in anciens.items():
                _ranger(d, chemin, entree)
            _oublier(d)
            return str(e)
    elif tete is None or _git(d.top, "merge-base", "--is-ancestor", neuf, tete).returncode != 0:
        _oublier(d)
        return "la branche a changé entre-temps"
    _panne("avance-milieu")
    reste = ""
    for chemin, textes in avance["disque"].items():
        complet = os.path.join(d.top, chemin)
        ici = _lire(complet)
        if ici == textes["apres"]:
            continue
        texte = textes["apres"] if ici == textes["avant"] else _fusion(chemin, textes["avant"], ici or "",
                                                                      textes["apres"])[0]
        if texte is None:
            reste = "%s a changé pendant l'avance : à relire à la main" % chemin
        else:
            _ecrire_fichier(complet, texte)
    for chemin, (mode, sha) in avance["index"].items():
        actuel = _index(d, chemin)
        arrivee = commit_exact.entry(d.top, neuf, chemin)[1]
        if actuel and actuel[1] == arrivee:
            _ranger(d, chemin, (mode, sha))
    _oublier(d)
    _panne("avance")
    return reste


def _rejouer(d, sommet, commits):
    """Les commits en attente reposés sur `sommet`, un par un, dans une copie à part. Rend (tête, mis de côté)."""
    copie = tempfile.mkdtemp(prefix=COPIE)
    attributs, notes = copie + ".attrs", copie + ".conflits"
    _ecrire_fichier(attributs, "ROADMAP.md merge=roadmap\nROADMAP-fait.md merge=roadmap\nROADMAP*.csv merge=roadmap\n"
                     + REGISTRE + " merge=roadmap\n")
    pilote_git = " ".join(shlex.quote(x).replace("%", "%%") for x in (sys.executable, "-I", os.path.abspath(__file__)))
    # Les hooks du dépôt valent pour le commit d'origine et pour le push, pas pour le rejouer.
    conf = ("-c", "core.hooksPath=" + os.devnull, "-c", "core.attributesFile=" + attributs, "-c", "rerere.enabled=false",
            "-c", "merge.roadmap.driver=%s fusion %%O %%A %%B %%P" % pilote_git)
    ecartes = []
    try:
        _ok(d.top, "worktree", "add", "-q", "--detach", copie, sommet, conf=conf)
        for c in commits:
            r = _git(copie, "cherry-pick", "--allow-empty", c, conf=conf, notes=notes)
            if r.returncode == 0:
                continue
            if _ok(copie, "ls-files", "-u"):
                sujet = _ok(d.top, "log", "-1", "--format=%s", c)
                touches = _ok(d.top, "diff-tree", "-r", "-z", "--root", "--no-commit-id", "--name-only", c).split("\0")
                code = [f for f in touches if f and not _de_la_roadmap(d, f) and not CAPTURE.search(f)]
                if code:
                    raise Refus("le commit « %s » touche %s et entre en conflit avec la version en ligne : rien n'a "
                                "bougé, à régler à la main" % (sujet, ", ".join(code)))
                _ok(d.top, "update-ref", "refs/roadmap/ecartees/" + c, c)
                ecartes.append({"sha": c, "sujet": sujet, "taches": sorted(set((_lire(notes) or "").split("\n")) - {""})})
            elif _git(copie, "diff", "--cached", "--quiet").returncode != 0 or _sha(copie, "CHERRY_PICK_HEAD") is None:
                raise Echec("git cherry-pick : %s" % _phrase(r))
            # Vide : déjà arrivé en face (une panne après le push). En conflit : mis de côté.
            _ok(copie, "cherry-pick", "--skip", conf=conf)
            with contextlib.suppress(FileNotFoundError):
                os.unlink(notes)
        tete = _ok(copie, "rev-parse", "HEAD")
        _panne("rejeu")
        return tete, ecartes
    finally:
        _git(d.top, "worktree", "remove", "--force", copie)
        shutil.rmtree(copie, ignore_errors=True)
        for f in (attributs, notes):
            with contextlib.suppress(OSError):
                os.unlink(f)


def _deja_ecarte(d, c):
    """Un commit mis de côté par un passage précédent, que le dossier porte encore."""
    parent = _sha(d.top, c + "^")
    numeros = set()
    for chemin, *_ in _changes(d, parent, c) if parent else ():
        if chemin.endswith(".md") and _de_la_roadmap(d, chemin):
            a, b = (_valeurs(_morceaux(_git(d.top, "show", "%s:%s" % (rev, chemin)).stdout)) for rev in (parent, c))
            numeros.update(k for k in {**a, **b} if a.get(k) != b.get(k))
    return {"sha": c, "sujet": _ok(d.top, "log", "-1", "--format=%s", c), "taches": sorted(numeros)}


def _dire(etat, ecartes, miens, *notes):
    """La réponse, avec ce qui a été mis de côté : jamais en silence."""
    phrases = [n for n in notes if n]
    liste = []
    for e in ecartes:
        phrases.append("Mis de côté, la même task ayant changé des deux côtés%s : « %s », gardé sous "
                       "refs/roadmap/ecartees/%s." % (" (%s)" % ", ".join(e["taches"]) if e["taches"] else "",
                                                      e["sujet"], e["sha"]))
        liste.append({"sha": e["sha"], "sujet": e["sujet"], "mien": e["sha"] in miens})
    if etat == "poussee" and any(e["mien"] for e in liste):
        etat = "a_relire"
    if etat == "en_attente" and miens and set(miens) <= {e["sha"] for e in liste}:
        etat = "refusee"  # rien de l'appelant n'attend : ce qui est mis de côté ne partira pas
    return Reponse(etat, " ".join(phrases), liste)


def _synchroniser(d, amont, miens, tirer=True):
    """Fait partir ce qui attend, sur la dernière version, puis avance le dossier. Sans `tirer`, le premier essai
    pousse tel quel : l'appelant vient de tirer, et seul un refus fait relire l'origin."""
    distant, branche = amont
    refus, fin = "", time.monotonic() + DELAI
    for essai in range(ESSAIS + (not tirer)):
        # Un échange muet ou trop lent ne se retente pas : l'appelant reçoit sa réponse avant de se lasser.
        if essai and time.monotonic() > fin:
            break
        r = _git(d.top, "fetch", "-q", distant, branche) if tirer or essai else None
        sommet, tete = _ok(d.top, "rev-parse", "@{u}"), _ok(d.top, "rev-parse", "HEAD")
        attente = _ok(d.top, "rev-list", "--reverse", "--topo-order", "%s..%s" % (sommet, tete)).split()
        retard = _ok(d.top, "rev-list", "--count", "%s..%s" % (tete, sommet)) != "0"
        # Ceux qu'un passage précédent a déjà réglés sans pouvoir avancer le dossier ne se rejouent pas.
        a_partir = [c for c in attente if not _sha(d.top, "refs/roadmap/reglees/" + c)]
        ecartes = {c: _deja_ecarte(d, c) for c in attente
                   if c not in a_partir and _sha(d.top, "refs/roadmap/ecartees/" + c)}
        deja = list(ecartes.values())
        if r and r.returncode != 0:
            return _dire("en_attente", deja, miens, "GitHub injoignable (%s)." % _phrase(r))
        cible = tete
        if retard:
            if attente and _ok(d.top, "rev-list", "--merges", "%s..%s" % (sommet, tete)):
                raise Refus("un commit de fusion attend dans %s et la version en ligne a avancé : à régler à la main" % d.top)
            cible = sommet
            if a_partir:
                cible, mis = _rejouer(d, sommet, a_partir)
                ecartes.update((e["sha"], e) for e in mis)
        if cible != sommet:
            r = _git(d.top, "push", "-q", distant, "%s:refs/heads/%s" % (cible, branche))
            if r.returncode != 0:
                refus = _phrase(r)
                if r.returncode == 124:
                    break
                continue
            _panne("push")
        for c in a_partir:  # écarté à un essai d'avant, parti à celui-ci
            if c not in ecartes and _sha(d.top, "refs/roadmap/ecartees/" + c):
                _git(d.top, "update-ref", "-d", "refs/roadmap/ecartees/" + c)
        registres = [c for c, *_ in _changes(d, tete, cible) if os.path.basename(c) == REGISTRE and _de_la_roadmap(d, c)] \
            if retard else []
        avant = {c: _lire(os.path.join(d.top, c)) for c in registres}
        raison = _avancer(d, tete, cible) if retard else ""
        refaits = ", ".join(filter(None, (renumerotes(avant[c], _git(d.top, "show", "%s:%s" % (cible, c)).stdout if raison
                                                      else _lire(os.path.join(d.top, c))) for c in registres)))
        for c in attente:
            ref = "refs/roadmap/reglees/" + c
            if raison:
                _ok(d.top, "update-ref", ref, c)
            elif _sha(d.top, ref):
                _git(d.top, "update-ref", "-d", ref)
        r = _dire("poussee", list(ecartes.values()), miens, "Poussée." if cible != sommet else "",
                  "Numéros de findings refaits, déjà pris en ligne : %s." % refaits if refaits else "",
                  "Le dossier n'a pas avancé : %s." % raison if raison else "")
        # Le disque porte encore le changement mis de côté : le relire ferait croire qu'il est passé.
        return r._replace(etat="refusee") if raison and r.etat == "a_relire" else r
    return _dire("en_attente", deja, miens, "Push refusé (%s) : la ligne reste enregistrée dans %s jusqu'au prochain envoi "
                 "accepté." % (refus.rstrip("."), d.top))


def envoyer(dossier, pousser=True, miens=()):
    """Finit l'écriture coupée, fait partir les commits en attente. `miens` : ceux de l'appelant."""
    try:
        with verrou(dossier):
            d = _depot(dossier)
            if d is None:
                return Reponse("locale", "Hors de git : rien à envoyer.", [])
            amont = _controler(d)
            _menage(d)
            note = _finir(d)
            if not amont or not pousser:
                return _dire("locale", [], miens, note)
            try:
                r = _synchroniser(d, amont, set(miens))
            except Echec as e:
                return _dire("en_attente", [], miens, note, "Pas poussée : %s." % e)
            return r._replace(texte=" ".join(x for x in (note, r.texte) if x))
    except (Refus, Echec, commit_exact.Refused, OSError) as e:
        return Reponse("refusee", _refus(e), [])


def _refus(e):
    if isinstance(e, OSError):
        return "Impossible d'écrire %s (%s) : rien n'est écrit." % (e.filename, e.strerror)
    return "%s." % str(e).rstrip(".")


def ecrire(donnees):
    """Écrit, enregistre et pousse des textes donnés, si l'appelant a lu la dernière version."""
    for nom, texte in [(f["path"], f["after"]) for f in donnees["files"]] + [("le message", donnees["message"])]:
        try:
            texte.encode("utf-8", "surrogateescape")
        except UnicodeEncodeError:  # un emoji coupé en deux : à mi-chemin, il bloquerait les écritures suivantes
            return Reponse("refusee", "%s porte un caractère qui ne s'enregistre pas : rien n'est écrit." % nom, [])
    try:
        with verrou(donnees["dir"]):
            return _ecrire(donnees)
    except (Refus, Echec, commit_exact.Refused, OSError) as e:
        return Reponse("refusee", _refus(e), [])


def _ecrire(donnees):
    dossier, fichiers = donnees["dir"], donnees["files"]
    d = _depot(dossier)
    racine = os.path.realpath(d.top if d else dossier)
    for f in fichiers:
        if not os.path.realpath(os.path.join(dossier, f["path"])).startswith(racine + os.sep):
            raise Refus("%s sort de %s" % (f["path"], racine))
    perime = lambda: ["%s a changé depuis ta lecture : rien n'est écrit." % f["path"] for f in fichiers
                      if _lire(os.path.join(dossier, f["path"])) != f["before"]][:1]
    if d is None:
        vieux = perime()
        if vieux:
            return Reponse("a_relire", vieux[0], [])
        try:
            for f in fichiers:
                _ecrire_fichier(os.path.join(dossier, f["path"]), f["after"])
        except OSError:
            _defaire(dossier, fichiers)
            raise
        return Reponse("locale", "Écrite.", [])
    amont = _controler(d)
    _menage(d)
    note = _finir(d)
    avant = _synchroniser(d, amont, set()) if amont else _dire("locale", [], ())
    ecartes = list(avant.ecartes)
    # Ce que la synchronisation a fait se dit, quelle que soit la suite.
    dits = [note, avant.texte if ecartes or "pas avancé" in avant.texte else ""]
    repondre = lambda etat, *plus: Reponse(etat, " ".join(dict.fromkeys(x for x in dits + list(plus) if x)), ecartes)
    vieux = perime()
    if vieux:
        return repondre("a_relire", *vieux)
    prefixe = os.path.relpath(os.path.realpath(dossier), racine)
    du_haut = lambda p: os.path.normpath(os.path.join(prefixe, p))
    donnees = {"dir": d.top, "message": donnees["message"], "extra": [du_haut(p) for p in donnees.get("extra") or []],
               "files": [dict(f, path=du_haut(f["path"])) for f in fichiers]}
    tete = _sha(d.top, "HEAD")
    for f in donnees["files"]:
        lu = None if f["before"] is None else commit_exact.blob(d.top, f["path"], f["before"])
        if commit_exact.entry(d.top, tete, f["path"])[1] != lu:
            return repondre("refusee", "%s a un changement pas enregistré (une autre session) : rien n'est écrit."
                            % f["path"])
    _noter(d, {"ecriture": donnees})
    _panne("journal")
    try:
        for f in donnees["files"]:
            _ecrire_fichier(os.path.join(d.top, f["path"]), f["after"])
        _panne("disque")
        notre = _enregistrer(d, donnees)
    except (Echec, commit_exact.Refused, OSError):
        _defaire(d.top, donnees["files"])
        _oublier(d)
        raise
    _panne("commit")
    _oublier(d)
    if not amont:
        return repondre("locale", "Enregistrée.")
    if avant.etat == "en_attente":  # inutile de redemander dans la seconde
        return repondre("en_attente", "Enregistrée ici, elle partira avec la suivante.", avant.texte)
    try:
        r = _synchroniser(d, amont, {notre}, tirer=False)
    except Refus as e:
        return repondre("en_attente", "Enregistrée ici, mais pas partie : %s." % e)
    except (Echec, OSError) as e:
        return repondre("en_attente", "Enregistrée ici, elle partira avec la suivante : %s." % e)
    if "pas avancé" in r.texte:  # toujours retenu : la seconde réponse redit la première
        ecartes, dits[1] = [e for e in ecartes if e["sha"] not in {x["sha"] for x in r.ecartes}], ""
    ecartes += r.ecartes
    if r.etat == "en_attente":
        return repondre("en_attente", "Enregistrée ici, elle partira avec la suivante.", r.texte)
    return repondre(r.etat, r.texte)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["fusion"] and len(argv) == 5:
        return pilote(*argv[1:])
    p = argparse.ArgumentParser(description="La porte d'écriture de la roadmap (RM-897).")
    sous = p.add_subparsers(dest="geste", required=True)
    s = sous.add_parser("envoyer")
    s.add_argument("dossier")
    s.add_argument("--sans-pousser", action="store_true")
    s.add_argument("--miens", nargs="*", default=[], metavar="SHA")
    s.add_argument("--json", action="store_true", dest="en_json")
    s = sous.add_parser("ecrire")
    s.add_argument("--json", action="store_true", dest="en_json")
    a = p.parse_args(argv)
    # `commit_exact.py` lance git avec notre environnement.
    os.environ.update(LC_ALL="C", GIT_TERMINAL_PROMPT="0")
    for cle in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"):
        os.environ.pop(cle, None)
    try:
        if a.geste == "envoyer":
            r = envoyer(a.dossier, not a.sans_pousser, a.miens)
        else:
            r = ecrire(json.loads(sys.stdin.buffer.read().decode("utf-8", "surrogateescape")))
    except Exception as e:  # une phrase à l'appelant, jamais une trace
        r = Reponse("refusee", "La porte a échoué (%s : %s)." % (type(e).__name__, e), [])
    code = CODES[r.etat]
    if a.en_json:
        print(json.dumps(dict(r._asdict(), code=code)))
    else:
        print(r.texte or "Rien à faire.", file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
