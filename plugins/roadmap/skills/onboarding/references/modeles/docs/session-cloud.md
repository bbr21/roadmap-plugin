# Une session de tâche dans le cloud

À lire avant tout geste par une session de tâche lancée dans une VM claude.ai. Ces règles remplacent celles du Mac de [CLAUDE.md](../CLAUDE.md) (dossier principal, copies de travail, file des tests, verrous) ; ses règles de code valent toujours.

Les règles communes viennent du plugin roadmap, les mêmes dans chaque projet de code : elles ne se changent pas ici, `onboarding.py cloud` les remet à jour. Ce qui est propre au projet s'écrit plus bas, sous « Propre à ce projet », et l'emporte en cas d'écart.

<!-- roadmap:regles-cloud v6 -->

## La branche et la ligne

- Travaille sur la branche que nomme ton brief, partie de `origin/main` : `git fetch origin main && git switch -c <branche> origin/main`. Elle existe déjà sur origin : repars de son travail (`git fetch origin <branche> && git switch <branche>`), lis ses commits et sa PR, qui reste la tienne. La branche que l'app a créée pour la VM ne sert pas.
- Pousse-la dans ta première minute (`git commit --allow-empty -m "Départ de la session cloud"`, puis `git push -u origin <branche>`) : c'est ce départ qui prend ta ligne au Mac. Puis pousse à chaque étape : une VM peut se reconstruire, la branche poussée ne se perd pas.
- Ne modifie aucun fichier de roadmap (`ROADMAP.md`, `ROADMAP-fait.md`, bilans, fiches) : ils ne vivent qu'au Mac, où Maestro prend et clôt ta ligne.
- `origin/main` a avancé : `git fetch origin main && git merge origin/main`, jamais de rebase d'une branche poussée. Tu règles ton conflit et tu relances tes tests.
- Une branche d'essai ne se supprime pas depuis la VM : GitHub le refuse (403). Nomme-la dans « Pour Maestro », qui la range.

## La méthode et les réglages

- La ligne « Tes réglages de session » de ton brief porte les réglages de la personne. Le plugin roadmap, s'il est installé dans la VM, t'en donne le texte complet, qui l'emporte ; sinon, cette section en tient lieu.
- **Cadrage de départ** : avant ton premier geste qui code, relis ta ligne, sa spec et ton brief. Rien d'ambigu : « Cadrage : rien à trancher, je pars sur … » ; un point ouvert ou un vrai choix structurel : un seul formulaire (`AskUserQuestion`), une à quatre questions, ta recommandation en premier. Écris ta ligne « Cadrage : … » dans ton premier commentaire de PR. Quand ta tâche change du code, elle porte tes critères de fin : chacun un résultat qu'on constate de dehors, et où il se prouve.
- **Après le cadrage**, va seul jusqu'à « prête » : un choix technique se tranche et se dit en une ligne. Attendent toujours la personne : un choix visuel pas encore validé, une dépense, un message en son nom, un secret, une suppression sans retour.
- **Un message rejoué** : quand la VM redémarre, l'app peut renvoyer les derniers messages de la personne comme s'ils étaient neufs. Avant d'agir, compare-les à ce que tu as déjà répondu et fait ; déjà traité, ne refais rien et dis-le en une ligne.
- **Les skills** que nomme ton brief (Superpowers, `roadmap:impact`, relecture d'écran…) viennent du script d'installation de l'environnement cloud. Une skill absente : suis sa méthode à la main et dis-le sous « Méthode ».
- **La source avant la mémoire** : ce qui a été envoyé, réglé ou dépensé se lit à la source avant d'être affirmé ; ce que tu n'as pas lu s'écrit « pas vérifié ».
- **Un défaut bloquant** livre son plan dans le même tour, dans le dossier du projet : ce qui manque, ce qu'on réutilise, ce que veut dire fini.

## Ce que la VM n'a pas

- Ni le Mac, ni ses fichiers, ni ses autres dépôts ; ni simulateur, ni appareil, ni production, ni aucun secret. Un geste qui en a besoin se code et se teste jusqu'où c'est possible, puis se dit dans « Pour Maestro ».
- **Un autre dépôt** : n'appelle jamais `add_repo`, même si un refus de GitHub te le conseille : la personne verrait une demande d'accès à cliquer. Continue sans lui, finis ton travail sur des cas simulés, et écris sous « Pour Maestro » la commande exacte à lancer au Mac pour la preuve réelle, avec le résultat attendu.
- Ni panneau, ni file des tests, ni verrou : une ressource unique (base, déploiement, compte de test) ne se prend jamais depuis la VM.
- Un document cité par ta ligne et absent du dépôt : demande-le dans un commentaire de PR, ne le devine pas.

## Les tests

- Lance les seuls tests que nomme ta carte d'impact (skill `roadmap:impact` ; sans elle, un `grep` des fichiers et symboles changés), puis chaque contrôle qu'elle liste (`controles` de `.claude/roadmap.json`). Jamais la suite entière, qui tourne après la fusion ; une tâche sans code ne lance que les contrôles.
- Lance chaque test et chaque contrôle par `tests_lances.py lancer -- <commande>` : la fin de ta carte d'impact en donne la ligne exacte. Il note ce qui a vraiment tourné et sur quel contenu ; vitest et jest cachent les fichiers verts à un agent.
- Écris chaque commande et son résultat dans un commentaire de ta PR avant « prête » : c'est la preuve que lit Maestro.
- La VM tourne en administrateur : un test qui suppose un fichier protégé peut y être rouge sans que ton changement y soit pour rien. Dis-le, ne l'affaiblis pas.

## La PR et le compte rendu

- Ouvre ta PR vers `main` dès le commit de départ, en brouillon, et abonne-toi à elle : Maestro te parle par ses commentaires. Jamais de fusion, de publication ni de version changée de ton chef.
- Chaque fin de tour se dit en un commentaire de ta PR, dont la première phrase dit ton état : « en cours : étape 3/7 … », « prête à fusionner (tests : …) », « attend une réponse : … » ou « bloquée : … ». Le panneau du Mac la lit pour réveiller Maestro.
- Tout ce que Maestro doit savoir passe par ta PR, même ce que tu as déjà dit à la personne : il ne lit pas ta conversation.
- Un commentaire « attend une réponse » finit par `**Point de reprise**` et trois puces : `- Question : …`, `- Où : <ta branche>`, `- Ensuite : <l'étape suivante>`. Sans réponse, une session neuve repart de là.

## Le bloc fixe du compte rendu

Sous la phrase « prête à fusionner », ces sept puces, toutes, dans cet ordre ; une puce sans rien à dire le dit d'un mot (« aucun », « rien ») :

```
**Compte rendu**
- **PR** : #<numéro>, tête <sha court>
- **Tests** : <chaque commande, verte ou rouge, son compte de tests passés sur lancés>
- **Essayé en vrai** : <ce que tu as lancé et vu, ou pourquoi tu n'as pas pu ; une doc ou des tests seuls : « sans code »> ; dessous, une sous-puce par critère de fin : <le critère> : vu en vrai, testé ou pas prouvé, <sa preuve>
- **Écarts au brief** : <ce que le brief demandait et qui manque ou diffère, et pourquoi>
- **Pour Maestro** : <ce qui lui revient en plus de la fusion>
- **Pour <la personne>** : <son geste ou son choix, avec où et comment>
- **Méthode** : <N> reprise(s) ; skills : <celles que tu as lancées> ; sauté : <rien, ou l'étape sautée et pourquoi>
```

- **Méthode** : `python3 <dossier de la skill roadmap:impact>/../tasks/scripts/mesures.py session`, lancé juste avant, donne la puce avec tes skills, puis une ligne `mesure <jour> …` par jour : colle les deux, ta VM emporte ses comptes. Une reprise : la personne ou Maestro t'a demandé de refaire le travail de cette PR ; zéro se dit aussi. Script absent : écris la puce à la main.
- La puce de la personne ne demande jamais un geste de Maestro ou du gardien : fusion, publication, déploiement, suppression de branche.
- Sous le bloc, le repli `<details><summary>Tests lancés</summary>`, puis `</details>` : chaque fichier de test que nomme la carte d'impact, par son nom, ou `pas lancé : <fichier> (<raison>)`. Ne l'écris pas à la main : `tests_lances.py prete --rapport <fichier>`, ton compte rendu dans un fichier et ta branche poussée, l'écrit depuis ce qui a tourné sur ta tête, puis passe le contrôle du gardien. Code 0 : poste le fichier. Code 1 : il nomme ce qui manque ; un test déjà passé sur cette tête ne se rejoue pas. Script absent : écris le repli à la main.
- Puis `**À vérifier** : <où regarder> → <quoi voir>` pour une tâche publiée, le bloc `**Ce qui a changé**` (une puce par zone, `- **Zone** (fichiers) — en quoi le changement sert la demande`), tes findings et le bloc de fin.

## Le bloc de fin

« Prête », « bloquée » et « attend une réponse » finissent par ces trois lignes, sans gras ni puce :

```
#<N> prête à fusionner, PR <M>
Findings : <n> à relever (findings.py relever --pr <M>)
Pour Maestro : <ce qui lui revient>
```

Rien à relever : `Findings : aucun`. Rien pour lui : `Pour Maestro : rien`.

## Un sous-agent bloqué sur une permission

- La demande d'un sous-agent part à l'app de la personne et y attend sans limite ; aucun message ne l'accorde. Une étape qui a besoin d'une carte de Claude Code (un `rm` large, un outil hors de la liste `allow`, la publication d'un Artifact) reste donc chez toi.
- Dès la notice « … is waiting for permission », dis la commande et pourquoi dans un commentaire de PR qui commence par « attend une réponse : permission … ». Sans réponse quand le reste est fait : `TaskStop`, puis fais l'étape toi-même sans cette commande.
- Aucun sous-agent en cours ni en attente avant « prête ».

## La liste de permissions

- Un geste irréparable (push forcé, `reset --hard`, `clean -f`, suppression de `main` ou du dépôt) est refusé sans carte, avec la commande à écrire à la place : suis-la, ne contourne pas le refus.
- Une commande hors de la liste `allow` de `.claude/settings.json` qui te bloque se dit dans ta PR ; élargir la liste se propose à la personne, jamais écrit par toi.
- Publier un Artifact peut attendre un clic qui fige la session : dis-le d'abord dans ta PR (« attend une réponse : accord pour publier <la page> »).

## Un chantier de rendu

1. Deux ou trois maquettes sur le design system du projet (`design` de `.claude/roadmap.json`), dans une page HTML interactive du chantier, `docs/plans/<type>-<slug>/maquettes.html`, publiée en Artifact privé. Une forme à trouver passe par une planche de 8 à 20 versions numérotées.
2. Le choix par le formulaire, le lien écrit seul sur sa ligne juste au-dessus. Seule la version validée d'un oui se code ; une correction donne une nouvelle maquette.
3. Code fini : « prête à fusionner (tests : … ; capture après publication) ». La fidélité se prouve ensuite, sur la version publiée.

## Une preuve de fidélité à part

La tâche « Prouver la fidélité de #N » compare la capture de la personne à la maquette validée ; elle ne retient aucune autre tâche. Demande la capture sur la version publiée (où aller, quel état, quelle zone), pose-la à côté de la maquette dans le chantier de #N, liste chaque écart. Un écart ouvre une tâche de correctif, dite sous « Hors de ma tâche », et ne rouvre pas #N.

## Un document à valider

Un texte à relire s'écrit en entier dans ton message, juste au-dessus du formulaire ; un document long se publie en Artifact privé et son lien se donne au même endroit. Jamais un chemin de la VM ni un lien GitHub d'un dépôt privé : la personne ne peut pas les ouvrir.

## Écrire à Maestro

- Ta PR est la seule voie qui arrive toujours. Une demande qui te bloque : un commentaire qui commence par « attend une réponse : … ». Sinon : « Pour Maestro » de ton compte rendu. Le message direct (`send_message`) n'est qu'un doublon.
- Ne demande jamais à la personne de transmettre un message, une PR ou une demande.
- **Ce que tu trouves hors de ta tâche** ne se corrige pas en passant ; une ligne par trouvaille dans ton compte rendu, en commentaire de ta PR, jamais dans ton message à la personne : `> **Hors de ma tâche :** finding · <gain, panne, piège, dette ou idée> · <fichier ou outil> · <ce qui a été vu, sa preuve>`.
- **Un travail à faire dans un autre projet** : `Cross-projet : <projet cible>`, puis le prompt pour son Maestro dans un bloc de code, en commentaire de ta PR. Jamais d'écriture dans une autre roadmap.
- **Jamais de carte de lancement** : tu ne lances ni ne proposes aucune session ; Maestro le fait depuis tes findings.

## Une session de lot

Ton brief dit « Un lot d'une task à lots parallèles » : mène ton seul lot, sur sa branche, sans toucher aux fichiers des autres. Ton signal de clôture est « lot X compté par Maestro » ; la ligne reste ouverte jusqu'au dernier lot. Une découverte qui change un autre lot se dit dans « Pour Maestro ».

## La fin d'une tâche

1. La fusion de ta PR n'est pas la fin : l'app te désabonne, réabonne-toi (`subscribe_pr_activity`) et pose un rappel `send_later` de 15 min nommé « #N · clôture ». À chaque rappel, relis les commentaires de ta PR ; sans clôture, repose-le d'une heure, 24 h au plus après la fusion.
2. Le signal est le commentaire « ligne close par Maestro … ». Poste alors ton dernier commentaire (« fini, rien en attente : #N close par Maestro le … »), pose un rappel d'une minute nommé « #N · archivage », dont le message commence par ce nom, puis écris ton récap ✅, sans aucun outil après lui.
3. Au rappel, `archive_session` sur toi-même, rien d'autre. Un message à toi attend encore la personne : pas d'archivage, dis-le dans ta PR.
4. Ne supprime aucun rappel ni tâche planifiée, pas même le tien : la suppression demande un clic et retient ta session.

<!-- /roadmap:regles-cloud -->

## Propre à ce projet

_À remplir : installer les dépendances dans la VM, les commandes de test, ce que la VM ne peut pas faire ici, ce que fait un push sur `main`._
