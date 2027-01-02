# Est-il sûr de l'installer ?

Version décrite : roadmap 0.419.0
Un plugin de Claude Code fait tourner du code sur ta machine, donc la question se pose. Certains plugins
malveillants ont l'air inoffensifs quand on les installe, puis téléchargent et lancent autre chose plus
tard. Cette page dit tout ce que fait roadmap. Un test vérifie à chaque version qu'elle dit vrai, et tu
peux tout vérifier toi-même.

## Ce que le plugin ne fait jamais

- **Aucun serveur MCP.** Il ne démarre jamais de serveur qui irait chercher sa dernière version avec `npx`.
- **Aucune dépendance, aucun script d'installation.** Rien ne vient de npm ni de pip, ni à l'installation ni
  après : le plugin n'a pas de `package.json`.
- **Il ne télécharge jamais de code et ne lance jamais de code venu d'internet.** Pas d'`eval`, pas de
  `new Function`, pas d'`import()` dynamique, pas d'`exec` en Python, pas de longue chaîne encodée.
- **Aucun shell.** Chaque programme est lancé directement avec ses arguments, jamais comme une ligne de
  commande qu'un shell interpréterait (pas de `shell=True`, pas d'`os.system`). Le seul script shell est
  celui de la file des tests lourds, détaillé plus bas.
- **Aucune mesure d'audience, aucun pistage.**

## Ce qu'il fait

Le plugin a deux parties.

- **Le module de hooks** (`hooks/register.tsx` et ses voisins) tourne dans le moteur de mods de Claude Code.
  Il ne touche la machine que par l'interface `$` que le moteur lui donne : lire et écrire un fichier,
  lancer un programme, appeler un outil de l'app. `hooks/hooks.json` ne déclare que ce module : aucun hook
  `command` qui lancerait une commande à chaque événement.
- **Les skills** (`skills/`) sont des consignes que Claude suit dans ta session, avec tes réglages de
  permission habituels, et des scripts Python qu'il lance par l'outil Bash, qui te demande donc ton accord
  selon ces réglages.

## Les hooks

Le module s'enregistre sur ces événements. Sur un compte Team ou Enterprise, le moteur saute ceux qu'il
réserve (`session.*`, `turn.*`, `skill.prompt`) ; le plugin a alors un secours par message.

| Événement | Ce qu'il fait |
|---|---|
| `session.start` | ouvre le panneau Roadmap dans un projet qui a une roadmap, enregistre la commande `/roadmap` (sous-commandes `settings`, `control`, `bar`, `help`, #378) et ses anciens noms `/reglages`, `/controle`, `/maestro-bar` ; une fois par jour, reporte à la semaine suivante les étapes de journée passées de la roadmap (#277) ; en session cloud, ne fait qu'une chose : donner à git la branche par défaut du dépôt (`origin/HEAD`) si le clone ne l'a pas (RM-870) |
| `session.end`, `session.compact`, `session.measure` | garde l'état du panneau à la fin, à la compaction et au calcul de l'usage |
| `session.attach`, `session.detach` | note dans le stockage du plugin qu'une fenêtre de l'app arrive sur la session ou la quitte (l'heure, la session, le type de fenêtre), pour mesurer si le panneau peut se reposer quand il n'est pas à l'écran (#337) ; rien d'autre |
| `prompt.submit` | à ton message : rouvre le panneau, ajoute en contexte les rappels de la roadmap (ligne d'une idée, règles de session) ; et, seulement si tu viens de cliquer sur « + Capture » d'une fiche, lit l'image collée dans ce message pour la ranger sur sa task (RM-411) |
| `session.append` | lit le texte des réponses de Claude pendant le tour, gardé en mémoire le temps du tour (jamais écrit ni envoyé), pour vérifier qu'un plan, un brouillon ou un document est montré avant que Claude ne demande de le valider (#626) ; avant de refuser un formulaire sans lien, le plugin relit aussi la fin de la conversation, sans rien en garder ni envoyer (RM-838) ; muet en session cloud |
| `turn.start`, `turn.complete` | début et fin d'un tour : note les fichiers changés, rappelle d'inscrire le travail dans la roadmap |
| `tool.call` | observe les outils que Claude appelle (Edit, Write, Bash, Skill, la liste d'étapes, la boîte de fin, le lancement de session) ; sur Bash, refuse une commande git interdite dans le dossier principal et place une suite de tests lourde dans la file (voir plus bas) ; chez Maestro, une ligne écrite dans ROADMAP.md hors de la skill tasks reçoit un rappel, jamais un refus (#255) |
| `skill.prompt` | ajoute ses consignes quand une de ses skills se lance |
| `command.run` | répond à `/roadmap` et à ses sous-commandes, à ses anciens noms (`/reglages`, `/controle`, `/maestro-bar`) et aux commandes des skills du plugin |
| `config.set` | redessine le panneau quand tu changes son thème |
| `ui.render`, `ui.press`, `ui.select`, `ui.focus`, `ui.scroll`, `ui.message`, `ui.close`, `ui.fault` | dessine le panneau, la bande au-dessus de la saisie et le volet Réglages, et répond à tes clics |
| `ui.input` | quand tu tapes dans un champ du panneau (la recherche, le nom d'un axe, un champ de la fiche) : garde en mémoire le dernier texte que le panneau a posé dans ce champ et l'heure de la touche, pour ne pas réécrire ton texte pendant que tu tapes (RM-842) ; n'écrit rien sur le disque et n'envoie rien |

## Les programmes lancés

| Programme | Lancé par | Quand et pourquoi |
|---|---|---|
| `git` | `hooks/cloud.tsx`, `hooks/reglages.tsx`, `hooks/secrets.ts`, `hooks/socle.tsx`, `hooks/vieux-tests.ts`, `scripts/commit_exact.py`, `scripts/one-at-a-time.sh`, `scripts/porte.py`, `scripts/prise.py`, `skills/audit/scripts/frictions.py`, `skills/doctor/scripts/doctor.py`, `skills/entretien/scripts/entretien.py`, `skills/impact/scripts/impact.py`, `skills/maestro/scripts/annuaire.py`, `skills/maestro/scripts/controle_prete.py`, `skills/maestro/scripts/copie_gardien.py`, `skills/maestro/scripts/documents_cloud.py`, `skills/maestro/scripts/etat_maestro.py`, `skills/maestro/scripts/prise_pr.py`, `skills/maestro/scripts/reco_cloud.py`, `skills/maestro/scripts/serie_main.py`, `skills/maestro/scripts/tests_lances.py`, `skills/onboarding/scripts/onboarding.py`, `skills/tasks/scripts/tasks.py` | lire l'état du dépôt du projet (branche, commits, fichiers changés, copies de travail ; la carte d'impact lit le diff et la liste des fichiers suivis ; la skill tasks lit les fichiers que change la branche d'une tâche en cours, #366 ; Maestro lit les fusions d'une série de main, #431 ; avant un départ en cloud, savoir si un document que cite la tâche est sur GitHub et à jour, RM-870 ; la lecture des frictions trouve le dossier `.git` où garder sa mémoire, #462 ; l'annuaire des projets trouve le dossier principal d'un projet quand tu lui donnes une copie de travail, #683) ; et, quand tu coches, rouvres ou édites une tâche dans le panneau, ou au report du jour des étapes de journée (#277), committer et pousser les seuls fichiers de la roadmap vers le dépôt distant du projet ; et, l'option « Branches nettoyées » allumée (#313), supprimer les branches déjà fusionnées sur main que rien ne tient (`git branch -d`, `git fetch --prune`, `git push origin :refs/heads/…`) ; et, quand le gardien de Maestro le lance (#746), `copie_gardien.py` met sa copie de test unique sur la tête d'une PR (`git fetch`, `git worktree add`, `git checkout --detach`) ou retire une copie sans perte (ses commits orphelins dans une branche `sauvegarde/…`, puis `git worktree remove` sans `--force`, qui refuse s'il reste du travail non commité) ; et, avant de fusionner une PR, `controle_prete.py` (RM-844) la lit dans une copie détachée temporaire (`git fetch`, `git worktree add --detach` sous `$TMPDIR`, crochets git coupés, puis `git worktree remove --force` de cette seule copie) : rien de son contenu n'est exécuté ; il lit la PR par `gh api` et, avec `--renvoyer`, y poste le commentaire qui la renvoie à sa session ; et, après l'écriture d'un fichier de test ou au « prête à fusionner », compter les lignes que ce test a perdues depuis main (`git diff --numstat --merge-base`, en lecture, RM-740) ; et, pour le commit d'une écriture du panneau, `commit_exact.py` pose les seuls textes écrits, sans relire le disque, et fait lancer par git (`git hook run`) les hooks `pre-commit` et `commit-msg` du dépôt, comme `git commit` (RM-740) ; et, dans un dépôt git, les écritures de la roadmap du panneau, de la skill tasks et de Maestro passent par la porte d'écriture `porte.py` (RM-897) : elle récupère la version en ligne (`git fetch`), rejoue les commits de la roadmap en attente dans une copie de travail temporaire à part (`git worktree add --detach`, `git cherry-pick`), pousse sans jamais forcer, puis avance le dossier (`git read-tree`, `git update-ref`), crochets du dépôt respectés au commit et au push (coupés pour le seul rejeu) ; et, au départ d'une session cloud seulement, poser la référence locale `origin/HEAD` absente du clone (`git remote set-head origin --auto`), sans laquelle la skill `security-review` ne se lance pas (RM-870) ; et, juste avant une carte de session cloud, avancer sur GitHub la branche de la session qui lance jusqu'à la branche principale (`git ls-remote`, `git fetch`, `git push origin <commit de main>:refs/heads/<branche>`, sans forcer), sans jamais publier un commit à elle, jamais une branche partagée comme `staging` ou `production` (RM-443) ; et, quand ta session lance ses tests par `tests_lances.py`, calculer l'empreinte de sa copie de travail (`git add -A` et `git write-tree` sur une copie temporaire de l'index : ton index et tes fichiers ne bougent pas, les contenus restent dans le `.git` local), pour savoir si un test a tourné sur ce que la PR livre (RM-895) ; et, quand une task se prend, se reprend, se libère ou se clôt, `prise.py` lit et avance la branche `prise/<task>` de ton projet, sans aucun fichier (`git ls-remote`, `git fetch`, `git commit-tree`, `git push`, jamais forcé), et l'efface à la clôture (`git push origin :refs/heads/prise/…`), pour qu'une seule session à la fois tienne la task (RM-896) ; et `prise_pr.py` lit l'adresse de ton dépôt distant et le dossier `.git` commun d'une copie de travail (`git config --get`, `git rev-parse`), pour joindre avec les mêmes accès le dépôt où vit la pull request (RM-903) ; le relevé d'entretien lit la liste des fichiers suivis (RM-880) |
| `grep` | `hooks/socle.tsx` | quand un message envoyé à une autre session reste « undelivered » : lire, dans les journaux de la session destinataire (`~/.claude/projects/`), les seules lignes des messages entre sessions (`grep -F '"peer"'`), en lecture seule, pour dire s'il est arrivé (#675) ; un journal trop gros ne se lit pas en entier |
| `env` | `hooks/socle.tsx`, `skills/entretien/scripts/entretien.py`, `skills/maestro/scripts/tests_lances.py` | poser `LC_ALL=C` devant une seule commande, `git rev-parse --git-dir`, pour lire en anglais la réponse de git : le garde-fou du dossier principal ne laisse passer une commande que si git dit que son dossier n'est dans aucun dépôt (RM-740) ; et, quand ta session lance ses tests par `tests_lances.py lancer -- <commande>`, lancer cette commande, celle que la session a écrite, quel que soit son programme, sans shell, en retirant les variables qui cachent les fichiers verts (`env -u AI_AGENT -u CLAUDECODE -u CLAUDE_CODE <commande>`, RM-895) ; et, seulement quand une session lance le relevé d'entretien avec `tests`, la commande de tests écrite par ton projet dans `docs/entretien.json`, découpée sans shell, pour trouver les tests instables (RM-880) |
| `curl` | `hooks/socle.tsx`, `skills/doctor/scripts/doctor.py` | quand tu cliques sur Rafraîchir dans le panneau : lire la dernière version publiée du plugin, pour te dire qu'une mise à jour existe ; dans le doctor, lire les empreintes publiées de ta version pour vérifier ta copie (voir plus bas) |
| `gh` | `hooks/socle.tsx`, `scripts/prise.py`, `skills/doctor/scripts/doctor.py`, `skills/onboarding/scripts/onboarding.py`, `skills/tasks/scripts/tasks.py` | la même lecture de version quand `curl` manque ; dans le doctor, vérifier que GitHub CLI est connecté (voir plus bas) ; à l'onboarding, lire les pull requests du projet pour en tirer la roadmap ; à la clôture d'une tâche cloud ou rattachée à une pull request (`tasks.py write --apply`), trouver sa pull request, lire ses commentaires et y poster « ligne close par Maestro le … » s'il n'y est pas déjà (#588) ; dans le panneau de Maestro, lire les pull requests des tâches cloud, dans le dépôt du projet et ceux qu'il déclare (`depots`), et, avant de reprendre une tâche arrêtée, le dernier commit de sa branche (RM-443) ; et, sur celle d'une session cloud ouverte depuis moins d'un jour qui rend compte sans avoir dit son cadrage, poster une fois « Maestro → session de #N : cadrage de départ manquant … » (#710) ; avant de libérer une task, `prise.py` lit (`gh api`) si sa branche a une pull request et, dans un dépôt de code distinct, la comparaison de la branche avec sa branche principale (`compare`) (RM-896) ; sans shell, les arguments en liste |
| `python3` | `hooks/socle.tsx`, `skills/maestro/scripts/livrer_serie.py`, `skills/mockups/scripts/serve.py` | lancer `porte.py`, isolé par `-I`, depuis le panneau (écrire, committer et pousser la roadmap) et depuis le livreur `livrer_serie.py` (envoyer ce qui attend), qui écrit et committe par `commit_exact.py` (RM-740, RM-897) ; `git` le relance aussi, isolé de même, comme pilote de fusion pendant un rejeu ; `prise.py`, isolé de même, quand le panneau prend, rend ou clôt une task (RM-896) ; et `serve.py` se relance lui-même, isolé par `-I`, en petit serveur local pour montrer une maquette dans le volet navigateur (#369) : il n'écoute que sur 127.0.0.1, ne répond que sous un jeton aléatoire placé dans l'adresse, ne sert que les fichiers web du dossier du projet (liste d'extensions : pages, styles, scripts, images, polices, texte), refuse tout chemin qui commence par un point (`.env`, `.git`) et tout en-tête Host étranger, ne signale un processus que si son serveur a prouvé qu'il détient le jeton, et s'arrête seul après 2 h sans requête ; et, à ton clic sur sa ligne « Maquettes » dans une fiche, le panneau lance `serve.py <page> --root <dossier de la page>`, isolé par `-I`, les chemins en arguments et sans shell : il réutilise le serveur de ce dossier, ou en démarre un, le même petit serveur local, qui ne sert alors que le dossier de la page, jamais le reste du projet ; une page hors du projet s'ouvre en fichier, sans serveur (#401) ; et, pour une capture que tu joins à une task, `python3 -I -c` crée le fichier de l'image dans le projet, les octets reçus sur son entrée standard, sans jamais remplacer un fichier (RM-411) ; et, seulement dans un projet qui déclare `livraison` (RM-881), le panneau lance `livrer_serie.py` quand une PR est prête, qui se relance lui-même en tâche détachée de l'app (elle survit à sa fermeture) : elle lance les scripts Python du plugin, `git` et `gh` (fusion de la PR, commentaire de renvoi, commit et push de la roadmap), puis les deux commandes `suite` et `publier` écrites dans le `.claude/roadmap.json` de ton projet, découpées sans shell ; une PR qui change ce fichier n'est jamais fusionnée par le script ; avant un `gh pr merge` de Maestro ou de son gardien, `prise_pr.py`, isolé de même, relit les prises et demande à GitHub, par `gh api` en lecture seule, si la PR (nommée par son numéro ou sa branche) revient à la personne ; il n'écrit rien pour cette question (RM-880) |
| `open` | `hooks/socle.tsx` | ouvrir un lien ou un fichier que tu as cliqué dans le panneau, avec l'app par défaut du Mac ; un fichier seulement s'il est rangé dans ton projet (chemin réel, liens résolus), ordinaire (jamais un dossier ni une app) et d'une extension de document : jamais un programme (#349) |
| `sips`, `mktemp`, `rm` | `hooks/socle.tsx` | faire la vignette d'une pièce jointe dans un dossier privé de `$TMPDIR`, puis la retirer |
| `sips`, `magick`, `convert` | `skills/maestro/scripts/fidelite.py` | seulement quand `fidelite.py poser --zone` recadre l'image que tu as collée dans le chat pour prouver qu'un rendu est fidèle à sa maquette (#357, #377) : `sips` sur le Mac, sinon ImageMagick (`magick`, puis `convert`) s'il est installé, dans une session cloud (#409) ; le script ne capture jamais l'écran ; rien ne sort de la machine |
| `claude` | `skills/doctor/scripts/doctor.py`, `skills/onboarding/scripts/onboarding.py` | `claude plugin list --json`, pour voir quelles copies du plugin sont installées et quels plugins sont actifs dans le projet ; `claude plugin details <plugin>` (onboarding, `plugins --couts`), pour le coût d'un plugin en tokens (#659) |
| `du` | `skills/doctor/scripts/doctor.py` | dans le doctor, mesurer la place d'une copie git du projet faite hors de l'app et inactive depuis 3 jours, pour te la signaler avec sa taille (#746) ; lecture seule, rien n'est supprimé |
| `mkdir`, `find` | `hooks/socle.tsx` | avant un réveil de Maestro (PR cloud, mission) ou un regard sur la branche d'une carte cloud, une fois par minute au plus : réserver ce geste pour qu'une seule session le fasse. Sous `~/.claude/roadmap-etat/cloud-wake/`, `mission-wake/` ou `cloud-watch/` seulement : `find … -delete` retire les réservations vides de ce projet de plus de 2 min, `mkdir -p` crée le dossier, `mkdir` crée la réservation (RM-817) |
| `find` | `hooks/secrets.ts`, `hooks/socle.tsx` | quand une commande Bash de la session cherche dans tout un dossier (`grep -r`, `rg`, `ag`, `git grep --no-index`) : lister, en lecture seule et sans les ouvrir, les seuls fichiers de secrets de ce dossier (`.env`, clés), pour refuser la recherche qui les afficherait ; pour `rg` et `ag`, `git check-ignore` écarte ceux que git ignore (RM-880). Une fois par chargement, au premier message : retirer les notes d'étapes de plus de 7 jours, `find ~/.claude/roadmap-etat/child-status -name '*.json' -mtime +7 -delete`, ce seul dossier, sans shell (RM-817) ; et les marques des rappels de plus de 30 jours, `find ~/.claude/roadmap-etat/method-marks -name '*.json' -mtime +30 -delete`, ce seul dossier (RM-732) |
| `node` | `skills/doctor/scripts/doctor.py` | lancer le contrôle du projet lui-même, `scripts/check.mjs` |
| `rm` | `hooks/socle.tsx`, `scripts/one-at-a-time.sh` | effacer ce que le plugin vient d'écrire lui-même : une vignette provisoire de `$TMPDIR`, une capture dont la ligne a été refusée (RM-411) ; rendre la place dans la file des tests lourds |
| `ps` | `hooks/socle.tsx` | dans le panneau de Maestro, quand la file des tests lourds n'est pas vide, au plus toutes les 30 s : savoir si les suites qui la tiennent vivent encore, pour ne pas montrer un verrou mort (#321) ; et dans l'écran « Ordinateur », seulement tant qu'il est ouvert, au plus toutes les 5 s : `ps -Ao pid=,ppid=,rss=,pcpu=,comm=`, en lecture seule, pour dire ce que chaque session et chaque test prend au Mac (RM-874) |
| `vm_stat`, `sysctl` | `hooks/socle.tsx` | avec ce `ps`, dans l'écran « Ordinateur » ouvert : la mémoire prise, la mémoire totale et le nombre de cœurs (`sysctl -n hw.ncpu hw.memsize`), en lecture seule ; rien n'est gardé ni envoyé (RM-874) |
| `plutil` | `hooks/socle.tsx` | quand le thème du panneau est « auto », et seulement quand la date ou la taille du fichier a changé : `plutil -extract userThemeMode raw -o - ~/Library/Application Support/Claude/config.json`, en lecture seule, pour savoir si l'app de bureau est en clair, en sombre ou suit le Mac, et choisir la palette du panneau (#417). Le fichier porte aussi le cache de jetons de l'app : il n'est jamais lu en entier ; `plutil -extract userThemeMode raw -o - <fichier>` n'en rend que la clé `userThemeMode`, la seule lue. |
| `defaults` | `hooks/socle.tsx` | seulement quand l'app de bureau suit l'apparence du Mac et que le thème du panneau est « auto », au plus toutes les 30 s : `defaults read -g AppleInterfaceStyle`, en lecture seule, pour savoir si le Mac est en clair ou en sombre (#417) |
| `sysctl`, `memory_pressure`, `pgrep` | `hooks/socle.tsx` | dans le panneau de Maestro, quand une tâche attend sa place ou va partir, au plus toutes les 30 s : lire la charge du Mac et ses cœurs (`vm.loadavg`, `hw.ncpu`), son swap (`vm.swapusage`), sa mémoire libre (`memory_pressure -Q`, en lecture seule) et le nombre de sessions `claude` vivantes (`pgrep -x claude`, des numéros de processus seulement), pour différer un lancement quand la charge dépasse 2 × cœurs, que la mémoire est tendue ou que le Mac porte trop de sessions (#324, #403) |
| `awk`, `basename`, `date`, `dirname`, `getconf`, `head`, `kill`, `ls`, `memory_pressure`, `mv`, `perl`, `ps`, `sed`, `seq`, `sleep`, `sort`, `stat`, `sysctl`, `tr`, `wc` | `scripts/one-at-a-time.sh` | tenir la file des tests lourds, une seule pour le Mac (#323) : ses places, l'âge et le PID de qui les tient, le projet de chaque suite, la charge et la mémoire du Mac (#403 ; `perl` ne sert qu'à lire l'heure à la microseconde ; quand une place est tenue, `ps` lit aussi le numéro de chaque processus et celui de son parent, rien d'autre, pour laisser partir une commande que lance déjà la suite en cours, RM-828 ; pendant un contrôle de types, `ps` lit aussi, chaque seconde, la mémoire de chaque processus, pour retenir ce que ce contrôle a pris, et `sysctl` la mémoire totale du Mac, RM-839) ; `kill` n'arrête que le shell d'une attente dont la session est morte (son parent est devenu launchd, ppid 1, #403) |
| `mkdir` | `hooks/socle.tsx`, `scripts/one-at-a-time.sh` | créer un dossier avant d'y écrire : `docs/retours/<numéro>/` du projet pour une capture que tu joins à une task (RM-411) ; celui des places de la file des tests lourds (#323) ; et, à ton clic sur un document de la fiche d'une task ou sur sa ligne « Maquettes », dont le document vit sur sa branche, `.claude/a-valider/<numéro>/` dans le dossier de ta session, où se pose la copie à lire (#790) |
| `renice` | `scripts/one-at-a-time.sh` | baisser la priorité de la suite de tests qui prend sa place (nice 10, ses propres processus seulement), pour qu'elle cède le processeur aux sessions qui travaillent (#323) |

## Les outils de l'app

Le module appelle ces outils de l'app de bureau quand tu cliques dans le panneau, pour lire l'état des
sessions, et, chez Maestro, pour éteindre son propre Remote Control, celui d'une session finie juste avant de l'archiver, et
pour s'épingler, comme son gardien :

| Outil | Pourquoi |
|---|---|
| `mcp__ccd_session__start_session` | lancer une session sur une tâche (bouton ▶), ou la session du jour d'une routine, qui lance la skill nommée par sa ligne (`skill:`, #280) |
| `mcp__ccd_session__dismiss_task` | retirer une carte de session de cette conversation qui attend encore ton clic sur Start, quand tu lances la même tâche ailleurs (cloud ou Mac, #465) : la carte d'avant ne retient pas le départ ; et, seul, chez Maestro, retirer la carte cloud d'une tâche prête, sans clic depuis plus de dix minutes, pour la lancer au Mac si une place y est libre (RM-857) ; jamais une carte dont tu as choisi le cloud, ni une tâche qui garde ton clic |
| `mcp__ccd_session_mgmt__list_sessions`, `mcp__ccd_session_mgmt__get_session` | lire les sessions liées et leur état, pour Maestro et la fiche d'une tâche |
| `mcp__ccd_session_mgmt__send_message` | envoyer un message à une session que tu choisis dans le panneau ; et, seul, quand une session écrit `Cross-projet : <projet>` suivi d'un bloc (#683) : un message au Maestro ouvert de ce projet, d'un texte fixe qui annonce sa boîte d'arrivée et ne porte rien du finding (le projet d'origine et sa tâche, réduits à des lettres, chiffres et quelques signes) ; et, seul, quand les PR cloud d'un de tes projets n'ont été lues par personne depuis cinq minutes (#716) : un message à son gardien ou à son Maestro, même depuis une session d'un autre projet, qui ne porte que le numéro de la tâche, son état et celui de la PR ; et, seul, quand une session du projet est arrêtée depuis plus de quinze minutes (RM-857) : un message à son Maestro, qui ne porte que le titre de la session, son identifiant et la durée ; et, seul, quand une session s'est fait refuser trois fois la même commande (RM-857) : un message à son Maestro, qui ne porte que le titre de la session, son identifiant et le nom de la commande, trois mots simples au plus, jamais un texte cité, une variable ni un en-tête |
| `PushNotification` | te prévenir, sur le Mac et sur le téléphone si Remote Control est allumé sur la session qui l'envoie, qu'une session du projet attend ta réponse depuis plus de quinze minutes (RM-857) ; une fois par arrêt, avec le titre de la session et la durée, rien d'autre |
| `mcp__ccd_session_mgmt__stop_session` | arrêter le tour d'une session de tâche pour la mettre en pause : pour laisser passer une tâche prioritaire, ou à ton clic sur Pause dans l’écran « Ordinateur » ; elle reprend seule à son tour |
| `mcp__ccd_session_mgmt__set_session_title` | nommer du nom court de son projet (« AAFES ») la session où tu dis « Maestro », une fois, quand son titre n'est pas celui d'une tâche (#597) |
| `mcp__ccd_session_mgmt__set_session_permission_mode` | passer une session lancée en bypass, si tu as allumé le réglage « Lancer en bypass » |
| `mcp__ccd_session_mgmt__set_remote_control` | dans la session Maestro en Bypass ou en Auto : éteindre son propre Remote Control, pour que ses départs partent sans clic, et de nouveau si l'app le rallume (cinq refus au plus) ; l'éteindre aussi sur la session d'une tâche close, juste avant de l'archiver. Il reste allumé sur les sessions qu'il lance ; il n'est jamais allumé par le plugin (RM-857) |
| `mcp__ccd_session_mgmt__archive_session`, `mcp__ccd_session_mgmt__unarchive_session` | archiver ou désarchiver une session, à ton clic ; archiver d'office la session d'une tâche dont la ligne vient d'être close par `tasks.py`, à l'arrêt et non épinglée (#669) |
| `mcp__ccd_sidebar__set_pinned` | épingler la session Maestro ou gardien, par elle-même, pour que l'app ne l'archive pas seule ; quand tu demandes à Maestro d'archiver, retirer d'abord l'épingle (la sienne, celle de son gardien), et la remettre si l'app refuse (#617) |
| `mcp__ccd_window__open_session_in` | ouvrir une session à côté, à ton clic |
| `mcp__ccd_view__show_pane` | ouvrir un fichier dans le volet Fichiers de l'app, ou montrer le volet navigateur |
| `mcp__Claude_Browser__preview_start` | ouvrir la page de maquettes d'une tâche dans le volet navigateur, à ton clic (#306) : en http par le serveur de `serve.py` quand il tourne pour le projet, sinon le fichier (#401) |
| `mcp__ccd_view__get_layout` | savoir si ta session est à l'écran avant d'y montrer le volet navigateur, à ton clic sur la ligne « Maquettes » de la fiche |

## Ce qui sort de la machine

| Vers | Quand | Ce qui part |
|---|---|---|
| `raw.githubusercontent.com` | quand tu cliques sur Rafraîchir dans le panneau, par `curl` ; et quand le doctor tourne | une simple lecture du `plugin.json` publié dans le dépôt public `bbr21/roadmap-plugin`, et pour le doctor de son `CHECKSUMS.txt` ; rien de toi n'est envoyé |
| `api.github.com` | la même lecture par `gh`, quand `curl` manque ; à l'onboarding, la liste des pull requests du projet ; dans le doctor, quand ta version n'est plus la dernière, la liste des commits du dépôt public, par `curl` ; et à la clôture d'une tâche cloud ou rattachée à une pull request, par `gh`, sur la pull request de cette tâche dans le dépôt de ton projet (#588) | ta connexion GitHub CLI, comme pour toute commande `gh` ; rien pour le doctor, qui lit sans connexion ; à la clôture, le commentaire « ligne close par Maestro le AAAA-MM-JJ, version X.Y.Z » ; pour une session cloud sans cadrage dit, le rappel « Maestro → session de #N : cadrage de départ manquant … », un texte fixe, une fois par pull request (#710) ; chacun finit par la marque invisible `<!-- roadmap:maestro -->`, qui le distingue du compte rendu de la session (#721) ; rien d'autre |
| le dépôt distant de ton projet | quand tu coches, rouvres ou édites une tâche dans le panneau | un commit des seuls fichiers de la roadmap, poussé par `git push` vers le `origin` que ton projet a déjà |
| le dépôt distant de ton projet | quand une session, Maestro ou le panneau prend, reprend, libère ou clôt une task (RM-896) | la branche `prise/<task>`, sans fichier : le nom de la branche de travail, « mac » ou « cloud », l'identifiant de la session et l'heure ; signée « roadmap », sans ton nom ni ton email |
| le dépôt distant de la pull request : celui de ton projet, ou celui de son code quand il vit ailleurs (`depot`, `depots`, RM-903) | quand Maestro, son gardien, le livreur ou un relecteur prend une pull request, avance son étape ou la lâche (RM-898) | la branche `prise/pr`, sans fichier : pour chaque pull request tenue, son numéro, celui de la tâche, le rôle qui la tient, le nom de session d'un relecteur et l'heure ; signée « roadmap », sans ton nom ni ton email |
| le dépôt distant de ton projet | après l'archivage d'une session, et au démarrage d'une session au plus toutes les 10 minutes, l'option « Branches nettoyées » allumée (#313) | la suppression des branches déjà fusionnées sur main que plus rien ne tient (`git push origin :refs/heads/…`), après un `git fetch --prune` |
| le dépôt distant de ton projet | au départ d'une session cloud dont le clone n'a pas `origin/HEAD` (RM-870) | une lecture du nom de sa branche par défaut, par `git remote set-head origin --auto` ; rien n'est envoyé |
| le dépôt distant de ton projet | juste avant une carte de session cloud, posée par le panneau ou par Claude (RM-443) | la branche de la session qui lance, avancée ou créée au niveau de la branche principale par `git push`, sans forcer ; seuls des commits déjà sur la branche principale de GitHub partent, jamais les tiens |
| `$.model.complete` | une fois par tâche nouvelle | le libellé de la tâche part à Claude, sur ton compte et par l'app, pour en tirer un titre court ; modèle réglable (« Modèle des titres courts ») |
| `$.model.complete` | quand tu ouvres la fiche d'une tâche sans résumé dont la première phrase dépasse cinq lignes, une fois par libellé (RM-411) | le libellé de la tâche part à Claude, sur ton compte et par l'app, pour en tirer un résumé court, gardé sur ta machine ; même modèle que les titres courts |
| `$.model.complete` | une fois par tâche ouverte, puis quand sa ligne ou ses documents changent | sa ligne, avec le début de sa spec et de sa fiche, part à Claude, sur ton compte et par l'app, pour conseiller « Cloud » ou « Local » et dire sa charge ; un document rangé hors de ton projet (chemin réel, liens résolus) n'est ni lu ni envoyé (F354) |
| `127.0.0.1` | quand une maquette est montrée dans le volet navigateur (#369), et à ton clic sur la ligne « Maquettes » de la fiche (#401) | rien ne sort : le petit serveur de `serve.py` n'écoute que sur cette adresse locale, sert le dossier de ton projet et ne répond qu'à un en-tête Host local ; au clic, `serve.py --url` vérifie qu'il détient son jeton avant d'en donner l'adresse |
| `claude.ai` | jamais par le plugin | une adresse affichée dans un message (la page des plugins), que tu ouvres si tu veux |
| `github.com` | jamais par le plugin | le doctor lit l'adresse du dépôt de ton projet pour l'afficher sans `https://github.com/` |

Les autres gestes du module restent dans l'app : `$.prompt.submit` envoie dans ta session le message
d'un bouton du panneau (le brief d'une tâche lancée), `$.prompt.fill` pré-remplit ta saisie sans
l'envoyer, `$.command.run` lance `/compact` quand tu le demandes, `$.ui.copy` copie un texte dans le
presse-papiers à ton clic, `$.config.set` règle une option du plugin (le compte, passé seul en Team quand
le moteur saute les hooks). Au départ d'une tâche en cloud, son brief porte aussi le texte des documents qu'elle cite et que
GitHub n'a pas, ou a en plus ancien (RM-870) : des fichiers `.md`, `.txt` ou `.csv` de ton projet seulement, liens résolus, jamais
un fichier ni un dossier caché (`.env`, `.claude/`), 4 000 signes par document et 12 000 en tout ; il part dans ta session
cloud, sur ton compte, et le lancement nomme ces documents.

## Les fichiers écrits

| Fichier | Écrit par | Quand |
|---|---|---|
| la roadmap du projet : `ROADMAP.md`, `ROADMAP-fait.md`, `ROADMAP-bilans.csv` | `hooks/socle.tsx` | quand tu coches, rouvres ou édites une tâche dans le panneau, ou la lances en cloud (`ROADMAP.md`, sa ligne prise, #416) ; et `ROADMAP.md` seul, une fois par jour au démarrage d'une session, pour reporter à la semaine suivante les étapes de journée passées (`due:` seul, #277) |
| l'état du panneau, dans le stockage du plugin que tient l'app | `hooks/socle.tsx` | en continu |
| `~/.claude/roadmap-etat/` : les états qui changent chaque minute, un petit fichier chacun (RM-817) : les étapes d'une session (`child-status/`), la liste des sessions de l'app, leurs titres et leurs dossiers, qu'une session lit pour toutes les autres (`sessions-list/`, RM-843), la liste des pull requests d'un projet (`cloud-prs/`), les réveils de Maestro (`cloud-wake/`, `mission-wake/`), les cartes cloud dont le panneau guette la branche (`cloud-watch/`), les tasks nées d'une session, par leur projet, leur numéro et leur nom (`thread/`, RM-398), les marques des rappels de fin de tour d'une session, les noms des skills et commandes lancées, les rappels déjà donnés et les commits concernés (`method-marks/`, RM-732), et leurs réservations (des dossiers vides `.prise-…`), hors de tout projet et de git | `hooks/socle.tsx` | quand une session lancée par une autre avance sa liste d'étapes, pose une question ou rend son récap ; quand une session dont le panneau n'est pas à l'écran relit la liste des sessions (toutes les 15 s au plus) ; quand le panneau relit les pull requests (une fois par minute au plus) ; quand Maestro, son gardien ou une session qui les relaie lit les PR ou rappelle une mission (une fois par minute au plus) ; quand une carte cloud est posée ou démarre, et tant qu'une carte attend (une fois par minute au plus) ; à la fin d'un tour où la session d'une task en a fait naître une autre ; les notes d'étapes de plus de 7 jours sont supprimées ; les marques : quand une skill est lancée, une maquette montrée ou un rappel de méthode donné, et vidées par `/clear` en cloud ; celles de plus de 30 jours sont supprimées |
| un dossier temporaire sous `$TMPDIR` : la copie d'une PR à contrôler, ou le texte du commentaire de renvoi, effacés aussitôt | `skills/maestro/scripts/controle_prete.py` | quand le gardien de Maestro contrôle une PR avant de la fusionner (RM-844) |
| dans le dossier `.git` du projet, `tests-lances/` : une ligne par passage de tests, la commande, les fichiers verts, rouges et sautés ; et le compte rendu que ta session prépare, où s'écrit la liste des tests lancés | `skills/maestro/scripts/tests_lances.py` | quand une session de code lance ses tests, puis avant qu'elle se dise prête (RM-895) |
| les vignettes des pièces jointes, dans un dossier privé de `$TMPDIR` | `hooks/socle.tsx` | quand une fiche montre une image |
| `~/.claude/roadmap-annuaire/<projet>/` : l'annuaire des projets de ce Mac (`projet.json`, `maestro.json`, `boite/`, `lus/`, #683), hors de tout projet et de git | `hooks/socle.tsx` | au démarrage d'une session dans un projet à roadmap (son `projet.json`, s'il manque ou diffère ; ni une copie de travail ni un dossier temporaire) ; à la fin d'un tour où la session écrit `Cross-projet : <projet>` suivi d'un bloc de code (le finding, déposé dans la boîte du projet visé, seul, sans ton oui) ; à la fin d'un tour où une session que Maestro n'a pas lancée écrit un finding ou son compte rendu (déposés dans la boîte de son propre projet, seuls, sans ton oui, RM-551) ; quand Claude pose une carte de session vers un autre projet qui n'a pas cette task (la carte est refusée, son titre, son contexte et sa consigne vont dans la boîte de ce projet, RM-551) ; chez un Maestro, la session qu'il a ouverte (`maestro.json`) |
| `~/.claude/roadmap-annuaire/<projet>/` (la même) | `skills/maestro/scripts/annuaire.py` | `inscrire` : à l'onboarding, et au `doctor.py --reparer` (les projets branchés qui n'y sont pas) ; `sort` : quand Maestro range un finding reçu (il passe de `boite/` à `lus/`, et la réponse part dans la boîte du projet d'origine) |
| `~/.claude/reglages-session.json` | `hooks/reglages.tsx` | quand tu changes un réglage de session, ou « Autoriser le cloud », dans le volet Réglages |
| `.claude/roadmap.json` du projet, sa clé `mission` seule | `hooks/reglages.tsx` | quand tu changes « Mission de la fiche » dans la section « Ce projet » du volet Réglages |
| l'état du serveur de maquettes, dans `$TMPDIR/roadmap-maquettes/` (dossier privé en 0700, qui t'appartient ; dossier, port, PID, jeton, écrit en 0600) | `skills/mockups/scripts/serve.py` | quand une maquette est montrée en http, effacé à l'arrêt du serveur |
| `~/.claude/locks/heavy-tests/` | `scripts/one-at-a-time.sh` | autour d'une suite de tests lourde, d'un contrôle de types ou d'un build complet ; `types-memory.tsv` y garde, pour chaque projet et dossier contrôlé, la mémoire la plus haute vue, en Mo (RM-839) ; `passed-<PID>`, le temps de l'attente, y dit quelle suite est passée devant une commande retenue (RM-878) |
| `roadmap-frictions.json`, dans le dossier `.git` du projet (sinon `~/.claude/`) : la date de la dernière lecture de la semaine et les frictions écartées, rien de tes bilans | `skills/audit/scripts/frictions.py` | quand Maestro fait la lecture des frictions de la semaine, ou que tu réponds « Pas maintenant » à une friction proposée (#462) |
| `~/.claude/roadmap-redites.json` : la date de la dernière lecture et les points que tu redis d'une conversation à l'autre, chacun en une phrase avec son sort ; aucun de tes messages | `skills/audit/scripts/redites.py` | une fois par semaine pour tous tes projets, quand un Maestro relit ce que tu as tapé depuis 28 jours dans tes conversations Claude Code de cet ordinateur, tous projets confondus ; la lecture reste dans sa conversation (RM-732) |
| dans le dossier `.git` du projet : `roadmap-livraison.json` (la file, la série en cours, les messages à relayer), `roadmap-livraison.tsv` (les PR livrées), `roadmap-livraison.log`, ses verrous, et `roadmap-prises-pr.json` ; puis les fichiers de la roadmap, committés et poussés | `skills/maestro/scripts/livrer_serie.py` | seulement dans un projet qui déclare `livraison`, quand une PR prête y est déposée (RM-881) |
| la roadmap du projet, après une copie de sauvegarde à côté d'elle | `skills/audit/scripts/audit.py` | quand tu valides un audit, ou une écriture de la skill tasks, qui passe par lui |
| une roadmap synthétique (`ROADMAP.md`, `ROADMAP-fait.md`, `ROADMAP-bilans.csv`, `.claude/roadmap.json`), aucune donnée réelle, dans un dossier temporaire neuf, effacé à la fin ; ou dans celui que nomme `--dossier`, gardé à la fin, et refusé s'il n'est pas vide | `skills/tasks/scripts/banc_tasks.py` | quand on chronomètre `tasks.py write` sur une grosse roadmap, à la main ou par son test (#649) |
| les fichiers que pose l'onboarding dans le projet (`CLAUDE.md`, `docs/`, `roadmap/`, `scripts/`, `.claude/roadmap.json`…) | `skills/onboarding/scripts/onboarding.py` | quand tu lances l'onboarding et valides son plan |
| `.claude/settings.json` du projet, ses clés `enabledPlugins` et `permissions.deny` seules (les autres gardées) ; `.claude/roadmap.json`, sa clé `connecteurs` | `skills/onboarding/scripts/onboarding.py` | `plugins --appliquer` : quand tu valides le jeu de plugins du projet (#659) ; `connecteurs --garder`, `--ajouter`, `--retirer` ou `--appliquer` : quand tu choisis les connecteurs du projet (#328) |
| la roadmap importée, après une copie de sauvegarde | `skills/onboarding/scripts/importer.py` | quand l'onboarding reprend une roadmap existante |
| la copie d'un document du dossier d'une task (spec, plan, maquettes), lu sur la branche de la task, dans `.claude/a-valider/<numéro>/` du dossier de ta session | `hooks/socle.tsx` | à ton clic sur un document de la fiche, quand le document vit hors des dossiers de ta session (#790) ; sur sa ligne « Maquettes », quand la page n'est que sur la branche (RM-411) |
| la base git du projet : les objets, l'index et la branche courante, avec les seuls fichiers de la roadmap que le panneau vient d'écrire (et une capture jointe) ; un index provisoire dans un dossier temporaire, effacé aussitôt | `scripts/commit_exact.py` | quand tu coches, rouvres, édites ou reportes une task dans le panneau, et au report des étapes de journée (RM-740) |
| les fichiers de la roadmap (et une capture jointe), committés puis poussés ; dans le dossier `.git` du projet, `roadmap-porte.json`, le journal qui finit une écriture coupée, effacé ensuite (une écriture qui ne peut plus se reprendre le garde sous `roadmap-porte.json.<date>`) ; une copie de travail temporaire sous `$TMPDIR`, effacée ; les références `refs/roadmap/ecartees/…` (un commit mis de côté, gardé) et `refs/roadmap/reglees/…` (un commit déjà réglé que le dossier n'a pas encore rattrapé) | `scripts/porte.py` | à chaque écriture de la roadmap d'un projet dans git, depuis le panneau, la skill tasks ou Maestro, et quand le livreur envoie ce qui attend (RM-897) |
| une image collée, dans `docs/retours/<numéro>/` du projet, et son chemin dans `pj:` de la ligne de la task, au même commit, poussé avec elle quand la roadmap est suivie par git | `hooks/socle.tsx`, `hooks/capture-jointe.ts` | à ton message qui suit un clic sur « + Capture » de la fiche, dans les dix minutes et tant que la fiche reste ouverte ; ligne refusée, l'image s'efface (RM-411). Comme la copie du dessus, elle ne suit aucun lien hors du dossier (`writeUnder`) |
| la fiche d'une task, `fiches/<numéro>.md` à côté de la roadmap (son résumé simple, ses notes), avec la roadmap et après la même copie de sauvegarde | `skills/onboarding/scripts/importer.py` | quand la skill tasks ajoute ou complète une task avec un résumé (`tasks.py write --apply`, #790) |
| `ROADMAP-findings.json`, à côté de la roadmap du projet | `skills/maestro/scripts/findings.py` | quand Maestro relève au registre ce qu'une session a trouvé hors de sa tâche, ou lui donne son sort (#531) ; et quand il relit la fin d'une mission cloud (`mission_cloud.py fin --ecrire`, qui passe par lui) |
| `ROADMAP-mesures.csv`, à côté de la roadmap du projet : une ligne par session et par jour, que des comptes et des noms de skills, jamais un texte de conversation | `skills/tasks/scripts/mesures.py` | quand Maestro relève les sessions de cet ordinateur (`mesures.py relever`, à son premier tour du jour), ou les comptes qu'une session cloud a collés dans sa pull request (`findings.py relever --pr`) (RM-732) |
| `fidelite.html` et `capture-panneau.png`, dans le dossier du chantier (`docs/plans/<type>-<slug>/`) | `skills/maestro/scripts/fidelite.py` | quand une session pose la preuve de fidélité d'un rendu à sa maquette (#357) |
| `ROADMAP.md` du projet, la ligne d'une tâche que tu viens de démarrer en cloud depuis une carte de Maestro (`qui:`, `branche:`, `lieu:cloud`, montée dans « En cours »), ou que ta session du Mac prend ou libère | `skills/maestro/scripts/prendre_cloud.py` | quand l'app dit à Maestro que tu as démarré sa carte cloud (#458) ; `--mac`, `--liberer` : quand une session du Mac prend sa task ou la rend (RM-896) |
| la base git du projet : le commit sans fichier de `prise/<task>`, et la référence `refs/prises/<task>` quand le projet n'a pas de dépôt distant où pousser ; `.claude/prises.git` quand il n'a pas de git | `scripts/prise.py` | quand une task se prend, se reprend, se libère ou se clôt (RM-896) |
| `roadmap-check-vert`, dans le dossier `.git` du projet (la liste des arbres dont les tests ont passé, que `tools/release.py` tient aussi) ; et, dans la VM d'une session cloud, le fichier que nomme `--sortie` (le commentaire du résultat) | `skills/maestro/scripts/suite_cloud.py` | `lire --marquer` : quand Maestro relit une suite de main verte, faite dans une session cloud, sur l'arbre même de ton dossier, pour que la publication ne relance pas ses tests (#450) ; `lancer --sortie` : dans la VM, à la fin de la suite |
| `roadmap-missions.json`, dans le dossier `.git` du projet, le commun depuis un worktree (sinon son `.claude`) : l'état de chaque mission cloud (en cours, fait, échec, sans phrase), sa phrase de fin et l'heure, 50 au plus | `skills/maestro/scripts/mission_cloud.py` | `fin --ecrire` : quand Maestro relit la fin d'une mission cloud, pour que le panneau la montre (#509, #469) |
| `roadmap-prises-pr.json`, dans le dossier `.git` du projet (celui du dossier principal depuis une copie de travail, d'où un ancien fichier de `.claude` est alors retiré, RM-903 ; sinon son `.claude`) : qui, de Maestro ou de son gardien, tient chaque PR prête (numéro de la tâche, depuis quand, dernière étape) ; la copie des branches `prise/pr` des dépôts du projet, quand il en a (RM-898) | `skills/maestro/scripts/prise_pr.py` | `prendre`, `etape`, `lacher`, `lire` : quand Maestro ou le gardien prend une PR avant de la fusionner, puis à chaque étape, pour que le panneau refuse la fusion à l'autre et redise « Reprends » (#723) |
| `ROADMAP.md` du projet, la ligne d'une tâche partie en cloud, dont seul `lieu:cloud` est retiré | `skills/maestro/scripts/repli_mac.py` | quand Maestro replie sur le Mac une tâche dont la session cloud a calé (#416) |

Le module ne modifie jamais ton code : il n'écrit que la roadmap, ses propres réglages et son état ; la preuve de fidélité ne s'écrit que dans le dossier du chantier.

## Ce que l'onboarding pose dans ton projet

L'onboarding copie des modèles dans ton projet. Ils ne tournent pas dans le plugin : une fois copiés, ce
sont des fichiers de ton projet, que tu lis avant de les committer. Trois sont du code :

- `skills/onboarding/references/modeles/scripts/check.mjs` : le contrôle du projet (liens des docs,
  grammaire de la roadmap, aucun secret suivi), lancé par toi avant un commit ;
- `skills/onboarding/references/modeles/scripts/session-start.sh` : le hook de début de session du projet,
  qui affiche les chantiers en cours ;
- `skills/onboarding/references/modeles/scripts/new-session.sh` : crée la copie de travail d'une session.
- `skills/onboarding/references/modeles/scripts/garde-gestes.py` : le hook posé avant chaque commande Bash du projet ;
  il lit la commande sans la lancer, n'écrit rien, et refuse un geste irréparable (push forcé, suppression de `main`,
  `reset --hard`…) en disant à Claude la commande à écrire ; il ne te demande ton accord que pour un geste que tu as
  demandé (RM-824).
- `skills/onboarding/references/modeles/dot-githooks/pre-push` : le hook que git lance avant d'envoyer ; il lit ce qui
  part, n'écrit rien, et refuse un push forcé ou la suppression de `main`. `session-start.sh` le copie depuis
  `origin/main`, jamais depuis la branche ouverte, dans les hooks git du dépôt, si le dépôt n'a pas de `pre-push` à lui.

Les mêmes interdits valent pour eux : le test les vérifie aussi.

## Quatre choses à expliquer

- **Le doctor et l'onboarding lisent ce que tes sessions ont chargé** (#328), sur ta machine seulement. Dans les fiches
  de session de l'app de bureau (`~/Library/Application Support/Claude/claude-code-sessions`), ils ne gardent que le nom,
  l'adresse et l'identifiant de chaque connecteur ; dans le journal de la dernière session du projet, que les noms des
  outils et des skills annoncés. Aucun message, aucun jeton ; rien n'est envoyé.
- **Le doctor demande à `gh` son jeton** (`gh auth token`), pour savoir si GitHub CLI est connecté. Il ne
  lit que le code de retour : le jeton n'est ni affiché, ni gardé, ni envoyé.
- **La ligne « Maquettes » de la fiche démarre le serveur de maquettes et lit son adresse, jeton compris** (#401). À ton
  clic, `serve.py <page> --root <son dossier>` réutilise le serveur de ce dossier s'il prouve qu'il détient son jeton (état privé dans
  `$TMPDIR/roadmap-maquettes/`, en 0700), ou en démarre un, qui s'arrête seul après 2 h sans requête, puis rend
  l'adresse. Le panneau ne l'accepte
  que de la forme `http://127.0.0.1:<port>/<jeton>/<page>` et ne la donne qu'au volet navigateur de l'app, ou
  à Claude dans ta session quand il doit ouvrir le volet à sa place (mode auto, volet que le panneau ne peut
  pas montrer) ; sans serveur, il y ouvre le fichier. Le message à Claude ne porte que l'url à ouvrir, jamais
  une commande bâtie sur un nom de fichier. Le panneau ne garde pas le jeton (la trace d'un clic, au store,
  le masque).
- **La file des tests lourds modifie certaines commandes Bash.** Quand Claude lance une suite de tests
  lourde (`claude plugin test`, `npm test`, `vitest`, `jest`, `playwright test`, `xcodebuild test`…), un contrôle de types (`npm run typecheck`,
  `tsc`) ou un build complet (`npm run build`, `next build`, RM-839), même par `npx`, `pnpm` ou `yarn` (RM-865), dans une boucle ou un `bash -c` (RM-872), le hook place `scripts/one-at-a-time.sh`
  devant et derrière, dans la même commande, pour qu'une seule suite tourne à la fois par projet.
  `ROADMAP_QUEUE=off` le court-circuite.

## Vérifié à chaque version

`tools/securite.py`, lancé par `python3 tools/release.py check` avant chaque publication, lit le code
installé du plugin et le compare à cette page. La publication est refusée si :

- un hook, un programme, un outil de l'app, une adresse, un fichier qui écrit ou un geste sensible manque
  sur la page, ou si la page en annonce un que le code n'a pas ;
- un programme est lancé par un autre fichier que celui que la page nomme, ou d'une façon que le test ne
  sait pas lire ;
- le code utilise `eval`, `new Function`, un `import()` dynamique, `exec`, `os.system`, `shell=True`, ou
  cache une longue chaîne encodée ;
- le plugin gagne un `package.json`, un serveur MCP ou un hook `command`.

`tools/test_securite.py` plante chacun de ces écarts dans un plugin jetable et vérifie qu'il est vu. Un
changement de l'un d'eux doit donc changer le code et cette page ensemble.

## Vérifier que ta copie est une vraie version

Chaque version publie `CHECKSUMS.txt` à la racine du dépôt public : l'empreinte SHA-256 de chaque fichier
installé du plugin. Pour comparer ta copie à la dernière version publiée :

```bash
cd ~/.claude/plugins/cache/roadmap/roadmap/<version>
curl -fsSL https://raw.githubusercontent.com/bbr21/roadmap-plugin/main/CHECKSUMS.txt | grep -v '^#' | shasum -a 256 -c --quiet
```

Le doctor du plugin le fait pour toi : il compare chaque copie installée (catalogue local et magasin
du compte) aux empreintes de sa version et dit « identique » ou nomme les fichiers changés, en trop ou
manquants, et signale tout lien symbolique ; seul le cache que Python écrit à côté d'un script publié
(`__pycache__/*.pyc`) est admis sans être comparé. À la main : `<version>` est celle que tu as (`claude plugin list`). Rien ne s'affiche si tout est identique ; sinon,
la commande nomme chaque fichier changé ou manquant. Pour une version plus ancienne, prends le
`CHECKSUMS.txt` du commit « roadmap <version> » du dépôt public. Depuis le dépôt du plugin,
`python3 tools/release.py empreintes <dossier installé>` signale aussi les fichiers en trop.

## Les limites honnêtes

- Claude Code installe un plugin depuis son dépôt, et une mise à jour apporte ce que contient la nouvelle
  version, pour ce plugin comme pour tout autre. Les versions ne sont publiées que par son auteur. Avant
  de mettre à jour, tu peux lire les changements dans l'historique du README du plugin et vérifier la
  nouvelle version par ses empreintes.
- Les skills sont des consignes que suit Claude : ce qu'il fait en les suivant passe par tes réglages de
  permission, comme toute autre tâche. Le texte de ta roadmap part à Claude quand il la lit, sur ton
  compte, comme le reste de ta session.
