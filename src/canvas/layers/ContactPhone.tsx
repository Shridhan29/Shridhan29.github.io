import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, type Group, MathUtils, SRGBColorSpace } from 'three'
import type { Layer } from '../layers'
import { PALETTE } from '../palette'
import { Glow } from '../shared/Glow'
import { roundedScreen } from '../shared/roundedScreen'
import { useStagedFrame } from '../useStagedFrame'
import { profile } from '@/data/profile'

/**
 * Contact — a phone writing to you. A current handset (19.5:9, slim even
 * bezels, rounded display, a camera hole) standing beside the contact details
 * on desktop, with a mail app's compose screen open: the address filled in,
 * and the subject typing itself out as the section scrolls into view, then
 * the Send button lighting once it is written. The subject is the Contact
 * heading and the body is the form's own placeholder, so every word on it is
 * already on the page. The screen is a canvas redrawn only when a letter is
 * added.
 */

const DISTANCE = 6
const SCREEN_W = 0.62
const SCREEN_H = SCREEN_W * (19.5 / 9)
const BEZEL = 0.026
const BODY: [number, number, number] = [SCREEN_W + 2 * BEZEL, SCREEN_H + 2 * BEZEL, 0.05]
const RADIUS = 0.075

/** Canvas pixels per screen unit. */
const PX = 900
const SUBJECT = 'Building something that has to work in the field?'
const BODY_TEXT = 'What are you building?'

function family() {
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'system-ui'
  )
}

/** Words wrapped to `width`, as lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** The compose screen with `typed` letters of the subject written and Send lit by `ready`. */
function drawCompose(canvas: HTMLCanvasElement, typed: number, ready: number, caret: boolean) {
  const ctx = canvas.getContext('2d')!
  const { width: w, height: h } = canvas
  const f = family()
  const pad = 54

  ctx.fillStyle = '#0b0e17'
  ctx.fillRect(0, 0, w, h)

  // Status bar room, then the app bar: Cancel, title, Send.
  let y = 150
  ctx.font = `500 30px ${f}`
  ctx.fillStyle = '#8ab4ff'
  ctx.textAlign = 'left'
  ctx.fillText('Cancel', pad, y)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#e8eaf0'
  ctx.font = `700 32px ${f}`
  ctx.fillText('New message', w / 2, y)

  // Send: a pill that fills with the accent once the subject is written.
  const sw = 120
  const sh = 56
  const sx = w - pad - sw
  const sy = y - 40
  ctx.beginPath()
  ctx.roundRect(sx, sy, sw, sh, sh / 2)
  ctx.fillStyle = `rgba(77, 124, 254, ${0.15 + 0.85 * ready})`
  ctx.fill()
  ctx.fillStyle = ready > 0.5 ? '#ffffff' : '#8b93a7'
  ctx.font = `700 28px ${f}`
  ctx.fillText('Send', sx + sw / 2, sy + sh / 2 + 10)

  // Fields, each on a rule.
  const field = (label: string, value: string, top: number, colour = '#e8eaf0') => {
    ctx.textAlign = 'left'
    ctx.font = `500 28px ${f}`
    ctx.fillStyle = '#8b93a7'
    ctx.fillText(label, pad, top)
    const lw = ctx.measureText(label).width + 16
    ctx.font = `600 28px ${f}`
    ctx.fillStyle = colour
    const lines = wrap(ctx, value, w - pad * 2 - lw)
    lines.forEach((l, i) => ctx.fillText(l, pad + lw, top + i * 40))
    const bottom = top + (lines.length - 1) * 40 + 30
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.fillRect(pad, bottom, w - pad * 2, 2)
    return { bottom, lines }
  }

  y = 270
  y = field('To:', profile.email, y).bottom + 62
  const subject = SUBJECT.slice(0, typed)
  const s = field('Subject:', subject || ' ', y)
  if (caret && typed < SUBJECT.length) {
    // The caret sits after the last letter typed.
    ctx.font = `600 28px ${f}`
    const last = s.lines.at(-1) ?? ''
    const lw = ctx.measureText('Subject:').width + 16
    const x = pad + lw + ctx.measureText(last).width + 4
    const top = y + (s.lines.length - 1) * 40 - 26
    ctx.fillStyle = '#4d7cfe'
    ctx.fillRect(x, top, 3, 34)
  }
  y = s.bottom + 72

  // Body: the form's placeholder.
  ctx.font = `500 30px ${f}`
  ctx.fillStyle = '#5b6274'
  ctx.fillText(BODY_TEXT, pad, y)

  // Keyboard hint at the foot: a soft panel of key rows.
  const kb = h * 0.68
  ctx.fillStyle = '#121725'
  ctx.fillRect(0, kb, w, h - kb)
  const rows = [10, 9, 7]
  rows.forEach((n, r) => {
    const kw = (w - pad) / 10 - 8
    const start = (w - n * (kw + 8)) / 2
    for (let i = 0; i < n; i++) {
      ctx.beginPath()
      ctx.roundRect(start + i * (kw + 8), kb + 40 + r * 98, kw, 80, 12)
      ctx.fillStyle = '#1d2333'
      ctx.fill()
    }
  })
  ctx.beginPath()
  ctx.roundRect(w * 0.25, kb + 40 + 3 * 98, w * 0.5, 80, 12)
  ctx.fillStyle = '#1d2333'
  ctx.fill()
  // Home indicator.
  ctx.fillStyle = 'rgba(232, 234, 240, 0.55)'
  ctx.beginPath()
  ctx.roundRect(w / 2 - 90, h - 34, 180, 9, 5)
  ctx.fill()
}

export function ContactPhone({ layer, index }: { layer: Layer; index: number }) {
  const group = useRef<Group>(null)
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = Math.round(SCREEN_W * PX)
    c.height = Math.round(SCREEN_H * PX)
    return c
  }, [])
  const texture = useMemo(() => {
    drawCompose(canvas, 0, 0, true)
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [canvas])
  const screen = useMemo(() => roundedScreen(SCREEN_W, SCREEN_H, RADIUS - BEZEL), [])
  const drawn = useRef({ typed: -1, ready: -1, caret: true })

  useEffect(() => () => texture.dispose(), [texture])
  // Redraw once the site's font has loaded, in case the first drawing used a fallback.
  useEffect(() => {
    let live = true
    void document.fonts.ready.then(() => {
      if (live) drawn.current = { ...drawn.current, typed: -1 }
    })
    return () => {
      live = false
    }
  }, [])
  useEffect(() => () => screen.dispose(), [screen])

  useStagedFrame('contact', index, group, DISTANCE, (fit, state) => {
    const g = group.current!
    const t = state.clock.elapsedTime
    g.scale.setScalar((fit.height * 0.9) / BODY[1])
    g.rotateY(0.3 + fit.travel * -0.22 + Math.sin(t * 0.35) * 0.04)
    g.rotateX(fit.travel * -0.08)

    // The subject types out over the first part of the section's scroll, then Send lights.
    // Done by the time the phone is a little below the middle of the screen, which
    // the page's last scroll position always reaches.
    const progress = MathUtils.clamp((fit.travel + 0.85) / 0.75, 0, 1)
    const typed = Math.round(progress * SUBJECT.length)
    const ready = typed >= SUBJECT.length ? 1 : 0
    const caret = Math.floor(t * 2) % 2 === 0
    const d = drawn.current
    if (typed !== d.typed || ready !== d.ready || (typed < SUBJECT.length && caret !== d.caret)) {
      drawCompose(canvas, typed, ready, caret)
      texture.needsUpdate = true
      drawn.current = { typed, ready, caret }
    }
  })

  return (
    <group ref={group} visible={false} userData={{ layer: layer.id }}>
      <RoundedBox args={BODY} radius={RADIUS} smoothness={6}>
        {/* Satin black, so its edges catch the light softly rather than flare. */}
        <meshPhysicalMaterial
          color={PALETTE.ink}
          metalness={0}
          roughness={0.5}
          clearcoat={0.15}
          clearcoatRoughness={0.4}
          envMapIntensity={0.35}
        />
      </RoundedBox>
      <mesh geometry={screen} position={[0, 0, BODY[2] / 2 + 0.002]}>
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Camera hole, top centre. */}
      <mesh position={[0, SCREEN_H / 2 - 0.05, BODY[2] / 2 + 0.003]}>
        <circleGeometry args={[0.016, 24]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      <Glow color={PALETTE.accent} width={BODY[0] * 2.6} height={BODY[1] * 1.6} />
    </group>
  )
}
