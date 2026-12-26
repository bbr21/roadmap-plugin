// Les briques du panneau (RM-868) : la ligne, le cadre, la tête, le lien et la bande d'alerte, écrits une fois. Le panneau les dessine avec
// les éléments de l'app, `design/` avec les siens en HTML : d'où les seuls imports d'`icons` et `tokens` (et des types),
// et un kit reçu plutôt que pris au moteur. L'ordre des propriétés et des enfants est celui de l'arbre dessiné.

import type { EngineInterface, RenderElement } from 'claude-code'

import { FAMILY_MARK_PX, chevronIcon, familyChevronIcon, rowMark, ruleIcon, sectionRuleIcon, type Palette } from './icons'
import { CLEAR, SIZE, SPACE } from './tokens'

type Elements = ReturnType<EngineInterface['ui']['resolve']>

export type BrickKit = {
  /** Les éléments du kit : ceux de l'app dans le panneau, ceux de design/src/kit.tsx dans le design system. */
  el: Pick<Elements, 'Box' | 'Text' | 'Button'> & { Svg?: Extract<Elements, { Svg: unknown }>['Svg'] }
  palette: Palette
  /** La largeur d'un trait, en px (`fullWidth(bodyColumns)`). */
  wide: number
  /** Des zones de clic existent (`Client` et `Svg`). */
  graphic: boolean
  /** La zone de clic ; `said` la nomme pour les lecteurs d'écran du design system, le panneau l'ignore. */
  hit: (id: string, onPress: () => void, rows?: number, said?: { label: string; open?: boolean }) => RenderElement | null
}

/**
 * Les coins d'une Box à fond quand le panneau suit la couleur de l'app : un masque les peindrait d'une couleur qu'il ne
 * connaît pas ; un filet rond qui ne se voit pas arrondit le fond, dont il faut alors dire les deux marges, sinon l'app en
 * met une d'office (#352, RM-863 : la bande vide autour de Cloud | Local). Une marge voulue s'écrit après.
 */
export const roundEdge = (follows: boolean) => (follows ? ({ borderStyle: 'round', borderColor: CLEAR, paddingX: 0, paddingY: 0 } as const) : {})

/** Le trait d'une rangée ; rien au terminal. */
export const ruleOf = (Svg: BrickKit['el']['Svg'], palette: Palette, wide: number, key?: string): RenderElement | null =>
  Svg ? <Svg {...(key !== undefined ? { key } : {})} source={ruleIcon(palette.border, wide)} alt="séparateur" height={1} /> : null

/** Une cale : un Svg de 1 px de large et de la hauteur voulue ; sans `alt`, il ne se dessinerait pas. */
export const strutOf = (Svg: BrickKit['el']['Svg'], px: number): RenderElement | null =>
  Svg ? <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="${px}"/>`} alt="espace" width={1} height={px} /> : null

/** La bande d'alerte sous un réglage allumé qui ouvre quelque chose (RM-844) : elle prévient, sans geste ni clic. */
export const alertOf = ({ Box, Text, Svg }: Pick<BrickKit['el'], 'Box' | 'Text' | 'Svg'>, palette: Palette, o: { id: string; title: string; text: string }) => (
  <Box key={`alert:${o.id}`} paddingX={SPACE.indent}>
    <Box {...(Svg ? roundEdge(true) : {})} flexDirection="column" flexGrow={1} minWidth={0} paddingX={SPACE.indent} paddingY="sm" backgroundColor={palette.blockTint}>
      <Text size="footnote" weight="semibold" color={palette.blockOn} wrap="wrap">{o.title}</Text>
      <Text size="footnote" wrap="wrap">{o.text}</Text>
    </Box>
  </Box>
)

export type RowOptions = {
  /** Sans le filet rond. */
  plain?: boolean
  /** `false` : sans écart entre les cellules. */
  gap?: false
  /** La marge : celle d'une cellule, `sm`, ou aucune. */
  pad?: 'cell' | 'sm' | 'none'
  nest?: boolean
  grow?: boolean
  shrink?: boolean
  cut?: boolean
  /** La ligne où l'on est : surlignée, sans survol. */
  here?: boolean
  hover?: boolean
}

export function bricksOf(kit: BrickKit) {
  const { el, palette, wide, graphic, hit } = kit
  const { Box, Text, Button, Svg } = el
  const edge = Svg ? roundEdge(true) : {}
  const hovered = { backgroundColor: palette.hover }

  const rowBox = (o: RowOptions = {}) => ({
    ...(o.plain ? {} : edge),
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    ...(o.gap === false ? {} : { gap: SPACE.row }),
    ...(o.pad === 'none' ? {} : { paddingX: o.pad === 'sm' ? ('sm' as const) : SPACE.indent }),
    ...(o.nest ? { paddingLeft: SPACE.nest } : {}),
    ...(o.grow ? { flexGrow: 1 } : {}),
    ...(o.grow || o.shrink ? { flexShrink: 1 } : {}),
    ...(o.grow || o.shrink || o.cut ? { minWidth: 0 } : {}),
    ...(o.here ? { backgroundColor: palette.hover } : o.hover ? { hover: hovered } : {}),
  })

  // Un cadre à filet pose toujours ses marges, `0` compris (#352).
  const cardBox = (kind: 'card' | 'note' | 'frame' | 'block' | 'ask' | 'theme', o: { tone?: string; grow?: boolean } = {}) => {
    const line = { borderStyle: 'round' as const, borderColor: o.tone ?? palette.border }
    const column = { flexDirection: 'column' as const }
    const fill = { flexGrow: 1, flexShrink: 1, minWidth: 0 }
    const flush = { paddingX: 0, paddingY: 0 }
    switch (kind) {
      case 'card':
      case 'note':
        return { ...column, gap: SPACE.tight, paddingX: SPACE.indent, paddingY: kind === 'card' ? ('xs' as const) : ('sm' as const), ...fill, ...line }
      case 'frame':
        return { ...column, ...fill, ...flush, ...line }
      case 'block':
        return { ...column, ...line, ...flush }
      case 'ask':
        return { ...column, gap: SPACE.block, padding: 'sm' as const, ...(o.grow ? { flexGrow: 1 } : {}), ...line }
      case 'theme':
        return { flexDirection: 'row' as const, gap: SPACE.row, ...line, paddingX: SPACE.indent, paddingY: SPACE.tight, hover: hovered }
    }
  }

  const rule = (key?: string) => ruleOf(Svg, palette, wide, key)
  const strut = (px: number) => strutOf(Svg, px)
  const alert = (o: { id: string; title: string; text: string }) => alertOf(el, palette, o)

  // La tête de repli au terminal, et partout sans zone de clic : un bouton de l'app.
  const headButton = (id: string, name: string, summary: string, closed: boolean, onPress: () => void) => (
    <Button key={`card:${id}`} plain onPress={onPress}>
      <Text>{closed ? '▸ ' : '▾ '}</Text>
      <Text weight="semibold">{name}</Text>
      {summary !== '' && <Text dimColor>{` · ${summary}`}</Text>}
    </Button>
  )
  const headSummary = (summary: string) => (
    <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" justifyContent="flex-end">
      {summary !== '' && <Text size="caption" color={palette.text3} wrap="truncate-end">{summary}</Text>}
    </Box>
  )

  /** La tête d'une carte : chevron, titre, résumé à droite. */
  const cardHead = (o: { id: string; name: string; summary: string; closed: boolean; before?: RenderElement | false | null; after?: RenderElement | false | null; onPress: () => void }) =>
    graphic && Svg ? (
      <Box key={`hit:card:${o.id}`} {...rowBox({ pad: 'none', hover: true })}>
        {strut(SIZE.strut.row)}
        <Svg source={chevronIcon(palette.text2, !o.closed, SIZE.icon.sm)} alt={o.closed ? 'replié' : 'déplié'} width={SIZE.icon.sm} height={SIZE.icon.sm} />
        {o.before}
        <Text size="footnote" weight="semibold" color={palette.text2}>{o.name}</Text>
        {o.after}
        {headSummary(o.summary)}
        {hit(`card:${o.id}`, o.onPress, undefined, { label: o.name, open: !o.closed })}
      </Box>
    ) : (
      headButton(o.id, o.name, o.summary, o.closed, o.onPress)
    )

  /** La tête d'un cadre, au chevron de 24 px. */
  const frameHead = (o: { id: string; name: string; summary: string; closed: boolean; onPress: () => void }) =>
    graphic && Svg ? (
      <Box key={`hit:card:${o.id}`} {...rowBox({ gap: false, pad: 'sm', cut: true, hover: true })}>
        <Svg source={familyChevronIcon(palette.text2, !o.closed)} alt={o.closed ? 'replié' : 'déplié'} width={FAMILY_MARK_PX} height={24} />
        <Text size="footnote" weight="semibold" color={palette.text2}>{o.name}</Text>
        {headSummary(o.summary)}
        {hit(`card:${o.id}`, o.onPress, undefined, { label: o.name, open: !o.closed })}
      </Box>
    ) : (
      headButton(o.id, o.name, o.summary, o.closed, o.onPress)
    )

  /** La tête d'une section de la fiche (RM-398), celle des sections de la liste : son nom, son compte, son trait. */
  const sectionHead = (o: { id: string; name: string; count: string; lead?: string }) => {
    const lead = o.lead ?? ''
    return (
      <Box key={`section:${o.id}`} flexDirection="column" paddingX={SPACE.indent}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap={SPACE.row}>
          <Text size="heading" weight="semibold">{o.name}</Text>
          <Text size="footnote" tabular color={palette.text2} wrap="truncate-end">
            {lead !== '' && <Text size="footnote" color={palette.liveOn}>{lead}</Text>}
            {lead !== '' && o.count !== '' ? ` · ${o.count}` : o.count}
          </Text>
        </Box>
        {strut(SIZE.headGap)}
        {Svg && <Svg source={sectionRuleIcon(palette.text, palette.border, wide)} alt="trait" height={2} />}
      </Box>
    )
  }

  /**
   * La tête d'une section de la liste : la marque, puis le nom et son trait en colonne. `title` dessine le nom, `right`
   * la droite, `over` ce qui se pose par-dessus (zone de clic, crayon, « Tout choisir »), dans l'ordre.
   */
  const bandHead = (o: { id: string; at: string; mark: string; name: string; title: RenderElement; right: RenderElement; accent: string; over?: (RenderElement | false | null | undefined)[] }) => (
    <Box key={`band:${o.id}`} flexDirection="column" paddingX={SPACE.indent} paddingTop="md" paddingBottom="xs">
      <Box key={`hit:bande:${o.at}`} flexDirection="row" alignItems="flex-start" gap={SPACE.row}>
        {Svg && <Svg source={o.mark} alt={`Section ${o.name}`} width={16} height={24} />}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Box flexDirection="row" alignItems="center" flexShrink={1} minWidth={0}>
              {o.title}
            </Box>
            {o.right}
          </Box>
          {/* L'air sous le nom (#266, retour de Bertrand) : les jambages et le bas du carré ne touchent plus le trait. */}
          {Svg && <Svg source={sectionRuleIcon(o.accent, palette.border, wide, SIZE.headGap)} alt="trait" height={SIZE.headGap + 2} />}
        </Box>
        {...(o.over ?? [])}
      </Box>
    </Box>
  )

  /** Le petit titre gris. */
  const smallHead = (key: string, text: string) => (
    <Box key={`sub:${key}`} flexDirection="row" paddingX={SPACE.indent} paddingTop="sm">
      <Text size="caption" weight="semibold" color={palette.text2}>{text}</Text>
    </Box>
  )

  /**
   * Un mot cliquable à la taille de son texte (#173) : sur le bureau, le texte et sa zone d'une ligne, le bouton de
   * l'app y étant natif, avec sa marge. `alone` : la clé du bouton quand elle n'est pas `id` ; `cut` : coupé par « … » ;
   * `open` : le mot replie ou déplie, dit aux lecteurs d'écran.
   */
  const link = (o: { id: string; label: string; onPress: () => void; tone?: string; size?: 'footnote' | 'caption'; box?: string; alone?: string; cut?: boolean; open?: boolean }) =>
    graphic ? (
      <Box key={o.box ?? `hit:${o.id}`} {...edge} {...(o.cut ? { flexShrink: 1, minWidth: 0 } : {})} hover={hovered}>
        <Text {...(o.size ? { size: o.size } : {})} color={o.tone ?? palette.text2} {...(o.cut ? { wrap: 'truncate-end' as const } : {})}>{o.label}</Text>
        {hit(o.id, o.onPress, 1, { label: o.label, ...(o.open !== undefined ? { open: o.open } : {}) })}
      </Box>
    ) : (
      <Button key={o.alone ?? o.id} plain {...(o.cut ? {} : { dimColor: true })} label={o.label} onPress={o.onPress} />
    )

  /** Un repli : son mot et sa flèche. `keep` : une fois ouvert, il garde son mot au lieu de « Replier ». */
  const foldLink = (o: { id: string; label: string; open: boolean; keep?: boolean; onPress: () => void }) => {
    const word = o.open && !o.keep ? 'Replier' : o.label
    return graphic && Svg ? (
      <Box key={`hit:${o.id}`} {...rowBox({ pad: 'none', hover: true })}>
        <Text size="footnote" color={palette.text2}>{word}</Text>
        <Svg source={rowMark(chevronIcon(palette.text2, true, SIZE.icon.sm, o.open), SIZE.icon.sm, SIZE.strut.row)} alt={o.open ? 'déplié' : 'replié'} width={SIZE.icon.sm} height={SIZE.strut.row} />
        {hit(o.id, o.onPress, 1, { label: word, open: o.open })}
      </Box>
    ) : (
      <Button key={o.id} plain dimColor label={word} onPress={o.onPress} />
    )
  }

  /** « Voir les N autres », en retrait ; `at` : l'`id` passé par `keyPart`, pour la clé du bouton. */
  const moreLink = (o: { id: string; at: string; label: string; onPress: () => void; back?: boolean }) => (
    <Box key={`${o.back ? 'back' : 'more'}-row:${o.id}`} flexDirection="row" paddingX={SPACE.indent} paddingLeft={SPACE.nest}>
      <Button key={`${o.back ? 'back' : 'more'}:${o.at}`} plain dimColor label={o.label} onPress={o.onPress} />
    </Box>
  )

  return { rowBox, cardBox, rule, strut, alert, cardHead, frameHead, sectionHead, bandHead, smallHead, link, foldLink, moreLink }
}

export type Bricks = ReturnType<typeof bricksOf>
