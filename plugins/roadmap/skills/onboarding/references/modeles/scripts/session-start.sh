#!/bin/sh
# Accueil d'une session Claude Code (hook SessionStart, .claude/settings.json) : ce qui est pris avant de toucher à rien.
# Lit le ROADMAP du dossier principal s'il existe (la copie d'un worktree peut être en retard), sinon celui du dépôt courant.
# Rapide et sans réseau : aucun fetch. Ne fait jamais échouer le démarrage.
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
# RM-824 : pose le garde du push réel (.githooks/pre-push), qui voit aussi un push parti d'un script, dans les hooks git
# du dépôt, communs à toutes ses copies de travail. Lu dans origin/main, jamais dans la branche ouverte : le hook d'une
# branche pas relue ne s'exécute pas. Un pre-push à soi, ou un core.hooksPath déjà réglé, n'est jamais touché.
if [ -z "$(git -C "$root" config --get core.hooksPath)" ] && garde=$(git -C "$root" show refs/remotes/origin/main:.githooks/pre-push 2>/dev/null); then
  hooks=$(cd "$root" && cd "$(git rev-parse --git-common-dir)" && pwd)/hooks
  if [ ! -e "$hooks/pre-push" ] || { grep -q 'RM-824' "$hooks/pre-push" && [ "$(cat "$hooks/pre-push")" != "$garde" ]; }; then
    mkdir -p "$hooks" && printf '%s\n' "$garde" > "$hooks/pre-push" && chmod +x "$hooks/pre-push"
  fi 2>/dev/null
fi
main="{{DOSSIER}}"
case "$main" in "~/"*) main="$HOME/${main#\~/}" ;; esac
roadmap="$main/{{RM}}ROADMAP.md"; [ -f "$roadmap" ] || roadmap="$root/{{RM}}ROADMAP.md"
[ -f "$roadmap" ] || exit 0

# #813 : le préfixe de projet que déclare .claude/roadmap.json (`"prefixe": "RM"`) : le prochain numéro s'écrit RM-816.
prefix=$(cat "$main/.claude/roadmap.json" "$root/.claude/roadmap.json" 2>/dev/null | grep -oE '"prefixe"[[:space:]]*:[[:space:]]*"[A-Z]{2,4}"' | head -1 | grep -oE '[A-Z]{2,4}"$' | tr -d '"')
# Le dernier champ id: d'une ligne, entier entre deux barres ou au bord du bloc ; un id: cité dans un texte n'en est pas un.
id_field='s/.*(`\[|\|) *id:([A-Z]{2,4}-)?([0-9]+) *(\||\]`).*/'
echo "{{NOM}} : chantiers en cours (ROADMAP, « En cours »), lus dans $roadmap"
awk '/^## En cours/{on=1; next} /^## /{on=0} on && /^- \[ \]/' "$roadmap" | while IFS= read -r line; do
  title=$(printf '%s' "$line" | sed -E 's/^- \[ \] //; s/ `\[.*//' | cut -c1-90)
  # Seuls les champs entre `[…]` comptent : une description peut citer un verrou sans le poser.
  # RM-412 : lus d'un seul tenant, du premier `[ au dernier ]`, comme tasks.py : un src: peut citer « […] ».
  block=$(printf '%s' "$line" | grep -oE '`\[.*\]`')
  # Le champ id: seul, pas un « attend:id:12 » qui cite une autre tâche.
  # #813 : id:815 ou id:RM-815 ; un numéro nu est celui du projet : « RM-815 » s'il déclare un préfixe, sinon « #815 ».
  id=$(printf '%s' "$block" | sed -nE "$id_field\\2\\3/p")
  case "$id" in *[A-Z]*) ;; ?*) if [ -n "$prefix" ]; then id="$prefix-$id"; else id="#$id"; fi ;; esac
  fields=$(printf '%s' "$block" | grep -oE '(qui|branche|verrou):[^ |`]+' | tr '\n' ' ')
  echo "- ${id:+$id }$title"
  [ -n "$fields" ] && echo "    $fields"
done

locks=$(grep -oE '`\[.*\]`' "$roadmap" | grep -oE 'verrou:[a-z0-9/-]+@[0-9-]+' | sort -u | tr '\n' ' ')
echo "Verrous posés : ${locks:-aucun}"
last_id=$(cat "$roadmap" "$(dirname "$roadmap")/ROADMAP-fait.md" 2>/dev/null | sed -nE "$id_field\\3/p" | sort -n | tail -1)
echo "Prochain numéro de tâche (id:) : ${prefix:+$prefix-}$(( ${last_id:-0} + 1 ))"
{{MIGRATIONS_SH}}
echo "Copies de travail : $(git -C "$root" worktree list 2>/dev/null | wc -l | tr -d ' ') (\`git worktree list\` les nomme)"
# #408 : dans une VM cloud, les règles d'une session de tâche viennent du dépôt. Une seule détection (#508, C10) :
# CLAUDE_CODE_REMOTE à « true », blancs et casse ignorés, comme isCloudSession du module (hooks/parse.ts). L'absence du
# dossier principal n'en est plus un signe : un clone rangé ailleurs, sur un autre poste, n'est pas une VM.
remote=$(printf '%s' "$CLAUDE_CODE_REMOTE" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')
if [ "$remote" = true ] && [ -f "$root/docs/session-cloud.md" ]; then
  echo "Session cloud : lis docs/session-cloud.md avant tout geste ; ses règles remplacent celles du Mac (dossier principal, worktrees, file des tests). Ta ligne se prend au Mac, à ta première poussée : ne touche pas à {{RM}}."
  exit 0
fi
echo "Rappels : une session = une branche = un worktree ; {{RM}}ROADMAP.md ne se modifie que dans $main, sur main ; poser le verrou avant de toucher une ressource unique."
echo "Fin de chantier (CLAUDE.md « Finir un chantier ») : {{RAPPEL_FIN}}"
exit 0
