#!/usr/bin/env python3
"""Mission cloud (#467, #473) : une tâche qui n'a besoin que des connecteurs (adBricks, Gmail, Sheets…) part en
mission, par la carte cloud de l'app lancée depuis un dépôt porte (`depot` de .claude/roadmap.json, le dépôt GitHub
du projet sans code). La carte est visible dans la barre latérale, BBR y écrit, sans branche ni PR : la mission pose
son rappel de retour `#ID · retour`, et Maestro relit sa fin (voir `docs/session-cloud.md`, « Une mission par carte »,
et la décision #473 de `docs/decisions.md`). La routine claude.ai à un seul passage reste la voie d'une tâche
planifiée, sans carte.

Le lancement et la lecture passent par l'outil RemoteTrigger de Claude Code (le jeton reste dans l'outil) : ce script
ne parle à aucun réseau, il prépare et il lit.

  python3 mission_cloud.py corps ID NOM [--connecteur UUID NOM URL]… [--modele M] [--environnement E] < consigne
      Le corps JSON de `RemoteTrigger create` : routine « #ID · NOM · mission », sans cron, éteinte (elle ne part que
      par `run`), sans dépôt, les connecteurs nommés, et la consigne suivie de la phrase de fin attendue.
  python3 mission_cloud.py fin [--ecrire ID --racine DOSSIER] < journal
      Lit la sortie de `RemoteTrigger get_run_log` : `en cours`, `fait`, `echec` ou `sans phrase`, et la phrase.
      Avec `--ecrire ID --racine DOSSIER`, garde aussi cet état pour le panneau (#469) dans `roadmap-missions.json`,
      sous `DOSSIER/.git/` s'il existe (le `.git` commun depuis un worktree), sinon `DOSSIER/.claude/` (sans l'un ni l'autre : message et sortie 2). Le
      fichier fusionne avec l'existant, garde les 50 missions les plus récentes et s'écrit par un fichier temporaire
      renommé ; illisible, il est remplacé. Contrat : {"version": 1, "missions": {"<id>": {"etat": …, "phrase"?: …,
      "at": "<ISO UTC>"}}}. Maestro l'appelle ainsi à chaque relecture d'une mission.
      Les lignes « Hors de ma tâche : … » de ses fins de tour (RM-551) partent alors au registre des findings du projet
      (`findings.py`, source « mission #ID »), sans doublon d'une relecture à l'autre ; roadmap introuvable ou registre
      illisible : l'état reste écrit, les lignes s'affichent avec la commande `findings.py relever`. Sans `--ecrire`,
      elles s'affichent seulement.
  python3 mission_cloud.py trouver ID < liste
      Lit la sortie de `RemoteTrigger list` : les routines de mission de la tâche ID, leur dernière session.
  python3 mission_cloud.py carte ID < consigne
      La consigne d'une mission lancée par une carte cloud de l'app (#473, voie retenue) : elle commence par poser le
      rappel « #ID · retour » (`send_later`), qui porte le numéro de sa session, et finit par la phrase de fin.
  python3 mission_cloud.py retour ID < liste
      Lit la sortie de `RemoteTrigger list` : le rappel « #ID · retour » et la session qui l'a posé, à relire par
      `RemoteTrigger get_run_log` puis `fin`.

`carte` et `corps`, « Autoriser le cloud » sur Off (RM-625, `cloud_permis.py`) : rien sur la sortie standard, la raison et la voie
du Mac sur l'erreur standard, code 4. Les autres commandes ne changent pas : une mission déjà partie se relit.

L'analyse est pure (`corps`, `fin`, `trouver`) et se teste sur des sorties gardées. Python 3.9+, bibliothèque standard.
"""

import argparse
import datetime
import json
import os
import re
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import modeles  # noqa: E402
import cloud_permis  # noqa: E402
import documents_cloud  # noqa: E402
import etat_local  # noqa: E402
import findings  # noqa: E402
import numeros  # noqa: E402

ENVIRONNEMENT = "env_011111111111111111111117"  # l'environnement cloud par défaut du compte (« Default »)
MODELE = modeles.IDS["sonnet"]
FIN_CONSIGNE = ("\n\nCe run n'est pas surveillé : ne pose aucune question. Ta dernière ligne, seule, est exactement "
                "« Fait : … » (ce qui est fait, en une phrase) ou « Échec : … » (pourquoi, et ce qui n'a pas été "
                "écrit).")
# #758 : en cloud, publier un Artifact attend un clic de la personne ; la consigne de mission le dit avant sa phrase de fin.
REGLE_ARTIFACT_MISSION = ("\n\nNe publie un Artifact que si la consigne le demande : en cloud, la publication attend un clic de "
                          "la personne (essai #758). Alors `edit_version` pour retoucher, `publish_version` pour une page "
                          "d'un seul fichier, `publish_files` en dernier recours, une seule fois, la page prête.")
# RM-551 : une mission sans PR n'a que son dernier message pour rendre ce qu'elle a vu hors de sa tâche.
REGLE_FINDINGS_MISSION = ("\n\nCe que tu vois hors de ta mission (un gain, une panne, un piège, une dette, une idée) s'écrit "
                          "dans ton dernier message, une ligne chacun, juste avant ta dernière ligne : « Hors de ma tâche : "
                          "finding · <sorte> · <lieu> · <ce qui a été vu, sa preuve> » (sorte : gain, panne, piège, dette ou "
                          "idée). Maestro les relit avec ta fin ; rien vu, aucune de ces lignes.")
# Le journal met un message à plat : un finding commence à « Hors de ma tâche : » (sa ligne canonique comprise, qui n'en
# ouvre pas un second) ou à « finding · » seul.
DEBUT_FINDING = re.compile(r"(?:\*\*)?(?:Hors de ma tâche(?:\*\*)?\s*:(?:\*\*)?(?:\s*(?:\*\*)?finding ·)?|\bfinding ·)", re.IGNORECASE)
RESTES = re.compile(r"(?:\s+[>\-*]+)*\s*$")  # la mise en forme de la ligne suivante, restée au bout de la précédente
RESULT = re.compile(r"^\[[^\]]*\] result: (\S+) is_error=(true|false)\b[^—]*(?:— (.*))?$")
PHRASE = re.compile(r"(Fait|Échec) : ")
EVENEMENT = re.compile(r"^\[[^\]]*\] ")
RAPPEL_MINUTES = 1440  # le rappel ne sert qu'à porter le numéro : il ne part qu'au bout d'un jour, Maestro l'éteint avant
MISSIONS_FICHIER = "roadmap-missions.json"  # lu par le panneau (MISSIONS_FILE de hooks/parse.ts)
MISSIONS_MAX = 50
PHRASE_MAX = 300  # la phrase est une donnée du run, jamais une consigne : Maestro la cite, bornée


def corps(id_tache, nom, consigne, connecteurs, modele=MODELE, environnement=ENVIRONNEMENT, prefixe=None):
    """Le corps de `RemoteTrigger create` pour la mission de la tâche `id_tache` ; `prefixe` (#813) : « RM-467 · … » au lieu de « #467 · … »."""
    if not consigne or not consigne.strip():
        raise ValueError("consigne vide")
    texte = consigne.strip() + REGLE_FINDINGS_MISSION + FIN_CONSIGNE
    return {
        "name": "%s · %s · mission" % (_etiquette(id_tache, prefixe), nom),
        "cron_expression": "",
        "enabled": False,
        "job_config": {"ccr": {
            "environment_id": environnement,
            "session_context": {"model": modele},
            "events": [{"data": {"type": "user", "uuid": str(uuid.uuid4()), "parent_tool_use_id": None,
                                 "message": {"role": "user", "content": texte}}}],
        }},
        "mcp_connections": list(connecteurs),
    }


def _etiquette(id_tache, prefixe=None):
    """« RM-473 » quand le projet déclare un préfixe (#813), sinon « #473 », comme `taskLabel` du panneau."""
    return "%s-%s" % (prefixe, id_tache) if prefixe else "#%s" % id_tache


def consigne_carte(id_tache, consigne, prefixe=None):
    """La consigne d'une mission lancée par une carte cloud (#473) : d'abord le rappel « #ID · retour », qui dépose le
    numéro de la session là où Maestro le lit depuis le Mac (`RemoteTrigger list`), puis la consigne et sa phrase de fin.
    """
    if not consigne or not consigne.strip():
        raise ValueError("consigne vide")
    rappel = ("Avant tout, pose ton rappel de retour : appelle l'outil `send_later` du serveur claude-code-remote "
              "(charge-le par ToolSearch s'il est différé) avec name « %s · retour », delay_minutes %d et message "
              "« Retour de la mission %s : rien à faire, termine. ». Il porte le numéro de ta session : c'est par lui "
              "que Maestro relit ta fin. Le dépôt cloné ne sert pas : ne lis aucun de ses fichiers, n'y écris rien."
              % (_etiquette(id_tache, prefixe), RAPPEL_MINUTES, _etiquette(id_tache, prefixe)))
    return rappel + "\n\n" + consigne.strip() + REGLE_ARTIFACT_MISSION + REGLE_FINDINGS_MISSION + FIN_CONSIGNE


def consigne_de_ligne(id_tache, projet, libelle, prefixe=None, documents=()):
    """La consigne d'une carte de mission tirée de sa ligne (#510), celle que pose le ▶ Cloud du panneau
    (`missionCardPrompt`) : le libellé aplati (accents graves en apostrophes, blancs en un espace), puis l'ordre de
    ne faire que lui ; `documents` (RM-870) : ceux que la VM ne voit pas, avec leur texte."""
    bloc = documents_cloud.bloc_documents(list(documents))
    plat = " ".join(libelle.replace("`", "'").split()).rstrip(".")
    return consigne_carte(id_tache, "Mission %s du projet %s : %s. Fais exactement ce que dit cette ligne, rien "
                                    "d'autre : une écriture qu'elle ne nomme pas ne se fait pas."
                                    % (_etiquette(id_tache, prefixe), projet, plat)
                          + ("\n\n" + bloc if bloc else ""), prefixe)


def _json_tete(sortie):
    """Le premier objet JSON d'une sortie de RemoteTrigger (après « HTTP 200 »), ou {}."""
    debut = sortie.find("{")
    if debut < 0:
        return {}
    try:
        objet, _ = json.JSONDecoder().raw_decode(sortie[debut:])
        return objet if isinstance(objet, dict) else {}
    except ValueError:
        return {}


def findings_de(texte):
    """Les lignes « Hors de ma tâche : … » d'un texte mis à plat, chacune coupée au début de la suivante, ou à la
    dernière phrase de fin quand elle vient après (un « Échec : » cité plus tôt reste dans son finding). Seules celles
    que `findings.lire` reconnaît, les illisibles comprises : le relevé les nomme."""
    debuts = [m.start() for m in DEBUT_FINDING.finditer(texte)]
    phrases = [m.start() for m in PHRASE.finditer(texte)]
    lignes = []
    for i, debut in enumerate(debuts):
        bout = debuts[i + 1] if i + 1 < len(debuts) else len(texte)
        if phrases and debut < phrases[-1] < bout:
            bout = phrases[-1]
        ligne = RESTES.sub("", texte[debut:bout])
        if findings.lire(ligne):
            lignes.append(ligne)
    return lignes


def fin(journal):
    """L'état d'une mission d'après son journal : sa dernière ligne `result:` et la dernière phrase « Fait : » ou
    « Échec : » de la session, cherchée dans les fins de tour de Claude (#581 : une question posée après la phrase,
    et sa réponse, ne la font pas lire « sans phrase » ; cas de la mission AAFES #644). `findings` (RM-551) : les
    lignes de `findings_de` de toutes les fins de tour, dans l'ordre, sans doublon, même tant qu'elle tourne."""
    session = _json_tete(journal).get("session_id")
    # Seule la dernière ligne d'événement dit si la mission tourne encore : une ligne « result: » plus haut finit un
    # tour, pas la session (la personne a pu relancer la mission).
    evenements = [l.strip() for l in journal.splitlines() if EVENEMENT.match(l.strip())]
    resultat = RESULT.match(evenements[-1]) if evenements else None
    vus = {}  # la ligne canonique de `findings.lire` : la même, en gras ou non, ne compte qu'une fois
    for tour in filter(None, map(RESULT.match, evenements)):
        for ligne in findings_de(tour.group(3) or ""):
            vus.setdefault(findings.lire(ligne)[0]["brut"], ligne)
    lignes = list(vus.values())
    if resultat is None:
        return {"etat": "en cours", "phrase": None, "session": session, "findings": lignes}
    phrase = None
    # Du tour le plus récent au plus ancien : seules les fins de tour (`result:`) parlent pour Claude, jamais un
    # message de la personne ni une sortie d'outil.
    for ligne in reversed(evenements):
        tour = RESULT.match(ligne)
        texte = (tour.group(3) or "") if tour else ""
        debuts = [m.start() for m in PHRASE.finditer(texte)]
        if debuts:
            phrase = texte[debuts[-1]:].strip()[:PHRASE_MAX]
            break
    if resultat.group(2) == "true":
        etat = "echec"
    elif phrase is None:
        etat = "sans phrase"
    else:
        etat = "fait" if phrase.startswith("Fait") else "echec"
    return {"etat": etat, "phrase": phrase, "session": session, "findings": lignes}


def ecrire_etat(racine, id_tache, etat, maintenant=None, session=None):
    """Garde l'état d'une mission pour le panneau (#469) : `racine`/.git/ (le commun depuis un worktree, F414) sinon
    `racine`/.claude/. Rend le chemin écrit.
    `session` : la session cloud lue au retour (`retour`), par laquelle le panneau archive la mission (#510, C8) ; une
    session déjà gardée reste quand elle n'est pas redite."""
    candidats = etat_local.chemins(racine, MISSIONS_FICHIER)
    chemin = candidats[0]
    if not os.path.isdir(os.path.dirname(chemin)):
        raise ValueError("ni .git ni .claude dans %s" % racine)
    missions = {}
    for ancien in reversed(candidats):  # le repli d'abord : ce qu'il sait ne se perd pas, le fichier courant l'emporte
        try:
            with open(ancien, encoding="utf-8") as f:
                lu = json.load(f)
            if isinstance(lu, dict) and lu.get("version") == 1 and isinstance(lu.get("missions"), dict):
                missions.update({k: v for k, v in lu["missions"].items() if isinstance(v, dict)})
        except (OSError, ValueError):
            pass
    entree = {"etat": etat["etat"]}
    if etat.get("phrase"):
        entree["phrase"] = etat["phrase"]
    avant = missions.get(str(id_tache), {}).get("session")
    if session or avant:
        entree["session"] = session or avant
    quand = maintenant or datetime.datetime.now(datetime.timezone.utc)
    entree["at"] = quand.strftime("%Y-%m-%dT%H:%M:%SZ")
    missions[str(id_tache)] = entree
    recentes = sorted(missions.items(), key=lambda kv: str(kv[1].get("at", "")), reverse=True)[:MISSIONS_MAX]
    temporaire = "%s.%d.tmp" % (chemin, os.getpid())
    with open(temporaire, "w", encoding="utf-8") as f:
        json.dump({"version": 1, "missions": dict(recentes)}, f, ensure_ascii=False, indent=1)
    os.replace(temporaire, chemin)
    return chemin


def rendre_findings(lignes, id_tache=None, racine=None):
    """Ce que `fin` dit des findings d'une mission ; avec `racine` (`--ecrire`), ils partent d'abord au registre du
    projet. Un registre hors d'atteinte ne change rien à la fin lue : les lignes et la commande s'affichent."""
    if not lignes:
        return
    if racine:
        try:
            entres, illisibles = findings.relever_textes(racine, int(id_tache), lignes, "mission #%s" % id_tache)
        except (findings.Erreur, OSError, ValueError) as e:
            print("Findings non relevés (%s) :" % e)
        else:
            if entres:
                print("%s au registre : %s. %s (findings.py sort)." % (
                    "%d findings relevés" % len(entres) if len(entres) > 1 else "1 finding relevé",
                    ", ".join("F%d" % e["n"] for e in entres),
                    "Donne à chacun son sort" if len(entres) > 1 else "Donne-lui son sort"))
            elif len(illisibles) < len(lignes):
                print("Findings déjà au registre.")
            for brut in illisibles:
                print("Illisible, non relevé : %s" % brut)
            return
    print("\n".join(lignes))
    if racine:
        print("Mets ces lignes dans un fichier, puis : python3 findings.py relever %s --de %s <fichier>" % (racine, id_tache))


def _tete(id_tache, prefixe=None):
    """La regex de « #ID » ou « XX-ID » en tête d'un nom ; avec `prefixe` (RM-840), « #ID » ou le sien seulement."""
    return r"(?:#|%s-)%s" % (re.escape(prefixe) if prefixe else "[A-Z]{2,4}", re.escape(str(id_tache)))


def trouver(liste, id_tache, prefixe=None):
    """Les routines de mission de la tâche : nom « #ID · … », id exact."""
    tete = re.compile(r"^%s(?!\d)" % _tete(id_tache, prefixe))
    rendu = []
    for r in _json_tete(liste).get("data") or []:
        if not tete.match(r.get("name") or "") or (r.get("name") or "").endswith(" · retour"):
            continue
        dernier = r.get("last_run") or {}
        rendu.append({"routine": r.get("id"), "nom": r.get("name"), "session": dernier.get("session_id"),
                      "statut": dernier.get("status"), "lance": dernier.get("fired_at")})
    return rendu


def retour_mission(liste, id_tache, prefixe=None):
    """Le rappel « #ID · retour » d'une mission lancée par carte (#473) et la session qui l'a posé."""
    rendu = []
    for r in _json_tete(liste).get("data") or []:
        nom = (r.get("name") or "").strip()
        # #813 : « #7 · retour » ou « RM-7 · retour » (projet à préfixe).
        if not re.fullmatch(_tete(id_tache, prefixe) + " · retour", nom) \
                or not r.get("persistent_session_id"):
            continue
        rendu.append({"routine": r.get("id"), "session": r["persistent_session_id"], "actif": bool(r.get("enabled"))})
    return rendu


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("corps")
    c.add_argument("id")
    c.add_argument("nom")
    c.add_argument("--connecteur", nargs=3, action="append", default=[], metavar=("UUID", "NOM", "URL"))
    c.add_argument("--modele", default=MODELE)
    c.add_argument("--environnement", default=ENVIRONNEMENT)
    c.add_argument("--prefixe", metavar="RM", help="le préfixe de numéro du projet (#813) : « RM-467 · … » ; sans lui, « #467 · … »")
    f = sub.add_parser("fin")
    f.add_argument("--ecrire", metavar="ID")
    f.add_argument("--racine", metavar="DOSSIER")
    f.add_argument("--session", metavar="SESSION", help="la session lue par `retour`, gardée pour l'archivage (#510)")
    t = sub.add_parser("trouver")
    t.add_argument("id")
    k = sub.add_parser("carte")
    k.add_argument("id")
    k.add_argument("--depot", metavar="DOSSIER", help="la consigne tirée de la ligne #id, celle du ▶ Cloud du panneau (#510)")
    k.add_argument("--prefixe", metavar="RM", help="le préfixe de numéro du projet (#813) ; avec --depot, celui de .claude/roadmap.json")
    r = sub.add_parser("retour")
    r.add_argument("id")
    a = p.parse_args(argv)
    if a.cmd == "fin" and bool(a.ecrire) != bool(a.racine):
        print("mission_cloud : --ecrire et --racine vont ensemble", file=sys.stderr)
        return 2
    if a.cmd in ("carte", "corps") and not cloud_permis.permis():
        return cloud_permis.refuser("mission_cloud", "poser la carte sans `target`, en local")
    # #813 : « RM-694 » vaut « 694 » ; le préfixe d'un autre projet que celui du dossier, sinon de --prefixe, est refusé (RM-840).
    porte = None  # le préfixe que porte l'id donné : `trouver` et `retour` s'en tiennent à lui
    ident = a.ecrire if a.cmd == "fin" else a.id
    if ident:
        dossier = a.racine if a.cmd == "fin" else getattr(a, "depot", None)
        prefixe = (numeros.prefixe_du_projet(dossier) if dossier else None) or getattr(a, "prefixe", None)
        ref = numeros.ref_tache(ident)
        if ref:
            porte = ref[0]
            try:
                numeros.numero_du_projet(ident, prefixe)
            except numeros.NumeroEtranger as e:
                print("mission_cloud : %s" % e, file=sys.stderr)
                return 2
            if a.cmd == "fin":
                a.ecrire = ref[1]
            else:
                a.id = ref[1]
    if a.cmd == "carte" and a.depot:
        import brief_cloud  # noqa: E402 : la ligne et le nom du projet, lus comme le brief cloud
        try:
            ligne = brief_cloud.ligne_de(a.depot, a.id)
        except (brief_cloud.ErreurLigne, OSError, ValueError) as e:
            print("mission_cloud : %s" % e, file=sys.stderr)
            return 2
        print(consigne_de_ligne(a.id, brief_cloud.nom_projet(a.depot), ligne["libelle"],
                                a.prefixe or brief_cloud.numeros.prefixe_du_projet(a.depot)))
        return 0
    entree = sys.stdin.read()
    if a.cmd == "corps":
        cons = [{"connector_uuid": u, "name": n, "url": url} for u, n, url in a.connecteur]
        try:
            print(json.dumps(corps(a.id, a.nom, entree, cons, a.modele, a.environnement, a.prefixe), ensure_ascii=False))
        except ValueError as e:
            print("mission_cloud : %s" % e, file=sys.stderr)
            return 2
    elif a.cmd == "fin":
        f = fin(entree)
        if a.ecrire:
            try:
                ecrire_etat(a.racine, a.ecrire, f, session=a.session)
            except (ValueError, OSError) as e:
                print("mission_cloud : %s" % e, file=sys.stderr)
                return 2
        print("%s · « %s »" % (f["etat"], f["phrase"]) if f["phrase"] else f["etat"])
        rendre_findings(f["findings"], a.ecrire, a.racine)
    elif a.cmd == "carte":
        try:
            print(consigne_carte(a.id, entree, a.prefixe))
        except ValueError as e:
            print("mission_cloud : %s" % e, file=sys.stderr)
            return 2
    elif a.cmd == "retour":
        print(json.dumps(retour_mission(entree, a.id, porte), ensure_ascii=False))
    else:
        print(json.dumps(trouver(entree, a.id, porte), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
