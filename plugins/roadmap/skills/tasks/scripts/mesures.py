#!/usr/bin/env python3
"""Le journal des mesures (RM-732, lot C) : une ligne par session et par jour, au Mac comme en cloud.

`ROADMAP-mesures.csv`, à côté de la roadmap. Que des comptes et des noms de skills, jamais un texte de conversation :

  date         le jour local de la machine qui a mesuré
  session      les huit premiers caractères de son identifiant
  task, role   lus dans son titre (`#N`, `RM-N`, « Gardien… », « Maestro… ») ; en cloud, la task de sa PR
  lieu, source `mac` ou `cloud` ; la PR où la session l'a dit, sa preuve avec
  appels       les appels au modèle, sous-agents compris ; `agents` et `sonnet`, ceux des sous-agents et de Sonnet
  relus, ecrits  les tokens lus (cache compris) et écrits, les comptes de `cout.py`
  compactages, refus, rappels, erreurs   gestes refusés par le plugin ou les permissions, rappels du plugin reçus
               (hors réglages de début de message), autres erreurs d'outil
  skills       celles que la session a lancées
  essai        ce que son compte rendu dit avoir essayé : vérifié, en partie, pas essayé, sans code

    python3 mesures.py session                     en cloud seulement : la puce « Méthode » du compte rendu et ses lignes
    python3 mesures.py relever <dossier> [--depuis AAAA-MM-JJ]   au Mac : verse les sessions du projet
    python3 mesures.py lire <dossier> [--jours 28] [--json]      ce que dit le journal (l'audit le lit aussi)

En cloud, les transcriptions meurent avec la VM : la session colle la sortie de `session` dans son compte rendu, et
`findings.py relever --pr` (skill maestro), que toute clôture d'une ligne cloud exige, la verse ici. Relever deux fois
ne double rien : une session et un jour ne font qu'une ligne, la plus complète gagne. `relever` écrit le fichier et ne
committe pas. Code de retour 2 : roadmap introuvable, journal illisible (jamais écrasé), aucune transcription.

Python 3.9 et plus, bibliothèque standard seulement.
"""
import argparse
import csv
import datetime
import glob
import io
import json
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import cout  # noqa: E402

JOURNAL = "ROADMAP-mesures.csv"
COMPTES = ("appels", "relus", "ecrits", "agents", "sonnet", "compactages", "refus", "rappels", "erreurs")
COLONNES = ("date", "session", "task", "role", "lieu", "source", *COMPTES, "skills", "essai")
OBLIGES = ("appels", "relus", "ecrits")
JOURS = 28
PREMIER_RELEVE = 7  # jours : le premier relevé ne relit pas tout l'historique du Mac

JOUR = r"\d{4}-\d{2}-\d{2}"
SKILL = re.compile(r"[A-Za-z0-9][\w:.-]*", re.ASCII)
SESSION = re.compile(r"[A-Za-z0-9-]{4,40}", re.ASCII)
LIGNE = re.compile(r"^[ \t>*-]*`?mesure (%s)((?: [a-z]+=[^\s`]*)+)`?[ \t]*$" % JOUR, re.M)
UTILE = re.compile(r'"(assistant|user|attachment|custom-title|compact_boundary|stop_hook_summary)"')
# Un refus : le garde-fou du plugin, le mode auto ou une permission (les mots de cout_sessions.py, RM-879).
REFUS = re.compile(r"garde-fou|Plugin roadmap|Refusé|auto mode|[Pp]ermission[^.]{0,80}denied|hook error", re.S)
REGLAGES = ("SessionStart", "UserPromptSubmit")  # ce que le plugin redit à chaque message n'est pas un rappel
DU_PLUGIN = "Plugin roadmap"


class Erreur(Exception):
    pass


# ---------------------------------------------------------------- mesurer une transcription


def _jour(ts):
    """Le jour local d'un horodatage ; None s'il est illisible."""
    try:
        return datetime.datetime.fromisoformat(str(ts).replace("Z", "+00:00")).astimezone().date().isoformat()
    except ValueError:
        return None


def _faits(chemin):
    try:
        with open(chemin, encoding="utf-8", errors="replace") as f:
            for brut in f:
                if not UTILE.search(brut):
                    continue
                try:
                    e = json.loads(brut)
                except ValueError:
                    continue
                if isinstance(e, dict):
                    yield e
    except OSError:
        return


def _blocs(e):
    c = (e.get("message") or {}).get("content")
    return [b for b in c if isinstance(b, dict)] if isinstance(c, list) else []


def _evenements(e):
    """Les comptes qu'un fait ajoute, hors appels au modèle."""
    t = e.get("type")
    if t == "system" and e.get("subtype") == "compact_boundary":
        return {"compactages": 1}
    if t == "system" and e.get("subtype") == "stop_hook_summary":
        return {"rappels": sum(str(x).startswith(DU_PLUGIN) for x in e.get("hookErrors") or [])}
    if t == "attachment":
        a = e.get("attachment") or {}
        if a.get("type") != "hook_additional_context" or a.get("hookEvent") in REGLAGES:
            return {}
        c = a.get("content")
        return {"rappels": sum(str(x).startswith(DU_PLUGIN) for x in (c if isinstance(c, list) else [c]))}
    if t == "user":
        rates = [json.dumps(b.get("content"), ensure_ascii=False)[:600] for b in _blocs(e)
                 if b.get("type") == "tool_result" and b.get("is_error")]
        refus = sum(bool(REFUS.search(r)) for r in rates)
        return {"refus": refus, "erreurs": len(rates) - refus}
    return {}


def lire_transcription(chemin):
    """{"titre", "maestro", "appels": {id: {jour, relus, ecrits, sonnet, skills}}, "autres": [(uuid, jour, comptes)],
    "essais": {jour: verdict}} d'un fichier `.jsonl`."""
    r = {"titre": "", "maestro": False, "appels": {}, "autres": [], "essais": {}}
    for e in _faits(chemin):
        if e.get("type") == "custom-title":
            r["titre"] = e.get("customTitle") or r["titre"]
            continue
        jour = _jour(e.get("timestamp"))
        if jour is None:
            continue
        if e.get("type") != "assistant":
            comptes = _evenements(e)
            if any(comptes.values()):
                r["autres"].append((e.get("uuid"), jour, comptes))
            continue
        m = e.get("message") or {}
        u = m.get("usage")
        if not m.get("id") or not isinstance(u, dict) or m.get("model") in (None, "<synthetic>"):
            continue
        def nombre(k):
            return int(u[k]) if isinstance(u.get(k), (int, float)) else 0
        # Un appel tient sur plusieurs lignes : la dernière porte sa sortie finale.
        a = r["appels"].setdefault(m["id"], {"jour": jour, "ecrits": 0, "skills": []})
        a["relus"] = nombre("input_tokens") + nombre("cache_read_input_tokens") + nombre("cache_creation_input_tokens")
        a["ecrits"] = max(a["ecrits"], nombre("output_tokens"))
        a["sonnet"] = "sonnet" in str(m["model"]).lower()
        for b in _blocs(e):
            if b.get("type") == "tool_use" and b.get("name") == "Skill":
                nom = str((b.get("input") or {}).get("skill") or "")
                if SKILL.fullmatch(nom):
                    a["skills"].append(nom)
                    r["maestro"] = r["maestro"] or nom.split(":")[-1] == "maestro"
            elif b.get("type") == "text" and essai(b.get("text")):
                r["essais"][jour] = essai(b["text"])
    return r


def role(titre, maestro):
    """(rôle, numéro de task) d'une session, lus dans son titre."""
    m = re.match(r"\s*(?:#(\d+)|([A-Z]{2,4}-\d+))\b", titre)
    if m:
        return "task", m.group(1) or m.group(2)
    if titre.startswith("Gardien"):
        return "gardien", ""
    return ("maestro" if maestro or titre.startswith("Maestro") else "autre"), ""


def _du_projet(nom, projet):
    """Un dossier de transcriptions du projet, worktrees compris (`…-Roadmap`, `…-Roadmap-feat-x`, pas `…-Roadmap2`)."""
    if projet is None:
        return True
    prefixe = cout._echappe(os.path.abspath(os.path.expanduser(projet)))
    return nom == prefixe or nom.startswith(prefixe + "-")


def mesurer(projet=None, depuis=None, racine=None):
    """Les lignes du journal, une par session et par jour, rangées par jour ; `depuis` : un jour local, inclus."""
    racine = os.path.expanduser(racine or "~/.claude/projects")
    seuil = datetime.datetime.fromisoformat(depuis).timestamp() if depuis else None
    lues = []
    for chemin in glob.glob(os.path.join(racine, "*", "*.jsonl")):
        if not _du_projet(os.path.basename(os.path.dirname(chemin)), projet):
            continue
        if seuil is not None and os.path.getmtime(chemin) < seuil:
            continue
        t = lire_transcription(chemin)
        if t["appels"]:
            lues.append((min(a["jour"] for a in t["appels"].values()), os.path.getmtime(chemin), chemin, t))
    vus, rendu = set(), []
    # Une fourche recopie le passé de sa source, commencée avant elle : ce qui est déjà vu ne se compte pas deux fois.
    for _, _, chemin, t in sorted(lues, key=lambda x: x[:3]):
        jours = {}

        def ajouter(jour, comptes):
            r = jours.setdefault(jour, dict.fromkeys(COMPTES, 0))
            for k, v in comptes.items():
                r[k] += v
        skills = {}
        agents = glob.glob(os.path.join(chemin[:-len(".jsonl")], "**", "*.jsonl"), recursive=True)
        for source, agent in [(t, False)] + [(lire_transcription(g), True) for g in sorted(agents)]:
            for ident, a in source["appels"].items():
                if ident in vus:
                    continue
                vus.add(ident)
                ajouter(a["jour"], {"appels": 1, "relus": a["relus"], "ecrits": a["ecrits"],
                                    "agents": int(agent), "sonnet": int(a["sonnet"])})
                noms = skills.setdefault(a["jour"], [])
                noms.extend(s for s in a["skills"] if s not in noms)
            for uuid, jour, comptes in source["autres"]:
                if uuid is None or uuid not in vus:
                    vus.add(uuid)
                    ajouter(jour, comptes)
        r, task = role(t["titre"], t["maestro"])
        rendu += [dict(comptes, date=jour, session=os.path.basename(chemin)[:8], task=task, role=r,
                       skills=" ".join(skills.get(jour, [])), essai=t["essais"].get(jour, ""))
                  for jour, comptes in jours.items() if comptes["appels"] and (depuis is None or jour >= depuis)]
    return sorted(rendu, key=lambda r: (r["date"], r["session"]))


# ---------------------------------------------------------------- la ligne que colle une session cloud


def ligne(r):
    champs = ["session=" + r["session"]] + ["%s=%d" % (k, r[k]) for k in COMPTES]
    if r["skills"]:
        champs.append("skills=" + r["skills"].replace(" ", ","))
    return "mesure %s %s" % (r["date"], " ".join(champs))


def lire_lignes(texte):
    """Les mesures collées dans un compte rendu. Un texte de PR est une donnée : une ligne mal formée ne se lit pas."""
    rendu = []
    for m in LIGNE.finditer(texte or ""):
        champs = dict(c.split("=", 1) for c in m.group(2).split())
        skills = [s for s in champs.pop("skills", "").split(",") if s]
        session = champs.pop("session", "")
        try:
            datetime.date.fromisoformat(m.group(1))
        except ValueError:
            continue
        if (not SESSION.fullmatch(session) or any(k not in champs for k in OBLIGES)
                or any(k not in COMPTES or not re.fullmatch(r"[0-9]{1,15}", v) for k, v in champs.items())
                or not all(SKILL.fullmatch(s) for s in skills)):
            continue
        rendu.append(dict({k: int(champs.get(k, 0)) for k in COMPTES}, date=m.group(1), session=session[:8],
                          skills=" ".join(skills)))
    return rendu


def puce(rangs):
    """La puce « Méthode » du compte rendu, ses skills et ses mesures remplies ; la session y dit le reste."""
    skills = list(dict.fromkeys(s for r in rangs for s in r["skills"].split()))
    return "\n".join(["- **Méthode** : <N> reprise(s) ; skills : %s ; sauté : <rien, ou l'étape sautée et pourquoi>"
                      % (", ".join(skills) or "aucune")] + ["  - " + ligne(r) for r in rangs])


def _puce(texte, nom):
    """Le texte d'une puce `- **<nom>** : …` d'un compte rendu, sous-puces comprises ; None sans elle."""
    m = re.search(r"^[ \t]*[-*][ \t]+\*\*%s\*\*[ \t]*:[ \t]*(.*(?:\n[ \t]+[-*].*)*)" % re.escape(nom), texte or "",
                  re.M | re.I)
    return m.group(1).strip() if m else None


def reprises(texte):
    """Le nombre de reprises que dit la puce « Méthode » ; None quand elle ne le dit pas."""
    m = re.search(r"\b(\d{1,3}|aucune|zéro|une)\s+reprise", _puce(texte, "Méthode") or "", re.I)
    if not m:
        return None
    mot = m.group(1).lower()
    return int(mot) if mot.isdigit() else int(mot == "une")


def essai(texte):
    """Le verdict de la puce « Essayé en vrai » (RM-844), sans son texte ; vide sans elle."""
    dit = (_puce(texte, "Essayé en vrai") or "").lower().replace("’", "'")
    if not dit or dit.startswith("<"):
        return ""
    if dit.lstrip("« ").startswith("sans code"):
        return "sans code"
    if re.match(r"(pas|non|rien|aucun|impossible|je n'ai (pas|rien))\b", dit):
        return "pas essayé"
    return "en partie" if "pas prouvé" in dit else "vérifié"


# ---------------------------------------------------------------- le journal


def _appels(r):
    return int(r["appels"]) if re.fullmatch(r"[0-9]+", r.get("appels") or "") else 0


def charger(dossier):
    """(colonnes, lignes) du journal ; ses colonnes par défaut quand il n'existe pas encore."""
    chemin = os.path.join(dossier, JOURNAL)
    if not os.path.exists(chemin):
        return list(COLONNES), []
    with open(chemin, encoding="utf-8", newline="") as f:
        lecteur = csv.DictReader(io.StringIO(f.read()))
    entete, rangs = list(lecteur.fieldnames or []), list(lecteur)
    if not {"date", "session"} <= set(entete) or any(
            None in r or not re.fullmatch(JOUR, r["date"] or "") for r in rangs):
        raise Erreur("%s illisible : rien n'est écrit, répare-le d'abord" % chemin)
    # La porte (RM-897) garde les lignes des deux côtés : la plus complète d'une session et d'un jour compte.
    par_cle = {}
    for r in rangs:
        moins, plus = sorted((par_cle.get((r["date"], r["session"]), {}), r), key=_appels)
        par_cle[r["date"], r["session"]] = dict(moins, **{k: v for k, v in plus.items() if v or k not in moins})
    return (entete + [c for c in COLONNES if c not in entete],
            [{k: v or "" for k, v in r.items()} for r in par_cle.values()])


def verser(dossier, rangs):
    """Pose les lignes au journal et rend le nombre de celles qui ont changé. La plus complète d'une session et d'un
    jour gagne ; ce qu'un relevé ne sait pas (sa task, son essai) ne s'efface pas."""
    sys.path.append(os.path.join(ICI, "..", "..", "..", "scripts"))
    import porte  # à l'appel : une session cloud qui se mesure n'en a pas besoin

    try:
        with porte.verrou(dossier):  # `findings.py` y verse aussi (RM-898)
            return _verser(dossier, rangs)
    except porte.Refus as e:
        raise Erreur(str(e))


def _verser(dossier, rangs):
    entete, journal = charger(dossier)
    par_cle = {(r["date"], r["session"]): r for r in journal}
    changees = set()
    for neuf in rangs:
        cle = (neuf["date"], neuf["session"])
        r = par_cle.setdefault(cle, {})
        avant = dict(r)
        garde = int(r.get("appels") or 0) > int(neuf["appels"])
        r.update({k: str(v) for k, v in neuf.items()
                  if k in COLONNES and v not in ("", None) and not (garde and k in (*COMPTES, "skills"))})
        if r != avant:
            changees.add(cle)
    if changees:
        chemin = os.path.join(dossier, JOURNAL)
        with open(chemin + ".tmp", "w", encoding="utf-8", newline="") as f:
            ecrivain = csv.DictWriter(f, entete, restval="", lineterminator="\n")
            ecrivain.writeheader()
            ecrivain.writerows(par_cle[c] for c in sorted(par_cle))
        os.replace(chemin + ".tmp", chemin)
    return len(changees)


def _numero(task):
    return re.sub(r"\D", "", task or "")


def cout_task(dossier, numero):
    """Les colonnes `tokens` et `sonnet` d'un bilan, d'après les mesures de la task ; vide sans aucune."""
    rs = [r for r in charger(dossier)[1] if _numero(r.get("task")) == _numero(numero)]

    def somme(k):
        return sum(int(r.get(k) or 0) for r in rs)
    if not somme("appels"):
        return {}
    return {"tokens": "%.1f" % ((somme("relus") + somme("ecrits")) / 1e6),
            "sonnet": str(round(100 * somme("sonnet") / somme("appels")))}


def situer(projet, lecture=False):
    """Le dossier de la roadmap d'un projet, sur `main` pour y écrire."""
    sys.path.insert(0, os.path.join(ICI, "..", "..", "audit", "scripts"))
    import audit  # à l'appel : une session cloud qui se mesure n'en a pas besoin

    try:
        return audit.situer(projet, lecture=lecture)[1]
    except audit.Erreur as e:
        raise Erreur("roadmap introuvable : %s" % e)


def en_cloud():
    return os.environ.get("CLAUDE_CODE_REMOTE", "").strip().lower() == "true"


def relever(projet, depuis=None, racine=None):
    """Verse au journal les sessions de cette machine, depuis le dernier jour versé (repris : il n'était pas fini)."""
    dossier = situer(projet)
    lieu = "cloud" if en_cloud() else "mac"
    if depuis is None:
        faits = [r["date"] for r in charger(dossier)[1] if r.get("lieu") == lieu]
        depuis = max(faits) if faits else (
            datetime.date.today() - datetime.timedelta(days=PREMIER_RELEVE)).isoformat()
    rangs = [dict(r, lieu=lieu) for r in mesurer(projet, depuis, racine)]
    return dossier, depuis, verser(dossier, rangs)


def lire(projet, jours=JOURS, jour=None):
    """Ce que dit le journal sur `jours` jours : par rôle et par lieu, puis les tasks menées sans skill de méthode."""
    depuis = (datetime.date.fromisoformat(jour or datetime.date.today().isoformat())
              - datetime.timedelta(days=jours)).isoformat()
    rs = [r for r in charger(situer(projet, lecture=True))[1] if r["date"] > depuis]
    out = {"depuis": depuis, "message": None if rs else "pas de journal des mesures sur la période : rien à lire",
           "roles": [], "sans_methode": [], "essais": {}}
    total = sum(int(r.get("relus") or 0) for r in rs)
    for cle in sorted({(r.get("role") or "autre", r.get("lieu") or "") for r in rs}):
        ss = [r for r in rs if (r.get("role") or "autre", r.get("lieu") or "") == cle]
        sommes = {k: sum(int(r.get(k) or 0) for r in ss) for k in COMPTES}
        out["roles"].append(dict(sommes, role=cle[0], lieu=cle[1], sessions=len({r["session"] for r in ss}),
                                 part_relus=round(100 * sommes["relus"] / total) if total else 0))
    par_task = {}
    for r in rs:
        if r.get("task"):
            par_task.setdefault(r["task"], []).append(r)
    for task, ss in par_task.items():
        if not any(s.startswith("superpowers:") or s == "roadmap:impact" for r in ss for s in r.get("skills", "").split()):
            out["sans_methode"].append(task)
        verdict = next((r["essai"] for r in reversed(ss) if r.get("essai")), "")
        if verdict:
            out["essais"][verdict] = out["essais"].get(verdict, 0) + 1
    return out


def rendre(lu):
    if lu["message"]:
        return lu["message"]
    lignes = ["Mesures depuis le %s" % lu["depuis"], "",
              "| Rôle | Lieu | Sessions | Appels | M tokens relus | Part | Compactages | Refus | Rappels | Erreurs |",
              "|" + "---|" * 10]
    for r in lu["roles"]:
        lignes.append("| %s | %s | %d | %d | %.1f | %d %% | %d | %d | %d | %d |" % (
            r["role"], r["lieu"], r["sessions"], r["appels"], r["relus"] / 1e6, r["part_relus"], r["compactages"],
            r["refus"], r["rappels"], r["erreurs"]))
    if lu["sans_methode"]:
        lignes += ["", "Sans aucune skill de méthode : %s" % ", ".join(lu["sans_methode"])]
    if lu["essais"]:
        lignes += ["", "Essayé en vrai : %s" % ", ".join("%s %d" % x for x in sorted(lu["essais"].items()))]
    return "\n".join(lignes)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("action", choices=("session", "relever", "lire"))
    p.add_argument("dossier", nargs="?", help="le dossier principal du projet (relever, lire)")
    p.add_argument("--depuis", help="relever : à partir de ce jour (sinon le dernier jour versé)")
    p.add_argument("--jours", type=int, default=JOURS)
    p.add_argument("--json", action="store_true")
    p.add_argument("--racine", help="le dossier des transcriptions (par défaut ~/.claude/projects)")
    a = p.parse_args(argv)
    try:
        if a.action == "session":
            # F388 (RM-880) : hors cloud, ce dossier mêle toutes les sessions de la machine.
            if a.racine is None and not en_cloud():
                raise Erreur("« session » ne sert qu'en cloud : au Mac, écris la puce « Méthode » à la main, tes "
                             "comptes sont relevés à part (« relever <dossier> »)")
            rangs = mesurer(racine=a.racine)
            if not rangs:
                raise Erreur("aucun journal de session ici : dis « mesures : aucune » dans la puce « Méthode »")
            print(puce(rangs))
            return 0
        if not a.dossier:
            raise Erreur("%s demande le dossier principal du projet" % a.action)
        if a.action == "lire":
            lu = lire(a.dossier, a.jours)
            print(json.dumps(lu, ensure_ascii=False, indent=1) if a.json else rendre(lu))
            return 0
        dossier, depuis, n = relever(a.dossier, a.depuis, a.racine)
        print("Mesures depuis le %s : %s" % (depuis, "%d ligne%s versée%s dans %s, à committer" % (
            n, "s"[:n > 1], "s"[:n > 1], os.path.join(dossier, JOURNAL)) if n else "rien de neuf"))
        return 0
    except Erreur as e:
        print("mesures.py : %s" % e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
