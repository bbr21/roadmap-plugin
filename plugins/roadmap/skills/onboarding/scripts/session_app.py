#!/usr/bin/env python3
"""Ce que l'app Claude sait d'un projet : ses connecteurs claude.ai (noms et identifiants, par compte) et ce que
sa dernière vraie session a chargé (#328). Seul module à lire les fiches de session de l'app et les journaux.

Python 3.9 et plus, bibliothèque standard seulement. Fiche ou journal illisible, tronqué ou sans le champ : ignoré."""
import glob
import json
import os
import re

INTERNES = ("visualize", "Claude Code Remote")
LIGNES_LUES = 400
JOURNAUX_LUS = 15


def _home(home):
    return home or os.path.expanduser("~")


def connecteurs_de_l_app(home=None, recentes=10):
    """Les connecteurs que les fiches de session de l'app déclarent (`remoteMcpServersConfig`), les `recentes`
    plus récentes de chaque compte : [{id, nom, url, outils, compte}], un par identifiant (la fiche la plus
    récente l'emporte), triés par nom. Les connecteurs internes de l'app en sont absents."""
    base = os.path.join(_home(home), "Library", "Application Support", "Claude", "claude-code-sessions")
    parcompte = {}
    for f in glob.glob(os.path.join(base, "*", "*", "local_*.json")):
        compte = os.path.relpath(f, base).split(os.sep)[0]
        try:
            parcompte.setdefault(compte, []).append((os.path.getmtime(f), f))
        except OSError:
            continue
    fiches = []
    for compte, l in parcompte.items():
        fiches += [(t, f, compte) for t, f in sorted(l, reverse=True)[:recentes]]
    vus = {}
    for t, f, compte in sorted(fiches, reverse=True):
        try:
            with open(f, encoding="utf-8") as h:
                liste = json.load(h).get("remoteMcpServersConfig")
        except (OSError, ValueError, AttributeError):
            continue
        if not isinstance(liste, list):
            continue
        for s in liste:
            if not isinstance(s, dict) or not s.get("uuid") or s.get("name") in INTERNES or s["uuid"] in vus:
                continue
            outils = s.get("tools")
            vus[s["uuid"]] = {"id": s["uuid"], "nom": s.get("name") or "", "url": s.get("url") or "",
                              "outils": len(outils) if isinstance(outils, list) else 0, "compte": compte}
    return sorted(vus.values(), key=lambda c: c["nom"].lower())


def dossiers_de_journaux(dossier, home=None):
    """Les dossiers de journaux de l'app pour le projet et ses worktrees : `~/.claude/projects/<slug>` et
    `<slug>--claude-worktrees-*`."""
    slug = re.sub(r"[^A-Za-z0-9]", "-", os.path.abspath(dossier))
    base = os.path.join(_home(home), ".claude", "projects")
    return [p for p in [os.path.join(base, slug)] + sorted(glob.glob(os.path.join(base, slug + "--claude-worktrees-*")))
            if os.path.isdir(p)]


def dossiers_des_sessions_ouvertes(home=None):
    """Les dossiers de travail (`cwd`, `worktreePath`) des sessions de l'app qui ne sont pas archivées, d'après leurs
    fiches `claude-code-sessions/<compte>/<org>/local_*.json` (#746) ; chemins réels, sans doublon."""
    base = os.path.join(_home(home), "Library", "Application Support", "Claude", "claude-code-sessions")
    dossiers = set()
    for f in glob.glob(os.path.join(base, "*", "*", "local_*.json")):
        try:
            with open(f, encoding="utf-8") as h:
                fiche = json.load(h)
        except (OSError, ValueError):
            continue
        if not isinstance(fiche, dict) or fiche.get("isArchived"):
            continue
        for cle in ("cwd", "worktreePath"):
            if isinstance(fiche.get(cle), str) and fiche[cle]:
                dossiers.add(os.path.realpath(fiche[cle]))
    return sorted(dossiers)


def _lire_journal(chemin):
    """Début et état d'une session de l'app d'après son journal, ou None : le `timestamp` du premier delta d'outils
    différés, les connecteurs {uuid: outils} et les skills {plugin: nombre} annoncés."""
    debut, outils, skills = None, set(), set()
    try:
        with open(chemin, encoding="utf-8", errors="replace") as f:
            for n, l in enumerate(f):
                if n >= LIGNES_LUES:
                    break
                if "deferred_tools_delta" not in l and "skill_listing" not in l:
                    continue
                try:
                    o = json.loads(l)
                except ValueError:
                    continue
                a = o.get("attachment") if isinstance(o, dict) else None
                if not isinstance(a, dict) or o.get("isSidechain") or o.get("entrypoint") != "claude-desktop":
                    continue
                if a.get("type") == "deferred_tools_delta":
                    debut = debut or o.get("timestamp")
                    outils |= {x for x in a.get("addedNames") or [] if isinstance(x, str)}
                    outils -= {x for x in a.get("removedNames") or [] if isinstance(x, str)}
                elif a.get("type") == "skill_listing":
                    skills |= {x for x in a.get("names") or [] if isinstance(x, str)}
    except OSError:
        return None
    if not debut:
        return None
    conn = {}
    for nom in outils:
        m = re.match(r"mcp__([0-9a-f-]{36})__", nom)
        if m:
            conn[m.group(1)] = conn.get(m.group(1), 0) + 1
    pl = {}
    for nom in skills:
        if ":" in nom:
            p = nom.split(":", 1)[0]
            pl[p] = pl.get(p, 0) + 1
    return {"debut": debut, "connecteurs": conn, "skills": pl}


def derniere_session(dossier, home=None):
    """La dernière vraie session de l'app (entrypoint `claude-desktop`, hors sous-agents) ouverte dans le projet ou
    un de ses worktrees : celle dont le début est le plus tardif, parmi les 15 journaux les plus récemment écrits.
    {debut (ISO, UTC), connecteurs: {uuid: outils}, skills: {plugin: nombre}}, ou None."""
    fichiers = []
    for d in dossiers_de_journaux(dossier, home):
        for f in glob.glob(os.path.join(d, "*.jsonl")):
            try:
                fichiers.append((os.path.getmtime(f), f))
            except OSError:
                continue
    meilleure = None
    for t, f in sorted(fichiers, reverse=True)[:JOURNAUX_LUS]:
        s = _lire_journal(f)
        if s and (meilleure is None or s["debut"] > meilleure["debut"]):
            meilleure = s
    return meilleure
