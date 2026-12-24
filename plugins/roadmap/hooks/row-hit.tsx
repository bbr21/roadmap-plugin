// La zone muette d'un texte de la liste (RM-867, lot H) : l'app peint un gris arrondi sur tout bouton survolé, carte
// comprise ; posée au-dessus du bouton d'un numéro ou d'un titre, cette région prend la souris à sa place, et le texte
// seul passe au bleu. Elle ne dessine rien.
//
// Il y en a deux par ligne, et l'app démonte toutes les zones d'un plugin au-delà de 400 messages en une seconde : à la
// différence de `press-hit.tsx`, elle ne poste rien à son montage et ne pose pas d'état (`setState` redemande un dessin).
import type { ClientModule } from 'claude-code'

export type RowHitProps = {
  /** Le geste, tel que le module de hooks le connaît (`pick:267`, `ROADMAP.md:7`). */
  id: string
}

type Ref = { props: RowHitProps; down: boolean }
// Par instance, hors de son état : la même `surface` revient à chaque appel.
const refs = new WeakMap<object, Ref>()

const RowHit: ClientModule<RowHitProps> = (props, surface) => {
  const known = refs.get(surface)
  if (known) known.props = props
  else {
    const ref: Ref = { props, down: false }
    refs.set(surface, ref)
    // Le clic part à l'appui, ou au relâchement si l'appui n'est pas arrivé ; jamais les deux (voir press-hit.tsx).
    surface.onPointer(event => {
      if (event.button !== undefined && event.button !== 'left') return
      if (event.type === 'down') {
        ref.down = true
        surface.post({ press: ref.props.id })
      } else if (event.type === 'up') {
        if (!ref.down) surface.post({ press: ref.props.id })
        ref.down = false
      }
    })
  }
  const { Box } = surface.elements
  return <Box width="100%" height="100%" />
}

export default RowHit
