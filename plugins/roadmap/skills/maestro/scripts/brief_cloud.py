#!/usr/bin/env python3
"""Brief d'une session cloud de Maestro : écrit sur la sortie standard le brief entier d'une ligne de roadmap
`lieu:cloud`, qui se suffit sans plugin (la session cloud n'en charge pas) : les lignes Mission, Fichiers (si le
plan de la spec cite des chemins) et Fini quand, `---`, la ligne recopiée, la branche, puis les règles de
`docs/session-cloud.md` par leur chemin (skill maestro, « Mode cloud », #408), et les réglages de session de la
personne pour ce projet (#449), que la VM ne reçoit pas du plugin.

  python3 brief_cloud.py DEPOT ID [--branche BRANCHE] [--reglages FICHIER] [--lot LETTRE] [--reprise] [--codex]

RM-910 : `--codex`, pour un départ en Codex cloud et sur demande explicite seulement, ajoute la règle de message, lue dans
`regle-message.md` à la racine du plugin. Jamais par défaut : Claude la reçoit du plugin, Codex au Mac de son hook.
Fichier absent ou vide : refus (code 2).

#793 : `--lot X` brief la session d'un lot d'une task en lots parallèles (`lots_paralleles.py`) : sa branche est celle
du lot (`<branche de la task>-lot-x`, que le panneau ne prend jamais pour la ligne), sa mission et sa PR disent le lot,
et la consigne du lot remplace celle d'une task menée d'un seul tenant. `--branche` reste la branche de la TASK, pour une
ligne pas encore prise. Refus (code 2) d'une task sans `après :`, d'une lettre absente ou déjà cochée.

RM-443 : `--reprise` brief la reprise d'une task arrêtée : la ligne tenue repart sur sa branche poussée, même sans
`lieu:cloud` (le brief la cite alors avec), et le brief dit de la récupérer au lieu de partir de `origin/main`.

#458 : Maestro pose sa carte cloud avant la prise, qui n'a lieu qu'au départ de la session (`prendre_cloud.py`) :
une ligne pas encore prise (sans `branche:`) se brief avec `--branche`, la branche que la prise posera ; la ligne
citée est celle qu'écrira la prise (`prendre_cloud.prendre`), et rien n'est écrit ici. #474 : sous la branche, la
consigne `REGLE_DEPART` fait pousser la branche dans la première minute, que le panneau guette pour prendre la ligne. Une ligne déjà prise garde sa
branche (`--branche` doit alors la redire).

Les réglages se lisent dans ~/.claude/reglages-session.json (ou FICHIER) comme le plugin les lit (sessionPrefs de
hooks/parse.ts) : les clés du haut, puis le bloc de `projets` dont la clé désigne DEPOT ; sans fichier, les défauts
(tout oui). Le panneau écrit la même ligne (cloudPrefsLine).

Une tâche de rendu se clôt à sa publication et sa preuve de fidélité part en tâche à part, « Prouver la fidélité
de #N » (#455) : chaque brief le rappelle en une ligne, et celui d'une telle tâche dit ce qu'elle attend (la capture
collée dans la session), le chantier de #N (son `spec:`, lu dans ROADMAP-fait.md ou ROADMAP.md) et son « Fini
quand » à elle : `fidelite.py verifier` vert, chaque écart confié à sa tâche de correctif. #671 : un brief ordinaire
rappelle aussi, en une ligne (`REGLE_PLANCHE`), qu'une forme à trouver passe par une planche de versions numérotées.

Lit DEPOT/roadmap/ROADMAP.md (ou DEPOT/ROADMAP.md) et, pour le nom du projet, DEPOT/.claude/roadmap.json (clé
« name », sinon le nom du dossier). Lecture seule. Code de retour 2 (message sur stderr) pour une ligne absente,
close, non prise sans `--branche` (le message propose la branche du panneau), prise par une autre branche ou sans
`lieu:cloud`, ou une roadmap introuvable. Code 4, « Autoriser le cloud » sur Off (RM-625, `cloud_permis.py`, lu dans
FICHIER s'il est donné) : rien sur la sortie standard, la raison et la voie du Mac sur stderr.

#490, #575 : la carte cloud porte `model` et `effort` (essai C du 2026-11-13, malgré la doc de start_session) : la ligne qui suit « Fini quand »
dit ce que porte la carte (la charge et le modèle de `reco_cloud.py`), et un paragraphe
« Ton modèle » redit la charge, puis la consigne #327 : chaque étape du plan chez un sous-agent Sonnet. Il ne demande
plus à la session de changer de modèle elle-même (#559 : `set_session_model` et `set_session_effort` manquent dans la
VM). Mêmes textes que `cloudBriefText` du panneau.

#559 : le compte rendu finit par un bloc de trois lignes que la personne colle dans Maestro (`REGLE_BLOC_DE_FIN`) :
l'état et la PR, le compte des findings avec la commande qui les relève, ce qui revient à Maestro.

#693, #720 : le brief porte la règle « Écrire à Maestro » (`REGLE_MAESTRO`), après le bloc de fin : une demande d'action
s'écrit en commentaire de la PR, le message direct à la session Maestro (`send_message`, deux temps) n'étant qu'un
doublon. Même texte que `cloudMaestroRule` du panneau.

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import datetime
import json
import os
import re
import sys

import cloud_permis  # noqa: E402
import documents_cloud
import lots_paralleles
import modeles
import numeros
import prendre_cloud
import reco_cloud
import suivi_cloud


FICHIER_REGLAGES = "~/.claude/reglages-session.json"
FICHIER_PERSO = "~/.claude/roadmap-perso.json"
# RM-910 : la règle de message, la même pour tout modèle ; `messageRule` du panneau lit ce même fichier.
FICHIER_REGLE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                             "regle-message.md")
DEFAUTS = {"questions": True, "adhd": True, "francais": True}
ENTETE_REGLAGES = "Tes réglages de session (lus au Mac au lancement"
FIN_ENTETE_REGLAGES = ") : "
CONSIGNE_REGLAGES = ". Leur consigne en cloud : `docs/session-cloud.md`, « La méthode et les réglages »."

TITRE_REGLE = "Ta règle de message, pour tout ce que lit la personne (RM-910) :"

PREUVE = re.compile(r"^Prouver la fidélité de (?:#|[A-Z]{2,4}-)(\d+)\b")
REGLE_RENDU = (
    "Un rendu codé d'après une maquette : ta ligne se clôt à sa publication et sa preuve de fidélité part en tâche "
    "à part, « Prouver la fidélité de #N » (#455), qui ne retient ni ta tâche ni aucune autre (docs/session-cloud.md, "
    "« Un chantier de rendu »)."
)
# #671 : une forme à trouver passe d'abord par une planche de versions numérotées, jamais par l'essai dans l'écran final.
REGLE_PLANCHE = (
    "Un choix de forme (graphique, carte, composant, mise en page d'un bloc) : d'abord le cahier des charges en trois "
    "lignes, confirmé ; puis une planche de 8 à 20 versions numérotées et titrées, mêmes données, une seule chose qui "
    "change, publiée et son lien donné, avant tout essai dans l'écran final ; deux refus sur le même sujet, on "
    "s'arrête (#671)."
)

# #758 : en cloud, publier un Artifact attend un clic de la personne ; l'ordre des outils et ce clic se disent au brief.
# #765 : ce clic vient d'une garde du moteur (source « MCP server policy »), pas de la liste allow ; ses cas, ici.
REGLE_ARTIFACT = (
    "Publier un Artifact (#758) : `edit_version` pour retoucher une page (le serveur remplace le texte, rien ne se "
    "renvoie), `publish_version` pour une page d'un seul fichier, `publish_files` en dernier recours (plusieurs "
    "fichiers, une image). En cloud, chacun attend un clic de la personne (« Allow once » seul) : une garde du "
    "moteur, que la liste allow du dépôt ne lève pas (#765), le retient toujours depuis un sous-agent, et dans tout "
    "tour qui n'a pas été ouvert par un message tapé par la personne dans ta session ; seule une retouche d'une "
    "page qui existe déjà passe sans clic dans un tour ouvert par elle. Publie toi-même, jamais par un sous-agent, "
    "une fois la page prête, pas à chaque retouche. Avant l'appel qui attend ce clic, poste sur ta PR un commentaire "
    "qui commence par « attend une réponse : accord pour publier <la page> » et dit le geste (ouvrir ta session, "
    "« Allow once ») : l'appel te fige, tu ne pourras plus le dire ; la page publiée, un commentaire "
    "« en cours : … » avec son lien."
)

# #733 : la méthode d'une session de code, la même que `CODE_METHOD` du brief du Mac, dite ici en entier : une tâche cloud
# code toujours dans un dépôt, quel que soit le `travail:` du projet, et la copie de docs/session-cloud.md d'un autre
# dépôt peut manquer (#645). Même texte que `CLOUD_METHOD_RULE` du panneau.
REGLE_METHODE = (
    "Ta méthode (#733), la même qu'au Mac, par l'outil Skill : `superpowers:writing-plans` avant la première "
    "édition d'un lot de plusieurs fichiers (spec et plan dans `docs/plans/<type>-<slug>/`, jamais "
    "`docs/superpowers/`) ; `superpowers:test-driven-development` pour un changement de comportement, le test rouge "
    "d'abord ; `superpowers:systematic-debugging` devant un bug ou un test rouge, avant tout correctif ; "
    "`superpowers:subagent-driven-development` pour les étapes du plan ; `roadmap:impact` avant ta première édition "
    "et sur tout ton diff avant « prête », puis `superpowers:verification-before-completion`, la commande lancée et "
    "sa sortie lue ; `superpowers:brainstorming` seulement si la personne est là pour répondre. Avant « prête », la "
    "relecture selon les fichiers changés (#737) : un écran web (HTML, CSS, composant React), "
    "`web-design-guidelines` ; un composant React ou Next.js, `vercel-react-best-practices` ; la base (SQL, Prisma, "
    "migrations), `supabase-postgres-best-practices` ; un accès, une API, une route ou un outil MCP, "
    "`security-review` ; une de ces skills absente de ta liste : relis à la main d'après ses règles et dis-le sous "
    "« Méthode ». Une retouche de doc "
    "ou d'une ligne s'en passe. Superpowers absent de ta liste de skills (`claude plugin list` : environnement sans "
    "le script d'installation) : applique leur méthode à la main et dis-le sous « Méthode »."
)

# #739 : le cadre d'une tâche d'optimisation (champ `optim:oui` de la ligne), après la méthode. Même texte que
# `OPTIM_FRAME_RULE` du panneau.
REGLE_OPTIM = (
    "Ta tâche est une optimisation (`optim:oui`, #739) : avant de coder, réécris ta mission en quatre points et montre-la dans ta ligne « Cadrage : », puis en tête de ta spec : le plafond, le gain que la demande vise sans le dire (souvent 10 %) ; le levier, ce qui donnerait un ordre de grandeur (10 à 100 fois), quitte à repenser le tout ; l'invariant dur, ce qui ne doit pas casser ; la preuve, la mesure avant et après, sur la même charge. Vise le levier, pas le plafond, et pars sans attendre de oui."
)
OPTIM_OUI = re.compile(r"\|\s*optim:oui\s*(?=[|\]`])")


def est_optim(ligne_brute):
    """La ligne brute porte le champ `optim:oui` (jumelle de `isOptimLine`)."""
    return OPTIM_OUI.search(ligne_brute) is not None

# #793 : la fin de `REGLE_LOTS`, mot pour mot celle de `LOTS_RULE` du panneau.
PHRASE_PARALLELE = (
    " Si la section « Lots » de ta fiche dit de quel lot dépend chacun (`— après : A`), la task est en lots parallèles "
    "(#793) : Maestro lance une session par lot, deux au plus ; tu ne mènes que le premier lot prêt, sans épingle ni "
    "réveil horaire, et tu laisses les suivants à Maestro."
)

# #774 : la consigne d'une task à lots (champ `lots:<n>/<n>` de la ligne), après le cadre d'optimisation. Même texte
# que `LOTS_RULE` du panneau.
REGLE_LOTS = (
    "Une task à lots (#774) : ta ligne porte `lots:` et tu mènes tous ses lots. Un lot est un résultat à livrer, pas une PR : au départ, une fois, décide par ta règle de découpage en combien de PR ils partent (une seule par défaut, chaque PR de plus avec sa raison écrite) ; une PR en porte un ou plusieurs, titrée « #N · <nom> · lots A, D et F (1/3) », ses lots puis son rang parmi tes PR. Ton plan dit pour chaque lot sa PR et sa preuve, et ne se fait pas valider : seuls ses vrais choix se posent, au cadrage. Pose alors le réveil horaire (`CronCreate`, `17 * * * *`, vérifié par `CronList` à chaque reprise) et ta liste d'étapes, une étape par PR, ses lots nommés ; le plugin épingle ta session et retire son épingle au dernier lot, ne le fais pas. Aucun plafond de quota : va jusqu'au bout. Pendant qu'une PR attend sa fusion, avance sur un lot qui n'en dépend pas. Un doute, tu le tranches et tu l'écris dans la PR ; une grosse découverte adapte les lots. Un geste de la personne s'écrit sur la task, « À toi · lot X : … » dans la section « Lots » de la fiche, avec `attend:`, et tu avances ailleurs ; tu ne t'arrêtes que si tous les lots restants attendent la personne. Sous Maestro, tu ne fusionnes pas : le gardien le fait à chaque PR et lance `lot-done` (skill `tasks`) pour chaque lot qu'elle porte, sans clore la ligne ; seul, tu fusionnes et lances `lot-done` toi-même. Ne clos la ligne et n'archive ta session qu'au dernier lot."
    + PHRASE_PARALLELE
)
LOTS_CHAMP = re.compile(r"\|\s*lots:\d+/\d+\s*(?=[|\]`])")


def est_lots(ligne_brute):
    """La ligne brute porte un champ `lots:<n>/<n>` (jumelle de `isLotsLine`)."""
    return LOTS_CHAMP.search(ligne_brute) is not None


# RM-844 : les critères de fin, juste avant la règle du bloc qui y répond ; mot pour mot `CLOUD_CRITERIA_RULE` du panneau
# (hooks/lecture.ts).
REGLE_CRITERES = (
    "Tes critères de fin, quand ta task change du code : avec ta ligne « Cadrage », écris un à six critères, chacun "
    "un résultat qu'on constate de dehors, et où il se prouve (essai réel, test, vrai compte, appareil, la personne) "
    "; un seul pour un petit changement, aucun pour une doc, une règle ou des tests seuls. Compte les cas limites "
    "que tes données touchent et ce que le changement ne doit jamais faire. Une preuve hors de ta portée se dit là, "
    "pas à la fin. Tu peux en ajouter, jamais en retirer sans le oui de la personne. Avant « prête », sers-toi de ce "
    "que tu as changé comme la personne s'en servira ; la puce « Essayé en vrai » du compte rendu dit ce que tu as "
    "lancé et vu, ou pourquoi tu n'as pas pu, puis répond à chaque critère : vu en vrai, testé ou pas prouvé, avec "
    "sa preuve. Dessous, le repli « Tests lancés » nomme chaque fichier de test lancé : `tests_lances.py`, dont ta "
    "carte d'impact donne la commande, lance tes tests, écrit ce repli et passe le contrôle du gardien ; « prête » "
    "attend son code 0. Sans la puce, ou avec un test de la carte d'impact absent du repli, ta PR te revient avant la "
    "fusion."
)

# #537 : le bloc fixe qui ouvre le compte rendu « prête », que Maestro lit sans ouvrir la session. `REGLE_BLOC` est la
# ligne du brief, mot pour mot celle du panneau (`CLOUD_REPORT_BLOCK_RULE`, hooks/parse.ts). `BLOC` est son gabarit,
# tel que le définit `reportBlockLines` du plugin et que le citent docs/session-cloud.md et la skill maestro
# (`%(qui)s` : la personne, sous son nom) ; `test_brief_cloud.py` compare les quatre.
REGLE_BLOC = (
    "Ton compte rendu « prête » s'ouvre, sous sa première phrase, par le bloc fixe que Maestro lit sans ouvrir ta "
    "session (#537) : la ligne `**Compte rendu**`, puis sept puces, toutes, dans cet ordre : PR (son numéro et sa "
    "tête), Tests (chaque commande, verte ou rouge, son compte), Essayé en vrai (ce qui a été lancé et vu, puis "
    "chaque critère), Écarts au brief, Pour Maestro, Pour la personne "
    "(sous son nom), Méthode (les reprises qu'on t'a demandées sur cette PR, tes skills, ce que tu as sauté) ; une puce sans rien "
    "à dire le dit d'un mot. La puce Méthode et les comptes de ta session, qui meurent avec ta VM, sortent tout faits "
    "de `python3 <dossier de la skill roadmap:impact>/../tasks/scripts/mesures.py session` (#732), à lancer "
    "juste avant ; sans ce script, écris la puce à la main. Son gabarit : "
    "`docs/session-cloud.md`, « Le bloc fixe du compte rendu »."
)
BLOC = (
    "**Compte rendu**",
    "- **PR** : #<numéro>, tête <sha court>",
    "- **Tests** : <chaque commande, verte ou rouge, son compte de tests passés sur lancés>",
    "- **Essayé en vrai** : <ce que tu as lancé et vu, ou pourquoi tu n'as pas pu ; une doc ou des tests seuls : « sans code »> ; dessous, une sous-puce par critère de fin : <le critère> : vu en vrai, testé ou pas prouvé, <sa preuve>",
    "- **Écarts au brief** : <ce que le brief demandait et qui manque ou diffère, et pourquoi>",
    "- **Pour Maestro** : <ce qui lui revient en plus de la fusion : une ligne pas prise, un fichier à régénérer>",
    "- **Pour %(qui)s** : <son geste ou son choix, avec où et comment>",
    "- **Méthode** : <N> reprise(s) ; skills : <celles que tu as lancées> ; sauté : <rien, ou l'étape sautée et pourquoi>",
)

# #639 : la puce « Pour la personne » ne demande jamais un geste du gardien ou de Maestro ; mot pour mot
# `CLOUD_PERSON_BULLET_RULE` du panneau (hooks/parse.ts).
REGLE_POUR_PERSONNE = (
    "La puce « Pour <la personne> » de ton compte rendu ne demande jamais un geste du gardien ou de Maestro (#639) : "
    "ni fusion, ni « Ready for review », ni vérification de déploiement, ni publication, ni suppression de branche, "
    "ni build ; ces gestes vont dans « Pour Maestro ». Avant tout conseil sur ta PR, relis ses commentaires : une PR "
    "que le gardien ou Maestro dit « retenue » ne se propose plus à la fusion, et ton compte rendu dit ce qui la retient."
)

# #745 : la langue (quand le réglage français est oui) et le relais jamais demandé à la personne ; mot pour mot
# `CLOUD_LANGUAGE_RULE` et `CLOUD_RELAY_RULE` du panneau (hooks/lecture.ts).
REGLE_LANGUE = (
    "Ta langue (#745) : tu écris en français d'un bout à l'autre, réponses, comptes rendus, commentaires "
    "de PR et boîte de fin compris ; une erreur de l'app, d'un outil ou de GitHub en anglais ne change "
    "pas ta langue : cite-la telle quelle dans un bloc de code, puis continue en français."
)
REGLE_RELAIS = (
    "Tes relais (#745) : ne demande jamais à la personne de transmettre, coller ou relayer un message, "
    "une PR ou une demande à Maestro ou au gardien : le panneau du Mac lit ta PR dans le dépôt de ce "
    "brief et les réveille seul, et ta demande va dans un commentaire de ta PR (« Écrire à Maestro » plus "
    "bas). Pour une PR de ce dépôt, ni message prêt à coller, ni carte `confirm_repository_trust`, ni "
    "promesse de l'une ou de l'autre."
)

# #757 : une session cloud ne lance ni ne propose jamais de session (#132 étendu au cloud) ; son idée part en finding
# dans sa PR, Maestro ouvre la ligne et pose la carte. Mot pour mot `CLOUD_LAUNCH_RULE` du panneau (hooks/lecture.ts).
REGLE_LANCEMENT = (
    "Tes lancements (#757) : tu ne lances ni ne proposes jamais de session, ni carte `start_session` ni carte "
    "`spawn_task`, même si la personne te le demande : sous Maestro, une seule génération ; une session lancée "
    "par toi serait une petite-fille de Maestro, que l'archivage de ta session emporterait. Une idée hors de ta "
    "tâche s'écrit en ligne de finding dans un commentaire de ta PR (`> **Hors de ma tâche :** finding · idée · "
    "<lieu> · <ce qui a été vu>`) ; Maestro la relève, ouvre sa ligne et pose la carte, et la nouvelle session "
    "est sa fille directe. Si la personne te demande « lance … », réponds-lui que tu le transmets à Maestro par "
    "ta PR, écris le finding et, dans le même commentaire, `Pour Maestro : lancement demandé par <la personne> : "
    "<l'idée>` : Maestro pose alors la carte sans le lui redemander."
)

# RM-443 : jamais d'add_repo depuis la VM. Mot pour mot `CLOUD_OTHER_REPO_RULE` du panneau (hooks/lecture.ts).
REGLE_AUTRE_DEPOT = (
    "Un autre dépôt : n'appelle jamais `add_repo`, même si un refus de GitHub te le conseille : la personne verrait une demande d'accès à cliquer. Continue sans lui, finis ton travail sur des cas simulés, et écris sous « Pour Maestro » la commande exacte à lancer au Mac pour la preuve réelle, avec le résultat attendu."
)

# #761 : tout fait pour Maestro dit à la personne part aussi sur la PR ; une fusion faite à la demande de la personne est
# suivie du commentaire qui réveille. Mot pour mot `CLOUD_OFF_PR_RULE` du panneau (hooks/lecture.ts).
REGLE_HORS_PR = (
    "Rien hors de ta PR (#761) : tout fait pour Maestro que tu dis à la personne (une fusion faite, une ligne à "
    "clore, une mise en ligne ou une publication à faire ou à vérifier, un reste à faire) part aussi, dans le même "
    "tour, en commentaire de ta PR : Maestro ne lit pas ta conversation. La fusion revient au gardien ; si la "
    "personne te demande de fusionner toi-même, fais-le, puis poste aussitôt sur ta PR un commentaire qui commence "
    "par « attend une réponse : clôture de la ligne #N par Maestro, PR fusionnée par moi à la demande de <la "
    "personne> » et finit par `Pour Maestro : …` avec tout ce qui reste ; ce commentaire réveille Maestro ou le "
    "gardien. Le plugin de la VM relit chaque fin de tour et fait reprendre celle qui dit un tel fait sans l'avoir "
    "posté."
)

# RM-857 (BBR, 2026-12-25, cas d'AB-918) : une vérification utile et sans effet au dehors se fait, elle ne se propose pas ;
# dite ici parce que le plugin n'est pas toujours dans la VM. Mot pour mot `CLOUD_CHECK_RULE` du panneau (hooks/lecture.ts).
REGLE_VERIFIER = (
    "Tes vérifications et ton découpage. Une lecture, un contrôle ou une vérification que ton travail rend "
    "utile, sans effet au dehors (rien d'envoyé, de dépensé, de supprimé ni d'écrit en production), se "
    "fait dans le tour, puis son résultat se dit ; un petit correctif dans les fichiers de ta task aussi."
    " Jamais « réponds X et je commence », ni deux options dont l'une est ta recommandation sans risque. "
    "Le découpage de ta task est à toi, dès le cadrage, et vise le plus rapide sans erreur : en bloc, une seule PR "
    "par défaut, quelle que soit sa taille. Coupe seulement un morceau qui sert ou débloque sans les autres et doit "
    "sortir avant, qui attend une personne ou qui porte un risque à isoler (permissions, effacement, migration). "
    "Mêmes fichiers, même PR ; un morceau de moins de 200 lignes se joint à un autre, sauf urgence. Les morceaux aux "
    "fichiers distincts se codent en même temps par des sous-agents, sur une branche testée une fois. Dis-le en une "
    "ligne et commence (« 8 résultats, une PR ») ; si tu coupes, écris ta raison avec (« 2 PR, car la migration se "
    "teste seule ») : Maestro renvoie un découpage sans raison. À « plus simple ? », réponds et applique ta réponse "
    "dans le même tour. Une vraie question qui ne touche qu'un morceau ne retient pas les autres : pose-la à côté, "
    "commence par ce qui n'en dépend pas. "
    "Attendent toujours la personne : retirer ce qui a été demandé ou validé, un choix visuel pas encore validé, une dépense ou une campagne, un "
    "message en son nom, un secret, une suppression sans retour, les permissions de Claude ; une vraie "
    "tâche à part reste un finding."
)

# #639 (F98) : le titre de la PR, « #N · NOM » ; mot pour mot `cloudPrTitleRule` du panneau.
REGLE_TITRE_PR = (
    "Titre ta PR « #%(id)s · %(nom)s » (#639) : « # », le numéro de ta tâche, puis son nom ; "
    "jamais « N · … » ni « … (id:N) »."
)
# #813 : avec un préfixe de projet, la tâche se nomme « RM-813 » partout, jamais « #813 ».
REGLE_TITRE_PR_PREFIXE = (
    "Titre ta PR « %(id)s · %(nom)s » (#639, #813) : le numéro de ta tâche avec son préfixe, puis son nom ; "
    "jamais « #N · … », « N · … » ni « … (id:N) »."
)
NOM_DE_LIGNE = re.compile(r"\|\s*nom:([^|`]+?)\s*(?=\||`)")


def nom_de_ligne(brut, libelle):
    """Le `nom:` de la ligne brute, sinon son libellé sans point final (jumelle de `lineNameOf`)."""
    m = NOM_DE_LIGNE.search(brut)
    return m.group(1) if m else libelle.rstrip(".")


def regle_titre_pr(ident, nom, prefixe=None):
    if prefixe:
        return REGLE_TITRE_PR_PREFIXE % {"id": numeros.etiquette(ident, prefixe), "nom": nom}
    return REGLE_TITRE_PR % {"id": ident, "nom": nom}


# #474 : la branche poussée au départ, le panneau la voit sur origin et prend la ligne sans attendre que Maestro se
# réveille ; `briefBranchOf` de hooks/prise-cloud.ts lit la branche dans la phrase « Travaille sur la branche … ».
REGLE_DEPART = (
    "Pousse cette branche dans ta première minute, avant tout autre geste qui dure : `git commit --allow-empty -m "
    "\"Départ de la session cloud\"` puis `git push -u origin %(branche)s`. C'est ce départ que voit le panneau du Mac "
    "pour prendre ta ligne (#474)."
)


# #490 : le modèle de la tâche, dit dans le brief (la carte cloud ne le porte pas).
OPTIONS_SUITE = ", portés par la carte (#575) : rien à choisir dans Options."
CONSIGNE_327 = (
    "Économie (#327) : le cadrage, la spec et le plan se font ici ; chaque étape du plan part chez un sous-agent avec "
    "`model: \"sonnet\"` passé à l'outil Agent. Tu relis le diff de chaque étape et reprends la main sur un test rouge "
    "qui résiste à deux essais."
)
NOMS_CHARGES = {"retouche": "une retouche", "normale": "une tâche normale", "lourde": "une tâche lourde"}

# #642 (F154 de Splitmybill) : la demande de permission d'un sous-agent part à l'app de la personne, pas à la session,
# et y attend sans limite ; la session la voit (notice, `pending_actions` de get_session) et `TaskStop` la retire.
# Même texte que `CLOUD_SUBAGENT_RULE` du panneau ; le détail : docs/session-cloud.md et la note du chantier.
REGLE_SOUS_AGENT = (
    "Un sous-agent bloqué sur une permission (#642) : sa demande part à l'app de la personne, pas chez toi, et y "
    "attend sans limite ; aucun message ne l'accorde, et le sous-agent ne sait pas qu'il a attendu. Un geste "
    "irréparable ne pose plus de carte : le garde du dépôt le refuse et donne la commande à écrire, que le "
    "sous-agent suit seul. Seule la carte native de Claude Code (un `rm` large, un outil MCP hors de la liste "
    "`allow`, la publication d'un Artifact) peut encore l'arrêter : une étape qui en a besoin reste chez toi. Dès "
    "la notice « … is waiting for permission » (ou un `agent_id` dans les `pending_actions` de `get_session` sans "
    "`session_id`), dis la commande et pourquoi dans un commentaire de ta PR qui commence par « attend une "
    "réponse : permission … » ; sans réponse quand le reste est fait, arrête le sous-agent (`TaskStop`, qui "
    "retire sa demande) et fais l'étape toi-même sans cette commande, ou reste « attend une réponse ». Aucun "
    "sous-agent en cours ni en attente avant « prête ». Un réglage qui élargit les permissions se propose à la "
    "personne par le formulaire, avec ce qu'il ouvre exactement, jamais écrit par toi. Détail : "
    "`docs/session-cloud.md`, « Un sous-agent bloqué sur une permission »."
)


def ligne_options(mots):
    return "Options de la carte (#490) : " + mots + OPTIONS_SUITE


# #496, #559, RM-906 : le bloc de fin que lit Maestro, sur la PR seulement, même texte que `cloudEndBlockRule` du panneau. Sa
# première ligne reste celle de #496, la seule que lit le panneau ; les findings n'y sont qu'en compte et en commande.
REGLE_BLOC_DE_FIN = (
    "Ton compte rendu « prête », « bloquée » ou « attend une réponse » (dernier commentaire de ta PR, jamais ton "
    "message de fin) finit par un bloc de trois lignes que lit Maestro, rien après lui : `#%s prête à fusionner, PR "
    "<numéro>` (ou « bloquée », « attend une réponse »), que le panneau du Mac lit aussi ; puis `Findings : <n> à "
    "relever (findings.py relever --pr <numéro>)` ou `Findings : aucun` ; puis `Pour Maestro : <ce qui lui revient>` "
    "ou `Pour Maestro : rien`. Tes findings n'y sont qu'en compte et en commande, jamais recopiés : ta PR reste leur "
    "seule source."
)


def regle_bloc_de_fin(ident, prefixe=None):
    if prefixe:
        return REGLE_BLOC_DE_FIN.replace("`#%s", "`%s") % numeros.etiquette(ident, prefixe)
    return REGLE_BLOC_DE_FIN % ident


# #303, #710 : le cadrage de départ de la session cloud, dit avant son premier geste qui écrit. Même texte que
# `CLOUD_CADRAGE_RULE` du panneau.
REGLE_CADRAGE = (
    "Ton cadrage de départ (#303, #710), avant ton premier geste qui écrit (le commit vide du départ mis à part) "
    ": relis ta ligne, sa spec et ce brief. Rien d'ambigu : dis-le en une ligne, « Cadrage : rien à trancher, je "
    "pars sur … » ; sinon un seul formulaire (AskUserQuestion) d'une à quatre questions, ta recommandation en "
    "premier, puis l'accord en une ligne « Cadrage : … ». Une question évidente, sous-entendue ou déjà tranchée "
    "quelque part (la ligne, sa fiche, sa spec, `docs/decisions.md` et `docs/decisions/`, la mémoire du "
    "projet) ne se pose pas. Un vrai choix structurel se pose : la réponse change vraiment le travail, on "
    "n'en a jamais parlé et rien de "
    "lisible n'y répond ; dans le doute sur son importance, demande. Un point ouvert (« à affiner avec … », « à "
    "trancher ») se pose toujours, la ligne seule ne suffit pas. La réponse se donne ici, dans ta session. Le "
    "formulaire est obligatoire sur un point ouvert. Écris aussi ta ligne « Cadrage : … » (ou « attend une "
    "réponse : cadrage … ») dans ton premier commentaire de PR : le Mac relance par un commentaire une PR qui a "
    "travaillé sans elle, et le plugin, s'il est installé dans ta VM, refuse ton premier geste qui écrit tant "
    "qu'elle n'est pas dite."
)


# #709 : à la fusion, l'app dit à la session qu'elle est désabonnée et que c'est l'issue finale ; elle prenait cela pour
# la fin et ratait le commentaire de clôture, posté après. Même texte que `cloudCloseRule` du panneau.
REGLE_CLOTURE = (
    "La fin de ta session (#709) : à la fusion de ta PR, l'app te dit que tu es désabonnée et que c'est l'issue "
    "finale ; ce n'est pas la fin de ta tâche, ta ligne se clôt après, par le commentaire « ligne close par Maestro "
    "… » sur ta PR. Sur cet événement, dans ce tour : réabonne-toi (`subscribe_pr_activity`, qui accepte une PR "
    "fusionnée), puis pose un rappel `send_later` de 15 min nommé « #%s · clôture ». À chaque rappel, relis les "
    "commentaires de ta PR (`gh api repos/<dépôt>/issues/<PR>/comments`) : le commentaire de clôture trouvé, fais "
    "la fin en deux tours (#779) : dans ce tour, ton dernier commentaire de PR, puis un rappel `send_later` d'une "
    "minute nommé « #%s · archivage », dont le message commence par ce nom, puis ton récap ✅, la dernière chose du tour, après ton dernier outil (un "
    "texte écrit avant un outil est gardé comme réflexion, et l'archivage coupe le tour) ; au rappel, au tour "
    "suivant, `archive_session` sur toi-même, rien d'autre (docs/session-cloud.md, « La fin d'une tâche ») ; sinon, repose le rappel, d'une heure, 24 h au plus après la fusion, puis dis-le dans un "
    "dernier commentaire et arrête-toi."
    " Ne supprime aucun rappel ni tâche planifiée, pas même le tien, à la fin comme avant (#765) : la suppression "
    "demande un clic à la personne et retient ta session ; un rappel encore posé se laisse."
)


def regle_cloture(ident, prefixe=None):
    if prefixe:
        n = numeros.etiquette(ident, prefixe)
        return REGLE_CLOTURE.replace("« #%s", "« %s") % (n, n)
    return REGLE_CLOTURE % (ident, ident)


# #693, #720 : la PR est la voie vers Maestro, la seule qui arrive toujours : une demande d'action s'écrit en commentaire
# de la PR (« attend une réponse : … » réveille Maestro par le panneau, sinon « Pour Maestro »), le message direct
# (`send_message`) n'étant qu'un doublon, Remote Control étant éteint d'ordinaire chez Maestro. Mot pour mot
# `cloudMaestroRule` du panneau (`hooks/parse.ts`).
REGLE_MAESTRO = (
    "Écrire à Maestro (#693, #720) : ta PR est ta voie vers Maestro, la seule qui arrive toujours. Une demande "
    "d'action (ouvrir une task, trancher, fusionner) s'écrit dans un commentaire de ta PR : si tu ne peux pas "
    "avancer sans sa réponse, ce commentaire commence par « attend une réponse : … », que le panneau du Mac lit "
    "pour réveiller Maestro ; sinon elle va dans « Pour Maestro » de ton compte rendu, qu'il relit à chaque "
    "passage. Il te répond par commentaire de la même PR. Pas encore de PR : ouvre-la tout de suite vers main, en "
    "brouillon, sur ta branche poussée (le commit de départ suffit), puis commente. Le message direct n'est qu'un "
    "doublon, jamais à la place du commentaire : il n'arrive que si ta session Maestro, « %(projet)s », est "
    "suivie par Remote Control, éteint d'ordinaire. Pour l'essayer : l'outil `send_message` du serveur "
    "`claude-code-remote`, d'abord `session_name: \"%(projet)s\"` et ton message sans `session_id` (rien ne part, "
    "il rend les sessions de ce titre), puis, sur la seule ligne à `exact_title` vrai, le même message avec son "
    "`session_id` et ce `session_name`. Aucune ligne, ou un refus : ton commentaire suffit, n'insiste pas ; seule "
    "une PR dans un autre dépôt que celui du projet (le panneau ne la lit pas) demande en plus de donner à la "
    "personne le message prêt à coller dans Maestro, dans un bloc de code. Un refus qui demande son accord "
    "(`elevated_session_untrusted_device`) : pose la carte `confirm_repository_trust` avec son `content_digest` "
    "seulement si ta PR vit dans un autre dépôt, puis renvoie une fois. Détail : `docs/session-cloud.md`, « "
    "Écrire à Maestro »."
)


def regle_maestro(projet):
    return REGLE_MAESTRO % {"projet": projet}


class ErreurLigne(Exception):
    """La ligne demandée ne se lance pas en cloud."""


def nom_projet(depot):
    try:
        with open(os.path.join(depot, ".claude", "roadmap.json"), encoding="utf-8") as f:
            nom = json.load(f).get("name")
        if isinstance(nom, str) and nom.strip():
            return nom.strip()
    except (OSError, ValueError, AttributeError):
        pass
    return os.path.basename(os.path.abspath(depot))


def origine_github(depot):
    """`owner/repo` de l'origine git du dossier ; vide sans origine GitHub."""
    m = suivi_cloud.ADRESSE_GITHUB.match(documents_cloud._git(depot, "remote", "get-url", "origin"))
    return "%s/%s" % (m.group(1), m.group(2)) if m else ""


def ligne_de(depot, ident):
    """La ligne ouverte #ident de DEPOT, lue (ErreurLigne si absente ou close), sans rien exiger de sa prise."""
    for rel in ("roadmap/ROADMAP.md", "ROADMAP.md"):
        chemin = os.path.join(depot, rel)
        if os.path.isfile(chemin):
            break
    else:
        raise ErreurLigne("roadmap introuvable dans %s" % depot)
    with open(chemin, encoding="utf-8") as f:
        for brut in f.read().splitlines():
            ligne = suivi_cloud.lire_ligne(brut)
            if ligne and ligne["cles"].get("id") == str(ident):
                if ligne["close"]:
                    raise ErreurLigne("#%s : ligne close" % ident)
                return ligne
    raise ErreurLigne("#%s : ligne absente de %s" % (ident, rel))


def trouver_ligne(depot, ident, branche=None, aujourdhui=None, reprise=False):
    """(chemin relatif de la roadmap, ligne lue, prise ou non) ; ErreurLigne si elle ne se lance pas en cloud.
    Une ligne pas encore prise rend la ligne qu'écrira la prise à `branche` (#458), sans rien écrire ; `reprise`
    (RM-443) accepte de même une ligne tenue sans `lieu:cloud`, sur la branche qu'elle tient."""
    for rel in ("roadmap/ROADMAP.md", "ROADMAP.md"):
        chemin = os.path.join(depot, rel)
        if os.path.isfile(chemin):
            break
    else:
        raise suivi_cloud.ErreurDepot("roadmap introuvable dans %s" % depot)
    with open(chemin, encoding="utf-8") as f:
        texte = f.read()
    for brut in texte.splitlines():
        ligne = suivi_cloud.lire_ligne(brut)
        if ligne and ligne["cles"].get("id") == str(ident):
            break
    else:
        raise ErreurLigne("#%s : ligne absente de %s" % (ident, rel))
    c = ligne["cles"]
    if ligne["close"]:
        raise ErreurLigne("#%s : ligne close" % ident)
    # RM-443 : la branche entre dans les commandes du brief ; un nom douteux n'y va jamais (jumelle d'`isPlainBranch`).
    nom = c.get("branche") or branche
    if nom and not prendre_cloud.nom_simple(nom):
        raise ErreurLigne("#%s : nom de branche inattendu (%s) ; corrige %s, puis relance"
                          % (ident, nom, "`branche:`" if c.get("branche") else "`--branche`"))
    if not c.get("branche"):
        if not branche:
            propre = prendre_cloud.branche_cloud(c.get("nom") or ligne["libelle"], ident)
            raise ErreurLigne("#%s : ligne non prise : passe --branche %s (la branche que la prise posera au départ "
                              "de la session)" % (ident, propre))
        try:
            _, prise = prendre_cloud.prendre(texte, str(ident), branche,
                                             aujourdhui or datetime.date.today().isoformat())
        except prendre_cloud.ErreurPrise as e:
            raise ErreurLigne(str(e))
        return rel, suivi_cloud.lire_ligne(prise), False
    if not c.get("qui"):
        raise ErreurLigne("#%s : ligne non prise (qui: et branche: attendus)" % ident)
    if branche and branche != c["branche"]:
        raise ErreurLigne("#%s : ligne déjà prise par %s, pas par %s" % (ident, c["branche"], branche))
    if c.get("lieu") != "cloud":
        if not reprise:
            raise ErreurLigne("#%s : pas de lieu:cloud ; pour reprendre en cloud la branche %s qu'elle tient, poussée : "
                              "--reprise" % (ident, c["branche"]))
        _, prise = prendre_cloud.prendre(texte, str(ident), c["branche"], aujourdhui or datetime.date.today().isoformat())
        return rel, suivi_cloud.lire_ligne(prise), False
    return rel, ligne, True


def chantier_de(depot, rel, ident):
    """Le `spec:` de la ligne #ident, lue dans la roadmap puis dans ROADMAP-fait.md à côté ; None sinon."""
    dossier = os.path.dirname(rel)
    for nom in ("ROADMAP.md", "ROADMAP-fait.md"):
        try:
            with open(os.path.join(depot, dossier, nom), encoding="utf-8") as f:
                texte = f.read()
        except OSError:
            continue
        for brut in texte.splitlines():
            ligne = suivi_cloud.lire_ligne(brut)
            if ligne and ligne["cles"].get("id") == str(ident):
                return ligne["cles"].get("spec") or None
    return None


def fichiers_du_plan(depot, spec):
    """Les chemins que cite le plan de la spec entre accents graves, sans doublon, dans l'ordre."""
    try:
        with open(os.path.join(depot, spec, "plan.md"), encoding="utf-8") as f:
            return chemins_cites(f.read())
    except OSError:
        return []


def chemins_cites(texte):
    """Les chemins cités entre accents graves d'un plan, sans doublon, dans l'ordre (jumelle de `planFiles`, #510)."""
    vus = []
    for m in re.finditer(r"`([^`\n]+)`", texte):
        t = m.group(1)
        if re.search(r"\s", t) or ":" in t:
            continue
        if ("/" in t or re.search(r"\.\w{1,5}$", t)) and t not in vus:
            vus.append(t)
    return vus


def _booleens(bloc):
    if not isinstance(bloc, dict):
        return {}
    return {k: v for k, v in bloc.items() if k in DEFAUTS and isinstance(v, bool)}


def _dossier(cle, maison):
    if cle.startswith("~/"):
        cle = maison.rstrip("/") + "/" + cle[2:]
    return cle.rstrip("/")


def reglages(depot, fichier=None, maison=None):
    """(réglages du projet DEPOT, True si le fichier est illisible), comme sessionPrefs du plugin."""
    maison = maison if maison is not None else os.path.expanduser("~")
    fichier = fichier or os.path.expanduser(FICHIER_REGLAGES)
    prefs = dict(DEFAUTS)
    try:
        with open(fichier, encoding="utf-8") as f:
            texte = f.read()
    except OSError:
        return prefs, False
    try:
        brut = json.loads(texte)
    except ValueError:
        return prefs, True
    if not isinstance(brut, dict):
        return prefs, False
    prefs.update(_booleens(brut))
    projets = brut.get("projets")
    if isinstance(projets, dict):
        ici = os.path.abspath(depot).rstrip("/")
        for cle, bloc in projets.items():
            if isinstance(cle, str) and _dossier(cle, maison) == ici:
                prefs.update(_booleens(bloc))
    return prefs, False


def nom_de_la_personne(fichier=None, maison=None):
    """Le premier nom de `me` dans roadmap-perso.json (comme `personNamed` du plugin) ; '' sans fichier lisible."""
    if fichier is None:
        fichier = (maison.rstrip("/") + "/" + FICHIER_PERSO[2:]) if maison is not None else os.path.expanduser(FICHIER_PERSO)
    try:
        with open(fichier, encoding="utf-8") as f:
            brut = json.load(f)
    except (OSError, ValueError):
        return ""
    me = brut.get("me") if isinstance(brut, dict) else None
    if isinstance(me, str):
        me = [me]
    for nom in me if isinstance(me, list) else []:
        if isinstance(nom, str) and nom.strip():
            return nom.strip()
    return ""


def ligne_reglages(prefs, illisible=False, qui=None):
    """La ligne des réglages, comme `cloudPrefsLine` du plugin ; `qui` (le nom de la personne) s'ajoute à l'en-tête."""
    oui = lambda b: "oui" if b else "non"  # noqa: E731
    return ((ENTETE_REGLAGES + (", pour " + qui if qui else "") + FIN_ENTETE_REGLAGES) + "questions en formulaire %s, mode ADHD %s, français %s"
            % (oui(prefs["questions"]), oui(prefs["adhd"]), oui(prefs["francais"]))
            + (" (fichier des réglages illisible : réglages par défaut)" if illisible else "")
            + CONSIGNE_REGLAGES)


def regle_de_message(fichier=None):
    """Le texte de la règle de message (RM-910), jumelle de `messageRule` ; ErreurLigne si le fichier manque ou est vide."""
    chemin = fichier or FICHIER_REGLE
    try:
        with open(chemin, encoding="utf-8") as f:
            texte = f.read().strip()
    except (OSError, UnicodeDecodeError):
        texte = ""
    if not texte:
        raise ErreurLigne("règle de message introuvable : %s" % chemin)
    return texte


def construire(depot, ident, fichier_reglages=None, maison=None, branche=None, aujourdhui=None, fichier_perso=None,
               lot=None, reprise=False, codex=False):
    return texte_brief(entree_brief(depot, ident, fichier_reglages, maison, branche, aujourdhui, fichier_perso, lot,
                                    reprise, codex))


def entree_brief(depot, ident, fichier_reglages=None, maison=None, branche=None, aujourdhui=None, fichier_perso=None,
                 lot=None, reprise=False, codex=False):
    """Ce que le brief dit de la ligne #ident de DEPOT, lu une fois : l'entrée de `texte_brief`, la même que celle de
    `cloudBriefText` du panneau (#510, jumelles : `tests/jumelles-cas.ts`). `lot` (#793) : la lettre d'un lot d'une task
    en lots parallèles ; `branch` est alors celle du lot, et `lot` porte ce que le brief en dit."""
    rel, ligne, prise = trouver_ligne(depot, ident, branche, aujourdhui, reprise)
    c = ligne["cles"]
    # RM-443 : une reprise d'une ligne tenue (la branche d'un lot, elle, repart de la sienne).
    tenue = reprise and not lot and bool(ligne_de(depot, ident)["cles"].get("branche"))
    infos_lot = None
    if lot:
        infos_lot = _infos_lot(depot, ident, lot, c["branche"], ligne["libelle"])
    charge = reco_cloud.charge_de_ligne(depot, ident, ligne["libelle"])
    modele, effort = reco_cloud.modele(charge)
    prefs, illisible = reglages(depot, fichier_reglages, maison)
    qui = nom_de_la_personne(fichier_perso, maison)
    entree = {
        "project": nom_projet(depot), "id": str(ident), "label": ligne["libelle"], "line": ligne["brut"],
        "branch": c["branche"], "rel": rel, "taken": prise,
        "files": fichiers_du_plan(depot, c["spec"]) if c.get("spec") else [],
        "prefs": prefs, "prefsError": illisible,
        **({"who": qui} if qui else {}),
        "launch": {"charge": charge, "model": "sonnet" if "sonnet" in modele else "opus", "effort": effort},
    }
    if tenue:
        entree["resume"] = True
    if codex:
        entree["codex"] = True
    if infos_lot:
        entree["branch"] = infos_lot["branche"]
        entree["lot"] = infos_lot
    if c.get("spec"):
        entree["spec"] = c["spec"]
    prefixe = numeros.prefixe_du_projet(depot)
    if prefixe:
        entree["prefixe"] = prefixe
    repo = suivi_cloud.depot_github(depot)
    if repo:
        entree["depot"] = repo
    # RM-870 : ce que cite la ligne et que GitHub n'a pas part avec son texte. La VM d'une roadmap rangée hors du dépôt
    # de code (`depot`) n'en voit aucun, sauf si le dossier est lui-même ce dépôt.
    ailleurs = bool(repo) and repo.lower() != origine_github(depot).lower()
    non_vus = documents_cloud.documents_non_vus(
        depot, documents_cloud.documents_cites(c, ligne["libelle"]), entree["branch"], ailleurs,
        [depot, os.path.join(depot, os.path.dirname(rel))])
    if non_vus:
        entree["unseen"] = non_vus
    preuve = PREUVE.match(ligne["libelle"])
    chantier = chantier_de(depot, rel, preuve.group(1)) if preuve else None
    if chantier:
        entree["proofSpec"] = chantier
    return entree


def _infos_lot(depot, ident, lettre, branche_task, libelle):
    """Ce que le brief dit du lot `lettre` (ErreurLigne si la task ne s'y prête pas, #793)."""
    lettre = lettre.upper()
    try:
        task = lots_paralleles.lire_task(depot, ident)
    except lots_paralleles.ErreurLots as e:
        raise ErreurLigne(str(e))
    lots = task["lots"]
    if not lots_paralleles.en_parallele(lots):
        raise ErreurLigne("#%s : task pas en lots parallèles (aucun `après :` dans sa fiche)" % ident)
    trouve = next((l for l in lots if l["lettre"] == lettre), None)
    if trouve is None:
        raise ErreurLigne("#%s : lot %s absent de la section « Lots »" % (ident, lettre))
    if trouve["coche"]:
        raise ErreurLigne("#%s : lot %s déjà coché" % (ident, lettre))
    branche = lots_paralleles.branche_lot(branche_task, lettre)
    return {
        "lettre": lettre, "nom": trouve["nom"], "fini": trouve["fini_quand"] or "", "apres": trouve["apres"] or [],
        "branche": branche,
        "consigne": lots_paralleles.consigne_lot(ident, task["nom_task"], trouve, branche, numeros.prefixe_du_projet(depot)),
    }


# RM-443 : la reprise d'une task arrêtée, mot pour mot `cloudResumeRule` du panneau.
REGLE_REPRISE = (
    "Reprise d'une task arrêtée : la branche est déjà poussée, récupère-la (`git fetch origin %(branche)s && git switch "
    "%(branche)s`), lis le dernier commentaire de sa PR s'il y en a une, continue là où elle s'arrête, ne recommence pas."
)


# #793 : la phrase de départ d'une session de lot : la branche est celle du lot, qui ne prend jamais la ligne.
REGLE_DEPART_LOT = (
    "Pousse cette branche dans ta première minute, avant tout autre geste qui dure : `git commit --allow-empty -m "
    "\"Départ de la session cloud\"` puis `git push -u origin %(branche)s`."
)


def texte_brief(e):
    """Le brief d'une session cloud d'après son entrée (`entree_brief`), mot pour mot celui de `cloudBriefText`."""
    ident, branche, spec, repo = e["id"], e["branch"], e.get("spec"), e.get("depot")
    lot = e.get("lot")
    pre = e.get("prefixe")
    et = numeros.etiquette(ident, pre)  # « #813 » sans préfixe de projet, « RM-813 » avec (#813)
    if lot:
        sortie = ["Mission : %s — lot %s · %s (tâche %s de %s)." % (e["label"].rstrip("."), lot["lettre"], lot["nom"],
                                                                     et, e["project"])]
    else:
        sortie = ["Mission : %s (tâche %s de %s)." % (e["label"].rstrip("."), et, e["project"])]
    if e["files"]:
        sortie.append("Fichiers : " + ", ".join(e["files"]))
    # #444 : une roadmap hors du dépôt de code (`depot` de roadmap.json) : les tests sont ceux du dépôt, et la
    # ligne ne se voit pas depuis la VM.
    tests = (
        "les seuls tests et contrôles du projet que nomme ta carte d'impact, lancés dans ta VM comme le dit docs/session-cloud.md, "
        "sont verts"
        if repo
        else "les seuls tests et contrôles du projet que nomme ta carte d'impact (node scripts/check.mjs et ces "
        "contrôles seuls pour une tâche sans code) "
        "sont verts dans ta VM"
    )
    entete = (
        "Ta ligne, telle qu'écrite dans la roadmap du projet, qui vit sur le Mac hors du dépôt %s (prise pour toi, "
        "tu ne la vois pas d'ici) :" % repo
        if repo
        else "Ta ligne, telle qu'écrite dans %s (prise pour toi, ne la modifie pas) :" % e["rel"]
        if e["taken"]
        else "Ta ligne, telle qu'elle sera prise pour toi dans %s au départ de ta session (ne la modifie pas) :" % e["rel"]
    )
    preuve = PREUVE.match(e["label"])
    if preuve:
        # #455 : la preuve de fidélité d'une tâche close à sa publication ; rien d'autre ne l'attend.
        rendu = preuve.group(1)
        chantier = e.get("proofSpec") or "docs/plans/<type>-<slug>/ (le spec: de %s)" % numeros.etiquette(rendu, pre)
        livre = (
            "la capture collée dans ta session est posée à côté de la maquette validée de %s par fidelite.py, "
            "`fidelite.py verifier %s` est vert (chaque écart corrigé ou confié à sa tâche de correctif, "
            "`data-ecart=\"tache\"` et son numéro, la tâche proposée sous « Hors de ma tâche : »), la page et sa "
            "capture committées, %s" % (numeros.etiquette(rendu, pre), chantier, tests)
        )
    elif lot:
        livre = "le lot %s de la ligne %s est livré, %s" % (lot["lettre"], et, tests)
    else:
        livre = "ce que dit la ligne %s est livré, %s" % (et, tests)
    l = e["launch"]
    nom = modeles.NOMS[l["model"]]
    sortie += [
        "Fini quand : %s sur ta branche à jour de origin/main, la branche %s "
        "est poussée et sa PR vers main ouverte, un commentaire y colle ces tests et leur résultat, "
        "le dernier porte ton compte rendu." % (livre, branche),
        ligne_options("Model %s, Effort %s" % (nom, l["effort"])),
        "---",
        "",
        entete,
        "",
        "> " + e["line"],
        "",
        # #793 : la branche d'un lot ne se dit jamais « Travaille sur la branche `…` », que le panneau lit pour la ligne.
        "Travaille sur la branche de ton lot, `%s`, partie de `origin/main`." % branche if lot
        # RM-443 : une reprise garde la branche poussée, elle ne repart pas de main.
        else "Travaille sur la branche `%s`. %s" % (branche, REGLE_REPRISE % {"branche": branche}) if e.get("resume")
        else "Travaille sur la branche `%s`, partie de `origin/main`." % branche,
        (REGLE_DEPART_LOT if lot else REGLE_DEPART) % {"branche": branche},
        regle_titre_pr(ident, nom_de_ligne(e["line"], e["label"]) + (" · lot %s" % lot["lettre"] if lot else ""), pre),
        "",
        "Tes règles : lis `docs/session-cloud.md` à la racine du dépôt avant tout geste ; elles remplacent les "
        "règles du Mac de CLAUDE.md.",
        "",
        # #303, #710 : le cadrage de départ.
        REGLE_CADRAGE,
        "",
        # #733 : la méthode, dite en entier.
        REGLE_METHODE,
        "",
        *([REGLE_OPTIM, ""] if est_optim(e["line"]) else []),
        *([lot["consigne"], ""] if lot else [REGLE_LOTS, ""] if est_lots(e["line"]) else []),
        ligne_reglages(e["prefs"], e["prefsError"], e.get("who")),
        "",
        # RM-910 : la règle de message, pour un départ en Codex cloud seulement.
        *([TITRE_REGLE, "", regle_de_message(), ""] if e.get("codex") else []),
        # #745 : la langue et le relais.
        *([REGLE_LANGUE, ""] if e["prefs"]["francais"] else []),
        REGLE_RELAIS,
        "",
        # #757 : jamais de carte de lancement.
        REGLE_LANCEMENT,
        "",
        # RM-443 : un autre dépôt.
        REGLE_AUTRE_DEPOT,
        "",
        # #761 : rien hors de la PR.
        REGLE_HORS_PR,
        "",
        # RM-857 : une vérification utile se fait.
        REGLE_VERIFIER,
        "",
        "Ton modèle (#490) : cette tâche est %s, prévue en %s, effort %s. %s" % (
            NOMS_CHARGES[l["charge"]], nom, l["effort"], CONSIGNE_327),
        "",
        # #642 : le sous-agent dont la demande de permission attend la personne.
        REGLE_SOUS_AGENT,
        "",
        # RM-844 : les critères de fin.
        REGLE_CRITERES,
        "",
        REGLE_BLOC,
        "",
        REGLE_POUR_PERSONNE,
        "",
        # #496, #559 : le bloc de fin que la personne colle dans Maestro.
        regle_bloc_de_fin(ident, pre),
        "",
        # #709 : l'événement de fusion n'est pas la fin de la tâche.
        regle_cloture(ident, pre),
        "",
        # #693 : écrire à Maestro par message direct.
        regle_maestro(e["project"]),
        "",
    ]
    if preuve:
        sortie.append(
            "Ta tâche est une preuve de fidélité (#455) : %s est close et publiée, rien d'autre ne t'attend. "
            "Le chantier : `%s`. Si la capture n'est pas encore dans ta session, écris la consigne de capture au "
            "gabarit (docs/session-cloud.md, « Une preuve de fidélité à part ») et attends-la ; un écart trouvé "
            "ouvre sa tâche de correctif, il ne rouvre pas %s." % (numeros.etiquette(rendu, pre), chantier, numeros.etiquette(rendu, pre))
        )
    else:
        sortie.append(REGLE_RENDU)
        sortie += ["", REGLE_PLANCHE, "", REGLE_ARTIFACT]
    if spec:
        sortie += ["", "Ta spec et ton plan : `%s`" % spec]
    if e.get("unseen"):
        sortie += ["", documents_cloud.bloc_documents(e["unseen"])]
    return "\n".join(sortie) + "\n"


def main(argv=None):
    p = argparse.ArgumentParser(description="Brief d'une session cloud de Maestro.")
    p.add_argument("depot")
    p.add_argument("id")
    p.add_argument("--branche", help="la branche de la session, pour une ligne pas encore prise (#458)")
    p.add_argument("--reglages", help="fichier des réglages de session (défaut : %s)" % FICHIER_REGLAGES)
    p.add_argument("--reprise", action="store_true",
                   help="reprendre une task arrêtée sur la branche qu'elle tient, même sans lieu:cloud (RM-443)")
    p.add_argument("--lot", help="la lettre du lot à briefer, pour une task en lots parallèles (#793)")
    p.add_argument("--codex", action="store_true",
                   help="départ en Codex cloud, demandé par la personne : le brief porte la règle de message (RM-910)")
    a = p.parse_args(argv)
    if not cloud_permis.permis(a.reglages):
        return cloud_permis.refuser("brief_cloud", "poser la carte sans `target`, en local")
    try:
        ident = int(numeros.numero_du_projet(a.id.lstrip("#"), numeros.prefixe_du_projet(a.depot)))
    except numeros.NumeroEtranger as e:
        print("brief_cloud : %s" % e, file=sys.stderr)
        return 2
    except ValueError:
        print("brief_cloud : id « %s » non numérique" % a.id, file=sys.stderr)
        return 2
    try:
        entree = entree_brief(a.depot, ident, a.reglages, branche=a.branche, lot=a.lot, reprise=a.reprise, codex=a.codex)
        brief = texte_brief(entree)
    except (ErreurLigne, suivi_cloud.ErreurDepot) as e:
        print("brief_cloud : %s" % e, file=sys.stderr)
        return 2
    if entree.get("unseen"):
        print("brief_cloud : " + documents_cloud.note_documents(entree["unseen"]), file=sys.stderr)
    sys.stdout.write(brief)
    return 0


if __name__ == "__main__":
    sys.exit(main())
