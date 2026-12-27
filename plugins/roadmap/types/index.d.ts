declare module 'claude-code' {
  interface PluginState {
    'roadmap': {
      /** L'état qu'un clic change, écrit d'un coup : filtres, sections, tâche choisie, lancement. */
      view: View
      /** Le texte de la recherche, vide sans recherche. */
      search: string
      /** Empreinte des deux fichiers (somme des mtime) : un changement redessine le panneau. */
      stamp: number
      /** Monte à chaque écriture des titres courts : le panneau se redessine. */
      titlesVersion: number
      /** Pourquoi les titres courts manquent, vide quand tout va bien. */
      titleNote: string
      /** Monte quand le thème de Claude Code change : le panneau se redessine dans l'autre palette. */
      themeStamp: number
      /** Monte à chaque « Réessayer » d'une roadmap illisible : le panneau relit les fichiers. */
      retry: number
      /** Monte quand une session lancée change d'état : le panneau se redessine. */
      liveVersion: number
      /** #416 : redessine la fiche (interrupteur Cloud | Mac, reco lue) sans recharger les données du panneau. */
      recoStamp: number
      /** Génération des zones de clic (suffixe `-g<N>` de leurs clés) : monte quand leur cadre n'a pas dit « prêt ». */
      zoneGen: number
      /** Monte à la fin du mouvement d'une case cochée ou rouverte (#182) : la case redevient fixe, la cochée quitte les ouvertes. */
      checkMove: number
      /** Pourquoi les autres sessions manquent (liste refusée ou illisible) ; vide quand la liste se lit. */
      scanNote: string
      /** Monte après chaque écriture des réglages de session (par le volet Réglages ou ailleurs) : le volet se redessine. */
      prefsStamp: number
      /** Monte après un clic sur « Autoriser le cloud » du volet Réglages (RM-625) : les dessins qui lisent ce réglage se refont. */
      cloudStamp: number
      /**
       * Le bloc des réglages de session donné en dernier à la conversation (#116) : par le démarrage
       * classique, ou par un message quand sec-default saute ce démarrage. Vide après un `/clear` ou une
       * compaction, vue par `session.compact` ou, sous sec-default, par le contexte qui fond (#119). Un
       * bloc qui a changé depuis (le volet, la skill) se redonne au message suivant (#119).
       */
      prefsGivenText: string
      /** Les règles fixes données en dernier (#654), JSON `{kind, count}` ; vide : à redonner en entier. */
      rulesGiven: string
      /** Les findings donnés en dernier à Maestro (#654), JSON des clés ; vide : la liste entière au message suivant. */
      findingsGiven: string
      /** Les blocs du contexte d'un message donnés en entier (#676), JSON `{clé: empreinte}` ; vide : tout se redonne. */
      blocksGiven: string
      /** Les tasks dont une carte a été refusée pour son lieu (RM-860), JSON de clés `<racine>|<id>` ; vide : aucune. */
      placeRefused: string
      /** Le contexte du message précédent, en jetons (#119) : 0 quand rien n'est mesuré depuis le dernier `/clear` ou la dernière compaction vue. */
      contextSeen: number
      /** Le plancher du compactage au-delà du seuil (#657) : -1 demandé et pas encore mesuré, 0 aucun, sinon le contexte mesuré juste après. */
      compactFloor: number
      /** « Cette session » du compactage dans le volet Réglages (#664) : faux, la session ne se compacte pas d'elle-même. */
      compactHere: boolean
      /** Le contexte de cette session à la fin de son dernier tour (#157), pour l'en-tête de la bande de Maestro ; null avant la première mesure. */
      bandContext: { tokens: number; window: number } | null
      /** Les questions des boîtes de fin de Maestro depuis le dernier message de la personne (#133) : un réveil ne les repose pas. */
      pendingAsks: readonly string[]
      /** L'axe que « Maestro <axe> » a posé pour la session (#239), vide pour tous : le filtre du panneau à chaque ouverture et la portée des briefs. */
      maestroAxis: string
      /** L'explication ouverte dans le volet Réglages (#118) : la clé de sa ligne (`pref:adhd`, `opt:theme`), vide sinon. */
      settingsInfo: string
      /** Ce qu'a donné le dernier « Rafraîchir » du pied du panneau (#138) : les versions comparées ; `none` avant le premier clic. */
      versionNote: VersionCheck
      /** Monte quand ce que montre l’écran « Ordinateur » change (sessions, file, pauses, marques) : le volet se redessine (#367). */
      controlStamp: number
      /** Le dernier verdict du Mac connu du panneau (RM-874) : « plein », « de la place », « libre », ou vide. */
      computer: '' | 'plein' | 'de la place' | 'libre'
      /** Ce que montre la grille d'un an de l'accueil de Maestro (#335) : les faites ou les ajoutées, au choix de son bouton. */
      welcomeGrid: 'done' | 'added'
      /** Les entrées de la file commune bloquées au-delà du seuil (#400, `StuckEntry` de parse.ts), que la relève calcule et que la bande de Maestro dit. */
      queueAlert: readonly { id: string; prefix?: string; title: string; project: string; at: number; since: string; cause: string; act: string; open?: string }[]
      /** Les closes que « Voir › » de la barre de Maestro a ouvertes (RM-847) : elle ne les redit pas. */
      barSeen: readonly string[]
      /** La minute que lit la barre quand elle dit l'âge d'une close (RM-847) : elle seule se redessine. */
      barMinute: number
    }
  }
}

/** L'état qu'un clic change, en une seule valeur (`view`) : un clic, une écriture, un dessin. */
export type View = {
  /** Axe affiché : `all` ou un axe (`mcp`, `produit`…). */
  axis: string
  /** Filtre rare : `all`, `waits` (ce qui m'attend), `mine` (moi ou personne), `others`, `live`, `feedback`, ou un tiers (`Martial`…). */
  attend: string
  /** Le choix de la frise (RM-847) : de la première à la dernière case de temps, 0 (en retard) à 9 (plus tard) ; absent, tous les jours. */
  when?: readonly [number, number] | undefined
  /** Le thème choisi sur sa carte de l'accueil (RM-847), par son numéro, `0` pour les tasks sans thème ; absent, tous. */
  theme?: string | undefined
  /** Filtre « Qui » du mode Projet (#99) : `all`, ou une personne ; absent dans une vue d'avant, vaut `all`. */
  who?: string
  /** « Plus de filtres » déplié, là où l'app n'a pas de liste (mobile, #115) ; absent, replié. */
  moreFilters?: boolean
  /** Le compte par axe déplié sous le pourcentage (RM-847) ; absent, replié, comme à chaque ouverture. */
  headOpen?: boolean
  /** Montrer les tasks faites (ROADMAP-fait.md), choisi à la main ; absent, d'office à 0 tâche ouverte (#202). */
  showDone?: boolean
  /**
   * Les tâches de toutes les vues rangées par jour (`day` : `ouvert:` d'une ouverte, `fait:` d'une faite)
   * ou par sujet (`subject`) ; `auto` : les ouvertes par sujet, les faites par jour.
   */
  groupBy: string
  /** Task ouverte en détail, par clé `<fichier>:<ligne>` ; vide = la liste. */
  selected: string
  /** Dans une session « #N · … », toute la roadmap demandée à la place de la vue de tâche (#137) ; absent, la vue de tâche. */
  whole?: boolean
  /** Sections de sujet dépliées dans la vue d'ensemble (sans filtre). */
  openGroups: string[]
  /** Tâches dont le lancement a été demandé depuis ce panneau (clé `taskKey`) : leur bouton est grisé. */
  launched: string[]
  /** Ce que le dernier lancement a donné, affiché sous le bouton. */
  launchNote: string
  /** Ce qu'a donné la dernière ouverture de fichier, vide quand elle s'est faite dans Claude Code. */
  openNote: string
  openAt: string
  /** Sections dépliées en entier, au-delà du budget de lignes d'un dessin ; vidé à chaque changement de filtre. */
  moreGroups: string[]
  /** Les jours que montre la vue Faites (#497) : 14 d'office, 14 de plus par « Voir 14 jours de plus » ; absent, 14. */
  doneDays?: number
  /** Dans la vue Faites (#624) : les faites (d'office) ou les annulées, par le sélecteur « Faites | Annulées » ; absent, les faites. */
  doneKind?: 'done' | 'cancelled' | 'verify'
  /** Les ids des tâches choisies dans la case « À vérifier » de la vue Faites (#635) ; vide ou absent sinon. */
  verifyPick?: string[]
  /** Sections repliées sous un filtre, où tout est déplié par défaut ; vidé à chaque changement de filtre. */
  closedGroups: string[]
  /** Tâche close dont la confirmation « désarchiver la session » est ouverte (clé `taskKey`, #302) ; vide ou absente sinon. */
  reopenAsk?: string
  /** Task faite dont la boîte « Conclusion » est dépliée (clé `<fichier>:<ligne>`) ; vide sinon. */
  conclusionOpen: string
  /** Tâche dont le cadre de la mission montre, sous le récap de fin de sa session, le libellé entier de sa ligne (clé `<fichier>:<ligne>`, #144) ; vide ou absente sinon. */
  missionOpen?: string
  /** Tâche dont le lien « Expliquer cette tâche » vient d'envoyer « why N » (clé `<fichier>:<ligne>`, #535) ; vide ou absente sinon. */
  whyAsked?: string
  /** Tâche dont la carte « Ce qui a changé » montre toutes ses zones (clé `<fichier>:<ligne>`, #269) ; vide ou absente sinon. */
  changesOpen?: string
  /** Tâche dont la carte Chaîne déplie « Les N sœurs » (clé `<fichier>:<ligne>`, #246) ; vide ou absente sinon. */
  sistersOpen?: string
  /** Tâche dont le bloc Brouillon montre le corps entier (« Voir tout », clé `<fichier>:<ligne>`, #236) ; vide ou absente sinon. */
  draftOpen?: string
  /** Tâche dont le bloc Brouillon est replié à son bandeau (clé `<fichier>:<ligne>`, #236) ; vide ou absente sinon. */
  draftFolded?: string
  /** Le segment cliqué d'une jauge de la fiche (#291) : `<steps|chain>:<taskKey>:<rang>` ; vide ou absent : la ligne par défaut. */
  gaugePick?: string
  /** Tâche dont le champ « message au brief » est ouvert sous Lancer (clé `taskKey`, #291) ; vide ou absente sinon. */
  briefOpen?: string
  /** Les replis ouverts de la fiche (RM-398), `<repli>:<taskKey>` : ses étapes, ses lots livrés ou à venir, ses tasks nées ; absent : aucun. */
  unfolded?: string[]
  /** Tâche dont la clôture (faite ou annulée, selon `closeKind`) attend sa confirmation (clé `taskKey`) ; vide sinon. */
  cancelAsk: string
  /** La clôture que confirme l'encart de `cancelAsk` : « Marquer faite » ou « Annuler la tâche » (#73). */
  closeKind: 'done' | 'abandon'
  /** La clôture en cours (`…`), ou ce qu'elle a donné quand ce n'est pas un succès net ; vide sinon. */
  cancelNote: string
  /** La tâche dont la fiche est en édition (#161, clé `taskKey`) ; vide ou absente : en lecture. */
  editing?: string
  /** L'enregistrement en cours (`…`), son refus, ou ses avertissements ; vide ou absente sinon. */
  editNote?: string
  /** Le champ que nomme le refus (`EditField`), son étiquette en rouge ; vide ou absente sinon. */
  editField?: string
  /** Le champ de la fiche en édition qui est ouvert en saisie (`EditField`, #342) ; vide ou absent : aucun. */
  editOpen?: string
  /** Le dernier champ enregistré, qui porte le V « enregistré » (`EditField`, #342) ; vide ou absent : aucun. */
  editSaved?: string
  /** La tâche (son numéro) dont la carte d'étapes est épinglée dans l'arbre de Maestro (#143) ; vide ou absente : aucune. */
  stepsPin?: string
  /** Les cartes de la fiche repliées par leur tête (#199), par nom (`fin`, `etapes`, `details`…), pour toutes les tâches ; absent : toutes dépliées. */
  foldedCards?: string[]
  /** Les cartes dépliées à la main (#210) quand la fiche les replierait d'office (les Étapes d'une Done), par nom ; absent : aucune. */
  openedCards?: string[]
  /** Le bloc « En cours » de Maestro replié par son chevron (#160) ; absent, replié (#251) : la bande au-dessus de la saisie redit ses sessions. */
  liveFolded?: boolean
  /** Les tâches choisies par leur case (#316, clés `taskKey`) : la barre de sélection les édite ; vide ou absente : aucune. */
  picked?: string[]
  /** La question d'une coche (#355), clés `taskKey` des tâches à marquer faites : le bandeau la pose en haut ; vide ou absente : aucune. */
  confirmDone?: string[]
  /** Le sursis du dernier « Marquer faite » (#556) : rien n'est écrit avant son échéance ; absent : aucun. */
  undo?: { keys: string[]; via: 'lot' | 'fiche' | 'famille'; mother?: string; until: number; picked: string[] }
  /** La dernière task qu'une session a fermée parce que son email était parti (RM-873) : l'encart « Annuler », dix minutes. */
  sentClosed?: { id: string; next?: string; at: number }
  /** « Tes gestes » (RM-890) : le geste coché que « Annuler » ramène, ceux dont la commande est dépliée, celui qu'on vient de copier, la section repliée, tous montrés. */
  gestures?: { done?: { key: string; say: string; until: number }; open?: string[]; copied?: string; folded?: boolean; all?: boolean }
  /** Le tri du retard (RM-847) : ouvert, les passées, les gestes qui attendent (clé `taskKey` ; sans `due`, abandonnée) et l'échéance de leur écriture. */
  tri?: { open: boolean; skip: string[]; held: { key: string; due?: string }[]; until?: number }
  /** La barre de sélection éditée (#316) : `edit` montre Date ▾ et Statut ▾, `date` ouvre l'encart du calendrier ; vide ou absent : Faites et Éditer. */
  batchMenu?: string
  /** Le mois montré par le calendrier du lot (#316), `AAAA-MM` ; absent : celui d'aujourd'hui. */
  batchMonth?: string
  /** Le bilan du dernier lot (#316), ou `…` pendant qu'il s'écrit ; vide ou absent sinon. */
  batchNote?: string
  /** L'axe en édition (#286), `<legend|head>:<axe>` : sa ligne devient l'édition ; vide ou absent : aucune. */
  axisEdit?: string
  /** Le nom tapé dans l'édition de l'axe (#286) ; absent : son nom affiché. */
  axisDraft?: string
  /** La couleur choisie dans l'édition de l'axe (#286), un nom d'`AXIS_NAMES` ; vide ou absente : la sienne. */
  axisPick?: string
  /** L'enregistrement de l'axe en cours (`…`) ou son refus (#286) ; vide ou absent sinon. */
  axisNote?: string
}

/** Une session lancée depuis le panneau, gardée dans `$.store` par empreinte du libellé de sa task. */
export type LiveEntry = {
  sessionId?: string
  startedAt: number
  title: string
  link?: string
}

/** Le titre court et le sujet d'une task, gardés dans `$.store` par empreinte du libellé. */
export type ShortTitle = { titre: string; sujet: string }

/** Le résultat du bouton Rafraîchir (#138) : `foot` pour le pied du panneau, `text` et `gesture` pour l'encart quand une version retarde ; `action`, le geste que porte le panneau (#162). */
/** `session` : la version du module qui a écrit la note ; le pied ne montre que celle du module chargé (#505). */
export type VersionCheck = { state: 'none' | 'checking' | 'ok' | 'late' | 'unknown'; text: string; gesture?: string; action?: 'reload' | 'open-plugins' | 'update-local'; foot: string; session?: string }
