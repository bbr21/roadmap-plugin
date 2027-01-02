#!/bin/bash
# La file des tests lourds (#222, #323) : une seule file pour tout le Mac, avec N places (une par défaut),
# des voies de priorité et un renice ; les suites qui attendent le disent. Le hook Bash du plugin (queuedCommand, hooks/parse.ts) place ce script autour
# d'une commande lourde, dans le shell même de l'outil :
#
#   one-at-a-time.sh take <pid> [libellé]   attend son tour, puis prend la place pour <pid>
#   one-at-a-time.sh give <pid>             rend la place de <pid>
#
# <pid> est le shell de l'outil Bash ($$) : il vit tant que la commande tourne. Un verrou dont le PID
# n'existe plus, ou tenu depuis plus de 30 min, se lève seul. Détail : docs/plans/feat-tests-un-par-un/.
# Un ancêtre de <pid> qui tient déjà une place (le banc sous le hook) : take sort tout de suite sans en prendre,
# et give <pid> n'a rien à rendre (RM-828, docs/plans/fix-banc-qui-ne-se-bloque-plus/).
#
# Sa place prise, la suite attend encore que la charge du Mac retombe sous le seuil, 3 min au plus (#249, #521) :
# la file ne sérialise que les suites d'un projet, et le délai de 5000 ms par test du kit tombe sous charge.
# Détail : docs/plans/fix-tests-sous-charge/.
# Elle attend de même que la mémoire se détende (#403) : moins de 5 % libres (memory_pressure -Q), ou swap
# à 90 % et plus avec moins de 10 % libres (le swap seul, qui reste haut des heures, ne retient rien) ; la
# raison dite et écrite (`why=` de <place>/load) est la vraie, jamais « charge » pour la mémoire.
# Une attente dont le shell n'a plus de session (ppid 1, #403) quitte la file et arrête ce shell ; un shell
# mort (PID absent) quitte la file de même, et rend sa place s'il l'a déjà prise (#521).
# Plafond de 180 s ; et si la charge est trop haute mais ne baisse plus (1 min >= 5 min), la suite part tout
# de suite en le disant. Charge sur 5 min illisible : attente jusqu'au plafond, comme avant.
#
# Une file pour le Mac (#323) : dossier heavy-tests/<ROADMAP_QUEUE_KEY>, `mac` par défaut. Places `lock`,
# `lock-2`… `lock-N` (ROADMAP_QUEUE_SLOTS, 1 par défaut). Voies : 0 prioritaire (branche `main` du dossier testé,
# ROADMAP_QUEUE_DIR ; du dossier du shell s'il manque ou ne se lit pas, RM-872), 1, 2 ordinaire ;
# ROADMAP_QUEUE_LANE force la voie. Un ticket s'appelle <voie>-<horodatage>-<pid> : la
# tête de la liste triée (ou le suivant, RM-878) prend la première place libre, sans jamais en chasser un qui tourne. Place rapide
# `lock-0` (#521) : réservée à la voie 1 (tests ciblés), que prend le premier ticket de voie 1 même s'il n'est
# pas en tête, pour qu'il parte pendant une suite entière ; ROADMAP_QUEUE_FAST=0 la coupe, et son ticket porte
# `fast=0` : ni premier de voie 1, ni réservataire de `lock-0` (RM-872). La suite prend
# un nice (ROADMAP_QUEUE_NICE, 10 par défaut, 0 le saute) dès que sa place est prise.
# Branche affichée : ROADMAP_QUEUE_FOR (sans effet sur la voie), sinon celle de ROADMAP_QUEUE_DIR, sinon celle du
# dossier du shell ; dans ROADMAP_QUEUE_DIR, un `~`, `$HOME/` ou `${HOME}/` en tête se développe.
# ROADMAP_QUEUE_BY=maestro marque la suite lancée par Maestro.
# Réglages (tests) : ROADMAP_QUEUE=off, ROADMAP_QUEUE_KEY, ROADMAP_LOCKS_DIR, ROADMAP_QUEUE_POLL (s),
# ROADMAP_QUEUE_SAY (s), ROADMAP_QUEUE_MAX_AGE (s), ROADMAP_QUEUE_MAX_LOAD (défaut 2 × cœurs),
# ROADMAP_QUEUE_IDLE_POLL (s, défaut 5 : sondage d'un ticket qui ne peut prendre aucune place),
# ROADMAP_QUEUE_LOAD_WAIT (s, défaut 180, 0 coupe l'attente, mémoire comprise), ROADMAP_QUEUE_LOAD_FILE (la charge lue
# dans un fichier, pour les tests), ROADMAP_QUEUE_MIN_FREE (%, défaut 5), ROADMAP_QUEUE_MEM_FILE (`free=` et `swap=`,
# en %, lus dans un fichier, pour les tests).
# Voie prio (#536) : ROADMAP_QUEUE_PRIO=1 met le ticket en voie 0 avec une ligne `prio=1`, et la tête de file
# prend une place ordinaire ou, à défaut, `lock-0` ; tant qu'un ticket `prio=1` qui peut la prendre est en tête
# de file, aucun ticket non prio ne prend `lock-0` (derrière un autre, il ne l'essaie pas, donc ne la réserve pas, RM-878). Plafond dur de charge (#536) : ROADMAP_QUEUE_HARD_LOAD (défaut
# 2 × le seuil ROADMAP_QUEUE_MAX_LOAD) ; au-dessus, le raccourci « la charge ne baisse plus » ne joue pas et l'attente va
# jusqu'à ROADMAP_QUEUE_HARD_WAIT (s, défaut 360) au lieu de ROADMAP_QUEUE_LOAD_WAIT, puis la suite part en le disant.
# Ce que le panneau lit (#321, #323) : <place>/owner (pid, since, branch, label, project, lane, by, run une fois
# la suite partie), <place>/load pendant l'attente de charge (avec `cap=`, le plafond), queue/<voie>-<horodatage>-<pid>. Détail : docs/plans/feat-file-tests-visible/.
# Historique (#521) : give ajoute une ligne par suite à <file>/history.tsv (en-tête écrit à la création, 4000
# dernières lignes gardées au-delà de 5000) ; owner porte wait= et calm= avec run=. Au take, les dossiers de
# file d'avant #323 sans suite vivante ni history.tsv sont ôtés. Détail : docs/plans/feat-perf-voie-rapide-des-tests/.
#
# Contrôles de types et builds (RM-839), détail : docs/plans/feat-controles-de-types-en-file/.
# ROADMAP_QUEUE_KIND = `types` ou `build` (autre valeur : aucune). Deux commandes à sorte ne tournent jamais
# ensemble, et aucune ne prend `lock-0`, prio comprise, ni ne la réserve. Ticket et owner portent `kind=` et,
# pour `types`, `key=` : « projet/dossier/ » testé (ROADMAP_QUEUE_DIR ; illisible : contrôle inconnu).
# Un `types` part à côté d'une suite, sur la place `lock-types` (ou une autre place ordinaire), quand chaque
# place ordinaire tenue tourne depuis ROADMAP_QUEUE_SIDE_AFTER s (30), que la charge est lisible et sous le seuil,
# et que la mémoire, lisible et pas tendue, a de libre son plus haut déjà vu (jamais vu : 8 Go) plus 2 Go.
# Mémoire totale : `total=` (Mo) de ROADMAP_QUEUE_MEM_FILE, sinon `sysctl -n hw.memsize`.
# Mémoire apprise : pendant un `types`, un relevé en arrière-plan additionne toutes les ROADMAP_QUEUE_SIDE_POLL s (1)
# la mémoire des descendants de <pid> dans <file>/peak-<pid> ; give garde le maximum jamais vu dans
# <file>/types-memory.tsv (`clé<TAB>Mo`), rien sous 200 Mo.
#
# La publication (RM-857) : ROADMAP_QUEUE_KIND=release marque le ticket et l'owner `release=1`. En tête, elle prend une
# place ordinaire libre, comme avant ; sinon, où qu'elle soit dans la file, sa place à elle, `lock-release`, à côté de la
# suite en cours, que rien ne coupe. Deux publications ne tournent jamais ensemble. L'attente de calme vaut toujours.
#
# Passer devant (RM-878), détail : docs/plans/feat-file-des-tests-sans-bouchon/. Un ticket retenu par sa sorte (`build`
# ou `types` pendant qu'une commande à sorte tourne, `types` sans place à côté d'une autre place tenue, publication
# pendant une autre) garde son rang, et le suivant qui peut partir prend la place ordinaire. Il pose alors sur chaque
# `build` ou `types` doublé la marque <file>/passed-<pid du doublé>, qui porte son PID : marqué, le ticket ne se fait
# plus doubler. La marque tombe quand le doublé part ou meurt, et quand la suite rend sa place, ou meurt, en ayant
# tourné moins de ROADMAP_QUEUE_LONG s (120), l'attente de calme à part. Un `types` ne prend pas `lock-types` devant un ticket à sorte plus
# ancien qui est marqué ou pourrait partir.
set -u

usage() {
  echo "Usage : one-at-a-time.sh take <pid> [libellé] | give <pid>" >&2
  exit 2
}

action="${1:-}"
pid="${2:-}"
label="${3:-}"
[[ "${ROADMAP_QUEUE:-}" == off ]] && exit 0
[[ "$action" == take || "$action" == give ]] || usage
[[ "$pid" =~ ^[0-9]+$ ]] || usage

poll="${ROADMAP_QUEUE_POLL:-2}"
idle_poll="${ROADMAP_QUEUE_IDLE_POLL:-5}"
say_every="${ROADMAP_QUEUE_SAY:-30}"
max_age="${ROADMAP_QUEUE_MAX_AGE:-1800}"

# La file du Mac : une clé unique, sauf réglage (tests).
key="$(printf '%s' "${ROADMAP_QUEUE_KEY:-mac}" | tr -c 'A-Za-z0-9._-' '_')"
dir="${ROADMAP_LOCKS_DIR:-$HOME/.claude/locks}/heavy-tests/$key"
queue="$dir/queue"
fast_place="$dir/lock-0"
fast=1
[[ "${ROADMAP_QUEUE_FAST:-}" == 0 ]] && fast=0
prio=0
[[ "${ROADMAP_QUEUE_PRIO:-}" == 1 ]] && prio=1
slots="${ROADMAP_QUEUE_SLOTS:-1}"
[[ "$slots" =~ ^[0-9]+$ ]] && (( slots >= 1 )) || slots=1
# La sorte (RM-839) : une commande à sorte ne prend jamais la place rapide.
cmd_kind="${ROADMAP_QUEUE_KIND:-}"
[[ "$cmd_kind" == types || "$cmd_kind" == build ]] || cmd_kind=""
[[ -n "$cmd_kind" ]] && fast=0
types_place="$dir/lock-types"
release=0
[[ "${ROADMAP_QUEUE_KIND:-}" == release ]] && release=1
release_place="$dir/lock-release"
sizes="$dir/types-memory.tsv"
long_after="${ROADMAP_QUEUE_LONG:-120}"
[[ "$long_after" =~ ^[0-9]+$ ]] || long_after=120
mkdir -p "$queue" || exit 0

# Les places : lock, lock-2, … lock-N.
place_path() { if (( $1 == 1 )); then echo "$dir/lock"; else echo "$dir/lock-$1"; fi; }

alive() { ps -p "$1" >/dev/null 2>&1; }
field() { [[ -f "$1" ]] && sed -n "s/^$2=//p" "$1" | head -1; }
now() { date +%s; }

# Le crochet passe le dossier tel que la commande l'écrit, quoté : `~`, `$HOME/` et `${HOME}/` se développent ici.
expand_home() {
  local d="$1"
  case "$d" in
    '$HOME/'* | '${HOME}/'*) d="$HOME/${d#*/}" ;;
    *) d="${d/#\~/$HOME}" ;;
  esac
  printf '%s' "$d"
}

# Ce ticket peut-il prendre lock-0 ? Pas avec `kind=` (RM-839) ni `fast=0` (RM-872) ; lu sans lancer de processus.
takes_fast() {
  local line
  [[ -f "$1" ]] || return 1
  while IFS= read -r line; do
    case "$line" in kind=* | fast=0) return 1 ;; esac
  done 2>/dev/null < "$1"
  return 0
}

# « 45 s », « 3 min », « 1 min 30 »
span() {
  local s=$1
  if (( s < 60 )); then echo "$s s"
  elif (( s % 60 == 0 || s >= 600 )); then echo "$(( s / 60 )) min"
  else echo "$(( s / 60 )) min $(( s % 60 ))"
  fi
}

# Toutes les places présentes, quel que soit le nombre réglé : un réglage changé entre take et give ne perd pas la sienne.
all_places() { for p in "$dir"/lock "$dir"/lock-*; do [[ -d "$p" ]] && echo "$p"; done; }

# Un champ de l'historique tient sur une ligne et sans tabulation.
clean() { local v="$1"; v="${v//$'\t'/ }"; v="${v//$'\r'/ }"; v="${v//$'\n'/ }"; printf '%s' "$v"; }

# Une ligne par suite dans history.tsv (#521) : fin attente calme duree voie place branche projet commande derriere
# (F394 : les titulaires nommés pendant son attente). Une colonne s'ajoute à la fin, jamais au milieu.
history_add() {
  local p="$1" hist="$dir/history.tsv" n t run since wait calm lane_h dur
  t="$(now)"
  run="$(field "$p/owner" run)"; since="$(field "$p/owner" since)"
  wait="$(field "$p/owner" wait)"; calm="$(field "$p/owner" calm)"; lane_h="$(field "$p/owner" lane)"
  [[ "$wait" =~ ^[0-9]+$ ]] || wait=0
  [[ "$calm" =~ ^[0-9]+$ ]] || calm=0
  [[ "$run" =~ ^[0-9]+$ ]] || run="$since"
  [[ "$run" =~ ^[0-9]+$ ]] || run="$t"
  dur=$(( t - run )); (( dur < 0 )) && dur=0
  local head=$'fin\tattente\tcalme\tduree\tvoie\tplace\tbranche\tprojet\tcommande' first=""
  [[ -f "$hist" ]] || printf '%s\tderriere\n' "$head" > "$hist" 2>/dev/null || return 0
  # Un journal d'avant F394 reçoit le nom de la colonne.
  { IFS= read -r first < "$hist"; } 2>/dev/null
  if [[ "$first" == "$head" ]]; then
    awk 'NR == 1 { $0 = $0 "\tderriere" } { print }' "$hist" > "$hist.tmp" 2>/dev/null && mv -f "$hist.tmp" "$hist" 2>/dev/null
  fi
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$t" "$wait" "$calm" "$dur" "$(clean "$lane_h")" "$(basename "$p")" \
    "$(clean "$(field "$p/owner" branch)")" "$(clean "$(field "$p/owner" project)")" "$(clean "$(field "$p/owner" label)")" \
    "$(clean "$(field "$p/owner" behind)")" >> "$hist" 2>/dev/null
  n="$(wc -l < "$hist" 2>/dev/null | tr -d ' ')"
  if [[ "$n" =~ ^[0-9]+$ ]] && (( n > 5001 )); then
    awk -v keep=4000 'NR == 1 { h = $0; next } { buf[NR] = $0 } END { print h; s = NR - keep + 1; if (s < 2) s = 2; for (i = s; i <= NR; i++) print buf[i] }' "$hist" > "$hist.tmp" 2>/dev/null \
      && mv -f "$hist.tmp" "$hist" 2>/dev/null
  fi
  return 0
}

# La taille connue d'un contrôle de types, en Mo (RM-839) ; vide : jamais vu, ou fichier abîmé.
known_size() {
  local v
  v="$(K="$1" awk -F '\t' '$1 == ENVIRON["K"] { v = $2 } END { print v }' "$sizes" 2>/dev/null)"
  [[ "$v" =~ ^[0-9]+$ ]] && echo $(( 10#$v ))
  return 0
}

# Garder le plus haut jamais vu. Sous 200 Mo la commande n'a sans doute rien contrôlé : rien ne se garde.
learn_size() {
  local k="$1" mb="$2" old tmp="$sizes.$$.tmp"
  [[ -n "$k" && "$mb" =~ ^[0-9]+$ ]] && (( mb >= 200 )) || return 0
  old="$(known_size "$k")"
  [[ -n "$old" ]] && (( old > mb )) && mb="$old"
  {
    [[ -f "$sizes" ]] && K="$k" awk -F '\t' '$1 != ENVIRON["K"]' "$sizes"
    printf '%s\t%s\n' "$k" "$mb"
  } > "$tmp" 2>/dev/null && mv -f "$tmp" "$sizes" 2>/dev/null
  return 0
}

# La suite du shell <$1>, partie à <$2> (vide : jamais partie), a tourné moins de long_after s (RM-878) : ses marques
# tombent, elle n'a pas compté. Après la place rendue : avant, un autre passerait entre les deux.
forget_passes() {
  local f who
  [[ "$2" =~ ^[0-9]+$ ]] && (( $(now) - $2 >= long_after )) && return 0
  for f in "$dir"/passed-*; do
    who=""
    { read -r who < "$f"; } 2>/dev/null
    [[ -n "$who" && "$who" == "$1" ]] && rm -f "$f"
  done
  return 0
}

if [[ "$action" == give ]]; then
  for p in $(all_places); do
    if [[ "$(field "$p/owner" pid)" == "$pid" ]]; then
      history_add "$p"
      if [[ "$(field "$p/owner" kind)" == types ]]; then
        peak=""
        [[ -f "$dir/peak-$pid" ]] && peak="$(< "$dir/peak-$pid")"
        learn_size "$(field "$p/owner" key)" "$peak"
      fi
      run="$(field "$p/owner" run)"
      rm -rf "$p"
      rm -f "$dir/peak-$pid"
      forget_passes "$pid" "$run"
    fi
  done
  rm -f "$queue"/*-"$pid" "$dir/passed-$pid"
  exit 0
fi

# Déjà à ce shell : rien à attendre, sur aucune place.
for p in $(all_places); do
  [[ "$(field "$p/owner" pid)" == "$pid" ]] && exit 0
done

# La place d'un parent (RM-828) : écrit le PID de l'ancêtre de <pid> qui en tient une et rend 0, sinon 1.
# Sans titulaire, pas de `ps` ; `ps` illisible, la commande attend son tour.
held_by_parent() {
  local p o holders=""
  for p in $(all_places); do
    o="$(field "$p/owner" pid)"
    [[ -n "$o" ]] && holders="$holders $o"
  done
  [[ -n "$holders" ]] || return 1
  ps -A -o pid= -o ppid= 2>/dev/null | awk -v me="$pid" -v holders="$holders" '
    BEGIN { n = split(holders, h, " "); for (i = 1; i <= n; i++) held[h[i]] = 1 }
    { parent[$1] = $2 }
    END {
      p = me
      while (p in parent) {
        p = parent[p]
        if (p + 0 <= 1 || p in seen) break
        seen[p] = 1
        if (p in held) { print p; found = 1; break }
      }
      exit !found
    }'
}
if holder="$(held_by_parent)"; then
  echo "roadmap : place déjà tenue par un parent de cette commande (PID $holder) : départ tout de suite."
  exit 0
fi

# La branche testée, qui donne la voie : celle du dossier à tester, sinon du dossier du shell. ROADMAP_QUEUE_FOR ne
# change que le nom affiché (RM-872).
shell_branch="$(git branch --show-current 2>/dev/null)"
tested_branch=""
if [[ -n "${ROADMAP_QUEUE_DIR:-}" ]]; then
  tested_branch="$(cd "$(expand_home "$ROADMAP_QUEUE_DIR")" 2>/dev/null && git branch --show-current 2>/dev/null)"
fi
[[ -n "$tested_branch" ]] || tested_branch="$shell_branch"
branch="${ROADMAP_QUEUE_FOR:-$tested_branch}"
[[ -n "$branch" ]] || branch="$(basename "$PWD")"

# Le projet : le dossier principal du dépôt, partagé par toutes ses copies de travail.
project=""
common="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
[[ -n "$common" ]] && project="$(basename "$(dirname "$common")")"
[[ -n "$project" ]] || project="$(basename "$PWD")"

# La voie : 0 prioritaire si le dossier testé est sur main (RM-872), 2 ordinaire ; ROADMAP_QUEUE_LANE la force.
lane="${ROADMAP_QUEUE_LANE:-}"
if [[ ! "$lane" =~ ^[012]$ ]]; then
  [[ "$tested_branch" == main ]] && lane=0 || lane=2
fi
# Voie prio (#536) : toujours la voie 0, quoi qu'on force.
(( prio )) && lane=0

# Le ménage d'avant #323 (#521) : un dossier frère sans history.tsv, sans place ni ticket d'un PID vivant, s'ôte.
sweep_old_queues() {
  local d p t o keep
  for d in "$(dirname "$dir")"/*/; do
    d="${d%/}"
    [[ -d "$d" && "$d" != "$dir" && ! -f "$d/history.tsv" ]] || continue
    keep=0
    for p in "$d"/lock "$d"/lock-*; do
      [[ -f "$p/owner" ]] || continue
      o="$(field "$p/owner" pid)"
      [[ -n "$o" ]] && alive "$o" && keep=1
    done
    for t in "$d"/queue/*; do
      [[ -f "$t" ]] || continue
      o="$(field "$t" pid)"
      [[ -n "$o" ]] && alive "$o" && keep=1
    done
    (( keep )) || rm -rf "$d"
  done
  return 0
}
sweep_old_queues

# Les relevés de mémoire d'un shell mort (RM-839) s'ôtent.
for f in "$dir"/peak-*; do
  [[ -f "$f" ]] || continue
  o="${f##*/peak-}"
  alive "${o%.tmp}" || rm -f "$f"
done
# De même la marque d'un ticket mort (RM-878), et celle qu'une commande passée de ce shell aurait laissée.
for f in "$dir"/passed-*; do
  [[ -f "$f" ]] || continue
  alive "${f##*/passed-}" || rm -f "$f"
done
rm -f "$dir/passed-$pid"

# La clé d'un contrôle de types (RM-839) : « <dossier principal du dépôt>/<dossier dans le dépôt> », hors git
# « <dossier>/ » ; vide si le dossier testé est inaccessible (une variable dans le `cd`).
size_key() {
  local d common_dir prefix
  d="$(expand_home "${ROADMAP_QUEUE_DIR:-.}")"
  (
    cd "$d" 2>/dev/null || exit 0
    common_dir="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
    if [[ -n "$common_dir" ]]; then
      prefix="$(git rev-parse --show-prefix 2>/dev/null)"
      clean "$(basename "$(dirname "$common_dir")")/$prefix"
    else
      clean "$(basename "$PWD")/"
    fi
  )
}
size_key=""
[[ "$cmd_kind" == types ]] && size_key="$(size_key)"

ticket_name="$lane-$(perl -MTime::HiRes=time -e 'printf "%017.6f", time')-$pid"
ticket="$queue/$ticket_name"
ticket_tmp="$dir/ticket-$pid.tmp"
ticket_since="$(now)"
# Écrit à côté, puis renommé (RM-872) : une autre commande qui le lisait encore vide le croyait mort et l'effaçait,
# et celle-ci attendait sans fin un tour qui ne venait plus.
write_ticket() {
  {
    printf 'pid=%s\nsince=%s\nbranch=%s\nlabel=%s\nproject=%s\nlane=%s\n' "$pid" "$ticket_since" "$branch" "$label" "$project" "$lane"
    [[ "${ROADMAP_QUEUE_BY:-}" == maestro ]] && printf 'by=maestro\n'
    (( prio )) && printf 'prio=1\n'
    [[ "${ROADMAP_QUEUE_FAST:-}" == 0 ]] && printf 'fast=0\n'
    (( release )) && printf 'release=1\n'
    [[ -n "$cmd_kind" ]] && printf 'kind=%s\n' "$cmd_kind"
    [[ -n "$size_key" ]] && printf 'key=%s\n' "$size_key"
  } > "$ticket_tmp"
  mv -f "$ticket_tmp" "$ticket"
}
trap 'rm -f "$ticket" "$ticket_tmp" "$dir/passed-$pid"' EXIT
trap 'exit 143' TERM INT HUP
write_ticket

# Un verrou mort se lève : son PID n'existe plus, ou il est tenu depuis trop longtemps. Un verrou sans
# owner est en train d'être pris ; vieux de plus de 10 s, il est abandonné.
# Le propriétaire se lit d'un seul geste (F368) : en deux, la place rendue entre-temps n'avait plus de date, passait
# pour trop vieille, et la marque d'une suite longue tombait avec elle.
lift_stale() {
  local lock="$1"
  [[ -d "$lock" ]] || return 0
  local opid="" since="" run="" reason="" line
  while IFS= read -r line; do
    case "$line" in
      pid=*) [[ -n "$opid" ]] || opid="${line#pid=}" ;;
      since=*) [[ -n "$since" ]] || since="${line#since=}" ;;
      run=*) [[ -n "$run" ]] || run="${line#run=}" ;;
    esac
  done 2>/dev/null < "$lock/owner"
  if [[ -z "$opid" ]]; then
    local made
    # GNU d'abord : sous Linux, `stat -f` lit le système de fichiers et rend « File: … » (CI #407).
    made="$(stat -c %Y "$lock" 2>/dev/null || stat -f %m "$lock" 2>/dev/null || now)"
    (( $(now) - made > 10 )) && reason="pris sans propriétaire"
  elif ! alive "$opid"; then
    reason="PID $opid absent"
  elif (( $(now) - ${since:-0} > max_age )); then
    reason="tenu depuis plus de $(span "$max_age")"
  fi
  [[ -n "$reason" ]] || return 0
  rm -rf "$lock"
  [[ -n "$opid" ]] && forget_passes "$opid" "$run"
  echo "roadmap : verrou des tests lourds levé ($reason)."
}

# La charge du Mac (#521) : pose `load` (1 min, arrondie ; vide si illisible) et `falling` (1 si la charge sur
# 5 min est lisible et la 1 min en dessous, 0 si lisible et 1 min >= 5 min, vide si illisible), en un awk.
load=""
falling=""
read_load() {
  local raw="" out=""
  if [[ -n "${ROADMAP_QUEUE_LOAD_FILE:-}" ]]; then
    raw="$(awk 'NR == 1 { print $1, $2; exit }' "$ROADMAP_QUEUE_LOAD_FILE" 2>/dev/null)"
  elif raw="$(sysctl -n vm.loadavg 2>/dev/null)" && [[ -n "$raw" ]]; then
    raw="$(printf '%s' "$raw" | tr -d '{}' | awk '{ print $1, $2 }')"
  elif [[ -r /proc/loadavg ]]; then
    raw="$(awk '{ print $1, $2 }' /proc/loadavg)"
  fi
  out="$(printf '%s\n' "$raw" | awk '{
    if ($1 !~ /^[0-9]+([.][0-9]+)?$/) exit
    printf "%d ", $1 + 0.5
    if ($2 ~ /^[0-9]+([.][0-9]+)?$/) printf "%d", ($1 + 0 < $2 + 0) ? 1 : 0
  }')"
  load="${out%% *}"
  falling="${out#* }"
  [[ "$out" == *" "* ]] || falling=""
}

cores() {
  local n
  n="$(sysctl -n hw.ncpu 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null)"
  [[ "$n" =~ ^[0-9]+$ && "$n" -gt 0 ]] && echo "$n" || echo 4
}

# La mémoire du Mac (#403) : « <libre %> <swap %> », arrondis ; vide si illisible (rien n'attend alors la mémoire).
mem_now() {
  local free="" swap=""
  if [[ -n "${ROADMAP_QUEUE_MEM_FILE:-}" ]]; then
    free="$(field "$ROADMAP_QUEUE_MEM_FILE" free)"
    swap="$(field "$ROADMAP_QUEUE_MEM_FILE" swap)"
  else
    free="$(memory_pressure -Q 2>/dev/null | sed -n 's/.*free percentage: *\([0-9][0-9]*\)%.*/\1/p' | head -1)"
    # « total = 8192.00M  used = 7105.44M  free = 1086.56M  (encrypted) »
    swap="$(sysctl -n vm.swapusage 2>/dev/null | awk '{ t = $3; u = $6; sub(/[A-Za-z]+$/, "", t); sub(/[A-Za-z]+$/, "", u); if (t + 0 > 0) printf "%d", u * 100 / t + 0.5; else print 0 }')"
  fi
  [[ "$free" =~ ^[0-9]+$ ]] || return 0
  [[ "$swap" =~ ^[0-9]+$ ]] || swap=0
  echo "$free $swap"
}

# Tendue (#403) : moins de min_free % libres, ou swap à 90 % et plus avec moins de 10 % libres.
mem_tense() {
  local min_free="${ROADMAP_QUEUE_MIN_FREE:-5}"
  [[ "$min_free" =~ ^[0-9]+$ ]] || min_free=5
  (( $1 < min_free || ($2 >= 90 && $1 < 10) ))
}

# Ce que le panneau lit pendant l'attente (#321, #403) : lock/load, réécrit à chaque relevé, ôté au départ ;
# `why=load` ou `why=memory` (avec `free=` et `swap=`). Écriture atomique (.tmp puis mv) : le panneau ne lit
# jamais un fichier à moitié écrit.
put_load() {
  { printf 'load=%s\ncores=%s\nmax=%s\nsince=%s\nwhy=%s\n' "$1" "$2" "$3" "$4" "$5"
    if [[ "$5" == memory ]]; then printf 'free=%s\nswap=%s\n' "$6" "$7"; fi
    printf 'cap=%s\n' "$8"
  } > "$lock/load.tmp" 2>/dev/null && mv -f "$lock/load.tmp" "$lock/load" 2>/dev/null
}

# Le shell de l'outil n'a plus de session (#403) : son parent est mort, launchd (1) l'a recueilli.
# ROADMAP_QUEUE_DETACHED=1 (`tools/file_mac.py`, RM-857) : détachée exprès dès son départ, elle garde son attente.
orphaned() { [[ "${ROADMAP_QUEUE_DETACHED:-}" != 1 && "$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')" == 1 ]]; }

# La suite part (#321) : `run=` s'ajoute au propriétaire, que le panneau lit pour dire depuis quand elle tourne.
mark_run() {
  rm -f "$lock/load"
  local owner
  owner="$(< "$lock/owner")" 2>/dev/null || return 0
  printf '%s\nrun=%s\nwait=%s\ncalm=%s\nbehind=%s\n' "$owner" "$(now)" "$(( taken_at - start ))" "$calm_secs" "$(clean "$behind_hist")" > "$lock/owner.tmp" 2>/dev/null && mv -f "$lock/owner.tmp" "$lock/owner" 2>/dev/null
  return 0
}

# Le seuil de charge de la file : ROADMAP_QUEUE_MAX_LOAD, sinon 2 × <cœurs>.
load_max() {
  local m="${ROADMAP_QUEUE_MAX_LOAD:-}"
  [[ "$m" =~ ^[0-9]+$ ]] || m=$(( 2 * $1 ))
  echo "$m"
}

# Une commande à sorte tourne-t-elle (RM-839), hors la place <$1> ?
kind_running() { place_marked kind "${1:-}"; }

# Une place vivante porte-t-elle le champ <$1>, hors la place <$2> ?
place_marked() {
  local p o since
  for p in $(all_places); do
    [[ "$p" != "${2:-}" && -n "$(field "$p/owner" "$1")" ]] || continue
    o="$(field "$p/owner" pid)"; since="$(field "$p/owner" since)"
    [[ -n "$o" ]] && alive "$o" && (( $(now) - ${since:-0} <= max_age )) && return 0
  done
  return 1
}

# Les places ordinaires (lock, lock-N) tenues par un PID vivant, hors la place <$1>.
ordinary_held() {
  local p o
  for p in $(all_places); do
    [[ "$p" != "${1:-}" && "$p" != "$fast_place" && "$p" != "$types_place" ]] || continue
    o="$(field "$p/owner" pid)"
    [[ -n "$o" ]] && alive "$o" && echo "$p"
  done
  return 0
}

# « 2,3 » : des Mo en Go, une décimale.
go() { LC_ALL=C awk -v m="$1" 'BEGIN { printf "%.1f", m / 1024 }' | tr . ,; }

total_mb() {
  local t=""
  [[ -n "${ROADMAP_QUEUE_MEM_FILE:-}" ]] && t="$(field "$ROADMAP_QUEUE_MEM_FILE" total)"
  if [[ -z "$t" ]]; then
    t="$(sysctl -n hw.memsize 2>/dev/null)"
    [[ "$t" =~ ^[0-9]+$ ]] && t=$(( t / 1048576 ))
  fi
  [[ "$t" =~ ^[0-9]+$ ]] && echo "$t"
  return 0
}

# Le Mac a-t-il la place pour ce contrôle de types à côté de ce qui tourne (RM-839) ? Pose `room_why`, la raison
# à dire (vide quand la charge ou la mémoire est illisible ou tendue), et `room_note`, les Go de la ligne « à côté ».
room_why=""
room_note=""
room_beside() {
  local key="${1-$size_key}" max mem free swap total size known need avail
  room_why=""
  read_load
  [[ -n "$load" ]] || return 1
  max="$(load_max "$(cores)")"
  if (( load > max )); then room_why="charge $load, seuil $max."; return 1; fi
  mem="$(mem_now)"
  [[ -n "$mem" ]] || return 1
  free="${mem%% *}" swap="${mem##* }"
  total="$(total_mb)"
  [[ -n "$total" ]] || return 1
  known="$([[ -n "$key" ]] && known_size "$key")"
  size="${known:-8192}"
  need=$(( size + 2048 ))
  avail=$(( total * free / 100 ))
  if (( avail < need )); then
    room_why="il lui faut $(go "$need") Go de mémoire libre, il y en a $(go "$avail")."
    return 1
  fi
  mem_tense "$free" "$swap" && return 1
  if [[ -n "$known" ]]; then room_note="$(go "$size") Go au plus haut jusqu'ici, $(go "$avail") Go libres"
  else room_note="jamais mesuré : compté $(go "$size") Go, $(go "$avail") Go libres"
  fi
  return 0
}

# Un contrôle de types peut-il partir à côté des places ordinaires tenues, hors la place <$1> ? Il en faut une,
# chacune avec sa suite partie depuis SIDE_AFTER s, et la place sur le Mac pour le contrôle de clé <$2> (la sienne).
side_ok() {
  local p run after="${ROADMAP_QUEUE_SIDE_AFTER:-30}" held
  [[ "$after" =~ ^[0-9]+$ ]] || after=30
  held="$(ordinary_held "${1:-}")"
  [[ -n "$held" ]] || return 1
  while IFS= read -r p; do
    run="$(field "$p/owner" run)"
    [[ "$run" =~ ^[0-9]+$ ]] && (( $(now) - run >= after )) || return 1
  done <<< "$held"
  room_beside "${2-$size_key}"
}

# Le relevé de mémoire d'un contrôle de types (RM-839), en arrière-plan : le plus haut des Mo que prennent les
# descendants de <pid> (lui exclu), tant que la place <$1> est à <pid> et qu'il vit.
watch_memory() {
  local place="$1" every="${ROADMAP_QUEUE_SIDE_POLL:-1}" peak=-1 mb file="$dir/peak-$pid"
  while alive "$pid" && [[ "$(field "$place/owner" pid)" == "$pid" ]]; do
    mb="$(ps -A -o pid= -o ppid= -o rss= 2>/dev/null | awk -v root="$pid" '
      { children[$2] = children[$2] " " $1; rss[$1] = $3 }
      END {
        queue[1] = root; seen[root] = 1; last = 1
        for (i = 1; i <= last; i++) {
          n = split(children[queue[i]], c, " ")
          for (j = 1; j <= n; j++) if (!(c[j] in seen)) { seen[c[j]] = 1; queue[++last] = c[j]; sum += rss[c[j]] }
        }
        printf "%d", sum / 1024
      }')"
    if [[ "$mb" =~ ^[0-9]+$ ]] && (( mb > peak )); then
      peak="$mb"
      echo "$peak" > "$file.tmp" 2>/dev/null && mv -f "$file.tmp" "$file" 2>/dev/null
    fi
    sleep "$every"
  done
  rm -f "$file" "$file.tmp"
}

# Place prise : attendre que la mémoire se détende (#403) et que la charge passe sous le seuil (#249), au plus
# load_wait secondes en tout, en disant la vraie raison ; la mémoire passe devant la charge.
wait_for_calm() {
  local hard_hit=0 ncpu max hard hard_wait cap wait_max mem free swap why began polls=0 said=""
  calm_secs=0
  ncpu="$(cores)"
  max="$(load_max "$ncpu")"
  hard="${ROADMAP_QUEUE_HARD_LOAD:-}"
  [[ "$hard" =~ ^[0-9]+$ ]] || hard=$(( 2 * max ))
  hard_wait="${ROADMAP_QUEUE_HARD_WAIT:-360}"
  [[ "$hard_wait" =~ ^[0-9]+$ ]] || hard_wait=360
  wait_max="${ROADMAP_QUEUE_LOAD_WAIT:-180}"
  [[ "$wait_max" =~ ^[0-9]+$ ]] || wait_max=180
  (( wait_max > 0 )) || return 0
  began="$(now)"
  while :; do
    read_load
    mem="$(mem_now)"
    free="${mem%% *}" swap="${mem##* }"
    why=""
    if [[ -n "$mem" ]] && mem_tense "$free" "$swap"; then why=memory
    elif [[ -n "$load" ]] && (( load > max )); then why=load
    fi
    [[ -n "$why" ]] || break
    # Charge au-delà du plafond dur (#536) : plafond d'attente à elle, et pas de raccourci « ne baisse plus ».
    cap="$wait_max"
    hard_hit=0
    if [[ "$why" == load ]] && (( load > hard )); then hard_hit=1; cap="$hard_wait"; fi
    put_load "${load:-0}" "$ncpu" "$max" "$began" "$why" "$free" "$swap" "$cap"
    if [[ "$why" == load && "$falling" == 0 ]] && (( ! hard_hit )); then
      echo "roadmap : la charge du Mac ne baisse plus (charge $load) : tests lourds lancés sans attendre davantage."
      calm_secs=$(( $(now) - began ))
      return 0
    fi
    if (( $(now) - began >= cap )); then
      if (( hard_hit )); then
        echo "roadmap : le Mac reste très chargé (charge $load, plafond dur $hard) après $(span $(( $(now) - began ))) : tests lourds lancés quand même ; un « timed out after 5000 ms » vient sans doute de la charge, le test se rejoue seul."
      elif [[ "$why" == memory ]]; then
        echo "roadmap : la mémoire du Mac reste tendue ($free % libres, swap $swap %) après $(span $(( $(now) - began ))) : tests lourds lancés quand même."
      else
        echo "roadmap : le Mac reste chargé (charge $load) après $(span $(( $(now) - began ))) : tests lourds lancés quand même ; un « timed out after 5000 ms » vient sans doute de la charge, le test se rejoue seul."
      fi
      calm_secs=$(( $(now) - began ))
      return 0
    fi
    if (( polls % say_polls == 0 )) || [[ "$why" != "$said" ]]; then
      if [[ "$why" == memory ]]; then
        echo "roadmap : la mémoire du Mac est tendue ($free % libres, swap $swap %), tests lourds en attente depuis $(span $(( $(now) - began )))."
      else
        echo "roadmap : le Mac est chargé (charge $load pour $ncpu cœurs, seuil $max), tests lourds en attente depuis $(span $(( $(now) - began )))."
      fi
      said="$why"
    fi
    polls=$(( polls + 1 ))
    # Le shell est mort pendant l'attente : sa place est rendue, sans ligne d'historique (#521).
    if ! alive "$pid"; then
      rm -rf "$lock"
      forget_passes "$pid" ""
      exit 0
    fi
    sleep "$poll"
  done
  calm_secs=$(( $(now) - began ))
  if [[ "$said" == memory ]]; then
    echo "roadmap : la mémoire s'est détendue (${free:-?} % libres), tests lourds lancés après $(span $(( $(now) - began )))."
  elif [[ "$said" == load ]]; then
    echo "roadmap : la charge est retombée (${load:-?}), tests lourds lancés après $(span $(( $(now) - began )))."
  fi
  return 0
}

lock=""  # la place prise, posée dans take_place
calm_secs=0
taken_at=0
start="$(now)"
say_polls="$(awk -v s="$say_every" -v p="$poll" 'BEGIN { n = int(s / p + 0.999); print (n < 1 ? 1 : n) }')"
# Le sondage et la ligne « en file depuis… » se comptent en temps dormi (ms entières), plus en tours.
read -r poll_ms idle_ms say_ms <<< "$(awk -v p="$poll" -v i="$idle_poll" -v s="$say_every" 'BEGIN { printf "%d %d %d", p * 1000 + 0.5, i * 1000 + 0.5, s * 1000 + 0.5 }')"
slept_ms=0
next_say_ms=0
said=0
# Les titulaires nommés pendant l'attente, pour la ligne d'historique (F394).
behind_hist=""

# Passer devant (RM-878). `queue_names` : les tickets du tour de boucle, triés. `overtaken` : les PID à marquer.
queue_names=""
overtaken=""
overtaken_label=""
kept_for=""

# Pose t_kind, t_key, t_release et t_label du ticket <$1>, sans lancer de processus ; 1 s'il n'est plus là.
read_ticket() {
  local line
  t_kind="" t_key="" t_release=0 t_label=""
  [[ -f "$1" ]] || return 1
  while IFS= read -r line; do
    case "$line" in
      kind=*) t_kind="${line#kind=}" ;;
      key=*) t_key="${line#key=}" ;;
      release=1) t_release=1 ;;
      label=*) t_label="${line#label=}" ;;
    esac
  done 2>/dev/null < "$1"
  return 0
}

# Tout ticket devant soi est-il retenu pour la place <$1>, et sans marque ? Une commande à sorte ne double jamais un
# ticket retenu par celle qui tourne : elle l'est aussi.
ahead_held() {
  local place="$1" t p
  overtaken="" overtaken_label=""
  for t in $queue_names; do
    [[ "$t" == "$ticket_name" ]] && return 0
    read_ticket "$queue/$t" || continue
    # Une publication retenue a sa place à elle : ni limite ni marque.
    if (( t_release )); then
      place_marked release "$place" && continue
      return 1
    fi
    [[ -n "$t_kind" ]] || return 1
    if kind_running "$place"; then
      [[ -z "$cmd_kind" ]] || return 1
    else
      [[ "$t_kind" == types && -n "$(ordinary_held "$place")" ]] || return 1
      (side_ok "$place" "$t_key") && return 1
    fi
    p="${t##*-}"
    if [[ -e "$dir/passed-$p" ]]; then
      kept_for="${t_label:-la commande de devant}"
      return 1
    fi
    overtaken="$overtaken $p"
    [[ -n "$overtaken_label" ]] || overtaken_label="${t_label:-la commande de devant}"
  done
  return 1
}

# La place prise, revoir ceux de devant puis les marquer, chaque marque d'un seul geste : 1 si l'un d'eux a retrouvé
# son tour, ou si une autre suite l'a marqué avant.
overtake() {
  local p posed=""
  ahead_held "$lock" || return 1
  for p in $overtaken; do
    if ! ( set -C; echo "$pid" > "$dir/passed-$p" ) 2>/dev/null; then
      for p in $posed; do rm -f "$dir/passed-$p"; done
      return 1
    fi
    posed="$posed $p"
  done
  [[ -z "$overtaken" ]] || echo "roadmap : $overtaken_label ne peut pas encore partir : cette suite passe devant."
  return 0
}

# Un ticket à sorte plus ancien garde-t-il la sorte : marqué, ou qui pourrait partir maintenant ?
kind_ahead() {
  local t i
  for t in $queue_names; do
    [[ "$t" == "$ticket_name" ]] && return 1
    read_ticket "$queue/$t" || continue
    [[ -n "$t_kind" ]] || continue
    [[ -e "$dir/passed-${t##*-}" ]] && return 0
    if [[ "$t_kind" == types ]]; then
      (side_ok "" "$t_key") && return 0
    else
      for i in $(seq 1 "$slots"); do [[ -d "$(place_path "$i")" ]] || return 0; done
    fi
  done
  return 1
}

# Prendre la place <chemin> si elle est libre : le propriétaire est posé, le ticket ôté, la suite attend le calme et part.
# <$2> = side : à côté d'une suite (RM-839), tout vient d'être vérifié, sans attente de calme.
take_place() {
  local side="${2:-}"
  lock="$1"
  lift_stale "$lock"
  [[ -n "$cmd_kind" ]] && kind_running && { lock=""; return 1; }
  (( release )) && place_marked release && { lock=""; return 1; }
  mkdir "$lock" 2>/dev/null || { lock=""; return 1; }
  sed "s/^since=.*/since=$(now)/" "$ticket" > "$lock/owner.tmp"
  mv "$lock/owner.tmp" "$lock/owner"
  # Une autre commande à sorte, ou une autre publication, arrivée en même temps : la place se rend, le ticket reste.
  if { [[ -n "$cmd_kind" ]] && kind_running "$lock"; } || { (( release )) && place_marked release "$lock"; }; then
    rm -rf "$lock"
    lock=""
    return 1
  fi
  if [[ -n "$overtaken" ]] && ! overtake; then
    rm -rf "$lock"
    lock=""
    return 1
  fi
  rm -f "$ticket" "$dir/passed-$pid"
  trap - EXIT
  taken_at="$(now)"
  (( said )) && echo "roadmap : tests lourds, à ton tour après $(span $(( taken_at - start )))."
  # Le nice de la suite (#323) : elle cède le processeur aux sessions qui travaillent.
  nice="${ROADMAP_QUEUE_NICE:-10}"
  [[ "$nice" =~ ^[0-9]+$ ]] || nice=10
  (( nice > 0 )) && renice -n "$nice" -p "$pid" >/dev/null 2>&1
  if [[ "$side" == side ]]; then
    calm_secs=0
    echo "roadmap : contrôle de types lancé à côté de la suite en cours ($room_note)."
  else
    wait_for_calm
  fi
  # Sorties sur /dev/null : sinon l'outil Bash attendrait la fin du relevé.
  [[ "$cmd_kind" == types && -n "$size_key" ]] && { watch_memory "$lock" </dev/null >/dev/null 2>&1 & }
  mark_run
  exit 0
}

# La place à côté (RM-839), pour un contrôle de types à n'importe quel rang de la file.
take_beside() {
  [[ "$cmd_kind" == types ]] || return 0
  kind_running && return 0
  side_ok && ! kind_ahead && take_place "$types_place" side
  lock=""
}

# La première place ordinaire libre, pour la tête de file, ou quand tous ceux de devant sont retenus (RM-878).
take_ordinary() {
  local i place
  for i in $(seq 1 "$slots"); do
    place="$(place_path "$i")"
    ahead_held "$place" || continue
    candidate=1
    # Une autre place ordinaire tenue : un contrôle de types n'en prend une qu'aux conditions de la place à côté.
    [[ "$cmd_kind" == types && -n "$(ordinary_held "$place")" ]] && ! side_ok "$place" && continue
    take_place "$place"
  done
  overtaken="" lock=""
}

while :; do
  # Plus de session derrière ce shell (#403) : son attente quitte la file, et le shell s'arrête avant de lancer la suite.
  if orphaned; then
    echo "roadmap : le shell $pid n'a plus de session (ppid 1) : son attente quitte la file des tests lourds, et il s'arrête."
    rm -f "$ticket"
    kill -TERM "$pid" 2>/dev/null
    exit 0
  fi
  # Un ticket perdu se réécrit, à la même place dans la file (RM-872).
  [[ -f "$ticket" ]] || write_ticket
  # Les tickets des sessions mortes s'effacent, sur le PID de leur nom : leur texte peut n'être pas encore écrit
  # (RM-872). Seul un ticket qui essaie une place ordinaire lève son verrou mort : la tête de file, ou celui qui
  # passe devant (RM-878).
  for t in "$queue"/*; do
    [[ -f "$t" && "$t" != "$ticket" ]] || continue
    alive "${t##*-}" || rm -f "$t"
  done
  # En un passage : la tête de la liste triée, et (voie 1, place rapide) son premier ticket de voie 1.
  want_fast=0
  (( fast && (lane == 1 || prio) )) && want_fast=1
  queue_names="$(ls "$queue" 2>/dev/null | sort)"
  head_name="${queue_names%%$'\n'*}"
  # Un ticket non prio laisse lock-0 au ticket prio en tête de file (#536). Derrière un autre, un prio ne l'essaie pas :
  # il ne la réserve pas non plus (RM-878), comme un ticket qui la refuse.
  if (( want_fast && ! prio )) && [[ "$(field "$queue/$head_name" prio)" == 1 ]] && takes_fast "$queue/$head_name"; then
    want_fast=0
  fi
  first_fast=""
  if (( want_fast )); then
    for t in $queue_names; do
      [[ "$t" == 1-* ]] && takes_fast "$queue/$t" && { first_fast="$t"; break; }
    done
  fi
  candidate=0
  kept_for=""
  if [[ "$head_name" == "$ticket_name" ]]; then
    candidate=1
    take_ordinary
    (( want_fast )) && take_place "$fast_place"
    lock=""
  elif (( want_fast )) && [[ "$first_fast" == "$ticket_name" ]]; then
    candidate=1
    take_place "$fast_place"
    lock=""
  fi
  # La publication a sa place à elle, où qu'elle soit dans la file (RM-857).
  if (( release )); then
    candidate=1
    take_place "$release_place"
    lock=""
  fi
  # Un contrôle de types guette aussi sa place à côté, où qu'il soit dans la file.
  if [[ "$cmd_kind" == types ]]; then
    candidate=1
    take_beside
  fi
  # Sa place à soi d'abord, puis l'ordinaire si tous ceux de devant sont retenus (RM-878). Une publication ne double
  # jamais : elle a toujours sa place à elle.
  [[ "$head_name" != "$ticket_name" ]] && (( ! release )) && take_ordinary
  if (( slept_ms >= next_say_ms )); then
    ahead="$(ls "$queue" 2>/dev/null | sort | awk -v me="$ticket_name" '$0 < me' | wc -l | tr -d ' ')"
    # Le titulaire à nommer : la première place occupée, la place rapide d'abord pour un test ciblé (#521).
    obranch="" olabel="" osince="" oproject="" opid=""
    for op in $( (( want_fast )) && echo "$fast_place"; (( release )) && echo "$release_place"; for i in $(seq 1 "$slots"); do place_path "$i"; done; echo "$types_place"; echo "$release_place" ); do
      op="$op/owner"
      [[ -f "$op" ]] || continue
      obranch="$(field "$op" branch)"; olabel="$(field "$op" label)"
      osince="$(field "$op" since)"; oproject="$(field "$op" project)"; opid="$(field "$op" pid)"
      break
    done
    if [[ -n "$obranch" ]]; then
      [[ -n "$oproject" && "$oproject" != "$project" ]] && obranch="$oproject · $obranch"
      holder="$obranch${olabel:+ ($olabel)}, PID $opid, depuis"
      behind="derrière $holder $(span $(( $(now) - ${osince:-$(now)} )))"
      holder="$holder $osince"
      [[ "$behind_hist" == *"$holder"* ]] || behind_hist="${behind_hist:+$behind_hist ; }$holder"
    else
      behind="derrière une autre session"
    fi
    echo "roadmap : tests lourds en file depuis $(span $(( $(now) - start ))), $behind, $ahead devant."
    [[ -z "$kept_for" ]] || echo "roadmap : la place est gardée pour $kept_for, déjà doublé."
    # La raison propre à une commande à sorte (RM-839).
    if [[ -n "$cmd_kind" ]]; then
      if kind_running; then
        echo "roadmap : un autre contrôle de types ou un build tourne déjà."
      elif [[ "$cmd_kind" == types && -n "$(ordinary_held)" ]] && ! room_beside && [[ -n "$room_why" ]]; then
        echo "roadmap : contrôle de types en attente : $room_why"
      fi
    fi
    said=1
    next_say_ms=$(( slept_ms + say_ms ))
  fi
  # Un shell mort quitte la file, le piège EXIT ôte le ticket (#521) ; après l'essai de place, pour qu'un
  # shell déjà mort au premier tour prenne encore une place libre, comme avant.
  alive "$pid" || exit 0
  # Un candidat sonde vite ; qui ne peut prendre aucune place dort plus longtemps.
  if (( candidate )); then
    sleep "$poll"; slept_ms=$(( slept_ms + poll_ms ))
  else
    sleep "$idle_poll"; slept_ms=$(( slept_ms + idle_ms ))
  fi
done
