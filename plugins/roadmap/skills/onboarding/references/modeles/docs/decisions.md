# Décisions

Une décision, un fichier : `docs/decisions/<AAAA-MM-JJ>-<numéro>.md`, le numéro de la task qui l'a prise (`{{AUJOURDHUI}}-12.md`). Une task qui en écrit plusieurs ajoute un mot (`{{AUJOURDHUI}}-12-export.md`) ; sans task, un mot remplace le numéro. Deux branches ouvertes ensemble ne touchent ainsi jamais le même endroit, et GitHub les fusionne sans conflit.

Le fichier s'ouvre sur `# <date> : <la décision> (<numéro>)`, puis dit la décision, pourquoi, qui l'a prise, ce qui a été écarté. Une décision remplacée reste au journal, marquée « remplacée par ». Les plus récentes : `ls -r docs/decisions`.

Cette page dit la forme et garde la décision de départ : aucune entrée neuve ici.

## {{AUJOURDHUI}} : {{NOM}} suit la structure commune des projets de code

- **Décision** : règles dans `CLAUDE.md` (150 lignes au plus), tâches dans `{{RM}}ROADMAP.md` numérotées par `id:` et tenues sur `main`, docs rangées sous `docs/`, une session = une branche = un worktree, verrous pour les ressources uniques, contrôle par `node scripts/check.mjs` et accueil par le hook `scripts/session-start.sh`.
- **Pourquoi** : plusieurs sessions travaillent en parallèle ; la roadmap sur `main` dit qui tient quoi, et le panneau Roadmap de Claude Code la montre.
- **Qui** : {{QUI}}, à la création du projet (skill `onboarding` du plugin roadmap).
- **Écarté** : une roadmap par branche (les sessions ne se verraient pas).
