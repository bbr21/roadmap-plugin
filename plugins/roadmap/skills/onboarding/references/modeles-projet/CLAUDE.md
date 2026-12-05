# {{NOM}} : l'entrée de toute session

{{RESUME}}

Ce dossier se pilote par le plugin roadmap, sans code : de la gestion de projet. Les tâches passent par les connecteurs de la session (messagerie, agenda, documents…). Ni branche, ni worktree, ni verrou, ni fusion. Lis ce fichier en entier, puis va où ses tableaux te mènent, et seulement là.

## Où vit quoi

| Où | Ce qu'on y trouve |
|---|---|
{{OU_VIT_QUOI}}

## Selon ce qui arrive

| Si | Va à | Arrête-toi à |
|---|---|---|
{{SELON}}

Chaque tâche ouverte porte {{REQUIS}}. `parent:-` et `après:-` disent qu'elle n'a ni parent ni prérequise ; un parent porte un sujet et ses enfants ses étapes, sur deux niveaux au plus. Le panneau Roadmap signale une ligne écrite sans eux ; la grammaire est en tête de `{{RM}}ROADMAP.md`.

## Règles

1. **Rien ne part chez un tiers sans accord** : un email, un message, une invitation ou un document partagé se montrent à {{QUI}} avant l'envoi.
2. **La roadmap fait foi** : une tâche, une ligne ; rien d'important ne vit seulement dans une conversation.
3. **Secrets** : aucun jeton, mot de passe ni clé dans ce dossier.
4. **Maquettes avant un choix visuel** : la mise en page d'un document, d'un tableau ou d'une présentation passe par 2 ou 3 maquettes simples, la recommandation en premier, que {{QUI}} choisit avant qu'on la fasse ; seule la version exacte qu'il a validée d'un oui se fait, une correction (« plutôt X ») donnant une nouvelle maquette et la question « Je fais cette version ? ». Un choix en plusieurs maquettes finit par une maquette finale qui réunit les éléments validés, et seul son oui lance la version. Elles s'appuient sur les modèles que déclare `design` de `.claude/roadmap.json` ; sans eux, on propose d'en poser (sauf maquette de démo).
