#!/bin/sh
# La méthode de Roadmap hors du panneau (RM-911), la même que chez Claude, sur la sortie standard.
#
#   sh methode.sh codex [--dossier D]   aux mots de Codex ; son hook `SessionStart` le lance et donne le dossier en entrée
#   sh methode.sh cloud [--dossier D]   le texte entier d'une VM cloud où le plugin n'est pas
#   sh methode.sh court [--dossier D]   la forme courte, telle que Claude la reçoit après une compaction
#
# Le hook ne connaît que le chemin de ce fichier : la personne l'approuve une fois, les versions suivantes passent ensuite.
# Il cherche un Node qui lit le TypeScript (22.18 et plus), puis lance `methode.mjs`. Sans lui, ou en panne, il donne au
# moins la règle de message et dit ce qui manque. Il sort toujours en 0 : une session part quand même.
scripts_methode=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
path_initial=$PATH
manque_methode="aucun Node 22.18 ou plus récent sur cette machine"
for dossier_node in "" /opt/homebrew/bin /usr/local/bin "$HOME/.local/bin" "$HOME/.volta/bin"; do
  PATH="${dossier_node:+$dossier_node:}$path_initial"
  node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' 2>/dev/null </dev/null || continue
  methode=$(node --no-warnings --import "$scripts_methode/methode-ts.mjs" "$scripts_methode/methode.mjs" "$@" 2>/dev/null)
  if [ -n "$methode" ]; then
    printf '%s\n' "$methode"
    exit 0
  fi
  manque_methode="$scripts_methode/methode.mjs est en panne"
  break
done
PATH=$path_initial
cat "$scripts_methode/../regle-message.md" 2>/dev/null
printf '\n%s\n' "Le reste de la méthode de Roadmap manque ici : $manque_methode. Dis-le à la personne."
exit 0
