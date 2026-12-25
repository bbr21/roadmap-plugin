// La zone de la frise (RM-847, lot D) : posée sur le dessin entier, elle écrit les étiquettes au pied des cases, et à
// leur place, au survol, le jour et ses tasks. Rien ne part vers le panneau tant qu'on survole ou qu'on glisse : un
// seul message, au relâcher, avec le choix.
//
// L'écouteur s'inscrit une seule fois par instance et lit les props les plus récentes (voir bar-hit.tsx).
import type { ClientModule } from 'claude-code'

import { caseAt } from './frise'
import { PX } from './tokens'

export type FriseHitProps = {
  /** Le bord droit de chaque case et la largeur de chaque colonne, en parts (`friseSvg`). */
  cuts: number[]
  parts: number[]
  /** L'étiquette au pied de chaque case. */
  labels: string[]
  /** Ce que dit chaque case au survol : le jour, puis ses tasks. */
  says: [string, string][]
  /** Le nom et le compte de chaque case, pour une suite de jours qu'on glisse. */
  names: string[]
  counts: number[]
  chosen: [number, number] | null
  /** Les encres : le texte, le texte discret, le retard. */
  ink: { text: string; text2: string; late: string }
}

type Ref = { props: FriseHitProps; from?: number; hover?: number }
// L'état tient le même `Ref` toute la vie de l'instance : l'écouteur, inscrit une fois, y lit toujours les props du
// dernier dessin. Seule l'enveloppe change, pour demander un dessin.
type State = { ref: Ref }

// Le signal « prêt », une fois par chargement du cadre (voir press-hit.tsx).
let readySent = false

const FriseHit: ClientModule<FriseHitProps, State> = (props, surface) => {
  if (!readySent) {
    readySent = true
    surface.post({ ready: 'frise-hit' })
  }
  const ref: Ref = surface.state?.ref ?? { props }
  ref.props = props
  if (surface.state === undefined) {
    surface.setState({ ref })
    surface.onPointer(event => {
      if (surface.columns <= 0) return
      // Un glisser sorti du cadre reste tenu ; un survol sorti rend les étiquettes.
      if (event.type === 'leave') {
        if (ref.from !== undefined || ref.hover === undefined) return
        delete ref.hover
        return surface.setState({ ref })
      }
      const at = caseAt(ref.props.cuts, Math.max(0, (event.fine?.x ?? event.x + 0.5) / surface.columns))
      const left = event.button === undefined || event.button === 'left'
      if (event.type === 'down' && left) ref.from = at
      if (event.type === 'up' && left) {
        // Un premier clic dont l'appui n'est pas arrivé (press-hit.tsx) choisit sa case au relâchement.
        const from = ref.from ?? at
        delete ref.from
        surface.post({ when: [Math.min(from, at), Math.max(from, at)] })
        ref.hover = at
        return surface.setState({ ref })
      }
      if (ref.hover === at) return
      ref.hover = at
      surface.setState({ ref })
    })
  }
  const { Box, Text } = surface.elements
  const { ink } = props
  const { hover, from } = ref
  if (hover !== undefined) {
    const lo = Math.min(from ?? hover, hover)
    const hi = Math.max(from ?? hover, hover)
    const tasks = props.counts.slice(lo, hi + 1).reduce((a, b) => a + b, 0)
    const first = props.names[lo] ?? ''
    const [day, rest] = lo === hi ? (props.says[lo] ?? ['', '']) : [`${first.charAt(0).toUpperCase()}${first.slice(1)} → ${props.names[hi] ?? ''}`, `${tasks} task${tasks > 1 ? 's' : ''}`]
    return (
      // La marge des tas, à gauche : juste après un clic, c'est ce texte qu'on lit sur la case (RM-864).
      <Box width="100%" height="100%" flexDirection="column" justifyContent="flex-end" paddingLeft={1}>
        <Text size="caption" wrap="truncate-end" color={ink.text2}>
          <Text weight="semibold" color={ink.text}>{day}</Text>
          {rest === '' ? '' : `  ${rest}`}
        </Text>
      </Box>
    )
  }
  const { chosen } = props
  // Aujourd'hui et les cases choisies en gras.
  const strong = (i: number) => i === 1 || (chosen !== null && i >= chosen[0] && i <= chosen[1])
  const label = (i: number) => (
    <Text size="caption" tabular wrap="truncate-end" color={strong(i) ? ink.text : ink.text2} weight={strong(i) ? 'semibold' : undefined}>
      {props.labels[i] ?? ''}
    </Text>
  )
  // Au pied d'un tas, à une cellule du bord. Une Box intérieure : une marge sur la colonne décalerait les jours (RM-864).
  const pile = (i: number) => (
    <Box flexDirection="row" paddingLeft={1} minWidth={0}>
      {i === 0 && (props.counts[0] ?? 0) > 0 ? (
        // Le point rouge est une Box ronde, de 6 px : la zone n'a pas de `Svg`. Sa case en fait 12 : 6 px le séparent de
        // son texte, sans `gap`, qui s'y ajoutait (11 px relevés dans l'app, RM-867).
        <Box width={12 / PX.cell} flexShrink={0} flexDirection="column" justifyContent="center">
          <Box borderStyle="round" borderColor={ink.late} backgroundColor={ink.late} paddingX={0} paddingY={0} width="50%" height={0.3} />
        </Box>
      ) : null}
      {label(i)}
    </Box>
  )
  return (
    <Box width="100%" height="100%" flexDirection="column" justifyContent="flex-end">
      <Box flexDirection="row" width="100%">
        {props.parts.map((part, slot) => {
          // Douze colonnes : le retard, un creux, les huit jours, un creux, plus tard.
          const cell = slot === 0 ? 0 : slot >= 2 && slot <= 9 ? slot - 1 : slot === 11 ? 9 : undefined
          return (
            <Box key={`c${slot}`} flexDirection="row" width={0} flexGrow={part} flexShrink={0} minWidth={0} justifyContent={cell === 0 || cell === 9 ? 'flex-start' : 'center'}>
              {cell === undefined ? null : cell === 0 || cell === 9 ? pile(cell) : label(cell)}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

export default FriseHit
