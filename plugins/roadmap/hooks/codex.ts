// La méthode chez Codex (RM-911) : le texte court de Claude, `sessionPrefsShortText`, jamais réécrit ni recopié ; seuls
// les mots qui nomment un outil ou un geste propre à Claude se traduisent. Lu par `scripts/methode.mjs`, hors du panneau.

import { sessionPrefsShortText, type Design, type SessionPrefs, type Travail } from './parse'

/** Codex coupe en son milieu une sortie de hook de plus de 10 000 octets (mesuré sur 0.180.0) ; la marge est pour la suite. */
export const CODEX_MAX_BYTES = 9_000

/** Ce que dit Claude, ce que lit Codex. Une phrase introuvable passe telle quelle ; `tests/methode-codex.test.ts` la dit. */
export const CODEX_WORDS: readonly (readonly [claude: string, codex: string])[] = [
  ['(plugin roadmap), en bref après une compaction : chaque règle tient sa forme entière, que la skill reglages-session redonne à la demande.', '(plugin roadmap), les mêmes que chez Claude, en bref : les skills `roadmap:…` portent le détail.'],
  ['par AskUserQuestion, jamais en texte libre,', "par `request_user_input_async` (en texte si tu ne l'as pas),"],
  [", jamais dans l'aperçu (#756)", ' (#756)'],
  ['(ouvrir un volet, un fichier)', '(ouvrir une page, un fichier)'],
  ['comptes rendus, récaps et boîte de fin compris', 'comptes rendus et récaps compris'],
  ["un seul formulaire d'une à quatre questions", "un seul envoi d'une à quatre questions"],
  ["un fait annoncé par l'appel vocal (`VoiceCallRecord`)", 'un fait annoncé par un appel vocal ou un autre agent'],
  // BBR, 2027-01-02 : Codex prend une task, la mène et la relit ; il ne fusionne pas.
  ["jusqu'à la publication ; ne demande ni de fusionner ni de publier", "jusqu'à « prête » ; ne fusionne et ne publie jamais, la livraison s'en charge"],
  [' Une task prête part par « Départ seul ».', ''],
  [', archiver hors de la règle de clôture de Maestro', ''],
  ['les permissions de Claude', 'les permissions de Claude ou de Codex'],
  ['se fusionne et se publie sans nouveau oui : la trace du sien, le formulaire de sa session ou le texte de sa PR, suffit', "n'attend pas de nouveau oui : écris dans ta PR où il a été donné"],
  ['tient sa liste (`update_plan`), trois', 'tient sa liste dans ton outil de plan, si tu en as un : trois'],
  ['(connecteur, API, volet navigateur)', '(connecteur, API, navigateur)'],
  ['(skill `tasks`, puis la carte) ; Lancer une idée garde le clic de', '(skill `roadmap:tasks`) ; la lancer attend le oui de'],
  [' sur Start.', '.'],
]

/** Ce qu'il faut pour prendre une task : le dossier de la roadmap, les scripts publiés de Maestro, l'identifiant du fil. */
export type CodexTake = { depot: string; scripts: string; session?: string }

const quoted = (s: string): string => (/^[\w./@%+=:,-]+$/.test(s) ? s : `'${s.split("'").join("'\\''")}'`)

/** Claude l'apprend du panneau et de son brief ; Codex n'a ni l'un ni l'autre. */
function takeLine(take: CodexTake, travail: Travail): string {
  const base = `python3 ${quoted(`${take.scripts}/prendre_cloud.py`)} ${quoted(take.depot)} <N>`
  const head = `- **Prendre ou reprendre une task** : qui la tient et ce qui existe déjà : \`${base} --etat\``
  if (travail === 'projet') return `${head} ; sa ligne se change par la skill \`roadmap:tasks\`. Lis sa ligne, sa fiche et ses documents avant d'agir, sans redemander ce qui y est écrit.`
  return `${head} ; la prendre, sa ligne avec : \`${base} <branche> --mac${take.session ? ` --session ${quoted(take.session)}` : ''}\`. Lis sa ligne, sa fiche, sa branche et le dernier commentaire de sa PR avant d'agir, sans redemander ce qui y est écrit.`
}

/** La méthode, telle que la reçoit une session Codex. */
export function codexMethodText(o: { prefs: SessionPrefs; error?: string; project?: string; design?: Design; roadmap?: boolean; travail?: Travail; take?: CodexTake }): string {
  const { roadmap = false, travail = 'code' } = o
  // Le panneau relit les formes de cette ligne ; il n'y a pas de panneau chez Codex (RM-910).
  let text = sessionPrefsShortText(o.prefs, o.error, o.project, o.design, roadmap, false, travail)
    .split('\n')
    .filter(l => !l.startsWith('- **Pour les outils de Roadmap**'))
    .join('\n')
  for (const [from, to] of CODEX_WORDS) text = text.split(from).join(to)
  return roadmap && o.take ? `${text}\n${takeLine(o.take, travail)}` : text
}
