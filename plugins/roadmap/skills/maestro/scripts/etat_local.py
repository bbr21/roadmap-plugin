"""Où vivent les petits états de Maestro que le panneau partage (F414) : le `.git` commun du dépôt, jamais un fichier
non suivi dans un worktree (comme les prises de PR, RM-903). Même règle que `commonGitDir` du panneau
(hooks/prise-pr.ts)."""

import os
import re


def chemins(racine, nom):
    """[chemin où lire et écrire `nom`, puis l'ancien à lire en repli] : sous `.git/`, le commun quand `.git` est un
    fichier (worktree), l'ancien `.claude/` en repli ; sans git, sous `.claude/`."""
    git = os.path.join(racine, ".git")
    claude = os.path.join(racine, ".claude", nom)
    if os.path.isdir(git):
        return [os.path.join(git, nom)]
    try:
        with open(git, encoding="utf-8") as f:
            lu = re.search(r"^gitdir:[ \t]*(\S.*?)\s*$", f.read(), re.M)
    except (OSError, ValueError):
        lu = None
    if lu:
        commun = os.path.normpath(os.path.join(racine, lu.group(1)))
        if os.path.basename(os.path.dirname(commun)) == "worktrees":
            commun = os.path.dirname(os.path.dirname(commun))
        if os.path.isdir(commun):
            return [os.path.join(commun, nom), claude]
    return [claude]
