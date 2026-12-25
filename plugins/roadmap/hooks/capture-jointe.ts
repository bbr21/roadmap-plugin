// Une capture jointe à une task depuis sa fiche (RM-411, lot D) : lire l'image que la personne colle dans la conversation, lui
// donner un nom et une place dans le projet. Pur, sauf la lecture passée en argument ; l'écriture est dans `socle.tsx`.

/** Ce que l'app dit d'une pièce collée (`e.attachments` de `prompt.submit`). */
export type Pasted = { type: string; id?: string }
/** Un morceau de son contenu (`$.prompt.media`). */
type Slice = { base64?: string; next?: number }
/** `base64` : un morceau par ligne, chacun a son propre remplissage (`=`) et ne se recolle pas bout à bout. */
export type CaptureBytes = { base64: string; mediaType: string }

/** L'attente cesse d'elle-même : une image collée bien plus tard n'est pas pour cette task. */
export const CAPTURE_WAIT_MS = 10 * 60_000
/** Au plus dix images par message, et seize morceaux de 4 Mo par image. */
const MAX_IMAGES = 10
const MAX_SLICES = 16

const EXTENSIONS: Readonly<Record<string, string>> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

/** « 2026-12-25-capture-03h05.png » : la fiche en montre « Capture 03h05 » et la date ; rien pour un type qu'elle ne sait pas montrer. */
export function captureName(at: number, rank: number, mediaType: string): string | undefined {
  const ext = Object.prototype.hasOwnProperty.call(EXTENSIONS, mediaType) ? EXTENSIONS[mediaType] : undefined
  if (ext === undefined) return undefined
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-capture-${two(d.getHours())}h${two(d.getMinutes())}${rank > 0 ? `-${rank + 1}` : ''}.${ext}`
}

/** Sa place dans le projet, à côté des autres retours de la task ; un numéro qui n'en est pas un ne fait pas de chemin. */
export function captureRel(id: string | undefined, name: string): string | undefined {
  return id !== undefined && /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(id) ? `docs/retours/${id}/${name}` : undefined
}

/** Les images que l'app écrit sur le disque et cite dans le message (« [Image: source: … ] ») : seulement dans son dossier temporaire. */
export function pastedPaths(text: string): string[] {
  return [...text.matchAll(/\[Image: source: ([^\]\n]+)\]/g)]
    .map(m => m[1]!.trim())
    .filter(p => /^(?:\/private)?\/tmp\/claude[^/]*\/(?:[^/]+\/)*images\/[^/]+\.(?:png|jpe?g|webp|gif)$/i.test(p) && !p.split('/').includes('..'))
    .slice(0, MAX_IMAGES)
}

/**
 * Le type d'une image, lu dans ses premiers octets (en base64) : un nom ou un type annoncé ne prouve rien, et l'image part au
 * commit de sa ligne. Autre chose qu'un PNG, un JPEG, un GIF ou un WebP : rien (relecture de sécurité du lot D).
 */
export function pictureType(base64: string): string | undefined {
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png'
  if (base64.startsWith('/9j/')) return 'image/jpeg'
  if (/^R0lGODdh|^R0lGODlh/.test(base64)) return 'image/gif'
  return /^UklGR.{6}XRUJQ/.test(base64) ? 'image/webp' : undefined
}

/**
 * Le moteur n'écrit que du texte (`$.fs.write`) : `python3 -I -c` décode l'image reçue sur son entrée standard, un morceau par ligne,
 * et crée le fichier ; `x` refuse un nom déjà pris, lien compris.
 */
export const WRITE_PICTURE = "import base64,sys\ndata=b''.join(base64.b64decode(x,validate=True) for x in sys.stdin.read().split())\nwith open(sys.argv[1],'xb') as f: f.write(data)"

/** Les images d'un message, entières ; une image refusée ou illisible ne compte pas. */
export async function readPasted(list: readonly Pasted[] | undefined, media: (o: { id: string; offset?: number }) => Promise<Slice | undefined>): Promise<CaptureBytes[]> {
  const out: CaptureBytes[] = []
  for (const a of (list ?? []).filter(x => x.type === 'image' && x.id !== undefined).slice(0, MAX_IMAGES)) {
    const parts: string[] = []
    let offset: number | undefined
    let whole = false
    for (let i = 0; i < MAX_SLICES && !whole; i++) {
      const got = await media({ id: a.id!, ...(offset !== undefined ? { offset } : {}) }).catch(() => undefined)
      if (typeof got?.base64 !== 'string' || got.base64 === '') break
      parts.push(got.base64)
      offset = got.next
      whole = offset === undefined
    }
    const mediaType = pictureType(parts[0] ?? '')
    if (whole && mediaType !== undefined) out.push({ base64: parts.join('\n'), mediaType })
  }
  return out
}
