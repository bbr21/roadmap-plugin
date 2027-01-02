#!/usr/bin/env python3
"""Codex reçoit la même méthode et les mêmes skills que Claude, au Mac (RM-910, RM-911).

  python3 codex_hook.py etat    dit si Codex reçoit la méthode ; lecture seule
  python3 codex_hook.py poser   écrit le hook dans ~/.codex/hooks.json, les autres hooks gardés
  python3 codex_hook.py liens   dit si Codex voit les skills publiées, et le geste à faire ; lecture seule

`poser` ne se lance qu'avec l'accord de la personne : `~/.codex` est à elle, et c'est elle qui approuve ensuite le hook
dans l'app de Codex. Un `hooks.json` illisible n'est jamais réécrit. `liens` ne pose ni ne retire aucun lien : il donne la
commande, que la personne lance.

Le hook lance `scripts/methode.sh`, la copie que Claude Code garde de la dernière version publiée. L'approbation
porte sur la commande : les versions suivantes du script passent sans la redemander. Un script absent ou vide donne une
ligne qui le dit. Il part à l'ouverture, après un `/clear` et après un compactage ; pas à une reprise, dont le fil porte
déjà la méthode.

CODEX_HOME déplace le dossier de Codex. Code de retour : 0 ; 2 pour un refus d'écrire ou un appel mal formé.
Python 3.9 et plus, bibliothèque standard seulement.
"""
import json
import os
import shlex
import sys
import tempfile

# Écrit avec $HOME : la commande est la même sur tout Mac.
PUBLIE = ".claude/plugins/marketplaces/roadmap/plugins/roadmap/"
SCRIPT = PUBLIE + "scripts/methode.sh"
QUAND = "startup|clear|compact"
COMMANDE = (
    'f="$HOME/%s"; if [ -s "$f" ]; then sh "$f" codex; else echo "La méthode de Roadmap est introuvable : elle '
    'devrait être dans $f. Dis-le à la personne."; fi' % SCRIPT
)
# Une demi-seconde au repos ; la marge est pour un Mac chargé, où un délai dépassé ne donnerait rien.
GROUPE = {"matcher": QUAND, "hooks": [{"type": "command", "command": COMMANDE, "timeout": 30}]}


class Illisible(Exception):
    pass


def dossier_codex(home):
    return os.environ.get("CODEX_HOME") or os.path.join(home, ".codex")


def lire(chemin):
    """Le contenu de hooks.json ; {} s'il n'existe pas ou est vide."""
    try:
        with open(chemin, encoding="utf-8") as f:
            texte = f.read()
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeDecodeError) as e:
        raise Illisible(str(e))
    if not texte.strip():
        return {}
    try:
        d = json.loads(texte)
    except ValueError as e:
        raise Illisible(str(e))
    hooks = d.get("hooks", {}) if isinstance(d, dict) else None
    if not isinstance(hooks, dict) or not isinstance(hooks.get("SessionStart", []), list):
        raise Illisible("forme inattendue")
    return d


def _est_le_notre(h):
    """Celui-ci, ou celui de RM-910, qui affichait la seule règle de message."""
    return isinstance(h, dict) and PUBLIE in str(h.get("command", ""))


def _groupes(d):
    return d.get("hooks", {}).get("SessionStart", [])


def _les_notres(d):
    return [(g, h) for g in _groupes(d) if isinstance(g, dict) and isinstance(g.get("hooks"), list)
            for h in g["hooks"] if _est_le_notre(h)]


def _a_jour(d):
    n = _les_notres(d)
    return len(n) == 1 and n[0][0].get("matcher") == QUAND and n[0][1].get("command") == COMMANDE


def etat(home):
    """(état, détail) : « sans-codex », « illisible », « absent », « ancien », « sans-script » ou « posé »."""
    dossier = dossier_codex(home)
    if not os.path.isdir(dossier):
        return "sans-codex", "pas de dossier %s" % dossier
    chemin = os.path.join(dossier, "hooks.json")
    try:
        d = lire(chemin)
    except Illisible as e:
        return "illisible", "%s illisible : %s" % (chemin, e)
    if not _les_notres(d):
        return "absent", "Codex ne reçoit pas la méthode de Roadmap : aucun hook de Roadmap dans %s" % chemin
    if not _a_jour(d):
        return "ancien", "le hook de Roadmap de %s n'est pas celui de cette version" % chemin
    script = os.path.join(home, *SCRIPT.split("/"))
    if not (os.path.isfile(script) and os.path.getsize(script) > 0):
        return "sans-script", "hook posé, mais le script publié manque : %s" % script
    return "posé", "hook posé dans %s, script publié en place (son approbation se voit dans l'app de Codex)" % chemin


def liens(home):
    """(état, détail, geste) des skills de Roadmap chez Codex : « sans-codex », « sans-skills », « absent », « anciens »,
    « autre » ou « posé ». Un seul lien, vers le dossier publié : une skill neuve y arrive seule."""
    if not os.path.isdir(dossier_codex(home)):
        return "sans-codex", "pas de dossier %s" % dossier_codex(home), ""
    publiees = os.path.join(home, *(PUBLIE + "skills").split("/"))
    try:
        noms = sorted(n for n in os.listdir(publiees) if os.path.isfile(os.path.join(publiees, n, "SKILL.md")))
    except OSError:
        noms = []
    if not noms:
        return "sans-skills", "aucune skill publiée dans %s" % publiees, ""
    dossier = os.path.join(home, ".agents", "skills")
    lien = os.path.join(dossier, "roadmap")
    pose = os.path.realpath(lien) == os.path.realpath(publiees)
    if os.path.lexists(lien) and not pose:
        return "autre", "%s existe et mène ailleurs : à toi de voir" % lien, ""
    # Un ancien lien par skill (avant RM-911) : un vrai dossier du même nom est à la personne, il ne se nomme pas.
    anciens = [n for n in noms if os.path.islink(os.path.join(dossier, n))
               and os.readlink(os.path.join(dossier, n)).rstrip("/").endswith("/roadmap/skills/%s" % n)]
    gestes = [] if pose else ["mkdir -p %s" % shlex.quote(dossier), "ln -s %s %s" % (shlex.quote(publiees), shlex.quote(lien))]
    if anciens:
        gestes.append("rm %s" % " ".join(shlex.quote(os.path.join(dossier, n)) for n in anciens))
        return "anciens", "%d ancien%s lien%s, un par skill : %s%s" % (
            len(anciens), *("s" * (len(anciens) > 1),) * 2, ", ".join(anciens),
            "" if pose else " ; le lien unique manque"), " && ".join(gestes)
    if not pose:
        return "absent", "Codex ne voit pas les %d skills publiées" % len(noms), " && ".join(gestes)
    return "posé", "%d skills par un seul lien, %s" % (len(noms), lien), ""


def poser(home):
    """Écrit notre hook et garde le reste ; rend (écrit ?, chemin). Lève Illisible sans rien écrire."""
    dossier = dossier_codex(home)
    chemin = os.path.join(dossier, "hooks.json")
    if not os.path.isdir(dossier):
        raise Illisible("pas de dossier %s, Codex n'est pas installé" % dossier)
    d = lire(chemin)
    if _a_jour(d):
        return False, chemin
    groupes = []
    for g in _groupes(d):
        if isinstance(g, dict) and isinstance(g.get("hooks"), list) and any(_est_le_notre(h) for h in g["hooks"]):
            reste = [h for h in g["hooks"] if not _est_le_notre(h)]
            if not reste:
                continue
            g = dict(g, hooks=reste)
        groupes.append(g)
    d = dict(d, hooks=dict(d.get("hooks", {}), SessionStart=groupes + [GROUPE]))
    cible = os.path.realpath(chemin)  # un lien symbolique reste un lien
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(cible), prefix=".hooks-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
        if os.path.exists(cible):
            os.chmod(tmp, os.stat(cible).st_mode & 0o777)
        os.replace(tmp, cible)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    return True, chemin


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    home = os.path.expanduser("~")
    if args == ["etat"]:
        print(etat(home)[1])
        return 0
    if args == ["liens"]:
        _, detail, geste = liens(home)
        print(detail + ("\nLe geste, à lancer par la personne :\n%s" % geste if geste else ""))
        return 0
    if args == ["poser"]:
        try:
            ecrit, chemin = poser(home)
        except (Illisible, OSError) as e:
            print("codex_hook : rien d'écrit, %s" % e, file=sys.stderr)
            return 2
        print("Hook posé dans %s ; il reste à l'approuver dans l'app de Codex." % chemin if ecrit
              else "Déjà posé dans %s." % chemin)
        return 0
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
