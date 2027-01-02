#!/usr/bin/env python3
"""Le livreur (RM-881) : une PR prête et verte va jusqu'à sa ligne close sans un appel d'IA.

  python3 livrer_serie.py deposer DOSSIER (--pr N | --branche B) [--id ID] [--session S] [--maestro M] [--relue SHA]
  python3 livrer_serie.py relancer DOSSIER [--en-ligne-bonne]
  python3 livrer_serie.py lire DOSSIER [--json]
  python3 livrer_serie.py remis DOSSIER --cle C
  python3 livrer_serie.py arreter DOSSIER

`deposer` met la PR en file et lance le livreur détaché s'il ne tourne pas, sans aucun appel réseau. `--relue SHA` (les 40
hexadécimaux) : le gardien a jugé, à cette tête, ce que la PR disait pas lancé ou pas prouvé, et le code du contrôle ou
de la publication qu'elle change (`livraison.relire`) ; une tête poussée ensuite perd l'accord. `relancer` reprend un
livreur mort, une série arrêtée (`arreter`) ou une main rouge ; `--en-ligne-bonne` : le gardien a vu lui-même que la mise
en ligne est bonne, elle ne se vérifie pas une seconde fois. L'état est `DOSSIER/.git/roadmap-livraison.json`, que le
panneau lit et relaie ; le journal des PR livrées `roadmap-livraison.tsv`, la sortie du livreur `roadmap-livraison.log`,
son verrou `roadmap-livraison.lock`. Les réglages sont la clé `livraison` de `.claude/roadmap.json` (`livraison.py`).

Deux formes de réglages. `suite` et `publier` (RM-881) : les PR prêtes se fusionnent ensemble, puis la suite, puis la
publication. `avant` (RM-894), pour un projet où fusionner met en prod : une PR à la fois, le contrôle complet passe sur
l'état qui sera fusionné, puis la fusion, puis la réponse de la mise en ligne (`en_ligne`) avant de clore. DOSSIER est
toujours celui de la roadmap ; `code` nomme le clone du code quand il vit dans un autre dépôt.

Jamais fusionnée : une PR d'un autre dépôt (fork), ni une PR qu'un mot de Maestro ou du gardien retient
(`livraison.retenue`, `--relue` ne la lève pas), ni une PR dont la « prête » ne vaut plus pour sa tête
(`livraison.perimee`) ; les deux se relisent juste avant la fusion. Le champ `session` d'un message au
gardien ou à Maestro porte le Maestro de la PR (`--maestro`) quand il est connu.

Codes : 0 fait ; 2 dossier ou arguments ; 4 projet pas inscrit (ni réglages ni dépôt GitHub).

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import contextlib
import datetime
import fcntl
import fnmatch
import json
import os
import re
import shlex
import signal
import subprocess
import sys
import tempfile
import threading
import time
import zlib

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "..", "..", "tasks", "scripts"), os.path.join(ICI, "..", "..", "audit", "scripts")]
sys.path.append(os.path.join(ICI, "..", "..", "..", "scripts"))
import audit  # noqa: E402
import controle_prete  # noqa: E402
import copie_gardien  # noqa: E402
import findings  # noqa: E402
import livraison  # noqa: E402
import mesures  # noqa: E402
import numeros  # noqa: E402
import porte  # noqa: E402
import prise_pr  # noqa: E402
import serie_main  # noqa: E402
import suite_cloud  # noqa: E402
import suivi_cloud  # noqa: E402
import tasks  # noqa: E402

FICHIER = os.path.abspath(__file__)
ETAT, VERROU_ETAT = "roadmap-livraison.json", "roadmap-livraison.etat.lock"
VERROU, JOURNAL, SORTIE = "roadmap-livraison.lock", "roadmap-livraison.tsv", "roadmap-livraison.log"
CHEMINS_EN_PLUS = ("/opt/homebrew/bin", "/usr/local/bin")
BATTEMENT, PAS_DE_VEILLE = 30, 5  # s
ESSAIS_FUSION, PAUSE_FUSION = 5, 10  # `mergeable` se lit à null juste après une fusion
RECONTROLES = 3  # une tête qui change sans cesse sous le livreur
ESSAIS_GITHUB, ESSAIS_PUBLICATION, MINUTE = 10, 3, 60
OCCUPE = "une autre opération sur le dépôt est en cours"  # le refus de `release.py` qui se réessaie
DELAI, DELAI_LONG = 120, 3600  # s : une commande ordinaire ; la publication, et la suite au moins
DELAI_EN_LIGNE = 2 * 3600  # s : la commande attend elle-même que la mise en ligne ait assez tourné
ATTENTE_MAX = 4 * 3600  # s : l'attente dans la file des tests du Mac, comptée à part du délai
COUPEE = 124  # le code d'une commande arrêtée à son délai, comme `timeout`
# La place dans la file des tests du Mac, comme la pose le hook Bash (`queuedCommand`) : en voie 0, celle de `main`.
FILE_DU_MAC = os.path.normpath(os.path.join(ICI, "..", "..", "..", "scripts", "one-at-a-time.sh"))
A_SA_PLACE = ('file="$1"; nom="$2"; shift 2; ROADMAP_QUEUE_LANE=0 ROADMAP_QUEUE_FOR="$nom" "$file" take $$ "$nom" >&2; '
              '"$@"; code=$?; "$file" give $$ >&2; exit $code')
PUBLIE = re.compile(r"Publié : \S+ (\d+\.\d+\.\d+)")
GARDER_OUVERTE = re.compile(r"^\W*garder la ligne ouverte\b\W*", re.I)  # le `reste` d'une task permanente


def chemin(depot, nom):
    return os.path.join(depot, ".git", nom)


def charger(depot):
    """L'état, absent ou illisible : vide."""
    try:
        with open(chemin(depot, ETAT), encoding="utf-8") as f:
            lu = json.load(f)
    except (OSError, ValueError):
        lu = {}
    lu = lu if isinstance(lu, dict) else {}
    for cle, vide in (("file", []), ("serie", None), ("livreur", None), ("messages", []), ("arret", False)):
        lu.setdefault(cle, vide)
    return lu


@contextlib.contextmanager
def modifier(depot):
    """L'état sous son verrou, réécrit par remplacement atomique. Ne pas l'imbriquer."""
    with open(chemin(depot, VERROU_ETAT), "w") as verrou:
        fcntl.flock(verrou, fcntl.LOCK_EX)
        etat = charger(depot)
        yield etat
        temporaire = "%s.%d.tmp" % (chemin(depot, ETAT), os.getpid())
        with open(temporaire, "w", encoding="utf-8") as f:
            json.dump(etat, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(temporaire, chemin(depot, ETAT))


def verrou_du_livreur(depot):
    """Le fichier verrouillé tant qu'un livreur vit, ou None s'il est déjà tenu."""
    f = open(chemin(depot, VERROU), "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    return f


def executer(cmd, cwd, delai=None, veiller=None):
    """(code, sortie, erreurs) de `cmd`, sans shell, dans son propre groupe de processus. `veiller` est appelé toutes
    les 5 s ; vrai, la commande est arrêtée et le code vaut None. Au-delà du délai : `COUPEE`. L'attente d'une place
    dans la file des tests du Mac n'use pas le délai (`ATTENTE_MAX` au plus) : le 27/12, 49 min derrière d'autres
    suites ont fait dire rouge une suite que rien n'avait fait échouer (RM-888)."""
    with tempfile.TemporaryFile() as sortie, tempfile.TemporaryFile() as erreurs:
        try:
            p = subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=sortie, stderr=erreurs,
                                 start_new_session=True)
        except OSError as e:
            return 127, "", str(e)
        vu, reste, attente, code = time.monotonic(), delai or DELAI, ATTENTE_MAX, None
        try:
            while True:
                try:
                    code = p.wait(timeout=PAS_DE_VEILLE)
                    break
                except subprocess.TimeoutExpired:
                    if veiller and veiller():
                        break
                    ecoule, vu = time.monotonic() - vu, time.monotonic()
                    if _en_file(p.pid):
                        attente -= ecoule
                    else:
                        reste -= ecoule
                    if reste < 0 or attente < 0:
                        code = COUPEE
                        break
        finally:
            _tuer(p)

        def lu(f):
            f.seek(0)
            return f.read().decode("utf-8", "replace")

        return code, lu(sortie), lu(erreurs)


def en_file(nom, commande):
    """`commande` à sa place dans la file des tests du Mac ; son code de sortie ne change pas."""
    return ["bash", "-c", A_SA_PLACE, "bash", FILE_DU_MAC, nom] + commande


def _en_file(groupe):
    """Vrai si un processus du groupe attend sa place dans la file du Mac (`one-at-a-time.sh`, un ticket par attente,
    nommé `<voie>-<horodatage>-<pid>`)."""
    racine = os.environ.get("ROADMAP_LOCKS_DIR") or os.path.expanduser("~/.claude/locks")
    cle = re.sub(r"[^A-Za-z0-9._-]", "_", os.environ.get("ROADMAP_QUEUE_KEY") or "mac")
    try:
        tickets = os.listdir(os.path.join(racine, "heavy-tests", cle, "queue"))
    except OSError:
        return False
    for ticket in tickets:
        try:
            if os.getpgid(int(ticket.rsplit("-", 1)[-1])) == groupe:
                return True
        except (ValueError, OverflowError, OSError):  # un autre fichier, ou un ticket dont le processus est mort
            pass
    return False


def _tuer(p):
    """Arrête le groupe de `p` s'il tourne encore."""
    for signe in (signal.SIGTERM, signal.SIGKILL):
        if p.poll() is not None:
            return
        try:
            os.killpg(p.pid, signe)
            p.wait(timeout=10)
        except (OSError, subprocess.TimeoutExpired):
            pass


def lancer_livreur(depot):
    """Le livreur, détaché de l'app : il survit à sa fermeture."""
    chemins = os.environ.get("PATH", "").split(os.pathsep)
    env = dict(os.environ, ROADMAP_QUEUE_DETACHED="1",
               PATH=os.pathsep.join([c for c in CHEMINS_EN_PLUS if c not in chemins] + chemins))
    with open(chemin(depot, SORTIE), "a") as sortie:
        subprocess.Popen([sys.executable, FICHIER, "tourner", depot], env=env, cwd=depot, stdin=subprocess.DEVNULL,
                         stdout=sortie, stderr=sortie, start_new_session=True)


def _lancer_si_absent(depot, lancer):
    verrou = verrou_du_livreur(depot)
    if verrou:
        verrou.close()
        lancer(depot)


def _lignes(depot):
    for rel in (os.path.join("roadmap", "ROADMAP.md"), "ROADMAP.md"):
        try:
            with open(os.path.join(depot, rel), encoding="utf-8") as f:
                return serie_main.lignes_roadmap(f.read(), numeros.prefixe_du_projet(depot))
        except OSError:
            pass
    return {}


def _deja_livree(depot, pr):
    try:
        with open(chemin(depot, JOURNAL), encoding="utf-8") as f:
            return any(l.split("\t")[0] == str(pr) for l in f)
    except OSError:
        return False


def deposer(depot, pr, branche, id_, session, maestro, relue, maintenant):
    """Met la PR en file (une entrée par PR)."""
    if not id_ and branche:
        id_ = next((i for i, l in _lignes(depot).items() if l["cles"].get("branche") == branche), "")
    neuve = {"pr": pr, "branche": branche, "id": id_, "session": session, "maestro": maestro, "relue": relue,
             "depose": maintenant}

    def meme(e):
        return (pr and e.get("pr") == pr) or (branche and e.get("branche") == branche)

    with modifier(depot) as etat:
        connue = next((e for e in etat["file"] + (etat["serie"] or {}).get("prs", []) if meme(e)), None)
        if connue is None:
            etat["file"].append(neuve)
        else:
            connue.update({k: v for k, v in neuve.items() if v and k != "depose"})
            connue.pop("task", None)  # redéposée : sa task se relit


def _coupee(serie):
    return serie["etape"] == "rouge" and bool(serie.get("coupee"))


def _resume(etat):
    serie = etat["serie"]
    lignes = ["En file : %s" % (", ".join("PR %s" % e["pr"] if e["pr"] else e["branche"] for e in etat["file"]) or "rien")]
    lignes.append("Série : %s" % ("%s, PR %s" % ("délai dépassé" if _coupee(serie) else serie["etape"], ", ".join(str(p["pr"]) for p in serie["prs"]))
                                  if serie else "aucune"))
    if etat["arret"]:
        lignes.append("Arrêté : `relancer` pour reprendre.")
    lignes += ["Message %s (%s) : %s" % (m["cle"], m["cible"], m["texte"]) for m in etat["messages"] if not m["remis"]]
    return "\n".join(lignes)


class Livreur:
    """Vide la file d'un dossier principal. Toute commande passe par `run` (celui de `executer`). `depot` : le dossier de la
    roadmap, qui porte l'état ; `code` : le clone du code, le même dossier sauf si les réglages en nomment un autre."""

    def __init__(self, depot, run=executer, maintenant=None, dormir=time.sleep):
        self.depot, self.run, self.dormir = depot, run, dormir
        self.maintenant = maintenant or (lambda: datetime.datetime.now(datetime.timezone.utc))
        self.reglages = livraison.reglages(depot)
        self.avant = self.reglages.get("avant")
        self.code = self.reglages.get("code") or depot
        self.repo = suite_cloud.depot_github(depot)
        self.prefixe = audit.fixer_prefixe(depot)
        self.suites_du_mac = serie_main.JOURNAL
        self._option = None

    # -- état, messages, commandes

    def heure(self):
        return self.maintenant().strftime(prise_pr.FORMAT_DATE)

    def etat(self):
        return charger(self.depot)

    def noter_serie(self, serie):
        with modifier(self.depot) as etat:
            etat["serie"] = serie

    def dire(self, cle, cible, texte, session="", reveille=True, clos=(), redire=False, deja_remis=False):
        """Un message à relayer. La même clé ne se redit que si `redire`."""
        with modifier(self.depot) as etat:
            anciens = etat["messages"]
            if not redire and any(m["cle"] == cle for m in anciens):
                return
            remis = [m for m in anciens if m["remis"] and m["cle"] != cle][-50:]
            dus = [m for m in anciens if not m["remis"] and m["cle"] != cle]
            etat["messages"] = remis + dus + [{"cle": cle, "cible": cible, "session": session, "reveille": reveille,
                                              "texte": texte, "clos": list(clos), "remis": deja_remis}]

    def au_gardien(self, cle, texte, maestro="", redire=False):
        """`session` porte le Maestro de la PR quand il est connu : le panneau choisit par lui à qui écrire."""
        self.dire(cle, "gardien", texte, maestro, redire=redire)

    def redeposer(self, pr, *options):
        return "`%s`" % self.commande("deposer", "--pr", pr, *options)

    def commande(self, *args):
        return "python3 %s %s %s%s" % (shlex.quote(FICHIER), args[0], shlex.quote(self.depot),
                                       "".join(" %s" % shlex.quote(str(a)) for a in args[1:]))

    def nom(self, ident):
        return numeros.etiquette(ident, self.prefixe)

    def git(self, *args, ou=None):
        """(code, sortie, erreurs) d'un geste git du dossier principal (`ou` : d'un autre), repris sur un `index.lock` d'une
        autre session."""
        ou = ou or self.depot
        for essai in range(5):
            code, sortie, erreurs = self.run(["git", "-C", ou] + list(args), ou)
            if not code or "index.lock" not in sortie + erreurs or essai == 4:
                return code, sortie, erreurs
            self.dormir(1)

    def git_dit(self, *args, ou=None):
        code, sortie, erreurs = self.git(*args, ou=ou)
        if code:
            raise Panne("git %s : %s" % (args[0], livraison.propre(erreurs or sortie)))
        return sortie.strip()

    def code_dit(self, *args):
        """`git_dit` dans le clone du code."""
        return self.git_dit(*args, ou=self.code)

    def gh(self, cmd, cwd=None):
        """La forme `run(cmd, dossier) -> sortie` qu'attendent `controle_prete` et `suivi_cloud`."""
        code, sortie, erreurs = self.run(cmd, cwd or self.depot)
        if code:
            raise subprocess.CalledProcessError(code, cmd, sortie, erreurs)
        return sortie

    def option_de_fusion(self):
        """Lue à la première demande, puis gardée (RM-886)."""
        self._option = self._option or prise_pr.option_de_fusion(self.repo, self.gh, self.depot)
        return self._option

    def python(self, script, *args):
        return self.run([sys.executable, script] + list(args), self.depot)

    # -- la vie du livreur

    def a_faire(self, etat):
        if etat["arret"]:
            return False
        serie = etat["serie"]
        if not serie:
            return bool(etat["file"])
        if serie["etape"] != "rouge":
            return True
        ids = {p["id"] for p in serie["prs"]}
        return any(not e.get("task") or e["task"] in ids for e in etat["file"])

    def tourner(self):
        verrou = verrou_du_livreur(self.depot)
        if not verrou:
            return
        fini = threading.Event()
        battre = threading.Thread(target=self._battre, args=(fini,), daemon=True)
        try:
            self._battement()
            battre.start()
            while True:
                # La dernière lecture de la file et la chute du verrou vont ensemble : un dépôt ne se perd pas entre.
                with modifier(self.depot) as etat:
                    if not self.a_faire(etat):
                        verrou.close()
                        return
                if not self._mener():
                    return
        finally:
            fini.set()
            verrou.close()

    def _mener(self):
        """Une série ; faux après une panne, dite au gardien : la série reste, `relancer` la reprend."""
        try:
            self._serie()
            return True
        except Exception as e:  # noqa: BLE001 : rien ne doit laisser le verrou tenu ni se taire
            dit = str(e) if isinstance(e, Panne) else "%s : %s" % (type(e).__name__, livraison.propre(e))
            self.au_gardien("panne:%x" % zlib.crc32(dit.encode("utf-8")),
                            "Livreur arrêté : %s. Répare, puis `%s`." % (dit.rstrip("."), self.commande("relancer")),
                            self._maestro())
            return False

    def _battement(self):
        with modifier(self.depot) as etat:
            etat["livreur"] = {"pid": os.getpid(), "battement": self.heure()}

    def _battre(self, fini):
        while not fini.wait(BATTEMENT):
            self._battement()

    def _serie(self):
        """Mène la série en cours, ou une neuve, jusqu'à sa fin, une main rouge ou un arrêt."""
        branche = self.git_dit("branch", "--show-current")
        if branche != "main":
            raise Panne("le dossier principal n'est pas sur main (%s)" % livraison.propre(branche))
        if not self.etat()["serie"]:
            self.noter_serie({"etape": "controle", "prs": [], "version": None, "depuis": self.heure()})
        while True:
            etat = self.etat()
            serie = etat["serie"]
            if etat["arret"] or not serie:
                return
            etape = serie["etape"]
            if etape == "controle":
                # Fusionner met en prod : une seule PR par série (RM-894).
                for entree in self._par_ordre(etat["file"]) if self.avant else etat["file"]:
                    prs = self.etat()["serie"]["prs"]
                    if self.avant and prs and (not serie.get("seules") or any(p["etape"] == "prete" for p in prs)):
                        break
                    if not serie.get("seules") or (entree.get("task") or entree["id"]) in serie["seules"]:
                        self._controler(entree)
                self._avancer("fusion")
            elif etape == "rouge":
                if not self._correction(serie, etat["file"]):
                    return
            elif etape == "fusion":
                self._fusionner()
            elif etape == "suite":
                self._suite()
            elif etape == "publication":
                self._publier()
            elif etape == "en_ligne":
                self._en_ligne()
            elif etape == "cloture":
                self._clore()
                return self.noter_serie(None)
            else:
                return

    def _avancer(self, etape, **champs):
        with modifier(self.depot) as etat:
            etat["serie"].update(champs, etape=etape)

    def _noter_pr(self, pr, **champs):
        with modifier(self.depot) as etat:
            next(p for p in etat["serie"]["prs"] if p["pr"] == pr).update(champs)

    def _sortir(self, entree):
        """Retire une entrée de la file."""
        with modifier(self.depot) as etat:
            etat["file"] = [e for e in etat["file"]
                            if not (e["pr"] == entree["pr"] and e["branche"] == entree["branche"])]

    def _correction(self, serie, file):
        """Main rouge : la file attend. Seule passe une PR d'une task de la série rouge."""
        ids = [p["id"] for p in serie["prs"]]
        trouvee = False
        for entree in file:
            ident = entree.get("task")
            if not ident:
                if not entree["id"] and not self._pr_de(entree):
                    continue
                ident = self._task_de_l_entree(entree)
                self._noter_entree(entree, task=ident)
            trouvee = trouvee or ident in ids
        if trouvee:
            self._avancer("controle", seules=ids)
        return trouvee

    def _pr_de(self, entree):
        """Le numéro de la PR de l'entrée, cherché par sa branche s'il manque. Sans PR ouverte : None, l'entrée sort de la
        file et le gardien le sait."""
        if not entree["pr"]:
            ouvertes = [p for p in json.loads(self.gh(
                ["gh", "pr", "list", "--head", entree["branche"], "-R", self.repo, "--state", "open", "--json",
                 "number,isCrossRepository"])) if p.get("isCrossRepository") is False]
            if not ouvertes:
                self._sortir(entree)
                return self.au_gardien("branche:%s" % entree["branche"], "Branche %s sans PR ouverte : rien à "
                                       "livrer. Ouvre la PR, puis `%s`." % (
                                           livraison.propre(entree["branche"]),
                                           self.commande("deposer", "--branche", entree["branche"])),
                                       entree["maestro"])
            self._noter_entree(entree, pr=ouvertes[0]["number"])
            entree["pr"] = ouvertes[0]["number"]
        return entree["pr"]

    def _task_de_l_entree(self, entree):
        """La task d'une entrée de la file, « ? » sans réponse. Avec un `--id`, une PR illisible le laisse valoir."""
        if entree["id"] and not entree["pr"]:
            return entree["id"]
        try:
            lue = self._lue(entree["pr"])
        except controle_prete.Illisible:
            if entree["id"]:
                return entree["id"]
            raise
        return self._task_du_titre(lue["title"]) or entree["id"] or self._task_de(lue["head"]["ref"], lue["title"]) or "?"

    def _noter_entree(self, entree, **champs):
        with modifier(self.depot) as etat:
            for e in etat["file"]:
                if e["pr"] == entree["pr"] and e["branche"] == entree["branche"]:
                    e.update(champs)

    def _maestro(self, prs=None):
        """Le Maestro de la première PR de la série (parmi `prs`) qui en dit un, sinon ""."""
        serie = self.etat()["serie"] or {"prs": []}
        return next((p["maestro"] for p in serie["prs"] if p["maestro"] and (prs is None or p["pr"] in prs)), "")

    def _lue(self, pr):
        return controle_prete.gh_json(self.depot, "repos/%s/pulls/%d" % (self.repo, pr), self.gh)

    def _ejecter(self, pr, cle=None, texte=None):
        """Sort une PR de la série, le dit au gardien avec `cle`, puis lâche sa prise : ce geste écrit sur l'origin, et son
        échec ne doit rien taire (RM-898)."""
        maestro = self._maestro([pr])
        with modifier(self.depot) as etat:
            etat["serie"]["prs"] = [p for p in etat["serie"]["prs"] if p["pr"] != pr]
        if cle:
            self.au_gardien(cle, texte, maestro)
        self._lacher(pr)

    # -- contrôle

    def _lecture(self, entree, essais):
        """(PR, commentaires, contrôle, sans compte rendu) de l'entrée, ou None : elle sort, ou reste en file quand
        `essais` vaut 1. GitHub en panne : un nouvel essai à la minute suivante."""
        for essai in range(essais):
            try:
                n = self._pr_de(entree)
                if not n:
                    return None
                lue, comptes = controle_prete.lire_pr(self.depot, self.repo, n, self.gh)
                origine = (lue["head"].get("repo") or {}).get("full_name")
                if str(origine or "").lower() != self.repo.lower():
                    self._sortir(entree)
                    return self.au_gardien("fork:%d" % n, "PR #%d vient d'un autre dépôt (%s) : le livreur ne la "
                                           "fusionne jamais. À juger à la main." % (
                                               n, livraison.propre(origine or "inconnu")), entree["maestro"])
                self._ramener(lue)
                return (lue, comptes) + controle_prete.controle_de_pr(self.depot, self.repo, n, self.gh)
            except (controle_prete.Illisible, Panne, subprocess.SubprocessError, ValueError) as e:
                raison = livraison.propre(e)
                if essai < essais - 1:
                    self.dormir(MINUTE)
        if essais > 1:
            self._sortir(entree)
            nom = "PR #%s" % entree["pr"] if entree["pr"] else "Branche %s" % entree["branche"]
            self.au_gardien("illisible:%s:%s" % (nom, self.heure()), "%s illisible sur GitHub après %d essais (%s). "
                            "Puis %s." % (nom, essais, raison, self.redeposer(entree["pr"] or "<numéro>")),
                            entree["maestro"])

    def _ramener(self, lue):
        """La base et la tête de la PR dans le dépôt, que la suite de la livraison relit : le contrôle, lui, n'y écrit
        rien (RM-898). Une PR fusionnée dont la branche est partie se lit par `refs/pull`, si GitHub la garde."""
        base, tete = lue["base"]["ref"], lue["head"]["ref"]
        if base.startswith("-") or tete.startswith("-"):
            raise Panne("branche douteuse : %s, %s" % (base, tete))
        self.code_dit("fetch", "-q", "origin", "refs/heads/" + base)  # en entier : une étiquette peut porter le même nom
        if self.git("fetch", "-q", "origin", "refs/heads/" + tete, ou=self.code)[0]:
            ailleurs = self.git("fetch", "-q", "origin", "refs/pull/%d/head" % lue["number"],
                                ou=self.code)[0] if "number" in lue else 1
            if ailleurs and not lue.get("merged"):
                raise Panne("la branche %s n'est plus sur origin" % tete)

    def _controler(self, entree, essais=ESSAIS_GITHUB):
        """Passe une entrée de la file dans la série, si sa PR est à livrer ; vrai quand elle y entre."""
        n = entree["pr"]
        tenue = self._tenue_ailleurs(self._prises(lambda livre: livre.lire()), entree)
        if tenue:
            return self._laisser(entree, tenue)
        lu = self._lecture(entree, essais)
        if not lu:
            return False
        lue, comptes, controle, sans_rapport = lu
        n = entree["pr"]
        sha, fusion = lue["head"]["sha"], lue["merge_commit_sha"] if lue.get("merged") else None
        rapport = controle_prete.rapport_de(comptes, sha) or ""
        corps = [c["body"] for c in reversed(comptes)]
        bilan, manques = livraison.lire_bilan(next((c for c in corps if livraison.lire_bilan(c)[1]
                                                    != livraison.lire_bilan("")[1]), ""))
        ident = self._task_du_titre(lue["title"]) or entree["id"] or self._task_de(lue["head"]["ref"], lue["title"])
        avant = fusion + "^1" if fusion else "origin/" + lue["base"]["ref"]
        fichiers = controle_prete.fichiers_de(self.code, avant, sha)
        chemins = [prise_pr.plie(c.rstrip("/")) for c in self.reglages["chemins"]]
        publie = any(f == c or f.startswith(c + "/") for f in map(prise_pr.plie, fichiers) for c in chemins)
        court = sha[:7]
        ouverte = ident in serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe)
        if fusion:  # fusionnée à la main, ou reprise : plus rien à juger, le reste à faire
            if not ouverte and (not publie or self._version(fusion)):
                return self._sortir(entree)
        else:
            refus = None
            if lue["state"] != "open":
                refus = "PR #%d fermée sans fusion : rien à livrer." % n
            elif lue["base"]["ref"] != "main":
                refus = "PR #%d vise %s et non main : fusionne-la à la main." % (n, livraison.propre(lue["base"]["ref"]))
            elif not ouverte:
                refus = "PR #%d sans task ouverte dans la roadmap. Ouvre ou nomme sa ligne, puis %s." % (
                    n, self.redeposer(n, "--id", "<numéro>"))
            if refus:
                self._sortir(entree)
                return self.au_gardien("refus:%d:%s" % (n, court), refus, entree["maestro"])
            siens, retiennent = self._commentaires(n)
            if self._retenue(n, ident, entree["maestro"], siens, retiennent):
                return self._sortir(entree)
            raison = self._perimee(sha, siens)
            if raison:
                self._sortir(entree)
                return self._renvoyer_perimee(entree, court, raison)
            verdict = livraison.verdict(controle, sans_rapport, rapport, fichiers, entree["relue"] == sha, manques,
                                        self._a_relire(avant))
            if verdict["sort"] != "livrer":
                self._sortir(entree)
                return self._refuser(entree, sha, verdict, controle, sans_rapport, manques)
        tenue = self._prendre(entree, ident)
        if tenue:  # prise par un autre pendant le contrôle
            return self._laisser(entree, tenue)
        pr = dict(entree, id=ident, etape="prete", sha=sha, branche=lue["head"]["ref"], titre=lue["title"],
                  bilan=bilan, manques=manques, check=next(filter(None, map(livraison.a_verifier, corps)), None),
                  tests=controle["couverts"] + [d["test"] for d in controle["dits"]]
                  + controle_prete.noms_du_repli(rapport)[0], fichiers=len(fichiers),
                  publie=publie, surveillee=bool(self.reglages.get("en_ligne")) and not self._sans_en_ligne(fichiers),
                  version=None, fusion=fusion, fusionnee="", recontroles=entree.get("recontroles", 0))
        with modifier(self.depot) as etat:
            etat["file"] = [e for e in etat["file"] if e["pr"] != n]
            etat["serie"]["prs"].append(pr)
        return True

    def _sans_en_ligne(self, fichiers):
        """Rien de ce que change la PR ne part en ligne (`sans_en_ligne`)."""
        return all(any(fnmatch.fnmatch(f, m) for m in self.reglages["sans_en_ligne"]) for f in fichiers)

    def _version(self, fusion):
        """La première version publiée qui contient la fusion, ou None. Étiquetée mais pas envoyée : une panne."""
        self.git("fetch", "-q", "--tags", "origin")
        dites = self.git_dit("tag", "--contains", fusion, "--list", "*-v[0-9]*", "--sort=version:refname").split()
        if not dites:
            return None
        version = dites[0].rsplit("-v", 1)[1]
        if self.git("merge-base", "--is-ancestor", dites[0] + "^{commit}", "origin/main")[0]:
            raise Panne("la version %s est étiquetée sur ce Mac mais pas sur origin : envoie-la "
                        "(`python3 tools/release.py push`)" % version)
        return version

    def _refuser(self, entree, sha, verdict, controle, sans_rapport, manques):
        """Le message d'une PR qui ne part pas : à la personne, au gardien, ou à sa session."""
        n, court, raisons = entree["pr"], sha[:7], " ; ".join(verdict["raisons"])
        if verdict["sort"] == "personne":
            return self.dire("personne:%d:%s" % (n, court), "maestro",
                             "PR #%d : %s, sa fusion revient à la personne : `gh pr merge %d -R %s %s`. Puis %s."
                             % (n, raisons, n, self.repo, self.option_de_fusion(), self.redeposer(n)),
                             entree["maestro"])
        relecture = controle.get("relecture")
        if verdict["sort"] == "relire" and relecture and relecture.get("etat") != "faite":
            return self.au_gardien("relire:%d:%s" % (n, court), "PR #%d à relire : %s. %s" % (
                n, raisons, controle_prete.au_gardien(controle, n, self.depot,
                                                      suite=self.redeposer(n, "--relue", sha))), entree["maestro"])
        if verdict["sort"] == "relire":
            return self.au_gardien("relire:%d:%s" % (n, court), "PR #%d à relire : %s. Si tu l'acceptes : %s."
                                   % (n, raisons, self.redeposer(n, "--relue", sha)), entree["maestro"])
        texte = controle_prete.commentaire(controle, sans_rapport).replace(suivi_cloud.MARQUE_GARDIEN, "").strip() \
            if controle_prete.a_renvoyer(controle, sans_rapport) else "Renvoyée à sa session."
        if relecture and relecture.get("etat") == "bloquée":
            texte += "\n\nLa relecture de sécurité est bloquée sur la tête %s : corrige, pousse, redis « prête » ; la " \
                     "nouvelle tête sera relue." % court
        if manques:
            texte += "\n\nLe bilan de la PR : %s. Écris-le sous ton compte rendu, sous cette forme, puis redis " \
                     "« prête ».\n\n%s" % (" ; ".join(manques), livraison.FORME_DU_BILAN)
        self._a_la_session(entree, "renvoi:%d:%s:%x" % (n, court, zlib.crc32(texte.encode("utf-8"))), texte, raisons)

    def _renvoyer_perimee(self, entree, court, raison):
        texte = "%s : relance tes tests, redis « prête »." % (raison[0].upper() + raison[1:])
        self._a_la_session(entree, "perimee:%d:%s:%x" % (entree["pr"], court, zlib.crc32(raison.encode("utf-8"))),
                           texte, raison)

    def _a_la_session(self, entree, cle, texte, raisons):
        """À la session qui a déposé la PR ; sans elle, en commentaire sur la PR."""
        n = entree["pr"]
        if entree["session"]:
            return self.dire(cle, "session", "PR #%d pas livrée. %s" % (n, texte), entree["session"], redire=True)
        if any(m["cle"] == cle for m in self.etat()["messages"]):
            return
        try:
            controle_prete.poster(self.depot, self.repo, n, "%s\n\n%s" % (texte, suivi_cloud.MARQUE_GARDIEN), self.gh)
        except controle_prete.Illisible:
            return self.au_gardien(cle, "PR #%d à renvoyer à sa session, commentaire pas posté : %s." % (n, raisons), entree["maestro"])
        self.dire(cle, "session", "PR #%d : renvoi posté sur la PR." % n, reveille=False, deja_remis=True)
        if self.avant:  # RM-894 : rien ne réveille un auteur qui n'est pas Claude, la personne le relance
            self.dire("dit:" + cle, "maestro", "PR #%d pas livrée, renvoi posté en commentaire : %s" % (n, raisons),
                      entree["maestro"], reveille=False)

    def _task_du_titre(self, titre):
        """La task ouverte que nomme le numéro en tête du titre, sinon "". Elle l'emporte sur le `--id` du dépôt, qui est
        celui de la session et pas forcément de sa PR (F399) ; pour compter ailleurs, la PR se renomme."""
        tete = suivi_cloud.TITRE_TETE.match(titre or "") or suivi_cloud.TITRE_NU.match(titre or "")
        ident = str(suivi_cloud.titre_id(tete.group(0), self.prefixe) or "") if tete else ""
        ligne = serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe).get(ident)
        return ident if ligne and not ligne["close"] else ""

    def _task_de(self, branche, titre):
        """La task d'une PR sans `--id` ni numéro en tête de son titre : la ligne qui porte sa branche, sinon le numéro en tête de son titre, sinon le
        premier numéro qu'il cite ; "" si rien."""
        lignes = serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe)
        porte = next((i for i, l in lignes.items() if l["cles"].get("branche") == branche), None) or next(
            (i for i in lignes if tasks._titre_porte(titre, i)), None)
        ref = r"(?:#(?:%s-)?|%s-)" % ((self.prefixe,) * 2) if self.prefixe else "#"
        cite = re.search(r"(?<![\w-])%s(\d+)" % ref, titre or "")
        return porte or (cite.group(1) if cite else "")

    def _commentaires(self, pr):
        """(ceux de la session, ceux où chercher une retenue) de la PR, lus à l'instant (`livraison.lus`)."""
        return livraison.lus(self._fil(pr), self._lue(pr)["user"]["login"])

    def _fil(self, pr):
        """Tous les commentaires de la PR, lus à l'instant."""
        commentaires, page, lus = [], 1, 100
        while lus == 100:
            lot = controle_prete.gh_json(self.depot, "repos/%s/issues/%d/comments?per_page=100&page=%d" % (
                self.repo, pr, page), self.gh)
            commentaires += lot
            lus, page = len(lot), page + 1
        return commentaires

    def _part_encore(self, pr, sha):
        """Les règles et la preuve de relecture, relues à l'instant, laissent-elles partir `sha` (RM-890) ? Le contrôle
        peut dater : une série arrêtée, des réglages durcis, une version d'avant la règle."""
        self.code_dit("fetch", "-q", "origin", "main")
        qui, _ = controle_prete.juger(self.depot, "origin/main", sha, self.repo, self.code)
        return not qui or (qui["pourquoi"] == "relecture" and controle_prete.relecture_du_mac(
            self.depot, self._fil(pr), sha, self.gh) == "faite")

    def _perimee(self, sha, siens):
        """Pourquoi la « prête » ne vaut plus pour la tête, ou None (`livraison.perimee`)."""
        return livraison.perimee(siens, sha, int(self.code_dit("log", "-1", "--format=%ct", sha)))

    def _retenue(self, pr, ident, maestro, siens, retiennent):
        """La cause qui retient la PR, ou None ; retenue, le gardien l'apprend."""
        pretes = [c["createdAt"] for c in siens if suivi_cloud.mot_du_compte_rendu(c["body"]) == "prête"]
        lignes = serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe)
        cause = livraison.retenue(retiennent, max(pretes, default=""),
                                  {i for i, l in lignes.items() if not l["close"]}, self.prefixe, ident)
        if cause:
            self.au_gardien("retenue:%d:%x" % (pr, zlib.crc32(cause.encode("utf-8"))),
                            "PR #%d retenue : %s. Une fois levée (écris « retenue levée » sur la PR), redépose-la : %s."
                            % (pr, cause, self.redeposer(pr)), maestro, redire=True)
        return cause

    def _a_relire(self, avant):
        """Les motifs `livraison.relire` de la base, jamais de la PR ; illisibles, tout se relit. La roadmap dans un autre
        dépôt, ses réglages comptent toujours : une PR du code ne les change pas (RM-894)."""
        d_ici = self.reglages["relire"] if self.code != self.depot else []
        try:
            if self.code != self.depot and not self.code_dit("ls-tree", "--name-only", avant, "--", prise_pr.REGLAGES):
                return d_ici
            dit = json.loads(self.code_dit("show", "%s:%s" % (avant, prise_pr.REGLAGES)))
        except (Panne, ValueError):
            return ["*"]
        motifs = livraison.motifs_a_relire(dit)
        return ["*"] if motifs is None else d_ici + motifs

    def _prises(self, geste):
        """`geste(livre)` sur les prises de PR, qui vivent sur l'origin (RM-898) ; muet, quelques essais, puis une panne."""
        for essai in range(ESSAIS_FUSION):
            try:
                return geste(prise_pr.Livre(self.depot))
            except prise_pr.prise.Injoignable as e:
                raison = livraison.propre(e)
                if essai < ESSAIS_FUSION - 1:
                    self.dormir(PAUSE_FUSION)
        raise Panne("les prises de PR ne se lisent ou ne s'écrivent pas sur l'origin : %s" % raison)

    def _tenue_ailleurs(self, prises, entree):
        """La prise qui retient l'entrée, ou None. `relue` dit que le gardien ou Maestro la rend au livreur, jamais qu'un
        relecteur a fini (RM-898)."""
        tenue = prises.get(str(entree["pr"]), {})
        return tenue if tenue.get("par") in (("relecteur",) if entree["relue"] else ("gardien", "maestro", "relecteur")) \
            else None

    def _laisser(self, entree, tenue):
        """Sort de la file une PR qu'un autre tient. Son gardien ou Maestro la redépose de lui-même ; un relecteur, non."""
        n = entree["pr"]
        self._sortir(entree)
        if tenue["par"] == "relecteur":
            self.au_gardien("relecteur:%d:%s" % (n, tenue.get("depuis")),
                            "PR #%d sortie de la file : lue par %s. Son avis posté, ou s'il est arrêté sa prise reprise puis "
                            "lâchée, redépose-la : %s." % (n, livraison.propre(prise_pr.tenante(tenue)), self.redeposer(
                                n, *(("--relue", entree["relue"]) if entree["relue"] else ()))), entree["maestro"], redire=True)
        return False

    def _prendre(self, entree, ident):
        """Prend la PR, ou rend la prise qui la retient, relue au moment d'écrire."""
        def geste(prises):
            tenue = self._tenue_ailleurs(prises, entree)
            if tenue:
                return tenue, 3, ""
            return prise_pr.prendre(prises, entree["pr"], ident, "script", True, self.heure())
        rendue, code, _ = self._prises(lambda livre: livre.changer(geste))
        return rendue if code else None

    def _lacher(self, pr):
        def geste(prises):
            if prises.get(str(pr), {}).get("par") == "script":
                del prises[str(pr)]
            return prises, 0, ""
        self._prises(lambda livre: livre.changer(geste))

    # -- fusion

    def _fusionner(self):
        serie = self.etat()["serie"]
        if serie.get("seules") and not any(p["etape"] == "prete" for p in serie["prs"]):
            return self._avancer("rouge")  # la correction n'a pas passé le contrôle
        if not serie["prs"]:
            return self.noter_serie(None)
        self._tirer()
        if not serie.get("avant"):
            self._avancer("fusion", avant=self.git_dit("rev-parse", "HEAD"))
        while True:
            etat = self.etat()
            if etat["arret"] or etat["serie"] and etat["serie"]["etape"] != "fusion":  # arrêtée, ou la file attend
                return
            suivante = next((p for p in self._ordonner() if p["etape"] == "prete"), None)
            if suivante is None:
                break
            self._fusionner_une(suivante)
        if not self.etat()["serie"]["prs"]:
            return self.noter_serie(None)
        self._tirer()
        self._avancer("en_ligne" if self.avant else "suite")

    def _par_ordre(self, entrees):
        """Une PR qu'une autre attend (`après:`) d'abord ; sans numéro de task, à sa place dans la file, après elles."""
        ordre = serie_main.plan_serie(self._lire_roadmap(), [e["id"] for e in entrees if e["id"]], self.prefixe)["ordre"]
        return sorted(entrees, key=lambda e: ordre.index(e["id"]) if e["id"] in ordre else len(ordre))

    def _ordonner(self):
        with modifier(self.depot) as etat:
            etat["serie"]["prs"] = prs = self._par_ordre(etat["serie"]["prs"])
        return prs

    def _fusionner_une(self, p):
        n = p["pr"]
        if p["fusion"]:
            return self._fusionnee(n, p["fusion"])
        for essai in range(ESSAIS_FUSION):
            if self.avant and not self._etat_vert(p):
                return
            siens, retiennent = self._commentaires(n)  # elle peut être retenue ou retirée pendant la série
            if self._retenue(n, p["id"], p["maestro"], siens, retiennent):
                return self._ejecter(n)
            raison = self._perimee(p["sha"], siens)
            if raison:
                self._renvoyer_perimee(p, p["sha"][:7], raison)
                return self._ejecter(n)
            if not self._part_encore(n, p["sha"]):
                return self._recontroler(p)  # le contrôle la rend à qui elle revient
            _, sortie, erreurs = self.run(["gh", "pr", "merge", str(n), "-R", self.repo, self.option_de_fusion(),
                                           "--match-head-commit", p["sha"]], self.depot)
            lue = self._lue(n)
            if lue["merged"]:
                self._fusionnee(n, lue["merge_commit_sha"])
                return self._comparer(p, lue["merge_commit_sha"]) if self.avant else None
            if lue["head"]["sha"] != p["sha"]:
                return self._recontroler(p)
            if lue["mergeable"] is False:
                return self._conflit(p)
            if essai < ESSAIS_FUSION - 1:
                self.dormir(PAUSE_FUSION)
        self._ejecter(n, "fusion:%d:%s" % (n, p["sha"][:7]), "PR #%d : fusion refusée (%s). Lève le refus, puis %s."
                      % (n, livraison.propre(erreurs or sortie), self.redeposer(n)))

    def _conflit(self, p):
        n = p["pr"]
        self._ejecter(n, "conflit:%d:%s" % (n, p["sha"][:7]), "PR #%d en conflit avec main, pas fusionnée. Fais résoudre par "
                      "sa session, puis %s." % (n, self.redeposer(n)))

    # -- le contrôle complet, avant la fusion (RM-894)

    def _etat_vert(self, p):
        """Vrai quand le contrôle complet est vert sur l'arbre que la fusion ferait maintenant ; `main` relu après lui, il
        repasse si cet arbre a changé. Faux : la PR est sortie, recontrôlée, ou la file attend."""
        n = p["pr"]
        for _ in range(RECONTROLES + 1):
            lue = self._lue(n)
            if lue["merged"]:  # une reprise après coupure : la suite le lit
                return True
            if lue["head"]["sha"] != p["sha"]:
                self._recontroler(p)
                return False
            etat = self._etat_fusionne(p)
            if not etat:
                self._conflit(p)
                return False
            arbre, commit = etat
            if p.get("vert") == arbre:
                return True
            code, sortie = self._controle_complet(commit, n)
            if code is None:
                return False
            if code == COUPEE:
                self._couper("contrôle complet de la PR #%d" % n, DELAI_LONG)
                return False
            if code:
                self._renvoyer_rouge(p, sortie)
                return False
            p["vert"] = arbre
            self._noter_pr(n, vert=arbre)
        self._ejecter(n, "main:%d:%s" % (n, p["sha"][:7]), "PR #%d pas fusionnée : main change à chaque contrôle, %d de "
                      "suite. Quand plus personne n'y fusionne, %s." % (n, RECONTROLES + 1, self.redeposer(n)))
        return False

    def _etat_fusionne(self, p):
        """(arbre, commit) de la PR fusionnée dans `main` relu à l'instant, ou None : un conflit. Le commit n'a que `main`
        pour parent, comme un squash, et rien ne le pousse."""
        self.code_dit("fetch", "-q", "origin", "main")
        code, sortie, erreurs = self.git("merge-tree", "--write-tree", "origin/main", p["sha"], ou=self.code)
        if code == 1:
            return None
        if code:
            raise Panne("git merge-tree : %s" % livraison.propre(erreurs or sortie))
        arbre = sortie.split()[0]
        return arbre, self.code_dit("-c", "user.name=livreur", "-c", "user.email=livreur@localhost", "commit-tree", arbre,
                                    "-p", "origin/main", "-m", "PR #%d, telle qu'elle sera fusionnée" % p["pr"])

    def _controle_complet(self, commit, n):
        """(code, sortie) de la commande `avant` sur `commit`, dans la copie de test du gardien ; code None : arrêté."""
        try:
            copie, sauvee = copie_gardien.poser(self.code, commit)
        except (copie_gardien.Refus, RuntimeError) as e:
            raise Panne("copie de test : %s" % livraison.propre(e))
        if sauvee:
            self.au_gardien("orphelin:%s" % sauvee, "Un commit que rien ne portait dans %s est gardé sous la branche %s."
                            % (copie, sauvee), self._maestro())
        debut = self.heure()
        code, sortie, erreurs = self.run(en_file("PR #%d" % n, self.avant), copie, delai=DELAI_LONG,
                                         veiller=lambda: self.etat()["arret"])
        with modifier(self.depot) as etat:
            etat["serie"].update(suite_debut=debut, suite_fin=self.heure())
        return code, sortie + "\n" + erreurs

    def _renvoyer_rouge(self, p, sortie):
        """Rien n'est parti en prod : la PR retourne à sa session, et la file continue."""
        n, tete = p["pr"], p["sha"][:7]
        dit = self._en_echec(sortie) + " Dernières lignes : %s." % self._dernieres(sortie)
        texte = "Pas fusionnée : contrôle complet rouge sur la tête %s, une fois posée sur main.%s Corrige, pousse, relance " \
                "tes tests, redis « prête »." % (tete, dit)
        self._a_la_session(p, "controle:%d:%s:%x" % (n, tete, zlib.crc32(texte.encode("utf-8"))), texte,
                           "contrôle complet rouge." + dit)
        self._ejecter(n)

    def _comparer(self, p, fusion):
        """L'arbre fusionné est-il celui du contrôle ? Une autre fusion passée dans la même seconde : le contrôle repasse sur
        ce qui est en ligne, et rouge, la file s'arrête."""
        self.code_dit("fetch", "-q", "origin", "main")
        if self.code_dit("rev-parse", fusion + "^{tree}") == p.get("vert"):
            return
        self._noter_pr(p["pr"], vert=None)
        code, sortie = self._controle_complet(fusion, p["pr"])
        if code == 0:
            return self._noter_pr(p["pr"], controlee_apres=True)
        if code is None or code == COUPEE:
            dit = "le contrôle complet n'a pas donné de verdict"
        else:
            dit = "le contrôle complet est rouge.%s Dernières lignes : %s" % (self._en_echec(sortie), self._dernieres(sortie))
        self._arreter_la_file("course:%d" % p["pr"], "PR #%d fusionnée (%s), mais une autre fusion est passée dans la même "
                              "seconde et %s. %s" % (p["pr"], fusion[:7], dit, self._gestes(p, fusion)), p["maestro"])

    def _gestes(self, p, fusion):
        """Ce qui relance la file arrêtée sur `p`, déjà fusionnée."""
        return "Rien d'autre ne part. Corrige par une PR de %s (elle passera seule), ou annule (`gh pr revert %d -R %s`, ou " \
               "`git revert %s`, puis `%s`), ou, le défaut venu d'ailleurs et levé, la même commande." % (
                   self.nom(p["id"]), p["pr"], self.repo, self._annule(fusion), self.commande("relancer"))

    def _annule(self, fusion):
        """Ce que prend `git revert` : un squash n'a qu'un parent, et `-m 1` y échoue."""
        parents = self.code_dit("rev-list", "--parents", "-n1", fusion).split()[1:]
        return ("-m 1 " if len(parents) > 1 else "") + fusion[:7]

    def _arreter_la_file(self, cle, texte, maestro):
        self.au_gardien(cle, texte, maestro, redire=True)
        self._avancer("rouge", seules=None, correction=False, coupee=False)

    def _recontroler(self, p):
        """Une tête poussée après le contrôle : la PR se recontrôle."""
        n, fois = p["pr"], p.get("recontroles", 0) + 1
        entree = {k: p.get(k, "") for k in ("pr", "id", "session", "maestro", "relue", "depose")}
        entree.update(branche="", recontroles=fois)
        with modifier(self.depot) as etat:
            etat["serie"]["prs"] = [x for x in etat["serie"]["prs"] if x["pr"] != n]
            if fois <= RECONTROLES:
                etat["file"].append(entree)
        if fois > RECONTROLES:
            self.au_gardien("tete:%d" % n, "PR #%d : sa tête change à chaque contrôle. Quand elle est stable, "
                            "%s." % (n, self.redeposer(n)), p["maestro"])
            return self._lacher(n)
        self._controler(entree)

    def _fusionnee(self, pr, fusion):
        self._noter_pr(pr, etape="fusionnee", fusion=fusion, fusionnee=self.heure())
        if self.etat()["serie"].get("seules"):  # la correction est sur main : la suite dira si elle suffit
            self._avancer("fusion", seules=None, correction=True)
        self._etape_de_prise(pr, "fusionnee")

    def _etape_de_prise(self, pr, etape):
        def geste(prises):
            if str(pr) in prises:
                prises[str(pr)].update(etape=etape, maj=self.heure())
            return prises, 0, ""
        self._prises(lambda livre: livre.changer(geste))

    def _tirer(self):
        """`pull --ff-only` ; quand une autre session a committé sans pousser encore, après quelques essais, la porte
        (RM-897), qui n'ouvre jamais de fusion dans le dossier."""
        for essai in range(3):
            if not self.git("pull", "-q", "--ff-only")[0]:
                return
            self.dormir(PAUSE_FUSION)
        r = self._envoyer()
        if r["etat"] not in ("poussee", "locale") or self.git("merge-base", "--is-ancestor", "@{u}", "HEAD")[0]:
            raise Panne("porte : %s" % livraison.propre(r["texte"]))
        self._dire_ecartes(r["ecartes"])

    def _envoyer(self, miens=()):
        """La porte dans son propre processus : sa réponse (`etat`, `texte`, `ecartes`)."""
        code, sortie, erreurs = self.run([sys.executable, "-I", porte.__file__, "envoyer", self.depot, "--json", "--miens", *sorted(miens)],
                                         self.depot)
        try:
            return json.loads(sortie)
        except ValueError:
            raise Panne("porte : %s" % livraison.propre(erreurs or sortie or "coupée, code %s" % code))

    def _dire_ecartes(self, ecartes):
        """Un commit d'une autre session mis de côté par la porte : jamais en silence."""
        for e in ecartes:
            self.au_gardien("ecarte:%s" % e["sha"][:7], "Mis de côté par la porte, la même task ayant changé des deux "
                            "côtés : « %s », gardé sous refs/roadmap/ecartees/%s. Relis la ligne."
                            % (livraison.propre(e["sujet"]), e["sha"]), self._maestro())

    def _annulation(self, p):
        """Le commit de `main` qui annule la PR, ou None : `git revert`, ou la PR que fait GitHub (« Reverts owner/repo#N »
        dans son texte, que le squash garde)."""
        if not p["fusion"]:
            return None
        dit = re.compile(r"This reverts commit %s|^Reverts %s#%d(?!\d)" % (p["fusion"], re.escape(self.repo), p["pr"]),
                         re.I | re.M)
        apres = self.code_dit("log", "-z", "--format=%H%n%B", "%s..%s" % (p["fusion"], "origin/main" if self.avant else "HEAD"))
        return next((c.split("\n", 1)[0] for c in apres.split("\0") if dit.search(c)), None)

    def _ecarter_annulees(self):
        """Une PR de la série annulée sur main ne se publie ni ne se clôt comme livrée, ni celle qui l'annule."""
        prs = self.etat()["serie"]["prs"]
        for p in prs:
            annulation = self._annulation(p)
            if not annulation:
                continue
            par = next((q["pr"] for q in prs if q["fusion"] == annulation), None)
            self._ejecter(p["pr"], "annulee:%d" % p["pr"], "PR #%d annulée sur main%s : sa ligne %s reste ouverte. Rends-la "
                          "à sa session." % (p["pr"], " par la PR #%d" % par if par else "", self.nom(p["id"])))
            if par:
                self._ejecter(par)

    # -- mise en ligne (RM-894)

    def _en_ligne(self):
        """Attend la réponse de la mise en ligne de la dernière fusion, annulation comprise. Mauvaise ou absente : la ligne
        reste ouverte et la file attend. Aucun retour arrière d'office."""
        self.code_dit("fetch", "-q", "origin", "main")
        serie = self.etat()["serie"]
        surveillees = [p for p in serie["prs"] if p.get("surveillee")]
        if surveillees and not serie.get("vue"):
            commits = {c for p in surveillees for c in (p["fusion"], self._annulation(p)) if c}
            sha = next(c for c in self.code_dit("rev-list", "origin/main").split() if c in commits)
            code, sortie, erreurs = self.run([m.replace("{sha}", sha) for m in self.reglages["en_ligne"]], self.code,
                                             delai=DELAI_EN_LIGNE, veiller=lambda: self.etat()["arret"])
            if code is None:
                return None
            if code not in self.reglages["en_ligne_bons"]:
                return self._mal_en_ligne(surveillees[-1], sha, code, sortie + "\n" + erreurs)
            for p in surveillees:
                self._noter_pr(p["pr"], publiee=self.heure())
        self._ecarter_annulees()
        self._avancer("cloture")

    def _mal_en_ligne(self, p, sha, code, sortie):
        dit = "n'a pas répondu en %d min" % (DELAI_EN_LIGNE // MINUTE) if code == COUPEE else "a répondu le code %d : %s" % (
            code, self._dernieres(sortie))
        self._arreter_la_file("en_ligne:%d:%s" % (p["pr"], sha[:7]), "PR #%d fusionnée (%s), sa mise en ligne %s. %s Elle est "
                              "bonne, vérifiée par toi : `%s`." % (p["pr"], sha[:7], dit, self._gestes(p, p["fusion"]), self.commande(
                                  "relancer", "--en-ligne-bonne")), p["maestro"])

    def _lire_roadmap(self):
        return suivi_cloud.lire_roadmap(self.depot)

    # -- suite

    def _arbre(self):
        return " ".join(self.git_dit("rev-parse", "HEAD:%s" % c.rstrip("/")) for c in self.reglages["chemins"])

    def _a_publier(self, serie):
        return [p for p in serie["prs"] if p["publie"] and not p["version"]]

    def _typique(self):
        try:
            with open(self.suites_du_mac, encoding="utf-8") as f:
                journal = f.read()
        except OSError:
            journal = ""
        return serie_main.duree_typique(journal, suivi_cloud.nom_projet(self.depot))

    def _suite(self):
        self._ecarter_annulees()
        serie = self.etat()["serie"]
        if not self._a_publier(serie):
            return self._avancer("cloture")
        arbre = self._arbre()
        if serie.get("vert") == arbre:
            return self._avancer("publication")
        debut, depart, typique = self.heure(), self.maintenant(), self._typique()
        vues = set()

        def veiller():
            """Vrai arrête la suite : un `arreter`, ou une PR prête dans sa première moitié (une fois par série)."""
            etat = self.etat()
            if etat["arret"]:
                return True
            en_cours = etat["serie"]
            ecoulee = (self.maintenant() - depart).total_seconds()
            if en_cours.get("relancee") or en_cours.get("correction") or not serie_main.relancer_suite(ecoulee, typique):
                return False
            ajoutee = False
            for entree in etat["file"]:
                cle = (entree["pr"], entree["branche"])
                if cle not in vues:
                    vues.add(cle)
                    ajoutee = bool(self._controler(entree, essais=1)) or ajoutee
            if ajoutee:
                self._avancer("suite", relancee=True)
            return ajoutee

        delai = max(3 * typique, DELAI_LONG)
        code, sortie, erreurs = self.run(self.reglages["suite"], self.depot, delai=delai, veiller=veiller)
        if code is None:
            return None if self.etat()["arret"] else self._avancer("fusion")
        if code == COUPEE:
            return self._couper("suite de main", delai)
        if code:
            return self._rouge("Suite de main rouge", "rouge", sortie + "\n" + erreurs)
        self._avancer("publication", vert=arbre, suite_debut=debut, suite_fin=self.heure(), correction=False)

    def _rouge(self, quoi, cle, sortie, detail=""):
        """Plus aucune fusion : la série attend une PR d'une de ses tasks, ou `relancer`."""
        serie = self.etat()["serie"]
        prs = [p for p in serie["prs"] if p["publie"]] or serie["prs"]
        nommes = [livraison.propre(n) for n in suite_cloud.echecs_suite(sortie) + suite_cloud.echecs_check(sortie)]
        suspectes = livraison.soupconnees(prs, nommes)
        tete = self.git_dit("rev-parse", "HEAD")
        dites = ", ".join(dict.fromkeys(self.nom(p["id"]) for p in prs if p["pr"] in suspectes))
        derniere = (suite_cloud.sans_attente(sortie) or ["sans sortie"])[-1]
        texte = "%s sur %s : PR %s soupçonnée%s (%s)." % (
            quoi, tete[:7], ", ".join("#%d" % n for n in suspectes), "s" if len(suspectes) > 1 else "",
            livraison.propre(", ".join(nommes + suite_cloud.echecs_etapes(sortie)) or derniere))
        texte += " Dernières lignes : %s." % detail if detail else ""
        texte += " Corrige par une PR de %s (elle passera seule), ou annule la fautive puis `%s`." % (
            dites, self.commande("relancer"))
        if len(suspectes) > 1:
            essai = ["python3", os.path.join(ICI, "serie_main.py"), self.depot, serie["avant"][:7], tete[:7]]
            essai += ["--echec"] + nommes if nommes else []
            texte += " Pour trouver la fautive : `%s`." % " ".join(shlex.quote(m) for m in essai)
        self.au_gardien("%s:%d:%s" % (cle, suspectes[0], tete[:7]), texte, self._maestro(suspectes))
        self._avancer("rouge", seules=None, correction=False, coupee=False)

    def _couper(self, quoi, delai):
        """Une commande arrêtée à son délai n'a rien prouvé : la série attend comme une rouge, sans PR soupçonnée."""
        serie, tete = self.etat()["serie"], self.git_dit("rev-parse", "HEAD")[:7]
        self.au_gardien("delai:%s:%s" % (quoi.split()[0], tete),
                        "Délai dépassé : %s coupée sur %s après %d min, l'attente dans la file des tests à part. Elle n'a "
                        "pas donné de verdict, aucune PR n'est en cause ; %s attend. Regarde ce qui charge le Mac, puis "
                        "`%s`." % (quoi, tete, delai // MINUTE, ", ".join("#%d" % p["pr"] for p in serie["prs"]),
                                   self.commande("relancer")), self._maestro(), redire=True)
        self._avancer("rouge", seules=None, correction=False, coupee=True)

    # -- publication

    def _noter_sorties(self, prs):
        """Note la version des PR déjà dans une version : rien ne se republie."""
        for p in prs:
            version = self._version(p["fusion"])
            if version:
                self._publiee([p], version)

    def _publier(self):
        self._tirer()
        self._noter_sorties(self._a_publier(self.etat()["serie"]))
        serie = self.etat()["serie"]
        a_publier = self._a_publier(serie)
        if not a_publier:
            return self._avancer("cloture")
        if serie.get("vert") != self._arbre():
            if not serie.get("rejouee"):
                return self._avancer("suite", rejouee=True)
            self.au_gardien("change:%s" % self._arbre()[:7], "Le dossier publié a changé pendant la suite, deux fois : "
                            "rien n'est publié. Quand plus personne ne fusionne, `%s`." % self.commande("relancer"),
                            self._maestro())
            return self._avancer("rouge", seules=None, coupee=False)
        lignes = serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe)
        uniques = {p["id"]: p for p in a_publier}
        message = livraison.message_version(
            [lignes.get(i) or {"nom": p["titre"], "cles": {"id": i}} for i, p in uniques.items()],
            [p["bilan"] for p in uniques.values()], self.prefixe).lstrip("- ")
        niveau = livraison.niveau([p["bilan"] for p in a_publier], [p["branche"] for p in a_publier])
        commande = [m.replace("{niveau}", niveau).replace("{message}", message) for m in self.reglages["publier"]]
        for essai in range(ESSAIS_PUBLICATION):
            code, sortie, erreurs = self.run(commande, self.depot, delai=DELAI_LONG)
            dite = PUBLIE.search(sortie)
            if not code and dite:
                return self._publiee(a_publier, dite.group(1), "cloture")
            if OCCUPE not in sortie + erreurs or essai == ESSAIS_PUBLICATION - 1:
                break
            self.dormir(MINUTE)
        self._noter_sorties(a_publier)
        tout = sortie + "\n" + erreurs
        if not self._a_publier(self.etat()["serie"]):  # la version est sortie, la suite de la publication a échoué
            self.au_gardien("apres:%s" % self.git_dit("rev-parse", "--short=7", "HEAD"),
                            "Version publiée, mais la publication a fini en échec : %s. Vérifie avec "
                            "`python3 tools/release.py status`." % self._dernieres(tout), self._maestro())
            return self._avancer("cloture")
        if code == COUPEE:
            return self._couper("publication", DELAI_LONG)
        self._rouge("Publication refusée", "publication", tout, self._dernieres(tout))

    def _dernieres(self, sortie):
        return livraison.propre(" / ".join(l.strip() for l in suite_cloud.sans_attente(sortie)[-3:]) or "sans sortie")

    def _en_echec(self, sortie):
        """« En échec : … » : chaque test et chaque étape que la sortie dit rouges, ou rien."""
        nommes = suite_cloud.echecs_suite(sortie) + suite_cloud.echecs_check(sortie) + suite_cloud.echecs_etapes(sortie)
        return " En échec : %s." % ", ".join(livraison.propre(x) for x in nommes) if nommes else ""

    def _publiee(self, prs, version, etape=None):
        for p in prs:
            self._noter_pr(p["pr"], version=version, etape="publiee", publiee=self.heure())
            self._etape_de_prise(p["pr"], "publiee")
        if etape:
            self._avancer(etape, version=version)

    # -- clôture

    def _clore(self):
        """Une écriture par ligne : un refus sur l'une n'empêche pas les autres."""
        self._ouvertes = self._lire_ouvertes()
        self._tirer()
        prs = self.etat()["serie"]["prs"]
        for ident in dict.fromkeys(p["id"] for p in prs):
            siennes = [p for p in prs if p["id"] == ident]
            try:
                self._clore_une(ident, siennes)
            except Panne as e:
                self.au_gardien("cloture:%d" % siennes[-1]["pr"], "%s livrée, mais %s. Finis-la à la main (skill "
                                "tasks)." % (self.nom(ident), str(e).rstrip(".")), siennes[-1]["maestro"])
                for p in siennes:
                    self._lacher(p["pr"])
                self._oublier(ident)

    def _oublier(self, ident):
        with modifier(self.depot) as etat:
            etat["serie"]["prs"] = [p for p in etat["serie"]["prs"] if p["id"] != ident]

    def _ligne(self, ident):
        return serie_main.lignes_roadmap(self._lire_roadmap(), self.prefixe).get(ident)

    def _clore_une(self, ident, prs):
        for essai in range(3):  # deux reprises, sur la version relue, si une autre écriture a écarté la nôtre
            for n in [p["pr"] for p in prs] + self._livrees_pas_relevees(ident, prs):
                self._relever(n, ident)
            self._committer_releve(ident)
            ligne = self._ligne(ident)
            derniere = prs[-1]
            bilan, version = derniere["bilan"], next((p["version"] for p in reversed(prs) if p["version"]), None)
            laissee, fiche = None, None
            if ligne:
                operations, laissee, fiche = self._operations(ident, ligne, prs, version)
                if operations:
                    self._ecrire_cloture(ident, operations)
            close = not self._ligne(ident)
            mere = ligne and ligne["cles"].get("parent")
            ids = [ident] + ([mere] if mere and mere != "-" and not self._ligne(mere) else [])
            lettres = sorted({l for p in prs for l in tasks._lots_du_titre(p["titre"])}) \
                if not close and ligne and ligne["cles"].get("lots") else []
            self._committer_lignes(ids, fiche, close, lettres)
            if self._pousser(ident):
                break
        else:
            raise Panne("clôture croisée trois fois par une autre écriture, rien n'en est parti")
        if laissee:
            self.au_gardien("ouverte:%d" % derniere["pr"], "%s livrée%s, sa ligne reste ouverte : %s (skill tasks)."
                            % (self.nom(ident), " " + version if version else "", laissee), derniere["maestro"])
        dit = "livrée%s : %s" % (" " + version if version else "",
                                 livraison.propre(bilan["change"] or derniere["titre"]))
        if self.avant and derniere["check"]:  # sans version, la ligne close ne porte pas ce qu'il reste à essayer
            dit += ". À vérifier : %s" % livraison.propre(derniere["check"])
        voulue = GARDER_OUVERTE.match(bilan["reste"])
        if voulue and not close:
            dit += ". Sa ligne reste ouverte, c'est voulu : %s" % livraison.propre(
                bilan["reste"][voulue.end():] or "task permanente")
        self._finir(ident, prs, version, dit, close)

    def _lire_ouvertes(self):
        """[(dépôt, PR)] des PR ouvertes, hors fork, du dépôt et de ses `depots`, une lecture par passage ; None :
        GitHub illisible."""
        lues = []
        try:
            for repo in [self.repo] + suivi_cloud.depots_suivis(self.depot):
                prs = json.loads(self.gh(["gh", "pr", "list", "-R", repo, "--state", "open", "--limit", "200", "--json",
                                          "number,title,headRefName,isCrossRepository"]))
                lues += [(repo, p) for p in prs if p.get("isCrossRepository") is False]
        except (OSError, subprocess.SubprocessError, ValueError, TypeError, AttributeError):
            return None
        return lues

    def _autre_ouverte(self, ident, ligne, prs):
        """Pourquoi la ligne ne se clôt pas : une autre PR de la task est ouverte (brouillon compris), sur sa branche ou
        titrée de son numéro hors de la branche d'une autre ligne ; ou on ne le sait pas. Sinon None."""
        if self._ouvertes is None:
            return "GitHub illisible, une autre PR de la task est peut-être ouverte : vérifie, puis clos-la"
        branche = ligne["cles"].get("branche")
        tenues = suivi_cloud.branches_prises(self._lire_roadmap()) - {branche}
        livrees = {p["pr"] for p in prs}
        for repo, p in self._ouvertes:
            ici, tete = repo == self.repo, p.get("headRefName")
            if ici and p["number"] in livrees:
                continue
            titree = tete not in tenues and str(suivi_cloud.titre_id(p.get("title"), self.prefixe)) == ident
            if titree or (branche and tete == branche):
                return "la PR #%d%s de la même task est encore ouverte, clos-la après elle" % (
                    p["number"], "" if ici else " (%s)" % repo)
        return None

    def _relever(self, pr, ident):
        self.python(findings.__file__, "relever", self.depot, "--pr", str(pr), "--de", ident)

    def _livrees_pas_relevees(self, ident, prs):
        """Les PR que `livré:` porte en plus et que personne n'a relevées finies : sans leur relevé, `tasks.py` refuse la
        clôture (F427). Relevée sous une autre task, une PR lui reste."""
        try:
            registre = findings.charger(findings.dossier_roadmap(self.depot))
        except findings.Erreur:
            return []  # la clôture le dira
        vues = {p["pr"] for p in prs} | {e["pr"] for e in registre if findings.est_trace(e) and e.get("etat") in tasks.PR_FINIE}
        livre = (self._ligne(ident) or {"cles": {}})["cles"].get("livré", "")
        return [n for n in dict.fromkeys(int(n) for n in re.findall(r"#(\d+)", livre)) if n not in vues]

    def _committer_releve(self, ident):
        """Les findings et les mesures de cette task ; ceux d'une autre session restent sur le disque (RM-898)."""
        self._committer([ident], "roadmap: relevé des findings (RM-881)")

    def _operations(self, ident, ligne, prs, version):
        """(opérations de `tasks.py`, pourquoi la ligne reste ouverte et le geste, fiche de ses lots)."""
        p = prs[-1]
        if p["manques"]:
            return [], "le bilan de la PR #%d est incomplet, clos-la" % p["pr"], None
        reste = p["bilan"]["reste"]
        voulue = GARDER_OUVERTE.match(reste)  # une task permanente : ni clôture ni geste, `_clore_une` le dit
        a_clore = "reste : %s ; ouvre la suite et clos-la" % livraison.propre(reste) if reste else None
        if not ligne["cles"].get("lots"):
            if voulue:
                return [], None, None
            a_clore = a_clore or self._autre_ouverte(ident, ligne, prs)
            return ([] if a_clore else [self._clore_op(ident, ligne, p, version)]), a_clore, None
        fiche = ligne["cles"].get("fiche", "")
        lots = self._lots(fiche)
        lettres = {}
        for x in prs:
            lettres.update({l: x for l in tasks._lots_du_titre(x["titre"])})
        if not lettres:
            return [], "aucune lettre de lot au titre de la PR #%d, coche ses lots" % p["pr"], fiche
        operations = [dict({"op": "lot-done", "id": ident, "letter": l, "pr": x["pr"]},
                           **({"version": version} if version else {}))
                      for l, x in sorted(lettres.items()) if not lots.get(l)]
        if not lots or any(not fait and l not in lettres for l, fait in lots.items()):
            return operations, None, fiche
        if voulue:
            return operations, None, fiche
        a_clore = a_clore or self._autre_ouverte(ident, ligne, prs)
        if not a_clore:
            operations.append(self._clore_op(ident, ligne, p, version))
        return operations, a_clore, fiche

    def _lots(self, fiche):
        """{lettre: cochée} de la section « Lots » de la fiche."""
        for base in (self.depot, findings.dossier_roadmap(self.depot)):
            try:
                with open(os.path.join(base, fiche), encoding="utf-8") as f:
                    lu = tasks.lots_de_fiche(f.read())
                return {x["lettre"]: x["coche"] for x in (lu or {}).get("lots", [])}
            except OSError:
                pass
        return {}

    def _clore_op(self, ident, ligne, p, version):
        bilan = {k: p["bilan"][k] for k in ("fait", "souci", "ressenti", "cause", "note", "type", "fiche")
                 if p["bilan"].get(k)}
        bilan.update(corrections="0", manque="aucun")
        clos = {"op": "done", "id": ident, "date": datetime.date.today().isoformat(), "bilan": bilan,
                "proof": "PR #%d fusionnée%s" % (p["pr"], ", suite de main verte, publiée %s" % version
                                                 if version else self._preuve_avant(p))}
        if version:
            clos["version"] = version
        if version or re.search(r"\d+\.\d+\.\d+@", ligne["cles"].get("livré", "")):
            clos["check"] = re.sub(r"[|`\]]", " ", p["check"] or "panneau ou skill touchés → %s" % p["bilan"]["change"])
        return clos

    def _preuve_avant(self, p):
        """Ce que le livreur a vu lui-même d'une PR sans version (RM-894), et rien de plus."""
        vue = self.etat()["serie"].get("vue")
        quand = "avant" if p.get("vert") else "après" if p.get("controlee_apres") else None
        return (", contrôle complet vert %s la fusion" % quand if quand else "") + (
            ", mise en ligne vérifiée%s" % (" par le gardien" if vue else "") if p.get("surveillee") else "")

    def _ecrire_cloture(self, ident, operations):
        with tempfile.TemporaryDirectory(prefix="livrer-") as dossier:
            contexte, ops = os.path.join(dossier, "context.json"), os.path.join(dossier, "operations.json")
            with open(ops, "w", encoding="utf-8") as f:
                json.dump({"context": contexte, "operations": operations}, f)
            for essai in range(2):  # une autre session a pu écrire entre le contexte et l'écriture
                code, sortie, erreurs = self.python(tasks.__file__, "context", self.depot)
                with open(contexte, "w", encoding="utf-8") as f:
                    f.write(sortie)
                code, sortie, erreurs = self.python(tasks.__file__, "write", self.depot, "--operations", ops, "--apply")
                if not code:
                    return
                if "a changé depuis le contexte" not in erreurs:
                    break
        raise Panne("clôture de %s refusée : %s" % (self.nom(ident), livraison.propre(erreurs or sortie)))

    def _committer(self, ids, message):
        code, sortie, erreurs = self.python(tasks.__file__, "commit", self.depot, "--ids", ",".join(ids), "-m", message)
        if code and "rien à committer" not in erreurs:  # déjà committé avant une coupure
            raise Panne("commit refusé : %s" % livraison.propre(erreurs or sortie))

    def _committer_lignes(self, ids, fiche, close, lettres):
        """« close » seulement quand la ligne se ferme (F396) ; un lot coché d'une ligne ouverte se dit comme tel."""
        nom = self.nom(ids[0])
        if close:
            message = "close %s, livrée" % nom
        elif len(lettres) > 1:
            message = "lots %s et %s de %s, livrés" % (", ".join(lettres[:-1]), lettres[-1], nom)
        elif lettres:
            message = "lot %s de %s, livré" % (lettres[0], nom)
        else:
            message = "%s livrée, ligne ouverte," % nom
        self._committer(ids, "roadmap: %s par le script (RM-881)" % message)
        if fiche and self.git_dit("status", "--porcelain", "--", fiche):  # une fiche hors de `fiches/<id>.md`
            self.git_dit("commit", "-q", "-m", "roadmap: lots de %s (RM-881)" % self.nom(ids[0]), "--", fiche)

    def _pousser(self, ident):
        """Faux : la version d'en face a écarté un commit de la clôture de `ident`, qui se refait."""
        attente = self.git_dit("log", "--format=%H %s", "@{u}..HEAD").splitlines()
        # Les commits de ce script pour cette ligne ; ceux d'une autre, restés d'un passage coupé, ne se refont pas ici.
        nom = re.compile(r"(?<!\w)(%s|relevé des findings)(?!\w)" % re.escape(self.nom(ident)))
        miens = {l.split()[0] for l in attente if l.endswith("(RM-881)") and nom.search(l)}
        r = self._envoyer(miens)
        self._dire_ecartes([e for e in r["ecartes"] if e["sha"] not in miens])
        if r["etat"] in ("refusee", "en_attente"):
            raise Panne("push refusé : %s" % livraison.propre(r["texte"]))
        return not any(e["sha"] in miens for e in r["ecartes"])

    def _finir(self, ident, prs, version, dit, close):
        serie = self.etat()["serie"]
        heure = self.heure()
        for p in prs:  # avant le journal : en échec, `relancer` refait la fin sans y écrire deux fois
            self._lacher(p["pr"])
        with open(chemin(self.depot, JOURNAL), "a", encoding="utf-8") as f:
            for p in prs:
                f.write("\t".join(str(v or "") for v in (
                    p["pr"], p["id"], p["depose"], p["fusionnee"], p["publie"] and serie.get("suite_debut"),
                    p["publie"] and serie.get("suite_fin"), p.get("publiee"), heure if close else "", p["version"], p["fichiers"])) + "\n")
        self.dire("livree:%d" % prs[-1]["pr"], "maestro", "%s %s" % (self.nom(ident), dit), prs[-1]["maestro"],
                  reveille=False, clos=[ident] if close else [], redire=True)
        if close:
            self.dire("clos:%d" % prs[-1]["pr"], "panneau", "", reveille=False, clos=[ident], redire=True)
        self._oublier(ident)


class Panne(Exception):
    """Un geste refusé ou en échec : son texte est déjà propre."""


def _tete_jugee(valeur):
    if not re.match(r"[0-9a-f]{40}\Z", valeur):
        raise argparse.ArgumentTypeError("la tête jugée, ses 40 hexadécimaux")
    return valeur


def parseur():
    p = argparse.ArgumentParser(prog="livrer_serie", description="Le livreur (RM-881).")
    sous = p.add_subparsers(dest="commande", required=True)
    for nom in ("deposer", "relancer", "lire", "remis", "arreter", "tourner"):
        s = sous.add_parser(nom)
        s.add_argument("dossier")
        if nom == "deposer":
            quoi = s.add_mutually_exclusive_group(required=True)
            quoi.add_argument("--pr", type=int)
            quoi.add_argument("--branche")
            s.add_argument("--id", default="")
            s.add_argument("--session", default="")
            s.add_argument("--maestro", default="")
            s.add_argument("--relue", type=_tete_jugee, metavar="SHA")
        elif nom == "lire":
            s.add_argument("--json", action="store_true")
        elif nom == "relancer":
            s.add_argument("--en-ligne-bonne", action="store_true")
        elif nom == "remis":
            s.add_argument("--cle", required=True)
    return p


def main(argv=None, lancer=lancer_livreur):
    a = parseur().parse_args(argv)
    depot = os.path.abspath(a.dossier)

    def refus(code, pourquoi):
        print("livrer_serie : %s" % pourquoi, file=sys.stderr)
        return code

    if not os.path.isdir(os.path.join(depot, ".git")):
        return refus(2, "pas un dossier git principal : %s" % depot)
    if a.commande == "lire":
        etat = charger(depot)
        print(json.dumps(etat, ensure_ascii=False, indent=2) if a.json else _resume(etat))
        return 0
    if a.commande == "remis":
        with modifier(depot) as etat:
            for m in etat["messages"]:
                if m["cle"] == a.cle:
                    m["remis"] = True
        return 0
    if a.commande == "arreter":
        with modifier(depot) as etat:
            etat["arret"] = True
        print("Arrêt demandé : plus aucune fusion ni publication après l'étape en cours.")
        return 0
    if not livraison.reglages(depot) or not suite_cloud.depot_github(depot):
        return refus(4, "projet pas inscrit : ni clé `livraison` valide ni dépôt GitHub")
    code = livraison.reglages(depot).get("code")
    if code and not os.path.isdir(os.path.join(code, ".git")):
        return refus(4, "projet pas inscrit : pas de clone du code dans %s" % code)
    if a.commande == "tourner":
        Livreur(depot).tourner()
        return 0
    if a.commande == "relancer":
        with modifier(depot) as etat:
            etat["arret"] = False
            if etat["serie"] and etat["serie"]["etape"] == "rouge":
                etat["serie"].update(etape="controle", seules=None, rejouee=False, vue=a.en_ligne_bonne)
        _lancer_si_absent(depot, lancer)
        print("Livreur relancé.")
        return 0
    id_ = ""
    if a.id:
        id_ = numeros.numero_local(a.id, numeros.prefixe_du_projet(depot))
        if not id_:
            return refus(2, "« %s » n'est pas un numéro de task de ce projet" % a.id)
    if a.pr is not None and a.pr <= 0 or a.branche and a.branche.startswith("-"):
        return refus(2, "PR ou branche douteuse")
    if a.pr and _deja_livree(depot, a.pr):
        print("PR %d déjà livrée : rien à faire." % a.pr)
        return 0
    deposer(depot, a.pr, a.branche or "", id_, a.session, a.maestro, a.relue or "", prise_pr.maintenant_de(None))
    print("%s en file." % ("PR %d" % a.pr if a.pr else "Branche %s" % a.branche))
    if not charger(depot)["arret"]:
        _lancer_si_absent(depot, lancer)
    return 0


if __name__ == "__main__":
    sys.exit(main())
