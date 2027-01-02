#!/usr/bin/env node
// Contrôle avant commit : liens relatifs des docs, grammaire de ROADMAP, résumé de chaque task ouverte, grain des règles, taille de CLAUDE.md et ses fichiers de zone, journal des décisions figé, une seule version de chaque règle, taille des modules de hooks et leurs doublons, descriptions de skill, marques de conflit git, fichiers secrets suivis.
// Sans réseau, sans dépendance. Code de retour 1 s'il trouve une erreur.
//   node scripts/check.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Fichiers qui ne doivent jamais être suivis par git (motifs sur le nom du fichier, * pour n'importe quoi).
// `.env.example` reste permis : il ne porte que des noms de variables.
const SECRET_FILES = {{SECRETS_JSON}};

// Dossiers dont les liens ne se contrôlent pas : des modèles Markdown, dont les liens visent le projet
// qu'ils serviront à poser, pas celui-ci.
const IGNORE = {{IGNORE_JSON}};
const ignored = (file) => IGNORE.some((p) => file === p || file.startsWith(p.endsWith('/') ? p : `${p}/`));

// Le dossier de la roadmap, relatif à la racine du dépôt (vide : à la racine), comme le dit .claude/roadmap.json.
const RM = '{{RM}}';
const OPEN = `${RM}ROADMAP.md`;
const DONE = `${RM}ROADMAP-fait.md`;

const here = dirname(fileURLToPath(import.meta.url));
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: here, encoding: 'utf8' }).trim();
// Les fichiers suivis et ceux qui vont l'être (pas encore ajoutés, non ignorés), une fois chacun : git en cite un en
// conflit une fois par version.
const tracked = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0'))].filter((f) => f && existsSync(join(root, f)));
const read = (file) => readFileSync(join(root, file), 'utf8');

const results = [];
function check(title, run) {
  const errors = [];
  const warnings = []; // une alerte se dit, sans rien refuser
  run((where, msg) => errors.push(`${where}: ${msg}`), (where, msg) => warnings.push(`${where}: ${msg}`));
  results.push({ title, errors, warnings });
}

// Lignes hors blocs de code, avec leur numéro.
function proseLines(text) {
  const out = [];
  let fence = null;
  text.split('\n').forEach((line, i) => {
    const m = line.match(/^\s*(`{3,}|~{3,})/);
    if (m) {
      if (!fence) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      return;
    }
    if (!fence) out.push({ line, n: i + 1 });
  });
  return out;
}

// Ancres d'un fichier Markdown, à la manière de GitHub.
const anchorCache = new Map();
function anchorsOf(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  const anchors = new Set();
  const seen = new Map();
  for (const { line } of proseLines(read(file))) {
    for (const m of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(m[1]);
    const h = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (!h) continue;
    const text = h[1]
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[`*]/g, '');
    const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count ? `${base}-${count}` : base);
  }
  anchorCache.set(file, anchors);
  return anchors;
}

check('Liens relatifs des docs', (err) => {
  for (const file of tracked.filter((f) => f.endsWith('.md') && !ignored(f))) {
    for (const { line, n } of proseLines(read(file))) {
      const clean = line.replace(/`[^`]*`/g, '');
      const targets = [
        ...[...clean.matchAll(/\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
        ...[...clean.matchAll(/^\s*\[[^\]]+\]:\s+(\S+)/g)].map((m) => m[1]),
      ];
      for (let target of targets) {
        target = target.replace(/^<|>$/g, '');
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue;
        const [rawPath, anchor] = target.split('#');
        let path;
        try { path = decodeURIComponent(rawPath); } catch { path = rawPath; }
        if (path.startsWith('~') || path.startsWith('/')) continue;
        const dest = path ? posix.normalize(posix.join(posix.dirname(file), path)) : file;
        const abs = resolve(root, dest);
        if (!existsSync(abs)) { err(`${file}:${n}`, `lien vers ${target} : fichier absent`); continue; }
        if (anchor && dest.endsWith('.md') && statSync(abs).isFile() && !anchorsOf(relative(root, abs)).has(decodeURIComponent(anchor))) {
          err(`${file}:${n}`, `lien vers ${target} : ancre #${anchor} absente de ${relative(root, abs)}`);
        }
      }
    }
  }
});

// Verrous connus : la première colonne du tableau « ### Verrous » de CLAUDE.md (aucun tableau : aucun verrou).
function knownLocks() {
  const locks = new Set();
  const section = read('CLAUDE.md').split(/^### Verrous$/m)[1]?.split(/^#{2,3} /m)[0] ?? '';
  for (const row of section.split('\n').filter((l) => l.startsWith('| `'))) {
    for (const m of row.split('|')[1].matchAll(/`([^`]+)`/g)) locks.add(m[1]);
  }
  return locks;
}

// Axes connus : la puce « axe » de la grammaire dans ROADMAP.md.
function knownAxes() {
  const line = read(OPEN).split('\n').find((l) => l.startsWith('- **axe**')) ?? '';
  return new Set([...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
}

const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
// fait: porte la date de clôture, et son heure quand elle est connue.
const isDone = (s) => {
  const m = s.match(/^(\S+)(?: ([01]\d|2[0-3]):[0-5]\d)?$/);
  return Boolean(m) && isDate(m[1]);
};
// Aujourd'hui à l'heure locale du poste, jamais en UTC (#201) : le soir à New York, l'UTC est déjà demain.
const now = new Date();
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// Les clés que le projet déclare dans .claude/roadmap.json (`cles` : clé → valeurs admises, liste vide : libre).
function declaredKeys() {
  const file = '.claude/roadmap.json';
  if (!existsSync(join(root, file))) return new Map();
  try {
    const cles = JSON.parse(read(file)).cles ?? {};
    return new Map(Object.entries(cles).filter(([, v]) => Array.isArray(v)));
  } catch {
    return new Map();
  }
}

// RM-833 : projet sans code, les axes sont libres (une task garde le sien sous son thème). Sans `travail` connu,
// les anciennes formes : `cloud: "missions"` ou `mode: "projet"`.
function freeAxes() {
  const file = '.claude/roadmap.json';
  if (!existsSync(join(root, file))) return false;
  try {
    const c = JSON.parse(read(file));
    if (['code', 'projet', 'hybride'].includes(c.travail)) return c.travail === 'projet';
    return c.cloud === 'missions' || c.mode === 'projet';
  } catch {
    return false;
  }
}

// #813 : le préfixe de numéro que déclare .claude/roadmap.json (`prefixe`, 2 à 4 majuscules) ; une ligne neuve porte
// id:RM-815, une ancienne id:815, et au-dedans la clé d'une task reste son numéro.
function declaredPrefix() {
  const file = '.claude/roadmap.json';
  if (!existsSync(join(root, file))) return { prefix: null };
  try {
    const p = JSON.parse(read(file)).prefixe;
    if (p === undefined) return { prefix: null };
    return typeof p === 'string' && /^[A-Z]{2,4}$/.test(p) ? { prefix: p } : { prefix: null, bad: p };
  } catch {
    return { prefix: null };
  }
}
// Une attente écrite en phrase (RM-872) : « : » hors parenthèses et hors d'un `id:12`, ou un nom de plus de 40 caractères.
// La même règle que `attendPhrase` de hooks/lecture.ts et `attente_en_phrase` de audit.py.
const attendPhrase = (value) => {
  const who = value.replace(/\s*\([^)]*\)?/g, '');
  return /:/.test(who.replace(/\bid:(?=(?:[A-Z]{2,4}-)?\d)/g, '')) || who.split(',').some((name) => [...name.trim()].length > 40);
};

// Le numéro d'une référence nue ou préfixée (815, #815, RM-815, #RM-815) ; foreign : le préfixe d'un autre projet.
function taskRef(text) {
  const m = /^#?(?:([A-Z]{2,4})-)?([1-9]\d*)$/.exec(text.trim());
  return m ? { prefix: m[1] ?? null, num: m[2] } : null;
}

check('Grammaire de ROADMAP.md et ROADMAP-fait.md', (err) => {
  const { prefix: PREFIX, bad: badPrefix } = declaredPrefix();
  if (badPrefix !== undefined) err('.claude/roadmap.json', `prefixe:${JSON.stringify(badPrefix)} : 2 à 4 lettres majuscules attendues (RM)`);
  const foreign = (ref) => ref.prefix !== null && ref.prefix !== PREFIX;
  const locks = knownLocks();
  const axesLibres = freeAxes();
  const axes = knownAxes();
  if (!axes.size) err(OPEN, 'liste des axes introuvable (puce « - **axe** »)');
  // Les clés que lit et contrôle le panneau Roadmap (plugin roadmap).
  const keys = new Set(['id', 'nom', 'qui', 'attend', 'resp', 'branche', 'verrou', 'ouvert', 'due', 'parent', 'après', 'prio', 'feedback', 'pj', 'livrable', 'livré', 'fait', 'annulée', 'vérifié', 'essai', 'spec', 'fiche', 'src', 'tous', 'relance', 'skill', 'lieu', 'optim', 'lots', 'état']);
  const declared = declaredKeys();
  // id: unique sur les deux fichiers, gardé quand la ligne descend dans ROADMAP-fait.
  const ids = new Map();
  const nextId = 1 + Math.max(0, ...[OPEN, DONE]
    .flatMap((f) => [...read(f).matchAll(/[[|]\s*id:(?:[A-Z]{2,4}-)?(\d+)\s*[|\]]/g)].map((m) => Number(m[1]))));
  const nextRef = PREFIX ? `${PREFIX}-${nextId}` : String(nextId);
  // Les lignes ouvertes, pour comparer une sous-tâche à sa mère (#190).
  const open = [];
  // #308 : une roadmap dont la grammaire en tête (son exemple en bloc de code, ou sa prose) dit prio:oui est
  // migrée (#300) ; l'ancienne échelle y est une rechute.
  let fence = false;
  const migrated = read(OPEN).split('\n').some((l) => {
    if (l.trimStart().startsWith('```')) fence = !fence;
    return (fence || !l.startsWith('- [')) && l.includes('prio:oui');
  });

  for (const file of [OPEN, DONE]) {
    const inDone = file === DONE;
    let section = '';
    for (const { line, n } of proseLines(read(file))) {
      if (line.startsWith('## ')) section = line.slice(3).trim();
      const box = line.match(/^- \[( |x)\] /);
      if (!box) continue;
      const at = `${file}:${n}`;
      if (inDone && box[1] !== 'x') err(at, 'une ligne de ROADMAP-fait se coche [x]');
      if (!inDone && box[1] !== ' ') err(at, 'une ligne cochée [x] part en tête de ROADMAP-fait');

      const blocks = [...line.matchAll(/`\[([^`]*)\]`/g)];
      if (blocks.length !== 1) { err(at, `il faut un seul bloc de champs \`[…]\`, trouvé ${blocks.length}`); continue; }
      const label = line.slice(box[0].length, blocks[0].index).trim();
      if (!label) err(at, 'libellé absent avant les champs');

      const fields = blocks[0][1].split('|').map((f) => f.trim());
      const axeAt = fields.findIndex((f) => !f.includes(':'));
      if (axeAt === -1) err(at, 'axe absent (premier champ, sans clé)');
      else if (!axes.has(fields[axeAt])) err(at, `axe « ${fields[axeAt]} » inconnu (${[...axes].join(', ')})`);
      else if (axeAt > 0) err(at, `l'axe « ${fields[axeAt]} » doit être le premier champ`);
      const found = new Map();
      const docs = [];
      for (const [i, field] of fields.entries()) {
        if (i === axeAt) continue;
        // Une clé : celle de la grammaire, ou déclarée avec chiffres et tirets, comme le panneau la lit.
        const m = field.match(/^([a-zà-ÿ][a-zà-ÿ0-9-]*):(.+)$/);
        if (!m) { err(at, `champ « ${field} » : forme clé:valeur attendue`); continue; }
        const [, key, value] = m;
        if (declared.has(key) && !keys.has(key)) {
          const allowed = declared.get(key);
          for (const v of value.split(',').map((x) => x.trim()).filter(Boolean)) {
            if (allowed.length && !allowed.includes(v)) err(at, `${key}:${v} : valeur hors de la liste (${allowed.join(', ')})`);
          }
          if (found.has(key)) err(at, `clé « ${key} » en double`);
          found.set(key, value.trim());
          continue;
        }
        if (!keys.has(key)) { err(at, `clé inconnue « ${key} » (${[...keys, ...declared.keys()].join(', ')})`); continue; }
        if (found.has(key)) err(at, `clé « ${key} » en double`);
        found.set(key, value.trim());
        if ((key === 'ouvert' || key === 'due' || key === 'relance') && !isDate(value)) err(at, `${key}:${value} : date AAAA-MM-JJ attendue`);
        if (key === 'fait' && !isDone(value)) err(at, `fait:${value} : date AAAA-MM-JJ (et heure HH:MM) attendue`);
        // #624 : annulée:oui marque une tâche annulée, dans ROADMAP-fait seulement.
        if (key === 'annulée' && value.trim() !== 'oui') err(at, `annulée:${value.trim()} : oui attendu`);
        // #634 : vérifié: vaut non ou la date où la tâche publiée a été essayée (jamais dans le futur) ; essai: dit où regarder et quoi voir.
        if (key === 'vérifié' && value.trim() !== 'non' && !isDate(value.trim())) err(at, `vérifié:${value.trim()} : non ou une date AAAA-MM-JJ attendue`);
        if (key === 'vérifié' && isDate(value.trim()) && value.trim() > TODAY) err(at, `vérifié:${value.trim()} : date dans le futur (aujourd'hui : ${TODAY}, heure locale)`);
        if (key === 'essai' && !value.trim()) err(at, 'essai: vide : écrire où regarder et quoi voir (#634)');
        // RM-833 : état:AAAA-MM-JJ HH:MM <phrase>, 140 caractères au plus, sans numéro de task.
        if (key === 'état') {
          const m = /^(\d{4}-\d{2}-\d{2}) ([01]\d|2[0-3]):[0-5]\d +(.+)$/.exec(value.trim());
          const numbered = new RegExp(`(#|\\bid:\\s*)([A-Z]{2,4}-)?\\d+${PREFIX ? `|\\b${PREFIX}-\\d+` : ''}`);
          if (!m || !isDate(m[1]) || [...m[3].trim()].length > 140 || numbered.test(m[3])) err(at, `état: AAAA-MM-JJ HH:MM puis une phrase de 140 caractères au plus, sans numéro de task (« ${value.trim().slice(0, 50)} »)`);
          else if (m[1] > TODAY) err(at, `état:${m[1]} : date dans le futur (aujourd'hui : ${TODAY}, heure locale)`);
        }
        // Une date de clôture ou d'ouverture n'est jamais après aujourd'hui (#201).
        if ((key === 'ouvert' || key === 'fait') && value.trim().slice(0, 10) > TODAY && isDone(value.trim())) err(at, `${key}:${value.trim()} : date dans le futur (aujourd'hui : ${TODAY}, heure locale)`);
        // #300 : prio:oui ; l'ancienne échelle 1, 2, 3 (#130) reste tolérée jusqu'à la migration (tasks.py prio-oui).
        if (key === 'prio' && !/^(oui|[123])$/.test(value.trim())) err(at, `prio:${value} : oui attendu`);
        else if (key === 'prio' && !inDone && migrated && value.trim() !== 'oui') err(at, `prio:${value.trim()} : l'ancienne échelle, écrire prio:oui ou rien (#300)`);
        if (key === 'tous' && !['jour', 'ouvré', 'semaine', '2semaines', 'mois', 'trimestre', 'an'].includes(value.trim())) err(at, `tous:${value} : jour, ouvré, semaine, 2semaines, mois, trimestre ou an attendu`);
        // #408 : lieu: ne prend que cloud (la tâche tourne dans une session cloud).
        if (key === 'lieu' && value.trim() !== 'cloud') err(at, `lieu:${value.trim()} : cloud attendu`);
        if (key === 'optim' && value.trim() !== 'oui') err(at, `optim:${value.trim()} : oui attendu`);
        // #774 : lots:<faits>/<total>, total au moins 1, faits au plus total.
        if (key === 'lots') { const m = /^(\d+)\/(\d+)$/.exec(value.trim()); if (!m || Number(m[2]) < 1 || Number(m[1]) > Number(m[2])) err(at, `lots:${value.trim()} : <faits>/<total> attendu, faits au plus total (#774)`); }
        if (key === 'skill' && !/^[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)?$/.test(value.trim())) err(at, `skill:${value} : nom de skill attendu (nom ou plugin:nom)`);
        // parent: le numéro de la tâche mère (#12 compris), ou - ; après: un libellé, ou des numéros séparés par des virgules, ou -.
        if (key === 'parent') {
          const ref = taskRef(value);
          if (value.trim() !== '-' && !ref) err(at, `parent:${value} : numéro de task, ou -, attendu`);
          else if (ref && foreign(ref)) err(at, `parent:${value.trim()} : un autre projet que ${PREFIX ?? 'le projet (sans préfixe déclaré)'} : un lien ne va jamais d'un projet à l'autre`);
        }
        // - ne dit « aucun » que pour parent: et après: ; un responsable est un nom.
        if (key === 'resp' && value.trim() === '-') err(at, 'resp:- : un nom attendu (- ne vaut que pour parent: et après:)');
        if (key === 'après' && value.includes(',') && !/^\s*#?(?:[A-Z]{2,4}-)?[1-9]\d*(\s*,\s*#?(?:[A-Z]{2,4}-)?[1-9]\d*)*\s*$/.test(value)) {
          err(at, `après:${value} : numéros séparés par des virgules, ou -, attendus`);
        }
        if (key === 'après') {
          for (const v of value.split(',')) {
            const ref = taskRef(v);
            if (ref && foreign(ref)) err(at, `après:${v.trim()} : un autre projet que ${PREFIX ?? 'le projet (sans préfixe déclaré)'} : un lien ne va jamais d'un projet à l'autre`);
          }
        }
        if (key === 'feedback' && !/^\d+(,\d+)*$/.test(value.trim())) err(at, `feedback:${value} : numéros séparés par des virgules attendus`);
        // attend: des noms, chacun avec sa précision entre parenthèses, pas une consigne : le panneau en fait des personnes (RM-872).
        if (key === 'attend' && !inDone && attendPhrase(value)) err(at, `attend: un nom, ou plusieurs séparés par des virgules, sa précision entre parenthèses ; la consigne va dans la fiche (« ${value.trim().slice(0, 50)} »)`);
        // nom: le nom court choisi à la main (#235), 40 caractères au plus, ou - (aucun).
        if (key === 'nom' && value.trim().length > 40) err(at, `nom:${value.trim()} : 40 caractères au plus attendus`);
        // pj: les pièces jointes, des chemins de fichiers du projet séparés par des virgules (#204).
        if (key === 'pj') {
          const paths = value.split(',').map((v) => v.trim());
          if (paths.some((v) => v === '')) err(at, `pj:${value.trim()} : chemins séparés par des virgules attendus`);
          else for (const v of paths) if (!v.startsWith('/') && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) docs.push(['pj', v]);
        }
        // livrable: les sorties de la tâche, au format de pj: (#234) ; un livrable pas encore écrit n'est pas une faute.
        if (key === 'livrable' && value.split(',').some((v) => v.trim() === '')) err(at, `livrable:${value.trim()} : chemins séparés par des virgules attendus`);
        // livré: les versions publiées de la tâche, <version>@<AAAA-MM-JJ>[#<PR>] ou une date seule <AAAA-MM-JJ> (mission de projet, #509), séparées par des virgules (#480).
        if (key === 'livré' && !value.split(',').every((v) => /^(\d+\.\d+\.\d+@\d{4}-\d{2}-\d{2}(#\d+)?|\d{4}-\d{2}-\d{2})$/.test(v.trim()))) err(at, `livré:${value.trim()} : <version>@<AAAA-MM-JJ>[#<PR>] ou <AAAA-MM-JJ>, séparés par des virgules attendus`);
        if (key === 'id') {
          const ref = taskRef(value);
          if (!ref || value.trim().startsWith('#')) err(at, `id:${value} : nombre entier attendu (ou ${PREFIX ?? 'RM'}-815 avec le préfixe du projet)`);
          else if (foreign(ref)) err(at, `id:${value} : préfixe ${ref.prefix} différent de celui du projet (${PREFIX ?? 'aucun déclaré'})`);
          else if (ids.has(ref.num)) err(at, `id:${value} déjà porté par ${ids.get(ref.num)} : une ligne neuve prend id:${nextRef}`);
          else ids.set(ref.num, at);
        }
        if (key === 'verrou') {
          for (const lock of value.split(',').map((v) => v.trim())) {
            const lm = lock.match(/^([a-z0-9-]+)(?:\/[^@]*)?@(.+)$/);
            if (!lm) { err(at, `verrou:${lock} : forme <verrou>@AAAA-MM-JJ attendue`); continue; }
            if (!locks.has(lm[1])) err(at, `verrou « ${lm[1]} » inconnu du tableau « ### Verrous » de CLAUDE.md (${[...locks].join(', ') || 'aucun'})`);
            if (!isDate(lm[2])) err(at, `verrou:${lock} : date AAAA-MM-JJ attendue`);
          }
        }
        if (key === 'spec' || (key === 'fiche' && value.startsWith('docs/'))) docs.push([key, value]);
      }
      // Le dossier d'une ligne prise (branche:) ne vit que sur sa branche jusqu'à la fusion : exigé sur main
      // pour une ligne libre et pour toute ligne close (#92).
      if (inDone || !found.has('branche')) {
        for (const [key, value] of docs) {
          if (!existsSync(join(root, value.split('#')[0]))) err(at, `${key}:${value} : chemin absent`);
        }
      }
      if (!inDone && axeAt === 0) {
        open.push({
          at,
          axis: fields[0],
          id: found.has('id') ? taskRef(found.get('id'))?.num : undefined,
          parent: (() => { const v = found.get('parent') ?? ''; return taskRef(v)?.num ?? v.replace(/^#/, ''); })(),
          after: (found.get('après') ?? '').split(',').map((v) => taskRef(v)).filter((r) => r && !foreign(r)).map((r) => r.num),
        });
      }
      if (!found.has('id')) err(at, `champ id: absent : une ligne neuve prend id:${nextRef}, juste après l'axe`);
      if (inDone && !found.has('fait')) err(at, 'champ fait:AAAA-MM-JJ absent');
      if (!inDone && found.has('fait')) err(at, 'champ fait: dans ROADMAP.md : la ligne part dans ROADMAP-fait');
      if (!inDone && found.has('annulée')) err(at, 'champ annulée: dans ROADMAP.md : la ligne part dans ROADMAP-fait');
      // #634 : l'étiquette vérifié:/essai: se pose à la clôture, sur la ligne de ROADMAP-fait, jamais sur une ligne ouverte.
      if (!inDone && found.has('vérifié')) err(at, "champ vérifié: dans ROADMAP.md : l'étiquette se pose sur la ligne close de ROADMAP-fait (#634)");
      if (!inDone && found.has('essai')) err(at, "champ essai: dans ROADMAP.md : l'étiquette se pose sur la ligne close de ROADMAP-fait (#634)");
      if (inDone && found.has('vérifié') && !found.has('livré')) err(at, "vérifié: sans livré: : l'étiquette ne va qu'à une task publiée (#634)");
      if (inDone && found.has('vérifié') && !found.has('essai')) err(at, 'vérifié: sans essai: : écrire où regarder et quoi voir (#634)');
      if (inDone && found.has('essai') && !found.has('vérifié')) err(at, 'essai: sans vérifié: (#634)');
      if (!inDone && found.has('qui') && found.has('branche') && section !== 'En cours') {
        err(at, `ligne prise (qui: et branche:) hors de « En cours » (section « ${section} »)`);
      }
    }
  }
  // Une sous-tâche n'a pas d'axe à elle : elle prend celui de sa mère ouverte (#190), sauf sans code (RM-833).
  const openById = new Map();
  for (const row of open) if (row.id && !openById.has(row.id)) openById.set(row.id, row);
  // Les règles de structure que la skill tasks refuse à l'écriture (#125), refusées aussi à la main (#289) :
  // deux niveaux au plus, après: entre deux sœurs ou deux tâches sans parent, un parent ouvert.
  // Seules les lignes ouvertes se contrôlent : une ligne close garde son histoire.
  const doneIds = new Set([...read(DONE).matchAll(/[[|]\s*id:(?:[A-Z]{2,4}-)?(\d+)\s*[|\]]/g)].map((m) => m[1]));
  const parentOf = (row) => (row.parent === '-' ? '' : row.parent);
  for (const row of open) {
    const p = parentOf(row);
    const mother = openById.get(p);
    if (!axesLibres && mother && mother.axis !== row.axis) {
      err(row.at, `axe « ${row.axis} » différent de celui de son thème #${p} (« ${mother.axis} ») : une task rangée sous un thème prend l'axe de son thème`);
    }
    if (p && !mother) {
      if (doneIds.has(p)) err(row.at, `parent:${p} : #${p} est close ; rouvre-la d'abord, ou retire parent:`);
      else err(row.at, `parent:${p} : aucune task #${p}`);
    }
    if (mother && parentOf(mother)) err(row.at, `parent:${p} : #${p} est déjà une task du thème #${parentOf(mother)} ; deux niveaux au plus (thème › tasks)`);
    for (const n of row.after) {
      const pre = openById.get(n);
      if (pre && parentOf(pre) !== p) err(row.at, `après:${n} : #${n} n'a pas le même thème ; après: relie deux tasks d'un même thème, ou deux thèmes`);
    }
  }
});

// Le résumé de chaque task ouverte (#790) : dès que le dossier `fiches/` existe à côté de la roadmap, chaque ligne
// ouverte a sa fiche `fiches/<id>.md`, dont la section « ## Résumé » porte un texte ; la même règle que la skill
// tasks à l'écriture. Une ligne close garde sa fiche ou non : elle ne se contrôle pas.
check('Résumé de chaque task ouverte', (err) => {
  if (!existsSync(join(root, `${RM}fiches`))) return;
  for (const { line, n } of proseLines(read(OPEN))) {
    if (!/^\s*- \[ \] /.test(line)) continue;
    const id = line.match(/[[|]\s*id:(?:[A-Z]{2,4}-)?(\d+)\s*[|\]]/)?.[1];
    if (!id) continue;
    const file = `${RM}fiches/${id}.md`;
    const text = existsSync(join(root, file)) ? read(file) : '';
    const body = text.split(/^##\s+Résumé\s*$/im)[1]?.split(/^##\s/m)[0] ?? '';
    if (!body.trim()) err(`${OPEN}:${n}`, `#${id} n'a pas de résumé : écrire ${file}, section « ## Résumé », deux ou trois phrases simples (skill tasks, resume)`);
  }
});

// Le grain du projet (#566) : la section « Grain » du fichier de règles, une puce `- <réglage> : <valeur>` par
// réglage ; la même table que `GRAIN_REGLAGES` de audit.py (skill audit du plugin roadmap), qui la lit.
const GRAIN = new Map([
  ['niveau', ['regroupé', 'équilibré', 'découpé']],
  ["étape d'un sujet suivi", ['versée', 'fille']],
  ['regroupement', ['strict', 'large']],
  ['filles au plus', null],
  ['sessions', ['regroupées', 'une par tâche']],
]);
const FILLES_MIN = 2;
// Un mot sans casse, accents, apostrophe courbe, accents graves de code ni espaces en trop.
const plain = (s) => s.replace(/[`’]/g, (c) => (c === '’' ? "'" : '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();
function rulesFile() {
  try {
    const r = JSON.parse(read('.claude/roadmap.json')).regles;
    if (typeof r === 'string' && r.trim()) return r.trim().replace(/^\.\//, '');
  } catch {
    // Pas de réglage lisible : le fichier à côté de la roadmap.
  }
  return `${RM}ROADMAP-REGLES.md`;
}

check('Grain de ROADMAP-REGLES.md', (err) => {
  const file = rulesFile();
  if (!existsSync(join(root, file))) return;
  const known = new Map([...GRAIN].map(([k, v]) => [plain(k), { name: k, values: v }]));
  const seen = new Set();
  let inside = false;
  let at = 0;
  for (const { line, n } of proseLines(read(file))) {
    if (line.startsWith('## ')) {
      inside = plain(line.slice(3)) === 'grain';
      if (inside) at = n;
      continue;
    }
    if (!inside || !line.startsWith('- ')) continue;
    const sep = line.indexOf(':');
    const name = sep < 0 ? line.slice(2).trim() : line.slice(2, sep).trim();
    const value = sep < 0 ? '' : line.slice(sep + 1).trim().replace(/^`+|`+$/g, '').trim();
    const rule = sep < 0 ? undefined : known.get(plain(name));
    if (!rule) {
      err(`${file}:${n}`, `réglage inconnu « ${name} » (admis : ${[...GRAIN.keys()].join(', ')})`);
    } else if (seen.has(rule.name)) {
      err(`${file}:${n}`, `« ${rule.name} » écrit deux fois`);
    } else if (rule.values === null) {
      const m = value.match(/^(\d+)(?:\s+t[aâ]ches?)?$/i);
      if (!m || Number(m[1]) < FILLES_MIN) err(`${file}:${n}`, `« ${rule.name} : ${value} » : un nombre de ${FILLES_MIN} au moins attendu`);
      seen.add(rule.name);
    } else {
      if (!rule.values.some((v) => plain(v) === plain(value))) err(`${file}:${n}`, `« ${rule.name} : ${value} » : valeur hors liste (${rule.values.join(', ')})`);
      seen.add(rule.name);
    }
  }
  if (at && !seen.has('niveau')) err(`${file}:${at}`, `« niveau » absent (${GRAIN.get('niveau').join(', ')})`);
});

check('CLAUDE.md sous 150 lignes', (err) => {
  const lines = read('CLAUDE.md').replace(/\n$/, '').split('\n').length;
  if (lines > 150) err('CLAUDE.md', `${lines} lignes, plafond 150`);
});

// RM-879 : `claude_md` de .claude/roadmap.json, `{ "caracteres": 15000, "zones": "docs/regles/" }`, chaque clé facultative :
// le plafond du fichier que chaque session relit à chaque appel, et le dossier dont il cite chaque fichier de zone, qui
// sinon ne serait lu par personne. Sans déclaration, rien : un projet existant peut avoir un CLAUDE.md plus long.
check('CLAUDE.md court, chaque fichier de zone cité', (err) => {
  const config = '.claude/roadmap.json';
  let rule;
  try { rule = JSON.parse(read(config)).claude_md; } catch { return; }
  if (rule === undefined) return;
  const { caracteres, zones, ...rest } = Object(rule);
  if (rule === null || typeof rule !== 'object' || Object.keys(rest).length
    || (caracteres !== undefined && !(Number.isInteger(caracteres) && caracteres > 0))
    || (zones !== undefined && !(typeof zones === 'string' && zones.trim()))) {
    err(config, 'claude_md : { "caracteres": <entier>, "zones": "<dossier>" } attendu');
    return;
  }
  const text = read('CLAUDE.md');
  const size = [...text].length;
  if (caracteres && size > caracteres) err('CLAUDE.md', `${size} caractères, plafond ${caracteres} : déplacer le détail${zones ? ` dans ${zones}` : ''}`);
  if (!zones) return;
  const dir = zones.trim().replace(/^\.\//, '').replace(/\/*$/, '/');
  for (const file of tracked.filter((f) => f.startsWith(dir) && f.endsWith('.md'))) {
    if (!text.includes(file)) err(file, 'pas cité dans CLAUDE.md : aucune session ne le lirait');
  }
});

// F291, RM-872 : dès que `docs/decisions/` existe, une décision y a son fichier ; `docs/decisions.md` garde ses
// anciennes entrées. Une entrée datée après le plus vieux fichier du dossier est donc neuve.
check('docs/decisions.md ne reçoit plus d\'entrée', (err) => {
  const oldest = tracked.map((f) => /^docs\/decisions\/(\d{4}-\d{2}-\d{2})-[^/]+\.md$/.exec(f)?.[1]).filter(Boolean).sort()[0];
  if (!oldest || !existsSync(join(root, 'docs/decisions.md'))) return;
  for (const { line, n } of proseLines(read('docs/decisions.md'))) {
    const date = /^## (\d{4}-\d{2}-\d{2})\b/.exec(line)?.[1];
    if (date && date > oldest) err(`docs/decisions.md:${n}`, `entrée neuve : écrire docs/decisions/${date}-<numéro>.md, un fichier par décision`);
  }
});

// RM-913 : `docs/memoire.json` allume le contrôle des décisions et des règles, `memoire.py controle` de la skill audit du
// plugin roadmap : une neuve dit ce qu'elle remplace et qui l'a prise, et nomme celles du même sujet. `script` : son
// chemin dans ce dépôt ; sans lui, l'alerte dit de le lancer depuis le plugin.
if (existsSync(join(root, 'docs/memoire.json'))) {
  check('Une seule version de chaque règle', (err, warn) => {
    let script;
    try { script = JSON.parse(read('docs/memoire.json')).script; } catch { err('docs/memoire.json', 'JSON illisible'); return; }
    if (!script) { warn('docs/memoire.json', 'pas contrôlé ici : lancer memoire.py controle, skill audit du plugin roadmap'); return; }
    let out;
    try {
      out = execFileSync('python3', [join(root, script), 'controle', root, '--json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
    } catch (e) {
      out = e.stdout; // code 1 : des refus, écrits sur la sortie
      if (!out) { err(script, `contrôle pas lancé : ${String(e.stderr || e.message).trim().split('\n').pop()}`); return; }
    }
    let lu;
    try { lu = JSON.parse(out); } catch { err(script, `contrôle pas lancé : ${out.trim().split('\n')[0]}`); return; }
    for (const e of lu.erreurs) err(e.ou, e.quoi);
    for (const a of lu.alertes) warn(a.ou, a.quoi);
  });
}

// #646 : le moteur refuse un module de hooks de plus de 1 048 576 octets ; on s'arrête 50 Ko avant.
const MODULE_LIMIT = 1048576;
const MODULE_MARGIN = 50000;

// Sans dossier plugins/, le contrôle n'existe pas (un projet sans plugin n'a rien à y lire).
if (existsSync(join(root, 'plugins'))) {
  check('Modules de hooks sous la limite du moteur', (err) => {
    for (const plugin of readdirSync(join(root, 'plugins'), { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const dir = join(root, 'plugins', plugin.name, 'hooks');
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && /\.tsx?$/.test(e.name))) {
        const size = statSync(join(dir, f.name)).size;
        if (size > MODULE_LIMIT - MODULE_MARGIN) {
          err(`plugins/${plugin.name}/hooks/${f.name}`, `${size} octets, ${MODULE_LIMIT - size} de marge sur la limite du moteur (${MODULE_LIMIT}) : il en faut ${MODULE_MARGIN} au moins ; sortir du code vers un autre module de hooks`);
        }
      }
    }
  });
}

// F302, RM-872 : deux branches qui ajoutent le même nom se fusionnent sans conflit, et les tests du module restent
// verts. Le premier niveau d'un fichier seulement (colonne 0) ; la signature d'une surcharge, finie par « ; », ne compte pas.
if (existsSync(join(root, 'plugins'))) {
  check('Aucun nom déclaré deux fois dans un module de hooks', (err) => {
    const decl = /^(?:export\s+)?(?:default\s+)?(?:(?:async\s+)?function\s*\*?|const|let|class)\s+([\w$]+)/;
    for (const file of tracked.filter((f) => /^plugins\/[^/]+\/hooks\/.*\.tsx?$/.test(f)).sort()) {
      const seen = new Map();
      read(file).split('\n').forEach((line, i) => {
        const m = decl.exec(line);
        if (!m || (/\bfunction\b/.test(m[0]) && /;\s*$/.test(line) && !line.includes('{'))) return;
        if (seen.has(m[1])) err(`${file}:${i + 1}`, `« ${m[1]} » déjà déclaré ligne ${seen.get(m[1])} : en renommer ou en retirer un`);
        else seen.set(m[1], i + 1);
      });
    }
  });
}

// #794 : une skill dont la description dépasse 1024 caractères ne se charge pas ; release.py check la refusait seule,
// au moment de publier. Même lecture que release.py : la valeur d'une ligne, sans ses guillemets, caractères comptés un à un.
const DESCRIPTION_MAX = 1024;
// RM-872 : une alerte 40 caractères avant, comme release.py : le prochain ajout la ferait refuser.
const DESCRIPTION_MARGIN = 40;
function skillDescription(text) {
  if (!text.startsWith('---\n')) return null;
  const end = text.indexOf('\n---', 3);
  if (end < 0) return null;
  const line = text.slice(4, end).split('\n').find((l) => /^description\s*:/.test(l));
  if (!line) return null;
  const value = line.slice(line.indexOf(':') + 1).trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1).replace(/\\(["\\])/g, '$1');
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

if (existsSync(join(root, 'plugins'))) {
  check('Descriptions de skill sous la limite', (err, warn) => {
    for (const file of tracked.filter((f) => /^plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/.test(f)).sort()) {
      if (ignored(file) || !existsSync(join(root, file))) continue;
      const desc = skillDescription(read(file));
      if (desc === null) continue;
      const size = [...desc].length;
      if (size > DESCRIPTION_MAX) {
        err(file, `skill ${file.split('/')[3]} : description de ${size} caractères, la limite est ${DESCRIPTION_MAX} (la skill ne se chargerait pas) ; la raccourcir`);
      } else if (size > DESCRIPTION_MAX - DESCRIPTION_MARGIN) {
        warn(file, `skill ${file.split('/')[3]} : description de ${size} caractères sur ${DESCRIPTION_MAX} : la raccourcir avant le prochain ajout`);
      }
    }
  });
}

// F275, RM-856 : une marque de conflit restée dans un fichier, même committée, se refuse. Sept `<`, `>` ou `|` en tête
// de ligne, puis un blanc ou la fin ; `=======` seul passe : c'est aussi le soulignement d'un titre Markdown.
check('Aucune marque de conflit git', (err) => {
  const runs = ['<', '>', '|'].map((c) => c.repeat(7));
  for (const file of tracked) {
    if (!statSync(join(root, file)).isFile()) continue;
    const bytes = readFileSync(join(root, file));
    // En octets d'abord : presque aucun fichier n'a à être décodé. Un octet nul en tête : binaire, comme pour git.
    if (!runs.some((r) => bytes.includes(r)) || bytes.subarray(0, 8000).includes(0)) continue;
    bytes.toString('utf8').split('\n').forEach((line, i) => {
      if (/^(<{7}|>{7}|\|{7})(\s|$)/.test(line)) err(`${file}:${i + 1}`, "marque de conflit git : finir la fusion (ou décaler d'une espace un exemple voulu)");
    });
  }
});

check('Aucun fichier secret suivi', (err) => {
  const patterns = SECRET_FILES.map((g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`));
  for (const file of tracked) {
    const base = posix.basename(file);
    if (base === '.env.example') continue;
    if (patterns.some((p) => p.test(base))) err(file, 'fichier secret suivi par git : le retirer (git rm --cached) et l\'ajouter à .gitignore');
  }
});

let total = 0;
for (const { title, errors, warnings } of results) {
  total += errors.length;
  console.log(`${errors.length ? '✗' : '✓'} ${title}${errors.length ? ` : ${errors.length} erreur${errors.length > 1 ? 's' : ''}` : ''}`);
  for (const e of errors) console.log(`    ${e}`);
  for (const w of warnings) console.log(`    alerte : ${w}`);
}
console.log(total ? `\n${total} erreur${total > 1 ? 's' : ''}.` : '\nTout est en ordre.');
process.exit(total ? 1 : 0);
