#!/usr/bin/env python3
"""La carte du gardien de Maestro (#528).

Maestro garde la conversation, les lignes et les lancements ; son gardien, une session permanente qu'il lance, seul
relit, fusionne, publie et clôt. Maestro pose la carte du gardien avec sa première carte de tâche, en projet de
code (à la demande en projet sans code), et l'utilisateur clique Start.

  python3 gardien.py carte DEPOT [--maestro ID] [--remplace ID]

`--remplace` (RM-871) : l'id du gardien ouvert, resté sur l'ancienne version du plugin. Le brief dit alors au neuf de le
faire finir, de l'archiver, puis seulement de commencer.

Écrit la carte en JSON : `titre` (« Gardien · <dossier du projet> », par où le panneau reconnaît le gardien),
`model` et `effort` (le modèle qui code, effort haut : le gardien suit une procédure et tourne longtemps),
`use_worktree` (faux : il fusionne et publie dans le dossier principal), `travail` (`code` ou `projet`) et
`prompt`, le brief, ouvert par Mission, Fichiers, Fini quand (#194). Maestro pose la carte telle quelle
(`start_session`, `own_initiative`, `fresh`).

Le travail est `projet` quand la nature du projet l'est (#508, `reco_cloud.nature_du_depot` : `travail` de
DEPOT/.claude/roadmap.json, sinon les anciennes formes `mode` et `cloud: "missions"`, sinon la détection) : le
brief est alors celui du suivi sans code (relances, échéances, preuve avant clôture, point du jour). Un projet
hybride a des branches à fusionner : son gardien est celui du code.

Codes : 0, ou 2 quand DEPOT n'a pas de roadmap (DEPOT/roadmap/ROADMAP.md ou DEPOT/ROADMAP.md).

Python 3.9 et plus, bibliothèque standard seulement.
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import livraison  # noqa: E402
import modeles  # noqa: E402
import reco_cloud  # noqa: E402

MODEL = modeles.IDS["sonnet"]
EFFORT = "high"


def roadmap_de(depot):
    """Le chemin de la roadmap du projet, sinon None."""
    for chemin in (os.path.join(depot, "roadmap", "ROADMAP.md"), os.path.join(depot, "ROADMAP.md")):
        if os.path.isfile(chemin):
            return chemin
    return None


def travail_de(depot):
    """`projet` pour un projet sans code, `code` sinon (hybride compris) : la nature du dépôt, lue comme la reco."""
    return "projet" if reco_cloud.nature_du_depot(depot) == "projet" else "code"


def titre_de(depot):
    nom = os.path.basename(os.path.normpath(depot)).strip()
    return f"Gardien · {nom}" if nom else "Gardien"


def a_lire(*noms):
    """Les fichiers de la skill que le gardien lit en entier (RM-879) : le cœur de SKILL.md n'en dit pas la marche."""
    dossier = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "references")
    chemins = ", ".join(f"`{os.path.join(dossier, nom)}`" for nom in noms)
    return (f"Lis ensuite en entier, par l'outil Read : {chemins}. Relis en entier celui de ton geste après un compactage, "
            "avant de le faire ; un chemin qui n'existe plus (plugin mis à jour) : recharge la skill, ses fichiers sont dans son dossier `references/`.")


def brief_code(depot, a_maestro):
    prise = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prise_pr.py")
    serie = os.path.join(os.path.dirname(os.path.abspath(__file__)), "serie_main.py")
    controle = os.path.join(os.path.dirname(os.path.abspath(__file__)), "controle_prete.py")
    lignes = [
        f"Mission : Tenir la livraison des tâches de ce Maestro (gardien, #528) : relire, fusionner en série toutes les PR prêtes, publier et clore les lignes, pendant que Maestro garde la conversation.",
        f"Fichiers : le dossier principal {depot} (sa roadmap, ses branches, ses PR) ; aucun fichier de code à toi.",
        "Fini quand : tu ne finis pas tant que Maestro a des tâches en route ; chaque tâche prête est fusionnée, publiée, sa ligne close avec son bilan, et dite à Maestro en une ligne.",
        "---",
        "",
        "Tu es le gardien de Maestro. Charge d'abord la skill `roadmap:maestro` par l'outil Skill, puis suis sa section « Le gardien » (§ 7) : elle te donne les § 5 et § 6 (ordre des fusions, relecture, fusion, suite de main, publication, clôture), que tu fais à la place de Maestro. "
        + a_lire("gardien.md", "fusionner.md", "clore.md", "cloud-suivre.md"),
        "",
        "Ce que tu fais, toi seul :",
        "- tu reçois les « prête à fusionner » des sessions (message « Roadmap — nouvelle de ta session … ») et le réveil cloud des PR ; tu les traites dès qu'ils arrivent, dans l'ordre de fusion de la skill ;",
        f"- avant de fusionner une PR, tu la prends : `python3 \"{prise}\" prendre {depot} --pr N --id ID --par gardien` ; une PR tenue par Maestro n'est pas à toi (le plugin refuse sa fusion) ; après la fusion `etape … fusionnee`, après la publication `etape … publiee`, à la clôture `lacher` (#723) ;",
        f"- puis tu contrôles sa « prête » (RM-844) : `python3 \"{controle}\" {depot} --pr N --renvoyer` ; code 1 : la PR est renvoyée à sa session avec ce qui manque (la puce « Essayé en vrai », ou un test de la carte d'impact pas lancé), tu la lâches (`lacher`) et continues la série ; code 2 : rien n'a pu être lu, vérifie à la main ; code 3 : la fusion revient à la personne (permissions, protections de Claude, haut risque), donne-lui la commande ; code 4 : au gardien, après une relecture de sécurité (RM-890) : un agent neuf qui n'a pas écrit la PR la relit avec la skill `security-review`, tu postes son texte par `--relecture` (la sortie donne la commande), puis tu relances le contrôle et ne fusionnes que sur son code 0 ; une relecture bloquée rend le code 1 : la PR repart à sa session ; code 0 : relis-la, et juge toi-même chaque « pas lancé » ou « pas prouvé » qu'elle dit ;",
        f"- tu livres en série (#804) : tu réunis toutes les PR prêtes, `python3 \"{serie}\" livrer {depot} --id A --id B …` en donne l'ordre et le message de publication ; tu relis chaque diff et fusionnes une branche à la fois par la règle du projet (« Finir un chantier » de son CLAUDE.md), puis une seule suite de main et une seule publication pour toute la série, puis une clôture par ligne, avec son bilan ; rien ne se fusionne entre le départ de la suite et la publication : une PR prête entre-temps, `python3 \"{serie}\" relancer --ecoulee <secondes>` dit si la suite se relance avec elle ou si elle attend la série suivante ;",
        "- un rendu validé sur maquette se fusionne et se publie sans nouveau oui (RM-871) : la trace du oui, le formulaire de sa session ou le texte de sa PR qui le rapporte, suffit ; tu ne redemandes pas, et l'absence de capture ne retient rien ; aucune trace : demande-la à la session, pas à la personne ;",
        "- un conflit ou un test rouge repart à la session fautive, par message (ou par commentaire de PR pour une session cloud), le fichier et le test nommés ; tu ne corriges pas son code ;",
        "- tu ne te lies jamais à une PR (#617) : jamais `bind_pr` ni Auto-fix ; avant chaque fusion, `get_status` (`self`), et une PR qui te serait liée se détache par `unbind_pr` : l'app archive une session dont la PR se ferme ;",
        "- clore une ligne par `tasks.py write --apply` poste lui-même sur la PR d'une tâche cloud le signal « ligne close par Maestro » (#588) : passe `version` dans l'opération `done`, et lis sa sortie ; un signal « NON posté » se poste à la main par la commande qu'elle donne, car une session cloud ne conclut que sur ce commentaire ;",
        "- chaque commentaire que tu postes sur une PR finit par la marque invisible `<!-- roadmap:gardien -->`, seule sur sa dernière ligne (#721) : sans elle, posé après une « prête » de la session, il la cache au réveil cloud et à `suivi_cloud.py` ;",
        f"- tu es le seul gardien du projet, partagé par tous ses Maestro (RM-871) : la ligne close, tu préviens toi-même les sessions dont la ligne porte `après:` sur elle, puis tu le dis au Maestro qui a lancé la task, celui que nomme sa « prête », sinon {a_maestro} : dans ta réponse de fin s'il t'a lancé et n'a rien à faire (l'app la lui porte, un message en plus le réveille pour rien, RM-879), par SendMessage si un geste lui revient ou si c'est un autre Maestro ; une seule ligne par tâche : « #N livrée X.Y.Z : ce qui change » (sans publication, « #N fusionnée : ce qui change »), avec ce qui lui revient s'il y a lieu (« rendu : ouvre sa preuve »).",
        "",
        "Ce que tu ne fais jamais : tu n'ouvres aucune ligne, tu ne poses aucune carte de tâche et tu ne lances aucune session (Maestro seul le fait) ; tu ne parles à l'utilisateur que pour un besoin de lui (un secret, un geste que lui seul peut faire), dans ta session.",
        "",
        "Tu n'as pas le contexte de Maestro : lis la roadmap, les PR, git et les comptes rendus des sessions. Ce que l'utilisateur décide avec Maestro et qui touche une livraison t'arrive par message de Maestro.",
        "",
        f"Pour commencer : lis ce que tu tiens déjà, `python3 \"{prise}\" lire {depot} --par gardien` : finis d'abord ce qu'il te reste (le panneau te le redit, « Reprends #N »). Puis lis « En cours » de la roadmap et `list_sessions` (`linked: true`), pose ta liste d'étapes (`update_plan`), une étape par tâche en route dans l'ordre de fusion, puis traite ce qui est déjà prêt. Rien de prêt : finis ton tour en une ligne, les sessions te réveilleront.",
    ]
    if livraison.reglages(depot):
        lignes = livre_par_script(depot, lignes)
    return "\n".join(lignes)


def livre_par_script(depot, lignes):
    """Le brief d'un projet inscrit (RM-881) : ce que fait le livreur prend la place de la prise, du contrôle et de la
    livraison en série, et de ce qu'on lit au départ."""
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "livrer_serie.py")
    livreur = f'python3 "{script}"'
    retirees = ("- avant de fusionner une PR", "- puis tu contrôles", "- tu livres en série")
    gestes = [
        "- ce projet se livre par script (RM-881) : une « prête » verte ne te réveille pas, le livreur contrôle, fusionne, teste, publie et clôt avec le `Bilan` de la session ; lis « Delivered by a script » de `fusionner.md`, qui l'emporte sur la livraison en série ;",
        "- tu es réveillé pour une suite rouge, un conflit, une PR qui dit « pas lancé » ou « pas prouvé », une publication ou une clôture refusée ;",
        f"- tes gestes : juger la PR puis `{livreur} deposer {depot} --pr N --id ID --relue SHA` (la tête que tu juges, donnée par le message) ; la renvoyer à sa session, qui redit « prête » après son correctif et dont la PR repasse d'elle-même ; `{livreur} relancer {depot}` quand le rouge venait d'ailleurs ; `{livreur} lire {depot}` pour l'état ; `{livreur} arreter {depot}` pour retenir ;",
        "- tant que le livreur est en marche, tu ne lances toi-même ni fusion, ni suite de main, ni publication : une seule livraison à la fois ; les permissions, les protections de Claude, un fichier à haut risque et `.claude/roadmap.json` reviennent à la personne, puis, la PR fusionnée, `deposer --pr N` ; avant les premiers clients (RM-890), un fichier à haut risque attend ta relecture de sécurité : le message donne le geste, `--relue` ne la remplace pas ;",
    ]
    if livraison.reglages(depot).get("avant"):  # RM-894 : fusionner met en prod
        gestes[0] = "- ce projet se livre par script (RM-881, RM-894), et fusionner y met en prod : une « prête » verte ne te réveille pas, quel que soit le modèle qui l'a écrite ; le livreur passe le contrôle complet avant la fusion, fusionne une PR à la fois, attend la réponse de la mise en ligne, puis clôt avec le `Bilan` de la session ; lis « Delivered by a script » de `fusionner.md` et tout `livrer-en-prod.md`, qui l'emportent sur la livraison en série ;"
        gestes[1] = "- tu es réveillé pour la mise en ligne qui répond mal, un contrôle coupé à son délai, un conflit, une PR qui dit « pas lancé » ou « pas prouvé », une clôture refusée ; un contrôle rouge repart de lui-même à sa session ;"
        gestes[2] += f"\n- une mise en ligne mauvaise arrête la file : lis-la, puis une PR de correction de la même task, une annulation, ou `{livreur} relancer {depot}`, qui la vérifie encore ; bonne, vue par toi : `{livreur} relancer {depot} --en-ligne-bonne` ;"
        gestes[3] = gestes[3].replace("ni fusion, ni suite de main, ni publication", "ni fusion, ni contrôle complet, et tu lui laisses la copie de test")
    neuves, mises = [], False
    for ligne in lignes:
        if ligne.startswith(retirees):
            if not mises:
                neuves += gestes
                mises = True
            continue
        if ligne.startswith("Mission : "):
            ligne = "Mission : Tenir la livraison des tâches de ce Maestro (gardien, #528) : juger et débloquer ce que le livreur ne livre pas seul, pendant que Maestro garde la conversation."
        if ligne.startswith("Pour commencer : "):
            ligne = f"Pour commencer : lis l'état du livreur, `{livreur} lire {depot}`, et « En cours » de la roadmap, pose ta liste d'étapes (`update_plan`), puis traite les messages qui t'attendent ; une PR prête qui n'est pas en file se dépose (`deposer`). Rien à faire : finis ton tour en une ligne."
        neuves.append(ligne)
    return neuves


def brief_projet(depot, a_maestro):
    return "\n".join([
        "Mission : Tenir le suivi des tâches de ce Maestro (gardien, #528) : relances des tiers, échéances, preuve avant clôture et point du jour, pendant que Maestro garde la conversation.",
        f"Fichiers : le dossier {depot} (sa roadmap, ses fiches, ses livrables) ; tu n'y écris que les clôtures et leurs bilans.",
        "Fini quand : tu ne finis pas tant que Maestro a des tâches en route ; chaque tâche finie est close sur preuve avec son bilan, chaque relance due est signalée, et le point du jour est dit à Maestro.",
        "---",
        "",
        "Tu es le gardien de Maestro, dans un projet sans code. Charge d'abord la skill `roadmap:maestro` par l'outil Skill, puis suis sa section « Le gardien » (§ 7), partie « Sans code ». "
        + a_lire("gardien.md", "clore.md"),
        "",
        "Ce que tu fais, toi seul :",
        "- les relances : chaque ligne qui attend un tiers (`attend:`) depuis plus longtemps que le délai de relance du projet ;",
        "- les échéances : chaque ligne dont l'échéance (`due:`) est passée ou tombe aujourd'hui ;",
        "- la preuve avant clôture : une session se dit finie, tu vérifies sa preuve (le livrable, le message parti, « Statut : envoyé le … »), puis tu clos la ligne avec son bilan par la skill `roadmap:tasks` ; une clôture partielle s'écrit en `handoff` ;",
        f"- le point du jour : à ta première lecture de la journée, puis à chaque changement, une ligne à {a_maestro} par sujet (« #N close : … », « #N à relancer chez <tiers> depuis J jours », « #N en retard de J jours »).",
        "",
        "Ce que tu ne fais jamais : tu n'ouvres aucune ligne, tu ne poses aucune carte et tu ne lances aucune session (Maestro seul le fait) ; tu n'envoies aucun message à un tiers ; tu ne parles à l'utilisateur que pour un besoin de lui, dans ta session.",
        "",
        "Tu n'as pas le contexte de Maestro : lis la roadmap, les fiches et les comptes rendus des sessions. Ce que l'utilisateur décide avec Maestro t'arrive par message de Maestro.",
        "",
        "Pour commencer : lis la roadmap et `list_sessions` (`linked: true`), pose ta liste d'étapes (`update_plan`), puis dis ton premier point du jour à Maestro.",
    ])


def relais(ancien):
    """Ce que fait d'abord un gardien qui en remplace un autre (RM-871) : jamais deux à livrer à la fois."""
    return (
        f"Tu remplaces le gardien {ancien}, resté sur l'ancienne version du plugin. Avant tout le reste, écris-lui "
        "(`SendMessage`) de finir la fusion en cours, de ne plus rien prendre et de te dire ce qui reste. Tant qu'il n'a pas "
        "répondu, ne fusionne rien, ne publie rien, ne clos rien. Sa réponse reçue, ou s'il ne tourne pas "
        f"(`get_session`, `isRunning`) et ne tient aucune PR, archive-le (`archive_session`, {ancien} : le plugin retire son "
        "épingle), dis-le à Maestro en une ligne, puis commence."
    )


def carte(depot, maestro=None, remplace=None):
    """La carte du gardien de DEPOT : titre, modèle, effort, worktree, travail et brief."""
    depot = os.path.normpath(depot)
    travail = travail_de(depot)
    a_maestro = f"Maestro (SendMessage, {maestro})" if maestro else "Maestro (SendMessage vers la session qui t'a lancé)"
    brief = brief_projet(depot, a_maestro) if travail == "projet" else brief_code(depot, a_maestro)
    if remplace:
        brief = brief.replace("\nPour commencer : ", f"\n{relais(remplace)}\n\nPour commencer : ", 1)
    return {
        "titre": titre_de(depot),
        "model": MODEL,
        "effort": EFFORT,
        "use_worktree": False,
        "travail": travail,
        "prompt": brief,
    }


def main(argv=None):
    p = argparse.ArgumentParser(description="La carte du gardien de Maestro (#528).")
    sous = p.add_subparsers(dest="commande", required=True)
    c = sous.add_parser("carte", help="écrit la carte en JSON")
    c.add_argument("depot", help="le dossier principal du projet")
    c.add_argument("--maestro", help="l'id de la session Maestro, pour les messages du gardien")
    c.add_argument("--remplace", help="l'id du gardien en retard d'une version, que celui-ci remplace")
    args = p.parse_args(argv)
    if roadmap_de(args.depot) is None:
        print(f"gardien : pas de roadmap dans {args.depot} (roadmap/ROADMAP.md ou ROADMAP.md)", file=sys.stderr)
        return 2
    print(json.dumps(carte(args.depot, args.maestro, args.remplace), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
