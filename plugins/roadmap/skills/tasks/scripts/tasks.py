#!/usr/bin/env python3
"""Tenir la roadmap au quotidien (#158) : le contexte (règles, déclarations, prochain numéro), le
rapprochement d'une action avec les tâches du même sujet, puis l'écriture des opérations validées
(ajouter, compléter, redater, cocher sur preuve, abandonner, mettre en pause), essai à blanc d'abord, tout ou rien.

python3 tasks.py context FOLDER [--day YYYY-MM-DD] > context.json
python3 tasks.py match FOLDER --text "…" [--text "…"]
python3 tasks.py lots FOLDER       (#320 : les tâches ouvertes à verser l'une dans l'autre)
python3 tasks.py groupes FOLDER    (#438 : les tâches ouvertes d'un même thème à ranger sous un thème)
python3 tasks.py write FOLDER --operations operations.json [--apply] [--json]
python3 tasks.py commit FOLDER --ids 448[,450] -m "titre" [-m "corps"]   (#684 : committe les seules lignes de ces
                                   numéros ; plusieurs -m se suivent en paragraphes, comme dans git commit, RM-830)

`write` finit par le compte rendu (#232), en lignes de journal depuis #261 : une puce par tâche, son glyphe devant.
Une clôture (`done`, `handoff`) d'une ligne cloud ou à PR poste, après l'écriture, « ligne close par Maestro le …, version X.Y.Z »
sur sa PR (`POSTER_SIGNAL`, #588) ; jamais bloquant, jamais en essai à blanc ; pas reposté quand un commentaire
s'ouvre déjà sur cette phrase, une simple citation ne comptant pas (`_est_signal`, #719). Toute clôture le dit (#776) : la PR
vient du registre des findings, puis de la preuve (« PR 147 », « PR owner/repo#147 »), puis de la branche, puis du titre
« #N » ; aucune PR trouvée s'écrit dans la sortie, jamais en silence. De même `lot-done` poste « lot C compté par
Maestro le …, version X.Y.Z, lots:3/6 » sur la PR du lot (#795 : `pr`, sinon `branch`, sinon le titre « #N · … · lot C »),
et dit « NON posté » avec la commande `gh pr comment` quand il n'y arrive pas.

Après l'écriture aussi, la prise `prise/<task>` des lignes closes, abandonnées ou rendues (prise morte levée) s'enlève
(`ENLEVER_PRISES`, RM-896), en un appel ; jamais bloquant : « Prise pas enlevée » donne la commande à refaire.

Le chrono d'un `write` sur une roadmap de la taille des plus grosses : `banc_tasks.py` (#649,
docs/plans/feat-tasks-py-write-plus-rapide/note.md).

Python 3.9 et plus, bibliothèque standard seulement. Hérite du moteur d'écriture de l'audit
(`audit._Preparation`) et lit la grammaire par l'import de la skill onboarding : les trois skills
lisent et écrivent une ligne de la même façon.
"""

import contextlib
import csv
import datetime
import functools
import io
import json
import math
import os
import re
import shlex
import subprocess
import sys
import unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "..", "onboarding", "scripts"))
sys.path.insert(0, os.path.join(ICI, "..", "..", "audit", "scripts"))
import audit  # noqa: E402
import cout  # noqa: E402
import mesures  # noqa: E402
import importer as im  # noqa: E402
import onboarding as ob  # noqa: E402

import porte  # noqa: E402 : audit a mis plugins/roadmap/scripts sur le chemin

Erreur = im.Erreur

# Les sections de ROADMAP.md qui ne reçoivent pas de tâche.
SECTIONS_FERMEES = {"Grammaire d'une ligne", "Cap"}
# Part des mots d'une action retrouvés dans une tâche, pondérés par leur rareté (#255), à partir de
# laquelle elle couvre le même sujet ; et le nombre de mots partagés qu'il y faut (un seul suffit à une
# action d'un mot) : un nom rare seul ne fait pas d'une action neuve une tâche couverte.
SEUIL = 0.5
MOTS_PARTAGES_MIN = 2
# Le poids d'un mot que la roadmap ne porte nulle part : celui d'un mot fréquent, il ne rapproche rien.
POIDS_INCONNU = 1.0

# Le contrat d'operations.json, en anglais comme la skill (#158) ; le code garde le vocabulaire de l'audit.
OPS = {
    "add": {"op", "key", "label", "axis", "section", "parent", "note", "fields", "distinct", "zone", "resume", "notes",
            "lots"},
    "update": {"op", "id", "fields", "append", "resume", "notes", "lots"},
    "reschedule": {"op", "id", "due"},
    "done": {"op", "id", "date", "proof", "bilan", "version", "check"},
    "verify": {"op", "id", "date"},
    "lot-done": {"op", "id", "letter", "pr", "branch", "version"},
    "drop": {"op", "id", "reason", "bilan"},
    "pause": {"op", "id", "until", "reason"},
    "handoff": {"op", "id", "date", "proof", "delivered", "key", "label", "waiting", "src", "fields", "bilan",
                "missing", "version", "holds", "resume", "notes"},
    "state": {"op", "id", "text"},
}
# Le bilan d'une clôture (#262) : les colonnes du journal, les valeurs admises, la borne d'une ligne de conclusion.
BILAN_COLS = ("date", "id", "fait", "souci", "ressenti", "cause", "corrections", "note", "tokens", "sonnet")
BILAN_CLES = {"fait", "souci", "ressenti", "cause", "corrections", "note", "lieu", "type", "manque", "fiche"}
# RM-732 : la cause qui dit un outil ou l'environnement en défaut demande où la leçon est rangée : `fiche`, un
# fichier du projet, ou « rien à ranger ». La colonne ne naît qu'au premier bilan qui la porte.
CAUSES_A_LECON = ("bug-outil", "environnement")
RIEN_A_RANGER = "rien à ranger"
# Une étape demandée qui n'a pas pu se faire ne fait pas une tâche faite (#487, cas AAFES #684 : l'interface TTD
# n'a pas pu s'ouvrir faute de connexion, la tâche a été close Done). `manque` du bilan le dit sûrement ; sans lui,
# ces mots du souci, de la note ou de la preuve (mesurés sur 467 bilans : 3 touchés, 2 à raison). `manque: "aucun"`
# lève le doute.
ETAPE_MANQUEE = re.compile(
    r"(n['’]a pas pu|pas pu (être )?(faire|ouvrir|lancer|tester|envoyer|vérifier|se faire|être fait)"
    r"|non (faite?s?|ouverte?s?|lancée?s?|testée?s?|envoyée?s?|vérifiée?s?)\b"
    r"|pas (été )?(faite?s?|ouverte?s?|lancée?s?|testée?s?|vérifiée?s?) faute"
    r"|faute d['’e] ?(connexion|accès|droits?|connecteur|outil)|sans (connexion|accès)"
    r"|(étape|geste)s? (sautée?s?|manquée?s?)|sautée?s? faute|BBR absent|outil (absent|indisponible)"
    r"|connecteur (absent|indisponible|manquant)|reste à (faire|ouvrir|lancer|tester))", re.I)
SANS_MANQUE = {"aucun", "aucune", "rien", "-"}
# RM-732 : un souci dit absent vaut vide ; sans quoi « aucun » se lirait comme un souci raconté, donc sans cause.
SANS_SOUCI = {"aucun", "aucune", "aucun souci", "aucun probleme", "sans souci", "rien", "rien a signaler", "neant",
              "ras", "-", "—"}
JOURNAL_DEFAUT = "ROADMAP-bilans.csv"
RESSENTIS = ["fluide", "accroché", "bloqué"]
# Une liste fermée (#460) : « autre » n'y est plus, ses 59 bilans disaient surtout la charge du Mac, les sessions
# parallèles sur les mêmes fichiers et ce qui manque à la machine (VM cloud, shim, plugin absent).
CAUSES = ["aucune", "spec-floue", "attente-tiers", "bug-outil", "refait", "périmètre-élargi", "charge-mac",
          "conflit-parallèle", "environnement"]
# Un journal comptable (#460) : son en-tête porte `type`, que pose `tools/ranger_bilans.py`. Le bilan y est
# exigé, avec son type ; le lieu vient de la ligne (`lieu:cloud`, sinon mac) quand le bilan ne le dit pas.
# Un journal qui n'a pas ces colonnes les reçoit au premier bilan donné, et devient comptable (`a_compter`,
# RM-732) ; un journal absent reste absent.
BILAN_COMPTE = ("lieu", "type")
# Ce qui peut suivre le chemin d'une leçon : « #ancre », « , « Titre » », « (section Y) », « § Y », « , section Y ».
SUITE_DU_CHEMIN = re.compile(r"#|,?\s*(?=[«§])|,?\s+\(|,\s*section\b")
LIEUX = ["cloud", "mac"]
TYPES = ["code", "doc", "rendu", "sans-code"]
CONCLUSION_MAX = 140
# #558 : le registre des findings (`findings.py` de la skill maestro), à côté de la roadmap, et l'état d'une PR
# relevée une fois finie ; le contrat de sa trace est dans docs/decisions.md.
REGISTRE_FINDINGS = "ROADMAP-findings.json"
PR_FINIE = ("MERGED", "CLOSED")
PR_RATTACHE_JOURS = 7  # RM-551 : au-delà, une PR close ne rattache plus une ligne (`CLOUD_ADOPT_MS`, hooks/parse.ts)
# La section où part une tâche en pause (#159) : sa date de reprise la range, aucune clé nouvelle.
SECTION_PAUSE = "Plus tard"
# Ce que `fields` ne pose jamais : le numéro, la session, la clôture ; `parent` d'un ajout passe par `parent`.
INTERDITS_AJOUT = {"id", "qui", "branche", "verrou", "fait", "parent"}
INTERDITS_COMPLETER = {"id", "qui", "branche", "verrou", "fait"}
# La suite d'une clôture partielle (#245) : l'opération pose elle-même son parent, son ordre, le tiers,
# la demande et la fiche.
INTERDITS_SUITE = INTERDITS_AJOUT | {"après", "attend", "src", "fiche"}
# Les questions qui attendent la personne (#232), au format de l'audit (#159) : leur genre, et sa raison dite.
RAISONS = {"conflict": "conflit", "undated": "date manquante", "late": "en retard", "partial_proof": "preuve partielle",
           "rhythm": "rythme", "reopen": "réouverture", "prio_on_child": "priorité sur une task d'un thème", "structure": "structure",
           "subject": "même sujet", "name": "titre court", "merge": "même endroit", "followup": "déjà fait",
           "group": "même thème"}
# Verser une action dans une tâche ouverte (#320). Un lieu (fichier, fonction, commande, zone en mots) porté
# par plus de 3 tâches ouvertes et plus du quart d'entre elles est commun : il ne rapproche rien
# (`register.tsx` quand tout le nomme). Une tâche reste petite quand les deux libellés tiennent en
# 1 200 caractères ; sans lieu partagé en plus, le but se lit dans les mots du contexte, dès 0,5 comme #288.
LIEU_COMMUN_MIN = 3
LIEU_COMMUN_PART = 0.25
PETIT_MAX = 1200
SEUIL_CONTEXTE = 0.5
CANDIDATES_MAX = 2
# Ce qui se lit d'une fiche ou d'une spec, par fichier.
CONTEXTE_MAX = 20000
EXTENSIONS = r"py|tsx?|jsx?|mjs|cjs|md|json|sh|swift|csv|css|ya?ml|toml|html"
FICHIER_RE = re.compile(r"(?<![\w/.-])((?:[\w.-]+/)*[\w-]+(?:\.[\w-]+)*\.(?:%s))(?![\w-])" % EXTENSIONS)
SYMBOLE_RE = re.compile(r"(?<![\w.])([a-z][a-z0-9]*[A-Z][A-Za-z0-9]*|[a-z][a-z0-9]*_[a-z0-9_]+)(?!\w)")
CODE_RE = re.compile(r"`([^`\n]+)`")


def _cites(texte):
    """Les numéros de task qu'un texte cite (#813) : `#12`, `id:12`, `#RM-12`, `RM-12` du projet ; jamais `AB-12`."""
    return [n for n in audit.citations(texte, audit.PREFIXE_COURANT)]


_nom = audit.nom_tache  # comment un texte nomme une task d'ici : `RM-12` avec un préfixe, `#12` sans (#813)


def _ref(x):
    """Le numéro d'une référence de task (`#12`, `RM-12`, `12`) : la clé au-dedans (#813)."""
    return audit._ref_locale(str(x).strip().lstrip("#"))
# Une tâche à part choisie par la personne (#288) : la raison que porte l'option « Tâche à part ».
A_PART = "tâche à part, choisie par la personne"
# Le titre court proposé à une mère sans `nom:` (#288) : ses premiers mots, comme `fallbackTitle` du panneau.
NOM_MAX = 40
# Le libellé d'une tâche dans le compte rendu : coupé au mot au-delà.
LIBELLE_COURT = 60
# Une communication (#242) : un segment du chemin qui la nomme (`emails/`, `message-martial.md`), ou des
# en-têtes d'email ; partie quand son « Statut : » dit « envoyé ». La même règle que `commState` du panneau.
MOTS_COMM = {"email", "emails", "mail", "mails", "message", "messages", "msg", "invitation", "invitations", "invite",
             "invites", "courrier", "courriers", "lettre", "lettres", "letter", "letters", "slack", "sms", "dm"}
ETIQUETTES = {"a": "to", "to": "to", "destinataire": "to", "destinataires": "to", "objet": "subject",
              "sujet": "subject", "subject": "subject", "statut": "status", "status": "status"}
# Toutes les étiquettes d'un en-tête d'email, pour couper une ligne de plusieurs champs (#264).
ETIQUETTES_TOUTES = set(ETIQUETTES) | {"cc", "cci", "bcc", "de", "from", "pieces jointes", "piece jointe", "pj",
                                       "attachments", "attachment"}
# Une étiquette d'en-tête, un nom de script compris (« Contrôle email_check.py --recap : OK », #264).
EN_TETE = re.compile(r"^\s*(?:\*\*|__)?([^\W\d_][\w .-]{0,40}?)\s*:\s*(?:\*\*|__)?\s*(.*)$")
# Plusieurs champs sur une ligne (« **À :** … · **Cc :** … », #264).
SEP_CHAMPS = re.compile(r"\s+·\s+")
NON_PARTI = re.compile(r"\b(?:non|pas|not)\s+(?:encore\s+|yet\s+)?(?:envoye|sent)\b|\bunsent\b")
PARTI = re.compile(r"\b(?:envoye|sent)\b")
LISIBLE = (".md", ".markdown", ".txt")
LISIBLE_MAX = 262144


def _lire(chemin):
    return audit._lire_fichier(chemin) or ""


def _sans_parent(t):
    return _ref(t.get("parent") or "-")


def qui_attend(attend):
    """Qui une tâche attend, sans la précision entre parenthèses : « Jason (devis) » → « Jason »."""
    return re.sub(r"\s*\([^)]*\)?", "", attend or "").strip()


def etape_manquee(bilan, preuve):
    """(raison, texte) si le bilan ou la preuve disent qu'une étape demandée n'a pas pu se faire (#487), sinon
    None : `manque` du bilan d'abord (« aucun » lève le doute), puis les mots de `ETAPE_MANQUEE` dans le souci,
    la note, la preuve."""
    bilan = bilan or {}
    manque = (bilan.get("manque") or "").strip()
    if manque.lower() in SANS_MANQUE and manque:
        return None
    if manque:
        return ("manque", manque)
    for texte in (bilan.get("souci"), bilan.get("note"), preuve):
        m = ETAPE_MANQUEE.search(texte or "")
        if m:
            return ("mots", m.group(0))
    return None


def est_un_tiers(attend, me):
    """Un tiers (#245) : une personne ou une organisation qui n'est ni un des noms `me`, ni une tâche."""
    qui = qui_attend(attend)
    if qui in ("", "-") or re.match(r"^(id:|#)(?:[A-Z]{2,4}-)?\d+$", qui):
        return False
    return audit._sans_accents(qui).lower() not in {audit._sans_accents(m).lower() for m in me}


def _jj_mm(iso):
    return "%s/%s" % (iso[8:10], iso[5:7])


def _aparte(libelle, texte):
    """#285 : un texte ajouté par l'écriture va dans le libellé, entre parenthèses (un aparté, que la
    règle « une ligne, une action » de #289 ne compte pas), jamais après le bloc de champs, où la
    grammaire n'admet pas de texte."""
    texte = audit._propre(texte)
    return "%s (%s)" % (libelle, texte) if texte else libelle


_REF = r"(?:PRs?\s+)?(?:[\w.-]+/)?[\w.-]*#\d+"
_GROUPE_REFS = re.compile(r"\(\s*%s(?:\s*,\s*%s)*\s*\)" % (_REF, _REF))
_MARQUE_PR = re.compile(r"\bPRs?\b|[\w.-]#\d+")


def _remplacer_renvoi(texte, motif, nouveau, remplaces, gardes):
    """#806 : « #ancien » devient « #nouveau », sauf dans une parenthèse de seuls numéros, « (#801, #806) », dont
    la phrase (entre deux « ; ») a une parenthèse de numéros qui dit une PR, « (PR owner/repo#749) », elle-même
    comprise : ces numéros nus sont des PR. Chaque passage remplacé (avant, après) et chaque parenthèse gardée s'ajoutent aux listes."""
    gardees, debut = [], 0
    for phrase in texte.split(";"):
        groupes = [(debut + g.start(), debut + g.end()) for g in _GROUPE_REFS.finditer(phrase)]
        if any(_MARQUE_PR.search(texte[a:b]) for a, b in groupes):
            gardees += groupes
        debut += len(phrase) + 1

    def un(m):
        for a, b in gardees:
            if a <= m.start() < b:
                if texte[a:b] not in gardes:
                    gardes.append(texte[a:b])
                return m.group(0)
        g = texte.rfind(";", 0, m.start()) + 1
        d = texte.find(";", m.end())
        gauche = re.search(r"(?:\S+\s+){0,2}\S*$", texte[g:m.start()]).group(0)
        droite = re.match(r"\S*(?:\s+\S+){0,2}", texte[m.end():len(texte) if d < 0 else d]).group(0)
        remplaces.append(((gauche + m.group(0) + droite).strip(), (gauche + _nom(nouveau) + droite).strip()))
        return _nom(nouveau)
    return motif.sub(un, texte)


def _court(libelle, n=LIBELLE_COURT):
    if len(libelle) <= n:
        return libelle
    return libelle[:n].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def journal_de_bilan(dossier, rdir):
    """Le journal des bilans (#262), `ROADMAP-bilans.csv` à côté de la roadmap, et ses valeurs admises.
    `comptable` (et `exige`) : son en-tête porte `type` ; `a_compter` : il existe sans lui (RM-732)."""
    out = {"chemin": os.path.join(rdir, JOURNAL_DEFAUT), "ressentis": RESSENTIS, "causes": CAUSES,
           "exige": False, "comptable": False, "a_compter": False}
    entete = next(csv.reader(io.StringIO(audit._lire_fichier(out["chemin"]) or "")), None) or []
    if "type" in entete:
        out.update(comptable=True, exige=True)
    elif entete:
        out["a_compter"] = True
    return out


# ---------------------------------------------------------------- envoi d'une communication (#242)


def _plie(texte):
    return "".join(c for c in unicodedata.normalize("NFD", texte) if not unicodedata.combining(c)).lower().strip()


def _en_tetes(texte):
    """Les en-têtes d'un brouillon (#236) : front matter, ou lignes « Étiquette : valeur » en tête, un titre `#`
    avant elles toléré, plusieurs champs sur une ligne séparés par « · » (#264)."""
    lignes = texte.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    vus = {}
    i = 0
    while i < len(lignes) and not lignes[i].strip():
        i += 1
    if i < len(lignes) and re.match(r"#\s+", lignes[i]):
        i += 1
        while i < len(lignes) and not lignes[i].strip():
            i += 1
    if i < len(lignes) and lignes[i].strip() == "---":
        fin = next((k for k in range(i + 1, len(lignes)) if lignes[k].strip() == "---"), None)
        bloc = lignes[i + 1:fin] if fin is not None else []
        motif = re.compile(r"^\s*([^\W\d_][^\W\d_ -]*?)\s*:\s*(.*)$")
    else:
        bloc, motif = [], EN_TETE
        for l in lignes[i:]:
            if l.strip() and not EN_TETE.match(l):
                break
            morceaux = SEP_CHAMPS.split(l)
            plusieurs = len(morceaux) > 1 and all(
                (m := EN_TETE.match(x)) and _plie(m.group(1)) in ETIQUETTES_TOUTES for x in morceaux)
            bloc.extend(morceaux if plusieurs else [l])
    for l in bloc:
        m = motif.match(l)
        cle = ETIQUETTES.get(_plie(m.group(1))) if m else None
        valeur = m.group(2).strip().strip("\"'") if m else ""
        if cle and valeur:
            vus[cle] = valeur
    return vus


def etat_envoi(ecrit, texte, existe):
    """`none` (pas une communication, ou illisible), `unsent` ou `sent` : la règle de `commState`."""
    nomme = any(w in MOTS_COMM for w in re.split(r"[^a-z0-9]+", _plie("/".join(ecrit.split("/")[-2:]))))
    if texte is None:
        return "unsent" if nomme and not existe else "none"
    vus = _en_tetes(texte)
    if not nomme and "to" not in vus and "subject" not in vus:
        return "none"
    statut = _plie(vus.get("status", ""))
    # « brouillon » ou « draft » sans « envoyé » : pas parti ; avec, il est cité (« corps identique au brouillon », #264).
    return "sent" if statut and not NON_PARTI.search(statut) and PARTI.search(statut) else "unsent"


def envois_en_attente(livrables, bases):
    """Les livrables (`livrable:` d'une ligne) qui sont des communications pas encore parties."""
    attente = []
    for ecrit in [x.strip() for x in (livrables or "").split(",") if x.strip()]:
        texte, existe = None, False
        for base in ([""] if os.path.isabs(ecrit) else bases):
            chemin = os.path.join(base, ecrit)
            if os.path.isfile(chemin):
                existe = True
                if chemin.lower().endswith(LISIBLE) and os.path.getsize(chemin) <= LISIBLE_MAX:
                    texte = _lire(chemin)
                break
        if etat_envoi(ecrit, texte, existe) == "unsent":
            attente.append(ecrit)
    return attente


# ---------------------------------------------------------------- contexte et rapprochement


def contexte(dossier, jour=None, perso="~/.claude/roadmap-perso.json"):
    """Le relevé de l'audit, plus ce qu'il faut pour tenir la roadmap : les déclarations du projet,
    le prochain numéro, les axes, les sections ouvertes, la date de chaque parent (celle de son
    prochain enfant ouvert), les valeurs admises des clés déclarées et les tâches closes."""
    c = audit.releve(dossier, jour, perso)
    texte_o, texte_f = _lire(c["roadmap"]), _lire(c["fait"])
    ids = [int(im.champ(t, "id")) for texte in (texte_o, texte_f)
           for t in im.lire_checklist(texte)[0] if (im.champ(t, "id") or "").isdigit()]
    parents = {}
    for t in c["taches"]:
        if t["parent"]:
            due = t["champs"].get("due")
            p = parents.setdefault(t["parent"], {"date": None})
            if due and (p["date"] is None or due < p["date"]):
                p["date"] = due
    cfg = audit._cfg(c["dossier"])
    cles = cfg.get("cles") if isinstance(cfg.get("cles"), dict) else {}
    closes = [t for t in im.lire_checklist(texte_o)[0] if t["fait"]] + im.lire_checklist(texte_f)[0]
    livres = _livres(c["dossier"], os.path.dirname(c["roadmap"]))
    me_projet = cfg.get("me")
    me_projet = [me_projet] if isinstance(me_projet, str) else [m for m in me_projet or [] if isinstance(m, str)]
    c.update({
        # Le nom de la roadmap d'abord (#255) : `qui:` d'une ligne neuve le prend.
        "me": list(dict.fromkeys(me_projet + list(c.get("me") or []))),
        "prochain_id": max(ids or [0]) + 1,
        "prochain_ref": audit.valeur_id(max(ids or [0]) + 1, audit.prefixe_du_projet(c["dossier"])),
        "axes": ob._axes_declares(texte_o),
        "sections": [l[3:].strip() for l in texte_o.split("\n")
                     if l.startswith("## ") and l[3:].strip() not in SECTIONS_FERMEES],
        "parents": parents,
        "cles_valeurs": {k: v for k, v in cles.items() if isinstance(v, list)},
        # #320 : ce qui a été fait, pour reconnaître une suite : la fiche, la spec et le bilan d'une tâche close.
        "closes": [{"id": im.champ(t, "id"), "libelle": t["libelle"], "fait": im.champ(t, "fait"),
                    # #538 : les champs de marque aussi (`marques_tache`), pour reconnaître le sujet d'une close.
                    "champs": {k: im.champ(t, k) for k in ("fiche", "spec", *cles, *MARQUES_SPECIALES)
                               if im.champ(t, k)},
                    "livre": livres.get(im.champ(t, "id") or "")} for t in closes],
        "declarations": ob.declarations(c["dossier"], cfg),
        # #566 : le grain du projet (section « Grain » de son fichier de règles), lu par l'audit.
        "grain": audit.grain_du_projet(c["dossier"], cfg),
    })
    return c


def grain_de(ctx):
    """#566 : le grain du contexte ; un contexte écrit avant lui (sans la clé) vaut le niveau du tronc."""
    g = ctx.get("grain")
    return g if isinstance(g, dict) else audit.grain_du_projet(os.devnull, {})


def _livres(dossier, rdir):
    """Ce que chaque tâche close a livré, d'après son bilan (#262) : la colonne `fait`, la dernière ligne
    l'emporte. Un journal absent ou illisible ne donne rien. Un id écrit `RM-816` vaut `816` (#813)."""
    prefixe = audit.prefixe_du_projet(dossier)

    def cle(i):
        ref = audit.ref_tache(i)
        return audit.numero_local(i, prefixe or (ref and ref[0])) or i

    try:
        chemin = journal_de_bilan(dossier, rdir)["chemin"]
        with open(chemin, encoding="utf-8", newline="") as f:
            return {cle(r.get("id") or ""): (r.get("fait") or "").strip() for r in csv.DictReader(f) if (r.get("fait") or "").strip()}
    except (OSError, Erreur, csv.Error, UnicodeDecodeError):
        return {}


@functools.lru_cache(maxsize=8192)
def _mots(texte):
    """`audit.mots`, gardé : `lots` rejoue chaque feuille contre toutes les autres (#538)."""
    return frozenset(audit.mots(texte))


def poids_des_mots(libelles):
    """Le poids de chaque mot des libellés (#255) : sa rareté, ln(1 + N/df)², N les libellés, df ceux
    qui le portent. Un nom propre, un code, un fournisseur pèsent lourd ; « point », « envoyer », peu."""
    df = {}
    for l in libelles:
        for w in _mots(l):
            df[w] = df.get(w, 0) + 1
    n = len(libelles)
    return {w: math.log(1 + n / c) ** 2 for w, c in df.items()}


# ---------------------------------------------------------------- les marques d'un sujet (#538)

# Une marque est une paire clé:valeur qui dit le sujet d'une tâche : une clé déclarée par le projet (`client`, `type`…),
# `attend` ou `resp`. Une tâche la porte par son champ (celui de sa mère pour une clé héritée) ou parce que son
# libellé dit la valeur en mots entiers ; une valeur est connue quand le projet la déclare ou qu'une tâche ouverte ou
# close la porte en champ. Une marque portée par plus de tâches que la borne des lieux (#320) ne dit rien.
MARQUES_SPECIALES = ("attend", "resp")
VALEUR_MIN = 3


@functools.lru_cache(maxsize=32768)
def _forme(texte):
    """Une valeur ou un texte comparable mot à mot : sans accents, en minuscules, la ponctuation en espaces."""
    return " ".join(re.findall(r"[a-z0-9]+", _norme(texte)))


def _valeurs_du_champ(ctx, cle, brut):
    """Les valeurs d'un champ, une par virgule. `attend` sans sa parenthèse, jamais un renvoi `#N` ni soi-même,
    `resp` jamais soi-même (`me`)."""
    texte = qui_attend(brut) if cle == "attend" else audit._propre(brut)
    sortie = []
    for v in texte.split(","):
        v = v.strip()
        if v in ("", "-") or (cle in MARQUES_SPECIALES and not est_un_tiers(v, ctx.get("me") or [])):
            continue
        sortie.append(v)
    return sortie


def _etat_marques(ctx):
    """Le relevé des marques du contexte, gardé dans `ctx["_marques"]` : les clés, les valeurs connues
    ({clé: {forme: valeur}}), la marque de chaque tâche. Une copie de `ctx` faite après lui le partage."""
    etat = ctx.get("_marques")
    if etat is not None:
        return etat
    cles = list(dict.fromkeys(list(ctx.get("cles") or []) + list(MARQUES_SPECIALES)))
    etat = {"cles": cles, "valeurs": {k: {} for k in cles}, "affichage": {}, "taches": {},
            "par_id": {t["id"]: t for t in ctx["taches"]}}
    for k, valeurs in (ctx.get("cles_valeurs") or {}).items():
        for v in valeurs if k in etat["valeurs"] else []:
            etat["valeurs"][k].setdefault(_forme(v), v)
    for t in list(ctx["taches"]) + list(ctx.get("closes") or []):
        for k in cles:
            for v in _valeurs_du_champ(ctx, k, (t.get("champs") or {}).get(k)):
                etat["valeurs"][k].setdefault(_forme(v), v)
    ctx["_marques"] = etat
    return etat


def _marques_brutes(ctx, etat, libelle, champs):
    """{(clé, forme)} : les champs de marque donnés, plus les valeurs connues que le libellé dit en mots entiers."""
    marques = set()
    for k in etat["cles"]:
        for v in _valeurs_du_champ(ctx, k, (champs or {}).get(k)):
            if _forme(v):
                marques.add((k, _forme(v)))
                etat["affichage"].setdefault((k, _forme(v)), v)
    dit = " %s " % _forme(libelle)
    for k, valeurs in etat["valeurs"].items():
        marques |= {(k, f) for f in valeurs if len(f) >= VALEUR_MIN and " %s " % f in dit}
    return marques


def _marques_de_tache(ctx, etat, t):
    """Les marques d'une tâche ouverte ou close, rares ou non : ses champs (ceux de sa mère pour une clé héritée),
    et son libellé, avec celui de sa mère comme le fait le score de mots."""
    if t["id"] not in etat["taches"]:
        champs, libelle = dict(t.get("champs") or {}), t["libelle"]
        mere = etat["par_id"].get(t.get("parent"))
        if mere is not None:
            for k in ctx.get("heritage") or []:
                if not champs.get(k) and (mere.get("champs") or {}).get(k):
                    champs[k] = mere["champs"][k]
            libelle += " " + mere["libelle"]
        etat["taches"][t["id"]] = frozenset(_marques_brutes(ctx, etat, libelle, champs))
    return etat["taches"][t["id"]]


def _rares(ctx, etat):
    """Le test d'une marque rare : portée par au plus max(LIEU_COMMUN_MIN, LIEU_COMMUN_PART * n) tâches ouvertes."""
    porteurs = {}
    for t in ctx["taches"]:
        for m in _marques_de_tache(ctx, etat, t):
            porteurs[m] = porteurs.get(m, 0) + 1
    borne = max(LIEU_COMMUN_MIN, LIEU_COMMUN_PART * len(ctx["taches"]))
    return lambda m: porteurs.get(m, 0) <= borne


def _dire(etat, marques):
    """Les marques en « clé:valeur », triées, la valeur telle que le projet l'écrit."""
    return ["%s:%s" % (k, etat["valeurs"].get(k, {}).get(f) or etat["affichage"].get((k, f)) or f)
            for k, f in sorted(marques)]


def marques_tache(ctx, ref):
    """#538 : les marques rares d'une tâche, ouverte ou close, par son numéro : « client:Acme »."""
    etat = _etat_marques(ctx)
    t = next((x for x in list(ctx["taches"]) + list(ctx.get("closes") or []) if x.get("id") == str(ref)), None)
    if t is None:
        return []
    rare = _rares(ctx, etat)
    return _dire(etat, {m for m in _marques_de_tache(ctx, etat, t) if rare(m)})


def marques_action(ctx, texte, champs=None):
    """#538 : les marques rares d'une action : les champs qu'elle donne (`fields` d'un `add`), et les valeurs
    connues que son texte dit en mots entiers."""
    etat = _etat_marques(ctx)
    rare = _rares(ctx, etat)
    return _dire(etat, {m for m in _marques_brutes(ctx, etat, texte, champs) if rare(m)})


# Le mot commun qui ne dit pas une valeur : deux ensembles de mots qui pèsent ce quart des mots de l'action font un
# sujet net avec une seule marque (la borne de #438 pour un thème).
PART_HORS_NET = 0.25


def meme_sujet(ctx, texte, champs=None, parent=None):
    """#538 : (ouvertes, closes), les tâches du même sujet qu'une action, avec leurs raisons : `marques` (les
    marques rares qu'elles partagent), `hors` (les mots communs qui ne sont pas ceux d'une valeur partagée), `score`
    (les mots, comme `rapprocher`), `net`, `branche` (si prise). Même sujet : la règle des mots (score >= SEUIL et
    deux mots communs), ou deux marques, ou une marque et un mot hors valeurs. Net : la règle des mots, ou deux
    marques et un mot hors valeurs, ou une marque et deux mots hors valeurs qui pèsent PART_HORS_NET des mots de
    l'action ; jamais quand deux familles (une mère et ses filles) sont au même sujet. Rangées par nombre de marques,
    score, mère d'abord. `parent` : le parent de l'action (une tâche existante, `lots`) : le même compte pour une
    marque, et les marques que porte cette mère ne comptent plus entre ses filles."""
    etat = _etat_marques(ctx)
    rare = _rares(ctx, etat)
    cible = _mots(texte)
    closes_ctx = [t for t in ctx.get("closes") or [] if t.get("id")]
    poids = poids_des_mots([t["libelle"] for t in ctx["taches"]] + [t["libelle"] for t in ctx.get("closes") or []])
    total = sum(poids.get(w, POIDS_INCONNU) for w in cible)
    assez = min(MOTS_PARTAGES_MIN, len(cible))
    action = {m for m in _marques_brutes(ctx, etat, texte, champs) if rare(m)}
    par_id = {t["id"]: t for t in ctx["taches"]}

    def peser(mots):
        return sum(poids.get(w, POIDS_INCONNU) for w in mots)

    def candidate(t, libelle, marques_t, role, p, famille):
        communs = cible & _mots(libelle)
        partagees = action & marques_t
        soeurs = bool(parent) and p == parent
        if soeurs and parent in par_id:
            # Deux sœurs : les marques de leur mère sont celles de la famille, pas un signe entre elles.
            partagees = partagees - _marques_de_tache(ctx, etat, par_id[parent])
        marques = _dire(etat, partagees) + (["parent:%s" % parent] if soeurs else [])
        hors = sorted(communs - set().union(*[_mots(f) for _, f in partagees]))
        score = round(peser(communs) / total, 2) if total else 0.0
        par_les_mots = score >= SEUIL and len(communs) >= assez
        if not (par_les_mots or len(marques) >= 2 or (marques and hors)):
            return None
        net = (par_les_mots or (len(marques) >= 2 and bool(hors))
               or (bool(marques) and len(hors) >= 2 and total and peser(hors) / total >= PART_HORS_NET))
        champs_t = t.get("champs") or {}
        return {"id": t["id"], "libelle": t["libelle"], "role": role, "parent": p, "marques": marques, "hors": hors,
                "score": score, "net": bool(net), "branche": champs_t.get("branche") if champs_t.get("qui") else None,
                "famille": famille}

    def rang(c):
        return (-len(c["marques"]), -c["score"], c["role"] != "parent", int(c["id"]) if c["id"].isdigit() else 0)

    def finir(liste):
        liste.sort(key=rang)
        if len({c["famille"] for c in liste}) > 1:
            for c in liste:
                c["net"] = False
        return [{k: v for k, v in c.items() if k != "famille"} for c in liste]

    ouvertes = []
    for t in ctx["taches"]:
        p, mere = t["parent"], par_id.get(t["parent"])
        role = "enfant" if p else ("parent" if t["enfants"] else "seule")
        c = candidate(t, t["libelle"] + (" " + mere["libelle"] if mere else ""),
                      {m for m in _marques_de_tache(ctx, etat, t) if rare(m)}, role, p, p or t["id"])
        if c:
            ouvertes.append(c)
    closes = []
    for t in closes_ctx:
        c = candidate(t, t["libelle"], {m for m in _marques_de_tache(ctx, etat, t) if rare(m)}, "close", None, t["id"])
        if c:
            closes.append(c)
    return finir(ouvertes), finir(closes)


def rapprocher(ctx, texte, n=5, zone=None, apres=None, champs=None):
    """Les tâches ouvertes et closes du même sujet qu'une action, par la part pondérée de ses mots
    qu'elles portent (celle d'un enfant compte le libellé de son parent), les mots partagés, et le
    cas probable. Un mot pèse sa rareté dans la roadmap (#255). Plus, par le contexte des tâches
    ouvertes et la zone de l'action, celles où la verser (`a_verser`, #320). Et `en_cours_memes_fichiers`
    (#366) : les tâches prises dont la branche change, ou dont le contexte nomme, un fichier que l'action
    touche, avec `meme_but` quand l'action les cite ou leur ressemble. Et par les marques (#538) : `meme_structure`
    (les ouvertes du même sujet, leurs marques, `net`) et `closes_meme_structure` ; `champs` : les `fields` de
    l'action. Claude tranche."""
    cible = audit.mots(texte)
    par_id = {t["id"]: t for t in ctx["taches"]}
    closes_ctx = ctx.get("closes") or []
    poids = poids_des_mots([t["libelle"] for t in ctx["taches"]] + [t["libelle"] for t in closes_ctx])
    total = sum(poids.get(w, POIDS_INCONNU) for w in cible)

    def mesure(libelle):
        communs = cible & audit.mots(libelle)
        return round(sum(poids[w] for w in communs) / total, 2) if total else 0.0, sorted(communs)

    ouvertes = []
    for t in ctx["taches"]:
        p = t["parent"]
        role = "enfant" if p else ("parent" if t["enfants"] else "seule")
        s, communs = mesure(t["libelle"] + " " + (par_id[p]["libelle"] if p in par_id else ""))
        if s > 0:
            ouvertes.append({"id": t["id"], "libelle": t["libelle"], "role": role, "parent": p, "score": s,
                             "communs": communs, "due": t["champs"].get("due")})
    closes = []
    for t in closes_ctx:
        s, communs = mesure(t["libelle"])
        if s > 0:
            closes.append(dict(t, score=s, communs=communs))
    for liste in (ouvertes, closes):
        liste.sort(key=lambda t: (-t["score"], int(t["id"]) if (t["id"] or "").isdigit() else 0))
    assez = min(MOTS_PARTAGES_MIN, len(cible))

    def couvre(liste):
        return any(t["score"] >= SEUIL and len(t["communs"]) >= assez for t in liste)

    meme_o, meme_c = meme_sujet(ctx, texte, champs)
    if couvre(ouvertes) or meme_o:
        cas = "couverte_ou_a_etoffer"
    elif couvre(closes) or meme_c:
        cas = "deja_faite"
    else:
        cas = "nouvelle"
    return {"texte": texte, "ouvertes": ouvertes[:n], "closes": closes[:n], "cas_probable": cas,
            "meme_structure": meme_o[:n], "closes_meme_structure": meme_c[:n],
            "a_verser": a_verser(ctx, texte, zone, apres),
            "en_cours_memes_fichiers": en_cours_memes_fichiers(ctx, texte, zone, apres),
            "faites_au_meme_endroit": faites_au_meme_endroit(ctx, texte, zone, apres)}


# ---------------------------------------------------------------- le contexte d'une tâche (#320)


@functools.lru_cache(maxsize=32768)
def _norme(texte):
    """Un texte comparable : sans accents, en minuscules, guillemets et espaces réduits ; gardé (#649 : le sujet, les
    marques et les thèmes normalisent les mêmes libellés, des milliers de fois)."""
    t = audit._sans_accents(texte or "").lower()
    return re.sub(r"\s+", " ", re.sub(r"[«»“”\"'’]", " ", t)).strip()


def _fichier_seul(texte):
    m = FICHIER_RE.fullmatch(texte.strip())
    return os.path.basename(m.group(1)).lower() if m else None


def _commande(contenu):
    """Les lieux d'un bout de code : une commande (`git add -A`, `release.py release`) donne « git add »
    et sa famille « git » ; un identifiant seul (`pruneBranches`) se donne lui-même."""
    mots, sortie = contenu.split(), {}
    if len(mots) == 1 and re.fullmatch(r"[A-Za-z_][\w-]{2,}", mots[0]):
        sortie[mots[0].lower()] = "zone"
    elif len(mots) >= 2 and re.fullmatch(r"[a-z][\w.-]*", mots[0]):
        fichier = _fichier_seul(mots[0])
        if fichier or any(m.startswith("-") for m in mots[1:]):
            if re.fullmatch(r"[a-z][\w-]*", mots[1]):
                sortie["%s %s" % (mots[0].lower(), mots[1].lower())] = "zone"
            sortie[fichier or mots[0].lower()] = "fichier" if fichier else "zone"
    return sortie


def lieux_du_texte(texte):
    """Les lieux qu'un texte nomme (#320), {lieu: genre} : un fichier (`fichier`, par son nom de base),
    une fonction, un identifiant ou une commande (`zone`)."""
    texte = texte or ""
    sortie = {}
    for m in SYMBOLE_RE.finditer(texte):
        sortie[m.group(1).lower()] = "zone"
    for m in CODE_RE.finditer(texte):
        sortie.update(_commande(m.group(1)))
    for m in FICHIER_RE.finditer(texte):
        sortie[os.path.basename(m.group(1)).lower()] = "fichier"
    return sortie


def lieux_de_zone(zone):
    """Les lieux d'une zone donnée par l'écrivain (#320) : chaque entrée entière (un fichier par son nom
    de base, une expression en mots), plus ce qu'elle nomme en code."""
    sortie = {}
    for entree in zone or []:
        entree = audit._propre(entree)
        if not entree:
            continue
        fichier = _fichier_seul(entree)
        sortie[fichier or _norme(entree)] = "fichier" if fichier else "zone"
        sortie.update(lieux_du_texte(entree))
        if "`" not in entree:
            sortie.update(_commande(entree))
    return sortie


def _lire_borne(chemin):
    try:
        with open(chemin, encoding="utf-8") as f:
            return f.read(CONTEXTE_MAX)
    except (OSError, UnicodeDecodeError):
        return ""


def contexte_tache(dossier, t):
    """Ce qu'on fait d'une tâche ouverte (#320) : son libellé et son nom, sa fiche et sa spec lues sur
    disque (`spec.md` et `plan.md` d'un dossier), et les lieux qu'ils nomment. Une fiche ou une spec
    introuvable se passe."""
    champs = t.get("champs") or {}
    morceaux = [t.get("libelle") or "", champs.get("nom") or "", t.get("livre") or ""]
    lus = {"fiche": None, "spec": None}
    for cle in ("fiche", "spec"):
        v = audit._propre(champs.get(cle))
        if not v or v == "…":
            continue
        chemin = os.path.join(dossier, v)
        fichiers = [chemin] if os.path.isfile(chemin) else [os.path.join(chemin, f) for f in ("spec.md", "plan.md")]
        textes = [_lire_borne(f) for f in fichiers if os.path.isfile(f)]
        if any(textes):
            lus[cle] = v
            morceaux += textes
    texte = "\n".join(morceaux)
    return dict(lus, texte=texte, norme=" %s " % _norme(texte), lieux=lieux_du_texte(texte))


def _porte(c, lieu):
    """Une tâche porte un lieu quand elle le nomme en code, ou que son contexte le dit en mots entiers. La recherche
    du lieu en mots entiers ne se fait que s'il figure dans le texte (#649 : un million de recherches sur une
    grosse roadmap, presque toutes vaines)."""
    if lieu in c["lieux"]:
        return True
    norme = c["norme"]
    return lieu in norme and re.search(r"(?<!\w)%s(?!\w)" % re.escape(lieu), norme) is not None


def _lieux_et_chaine(texte, zone, apres):
    lieux = dict(lieux_de_zone(zone))
    lieux.update(lieux_du_texte(texte))
    cites = set(_cites(texte))
    if apres not in (None, "", "-"):
        try:
            cites |= set(_refs(apres, "après"))
        except Erreur:
            pass
    return lieux, cites


def _au_meme_endroit(dossier, taches, texte, lieux, cites, feuilles):
    """Les tâches (ouvertes, ou closes) au même endroit qu'une action et au même but, avec leurs raisons ;
    `feuilles` : seulement celles où le résultat reste petit (une feuille, 1 200 caractères à deux)."""
    if not lieux or not taches:
        return []
    contextes = {t["id"]: contexte_tache(dossier, t) for t in taches}
    porteurs = {l: sum(1 for c in contextes.values() if _porte(c, l)) for l in lieux}
    borne = max(LIEU_COMMUN_MIN, LIEU_COMMUN_PART * len(taches))
    rares = {l: g for l, g in lieux.items() if porteurs[l] <= borne}
    cible = audit.mots(texte)
    poids = poids_des_mots([c["texte"] for c in contextes.values()])
    total = sum(poids.get(w, POIDS_INCONNU) for w in cible)
    sortie = []
    for t in taches:
        c = contextes[t["id"]]
        communs = sorted(l for l in rares if _porte(c, l))
        zones = [l for l in communs if rares[l] == "zone"]
        if not zones:
            continue
        fichiers = [l for l in communs if rares[l] == "fichier"]
        mots_communs = cible & audit.mots(c["texte"])
        score = round(sum(poids[w] for w in mots_communs) / total, 2) if total else 0.0
        chaine = t["id"] in cites
        if not (len(communs) >= 2 or chaine or (score >= SEUIL_CONTEXTE and len(mots_communs) >= 2)):
            continue
        petit = not t.get("enfants") and len(t["libelle"]) + len(texte or "") + 3 <= PETIT_MAX
        if feuilles and not petit:
            continue
        champs = t.get("champs") or {}
        prise = champs.get("branche") if champs.get("qui") and champs.get("branche") else None
        sortie.append({"id": t["id"], "libelle": t["libelle"], "lieux_communs": zones, "fichiers_communs": fichiers,
                       "chaine": chaine, "score_contexte": score, "petit": petit, "branche": prise,
                       "fiche": c["fiche"], "spec": c["spec"], "parent": t.get("parent"),
                       "apres": champs.get("après"), "src": champs.get("src"), "livre": t.get("livre")})
    sortie.sort(key=lambda x: (-len(x["lieux_communs"]) - len(x["fichiers_communs"]), not x["chaine"],
                               x["branche"] is not None, -x["score_contexte"], int(x["id"]) if x["id"].isdigit() else 0))
    return sortie[:CANDIDATES_MAX]


def a_verser(ctx, texte, zone=None, apres=None):
    """#320 : les tâches ouvertes où verser une action, quand trois choses tiennent : même endroit (un lieu
    de genre zone partagé et non commun ; un fichier seul jamais), même but ou suite directe (deux lieux
    partagés, un lien de chaîne, ou 0,5 des mots de l'action dans le contexte avec deux mots communs),
    résultat petit (une feuille, les deux libellés en 1 200 caractères). Deux au plus, rangées par lieux,
    chaîne, tâche libre d'abord, mots. Chacune avec ses raisons : la personne juge."""
    lieux, cites = _lieux_et_chaine(texte, zone, apres)
    return _au_meme_endroit(ctx["dossier"], ctx["taches"], texte, lieux, cites, feuilles=True)


def fichiers_de_branche(dossier, branche):
    """#366 : les fichiers qu'une branche change (noms de base, en minuscules), par `git diff --name-only
    <base>...<branche>`, base `main` puis `master`. Toute erreur (git absent, branche inconnue, pas un dépôt) : vide."""
    branche = audit._propre(branche)
    if not branche or branche.startswith("-"):
        return set()
    for base in ("main", "master"):
        try:
            r = subprocess.run(["git", "-C", dossier, "diff", "--name-only", "%s...%s" % (base, branche)],
                               capture_output=True, text=True, timeout=10)
        except (OSError, subprocess.SubprocessError, ValueError):
            return set()
        if r.returncode == 0:
            return {os.path.basename(l).lower() for l in r.stdout.splitlines() if l.strip()}
    return set()


def en_cours_memes_fichiers(ctx, texte, zone=None, apres=None):
    """#366 : les tâches ouvertes prises (`qui:` et `branche:`) dont la branche change, ou dont le contexte
    nomme, un fichier que l'action touche (genre `fichier` de sa zone et de son texte). `meme_but` : l'action
    cite la tâche, ou l'action et le contexte citent un même `#N`, ou le score de contexte atteint
    SEUIL_CONTEXTE avec deux mots communs. Rangées par but puis nombre de fichiers, CANDIDATES_MAX au plus."""
    lieux, cites = _lieux_et_chaine(texte, zone, apres)
    fichiers = {l for l, g in lieux.items() if g == "fichier"}
    prises = [t for t in ctx["taches"] if t["champs"].get("qui") and t["champs"].get("branche")]
    if not fichiers or not prises:
        return []
    contextes = {t["id"]: contexte_tache(ctx["dossier"], t) for t in ctx["taches"]}
    cible = audit.mots(texte)
    poids = poids_des_mots([c["texte"] for c in contextes.values()])
    total = sum(poids.get(w, POIDS_INCONNU) for w in cible)
    sortie = []
    for t in prises:
        c = contextes[t["id"]]
        branche = t["champs"]["branche"]
        du_contexte = {l for l, g in c["lieux"].items() if g == "fichier"}
        communs = sorted(fichiers & (fichiers_de_branche(ctx["dossier"], branche) | du_contexte))
        if not communs:
            continue
        mots = cible & audit.mots(c["texte"])
        score = round(sum(poids[w] for w in mots) / total, 2) if total else 0.0
        meme_but = (t["id"] in cites or bool(cites & set(_cites(c["texte"])))
                    or (score >= SEUIL_CONTEXTE and len(mots) >= 2))
        sortie.append({"id": t["id"], "libelle": t["libelle"], "branche": branche, "fichiers_communs": communs,
                       "meme_but": meme_but})
    sortie.sort(key=lambda x: (not x["meme_but"], -len(x["fichiers_communs"]),
                               int(x["id"]) if x["id"].isdigit() else 0))
    return sortie[:CANDIDATES_MAX]


def faites_au_meme_endroit(ctx, texte, zone=None, apres=None):
    """#320 : ce qui a été fait. Les tâches closes au même endroit et au même but qu'une action (leur
    libellé, leur bilan, leur fiche ou leur spec) : l'action en est la suite, ou elle est déjà faite."""
    lieux, cites = _lieux_et_chaine(texte, zone, apres)
    closes = [dict(t, champs=t.get("champs") or {}) for t in ctx.get("closes") or [] if t.get("id")]
    return _au_meme_endroit(ctx["dossier"], closes, texte, lieux, cites, feuilles=False)


def lieux_communs(raisons):
    """Les lieux qu'une paire partage (#320), vides pour une paire que seul le sujet rapproche (#538)."""
    return raisons["lieux_communs"] + raisons["fichiers_communs"]


def lots(ctx):
    """#320 : un regard extérieur sur toutes les tâches ouvertes. Chaque feuille rejouée comme une action,
    avec les lieux que son contexte nomme pour zone : deux tâches au même endroit, au même but, au résultat
    petit, deviennent une question (kind `merge`, sur la tâche versée) : « Verser #V dans #R » (`append` à
    #R, `drop` de #V), par sa session quand #R est prise (`relay`), ou « Les garder à part ». La tâche versée
    est la plus récente des deux libres, ou la libre quand l'autre est prise ; deux tâches prises, rien. #538 : deux
    feuilles au même sujet net (`meme_sujet` : le même parent compte pour une marque) qui partagent une marque à elles,
    autre que leur mère et ses marques, donnent la même question, qui dit alors leurs marques à la place des lieux."""
    audit.PREFIXE_COURANT = ctx.get("prefixe")
    par_id = {t["id"]: t for t in ctx["taches"]}
    paires = {}
    _etat_marques(ctx)
    for t in ctx["taches"]:
        if t["enfants"]:
            continue
        c = contexte_tache(ctx["dossier"], t)
        autres = dict(ctx, taches=[x for x in ctx["taches"] if x["id"] != t["id"]])
        # #566, `sessions : une par tâche` : deux tâches au même endroit restent deux lignes et deux sessions.
        for cand in ([] if _une_par_tache(ctx)
                     else a_verser(autres, t["libelle"], list(c["lieux"]), t["champs"].get("après"))):
            paires.setdefault(frozenset((t["id"], cand["id"])), cand)
        for cand in meme_sujet(autres, t["libelle"], t["champs"], t["parent"])[0]:
            # Une marque à elles deux, en plus de la mère : des sœurs au même gabarit (« Prouver la fidélité de #N »)
            # partagent leur mère et leurs mots sans être un doublon.
            if cand["net"] and cand["role"] != "parent" and any(not m.startswith("parent:") for m in cand["marques"]):
                paires.setdefault(frozenset((t["id"], cand["id"])),
                                  {"lieux_communs": [], "fichiers_communs": [], "marques": cand["marques"],
                                   "hors": cand["hors"]})

    def prise(t):
        return t["champs"].get("branche") if t["champs"].get("qui") and t["champs"].get("branche") else None

    def rang(i):
        return int(i) if i.isdigit() else 0

    par_versee = {}
    for paire, raisons in paires.items():
        a, b = sorted(paire, key=rang)
        if prise(par_id[a]) and prise(par_id[b]):
            continue
        r, v = (b, a) if prise(par_id[b]) else (a, b)
        par_versee.setdefault(v, []).append((r, raisons))
    questions = []
    for v in sorted(par_versee, key=rang):
        tv = par_id[v]
        recus = sorted(par_versee[v], key=lambda x: (prise(par_id[x[0]]) is not None, rang(x[0])))[:CANDIDATES_MAX]
        options = []
        for r, raisons_r in recus:
            tr = par_id[r]
            abandon = {"op": "drop", "id": v, "reason": "versée dans %s" % _nom(r),
                       "bilan": {"fait": "versée dans %s" % _nom(r), "souci": "", "ressenti": "fluide", "cause": "aucune",
                                 "corrections": "0", "type": "sans-code",
                                 "note": ("Même endroit et même but que %s : l'action y est versée (#320)." % _nom(r))
                                 if lieux_communs(raisons_r) else
                                 "Même sujet que %s : l'action y est versée (#538)." % _nom(r)}}
            if prise(tr):
                options.append({"label": "Verser %s dans %s, tenue par la session de %s" % (_nom(v), _nom(r), prise(tr)),
                                "operations": [abandon], "relay": {"id": r, "branche": prise(tr), "action": tv["libelle"]}})
                continue
            op = {"op": "update", "id": r, "append": tv["libelle"]}
            src = tv["champs"].get("src")
            if src:
                op["fields"] = {"src": "%s ; %s" % (tr["champs"]["src"], src) if tr["champs"].get("src") else src}
            options.append({"label": "Verser %s dans %s" % (_nom(v), _nom(r)), "operations": [op, abandon]})
        options[0] = dict(options[0], label=options[0]["label"] + " (recommandé)")
        options.append({"label": "Les garder à part", "operations": []})
        r0, raisons = recus[0]
        if lieux_communs(raisons):
            quoi = "touchent le même endroit (%s)" % ", ".join(lieux_communs(raisons))
        else:
            quoi = "sont du même sujet (%s)" % ", ".join(raisons["marques"] + (
                ["mots " + ", ".join(raisons["hors"])] if raisons["hors"] else []))
        questions.append({
            "key": "merge-%s" % v, "task": v, "kind": "merge",
            "question": "%s « %s » et %s « %s » %s ; verser %s dans %s ?"
                        % (_nom(v), _court(tv["libelle"]), _nom(r0), _court(par_id[r0]["libelle"]), quoi, _nom(v), _nom(r0)),
            "options": options})
    return questions


# ---------------------------------------------------------------- un sujet, une tâche (#288)


titre_court = audit.titre_court


def _sans_ref(v):
    return v in (None, "", "-")


def _refs_op(op):
    """Les numéros et clés qu'une opération vise : son parent, ses `après:`, le thème d'une phrase d'état."""
    champs = op.get("fields") or {}
    theme = op.get("id") if op.get("op") == "state" else None
    refs = {_ref(x) for x in (op.get("parent"), champs.get("parent"), theme) if not _sans_ref(x)}
    apres = champs.get("après")
    if apres is not None:
        try:
            refs |= set(_refs(apres, "après"))
        except Erreur:
            pass
    return refs


def _sans_cle_apres(op, cle):
    champs = dict(op.get("fields") or {})
    if "après" in champs:
        try:
            champs["après"] = [x for x in _refs(champs["après"], "après") if x != cle]
        except Erreur:
            pass
    return dict(op, fields=champs) if op.get("fields") is not None else op


def _distinct_saute(distinct, ident):
    """#538 : un `distinct` ne dispense de la règle de sujet que s'il est le choix de la personne (`A_PART`), commence
    par « tâche à part », ou cite le `#N` de la tâche la plus proche ; toute autre phrase laisse poser la question.
    La mère d'un regroupement (#438) porte les mots de ses filles : elle passe, c'est le choix de la personne."""
    d = audit._propre(distinct)
    return bool(d) and (d in (A_PART, MERE_DE_GROUPE) or _norme(d).startswith("tache a part")
                        or ident in _cites(d))


def _pourquoi_sujet(c):
    """Ce qui rapproche une candidate de l'action, en clair : ses marques, ou ses mots à défaut."""
    return ", ".join(c["marques"]) if c["marques"] else "mots " + ", ".join(c["hors"])


def _op_verser(ctx, tache, a, texte):
    """L'`update` qui verse un ajout dans une tâche libre (#320, #538) : `append` ; en `fields`, les marques de l'ajout
    que la tâche ne porte pas encore en champ (une clé déclarée, `attend`) et sa `src` jointe. Jamais sa `due`,
    son `resp` ni son `ouvert` : la tâche garde les siens."""
    portes = tache.get("champs") or {}
    donnes = a.get("fields") or {}
    champs = {k: audit._propre(v) for k, v in donnes.items()
              if (k in (ctx.get("cles") or []) or k == "attend") and audit._propre(v) and not portes.get(k)}
    src = audit._propre(donnes.get("src"))
    if src:
        champs["src"] = "%s ; %s" % (portes["src"], src) if portes.get("src") else src
    op = {"op": "update", "id": tache["id"], "append": texte}
    return dict(op, fields=champs) if champs else op


def _axes_libres(ctx):
    """RM-833 : dans un projet sans code, une task garde son axe sous un thème d'un autre axe."""
    return ctx.get("mode") == "projet"


def _cles_du_theme(ctx):
    """Les clés d'un ajout rangé sous un thème qu'il prend de lui : sa section et `distinct` n'ont plus d'objet, et
    son axe seulement là où #190 vaut."""
    return ("section", "distinct") + (() if _axes_libres(ctx) else ("axis",))


def _op_sous(ctx, a, ident):
    """L'ajout rangé sous un thème."""
    ecartees = _cles_du_theme(ctx)
    return dict({c: v for c, v in a.items() if c not in ecartees}, parent=ident)


def un_sujet(ctx, operations, deja=frozenset()):
    """#288, refait par #538 : les ajouts sans parent du même sujet qu'une tâche ouverte (`meme_sujet` : mots ou
    marques), sauf `distinct` (`_distinct_saute`). Net, sans rien d'autre dans le lot qui vise l'ajout, et sans tâche
    prise : versé d'office, dans la tâche (`update` avec `append`), ou sous elle quand c'est une mère. Sinon une
    question (kind `subject`) : « Mettre à jour #N (recommandé) » (deux candidates au plus, « Sous #M » pour une
    mère), « Tâche à part », « Ne rien ajouter » ; pour une tâche prise et nette : « Tâche à part, suite de #N »,
    « Verser dans #N, tenue par la session de … » (`relay`). Ce qui vise la clé de l'ajout dans le lot : toujours la
    question de #288 (« Sous #N »). Sans ouverte au même sujet, une close au même sujet : la question `followup`.
    Une tâche que le lot close ne couvre rien. Rend (clés retenues, questions, {clé: opérations à la place de
    l'ajout}, versements d'office)."""
    _etat_marques(ctx)
    fermees = {str(op.get("id")) for op in operations if op.get("op") in ("drop", "done", "handoff")}
    ctx_ouvert = dict(ctx, taches=[t for t in ctx["taches"] if t["id"] not in fermees])
    par_id = {t["id"]: t for t in ctx_ouvert["taches"]}
    retenues, questions, a_la_place, versees = set(), [], {}, []
    for a in operations:
        k = a.get("key")
        if a.get("op") != "add" or not _sans_ref(a.get("parent")) or k in retenues or k in deja:
            continue
        libelle = audit._propre(a.get("label"))
        ouvertes, closes = meme_sujet(ctx_ouvert, libelle, a.get("fields"))
        meilleure = (ouvertes or closes or [None])[0]
        if meilleure is None or _distinct_saute(a.get("distinct"), meilleure["id"]):
            continue
        groupe, cles = [a], {k}
        for op in operations:
            if op is not a and _refs_op(op) & cles:
                groupe.append(op)
                if op.get("key"):
                    cles.add(op["key"])
        texte = _aparte(libelle, audit._propre(a.get("note")))
        if not ouvertes:
            if len(groupe) > 1:
                continue
            questions.append(_question_suite(k, libelle, a, meilleure, _pourquoi_sujet(meilleure),
                                             "est du même sujet que"))
            retenues |= cles
            continue
        m = meilleure
        retenues |= cles
        if len(groupe) > 1:
            # Quelque chose du lot vise cet ajout (#288) : jamais d'office. Deux niveaux au plus : la cible est la mère.
            cible = m["parent"] if m["role"] == "enfant" and m["parent"] else m["id"]
            enfants = [op for op in groupe if op is not a and _ref(op.get("parent") or "") == k]
            if m["role"] == "seule":
                # #552 : une tâche seule ne devient pas la mère. Une mère vide nouvelle reçoit la tâche (sauf si une
                # session la tient), l'ajout et ses filles (deux niveaux au plus).
                t = par_id[m["id"]]
                cle_mere = "mere-%s" % k
                noeuds = {t["id"]: dict(_noeud_tache(ctx, t, {t["id"]: contexte_tache(ctx["dossier"], t)}), parent=None),
                          k: dict(_noeud_ajout(a), ref=k)}
                rangement = _options_de_groupe(ctx_ouvert, noeuds, [t["id"], k], cle_mere, [a], minimum=1)
                if rangement is not None:
                    nom = rangement[2][0]["fields"]["nom"]
                    prise = noeuds[t["id"]]["prise"]
                    sous = rangement[2] + [dict(op, parent=cle_mere) if op in enfants else op for op in groupe[1:]]
                    questions.append({
                        "key": "subject-%s" % k, "about": libelle, "kind": "subject",
                        "question": "« %s » : même sujet que %s « %s », une tâche seule%s ; la regrouper avec %s sous "
                                    "un nouveau thème « %s », ou en tâche à part ?"
                                    % (_court(libelle), _nom(m["id"]), _court(m["libelle"]), _tenues([noeuds[t["id"]]]),
                                       _nom(m["id"]), nom),
                        "options": [{"label": ("Créer un nouveau thème « %s » pour l'ajout (recommandé)" % nom if prise
                                               else "Regrouper %s et l'ajout sous un nouveau thème « %s » (recommandé)"
                                                    % (_nom(m["id"]), nom)), "operations": sous},
                                    {"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)] + groupe[1:]},
                                    {"label": "Ne rien ajouter : %s couvre déjà l'action" % _nom(m["id"]),
                                     "operations": []}]})
                    continue
            if enfants:
                # Ses enfants passent sous la cible, la mère proposée s'efface ; sa phrase d'état va à la cible.
                sous = [dict(_sans_cle_apres(op, k), parent=cible) if op in enfants
                        else dict(op, id=cible) if op.get("op") == "state" and _ref(op.get("id")) == k
                        else _sans_cle_apres(op, k)
                        for op in groupe if op is not a]
            else:
                sous = [_op_sous(ctx, a, cible)] + groupe[1:]
            questions.append({
                "key": "subject-%s" % k, "about": libelle, "kind": "subject",
                "question": "« %s » : même sujet que %s « %s » ; l'ajouter sous %s, ou en tâche à part ?"
                            % (_court(libelle), _nom(m["id"]), _court(m["libelle"]), _nom(cible)),
                "options": [{"label": "Sous %s (recommandé)" % _nom(cible), "operations": sous},
                            {"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)] + groupe[1:]},
                            {"label": "Ne rien ajouter : %s couvre déjà l'action" % _nom(m["id"]), "operations": []}]})
            continue
        pourquoi = _pourquoi_sujet(m)
        fille = _question_fille(ctx, ctx_ouvert, par_id, a, k, m, libelle, texte, pourquoi)
        if fille is not None:
            questions.append(fille)
            continue
        if m["net"] and not audit._propre(a.get("distinct")) and not m["branche"]:
            if m["role"] == "parent":
                a_la_place[k] = [_op_sous(ctx, a, m["id"])]
            else:
                a_la_place[k] = [_op_verser(ctx, par_id[m["id"]], a, texte)]
            versees.append({"key": k, "id": m["id"], "comment": "sous" if m["role"] == "parent" else "versee",
                            "pourquoi": "même sujet : " + pourquoi})
            continue
        ne_rien = {"label": "Ne rien ajouter : %s couvre déjà l'action" % _nom(m["id"]), "operations": []}
        if m["net"] and m["branche"]:
            notes = (audit._propre(a.get("note")), "suite de %s" % _nom(m["id"]))
            suite = dict(a, distinct=A_PART, note="; ".join(x for x in notes if x))
            options = [{"label": "Tâche à part, suite de %s (recommandé)" % _nom(m["id"]), "operations": [suite]},
                       {"label": "Verser dans %s, tenue par la session de %s" % (_nom(m["id"]), m["branche"]),
                        "operations": [], "relay": {"id": m["id"], "branche": m["branche"], "action": texte}},
                       ne_rien]
            phrase = ("%s est tenue par la session de %s, on ne la rouvre pas sans le dire : la verser dans %s "
                      "(renvoyée à sa session), ou en tâche à part, suite de %s ?"
                      % (_nom(m["id"]), m["branche"], _nom(m["id"]), _nom(m["id"])))
        else:
            options = []
            for c in ouvertes[:CANDIDATES_MAX]:
                if c["role"] == "parent":
                    options.append({"label": "Sous %s" % _nom(c["id"]), "operations": [_op_sous(ctx, a, c["id"])]})
                elif c["branche"]:
                    options.append({"label": "Verser dans %s, tenue par la session de %s" % (_nom(c["id"]), c["branche"]),
                                    "operations": [],
                                    "relay": {"id": c["id"], "branche": c["branche"], "action": texte}})
                else:
                    options.append({"label": "Mettre à jour %s" % _nom(c["id"]),
                                    "operations": [_op_verser(ctx, par_id[c["id"]], a, texte)]})
            options[0] = dict(options[0], label=options[0]["label"] + " (recommandé)")
            options += [{"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)]}, ne_rien]
            geste = "l'ajouter sous" if m["role"] == "parent" else "la verser dans"
            phrase = "%s %s, ou en tâche à part ?" % (geste, _nom(m["id"]))
        questions.append({
            "key": "subject-%s" % k, "about": libelle, "kind": "subject",
            "question": "« %s » : même sujet que %s « %s » (%s) ; %s"
                        % (_court(libelle), _nom(m["id"]), _court(m["libelle"]), pourquoi, phrase),
            "options": options})
    return retenues, questions, a_la_place, versees


def _question_fille(ctx, ctx_ouvert, par_id, a, k, m, libelle, texte, pourquoi):
    """#566, `étape d'un sujet suivi : fille` : une action du même sujet qu'une tâche libre qui n'est pas une mère
    n'est jamais ajoutée d'office à son libellé. La question (kind `subject`) propose d'abord la fille : « Regrouper
    #N et l'ajout sous une mère nouvelle » pour une tâche seule (#552), « Sous #P » pour une fille (une sœur de
    plus) ; puis « Mettre à jour #N », « Tâche à part », « Ne rien ajouter ». None hors de ce cas : la tâche est une
    mère (l'ajout se range déjà sous elle), une session la tient, l'écrivain a dit `distinct`, ou le grain verse."""
    if (grain_de(ctx)["etape"] != "fille" or m["role"] == "parent" or m["branche"]
            or audit._propre(a.get("distinct"))):
        return None
    t = par_id[m["id"]]
    if m["role"] == "enfant" and m["parent"]:
        premiere = {"label": "Sous %s (recommandé)" % _nom(m["parent"]), "operations": [_op_sous(ctx, a, m["parent"])]}
        geste = "l'ajouter sous %s, son thème" % _nom(m["parent"])
    else:
        noeuds = {t["id"]: dict(_noeud_tache(ctx, t, {t["id"]: contexte_tache(ctx["dossier"], t)}), parent=None),
                  k: dict(_noeud_ajout(a), ref=k)}
        rangement = _options_de_groupe(ctx_ouvert, noeuds, [t["id"], k], "mere-%s" % k, [a])
        if rangement is None:
            return None
        nom = rangement[2][0]["fields"]["nom"]
        premiere = {"label": "Regrouper %s et l'ajout sous un nouveau thème « %s » (recommandé)" % (_nom(m["id"]), nom),
                    "operations": rangement[2]}
        geste = "la regrouper avec %s sous un nouveau thème « %s »" % (_nom(m["id"]), nom)
    return {"key": "subject-%s" % k, "about": libelle, "kind": "subject",
            "question": "« %s » : même sujet que %s « %s » (%s) ; %s, mettre à jour %s, ou en tâche à part ?"
                        % (_court(libelle), _nom(m["id"]), _court(m["libelle"]), pourquoi, geste, _nom(m["id"])),
            "options": [premiere,
                        {"label": "Mettre à jour %s" % _nom(m["id"]), "operations": [_op_verser(ctx, t, a, texte)]},
                        {"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)]},
                        {"label": "Ne rien ajouter : %s couvre déjà l'action" % _nom(m["id"]), "operations": []}]}


def _a_part_suite(ctx, a, ident):
    """#566, `sessions : une par tâche` : l'ajout en tâche à part, à la suite de #ident : « suite de #N » en aparté,
    et `après:N` quand la tâche n'a pas de mère et que l'ajout n'a pas déjà son ordre (`après:` relie deux tâches
    sans parent, ou deux sœurs)."""
    notes = (audit._propre(a.get("note")), "suite de %s" % _nom(ident))
    op = dict(a, distinct=A_PART, note="; ".join(x for x in notes if x))
    cible = next((t for t in ctx["taches"] if t["id"] == str(ident)), None)
    champs = dict(a.get("fields") or {})
    if cible is not None and not cible.get("parent") and champs.get("après") in (None, "", "-"):
        op["fields"] = dict(champs, **{"après": str(ident)})
    return op


def _une_par_tache(ctx):
    return grain_de(ctx)["sessions"] == "une par tâche"


def _question_suite(k, libelle, a, f, pourquoi, lien="touche le même endroit que"):
    """#320, #538 : l'action est peut-être la suite d'une tâche close (kind `followup`) : « Suite de #N (recommandé) »
    (l'ajout à part, avec « suite de #N » en aparté), « Déjà fait par #N : ne rien ajouter », « Tâche à part »."""
    return {
        "key": "followup-%s" % k, "about": libelle, "kind": "followup",
        "question": "« %s » %s %s « %s », close (%s) ; en est-ce la suite, ou est-ce déjà fait ?"
                    % (_court(libelle), lien, _nom(f["id"]), _court(f["libelle"]), pourquoi),
        "options": [{"label": "Suite de %s (recommandé)" % _nom(f["id"]),
                     "operations": [dict(a, note="; ".join(x for x in (audit._propre(a.get("note")),
                                                                     "suite de %s" % _nom(f["id"])) if x),
                                         distinct=A_PART)]},
                    {"label": "Déjà fait par %s : ne rien ajouter" % _nom(f["id"]), "operations": []},
                    {"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)]}]}


def _question_memes_fichiers(k, libelle, texte, ajout, entrees, suite=None):
    """#366 : l'action touche les fichiers d'une tâche en cours (kind `merge`) : « Verser dans #N, tenue par la
    session de <branche> » (`relay`, sans opération) pour chacune, puis « Tâche à part » ; « (recommandé) » sur
    la première quand elle a le même but, sinon sur « Tâche à part »."""
    options = [{"label": "Verser dans %s, tenue par la session de %s" % (_nom(e["id"]), e["branche"]),
                "operations": [], "relay": {"id": e["id"], "branche": e["branche"], "action": texte}} for e in entrees]
    a_part = {"label": "Tâche à part", "operations": [dict(ajout, distinct=A_PART)]}
    if suite is not None:
        # #566, `sessions : une par tâche` : la question reste (deux sessions sur un fichier), la suite recommandée.
        a_part = {"label": "Tâche à part, suite de %s (recommandé)" % _nom(entrees[0]["id"]), "operations": [suite]}
    elif entrees[0]["meme_but"]:
        options[0]["label"] += " (recommandé)"
    else:
        a_part["label"] += " (recommandé)"
    e = entrees[0]
    return {"key": "merge-%s" % k, "about": libelle, "kind": "merge",
            "question": "« %s » touche les fichiers de %s en cours (%s, session de %s) ; la verser dans %s, ou en tâche à part ?"
                        % (_court(libelle), _nom(e["id"]), ", ".join(e["fichiers_communs"]), e["branche"], _nom(e["id"])),
            "options": options + [a_part]}


def un_lot(ctx, operations, retenues):
    """#320 : un ajout sans parent, sans `distinct`, que #288 n'a pas retenu et que rien dans le lot ne vise,
    devient une question (kind `merge`) quand `a_verser` lui trouve une tâche ouverte : « Verser dans #N »
    (`update` avec `append`, et sa `src:` jointe), ou, pour une tâche prise, l'action renvoyée à sa session
    (`relay`, sans opération) ; puis « Tâche à part ». Une tâche que le lot close ne reçoit rien."""
    fermees = {str(op.get("id")) for op in operations if op.get("op") in ("drop", "done", "handoff")}
    ctx_ouvert = dict(ctx, taches=[t for t in ctx["taches"] if t["id"] not in fermees])
    visees = set().union(*(_refs_op(op) for op in operations)) if operations else set()
    cles, questions = set(), []
    for a in operations:
        k = a.get("key")
        if (a.get("op") != "add" or not _sans_ref(a.get("parent")) or audit._propre(a.get("distinct"))
                or k in retenues or k in visees):
            continue
        libelle = audit._propre(a.get("label"))
        texte = _aparte(libelle, audit._propre(a.get("note")))
        zone = a.get("zone")
        if zone is not None and (not isinstance(zone, list) or not all(isinstance(z, str) for z in zone)):
            raise Erreur("ajout « %s » : zone est une liste de lieux (fichiers, fonctions, zones en mots)" % libelle[:40])
        apres = (a.get("fields") or {}).get("après")
        candidates = a_verser(ctx_ouvert, texte, zone, apres)
        if not candidates:
            en_cours = en_cours_memes_fichiers(ctx_ouvert, texte, zone, apres)
            if en_cours:
                questions.append(_question_memes_fichiers(
                    k, libelle, texte, a, en_cours,
                    _a_part_suite(ctx_ouvert, a, en_cours[0]["id"]) if _une_par_tache(ctx) else None))
                cles.add(k)
                continue
            faites = faites_au_meme_endroit(ctx, texte, zone, apres)
            if faites:
                f = faites[0]
                questions.append(_question_suite(k, libelle, a, f,
                                                 ", ".join(f["lieux_communs"] + f["fichiers_communs"])))
                cles.add(k)
            continue
        options = []
        for c in candidates:
            if c["branche"]:
                options.append({"label": "Verser dans %s, tenue par la session de %s" % (_nom(c["id"]), c["branche"]),
                                "operations": [], "relay": {"id": c["id"], "branche": c["branche"], "action": texte}})
                continue
            op = {"op": "update", "id": c["id"], "append": texte}
            src = audit._propre((a.get("fields") or {}).get("src"))
            if src:
                op["fields"] = {"src": "%s ; %s" % (c["src"], src) if c["src"] else src}
            options.append({"label": "Verser dans %s" % _nom(c["id"]), "operations": [op]})
        meilleure = candidates[0]
        if _une_par_tache(ctx):
            # #566 : une ligne et une session par tâche ; verser reste offert.
            options = [{"label": "Tâche à part, suite de %s (recommandé)" % _nom(meilleure["id"]),
                        "operations": [_a_part_suite(ctx_ouvert, a, meilleure["id"])]}] + options
        else:
            options[0] = dict(options[0], label=options[0]["label"] + " (recommandé)")
            options.append({"label": "Tâche à part", "operations": [dict(a, distinct=A_PART)]})
        pourquoi = ", ".join(meilleure["lieux_communs"] + meilleure["fichiers_communs"])
        tenue = (" ; %s est tenue par la session de %s : si elle est ouverte, l'action lui est renvoyée"
                 % (_nom(meilleure["id"]), meilleure["branche"]) if meilleure["branche"] else "")
        questions.append({
            "key": "merge-%s" % k, "about": libelle, "kind": "merge",
            "question": "« %s » touche le même endroit que %s « %s » (%s)%s ; la verser dans %s, ou en tâche à part ?"
                        % (_court(libelle), _nom(meilleure["id"]), _court(meilleure["libelle"]), pourquoi, tenue, _nom(meilleure["id"])),
            "options": options})
        cles.add(k)
    return cles, questions


# ---------------------------------------------------------------- un thème, une mère (#438)

# Un lieu porté par plus de `filles_max` tâches ouvertes (et plus du quart d'entre elles) ne dit pas un thème : une mère
# garde 8 filles au plus (le doctor relève au-delà). Le second signe d'un même thème, en mots : la part des mots
# pondérés du plus court des deux libellés que l'autre porte, avec deux mots communs.
# #566 : ce plafond est `filles_max` du grain du projet (« filles au plus », 8 par défaut).
MERE_DE_GROUPE = "thème d'un regroupement (#438)"
SEUIL_THEME = 0.25


def _cites_de(texte, *ignores):
    return set(_cites(texte)) - {i for i in ignores if i}


def _noeud_tache(ctx, t, contextes):
    c = contextes[t["id"]]
    champs = t.get("champs") or {}
    apres = set()
    try:
        apres = set(_refs(champs.get("après"), "après")) if champs.get("après") not in (None, "", "-") else set()
    except Erreur:
        pass
    prise = champs.get("branche") if champs.get("qui") and champs.get("branche") else None
    return {"ref": t["id"], "id": t["id"], "libelle": t["libelle"], "axe": t.get("axe"), "parent": t.get("parent"),
            "lieux": c["lieux"], "norme": c["norme"], "texte": c["texte"], "cites": _cites_de(c["texte"], t["id"]),
            "apres": apres, "src": audit._propre(champs.get("src")), "due": champs.get("due"), "prise": prise,
            "champs": champs, "op": None}


def _noeud_ajout(a):
    libelle = audit._propre(a.get("label"))
    texte = _aparte(libelle, audit._propre(a.get("note")))
    champs = a.get("fields") or {}
    lieux, cites = _lieux_et_chaine(texte, a.get("zone"), champs.get("après"))
    apres = set()
    try:
        apres = set(_refs(champs.get("après"), "après")) if champs.get("après") not in (None, "", "-") else set()
    except Erreur:
        pass
    return {"ref": a.get("key"), "id": None, "libelle": libelle, "axe": audit._propre(a.get("axis")) or None,
            "parent": None, "lieux": lieux, "norme": " %s " % _norme(texte), "texte": texte, "cites": cites,
            "apres": apres, "src": audit._propre(champs.get("src")), "due": champs.get("due"), "prise": None,
            "champs": champs, "op": a}


def _total_de(n, mots, poids):
    """Le poids des mots du libellé d'un nœud ; gardé sur le nœud pour ces poids-là (#649 : `_themes` le demande
    pour chaque paire)."""
    garde = n.get("total")
    if garde is not None and garde[0] is poids:
        return garde[1]
    total = sum(poids.get(w, POIDS_INCONNU) for w in mots)
    if "total" in n:
        n["total"] = (poids, total)
    return total


def _meme_theme(x, y, rares, poids, large=False, axes_libres=False):
    """Deux nœuds (tâche ouverte ou ajout) du même thème : même axe (sauf axes libres), un lieu rare en commun, et un
    second signe : un autre lieu, une chaîne (l'un cite l'autre, ou `après:`), une même étude citée (un `#N` commun, ou la même `src:`),
    ou des mots (SEUIL_THEME du plus court, deux mots communs). Rend les lieux communs, ou rien. `large` (#566,
    `regroupement : large`) : même axe et un seul signe suffit, un lieu rare, une marque rare commune (`marques` des
    nœuds : même client, même personne attendue) ou les mots ; rend alors ces signes."""
    if not axes_libres and x["axe"] and y["axe"] and x["axe"] != y["axe"]:
        return None
    px, py = x.get("portes"), y.get("portes")
    if px is not None and py is not None:
        # #649 : les lieux que porte chaque nœud, relevés une fois par `_themes`, au lieu d'une recherche par paire.
        communs = sorted(set(rares) & px & py)
    else:
        communs = sorted(l for l in rares if (l in x["lieux"] or _porte(x, l)) and (l in y["lieux"] or _porte(y, l)))
    if large:
        mx, my = _mots(x["libelle"]), _mots(y["libelle"])
        total = min(_total_de(x, mx, poids), _total_de(y, my, poids))
        com = mx & my
        mots_ok = bool(total) and len(com) >= 2 and sum(poids.get(w, POIDS_INCONNU) for w in com) / total >= SEUIL_THEME
        signes = communs + sorted(set(x.get("marques") or ()) & set(y.get("marques") or ()))
        return signes or (["mots " + ", ".join(sorted(com))] if mots_ok else None)
    if not communs:
        return None
    chaine = bool({x["ref"], x["id"]} & (y["cites"] | y["apres"]) or {y["ref"], y["id"]} & (x["cites"] | x["apres"]))
    etude = bool((x["cites"] - {y["id"]}) & (y["cites"] - {x["id"]})) or bool(x["src"] and x["src"] == y["src"])
    mx, my = _mots(x["libelle"]), _mots(y["libelle"])
    total = min(_total_de(x, mx, poids), _total_de(y, my, poids))
    com = mx & my
    mots_ok = bool(total) and len(com) >= 2 and sum(poids.get(w, POIDS_INCONNU) for w in com) / total >= SEUIL_THEME
    return communs if (len(communs) >= 2 or chaine or etude or mots_ok) else None


def _themes(ctx, ajouts=()):
    """Les grappes du même thème (#438) parmi les feuilles ouvertes et les ajouts : union des paires `_meme_theme`.
    Rend (nœuds par réf, grappes : listes de réfs, lieux communs par grappe)."""
    feuilles = [t for t in ctx["taches"] if not t.get("enfants")]
    contextes = {t["id"]: contexte_tache(ctx["dossier"], t) for t in feuilles}
    noeuds = [_noeud_tache(ctx, t, contextes) for t in feuilles] + [_noeud_ajout(a) for a in ajouts]
    par_ref = {n["ref"]: n for n in noeuds}
    par_tache = {t["id"]: t for t in feuilles}
    tous = set().union(*(n["lieux"] for n in noeuds)) if noeuds else set()
    grain = grain_de(ctx)
    large = grain["regroupement"] == "large"
    borne = max(grain["filles_max"], LIEU_COMMUN_PART * len(noeuds))
    # #649 : chaque nœud relève une fois les lieux qu'il porte ; `_meme_theme` les croise ensuite par paire.
    for n in noeuds:
        n["portes"] = frozenset(l for l in tous if l in n["lieux"] or _porte(n, l))
        n["total"] = None
    rares = {l for l in tous if sum(1 for n in noeuds if l in n["portes"]) <= borne}
    poids = poids_des_mots([t["libelle"] for t in ctx["taches"]] + [t["libelle"] for t in ctx.get("closes") or []])
    if large:
        # #566 : les marques rares de chaque nœud (clés déclarées, `attend`, `resp`, #538), dites « clé:valeur ».
        etat = _etat_marques(ctx)
        rare = _rares(ctx, etat)
        for n in noeuds:
            brutes = (_marques_de_tache(ctx, etat, par_tache[n["id"]]) if n["op"] is None
                      else _marques_brutes(ctx, etat, n["texte"], n["champs"]))
            n["marques"] = _dire(etat, {m for m in brutes if rare(m)})
    chef = {n["ref"]: n["ref"] for n in noeuds}

    def racine(r):
        while chef[r] != r:
            chef[r] = chef[chef[r]]
            r = chef[r]
        return r

    lieux = {}
    for i, x in enumerate(noeuds):
        for y in noeuds[i + 1:]:
            communs = _meme_theme(x, y, rares, poids, large, _axes_libres(ctx))
            if communs:
                chef[racine(x["ref"])] = racine(y["ref"])
                lieux.setdefault((x["ref"], y["ref"]), communs)
    grappes = {}
    for n in noeuds:
        grappes.setdefault(racine(n["ref"]), []).append(n["ref"])
    sortie = []
    for refs in grappes.values():
        if len(refs) < 2:
            continue
        dedans = set(refs)
        communs = sorted({l for (a, b), ls in lieux.items() if a in dedans and b in dedans for l in ls})
        sortie.append((refs, communs))
    return par_ref, sortie


def _rang_ref(r):
    return (0, int(r)) if str(r).isdigit() else (1, 0)


def _nom_de_mere(membres):
    """Le titre proposé à une mère nouvelle : l'expression la plus partagée des libellés, sinon les premiers mots du
    premier ; Claude le remplace par un nom de sujet avant de poser la question."""
    porteurs = {}
    for n in membres:
        for e, (_, ecrit) in audit._expressions(n["libelle"], frozenset()).items():
            # Un nom de fichier ou de code n'est pas un nom de sujet (« test.tsx »).
            if not re.search(r"[./_`]", ecrit):
                porteurs.setdefault(e, [0, ecrit])[0] += 1
    meilleure = max(((c, e) for e, (c, _) in porteurs.items() if c >= 2), default=None)
    if meilleure:
        ecrit = porteurs[meilleure[1]][1]
        return (ecrit[:1].upper() + ecrit[1:])[:NOM_MAX]
    return titre_court(membres[0]["libelle"])


def _nom_propose(nom_mere, nom):
    """#598 : le nom distinct à poser à une fille rangée dont le nom écrit redit celui de sa mère, ou None (pas de nom
    écrit, aucun écart, ou rien de distinct à proposer : le contrôle d'écriture refusera alors avec son message)."""
    nom = audit._propre(nom)
    if nom and audit.noms_confondus(nom_mere, nom):
        return audit.nom_distinct(nom_mere, nom)
    return None


def _options_de_groupe(ctx, par_ref, refs, cle_mere, ajouts_du_lot, minimum=2):
    """Les opérations d'un regroupement : « Ranger sous #P » quand une fille de la grappe a déjà une mère, sinon une
    mère nouvelle (son axe, son échéance finale, les clés exigées que ses filles partagent). Seules bougent les tâches
    libres sans parent (une tâche prise ne se touche pas) ; un `après:` hors de la grappe passe à la mère. Rend
    (cible, libellé de l'option, opérations, réfs rangées) ou None quand rien ne se range. `minimum` : le nombre de
    nœuds qui bougent sous une mère nouvelle (2 ; 1 quand la tâche seule d'une mère vide est tenue, #552)."""
    membres = [par_ref[r] for r in sorted(refs, key=_rang_ref)]
    meres = {}
    for n in membres:
        if n["parent"]:
            meres[n["parent"]] = meres.get(n["parent"], 0) + 1
    ajouts = [n for n in membres if n["op"] is not None]
    ecartees = _cles_du_theme(ctx) + ("zone",)
    libres = [n for n in membres if n["op"] is None and not n["parent"] and not n["prise"]]
    dedans = {n["ref"] for n in membres} | {n["id"] for n in membres if n["id"]}
    if meres:
        cible = max(meres, key=lambda p: (meres[p], -int(p) if p.isdigit() else 0))
        par_id = {t["id"]: t for t in ctx["taches"]}
        axe = (par_id.get(cible) or {}).get("axe")
        libres = [n for n in libres if _axes_libres(ctx) or not axe or n["axe"] == axe]
        mere_nom = audit._propre(((par_id.get(cible) or {}).get("champs") or {}).get("nom")) \
            or titre_court((par_id.get(cible) or {}).get("libelle") or "")
        ops = []
        for n in ajouts:
            op = dict({c: v for c, v in n["op"].items() if c not in ecartees}, parent=cible)
            propose = _nom_propose(mere_nom, (n["op"].get("fields") or {}).get("nom"))
            if propose:
                op["fields"] = dict(op.get("fields") or {}, nom=propose)
            ops.append(op)
        for n in libres:
            f = {"parent": cible}
            propose = _nom_propose(mere_nom, n["champs"].get("nom"))
            if propose:
                f["nom"] = propose
            ops.append({"op": "update", "id": n["id"], "fields": f})
        if not ops:
            return None
        ranges = [n["ref"] for n in ajouts + libres]
        quoi = "sous %s" % _nom(cible) if ajouts and not libres else "%s sous %s" % (", ".join(_nom(n["id"]) for n in libres)
                                                                                 + (" et l'ajout" if ajouts else ""), _nom(cible))
        return cible, "Ranger %s" % quoi, ops, ranges
    if len(ajouts) + len(libres) < minimum:
        return None
    ranges_n = ajouts + libres
    axe = audit.axe_du_theme([n["axe"] for n in ranges_n if n["axe"]])
    hors = set()
    for n in ranges_n:
        hors |= {r for r in n["apres"] if r not in dedans}
    dues = [n["due"] for n in ranges_n if n["due"] and im.DATE.match(str(n["due"]))]
    nom = _nom_de_mere(ranges_n)
    champs = {"nom": nom}
    if dues:
        champs["due"] = max(dues)
    champs["après"] = sorted(hors, key=_rang_ref) or "-"
    for k in ctx.get("requis") or []:
        if k in champs or k in ("id", "ouvert", "parent", "après", "qui", "fait", "due"):
            continue
        valeurs = {audit._propre(n["champs"].get(k)) for n in ranges_n}
        if len(valeurs) == 1 and next(iter(valeurs)):
            champs[k] = next(iter(valeurs))
    # La mère porte les mots de ses filles : sans `distinct`, #288 la trouverait couverte par elles.
    mere = {"op": "add", "key": cle_mere, "label": nom, "axis": axe, "fields": champs, "distinct": MERE_DE_GROUPE}
    section = next((n["op"].get("section") for n in ajouts if n["op"].get("section")), None)
    if section:
        mere["section"] = section
    ops = [mere]
    for n in ajouts:
        op = dict({c: v for c, v in n["op"].items() if c not in ecartees}, parent=cle_mere)
        propose = _nom_propose(nom, (n["op"].get("fields") or {}).get("nom"))
        if propose:
            op["fields"] = dict(op.get("fields") or {}, nom=propose)
        if n["apres"] & hors:
            op["fields"] = dict(op.get("fields") or {}, **{"après": sorted(n["apres"] - hors, key=_rang_ref) or "-"})
        ops.append(op)
    for n in libres:
        f = {"parent": cle_mere}
        propose = _nom_propose(nom, n["champs"].get("nom"))
        if propose:
            f["nom"] = propose
        if n["apres"] & hors:
            f["après"] = sorted(n["apres"] - hors, key=_rang_ref) or "-"
        ops.append({"op": "update", "id": n["id"], "fields": f})
    return None, "Regrouper sous un nouveau thème « %s »" % nom, ops, [n["ref"] for n in ranges_n]


def _tenues(membres):
    prises = [n for n in membres if n["prise"]]
    return "".join(" ; %s est tenue par la session de %s : elle se range à sa clôture" % (_nom(n["id"]), n["prise"])
                   for n in prises)


def un_groupe(ctx, operations, retenues):
    """#438 : un ajout sans parent, que #288 et #320 n'ont pas retenu et que rien dans le lot ne vise, du même thème
    que des tâches ouvertes ou que d'autres ajouts du lot (`_themes`), n'empile pas une ligne à part : il devient une
    question (kind `group`) : « Regrouper sous une mère nouvelle » ou « Ranger sous #P » (recommandé), « Verser dans
    #T » pour un ajout seul, « Tâche(s) à part », « Ne rien ajouter ». Un `distinct` de l'écrivain ne l'en dispense
    pas (le 2026-11-10, Maestro l'avait forcé sur #433 et #434) ; seul le choix de la personne (`A_PART`) le fait."""
    fermees = {str(op.get("id")) for op in operations if op.get("op") in ("drop", "done", "handoff")}
    ctx_ouvert = dict(ctx, taches=[t for t in ctx["taches"] if t["id"] not in fermees])
    visees = set().union(*(_refs_op(op) for op in operations)) if operations else set()
    ajouts = [a for a in operations
              if a.get("op") == "add" and _sans_ref(a.get("parent")) and audit._propre(a.get("distinct")) != A_PART
              and a.get("key") not in retenues and a.get("key") not in visees]
    if not ajouts:
        return set(), []
    par_ref, grappes = _themes(ctx_ouvert, ajouts)
    large = grain_de(ctx)["regroupement"] == "large"
    cles, questions = set(), []
    for refs, communs in sorted(grappes, key=lambda g: min(_rang_ref(r) for r in g[0])):
        les_ajouts = [r for r in refs if par_ref[r]["op"] is not None]
        ouvertes = [r for r in refs if par_ref[r]["op"] is None]
        meres = [r for r in ouvertes if par_ref[r]["parent"]]
        # Un thème de plusieurs sœurs : deux ajouts, deux tâches ouvertes, ou une fille déjà sous sa mère.
        if not les_ajouts:
            continue
        if len(les_ajouts) < 2 and len(ouvertes) < 2 and not meres:
            # #566, `regroupement : large` : dès deux tâches regroupables, une mère ; sauf l'ajout du même sujet
            # qu'une tâche ouverte, qui reste à `un_sujet` (versé, ou fille, selon le grain).
            a0 = par_ref[les_ajouts[0]]
            if not large or not ouvertes or meme_sujet(ctx_ouvert, a0["libelle"], a0["champs"])[0]:
                continue
        k = next(a.get("key") for a in ajouts if a.get("key") in les_ajouts)
        rangement = _options_de_groupe(ctx_ouvert, par_ref, refs, "mere-%s" % k, ajouts)
        if rangement is None:
            continue
        cible, libelle_opt, ops, _ = rangement
        n_ajouts = [par_ref[r] for r in les_ajouts]
        taches = [par_ref[r] for r in sorted(refs, key=_rang_ref) if par_ref[r]["op"] is None]
        options = [{"label": libelle_opt + " (recommandé)", "operations": ops}]
        if len(n_ajouts) == 1:
            libres = [n for n in taches if not n["parent"] and not n["prise"]]
            direct = [n for n in libres
                      if _meme_theme(n, n_ajouts[0], set(communs), {}, large, _axes_libres(ctx))] or libres
            if direct:
                t = direct[0]
                op = {"op": "update", "id": t["id"], "append": n_ajouts[0]["texte"]}
                src = n_ajouts[0]["src"]
                if src:
                    op["fields"] = {"src": "%s ; %s" % (t["src"], src) if t["src"] else src}
                options.append({"label": "Verser dans %s" % _nom(t["id"]), "operations": [op]})
        options.append({"label": "Tâche à part" if len(n_ajouts) == 1 else "Tâches à part",
                        "operations": [dict(n["op"], distinct=A_PART) for n in n_ajouts]})
        if taches:
            options.append({"label": "Ne rien ajouter : le thème a déjà ses tâches (%s)"
                                     % ", ".join(_nom(n["id"]) for n in taches), "operations": []})
        options = options[:4]
        quoi = " et ".join("« %s »" % _court(n["libelle"]) for n in n_ajouts)
        avec = ", ".join("%s « %s »" % (_nom(n["id"]), _court(n["libelle"])) for n in taches)
        but = ("ranger sous %s" % _nom(cible)) if cible else "les regrouper sous un thème commun"
        questions.append({
            "key": "group-%s" % k, "about": n_ajouts[0]["libelle"], "kind": "group",
            "question": "%s : même thème que %s (%s)%s ; %s, plutôt qu'en lignes à part ?"
                        % (quoi, avec or "l'un l'autre", ", ".join(communs), _tenues(taches), but),
            "options": options})
        cles |= set(les_ajouts)
    return cles, questions


def _a_part_sans_parent(op):
    """L'opération rendue à une tâche à part (#552) : un ajout sans `parent` et `A_PART`, un `update` sans le champ
    `parent` (rien, s'il ne changeait que lui)."""
    if op["op"] == "add":
        return dict({c: v for c, v in op.items() if c != "parent"}, distinct=A_PART)
    champs = {c: v for c, v in (op.get("fields") or {}).items() if c != "parent"}
    reste = {c: v for c, v in op.items() if c not in ("op", "id", "fields")}
    return dict(op, fields=champs) if champs or reste else None


def sous_une_feuille(ctx, operations, retenues):
    """#552 : une mère est vide, une tâche seule (sans mère ni fille ouvertes) ne le devient jamais. Un `add` dont
    `parent` vise une tâche seule, ou un `update` dont `fields.parent` la vise, devient une question (kind `group`,
    clé `group-<id de la tâche seule>`, une seule pour tout ce que le lot lui range) : « Regrouper #N et « … » sous
    une mère nouvelle « … » » (recommandé : une mère vide, `_options_de_groupe`, qui reçoit la tâche seule et ce qu'on
    lui rangeait), « Tâche à part », « Ne rien ajouter ». Une tâche seule tenue par une session ne bouge pas : la mère
    se crée avec l'ajout seul, la tâche s'y range à sa clôture. Une mère ou une fille existante ne change rien.
    Rend (clés retenues, questions, opérations retenues) : un `update` n'a pas de clé, la boucle d'écriture saute les
    opérations par identité."""
    fermees = {str(op.get("id")) for op in operations if op.get("op") in ("drop", "done", "handoff")}
    par_id = {t["id"]: t for t in ctx["taches"] if t["id"] not in fermees}
    visees = {}
    for op in operations:
        if op.get("op") not in ("add", "update") or (op.get("key") is not None and op["key"] in retenues):
            continue
        ref = op.get("parent") if op["op"] == "add" else (op.get("fields") or {}).get("parent")
        i = _ref(ref)
        seule = par_id.get(i)
        if _sans_ref(ref) or seule is None or seule.get("parent") or seule.get("enfants"):
            continue
        if op["op"] == "update":
            cible = par_id.get(_ref(op.get("id")))
            if cible is None or cible["id"] == i or cible.get("enfants"):
                continue
        visees.setdefault(i, []).append(op)
    cles, questions, ecartees = set(), [], []
    for i in sorted(visees, key=_rang_ref):
        ops_visees = visees[i]
        ajouts = [op for op in ops_visees if op["op"] == "add"]
        majs = [op for op in ops_visees if op["op"] == "update"]
        t = par_id[i]
        taches = [t] + [par_id[_ref(op["id"])] for op in majs]
        contextes = {x["id"]: contexte_tache(ctx["dossier"], x) for x in taches}
        par_ref = {x["id"]: dict(_noeud_tache(ctx, x, contextes), parent=None) for x in taches}
        noeuds_ajouts = []
        for j, a in enumerate(ajouts):
            n = _noeud_ajout(a)
            n["ref"] = a.get("key") or "~%d" % j
            par_ref[n["ref"]] = n
            noeuds_ajouts.append(n)
        cle_mere = "mere-%s" % i
        rangement = _options_de_groupe(ctx, par_ref, [n["ref"] for n in par_ref.values()], cle_mere, ajouts, minimum=1)
        if rangement is None:
            continue
        _, _, ops, _ = rangement
        nom = ops[0]["fields"]["nom"]
        # Les `update` du lot gardent ce qu'ils changeaient en plus : le rangement leur ajoute le parent.
        for j, o in enumerate(ops):
            origine = next((m for m in majs if o["op"] == "update" and _ref(m["id"]) == o["id"]), None)
            if origine is not None:
                champs = dict(o.get("fields") or {}, **(origine.get("fields") or {}))
                champs["parent"] = cle_mere
                # #598 : le nom distinct proposé l'emporte sur le nom que l'origine posait et qui redisait la mère.
                if "nom" in (o.get("fields") or {}):
                    champs["nom"] = o["fields"]["nom"]
                ops[j] = dict(origine, fields=champs)
        # Ce qui dépend d'un ajout retenu (ses filles, par `parent`) le suit tel quel.
        cles_ajouts = {a["key"] for a in ajouts if a.get("key")}
        dependants = [op for op in operations if all(op is not x for x in ops_visees)
                      and _ref(op.get("parent") or "") in cles_ajouts]
        prise = par_ref[i]["prise"]
        # La phrase d'état donnée à la tâche seule suit le thème proposé, et s'efface avec les autres choix.
        phrases = [op for op in operations if op.get("op") == "state" and _ref(op.get("id")) == i]
        court = ["« %s »" % _court(n["libelle"]) for n in noeuds_ajouts] \
            + ["%s « %s »" % (_nom(x["id"]), _court(x["libelle"])) for x in taches[1:]]
        items = ([] if prise else [_nom(i)]) + court
        if len(items) > 1:
            quoi = ", ".join(items[:-1]) + " et " + items[-1]
            libelle = "Regrouper %s sous un nouveau thème « %s » (recommandé)" % (quoi, nom)
        else:
            libelle = "Créer un nouveau thème « %s » pour %s (recommandé)" % (nom, court[0])
        a_part = [o for o in (_a_part_sans_parent(x) for x in ops_visees) if o is not None]
        questions.append({
            "key": "group-%s" % i, "about": (noeuds_ajouts or [par_ref[taches[1]["id"]]])[0]["libelle"], "kind": "group",
            "question": "%s : à ranger sous %s « %s », une tâche seule qui a son propre travail%s ; un thème reste vide : "
                        "regrouper sous un nouveau thème « %s », ou en tâche à part ?"
                        % (" et ".join(court), _nom(i), _court(t["libelle"]), _tenues([par_ref[i]]), nom),
            "options": [{"label": libelle, "operations": ops + dependants + [dict(p, id=cle_mere) for p in phrases]},
                        {"label": "Tâche à part" if len(ops_visees) == 1 else "Tâches à part",
                         "operations": a_part + dependants},
                        {"label": "Ne rien ajouter", "operations": []}]})
        cles |= {op["key"] for op in ops_visees + dependants if op.get("key") is not None}
        ecartees += ops_visees + dependants + phrases
    return cles, questions, ecartees


def groupes(ctx):
    """#438 : le regroupement sur les lignes déjà écrites. Chaque grappe du même thème parmi les feuilles ouvertes qui
    a quelque chose à ranger (une tâche libre sans parent) devient une question (kind `group`, sur la première tâche à
    ranger) : « Ranger #a sous #P » quand une fille de la grappe a déjà sa mère, sinon « Regrouper #a, #b sous une mère
    nouvelle « X » » (recommandé), puis « Les laisser à part »."""
    audit.PREFIXE_COURANT = ctx.get("prefixe")
    par_ref, grappes = _themes(ctx)
    questions = []
    for refs, communs in sorted(grappes, key=lambda g: min(_rang_ref(r) for r in g[0])):
        premier = min(refs, key=_rang_ref)
        rangement = _options_de_groupe(ctx, par_ref, refs, "mere-%s" % premier, [])
        if rangement is None:
            continue
        cible, libelle_opt, ops, ranges = rangement
        ranges = sorted(ranges, key=_rang_ref)
        liste = ", ".join(_nom(r) for r in ranges)
        if cible is None:
            libelle_opt = "Regrouper %s sous un nouveau thème « %s »" % (liste, ops[0]["label"])
        membres = [par_ref[r] for r in sorted(refs, key=_rang_ref)]
        questions.append({
            "key": "group-%s" % ranges[0], "task": ranges[0], "kind": "group",
            "question": "%s : même thème (%s)%s ; %s ?"
                        % (", ".join("%s « %s »" % (_nom(n["id"]), _court(n["libelle"])) for n in membres),
                           ", ".join(communs), _tenues(membres),
                           "ranger %s sous %s" % (liste, _nom(cible)) if cible else "les regrouper sous un thème commun"),
            "options": [{"label": libelle_opt + " (recommandé)", "operations": ops},
                        {"label": "Les laisser à part", "operations": []}]})
    return questions


# ---------------------------------------------------------------- écrire


def _date(v, quoi, cle):
    val = audit._propre(v)
    try:
        datetime.date.fromisoformat(val)
        assert im.DATE.match(val)
    except (ValueError, AssertionError):
        raise Erreur("%s : date invalide %s:%r (AAAA-MM-JJ)" % (quoi, cle, val))
    return val


def _date_fait(v, quoi, cle):
    """Une date de clôture : AAAA-MM-JJ, ou AAAA-MM-JJ HH:MM (#262)."""
    val = audit._propre(v)
    if im.DATE_FAIT.match(val) and im.DATE.match(val[:10]):
        try:
            datetime.date.fromisoformat(val[:10])
            return val
        except ValueError:
            pass
    raise Erreur("%s : date invalide %s:%r (AAAA-MM-JJ, ou AAAA-MM-JJ HH:MM)" % (quoi, cle, val))


def _refs(v, quoi):
    if isinstance(v, str):
        v = [x for x in v.split(",") if x.strip() not in ("", "-")]
    if not isinstance(v, list):
        raise Erreur("%s : après est une liste de numéros ou de clés" % quoi)
    return [str(x).strip() for x in v]


SIGNAL_PHRASE = "ligne close par Maestro"
SIGNAL_TEMPS_MAX = 30
# #721 : la marque invisible qui finit chaque commentaire de Maestro, pour que la session ne le prenne pas pour son compte rendu.
MARQUE_MAESTRO = "<!-- roadmap:maestro -->"


def _gh(dossier, args):
    """Un appel à `gh` dans le dossier du projet : (code, sortie) ; `OSError` et délai remontent à l'appelant."""
    r = subprocess.run(["gh"] + args, cwd=dossier, capture_output=True, text=True, timeout=SIGNAL_TEMPS_MAX)
    return r.returncode, (r.stdout or ""), (r.stderr or "").strip()


def _est_signal(corps, phrase=SIGNAL_PHRASE):
    """#719 : vrai quand le commentaire EST le signal de clôture, c'est-à-dire que sa première ligne non vide commence par
    « ligne close par Maestro » (gras toléré) ; une session qui cite la phrase, plus bas ou en citation `>`, ne compte
    pas (PR 268 de #712 : le signal n'est jamais parti). #795 : `phrase` est celle du mot d'un lot (`_phrase_lot`)."""
    for ligne in (corps or "").splitlines():
        ligne = ligne.strip().lstrip("*_").strip()
        if ligne:
            return ligne.startswith(phrase)
    return False


_LOTS_DU_TITRE = re.compile(r"\blots?\s+([A-Z]\b(?:\s*(?:,|\+|&|et|à)\s*[A-Z]\b)*)")


def _lots_du_titre(titre):
    """RM-857 : les lettres des lots que porte une PR d'après son titre : « lot C », « lots A, D et F (1/3) »,
    « lots A à C ». Même lecture que `lotsNamed` du panneau (hooks/avancement.ts)."""
    m = _LOTS_DU_TITRE.search(titre or "")
    lettres = []
    for a, lettre in re.findall(r"(à\s*)?([A-Z])\b", m.group(1) if m else ""):
        debut = ord(lettres[-1]) + 1 if a and lettres else ord(lettre)
        lettres += [chr(c) for c in range(debut, ord(lettre) + 1)]
    return lettres


def _phrase_lot(lettre):
    """#795 : le début du mot qui dit un lot compté, « lot C compté par Maestro », celui qu'attend la session du lot
    (docs/session-cloud.md, « Une session de lot »)."""
    return "lot %s compté par Maestro" % lettre


def _depots_suivis(dossier):
    """#722 : les `owner/repo` secondaires de `depots` de DOSSIER/.claude/roadmap.json (le code du projet peut vivre dans
    un second dépôt), validés comme `depot` (`owner/repo` ou adresse GitHub), sans doublon (casse ignorée) ni le
    principal ; [] sans clé ou fichier illisible. Même règle que `depots_suivis` de maestro/suivi_cloud.py, recopiée
    parce qu'une skill n'importe pas une autre."""
    simple = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*$")
    adresse = re.compile(r"^(?:git@github\.com:|(?:ssh://git@|https?://|git://)github\.com[:/])"
                         r"([A-Za-z0-9][A-Za-z0-9_.-]*)/([A-Za-z0-9][A-Za-z0-9_.-]*?)(?:\.git)?/?$")

    def nom(v):
        if not isinstance(v, str):
            return None
        v = v.strip()
        if simple.match(v):
            return re.sub(r"\.git$", "", v)
        m = adresse.match(v)
        return "%s/%s" % (m.group(1), m.group(2)) if m else None

    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            conf = json.load(f)
        liste = conf.get("depots")
    except (OSError, ValueError, AttributeError, TypeError):
        return []
    if not isinstance(liste, list):
        return []
    principal = nom(conf.get("depot"))
    vus = {principal.lower()} if principal else set()
    rendu = []
    for entree in liste:
        repo = nom(entree)
        if repo and repo.lower() not in vus:
            vus.add(repo.lower())
            rendu.append(repo)
    return rendu


def _depot_nomme(dossier, preuve):
    """#722 : le dépôt suivi (`depots`) que la preuve nomme après sa PR, « PR 3 de cowork-plugins » ou « PR 3 de
    bbr21/cowork-plugins » ; None sinon (la PR est alors celle du principal)."""
    m = re.search(r"\bPR\s*(?:n°\s*)?#?\d+\s+(?:de|du dépôt|dans)\s+([A-Za-z0-9][\w.-]*(?:/[A-Za-z0-9][\w.-]*)?)",
                  preuve or "")
    if not m:
        return None
    dit = m.group(1).rstrip(".").lower()
    for repo in _depots_suivis(dossier):
        if dit in (repo.lower(), repo.split("/")[-1].lower()):
            return repo
    return None


# #776 : « owner/repo#147 » (avec ou sans « PR » devant) ; « PR 147 », « PR #147 », « PR n° 147 ».
_PR_DEPOT = re.compile(r"(?<![\w./-])([A-Za-z0-9][\w.-]*/[A-Za-z0-9][\w.-]*)#(\d+)")
_PR_SEULE = re.compile(r"\bPR\s*(?:n°\s*)?#?(\d+)")
# RM-880 (F390) : « PR 147 et 152 », « PR #147, #152 » ; un nombre nu ne continue la liste que s'il la ferme
# (« PR 147, 12 tests » et « PR 147, 2026-10-30 » ne nomment qu'une PR).
_PR_LISTE = re.compile(r"\bPRs?\s*(?:n°\s*)?#?\d+(?:\s*(?:,|\+|et\b|puis\b)\s*(?:(?:PR\s*)?#\d+|PR\s*\d+|"
                       r"\d+(?=\s*(?:$|[,;.()+]|et\b|puis\b|fusionn)))(?![\w-]|\.\d))*")


def _pr_de_preuve(preuve):
    """#776 : (numéro, « owner/repo » ou None) de la PR que la preuve nomme ; (None, None) sinon. « owner/repo#147 »
    l'emporte (le dépôt va avec), puis « PR 147 »."""
    m = _PR_DEPOT.search(preuve or "")
    if m:
        return int(m.group(2)), m.group(1)
    m = _PR_SEULE.search(preuve or "")
    return (int(m.group(1)), None) if m else (None, None)


def _depot_principal(dossier):
    """#776 : le `owner/repo` de `depot` de DOSSIER/.claude/roadmap.json (adresse GitHub comprise), None si absent ou
    illisible."""
    try:
        with open(os.path.join(dossier, ".claude", "roadmap.json"), encoding="utf-8") as f:
            v = json.load(f).get("depot")
    except (OSError, ValueError, AttributeError, TypeError):
        return None
    if not isinstance(v, str):
        return None
    v = v.strip()
    m = re.match(r"^(?:git@github\.com:|(?:ssh://git@|https?://|git://)github\.com[:/])?"
                 r"([A-Za-z0-9][A-Za-z0-9_.-]*)/([A-Za-z0-9][A-Za-z0-9_.-]*?)(?:\.git)?/?$", v)
    return "%s/%s" % (m.group(1), m.group(2)) if m else None


def _depot_origin(dossier):
    """#775 : le `owner/repo` GitHub de l'adresse `origin` du git de DOSSIER (un projet qui ne déclare pas `depot`,
    Roadmap lui-même), None sans git, sans origin ou hors GitHub. Ne lève jamais."""
    try:
        r = subprocess.run(["git", "-C", dossier, "remote", "get-url", "origin"], capture_output=True, text=True,
                           timeout=SIGNAL_TEMPS_MAX)
    except (OSError, subprocess.SubprocessError):
        return None
    m = re.match(r"^(?:git@github\.com:|(?:ssh://git@|https?://|git://)(?:[^@/]+@)?github\.com[:/])"
                 r"([A-Za-z0-9][A-Za-z0-9_.-]*)/([A-Za-z0-9][A-Za-z0-9_.-]*?)(?:\.git)?/?$", (r.stdout or "").strip())
    return "%s/%s" % (m.group(1), m.group(2)) if r.returncode == 0 and m else None


def _cibles(dossier):
    """#775 : les dépôts où chercher une PR, dans l'ordre : le principal (`-R` de `depot` s'il est déclaré, sinon le
    dépôt du dossier, None), puis ceux de `depots` (#722). `-R` dès que `depot` est déclaré : `gh` lancé dans un dossier
    sans git (Adbricks Cowork) répond sinon « not a git repository »."""
    return [_depot_principal(dossier)] + _depots_suivis(dossier)


def _du_depot(prs):
    """#775 : les PR du dépôt lui-même (pas d'un fork), ouvertes ou fusionnées ; jamais une PR fermée sans fusion."""
    return [x for x in prs if isinstance(x, dict) and not x.get("isCrossRepository")
            and (x.get("state") in ("OPEN", "MERGED") or x.get("mergedAt"))]


def _titre_porte(titre, ident):
    """#776 : le titre de PR porte le numéro ident, par la règle de `cloudTitleId` (hooks/parse.ts) : « #N » ou « [#N »
    en tête non suivi d'un chiffre ou d'une lettre, « N · » en tête, « (#N) » ou « (id:N) » en fin."""
    if not isinstance(titre, str) or not re.fullmatch(r"[1-9]\d*", str(ident)):
        return False
    n = re.escape(str(ident))
    # #813 : « RM-N » du projet (n'importe quel préfixe tant qu'aucun n'est déclaré) se lit comme « N »
    pre = re.escape(audit.PREFIXE_COURANT) if audit.PREFIXE_COURANT else "[A-Z]{2,4}"
    titre = re.sub(r"^\s*[\u2328\u2601]\ufe0f?\s*", "", titre)  # RM-858 : le signe du lieu d'un titre de session
    return any(re.search(motif, titre) for motif in (
        r"^\s*\[?#(?:%s-)?%s(?![\d\w])" % (pre, n), r"^\s*\[?%s-%s(?![\d\w])" % (pre, n),
        r"^\s*%s\s*·" % n, r"\(#(?:%s-)?%s\)\s*$" % (pre, n), r"\((?:id:)?%s-%s\)\s*$" % (pre, n),
        r"\(id:(?:%s-)?%s\)\s*$" % (pre, n)))


def _pr_du_titre(dossier, ident, maintenant, prises=()):
    """RM-551 : la PR qu'une ligne sans `branche:` a sans doute ouverte, par la règle de `cloudAdopted` (hooks/parse.ts) :
    titre au numéro, pas d'un fork ni d'une branche de `prises` (les autres lignes), ouverte ou créée depuis sept jours au
    plus, l'ouverte d'abord puis la plus récente ; dans le seul dépôt principal, celui que lit `findings.py relever --pr`.
    {"pr": N}, {} (aucune, ou pas de dépôt GitHub : `gh` n'est pas appelé) ou {"panne": raison}. Ne lève jamais."""
    try:
        depot = _depot_principal(dossier)
        if not depot and not _depot_origin(dossier):
            return {}
        code, sortie, err = _gh(dossier, ["pr", "list", "--state", "all", "--search", "%s in:title" % ident,
                                          "--json", "number,title,createdAt,state,headRefName,isCrossRepository",
                                          "--limit", "50"] + (["-R", depot] if depot else []))
        if code != 0:
            return {"panne": err or "gh pr list a échoué"}
        limite = maintenant.astimezone() - datetime.timedelta(days=PR_RATTACHE_JOURS)
        trouvees = []
        for x in json.loads(sortie or "[]"):
            if x.get("isCrossRepository") or x.get("headRefName") in prises or not _titre_porte(x.get("title"), ident):
                continue
            cree = datetime.datetime.fromisoformat(x["createdAt"].replace("Z", "+00:00"))
            if x.get("state") == "OPEN" or cree >= limite:
                trouvees.append((x.get("state") == "OPEN", cree, int(x["number"])))
        return {"pr": max(trouvees)[2]} if trouvees else {}
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, AttributeError) as e:
        return {"panne": "%s" % (e or type(e).__name__)}


# Remplaçable en test : un essai ne parle jamais à GitHub.
CHERCHER_PR = _pr_du_titre


def _poster_signal(dossier, signal):
    """#588 : poste le signal de clôture sur la PR et rend {"etat": "poste"|"deja"|"echec"|"sans_pr", "pr", "raison"}.
    Sans `pr` connue, la PR de la branche se cherche sur le dépôt du dossier puis sur chaque dépôt de `depots` (#722) ;
    trouvée dans un secondaire, le résultat porte `"depot"` et `gh` la vise par `-R`. #776 : sans PR par la branche (ou
    sans branche), dernier recours, la PR dont le titre porte « #<id> » (la plus récente, même ordre des dépôts) ; aucune :
    `sans_pr` et sa raison, que la sortie dit. Ne lève jamais : la roadmap est déjà écrite."""
    pr = signal.get("pr")
    audit.fixer_prefixe(dossier)
    depot = signal.get("depot") if pr is not None else None  # #722 : la PR nommée dans un dépôt suivi
    principal = None
    lot = signal.get("lot")  # #795 : le mot d'un lot, sur la PR qui le porte (titre « #N · … · lots C et D »)
    phrase = _phrase_lot(lot) if lot else SIGNAL_PHRASE
    try:
        principal = _depot_principal(dossier)
        # `-R <repo>` d'un dépôt secondaire (#722), du principal déclaré (#775), vide sinon
        visee = ["-R", depot or principal] if (depot or principal) else []
        if pr is None:
            ident = signal.get("id")
            branche = signal.get("branche")
            if not branche and not (signal.get("titre") or ident):
                return {"etat": "sans_pr", "pr": None, "raison": "aucune PR connue"}
            cibles = _cibles(dossier)
            for cible in cibles if branche else []:
                code, sortie, err = _gh(dossier, ["pr", "list", "--head", branche, "--state", "all", "--json",
                                                  "number,state,mergedAt,isCrossRepository", "--limit", "20"]
                                        + (["-R", cible] if cible else []))
                if code != 0:
                    return {"etat": "echec", "pr": None, "raison": err or "gh pr list a échoué"}
                trouvees = _du_depot(json.loads(sortie or "[]"))  # #775 : ni fork, ni fermée sans fusion
                if trouvees:
                    pr, depot = int(trouvees[0]["number"]), cible
                    visee = ["-R", cible] if cible else []
                    break
            if pr is None and ident:
                for cible in cibles:
                    code, sortie, err = _gh(dossier, ["pr", "list", "--state", "all", "--search",
                                                      "%s in:title" % audit.etiquette(ident, audit.PREFIXE_COURANT),
                                                      "--json", "number,title,createdAt,state,mergedAt,isCrossRepository",
                                                      "--limit", "50"] + (["-R", cible] if cible else []))
                    if code != 0:
                        return {"etat": "echec", "pr": None, "raison": err or "gh pr list a échoué"}
                    bonnes = [x for x in _du_depot(json.loads(sortie or "[]")) if _titre_porte(x.get("title"), ident)
                              and (not lot or lot in _lots_du_titre(x.get("title")))]
                    if bonnes:
                        pr, depot = int(max(bonnes, key=lambda x: x.get("createdAt") or "")["number"]), cible
                        visee = ["-R", cible] if cible else []
                        break
            if pr is None:
                if ident and lot:
                    return {"etat": "sans_pr", "pr": None, "raison": "aucune PR trouvée pour %s lot %s (ni branche, ni "
                            "titre « %s · … · lot %s », seul ou parmi d'autres)" % (_nom(ident), lot, _nom(ident), lot)}
                if ident:
                    return {"etat": "sans_pr", "pr": None,
                            "raison": "aucune PR trouvée pour %s (ni branche, ni titre « %s »)" % (_nom(ident), _nom(ident))}
                return {"etat": "sans_pr", "pr": None, "raison": "aucune PR trouvée pour %s" % branche}
        if depot and principal and depot.lower() == principal.lower():
            depot = None  # #775 : le principal déclaré ne se dit pas comme un dépôt secondaire
        suite = {"depot": depot} if depot else {}
        code, sortie, err = _gh(dossier, ["pr", "view", str(pr), "--json", "comments"] + visee)
        if code != 0:
            return dict({"etat": "echec", "pr": pr, "raison": err or "gh pr view a échoué"}, **suite)
        if any(_est_signal(c.get("body"), phrase) for c in json.loads(sortie or "{}").get("comments") or []):
            return dict({"etat": "deja", "pr": pr, "raison": ""}, **suite)
        code, _, err = _gh(dossier, ["pr", "comment", str(pr), "--body", "%s %s" % (signal["texte"], MARQUE_MAESTRO)]
                           + visee)
        if code != 0:
            return dict({"etat": "echec", "pr": pr, "raison": err or "gh pr comment a échoué"}, **suite)
        return dict({"etat": "poste", "pr": pr, "raison": ""}, **suite)
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, AttributeError) as e:
        return dict({"etat": "echec", "pr": pr, "raison": "%s" % (e or type(e).__name__)},
                    **({"depot": depot} if depot else {}))


# Remplaçable en test : un essai ne parle jamais à GitHub.
POSTER_SIGNAL = _poster_signal


# Remplaçable en test : un essai ne parle jamais à origin.
ENLEVER_PRISES = audit._enlever_prises


def _etat_prise(dossier, branche):
    """#750 : l'état de la prise d'une ligne (`qui:` et `branche:`) : {"etat": "vivante"|"fusionnee"|"morte"|"inconnue",
    "raison"}. PR ouverte : vivante ; PR fusionnée : fusionnee (la ligne se coche) ; PR toutes fermées sans fusion :
    morte ; sans PR, la branche (dossier, puis origin) dit le reste. Au moindre doute (GitHub ou origin injoignable,
    réponse illisible) : inconnue, et la prise est gardée. Ne lève jamais."""
    try:
        prs = []
        for cible in _cibles(dossier):  # #775 : `-R` du principal déclaré, même sans git
            code, sortie, err = _gh(dossier, ["pr", "list", "--head", branche, "--state", "all", "--json",
                                              "number,state,mergedAt", "--limit", "20"] + (["-R", cible] if cible else []))
            if code != 0:
                return {"etat": "inconnue", "raison": "GitHub injoignable ou refus de gh (%s) : prise gardée"
                        % (err or "gh pr list a échoué")}
            prs += json.loads(sortie or "[]")
        for pr in prs:
            if pr.get("state") == "OPEN":
                return {"etat": "vivante", "raison": "PR %s ouverte" % pr.get("number")}
        for pr in prs:
            if pr.get("state") == "MERGED" or pr.get("mergedAt"):
                return {"etat": "fusionnee", "raison": "PR %s fusionnée : coche la ligne (done)" % pr.get("number")}
        if prs:
            return {"etat": "morte", "raison": "PR %s fermée sans fusion" % prs[0].get("number")}
        r = subprocess.run(["git", "-C", dossier, "rev-parse", "--verify", "--quiet", "refs/heads/%s" % branche],
                           capture_output=True, text=True, timeout=SIGNAL_TEMPS_MAX)
        if r.returncode == 0:
            return {"etat": "vivante", "raison": "branche %s présente dans le dossier, sans PR" % branche}
        r = subprocess.run(["git", "-C", dossier, "ls-remote", "--exit-code", "--heads", "origin", branche],
                           capture_output=True, text=True, timeout=SIGNAL_TEMPS_MAX)
        if r.returncode == 0:
            return {"etat": "vivante", "raison": "branche %s sur origin, sans PR" % branche}
        if r.returncode == 2:
            return {"etat": "morte", "raison": "ni PR ni branche %s" % branche}
        return {"etat": "inconnue", "raison": "origin injoignable : prise gardée"}
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, AttributeError) as e:
        return {"etat": "inconnue", "raison": "état de la prise illisible (%s) : prise gardée" % (e or type(e).__name__)}


# Remplaçable en test : un essai ne parle jamais à GitHub.
ETAT_PRISE = _etat_prise


# La fiche d'une task (#790) : son écriture vit dans audit, qui ouvre des lignes lui aussi (RM-412, lot A).
DOSSIER_FICHES = audit.DOSSIER_FICHES
chemin_fiche, lire_fiche, texte_fiche = audit.chemin_fiche, audit.lire_fiche, audit.texte_fiche


class _Tenue(audit._Preparation):
    """La préparation de l'audit, avec les opérations du quotidien et leurs règles (#125, #158)."""

    def __init__(self, ctx, maintenant=None):
        super().__init__(ctx, {})
        self.maintenant = maintenant
        self.dossier_projet = ctx.get("dossier")
        self.dossier_roadmap = os.path.dirname(ctx["roadmap"])
        self.journal = journal_de_bilan(ctx["dossier"], os.path.dirname(ctx["roadmap"]))
        self.cles_valeurs = ctx.get("cles_valeurs") or {}
        self.axes = ctx.get("axes") or []
        self.sections = ctx.get("sections") or []
        self.notes = []
        self.avertissements = []  # RM-551 : ce qui n'a pas pu se vérifier sans bloquer, dit dans la sortie
        self.signaux = []  # #588 : les signaux de clôture à poster sur les PR après l'écriture
        self.conclusions = []  # #779 : la conclusion très simple de chaque clôture, que Maestro dit
        self.tenue = {"ajoutees": [], "completees": [], "redatees": [], "cochees": [], "abandonnees": [],
                      "en_pause": [], "suites": [], "prises_levees": []}
        # Le compte rendu (#232) : une entrée par tâche ajoutée, une par changement d'une tâche ; les
        # clôtures partielles (#245) en une ligne chacune, sous son titre.
        self.compte = {"ajoutees": [], "mises_a_jour": [], "t_attendent": [], "suites": self.tenue["suites"]}
        self.me = ctx.get("me") or []
        self.closes = {c["id"]: c["libelle"] for c in ctx.get("closes") or []}
        self.blanc_apres = set()  # ancres d'une section vide : une ligne vide après les tâches posées
        self.section_de = {t["ligne"]: t["section"] for t in im.lire_checklist(self.texte_o)[0]}
        # #288 : les mères qui reçoivent une fille dans ce lot (leur numéro ou leur clé), et celles qui en avaient.
        self.meres_du_lot = []
        self.meres_avant = {t["parent"] for t in ctx["taches"] if t.get("parent")}
        # #538 : ce que `un_sujet` verse d'office, pour que le compte rendu le dise : par numéro de tâche
        # complétée, par clé d'ajout rangé sous une mère.
        self.versees_maj, self.versees_sous = {}, {}
        # #598 : ce que le lot nomme ou range (filles ajoutées, nommées ou rangées) et les mères qu'il nomme, pour
        # `controler_noms`.
        self.filles_nommees, self.meres_nommees = [], []
        self.verifs = {}  # #634 : numéro de ligne de ROADMAP-fait.md -> date de vérification
        self.fiches = self.fiches_audit  # #774 : un lot coché ; #790 : le résumé d'une task, posé par `poser_resume`

    def fiche_de(self, ref):
        """(chemin, texte ou None) d'une `fiche:` : celle que ce lot d'opérations a déjà préparée, sinon le disque, dans
        le dossier du projet puis dans celui de la roadmap ; absente, sa place dans le dossier du projet."""
        for base in (self.dossier_projet, self.dossier_roadmap):
            chemin = os.path.join(base, ref)
            for connu, texte in self.fiches.items():
                if os.path.realpath(connu) == os.path.realpath(chemin):
                    return connu, texte
            if os.path.isfile(chemin):
                return chemin, audit._lire_fichier(chemin)
        return os.path.join(self.dossier_projet, ref), None

    def poser_lots(self, t, op, quoi):
        """RM-412, lot H : `lots` ([{name, done_when}]) s'écrit dans la section « Lots » de la fiche de la task (sa
        `fiche:`, sinon `fiches/<id>.md`), à la suite des lots déjà là, avec `fiche:` et `lots:<cochés>/<total>`."""
        entrees = op.get("lots")
        if entrees is None:
            return
        if not isinstance(entrees, list) or not entrees:
            raise Erreur("%s : lots est une liste de {\"name\", \"done_when\"}, un par lot" % quoi)
        if "lots" in (op.get("fields") or {}):
            raise Erreur("%s : lots: se compte tout seul quand l'opération porte lots ; ôte-le de fields" % quoi)
        dits = []
        for e in entrees:
            if not isinstance(e, dict) or set(e) - {"name", "done_when"}:
                raise Erreur("%s : un lot est {\"name\": …, \"done_when\": …}, pas %r" % (quoi, e))
            for cle in ("name", "done_when"):
                if not isinstance(e.get(cle), str) or not audit._propre(e[cle]):
                    raise Erreur("%s : un lot sans %s : son nom et son « fini quand » sont exigés" % (quoi, cle))
            dits.append([re.sub(r"\s*—\s*", " - ", audit._propre(e[cle])) for cle in ("name", "done_when")])
        ref = audit._propre(t.get("fiche"))
        if not ref:
            ref = os.path.relpath(chemin_fiche(self.dossier_roadmap, t.id), self.dossier_projet)
            if ref.startswith(".."):  # une roadmap hors du dossier du projet : le panneau lit aussi depuis elle
                ref = "%s/%s.md" % (DOSSIER_FICHES, t.id)
            ref = ref.replace(os.sep, "/")
        if "://" in ref or os.path.isabs(ref) or ".." in ref.split("/") or not ref.lower().endswith((".md", ".markdown")):
            raise Erreur("%s : la fiche %s ne peut pas recevoir de lots (un fichier Markdown du projet)" % (quoi, ref))
        chemin, texte = self.fiche_de(ref)
        if os.path.realpath(chemin) == os.path.realpath(chemin_fiche(self.dossier_roadmap, t.id)) \
                and not lire_fiche(texte)["resume"]:
            raise Erreur("%s : ses lots vont dans %s, qui n'a pas de résumé : ajoute resume à l'opération, deux ou trois "
                         "phrases simples (#790)" % (quoi, ref))
        depart = max([ord(x) - 64 for x in audit._lettres_prises(texte)] or [0])
        if depart + len(dits) > 26:
            raise Erreur("%s : plus de 26 lots" % quoi)
        lignes = ["- [ ] %s · %s — fini quand : %s" % (chr(65 + depart + n), nom, fini) for n, (nom, fini) in enumerate(dits)]
        nouveau = audit._inserer_lots(texte, audit._propre(t.get("nom")) or titre_court(t.libelle), lignes)
        tous = lots_de_fiche(nouveau)["lots"]
        if len(tous) < len(dits):
            raise Erreur("%s : ses lots ne se relisent pas dans %s" % (quoi, ref))
        self.fiches[chemin] = nouveau
        t.set("fiche", ref)
        t.set("lots", "%d/%d" % (sum(1 for x in tous if x["coche"]), len(tous)))

    def refuser_lots_caches(self, t, quoi, avant=""):
        """RM-412, lot H : un libellé qui énumère les lots de sa task sans que la fiche les porte est refusé : le panneau
        ne lit que la fiche. `avant` : le libellé d'origine ; une ligne déjà dans ce cas se met à jour quand même."""
        lettres = audit.lots_enumeres(t.libelle)
        if not lettres or lettres == audit.lots_enumeres(avant):
            return
        ref = audit._propre(t.get("fiche"))
        if audit.lots_montres({"fiche": ref, "lots": t.get("lots")}, self.fiche_de(ref)[1] if ref else None):
            return
        raise Erreur("%s : le libellé énumère les lots %s et %s, que personne ne verrait : le panneau les lit dans la "
                     "fiche. Garde au libellé la mission entière et donne les lots à add ou update : \"lots\": "
                     "[{\"name\": \"<le lot>\", \"done_when\": \"<fini quand>\"}, …] ; l'outil écrit la section « Lots », "
                     "fiche: et lots:. Le lot d'une autre task se cite avec son numéro : « le lot A de %s »"
                     % (quoi, ", ".join(lettres[:-1]), lettres[-1], _nom("12")))

    # -- règles

    def champ_propose(self, k, v, quoi, interdits=audit.CHAMPS_INTERDITS):
        val = super().champ_propose(k, v, quoi, interdits)
        admises = self.cles_valeurs.get(k)
        if admises:
            hors = [x.strip() for x in val.split(",") if x.strip() not in admises]
            if hors:
                raise Erreur("%s : %s:%s hors des valeurs admises (%s)" % (quoi, k, hors[0], ", ".join(admises)))
        return val

    def enfants_ouverts(self, t):
        return [e for e in self.ouvertes() if e is not t and _sans_parent(e) == t.id]

    def poser_apres(self, t, refs, quoi):
        """`après:` entre deux sœurs, ou entre deux tâches sans parent (#125)."""
        nums = []
        for ref in _refs(refs, quoi):
            cible = self.tache(ref, quoi)
            if cible is t:
                raise Erreur("%s : %s ne peut pas venir après elle-même" % (quoi, _nom(t.id)))
            if _sans_parent(cible) != _sans_parent(t):
                raise Erreur("%s : après:%s relierait une task d'un thème à une tâche d'un autre "
                             "(après: relie deux tasks d'un même thème, ou deux tâches hors thème)" % (quoi, cible.id))
            if cible.id not in nums:
                nums.append(cible.id)
        t.set("après", ",".join(nums) or "-")

    def refuser_sans_envoi(self, t, quoi):
        """#242 : ni clôture ni clôture partielle tant qu'une communication de la tâche n'est pas partie."""
        attente = envois_en_attente(t.get("livrable"), list(dict.fromkeys([self.r.get("dossier") or self.rdir, self.rdir])))
        if attente:
            raise Erreur("%s : %s pas encore parti (%s) : envoie-le d'abord (l'envoi se demande à la personne), puis "
                         "écris en tête du fichier « Statut : envoyé le AAAA-MM-JJ (par où) », la preuve d'envoi"
                         % (quoi, "livrable" if len(attente) == 1 else "livrables", ", ".join(attente)))

    def libre(self, t, quoi, fermer=False):
        """#750 : une ligne prise (`qui:` et `branche:`) ne se touche pas tant que sa prise vit ; morte (PR fermée sans
        fusion, ou ni PR ni branche), elle perd `qui:`, `branche:` et `lieu:` et l'opération passe. `fermer` : la ligne
        va se clore, `qui:` n'est pas remis."""
        if not (t.get("qui") and t.get("branche")):
            return
        branche = t.get("branche")
        e = ETAT_PRISE(self.dossier_projet, branche)
        if not isinstance(e, dict) or "etat" not in e:
            e = {"etat": "inconnue", "raison": "état de la prise illisible : prise gardée"}
        raison = e.get("raison") or e["etat"]
        if e["etat"] != "morte":
            raise Erreur("%s : %s est prise par une session (qui:%s) : on n'y touche pas (%s) ; seuls passent son "
                         "ordre (update, fields.après et rien d'autre), un premier résumé (update, resume) et sa date (reschedule)"
                         % (quoi, _nom(t.id), t.get("qui"), raison))
        t.champs = [(k, v) for k, v in t.champs if k not in ("qui", "branche", "lieu")]
        t.touche = True
        if not fermer and "qui" in self.requis and self.me:
            t.set("qui", self.me[0])
        self.tenue["prises_levees"].append({"id": t.id, "branche": branche, "raison": raison})
        self.changer(t, "prise morte levée (%s) : qui:, branche: et lieu: retirés" % raison)

    def changer(self, t, change, d_office=False):
        self.compte["mises_a_jour"].append(dict({"id": t.id, "libelle": _court(t.libelle), "change": change},
                                                **({"d_office": True} if d_office else {})))

    # -- opérations

    def ajouter(self, op):
        libelle = audit._propre(op.get("label"))
        quoi = "ajout « %s »" % libelle[:40]
        if not libelle:
            raise Erreur("ajout : libellé vide")
        brut = dict(op.get("fields") or {})
        apres = brut.pop("après", None)
        qui = brut.pop("qui", None)
        champs = {k: self.champ_propose(k, v, quoi, INTERDITS_AJOUT) for k, v in brut.items()}
        champs.setdefault("ouvert", self.jour)
        self.poser_qui(champs, qui, quoi)
        p = op.get("parent")
        mere = None
        if p not in (None, "", "-"):
            p = str(p)
            if p in self.ids_fait:
                raise Erreur("%s : le thème %s est clos ; rouvre-le d'abord (une question)" % (quoi, _nom(p)))
            mere = self.tache(p, quoi)
            self.deux_niveaux(mere, quoi)
            champs["parent"] = mere.id
            if _ref(p) not in [r for r, _ in self.meres_du_lot]:
                self.meres_du_lot.append((_ref(p), mere))
            for k in self.heritage:
                if k not in champs and mere.get(k):
                    champs[k] = mere.get(k)
        elif "parent" in self.requis:
            champs["parent"] = "-"
        axe = audit._propre(op.get("axis")) or (mere.axe if mere else "")
        # Un enfant n'a pas d'axe à lui (#190) : il prend celui de son parent, sauf axes libres (RM-833).
        if not self.axes_libres and mere is not None and axe != mere.axe:
            raise Erreur("%s : axe « %s » différent de celui du thème %s (« %s ») : une task prend l'axe de son thème, omets axis"
                         % (quoi, axe, _nom(mere.id), mere.axe))
        if not im.AXE.match(axe) or (self.axes and axe not in self.axes):
            raise Erreur("%s : axe « %s » inconnu (axes : %s)" % (quoi, axe, ", ".join(self.axes) or "minuscules, chiffres, tirets"))
        self.completer(champs, mere, quoi)
        champs["id"] = self.numero(op.get("key"))
        t = audit._Tache(id=champs["id"], libelle=_aparte(libelle, op.get("note")), axe=axe,
                         champs=audit._ordonnes(champs))
        self.cles[op["key"]] = t
        if mere is not None:
            self.filles_nommees.append(t)
        if apres is not None:
            self.poser_apres(t, apres, quoi)
        self.placer(t, mere, op.get("section"), quoi)
        self.poser_resume(t, op, quoi, exige=True)
        self.poser_lots(t, op, quoi)
        self.refuser_lots_caches(t, quoi)
        self.bilan["enfants"] += 1
        self.tenue["ajoutees"].append(t.id)
        ajoutee = {"id": t.id, "libelle": _court(libelle), "parent": mere.id if mere else None, "due": t.get("due")}
        if op.get("key") in self.versees_sous:
            ajoutee["d_office"] = self.versees_sous[op["key"]]
        self.compte["ajoutees"].append(ajoutee)

    def placer(self, t, mere, section, quoi):
        """Un enfant sous son parent, après ses autres enfants ; une autre tâche au bout de sa section."""
        if mere is not None and mere.ligne is None:
            liste = next(l for l in self.apres_ligne.values() if mere in l)
            i = liste.index(mere) + 1
            while i < len(liste) and _sans_parent(liste[i]) == mere.id:
                i += 1
            liste.insert(i, t)
            return
        if mere is not None:
            ancre = max([e.ligne for e in self.taches.values() if _sans_parent(e) == mere.id and e.ligne]
                        + [mere.ligne])
            self.apres_ligne.setdefault(ancre, []).append(t)
            return
        if not section:
            section = "Prochain" if "Prochain" in self.sections else (self.sections or [""])[0]
        if section not in self.sections:
            raise Erreur("%s : section « %s » inconnue (sections : %s)" % (quoi, section, ", ".join(self.sections)))
        lignes = [n for n, s in self.section_de.items() if s == section]
        if lignes:
            ancre = max(lignes)
        else:
            ancre = next(n for n, l in enumerate(self.lignes, 1) if l.strip() == "## " + section)
            if ancre < len(self.lignes) and self.lignes[ancre].strip() == "":
                ancre += 1
            self.blanc_apres.add(ancre)
        self.apres_ligne.setdefault(ancre, []).append(t)

    def completer_tache(self, op):
        t = self.tache(op.get("id"), "complément")
        quoi = "complément de %s" % _nom(t.id)
        # RM-412, lot B : l'ordre seul se change sur une ligne prise, comme sa date (`redater`) : sa prise reste.
        # Lot C : un premier résumé aussi, que `check.mjs` exige d'une ligne prise ; il n'écrit que sa fiche.
        cles = set(op) - {"op", "id"}
        ordre_seul = cles == {"fields"} and set(op.get("fields") or {}) == {"après"}
        premier_resume = "resume" in cles <= {"resume", "notes"} and not audit.resume_ecrit(self.rdir, t.id)
        if not (ordre_seul or premier_resume):
            self.libre(t, quoi)
        self.poser_resume(t, op, quoi, exige=False)
        libelle_avant = t.libelle
        if "append" in op:
            # #320 : une action versée dans la tâche, après « ; ».
            ajout = audit._propre(op.get("append"))
            if not ajout:
                raise Erreur("%s : append vide" % quoi)
            t.libelle = "%s ; %s" % (t.libelle.rstrip(" ;"), ajout)
            t.touche = True
        brut = dict(op.get("fields") or {})
        apres = brut.pop("après", None)
        parent = brut.pop("parent", None)
        for k, v in brut.items():
            if v is None:
                # `null` retire une clé facultative (une `prio:`, un `attend:` levé).
                if k in self.requis or k in INTERDITS_COMPLETER:
                    raise Erreur("%s : %s est un champ exigé ou réservé, il ne se retire pas" % (quoi, k))
                t.champs = [(c, x) for c, x in t.champs if c != k]
                t.touche = True
                continue
            t.set(k, self.champ_propose(k, v, quoi, INTERDITS_COMPLETER))
        if parent is not None:
            p = _ref(parent)
            if p in ("", "-"):
                t.set("parent", "-")
            else:
                mere = self.tache(p, quoi)
                self.deux_niveaux(mere, quoi)
                if self.enfants_ouverts(t):
                    raise Erreur("%s : %s est un thème, elle ne se range pas sous un autre (deux niveaux au plus)" % (quoi, _nom(t.id)))
                t.set("parent", mere.id)
                # Rattachée, elle prend l'axe de son parent (#190), sauf axes libres (RM-833).
                if not self.axes_libres:
                    t.axe = mere.axe
        if apres is not None:
            self.poser_apres(t, apres, quoi)
        self.poser_lots(t, op, quoi)
        self.refuser_lots_caches(t, quoi, libelle_avant)
        # #598 : un nom posé ou une mère changée se contrôle ; une mère qui change de nom contrôle ses filles.
        if "nom" in brut or parent is not None:
            self.filles_nommees.append(t)
        if "nom" in brut:
            self.meres_nommees.append(t)
        self.tenue["completees"].append(t.id)
        # #275 : les noms des clés, jamais leurs valeurs brutes (un src: de trois lignes dans le compte rendu).
        dit = (["libellé"] if "append" in op else []) + (["résumé"] if "resume" in op else []) + (["lots"] if op.get("lots") else []) + [
            "%s retiré" % k if v is None else k for k, v in (op.get("fields") or {}).items()]
        if t.id in self.versees_maj:
            self.changer(t, "complétée d'office (%s)" % self.versees_maj[t.id], d_office=True)
        else:
            self.changer(t, "complétée : %s" % ", ".join(dit))

    def dire_etat(self, op):
        t = self.tache(op.get("id"), "phrase d'état")
        self.poser_etat(t, op.get("text"), "phrase d'état de %s" % _nom(t.id))
        self.changer(t, "phrase d'état : « %s »" % audit.lire_etat(t.get("état"), audit.PREFIXE_COURANT)[1])

    def redater(self, op):
        t = self.tache(op.get("id"), "redate")
        t.set("due", _date(op.get("due"), "redate de %s" % _nom(t.id), "due"))
        self.tenue["redatees"].append(t.id)
        self.changer(t, "redatée au %s" % _jj_mm(t.get("due")))

    def moment(self, date):
        """`fait:` porte l'heure de la clôture (#262) quand elle a lieu le jour même ; une date passée
        reste sans heure inventée."""
        if len(date) == 10 and self.maintenant is not None and date == self.maintenant.date().isoformat():
            return "%s %s" % (date, self.maintenant.strftime("%H:%M"))
        return date

    def bilan_de(self, op, quoi, ident):
        """Le bilan entier d'une clôture (#262), contrôlé ; exigé quand le journal est comptable (#460)."""
        b = op.get("bilan")
        compte = self.journal["comptable"] or self.journal["a_compter"]
        if b is None:
            if self.journal["exige"]:
                raise Erreur("%s : ce dossier demande un bilan à chaque clôture : bilan {fait, souci, ressenti (%s), "
                             "cause (%s), corrections, note, fiche (cause %s)%s}" % (
                                 quoi, "|".join(self.journal["ressentis"]), "|".join(self.journal["causes"]),
                                 " ou ".join(CAUSES_A_LECON),
                                 ", type (%s), lieu (%s, sinon celui de la ligne)" % ("|".join(TYPES), "|".join(LIEUX))
                                 if compte else ""))
            return None
        if not isinstance(b, dict):
            raise Erreur("%s : le bilan est un objet {fait, souci, ressenti, cause, corrections, note, fiche}" % quoi)
        inconnues = set(b) - BILAN_CLES
        if inconnues:
            raise Erreur("%s : bilan, clé inconnue %s (admises : %s)" % (quoi, ", ".join(sorted(inconnues)),
                                                                        ", ".join(sorted(BILAN_CLES))))
        r = {k: str(b.get(k) if b.get(k) is not None else "").strip() for k in BILAN_CLES}
        if _plie(r["souci"]).strip(" .!") in SANS_SOUCI:
            r["souci"] = ""
        comptes = [("type", TYPES)] + ([("lieu", LIEUX)] if r["lieu"] else [])
        for k, admises in [("ressenti", self.journal["ressentis"]), ("cause", self.journal["causes"])] + (
                comptes if compte else []):
            if r[k] not in admises:
                raise Erreur("%s : bilan, %s « %s » hors des valeurs admises (%s)" % (quoi, k, r[k], ", ".join(admises)))
        fluide = r["ressenti"] == "fluide"
        if fluide != (r["cause"] == "aucune"):
            raise Erreur("%s : bilan, ressenti « fluide » va avec cause « aucune », et seulement lui" % quoi)
        if fluide and r["souci"]:
            raise Erreur("%s : bilan, le souci « %s » demande sa cause (%s) et un ressenti %s ; sans vrai souci, laisser "
                         "souci vide et le dire dans note" % (
                             quoi, r["souci"], ", ".join(c for c in self.journal["causes"] if c != "aucune"),
                             " ou ".join(x for x in self.journal["ressentis"] if x != "fluide")))
        for k in ("fait", "souci", "manque"):
            if "\n" in r[k] or "\r" in r[k]:
                raise Erreur("%s : bilan, %s tient en une ligne" % (quoi, k))
            if len(r[k]) > CONCLUSION_MAX:
                raise Erreur("%s : bilan, %s fait %d caractères, %d au plus" % (quoi, k, len(r[k]), CONCLUSION_MAX))
        if not r["fait"]:
            raise Erreur("%s : bilan, fait manque (ce qui a été fait, une ligne)" % quoi)
        if not r["souci"] and not fluide:
            raise Erreur("%s : bilan, souci manque : un ressenti %s dit un souci, en une ligne" % (quoi, r["ressenti"]))
        # Les reprises que la session a dites dans ses PR (RM-732) : qui clôt sans les connaître ne les efface pas.
        dites = [e["reprises"] for e in self.traces_de(ident) if isinstance(e.get("reprises"), int)]
        if dites and (r["corrections"] == "" or r["corrections"].isdigit()):
            r["corrections"] = str(max(int(r["corrections"] or 0), sum(dites)))
        if not r["corrections"].isdigit():
            raise Erreur("%s : bilan, corrections est un nombre entier, 0 ou plus" % quoi)
        if not r["note"]:
            raise Erreur("%s : bilan, note manque (une phrase)" % quoi)
        if r["fiche"]:
            r["fiche"] = self.lecon_de(r["fiche"], quoi)
        elif r["cause"] in CAUSES_A_LECON:
            raise Erreur("%s : bilan, la leçon de cet outil se range : fiche: <chemin>, ou « %s »" % (quoi, RIEN_A_RANGER))
        else:
            del r["fiche"]
        if not compte:
            for k in BILAN_COMPTE:
                r.pop(k)
        return r

    def lecon_de(self, fiche, quoi):
        """`fiche` du bilan (RM-732) : « rien à ranger », ou un fichier du dossier du projet (chemin relatif, suivi
        au plus d'une ancre « #… » ou d'un titre de section, F410)."""
        if "\n" in fiche or "\r" in fiche:
            raise Erreur("%s : bilan, fiche tient en une ligne" % quoi)
        if audit._sans_accents(fiche).lower().strip(" .«»") == audit._sans_accents(RIEN_A_RANGER):
            return RIEN_A_RANGER
        racine = os.path.realpath(self.dossier_projet)
        nom = fiche if os.path.isfile(os.path.join(racine, fiche)) else SUITE_DU_CHEMIN.split(fiche, 1)[0]
        chemin = os.path.realpath(os.path.join(racine, nom))
        if os.path.isabs(nom) or not chemin.startswith(racine + os.sep):
            raise Erreur("%s : bilan, fiche « %s » hors du dossier du projet : un chemin relatif, ou « %s »"
                         % (quoi, fiche, RIEN_A_RANGER))
        if not os.path.isfile(chemin):
            raise Erreur("%s : bilan, fiche « %s » : fichier absent du disque (un chemin du projet, ou « %s »)"
                         % (quoi, fiche, RIEN_A_RANGER))
        return fiche

    def fermer_tache(self, t, date, suffixe, souci, raison="", bilan=None, annulee=False, extra=()):
        """`raison` (un abandon) va dans le libellé, après « ; » et avant le suffixe (#285), comme la reprise
        à la main d'Adbricks Cowork ; une note déjà portée par la ligne reste où elle était."""
        t.retiree = True
        fait = self.moment(date)
        champs = [(k, v) for k, v in t.champs if k not in ("fait", "attend", "annulée", "état")] + [("fait", fait)]
        if annulee:  # #624 : la marque d'une annulée, juste après fait:
            champs.append(("annulée", "oui"))
        champs += list(extra)  # #634 : `vérifié:non` et `essai:`, juste après fait:
        libelle = "%s ; %s" % (t.libelle, raison) if raison else t.libelle
        self.vers_fait.append(im.rendre_ligne(True, libelle + suffixe, t.axe,
                                              audit.ecrire_champs(champs, t.origine_neuve or t.id_prefixe), t.note))
        rang = dict(bilan) if bilan else {"fait": t.libelle, "souci": souci}
        rang.update(date=fait[:10], id=audit.valeur_id(t.id, audit.PREFIXE_COURANT) if t.origine_neuve or t.id_prefixe else t.id)
        if (self.journal["comptable"] or rang.get("type")) and not rang.get("lieu"):
            rang["lieu"] = "cloud" if dict(t.champs).get("lieu") == "cloud" else "mac"
        rang.update(self.cout_de(t))
        self.bilans.append(rang)
        self.bilan["fermetures"] += 1

    def traces_de(self, ident):
        """Les traces de PR relevées d'une task au registre des findings (#558) ; vide s'il est absent ou illisible."""
        try:
            registre = json.loads(audit._lire_fichier(os.path.join(self.dossier_roadmap, REGISTRE_FINDINGS)) or "[]")
            return [e for e in registre if isinstance(e, dict) and "n" not in e and isinstance(e.get("pr"), int)
                    and str(e.get("de")) == ident]
        except (ValueError, TypeError):
            return []

    def cout_de(self, t):
        """Les colonnes tokens et sonnet d'une tâche à `branche:` (#327) ; aucune erreur ne bloque la clôture.
        RM-880 : de la mesure du journal (RM-732, toutes les sessions de la task) et de celle de la branche écrite
        dans la ligne (les transcriptions d'ici), la plus grande gagne : la branche seule manque les autres branches
        de la task, le journal peut être en retard ou ne pas rattacher une session."""
        branche = dict(t.champs).get("branche")
        if not branche:
            return {}
        mesurees = []
        for mesure in (lambda: mesures.cout_task(self.dossier_roadmap, t.id), lambda: self.cout_de_branche(t, branche)):
            try:
                mesurees.append(mesure())
            except Exception:
                pass
        return max(filter(None, mesurees), key=lambda c: float(c["tokens"]), default={})

    def cout_de_branche(self, t, branche):
        depuis = None
        try:
            depuis = datetime.datetime.strptime(dict(t.champs).get("ouvert", ""), "%Y-%m-%d").timestamp()
        except ValueError:
            pass
        c = cout.cout_branche(branche, depuis=depuis, projet=self.dossier_projet)
        if not c:
            return {}
        return {"tokens": "%.1f" % ((c["relus"] + c["ecrits"]) / 1e6), "sonnet": str(round(c["sonnet"]))}

    def rendre_bilans(self, chemin):
        """Les bilans au bout du journal, rangés par ses colonnes (#262) ; un journal absent ne se crée pas."""
        texte = audit._lire_fichier(chemin)
        if not self.bilans or texte is None:
            return texte
        entete = next(csv.reader(io.StringIO(texte)), None) or list(BILAN_COLS)
        rangs = self.bilans
        neuves = [c for c in (*BILAN_COLS, *BILAN_COMPTE, "fiche") if c not in entete and any(r.get(c) for r in rangs)]
        if neuves:
            entete = entete + neuves
            premiere, _, reste = texte.partition("\n")
            ligne = io.StringIO()
            csv.writer(ligne, lineterminator="").writerow(entete)
            texte = ligne.getvalue() + ("\n" + reste if _ else "")
        sortie = io.StringIO()
        csv.writer(sortie, lineterminator="\n").writerows([[r.get(c, "") for c in entete] for r in rangs])
        return texte + ("" if texte.endswith("\n") or not texte else "\n") + sortie.getvalue()

    def refuser_sans_releve(self, t, quoi, preuve):
        """RM-880 : une task dont une PR est relevée ne se clôt pas tant qu'une autre, que la preuve, `livré:` ou une
        trace ouverte dit la sienne, ne l'est pas, où qu'elle ait tourné ; sans réseau.
        #558 : une ligne à PR cloud (`lieu:cloud` et `branche:`) ne se clôt qu'une fois sa PR relevée au registre
        des findings, fusionnée ou fermée : la trace `{"pr", "de", "etat"}` qu'y laisse `findings.py relever --pr`
        (skill maestro), zéro finding compris. Sans elle, les findings de la session se perdent (#549, PR 147).
        RM-551 : de même pour une ligne sans `branche:` qu'une PR rattache par son titre (`CHERCHER_PR`) ; GitHub en
        panne, la clôture passe et la sortie le dit."""
        cloud = t.get("lieu") == "cloud" and bool(t.get("branche"))
        chemin = os.path.join(self.dossier_roadmap, REGISTRE_FINDINGS)
        illisible = False
        try:
            registre = json.loads(audit._lire_fichier(chemin) or "[]")
            traces = [e for e in registre if isinstance(e, dict) and "n" not in e and isinstance(e.get("pr"), int)
                      and str(e.get("de")) == t.id]
        except (ValueError, TypeError):
            traces, illisible = [], True
        if any(e.get("etat") in PR_FINIE for e in traces):
            self.refuser_pr_en_trop(t, quoi, preuve, registre, traces)
            return
        if not cloud and t.get("branche"):
            return
        du_titre = None
        if not cloud:
            if not self.dossier_projet:
                return
            prises = tuple(x.get("branche") for x in self.ouvertes() if x.get("branche"))
            trouvee = CHERCHER_PR(self.dossier_projet, t.id, self.maintenant or datetime.datetime.now(), prises)
            if trouvee.get("panne"):
                self.avertissements.append("PR de %s illisibles sur GitHub (%s), findings pas vérifiés"
                                           % (_nom(t.id), trouvee["panne"]))
            du_titre = trouvee.get("pr")
            if not du_titre:
                return
        if illisible:
            raise Erreur("%s : %s est illisible, rien ne dit que la PR de cette ligne cloud a été relevée : "
                         "répare-le d'abord" % (quoi, chemin))
        dite = re.search(r"\bPR\s*(?:n°\s*)?#?(\d+)", preuve or "")
        # RM-443 : la trace d'une PR d'un autre dépôt donne sa clé `owner/repo#N`.
        derniere = "%s#%s" % (traces[-1]["depot"], traces[-1]["pr"]) if traces and traces[-1].get("depot") \
            else traces[-1]["pr"] if traces else None
        numero = str(du_titre or derniere or (dite.group(1) if dite else "<n>"))
        commande = self.commande_releve(numero)
        ou = "" if numero != "<n>" else " (son numéro : gh pr list --head %s --state all)" % t.get("branche")
        if traces:
            raise Erreur("%s : la PR %s de cette ligne cloud a été relevée avant sa fusion, un compte rendu a pu "
                         "suivre : relance `%s` maintenant qu'elle est fusionnée, puis refais la clôture"
                         % (quoi, numero, commande))
        raise Erreur("%s : la PR de cette ligne cloud n'a pas été relevée, ses findings se perdraient (#558) : lance "
                     "`%s`%s, committe le registre, puis refais la clôture ; zéro finding trouvé vaut relevé"
                     % (quoi, commande, ou))

    def commande_releve(self, numero):
        return "python3 %s relever %s --pr %s" % (
            os.path.normpath(os.path.join(ICI, "..", "..", "maestro", "scripts", "findings.py")),
            self.dossier_projet, numero)

    def prs_dites(self, t, preuve):
        """{numéro: « owner/repo » d'un dépôt suivi, ou None} des PR que `livré:` et la preuve disent de la task."""
        prs = {int(n): None for n in re.findall(r"#(\d+)", t.get("livré") or "")}
        projet = self.dossier_projet
        for m in _PR_LISTE.finditer(preuve or ""):
            numeros = re.findall(r"\d+", m.group(0))
            depot = _depot_nomme(projet, "PR %s%s" % (numeros[-1], preuve[m.end():])) if projet else None
            for n in numeros:
                prs.setdefault(int(n), depot)
        cites = _PR_DEPOT.findall(preuve or "")
        if projet and cites:
            # #775 : « owner/repo#N » d'un dépôt étranger au projet ne compte pas.
            admis = {x.lower(): x for x in _depots_suivis(projet)}
            admis[(_depot_principal(projet) or _depot_origin(projet) or "").lower()] = None
            for depot, n in cites:
                if depot.lower() in admis:
                    prs.setdefault(int(n), admis[depot.lower()])
        return prs

    def refuser_pr_en_trop(self, t, quoi, preuve, registre, traces):
        """RM-880 (F390) : chaque PR connue de la task est relevée finie. Relevée sous une autre task, elle compte : la
        relever de nouveau la lui prendrait."""
        finies = {e["pr"] for e in registre if isinstance(e, dict) and "n" not in e and e.get("etat") in PR_FINIE
                  and isinstance(e.get("pr"), int)}
        attendues = self.prs_dites(t, preuve)
        ouvertes = {e["pr"]: e.get("depot") for e in traces if e.get("etat") not in PR_FINIE}
        attendues.update(ouvertes)
        manques = []
        for n, depot in sorted(attendues.items()):
            if n in finies:
                continue
            etat = "a été relevée avant sa fusion" if n in ouvertes else "n'a pas été relevée"
            manques.append("la PR %d %s : lance `%s`" % (
                n, etat, self.commande_releve("%s#%d" % (depot, n) if depot else n)))
        if manques:
            raise Erreur("%s : cette task a une PR relevée mais pas toutes, des findings se perdraient (#558) : %s ; "
                         "committe le registre, puis refais la clôture (une PR qui n'est pas de cette task se retire "
                         "de la preuve)" % (quoi, " ; ".join(manques)))

    def noter_signal(self, t, op, date, preuve):
        """#588 : la clôture de cette ligne (elle seule, pas sa mère close avec son dernier enfant) laisse un signal à
        poster sur sa PR. #776 : toujours, et jamais en silence. La PR est la plus récente du registre des findings
        et de la preuve (« PR 147 », « PR owner/repo#147 », « owner/repo#147 »,
        le dépôt nommé suivant le signal s'il n'est pas le principal), sinon elle est `None` : `_poster_signal` la
        cherche par la branche, puis par le titre « #N »."""
        cloud = t.get("lieu") == "cloud"
        branche = t.get("branche") or ""
        traces = self.traces_de(t.id)
        dite, depot_dit = _pr_de_preuve(preuve)
        principal, ignore = None, None
        if depot_dit:
            # #775 : un « owner/repo#N » ne vaut que pour le dépôt principal (`depot`, sinon l'adresse d'origin) ou un
            # dépôt de `depots` ; tout autre dépôt est ignoré avec son numéro, et la sortie le dit.
            d = self.dossier_projet
            principal = (_depot_principal(d) or _depot_origin(d)) if d else None
            admis = [x.lower() for x in ([principal] if principal else []) + (_depots_suivis(d) if d else [])]
            if depot_dit.lower() not in admis:
                ignore, dite, depot_dit = "%s#%s" % (depot_dit, dite), None, None
        nomme = (depot_dit or _depot_nomme(self.dossier_projet, preuve)) if dite and self.dossier_projet else depot_dit
        if nomme and not principal and self.dossier_projet:
            principal = _depot_principal(self.dossier_projet)
        ailleurs = bool(nomme) and not (principal and nomme.lower() == principal.lower())
        # #776 : la PR la plus récente de la tâche. Une preuve qui nomme un dépôt suivi l'emporte (le registre ne dit
        # pas le dépôt de ses PR) ; sinon le plus grand numéro du registre et de la preuve (cas #740 : trace 1004 au
        # registre, la session attendait sur la 1005 que nommait la preuve).
        pr = dite if ailleurs else max([e["pr"] for e in traces if not e.get("depot")] + ([dite] if dite else []), default=None)
        version = audit._propre(op.get("version")) or (re.search(r"\b\d+\.\d+\.\d+\b", preuve or "") or [None])[0]
        texte = "%s le %s, %s" % (SIGNAL_PHRASE, str(date)[:10], "version %s" % version if version else "sans version")
        signal = {"id": t.id, "pr": pr, "branche": branche, "texte": texte, "cloud": cloud}
        if pr is None and not branche:
            signal["titre"] = True  # #776 : la PR se cherche par le titre « #N »
        if ailleurs:
            signal["depot"] = nomme  # #722 : « PR 3 de cowork-plugins » ; #776 : « PR owner/repo#3 »
        if ignore:
            signal["ignore"] = ignore  # #775 : dépôt étranger au projet
        self.signaux.append(signal)

    def noter_conclusion(self, t, op, date):
        """#779 : la conclusion très simple de cette clôture, au format du récap simple (#778). La session de la tâche
        s'archive seule (#669, #769) et se tait souvent après la clôture : sa conclusion vit chez Maestro, qui la dit."""
        signal = self.signaux[-1] if self.signaux and self.signaux[-1].get("id") == t.id else {}
        version = (signal.get("texte") or "").partition("version ")[2] or audit._propre(op.get("version"))
        self.conclusions.append({"id": t.id, "nom": t.get("nom") or _court(t.libelle), "date": str(date)[:10],
                                 "version": version or None, "pr": signal.get("pr"),
                                 "essai": audit._propre(op.get("check")) or None})

    def poser_livre(self, t, op, date, preuve, quoi):
        """#692 : `done` avec `version` sur une ligne tenue (`qui:` et `branche:`, qu'update ne touche pas) ajoute
        `X.Y.Z@AAAA-MM-JJ[#PR]` à son `livré:`, comme `add_delivery` de release.py ; une version déjà notée reste seule.
        Une ligne libre garde son `livré:` tel quel (update le pose)."""
        if not (t.get("qui") and t.get("branche")) or op.get("version") is None:
            return
        version = audit._propre(op.get("version"))
        if not re.fullmatch(r"\d+\.\d+\.\d+", version or ""):
            raise Erreur("%s : version « %s » : X.Y.Z attendu (#692)" % (quoi, op.get("version")))
        livre = t.get("livré") or ""
        if version in [e.split("@")[0] for e in livre.split(",") if e]:
            return
        dite = re.search(r"\bPR\s*(?:n°\s*)?#?(\d+)", preuve or "")
        entree = "%s@%s%s" % (version, str(date)[:10], "#" + dite.group(1) if dite else "")
        t.set("livré", "%s,%s" % (livre, entree) if livre else entree)

    def etiquette_verifiee(self, t, op, quoi):
        """#634 : une tâche publiée (son `livré:` porte une version) se clôt `vérifié:non | essai:<check>` ; sans
        version, aucune étiquette, et un `check` est refusé."""
        livre = t.get("livré") or ""
        publiee = bool(re.search(r"\d+\.\d+\.\d+@", livre))
        brut = str(op.get("check") if op.get("check") is not None else "")
        check = audit._propre(brut)
        if not publiee:
            if check:
                raise Erreur("%s : rien à vérifier : pas de version dans livré: (#634)" % quoi)
            return ()
        if not check:
            raise Erreur("%s : tâche publiée (livré:%s) : check manque, la ligne « À vérifier : où regarder → quoi "
                         "voir » de son compte rendu (#634)" % (quoi, livre))
        if any(c in brut for c in "|`]"):
            raise Erreur("%s : check ne porte ni « | », ni backtick, ni « ] » (#634)" % quoi)
        return (("vérifié", "non"), ("essai", check))

    def verifier(self, op):
        """#634 : `vérifié:non` d'une ligne déjà close devient `vérifié:<date>`, sur place dans ROADMAP-fait.md."""
        i = _ref(op.get("id") or "")
        quoi = "vérification de %s" % _nom(i)
        date = _date_fait(op.get("date"), quoi, "date")[:10]
        if date > self.jour:
            raise Erreur("%s : date dans le futur (%s)" % (quoi, date))
        ligne = next((x for x in im.lire_checklist(self.texte_f or "")[0] if im.champ(x, "id") == i), None)
        if ligne is None:
            raise Erreur("%s : %s n'est pas dans ROADMAP-fait.md (une tâche encore ouverte se clôt d'abord, #634)" % (quoi, _nom(i)))
        etat = im.champ(ligne, "vérifié")
        if etat is None:
            raise Erreur("%s : rien à vérifier : ni publiée ni étiquetée (#634)" % quoi)
        if etat != "non":
            raise Erreur("%s : déjà vérifiée le %s (#634)" % (quoi, etat))
        self.verifs[ligne["ligne"]] = date
        self.compte["mises_a_jour"].append({"id": i, "libelle": _court(ligne["libelle"]),
                                            "change": "vérifiée le %s" % _jj_mm(date)})

    def cocher_lot(self, op):
        """#774 : coche le lot `letter` dans la fiche de la tâche et récrit `lots:<cochés>/<total>` sur sa ligne, dans la
        même écriture. Elle ne clôt jamais la ligne, même au dernier lot : la clôture reste `done` ou `handoff`.
        Pas de `libre` : c'est la session qui tient la ligne qui coche son lot."""
        t = self.tache(op.get("id"), "lot de %s" % _nom(op.get("id")))
        quoi = "lot de %s" % _nom(t.id)
        lettre = op.get("letter")
        if not (isinstance(lettre, str) and re.fullmatch(r"[A-Z]", lettre)):
            raise Erreur("%s : letter est une seule lettre majuscule (A à Z), pas %r" % (quoi, lettre))
        ref = audit._propre(t.get("fiche"))
        if not ref or ref == "…":
            raise Erreur("%s : la ligne n'a pas de fiche: : pose-la d'abord (update), les lots s'écrivent dans la fiche" % quoi)
        chemin = next((c for c in (os.path.join(self.dossier_projet, ref), os.path.join(self.dossier_roadmap, ref))
                       if os.path.isfile(c)), None)
        if chemin is None:
            raise Erreur("%s : fiche introuvable (fiche:%s, cherchée dans le dossier du projet puis dans celui de la roadmap)"
                         % (quoi, ref))
        texte = self.fiches.get(chemin)
        if texte is None:
            texte = audit._lire_fichier(chemin)
        lu = lots_de_fiche(texte)
        if lu is None or not lu["lots"]:
            raise Erreur("%s : la fiche %s n'a pas de section « Lots » (un titre « Lots », puis « - [ ] A · Nom »)" % (quoi, ref))
        lot = next((x for x in lu["lots"] if x["lettre"] == lettre), None)
        if lot is None:
            raise Erreur("%s : le lot %s est absent de la section « Lots » de %s (lots : %s)"
                         % (quoi, lettre, ref, ", ".join(x["lettre"] for x in lu["lots"])))
        if lot["coche"]:
            raise Erreur("%s : le lot %s est déjà coché" % (quoi, lettre))
        lignes = texte.split("\n")
        lignes[lot["ligne"] - 1] = re.sub(r"\[ \]", "[x]", lignes[lot["ligne"] - 1], count=1)
        # RM-412, lot I : le « À toi » que le versement a écrit part avec son lot, le suivant se montre.
        self.fiches[chemin] = audit.sans_a_toi("\n".join(lignes), lettre, seulement=audit.attente_du_lot(lot["nom"])[0])
        faits = sum(1 for x in lu["lots"] if x["coche"]) + 1
        t.set("lots", "%d/%d" % (faits, len(lu["lots"])))
        self.tenue["completees"].append(t.id)
        self.changer(t, "lot %s coché : lots:%d/%d" % (lettre, faits, len(lu["lots"])))
        self.noter_mot_du_lot(t, op, lettre, "%d/%d" % (faits, len(lu["lots"])))

    def noter_mot_du_lot(self, t, op, lettre, compte):
        """#795 : le lot compté laisse son mot, « lot C compté par Maestro le … », à poster sur la PR du lot après
        l'écriture, comme la clôture son signal (#588) : la session du lot l'attend pour finir. La PR : `pr` de
        l'opération, sinon celle de sa `branch` (celle du lot, jamais la `branche:` de la ligne, qui est celle de la
        task), sinon le titre « #N · … · lot C ». Le mot dit aussi la version publiée (`version`) et le compte, comme
        le gardien l'écrivait à la main : « lot C compté par Maestro le …, version X.Y.Z, lots:3/6 »."""
        quoi = "lot de %s" % _nom(t.id)
        pr, branche = op.get("pr"), op.get("branch")
        if pr is not None and (isinstance(pr, bool) or not isinstance(pr, int) or pr < 1):
            raise Erreur("%s : pr est un numéro de PR (un entier positif), pas %r" % (quoi, pr))
        if branche is not None and not (isinstance(branche, str) and branche.strip()):
            raise Erreur("%s : branch est un nom de branche non vide, pas %r" % (quoi, branche))
        version = audit._propre(op.get("version"))
        texte = "%s le %s, %s, lots:%s" % (_phrase_lot(lettre), self.jour,
                                            "version %s" % version if version else "sans version", compte)
        self.signaux.append({"id": t.id, "pr": pr, "branche": (branche or "").strip(), "lot": lettre, "texte": texte,
                             "cloud": t.get("lieu") == "cloud"})

    def rendre_fait(self):
        if not self.verifs:
            return super().rendre_fait()
        origine = self.texte_f
        lignes = origine.split("\n")
        for n, date in self.verifs.items():
            lignes[n - 1] = re.sub(r"vérifié:non(?=[ |\]])", "vérifié:" + date, lignes[n - 1], count=1)
        self.texte_f = "\n".join(lignes)
        try:
            return super().rendre_fait()
        finally:
            self.texte_f = origine

    def cocher(self, op):
        t = self.tache(op.get("id"), "clôture")
        quoi = "clôture de %s" % _nom(t.id)
        date = _date_fait(op.get("date"), quoi, "date")
        preuve = audit._propre(op.get("proof"))
        if not preuve:
            raise Erreur("%s : la preuve manque (ce qui prouve que c'est fait, et où)" % quoi)
        self.refuser_sans_envoi(t, quoi)
        self.refuser_sans_releve(t, quoi, preuve)
        bilan = self.bilan_de(op, quoi, t.id)
        trouve = etape_manquee(bilan, preuve)
        if trouve:
            partie = ("Clos en partie : {\"op\": \"handoff\", \"id\": \"%s\", \"missing\": \"<ce qui manque>\", "
                      "\"delivered\": \"<ce qui est fait>\", \"key\": \"r1\", \"label\": \"Relancer : <ce qui manque>\", "
                      "\"resume\": \"<le reste, en deux phrases simples>\", "
                      "\"date\": ..., \"proof\": ...}" % t.id)
            if trouve[0] == "manque":
                raise Erreur("%s : le bilan dit qu'une étape n'a pas pu se faire (« %s ») : ce n'est pas fait. %s, "
                             "ou laisse la tâche ouverte" % (quoi, trouve[1], partie))
            raise Erreur("%s : le bilan dit « %s » : si toutes les étapes demandées sont faites, mets manque: \"aucun\" "
                         "dans le bilan ; sinon %s, ou laisse la tâche ouverte"
                         % (quoi, trouve[1], partie[0].lower() + partie[1:]))
        ouverts = self.enfants_ouverts(t)
        if ouverts:
            raise Erreur("%s : %s a une task ouverte (%s)" % (quoi, _nom(t.id), _nom(ouverts[0].id)))
        if t.get("tous"):
            raise Erreur("%s : tâche récurrente (tous:%s) : le bouton « Marquer faite » du panneau la reconduit"
                         % (quoi, t.get("tous")))
        self.poser_livre(t, op, date, preuve, quoi)
        self.fermer_tache(t, date, "", "Faite : %s" % preuve, bilan=bilan, extra=self.etiquette_verifiee(t, op, quoi))
        self.noter_signal(t, op, date, preuve)
        self.noter_conclusion(t, op, date)
        self.tenue["cochees"].append(t.id)
        self.changer(t, "cochée le %s : %s" % (_jj_mm(date), preuve))
        p = _sans_parent(t)
        mere = self.taches.get(p) or self.cles.get(p)
        if mere is None or getattr(mere, "retiree", False) or self.enfants_ouverts(mere):
            return
        if mere.get("tous"):
            self.notes.append("%s, récurrente (tous:%s), reste ouverte : ajoute les étapes de la période suivante"
                              % (_nom(mere.id), mere.get("tous")))
            self.changer(mere, "reste ouverte (récurrente, tous:%s) : ajouter les étapes de la période suivante"
                         % mere.get("tous"))
            return
        dernier = "Close avec sa dernière task %s" % _nom(t.id)
        self.fermer_tache(mere, date, "", dernier, bilan=dict(bilan, fait=dernier) if bilan else None)
        self.tenue["cochees"].append(mere.id)
        self.changer(mere, "close avec sa dernière task %s, le %s" % (_nom(t.id), _jj_mm(date)))

    def passer_la_main(self, op):
        """La clôture partielle (#245) : #A close sur ce qui est fait, sa suite #B ouverte chez le tiers
        attendu (même parent, après:A, attend:, src:, même fiche:), à la place de #A, et les renvois
        des lignes ouvertes à #A passés à #B ; jamais dans les lignes closes."""
        t = self.tache(op.get("id"), "clôture partielle")
        quoi = "clôture partielle de %s" % _nom(t.id)
        date = _date_fait(op.get("date"), quoi, "date")
        dits = {k: audit._propre(op.get(k)) for k in ("proof", "delivered", "label", "src", "waiting")}
        bilan = self.bilan_de(op, quoi, t.id)
        # `missing` (#487) : la clôture « à relancer », sans tiers obligé ; à défaut, le `manque` du bilan.
        manque = audit._propre(op.get("missing"))
        if not manque and bilan and bilan.get("manque") and bilan["manque"].lower() not in SANS_MANQUE:
            manque = bilan["manque"]
        if manque and not dits["label"]:
            dits["label"] = "Relancer : %s" % manque
        exiges = [("proof", "la preuve (le message parti au tiers, et où)"), ("delivered", "ce qui a été livré"),
                  ("label", "le libellé de la suite")]
        if not manque:
            exiges.append(("src", "src (le message qui a fait la demande au tiers)"))
        for k, ce in exiges:
            if not dits[k]:
                raise Erreur("%s : %s manque" % (quoi, ce))
        self.refuser_sans_envoi(t, quoi)
        self.refuser_sans_releve(t, quoi, dits["proof"])
        # `holds` (#772) : un geste dont la suite dépend retient les tâches liées, une preuve (false) n'en retient aucune.
        retient = op.get("holds", True)
        if not isinstance(retient, bool):
            raise Erreur("%s : holds vaut true ou false" % quoi)
        if "holds" in op and not manque:
            raise Erreur("%s : holds ne va qu'avec missing (ce qui reste à faire chez nous)" % quoi)
        tiers = dits["waiting"]
        a_nous = ""
        if manque and not est_un_tiers(tiers, self.me):
            # #772 : un geste de la personne se voit dans ce qui l'attend ; une tâche ou « - » ne pose rien.
            a_nous = "" if re.match(r"^(-|(id:|#)(?:[A-Z]{2,4}-)?\d+)?$", qui_attend(tiers)) else tiers
            tiers = ""
        elif not est_un_tiers(tiers, self.me):
            raise Erreur("%s : attend:%s n'est pas un tiers (ni %s, ni une tâche) : coche la tâche (done) ou "
                         "laisse-la ouverte" % (quoi, tiers or "(vide)", ", ".join(self.me) or "toi"))
        ouverts = self.enfants_ouverts(t)
        if ouverts:
            raise Erreur("%s : %s a une task ouverte (%s) : notre part n'est pas faite" % (quoi, _nom(t.id), _nom(ouverts[0].id)))
        if t.get("tous"):
            raise Erreur("%s : tâche récurrente (tous:%s) : le bouton « Marquer faite » du panneau la reconduit"
                         % (quoi, t.get("tous")))
        champs = {k: self.champ_propose(k, v, quoi, INTERDITS_SUITE) for k, v in (op.get("fields") or {}).items()}
        if tiers or a_nous:
            champs["attend"] = tiers or a_nous
            if dits["src"]:
                champs["src"] = dits["src"]
        if t.get("fiche"):
            champs["fiche"] = t.get("fiche")
        champs.setdefault("ouvert", self.jour)
        p = _sans_parent(t)
        mere = self.taches.get(p) or self.cles.get(p) if p != "-" else None
        if p != "-":
            champs["parent"] = p
        elif "parent" in self.requis:
            champs["parent"] = "-"
        for k in self.heritage + ["prio"]:
            if k not in champs and t.get(k):
                champs[k] = t.get(k)
        self.poser_qui(champs, None, quoi)
        self.completer(champs, t, quoi)
        champs["après"] = t.id
        champs["id"] = self.numero(op.get("key"))
        suite = audit._Tache(id=champs["id"], libelle=dits["label"], axe=t.axe, champs=audit._ordonnes(champs))
        self.cles[op["key"]] = suite
        self.refuser_lots_caches(suite, quoi)
        self.poser_resume(suite, op, quoi, exige=True)
        if t.ligne is not None:
            self.apres_ligne.setdefault(t.ligne, []).append(suite)
        else:
            self.placer(suite, mere, None, quoi)
        self.bilan["enfants"] += 1
        chez = qui_attend(tiers) if tiers else None
        if manque:
            relance = "à relancer : %s en %s" % (manque, _nom(suite.id))
            self.fermer_tache(t, date, " ; %s ; livré : %s" % (relance, dits["delivered"]),
                              "Faite en partie : %s ; %s" % (dits["proof"], relance), bilan=bilan)
            self.changer(t, "close en partie le %s : %s ; %s" % (_jj_mm(date), dits["proof"], relance))
        else:
            self.fermer_tache(t, date, " ; livré : %s" % dits["delivered"],
                              "Faite : %s ; suite chez %s en %s" % (dits["proof"], chez, _nom(suite.id)), bilan=bilan)
            self.changer(t, "close le %s : %s ; suite chez %s en %s" % (_jj_mm(date), dits["proof"], chez, _nom(suite.id)))
        self.noter_signal(t, op, date, dits["proof"])
        self.tenue["cochees"].append(t.id)
        self.tenue["ajoutees"].append(suite.id)
        self.tenue["suites"].append(dict({"close": t.id, "suite": suite.id, "tiers": chez},
                                         **({"manque": manque} if manque else {})))
        self.compte["ajoutees"].append({"id": suite.id, "libelle": _court(suite.libelle),
                                        "parent": p if p != "-" else None, "due": suite.get("due")})
        if retient:
            self.remplacer_renvois(t.id, suite)

    def remplacer_renvois(self, ancien, suite):
        """Dans les lignes ouvertes, `parent:`, `après:` et « #ancien » du libellé et de la note mènent à la suite.
        #775 : une référence GitHub « repo#ancien » ou « owner/repo#ancien » (le « # » collé à un nom) reste intacte."""
        # « #812 » comme « RM-812 » (#813) : les deux formes mènent à la suite, qui s'écrit à la façon du projet.
        formes = "#" + ancien + (("|" + re.escape(audit.PREFIXE_COURANT) + "-" + ancien) if audit.PREFIXE_COURANT else "")
        motif = re.compile(r"(?<![\w.-])(?:%s)(?!\d)" % formes)
        for o in self.ouvertes():
            if o is suite:
                continue
            avant = (o.libelle, o.note, o.get("parent"), o.get("après"))
            for k in ("parent", "après"):
                v = o.get(k)
                if not v or ancien not in [x.strip() for x in v.split(",")]:
                    continue
                nums = []
                for x in v.split(","):
                    x = suite.id if x.strip() == ancien else x.strip()
                    if x not in nums and x != o.id:
                        nums.append(x)
                o.set(k, ",".join(nums) or "-")
            remplaces, gardes = [], []
            o.libelle = _remplacer_renvoi(o.libelle, motif, suite.id, remplaces, gardes)
            o.note = _remplacer_renvoi(o.note, motif, suite.id, remplaces, gardes)
            dit = "; ".join(["« %s » → « %s »" % p for p in remplaces]
                            + ["gardé, cité parmi des PR : « %s »" % g for g in gardes])
            if (o.libelle, o.note, o.get("parent"), o.get("après")) != avant:
                o.touche = True
                self.changer(o, "renvoi à %s remplacé par %s" % (_nom(ancien), _nom(suite.id)) + (" : " + dit if dit else ""))
            elif gardes:
                self.changer(o, "renvoi à %s laissé : %s" % (_nom(ancien), dit))

    def abandonner(self, op):
        t = self.tache(op.get("id"), "abandon")
        quoi = "abandon de %s" % _nom(t.id)
        self.libre(t, quoi, fermer=True)
        raison = audit._propre(op.get("reason"))
        if not raison:
            raise Erreur("%s : la raison manque" % quoi)
        ouverts = self.enfants_ouverts(t)
        if ouverts:
            raise Erreur("%s : %s a une task ouverte (%s) : abandonne ou coche d'abord ses tasks"
                         % (quoi, _nom(t.id), _nom(ouverts[0].id)))
        bilan = self.bilan_de(op, quoi, t.id)
        self.fermer_tache(t, self.jour, " (abandonné)", "Abandonnée : %s" % raison, raison, bilan, annulee=True)
        self.tenue["abandonnees"].append(t.id)
        self.changer(t, "annulée : %s" % raison)

    def mettre_en_pause(self, op):
        """En pause (#159) : `due:` devient la date de reprise, la note le dit, et la tâche passe en
        « Plus tard » ; un enfant reste sous son parent."""
        t = self.tache(op.get("id"), "pause")
        quoi = "pause de %s" % _nom(t.id)
        self.libre(t, quoi)
        reprise = _date(op.get("until"), quoi, "until")
        raison = audit._propre(op.get("reason"))
        if not raison:
            raise Erreur("%s : la raison manque" % quoi)
        ouverts = self.enfants_ouverts(t)
        if ouverts:
            raise Erreur("%s : %s a une task ouverte (%s) : mets en pause ses tasks" % (quoi, _nom(t.id), _nom(ouverts[0].id)))
        t.set("due", reprise)
        jour = datetime.date.fromisoformat(self.jour)
        t.libelle = _aparte(t.libelle, "en pause depuis le %s : %s" % (jour.strftime("%d/%m"), raison))
        if _sans_parent(t) == "-" and SECTION_PAUSE in self.sections and self.section_de.get(t.ligne) != SECTION_PAUSE:
            t.deplacee = True
            self.placer(t, None, SECTION_PAUSE, quoi)
        self.tenue["en_pause"].append(t.id)
        self.changer(t, "en pause jusqu'au %s : %s" % (_jj_mm(reprise), raison))

    def attendre(self, q):
        """Une question qui attend la personne (#232) : au format de l'audit, sur une tâche (ouverte,
        ajoutée par ce lot sous sa clé, ou close) ou sur une action sans tâche (`about`)."""
        audit._verifier_question(q)
        quoi = "question %s" % q["key"]
        if q["kind"] not in RAISONS:
            raise Erreur("%s : kind « %s » inconnu (admis : %s)" % (quoi, q["kind"], ", ".join(RAISONS)))
        ref = q.get("task")
        if ref in (None, ""):
            libelle = audit._propre(q.get("about"))
            if not libelle:
                raise Erreur("%s : ni task (la tâche visée) ni about (l'action, sans tâche)" % quoi)
            num = None
        else:
            ref = _ref(ref)
            t = self.cles.get(ref) or self.taches.get(ref)
            if t is not None:
                num, libelle = t.id, t.libelle
            elif ref in self.closes:
                num, libelle = ref, self.closes[ref]
            else:
                raise Erreur("%s : tâche %s inconnue (ni ouverte, ni ajoutée par ce lot, ni close)" % (quoi, _nom(ref)))
        reco = q["options"][0]["label"].replace("(recommandé)", "").strip()
        self.compte["t_attendent"].append({"key": q["key"], "id": num, "libelle": _court(libelle),
                                           "raison": RAISONS[q["kind"]], "question": q["question"], "recommande": reco})

    def questions_de_titre(self):
        """#288 : une mère sans `nom:` qui reçoit sa première fille reçoit une question qui propose un titre
        court (kind `name`) ; rien pour une mère nommée, close par le lot ou prise par une session."""
        sortie = []
        for ref, mere in self.meres_du_lot:
            if mere.id in self.meres_avant or mere.get("nom") or getattr(mere, "retiree", False) or (
                    mere.get("qui") and mere.get("branche")):
                continue
            nom = titre_court(mere.libelle)
            sortie.append({
                "key": "name-%s" % ref, "task": ref, "kind": "name",
                "question": "« %s » (%s) reçoit sa première sous-tâche : quel titre court pour elle ?"
                            % (_court(mere.libelle), _nom(mere.id)),
                "options": [{"label": "« %s » (recommandé)" % nom,
                             "operations": [{"op": "update", "id": mere.id, "fields": {"nom": nom}}]},
                            {"label": "Garder le titre tiré du libellé", "operations": []}]})
        return sortie

    def controler_noms(self):
        """#598 : le nom d'une fille ne redit pas celui de sa mère. Contrôle les filles que le lot ajoute, nomme ou
        range, et les filles ouvertes d'une mère qu'il nomme ; une famille déjà confondue que le lot ne touche pas
        passe. La mère sans `nom:` s'appelle par son titre court. `Erreur` avec le nom distinct proposé."""
        par_id = {t.id: t for t in self.ouvertes()}
        filles = list(self.filles_nommees)
        for m in self.meres_nommees:
            filles += self.enfants_ouverts(m)
        vues = set()
        for f in filles:
            nom, p = audit._propre(f.get("nom")), f.get("parent")
            if id(f) in vues or getattr(f, "retiree", False) or not nom or p in (None, "", "-"):
                continue
            vues.add(id(f))
            mere = par_id.get(str(p))
            if mere is None:
                continue
            nom_mere = audit._propre(mere.get("nom")) or titre_court(mere.libelle)
            confondu = audit.noms_confondus(nom_mere, nom)
            if confondu is None:
                continue
            propose = audit.nom_distinct(nom_mere, nom)
            dit = ("est égal ou presque égal à celui de son thème" if confondu["egal"]
                   else "redit celui de son thème")
            raise Erreur("%s : le nom « %s » %s %s « %s »%s ; nomme-la par ce qui la distingue%s"
                         % (_nom(f.id), nom, dit, _nom(mere.id), nom_mere,
                            "" if confondu["egal"] else " (%s)" % ", ".join(confondu["repris"]),
                            " : « %s »" % propose if propose else ""))

    def ouvertes(self):
        vues, sortie = set(), []
        for t in super().ouvertes():
            if id(t) not in vues:
                vues.add(id(t))
                sortie.append(t)
        return sortie

    # -- rendu

    def rendre_ouvert(self):
        sortie = []
        for n, ligne in enumerate(self.lignes, 1):
            t = self.par_ligne.get(n)
            sortie.extend(m.rendre() for m in self.avant_ligne.get(n, []))
            if t is None:
                sortie.append(ligne)
            elif not getattr(t, "retiree", False) and not getattr(t, "deplacee", False):
                sortie.append(t.rendre())
            sortie.extend(e.rendre() for e in self.apres_ligne.get(n, []))
            if n in self.blanc_apres and self.apres_ligne.get(n) and n < len(self.lignes) and self.lignes[n].strip():
                sortie.append("")
        return "\n".join(sortie)


# #774 : la grammaire de la section « Lots » vit dans audit (F239), seule.
lots_de_fiche = audit.lots_de_fiche


def _verifier_operation(op):
    if not isinstance(op, dict):
        raise Erreur("operations : chaque opération est un objet, pas %r" % (op,))
    nom = op.get("op")
    if nom not in OPS:
        raise Erreur("opération inconnue « %s » (admises : %s)" % (nom, ", ".join(sorted(OPS))))
    inconnues = set(op) - OPS[nom]
    if inconnues:
        raise Erreur("%s : clé inconnue %s (admises : %s)" % (nom, ", ".join(sorted(inconnues)), ", ".join(sorted(OPS[nom]))))
    if "fields" in op and not isinstance(op["fields"], dict):
        raise Erreur("%s : fields est un objet" % nom)


def porter_les_lots(operations, questions, a_la_place):
    """RM-412, lot H : un ajout qui porte des `lots` les garde quand il est versé dans une autre task, d'office ou par la
    réponse à une question (`<genre>-<clé de l'ajout>`), et quand l'action est relayée à la session qui la tient."""
    par_cle = {op.get("key"): op["lots"] for op in operations if op.get("op") == "add" and op.get("lots")}
    for cle, ops in a_la_place.items():
        _donner_lots(ops, par_cle.get(cle))
    for q in questions:
        lots = par_cle.get(q["key"].partition("-")[2])
        for o in q["options"]:
            _donner_lots(o["operations"], lots)
            if lots and o.get("relay"):
                o["relay"]["lots"] = lots


def _donner_lots(ops, lots):
    for op in ops:
        if lots and op["op"] == "update" and "append" in op:
            op["lots"] = lots


def preparer(ctx, props, maintenant=None):
    """Les fichiers préparés ({chemin: texte}) et le bilan ; `Erreur` au premier écart, rien d'écrit.
    `maintenant` donne l'heure d'une clôture du jour (`fait:AAAA-MM-JJ HH:MM`, #262)."""
    audit.PREFIXE_COURANT = ctx.get("prefixe")  # le préfixe du projet de ce contexte : les messages nomment RM-815 (#813)
    rdir = os.path.dirname(ctx["roadmap"])
    if audit.empreinte(rdir) != ctx.get("empreinte"):
        raise Erreur("la roadmap a changé depuis le contexte : relance tasks.py context, puis refais les opérations")
    operations = props.get("operations")
    if not isinstance(operations, list):
        raise Erreur("operations : une liste d'opérations")
    prep = _Tenue(ctx, maintenant)
    for op in operations:
        _verifier_operation(op)
    # #438 d'abord : un thème de plusieurs sœurs se range sous une mère commune ; une paire reste à #288 et #320.
    retenues, du_lot = un_groupe(ctx, operations, set())
    sujet_cles, sujet_questions, a_la_place, versees = un_sujet(ctx, operations, retenues)
    retenues |= sujet_cles
    du_lot += sujet_questions
    # #552 : une tâche seule ne devient pas la mère d'une tâche liée ; une mère vide la rassemble.
    feuille_cles, feuille_questions, feuille_ops = sous_une_feuille(ctx, operations, retenues)
    retenues |= feuille_cles
    du_lot += feuille_questions
    # #538 : ce qui se verse d'office s'écrit à la place de l'ajout, au même rang.
    prep.versees_maj = {v["id"]: v["pourquoi"] for v in versees if v["comment"] == "versee"}
    prep.versees_sous = {v["key"]: v["pourquoi"] for v in versees if v["comment"] == "sous"}
    a_verser_cles, a_verser_questions = un_lot(ctx, operations, retenues)
    retenues |= a_verser_cles
    du_lot += a_verser_questions
    porter_les_lots(operations, du_lot, a_la_place)
    a_ecrire = []
    for op in operations:
        if op.get("op") == "add" and op.get("key") in a_la_place:
            a_ecrire += a_la_place[op["key"]]
        elif op.get("key") not in retenues and all(op is not x for x in feuille_ops) \
                and not (op["op"] == "state" and _ref(op.get("id")) in retenues):
            a_ecrire.append(op)
    # RM-833 : les phrases d'état se jouent après tout le reste, sur les tasks telles qu'elles seront.
    a_ecrire.sort(key=lambda op: op["op"] == "state")
    for op in a_ecrire:
        {"add": prep.ajouter, "update": prep.completer_tache, "reschedule": prep.redater,
         "done": prep.cocher, "drop": prep.abandonner, "pause": prep.mettre_en_pause,
         "handoff": prep.passer_la_main, "verify": prep.verifier,
         "lot-done": prep.cocher_lot, "state": prep.dire_etat}[op["op"]](op)
    questions = props.get("questions") or []
    if not isinstance(questions, list):
        raise Erreur("questions : une liste de questions (le format de l'audit)")
    for q in questions:
        ref = _ref(q.get("task") or "") if isinstance(q, dict) else ""
        if ref in retenues:
            # Sa tâche attend la question du sujet (#288) : la question vise l'action, sans tâche.
            q = dict({c: v for c, v in q.items() if c != "task"},
                     about=next(audit._propre(o.get("label")) for o in operations if o.get("key") == ref))
        prep.attendre(q)
    du_lot += prep.questions_de_titre()
    for q in du_lot:
        prep.attendre(q)
    prep.boucles()
    prep.controler_noms()
    avec_etat = [t for t in prep.ouvertes() if t.get("état") is not None]
    etats_a_ecrire = prep.retirer_etats()
    for t in avec_etat:
        # Une phrase retirée change la ligne du thème : son numéro va au `commit --ids`.
        if t.get("état") is None:
            prep.changer(t, "phrase d'état retirée")
    apres_o = prep.rendre_ouvert()
    apres_f = prep.rendre_fait()
    prep.controler(apres_o, apres_f or "")
    fichiers = {ctx["roadmap"]: apres_o}
    fichiers.update(prep.fiches)  # #774 : les fiches dont un lot est coché, écrites avec la roadmap
    if apres_f is not None:
        fichiers[ctx["fait"]] = apres_f
    chemin_bilans = prep.journal["chemin"]
    bilans = prep.rendre_bilans(chemin_bilans)
    if bilans is not None:
        fichiers[chemin_bilans] = bilans
    fichiers = {p: t for p, t in fichiers.items() if audit._lire_fichier(p) != t}
    bilan = dict(prep.tenue, ids_crees=prep.bilan["ids_crees"], notes=prep.notes, avertissements=prep.avertissements, comptes=prep.bilan.get("comptes"),
                 questions=du_lot, versees=versees, etats_a_ecrire=etats_a_ecrire,
                 signaux=[dict(x, etat="a_poster") for x in prep.signaux], conclusions=list(prep.conclusions),
                 compte_rendu=dict(prep.compte, grain=grain_de(ctx)["message"]) if grain_de(ctx)["erreurs"]
                 else prep.compte, jour=prep.jour,
                 lignes={os.path.basename(p): audit.lignes_changees(audit._lire_fichier(p), t) for p, t in fichiers.items()})
    return fichiers, bilan


def ecrire(dossier, chemin_ops, appliquer=False, maintenant=None, en_json=False):
    """L'essai à blanc (les lignes rendues, rien d'écrit), ou, avec `appliquer`, l'écriture tout ou
    rien après sauvegarde ; refusée quand le projet écrit sa roadmap par son outil (`ecriture`)."""
    maintenant = maintenant or datetime.datetime.now()
    try:
        with open(chemin_ops, encoding="utf-8") as f:
            props = json.load(f)
        with open(props["context"], encoding="utf-8") as f:
            ctx = json.load(f)
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise Erreur("opérations ou contexte illisibles (%s) : %s" % (chemin_ops, e))
    _, rdir, _ = audit.situer(dossier)
    if os.path.realpath(os.path.dirname(ctx["roadmap"])) != os.path.realpath(rdir):
        raise Erreur("le contexte porte sur %s, pas sur la roadmap de %s" % (ctx["roadmap"], dossier))
    decl = ob.declarations(ctx["dossier"])
    # RM-897 : le contrôle « a changé depuis le contexte », la sauvegarde et l'écriture ne se séparent pas.
    with porte.verrou(rdir) if appliquer else contextlib.nullcontext():
        fichiers, bilan = preparer(ctx, props, maintenant)
        bilan.update(ecrit=False, sauvegarde=None, prises=[])
        if appliquer:
            if decl["ecriture_illisible"]:
                raise Erreur("ecriture de .claude/roadmap.json est illisible : rien ne s'écrit tant qu'elle n'est pas "
                             "corrigée (skill doctor)")
            if decl["ecriture"]:
                raise Erreur("ce projet écrit sa roadmap par %s (%s) : passe-lui les lignes de l'essai à blanc"
                             % (decl["ecriture"]["outil"], decl["ecriture"]["consigne"]))
            if fichiers:
                lieu = audit.lieu_de_sauvegarde(ctx["dossier"], rdir)
                bilan["sauvegarde"] = audit._sauvegarder(lieu, maintenant, fichiers, prefixe="sauvegarde-tasks-")
                im._ecrire_tout(fichiers)
                bilan["ecrit"] = True
    if bilan["ecrit"]:
        bilan["signaux"] = _poster_les_signaux(ctx["dossier"], bilan["signaux"])
        bilan["prises"] = _enlever_les_prises(ctx["dossier"], bilan)
    outil = decl["ecriture"]["outil"] if decl["ecriture"] else None
    bilan["etat"] = "ecrit" if bilan["ecrit"] else ("outil" if outil else "essai")
    bilan["markdown"] = rendre_compte_rendu(bilan["compte_rendu"], bilan["etat"], bilan["jour"], outil,
                                            bilan["sauvegarde"])
    afficher(bilan, decl, en_json)
    return bilan


def _poster_les_signaux(dossier, signaux):
    """#588 : poste chaque signal par `POSTER_SIGNAL`, sans jamais lever (la roadmap est écrite). #776 : un `sans_pr`
    se dit toujours, cloud ou non."""
    rendus = []
    for signal in signaux:
        res = {}
        try:
            res = POSTER_SIGNAL(dossier, dict(signal))
            etat, pr, raison = res["etat"], res.get("pr") or signal.get("pr"), res.get("raison") or ""
        except Exception as e:  # noqa: BLE001 : un envoi raté ne défait pas l'écriture
            etat, pr, raison = "echec", signal.get("pr"), "%s" % (e or type(e).__name__)
        rendus.append(dict(signal, etat=etat, pr=pr, raison=raison, **({"depot": res["depot"]} if res.get("depot") else {})))
    return rendus


def _enlever_les_prises(dossier, bilan):
    """La prise des lignes closes, abandonnées ou rendues (RM-896), par le geste partagé avec l'audit."""
    ids = list(dict.fromkeys(i for i in bilan["cochees"] + bilan["abandonnees"]
                             + [x["id"] for x in bilan["prises_levees"]] if i))
    return audit.enlever_les_prises(dossier, ids, ENLEVER_PRISES)


def _lignes_signaux(signaux):
    """#588 : ce que la sortie dit de chaque signal de clôture."""
    lignes = []
    for s in signaux:
        if s.get("ignore"):  # #775
            lignes.append("Signal de clôture : %s de la preuve ignoré, dépôt étranger au projet (ni `depot` ni `depots`) : "
                          "la PR se cherche par la branche, puis par le titre « %s »" % (s["ignore"], _nom(s.get("id"))))
        n = s.get("pr")
        de = " de %s" % s["depot"] if s.get("depot") else ""  # #722 : la PR d'un dépôt secondaire
        quoi = "la PR %s%s" % (n, de) if n else "sa PR"
        commande = 'gh pr comment %s --body "%s %s"%s' % (n or "<n>", s["texte"], MARQUE_MAESTRO,
                                                         " -R " + s["depot"] if s.get("depot") else "")
        if s.get("lot"):  # #795 : le mot d'un lot compté
            lignes.append(_ligne_mot_du_lot(s, n, de, quoi, commande))
            continue
        if s["etat"] == "a_poster":
            lignes.append("Signal de clôture à poster sur %s à l'écriture : %s" % (quoi, s["texte"]))
        elif s["etat"] == "poste":
            lignes.append("Signal de clôture posté sur la PR %s%s : %s" % (n, de, s["texte"]))
        elif s["etat"] == "deja":
            lignes.append("Signal de clôture déjà sur la PR %s%s, pas reposté" % (n, de))
        elif s["etat"] == "sans_pr":  # #776
            lignes.append("Signal de clôture : %s : la session cloud, s'il y en a une, n'est pas prévenue ; trouve sa PR "
                          "(gh pr list --state all --search \"%s in:title\") et lance `%s`"
                          % (s.get("raison") or "aucune PR trouvée pour %s" % _nom(s.get("id")), _nom(s.get("id")),
                             commande))
        else:
            trouver = "" if n else " (la PR : gh pr list --head %s --state all)" % (s.get("branche") or "<branche>")
            lignes.append("Signal de clôture NON posté (%s) : lance `%s`%s"
                          % (s.get("raison") or "PR inconnue", commande, trouver))
    return lignes


def _ligne_mot_du_lot(s, n, de, quoi, commande):
    """#795 : ce que la sortie dit du mot d'un lot compté ; « NON posté » et la commande à lancer quand il n'est pas
    parti, la session du lot l'attendant pour finir."""
    nom = "Mot du lot %s" % s["lot"]
    if s["etat"] == "a_poster":
        return "%s à poster sur %s à l'écriture : %s" % (nom, quoi, s["texte"])
    if s["etat"] == "poste":
        return "%s posté sur la PR %s%s : %s" % (nom, n, de, s["texte"])
    if s["etat"] == "deja":
        return "%s déjà sur la PR %s%s, pas reposté" % (nom, n, de)
    trouver = "" if n else (' (la PR : gh pr list --state all --search "%s in:title")' % _nom(s.get("id")))
    return "%s NON posté (%s) : lance `%s`%s ; la session du lot attend ce mot pour finir" % (
        nom, s.get("raison") or "PR inconnue", commande, trouver)


def _lignes_conclusions(conclusions, ecrit):
    """#779 : la conclusion très simple de chaque ligne close, au format du récap simple (#778) : une réponse en gras,
    trois puces de mots, une phrase de ce qui reste. Maestro la dit, la dernière chose de son message, en remplaçant
    les deux premières puces par ce que la tâche change, en mots de tous les jours (le compte rendu de sa session)."""
    lignes = []
    for c in conclusions:
        etat = "c'est livré en %s" % c["version"] if c.get("version") else "c'est fait"
        pr = ", sa PR %s fusionnée" % c["pr"] if c.get("pr") else ""
        reste = "Il reste à essayer : %s." % _plat(c["essai"]).rstrip(".") if c.get("essai") else "Rien ne reste à faire."
        lignes += ["", "Conclusion à dire%s (#779), en récap simple, la dernière chose de ton message (la session de %s "
                       "s'archive seule) ; remplace les deux premières puces par ce que la tâche change, en mots de tous "
                       "les jours :" % ("" if ecrit else " à l'écriture", _nom(c["id"])),
                   "**%s · %s : %s.**" % (_nom(c["id"]), _plat(c["nom"]), etat),
                   "- <ce que la tâche change, en mots de tous les jours>",
                   "- <ce que ça change pour la personne>",
                   "- La ligne est close le %s%s." % (_jj_mm(c["date"]), pr),
                   reste]
    return lignes


def _plat(texte):
    return str(texte).replace("\n", " ")


def rendre_compte_rendu(cr, etat, jour, outil=None, sauvegarde=None):
    """Le compte rendu d'une écriture, sous le verdict du message (#275, parti A, après #261 et #232) :
    une ligne « - Roadmap : #N … » par tâche, sans glyphe ; chaque question à part, en citation
    « > **Une question :** … ». Ni titre, ni rubrique, ni « rien ». `jour` reste pour la signature."""
    suites = cr.get("suites") or []
    closes = {s["close"] for s in suites}
    lignes = [("- Roadmap : %s close en partie, à relancer en %s : %s" % (_nom(s["close"]), _nom(s["suite"]), s["manque"]))
              if s.get("manque") else
              ("- Roadmap : %s close, la suite chez %s passe en %s" % (_nom(s["close"]), s["tiers"], _nom(s["suite"])))
              for s in suites]
    for a in cr["ajoutees"]:
        extra = [x for x in ("sous #" + a["parent"] if a["parent"] else "",
                             "d'office : " + a["d_office"] if a.get("d_office") else "",
                             "due " + _jj_mm(a["due"]) if a["due"] else "") if x]
        lignes.append("- Roadmap : %s ajoutée — %s%s" % (_nom(a["id"]), _plat(a["libelle"]), " (%s)" % ", ".join(extra) if extra else ""))
    for m in cr["mises_a_jour"]:
        if m["id"] not in closes:
            a_part = " ; à part : redis-le avec distinct" if m.get("d_office") else ""
            lignes.append("- Roadmap : %s %s — %s%s" % (_nom(m["id"]), _plat(m["change"]), _plat(m["libelle"]), a_part))
    questions = ["> **Une question :** %s%s (%s) — recommandé : %s" % ("%s " % _nom(q["id"]) if q["id"] else "", _plat(q["question"]),
                                                                      q["raison"], _plat(q["recommande"])) for q in cr["t_attendent"]]
    if cr.get("grain"):
        # #566 : une puce de la section « Grain » ignorée se dit, la roadmap ne se bloque pas pour elle.
        lignes.append("- Grain : %s" % _plat(cr["grain"]))
    blocs = (["\n".join(lignes)] if lignes else []) + questions
    lignes = blocs
    corps = "\n\n".join(lignes) if lignes else "Roadmap : rien ne change."
    tete = {"ecrit": "", "essai": "Essai à blanc, rien n'est écrit :", "outil": "À passer à %s :" % outil}[etat]
    md = "%s\n\n%s" % (tete, corps) if tete and lignes else corps
    if sauvegarde:
        md += "\n\nSauvegarde : `%s`" % sauvegarde
    return md


def afficher(bilan, decl, en_json=False):
    """Les lignes changées et la consigne pour le modèle d'abord, le compte rendu en dernier : la
    skill le recopie tel quel (#232). `en_json` : le bilan entier, compte rendu compris."""
    if en_json:
        print(json.dumps(bilan, ensure_ascii=False, indent=2))
        return
    for nom, lignes in bilan["lignes"].items():
        print("%s :" % nom)
        for l in lignes:
            print("  %s" % l)
    if bilan["ecrit"]:
        print("Écrit.")
    elif decl["ecriture"]:
        print("Essai à blanc : rien n'est écrit. Ce projet écrit sa roadmap par %s : %s. Passe-lui ces lignes ; --apply est refusé."
              % (decl["ecriture"]["outil"], decl["ecriture"]["consigne"]))
    else:
        print("Essai à blanc : rien n'est écrit. Relance avec --apply pour écrire.")
    for ligne in bilan.get("avertissements") or []:
        print(ligne)
    for ligne in _lignes_signaux(bilan.get("signaux") or []):
        print(ligne)
    for ligne in bilan.get("prises") or []:
        print(ligne)
    for ligne in _lignes_conclusions(bilan.get("conclusions") or [], bilan["ecrit"]):
        print(ligne)
    if bilan.get("questions"):
        print()
        print("Questions du lot (#288), à poser par le formulaire ; l'option choisie part dans un nouveau write :")
        print(json.dumps(bilan["questions"], ensure_ascii=False, indent=2))
    for ligne in audit.lignes_etats(bilan):
        print(ligne)
    print()
    print(bilan["markdown"])


def migration_prio(ctx):
    """#300 : les opérations de `write` qui passent une roadmap à `prio:oui` : `prio:1` devient `oui`,
    `prio:2` et `prio:3` s'effacent. Une ligne sans `id:` ou prise par une session est laissée, dite
    dans `skipped` ; la reprendre à la main, ou une fois libre."""
    operations, laissees = [], []
    for t in ctx["taches"]:
        p = t["champs"].get("prio")
        if p not in ("1", "2", "3"):
            continue
        pourquoi = ("sans id:" if not t.get("id") else
                    "prise par une session" if t["champs"].get("qui") and t["champs"].get("branche") else None)
        if pourquoi:
            laissees.append({"id": t.get("id") or "", "libelle": t["libelle"], "pourquoi": pourquoi})
        else:
            operations.append({"op": "update", "id": t["id"], "fields": {"prio": "oui" if p == "1" else None}})
    return {"operations": operations, "skipped": laissees}


FICHIERS_ROADMAP = ("ROADMAP.md", "ROADMAP-fait.md", "ROADMAP-bilans.csv", REGISTRE_FINDINGS, mesures.JOURNAL)
_GROUPE_CROCHETS = re.compile(r"\[([^\[\]]*)\]")
_CHAMP_ID = re.compile(r"id:(?:[A-Z]{2,4}-)?(\d+)")


def _git(racine, *args, entree=None, ok=(0,)):
    """Un appel git dans `racine`, sortie texte brute ; refuse si le code de retour n'est pas dans `ok`."""
    r = subprocess.run(["git", "-C", racine] + list(args), input=None if entree is None else entree.encode("utf-8"),
                       capture_output=True)
    r.stdout, r.stderr = r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")
    if r.returncode not in ok:
        raise Erreur("git %s a échoué : %s" % (" ".join(args[:2]), (r.stderr or r.stdout).strip()))
    return r


def _numero_de_ligne(chemin, ligne):
    """Le numéro de tâche qu'une ligne porte : champ `id:N` d'une ligne .md, colonne `id` ou `task` du CSV (#684, RM-898)."""
    if chemin.endswith(".csv"):
        try:
            champs = next(csv.reader([ligne.strip("\r\n")]))
        except (csv.Error, StopIteration):
            return set()
        colonne = 2 if os.path.basename(chemin) == mesures.JOURNAL else 1
        ref = audit.ref_tache(champs[colonne]) if len(champs) > colonne else None
        return {ref[1]} if ref else set()
    # le numéro de la ligne est le champ `id:N` de son bloc de champs, le dernier groupe `[…]` qui en porte un ;
    # un `id:N` cité dans le texte n'en est pas un (#738)
    debut, fin = ligne.find("`["), ligne.rfind("]`")
    # RM-412, lot D : le bloc des champs se lit d'un seul tenant, un `src:` peut citer « […] ».
    groupes = [ligne[debut + 2:fin]] if 0 <= debut < fin else _GROUPE_CROCHETS.findall(ligne)
    for groupe in reversed(groupes):
        for champ in reversed(re.split(r"\||`\[|\]`", groupe)):
            m = _CHAMP_ID.fullmatch(champ.strip())
            if m:
                return {m.group(1)}
    return set()


def _fusion_lignes(chemin, tete, travail, ids):
    """(contenu fusionné, changements des autres, nombre des nôtres) : de `tete` à `travail`, seuls les changements
    des lignes de `ids` passent ; `autres` : {numéro ou « sans numéro » : nombre de lignes changées laissées}."""
    import difflib
    a, b = tete.splitlines(keepends=True), travail.splitlines(keepends=True)
    out, autres, nous = [], {}, 0
    entete = None
    if chemin.endswith(".csv") and b and a[:1] != b[:1]:
        # l'en-tête d'un journal neuf, ou qui gagne une colonne, part avec la première ligne qui s'en sert (RM-898)
        entete, a, b = b[0], a[1:], b[1:]

    def a_nous(ligne, bloc_nous=False):
        # une ligne vide d'un bloc changé qui porte nos lignes les suit : sinon elle ne serait jamais committée
        return bool(_numero_de_ligne(chemin, ligne) & ids) or (bloc_nous and not ligne.strip())

    def laisse(ligne):
        for n in sorted(_numero_de_ligne(chemin, ligne)) or ["sans numéro"]:
            autres[n] = autres.get(n, 0) + 1

    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == "equal":
            out.extend(a[i1:i2])
            continue
        bloc = any(_numero_de_ligne(chemin, x) & ids for x in a[i1:i2] + b[j1:j2])
        for ligne in a[i1:i2]:
            if a_nous(ligne, bloc):
                nous += 1
            else:
                out.append(ligne)
                laisse(ligne)
        for ligne in b[j1:j2]:
            if a_nous(ligne, bloc):
                out.append(ligne)
                nous += 1
            else:
                laisse(ligne)
    return (entete or "") + "".join(out), autres, nous


def _fusion_registre(tete, travail, ids):
    """`_fusion_lignes` pour le registre des findings (RM-898) : une entrée est à la task qui l'a trouvée, et à celle que
    son sort nomme. L'ordre est celui du disque. None : registre illisible."""
    avant, apres = porte.entrees(tete), porte.entrees(travail)
    if avant is None or apres is None or tete.strip() and not travail.strip():
        return None
    avant, apres, autres, nous, out = dict(avant), dict(apres), {}, 0, []

    def a_nous(*versions):
        return any(str(x.get("de")) in ids or str((x.get("sort") or {}).get("tache")) in ids for x in versions if x)

    for cle in list(apres) + [c for c in avant if c not in apres]:
        vieux, neuf = avant.get(cle), apres.get(cle)
        garde = neuf
        if vieux != neuf and a_nous(vieux, neuf):
            nous += 1
        elif vieux != neuf:
            garde = vieux
            de = str((neuf or vieux).get("de"))
            autres[de] = autres.get(de, 0) + 1
        if garde:
            out.append(garde)
    return porte.ecrire_entrees(out), autres, nous


def _lignes(n):
    return "%d ligne%s" % (n, "s" if n > 1 else "")


def _liste_autres(autres):
    def cle(n):
        return (n == "sans numéro", int(n) if n.isdigit() else 0)
    return ", ".join((audit.etiquette(n, audit.PREFIXE_COURANT) if n.isdigit() else n) + " (%s)" % _lignes(autres[n]) for n in sorted(autres, key=cle))


class RienACommitter(Erreur):
    """Aucune ligne changée ne porte les numéros demandés."""


def _numeros_demandes(dossier, ids):
    # #813 : `815` et `RM-815` sont le même numéro ; un autre préfixe que celui du projet est refusé
    prefixe = audit.fixer_prefixe(dossier)
    refs = [audit.ref_tache(i) for i in ids]
    if not ids or not all(refs) or any(r[0] and prefixe and r[0] != prefixe for r in refs):
        raise Erreur("commit : --ids attend des numéros de tâche (448 ou 448,450, ou RM-448 avec le préfixe du projet)")
    return {r[1] for r in refs}


def _dossiers_de_roadmap(racine, dossier):
    return {os.path.realpath(d) for d in (ob.trouver_roadmap(racine), ob.trouver_roadmap(dossier), dossier) if d}


def commit_lignes(dossier, ids, message):
    """Committe, dans les fichiers de roadmap du dossier, les seules lignes changées qui portent `ids` (#684) :
    le reste part tel qu'il est dans HEAD, les changements des autres lignes restent sur le disque, nommés au compte rendu.
    Écrit l'index sans toucher au dossier de travail ; ne pousse pas."""
    ids = _numeros_demandes(dossier, ids)
    if not message or not message.strip():
        raise Erreur("commit : -m attend un message")
    racine = _git(dossier, "rev-parse", "--show-toplevel").stdout.strip()
    pas_de_tete = _git(racine, "rev-parse", "--verify", "-q", "HEAD", ok=(0, 1)).returncode != 0
    if pas_de_tete:
        noms = _git(racine, "ls-files", "-z").stdout
    else:
        noms = _git(racine, "diff", "HEAD", "--name-only", "-z").stdout
    noms += _git(racine, "ls-files", "--others", "--exclude-standard", "-z").stdout
    # seuls les fichiers posés directement dans un dossier de roadmap en sont : une sauvegarde, dans un sous-dossier,
    # suivie ou non, .gitignore ou pas, n'en est jamais une (#738)
    dossiers = _dossiers_de_roadmap(racine, dossier)

    def dans_la_roadmap(n):
        return (os.path.basename(n) in FICHIERS_ROADMAP
                and os.path.realpath(os.path.dirname(os.path.join(racine, n))) in dossiers)
    fichiers = sorted({n for n in noms.split("\0") if n and dans_la_roadmap(n)})

    # #790 : la fiche d'un numéro demandé (`fiches/<id>.md`, à côté de la roadmap) part entière avec ses lignes.
    def fiche_a_nous(n):
        nom, ext = os.path.splitext(os.path.basename(n))
        parent = os.path.dirname(os.path.join(racine, n))
        return (ext == ".md" and nom in ids and os.path.basename(parent) == DOSSIER_FICHES
                and os.path.realpath(os.path.dirname(parent)) in dossiers)
    fiches = sorted({n for n in noms.split("\0") if n and fiche_a_nous(n)})
    indexes = [n for n in _git(racine, "diff", "--cached", "--name-only", "-z").stdout.split("\0")
               if n and os.path.basename(n) not in FICHIERS_ROADMAP and n not in fiches]
    if indexes:
        raise Erreur("l'index contient déjà d'autres fichiers (%s) : rien n'a été committé" % ", ".join(indexes))
    plans, autres_tot, nous_tot, illisibles = [], {}, 0, ""
    for chemin in fichiers:
        tete = "" if pas_de_tete else _git(racine, "show", "HEAD:" + chemin, ok=(0, 128)).stdout
        try:
            with open(os.path.join(racine, chemin), encoding="utf-8", newline="") as f:
                travail = f.read()
        except FileNotFoundError:
            travail = ""
        if os.path.basename(chemin) == REGISTRE_FINDINGS:
            lu = _fusion_registre(tete, travail, ids)
            if lu is None:
                illisibles = " %s illisible : laissé hors du commit, à réparer." % REGISTRE_FINDINGS
                continue
            contenu, autres, nous = lu
        else:
            contenu, autres, nous = _fusion_lignes(chemin, tete, travail, ids)
        for n, k in autres.items():
            autres_tot[n] = autres_tot.get(n, 0) + k
        if nous:
            nous_tot += nous
            plans.append((chemin, contenu))
    for chemin in fiches:
        try:
            with open(os.path.join(racine, chemin), encoding="utf-8", newline="") as f:
                plans.append((chemin, f.read()))
        except FileNotFoundError:
            _git(racine, "rm", "-q", "--cached", "--ignore-unmatch", "--", chemin)
    etiquette = ", ".join(_nom(i) for i in sorted(ids, key=int))
    if not plans:
        reste = " ; autres changements : " + _liste_autres(autres_tot) if autres_tot else ""
        raise RienACommitter("rien à committer pour %s : aucune ligne changée ne porte ce numéro%s%s" % (
            etiquette, reste, illisibles and "." + illisibles.rstrip(".")))
    for chemin, contenu in plans:
        sha = _git(racine, "hash-object", "-w", "--stdin", entree=contenu).stdout.strip()
        ls = _git(racine, "ls-files", "-s", "--", chemin).stdout.split()
        mode = ls[0] if ls else "100644"
        _git(racine, "update-index", "--add", "--cacheinfo", "%s,%s,%s" % (mode, sha, chemin))
    # Un fichier de roadmap indexé par une autre session, sans ligne à nous, revient à HEAD dans l'index : il ne part pas.
    deja = {n for n in _git(racine, "diff", "--cached", "--name-only", "-z").stdout.split("\0") if n}
    for chemin in sorted(deja - {c for c, _ in plans}):
        if pas_de_tete:
            _git(racine, "rm", "-q", "--cached", "--", chemin)
        else:
            _git(racine, "reset", "-q", "HEAD", "--", chemin)
    _git(racine, "commit", "-q", "-m", message)
    court = _git(racine, "rev-parse", "--short", "HEAD").stdout.strip()
    rapport = "Commit %s : %s (%s)." % (court, etiquette, _lignes(nous_tot))
    if autres_tot:
        rapport += " Laissé hors du commit, pas commité : %s." % _liste_autres(autres_tot)
    return rapport + illisibles


def _change(racine, sha, ids):
    """Vrai quand ce commit change une ligne de `ids`."""
    return any(l[:1] in "+-" and _numero_de_ligne("ROADMAP.md", l[1:]) & ids
               for l in _git(racine, "show", "--format=", "-U0", "--no-color", sha).stdout.split("\n"))


def _en_attente(racine, ids):
    """(les commits pas encore partis, ceux d'entre eux qui changent une ligne de `ids`)."""
    attente = _git(racine, "rev-list", "@{u}..HEAD", ok=(0, 128)).stdout.split()
    return attente, [sha for sha in attente if _change(racine, sha, ids)]


def _version_ecartee(racine, ids):
    """La dernière version de `ids` que la porte a mise de côté : l'envoi d'une autre session a pu avancer le dossier."""
    refs = _git(racine, "for-each-ref", "--sort=-committerdate", "--format=%(refname) %(committerdate:short)",
                "refs/roadmap/ecartees").stdout.splitlines()
    for ref, jour in (l.split(" ") for l in refs):
        if _change(racine, ref, ids):
            return (" Une version du %s a été mise de côté, celle en ligne ayant changé aussi : git -C %s show %s. Si c'est "
                    "la tienne, relis la ligne et refais ton changement." % (jour, shlex.quote(racine), ref))
    return ""


def _a_relire(dossier, racine, ids, ecartes, bloque):
    """Ce que la version d'en face a mis à la place des nôtres, et comment refaire."""
    noms = ", ".join(_nom(i) for i in sorted(ids, key=int))
    gardes = ["Ton commit est gardé sous refs/roadmap/ecartees/%s (git -C %s show refs/roadmap/ecartees/%s)."
              % (e["sha"], shlex.quote(racine), e["sha"]) for e in ecartes if e["mien"]]
    if bloque:
        return "\n".join(["Ta version de %s n'est pas en ligne, même si le disque la montre encore." % noms] + gardes + [
            "À faire : quand la ligne qui retient le dossier est enregistrée ou rendue par sa session, relance "
            "`commit --pousser` : il montrera la version en ligne, à reprendre."])
    lignes = ["La version en ligne l'emporte sur le disque : ton changement n'y est plus. %s, tel que maintenant :" % noms]
    for d in sorted(_dossiers_de_roadmap(racine, dossier)):
        for nom in FICHIERS_ROADMAP[:2]:
            for l in (audit._lire_fichier(os.path.join(d, nom)) or "").split("\n"):
                if _numero_de_ligne(nom, l) & ids:
                    lignes.append("  %s : %s" % (nom, l.rstrip("\r")))
    lignes += gardes
    lignes.append("À faire : relis ces lignes, refais le changement, puis relance `commit --pousser`, qui le recommitte.")
    return "\n".join(lignes)


def commit_et_pousser(dossier, ids, message):
    """RM-897 : `commit_lignes` puis la porte, sous le même verrou. Rend (code de la porte, ce qu'il faut en dire)."""
    with porte.verrou(dossier):
        # Les gardes de la porte avant le commit : un `git commit` conclurait la fusion ouverte d'une autre session.
        avant = porte.envoyer(dossier, pousser=False)
        if avant.etat == "refusee":
            return porte.CODES[avant.etat], avant.texte
        numeros = _numeros_demandes(dossier, ids)
        try:
            rapport = commit_lignes(dossier, ids, message)
            racine = _git(dossier, "rev-parse", "--show-toplevel").stdout.strip()
            miens = [_git(racine, "rev-parse", "HEAD").stdout.strip()] + _en_attente(racine, numeros)[1]
        except RienACommitter as e:
            racine = _git(dossier, "rev-parse", "--show-toplevel").stdout.strip()
            attente, miens = _en_attente(racine, numeros)
            if not attente:
                raise RienACommitter("%s%s" % (e, _version_ecartee(racine, numeros)))
            rapport = "Rien de neuf à committer : ce qui attendait part."
        r = porte.envoyer(dossier, miens=miens)
        dits = [avant.texte, rapport, r.texte or "Rien à pousser."]
        if any(e["mien"] for e in r.ecartes):
            dits.append(_a_relire(dossier, racine, numeros, r.ecartes, r.etat != "a_relire"))
        return porte.CODES[r.etat], "\n".join(x for x in dits if x)


def main(argv=None):
    import argparse
    p = argparse.ArgumentParser(prog="tasks.py", description="Tenir la roadmap au quotidien (#158).")
    sous = p.add_subparsers(dest="commande", required=True)
    c = sous.add_parser("context", help="rules, declarations, next id and tasks, as JSON")
    c.add_argument("dossier")
    r = sous.add_parser("match", help="the tasks on the same subject as an action, as JSON")
    r.add_argument("dossier")
    r.add_argument("--text", dest="texte", action="append", required=True)
    r.add_argument("--zone", action="append", help="a place the action touches (file, function, command, area); "
                                                   "repeat it, it applies to every --text (#320)")
    r.add_argument("--field", action="append", help="a field the action carries, key=value (client=Acme); repeat it, "
                                                    "it applies to every --text (#538)")
    lo = sous.add_parser("lots", help="the open tasks that should be poured into one another, as questions (#320)")
    lo.add_argument("dossier")
    gr = sous.add_parser("groupes", help="the open tasks of one theme that should be filed under one theme, as questions (#438)")
    gr.add_argument("dossier")
    m = sous.add_parser("prio-oui", help="the write operations that move prio:1, 2, 3 to prio:oui (#300), as JSON")
    m.add_argument("dossier")
    e = sous.add_parser("write", help="dry run of the operations, or write them with --apply")
    e.add_argument("dossier")
    e.add_argument("--operations", required=True)
    e.add_argument("--apply", dest="appliquer", action="store_true")
    e.add_argument("--json", dest="en_json", action="store_true", help="the bilan and its report as JSON")
    k = sous.add_parser("commit", help="commit only the roadmap lines that carry the given task ids (#684)")
    k.add_argument("dossier")
    k.add_argument("--ids", action="append", required=True, help="task numbers, 448 or 448,450; repeat it")
    k.add_argument("-m", dest="messages", metavar="MESSAGE", action="append", required=True,
                   help="the commit message; repeat it, each value is a paragraph, as in git commit (RM-830)")
    k.add_argument("--pousser", action="store_true",
                   help="then push through the single write gate (RM-897): exit 2 reread, 3 committed but not pushed")
    for s in (c, r, lo, gr, m, e):
        s.add_argument("--day", dest="jour", help="YYYY-MM-DD (today by default)")
        s.add_argument("--perso", default="~/.claude/roadmap-perso.json", help=argparse.SUPPRESS)
    args = p.parse_args(argv)
    try:
        if args.commande == "context":
            print(json.dumps(contexte(args.dossier, args.jour, args.perso), ensure_ascii=False, indent=2))
        elif args.commande == "commit":
            ids = [x.strip() for v in args.ids for x in v.split(",") if x.strip()]
            if args.pousser:
                code, dit = commit_et_pousser(args.dossier, ids, "\n\n".join(args.messages))
                print(dit, file=sys.stderr if code else sys.stdout)
                return code
            with porte.verrou(args.dossier):
                print(commit_lignes(args.dossier, ids, "\n\n".join(args.messages)))
        elif args.commande == "lots":
            print(json.dumps({"questions": lots(contexte(args.dossier, args.jour, args.perso))}, ensure_ascii=False, indent=2))
        elif args.commande == "groupes":
            print(json.dumps({"questions": groupes(contexte(args.dossier, args.jour, args.perso))}, ensure_ascii=False, indent=2))
        elif args.commande == "prio-oui":
            print(json.dumps(migration_prio(contexte(args.dossier, args.jour, args.perso)), ensure_ascii=False, indent=2))
        elif args.commande == "match":
            ctx = contexte(args.dossier, args.jour, args.perso)
            champs = {}
            for f in args.field or []:
                cle, egal, valeur = f.partition("=")
                if not egal or not cle.strip() or not valeur.strip():
                    raise Erreur("--field attend cle=valeur, pas %r" % f)
                champs[cle.strip()] = ",".join(x for x in (champs.get(cle.strip()), valeur.strip()) if x)
            print(json.dumps([rapprocher(ctx, t, zone=args.zone, champs=champs) for t in args.texte],
                             ensure_ascii=False, indent=2))
        else:
            maintenant = datetime.datetime.now()
            if args.jour:
                maintenant = datetime.datetime.combine(datetime.date.fromisoformat(args.jour), maintenant.time())
            ecrire(args.dossier, args.operations, args.appliquer, maintenant, args.en_json)
    except (Erreur, porte.Refus) as err:
        print("Refusé : %s" % err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
