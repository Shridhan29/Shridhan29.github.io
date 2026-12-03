import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  CanvasTexture,
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  MathUtils,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three'
import type { Layer } from '../layers'
import { PALETTE } from '../palette'
import { useStagedFrame } from '../useStagedFrame'
import { skills } from '@/data/skills'

/**
 * The toolkit as a globe of skills, drawn into the stage beside the Toolkit
 * chapter on desktop. Every skill is a chip on a slowly turning sphere; the
 * groups lie in bands from the top down, and as the chapter is read the globe
 * turns each group to the front and lights it, in step with the group
 * shown in the page beside it.
 *
 * The words are the page's own: the chips are drawn once into a canvas atlas
 * with the site's font, so this adds one texture and one draw call however many
 * skills there are. Chips always face the camera, so every label stays
 * readable as the globe turns. The real list stays in the page for assistive
 * tech and search; this is decorative.
 */

const DISTANCE = 6
const RADIUS = 1.5
/** One chip's slot in the label atlas, in px. */
const SLOT_W = 340
const SLOT_H = 76
/** Chip size in world units before the stage scale: one atlas slot. */
const CHIP_W = 0.7
const CHIP_H = CHIP_W * (SLOT_H / SLOT_W)

type Chip = { label: string; group: number; position: [number, number, number] }

/**
 * Skills placed on a Fibonacci sphere in reading order, so each group fills a
 * band of latitude: top of the globe first, the last group at the bottom.
 */
function layout(): Chip[] {
  const all = skills.flatMap((g, group) => g.items.map((label) => ({ label, group })))
  const n = all.length
  const golden = Math.PI * (3 - Math.sqrt(5))
  return all.map((chip, i) => {
    const y = 1 - ((i + 0.5) / n) * 2
    const r = Math.sqrt(1 - y * y)
    const a = i * golden
    return { ...chip, position: [Math.cos(a) * r * RADIUS, y * RADIUS, Math.sin(a) * r * RADIUS] }
  })
}

/**
 * The turn that brings each group to the front: a yaw that swings the group's
 * mean direction round to face the camera (+z), then a tilt that lifts or
 * lowers it to the middle of the globe.
 */
function groupFacings(chips: Chip[]) {
  return skills.map((_, g) => {
    let [x, y, z] = [0, 0, 0]
    for (const c of chips) {
      if (c.group !== g) continue
      x += c.position[0]
      y += c.position[1]
      z += c.position[2]
    }
    return { yaw: Math.atan2(-x, z), tilt: Math.atan2(y, Math.hypot(x, z)) }
  })
}

/** `to` moved by the shortest way round from `from`. */
function nearestAngle(from: number, to: number) {
  return from + MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}

/** Every chip label drawn once into one canvas. */
function atlas(chips: Chip[]) {
  const cols = 3
  const rows = Math.ceil(chips.length / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * SLOT_W
  canvas.height = rows * SLOT_H
  const ctx = canvas.getContext('2d')!
  const rects = chips.map((_, i) => {
    const x = (i % cols) * SLOT_W
    const y = Math.floor(i / cols) * SLOT_H
    // UV rectangle of the slot: offset and size, origin bottom left.
    return [
      x / canvas.width,
      1 - (y + SLOT_H) / canvas.height,
      SLOT_W / canvas.width,
      SLOT_H / canvas.height,
    ]
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace

  /** Draws every chip; run again once the site's font has loaded. */
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display')
    ctx.font = `600 30px ${font || 'system-ui, sans-serif'}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    chips.forEach((chip, i) => drawChip(chip, i))
    texture.needsUpdate = true
  }
  const drawChip = (chip: Chip, i: number) => {
    const x = (i % cols) * SLOT_W
    const y = Math.floor(i / cols) * SLOT_H
    const w = Math.min(SLOT_W - 8, ctx.measureText(chip.label).width + 44)
    const h = SLOT_H - 12
    const left = x + (SLOT_W - w) / 2
    const top = y + 6
    ctx.beginPath()
    ctx.roundRect(left, top, w, h, h / 2)
    // Black fill, white rim and text: the red channel is a mask the shader colours.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.9)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(chip.label, x + SLOT_W / 2, y + SLOT_H / 2 + 1, SLOT_W - 40)
  }
  draw()
  return { texture, rects, draw }
}

/** One colour per group, from the scene's accents. */
const GROUP_COLOURS = ['#4d7cfe', '#5ee0a0', '#8ab4ff', '#ff8a3d', '#e8eaf0', '#67e8f9', '#c4a7ff']

export function Toolkit({ layer, index }: { layer: Layer; index: number }) {
  const group = useRef<Group>(null)
  const globe = useRef<Group>(null)
  const mesh = useRef<InstancedMesh>(null)
  const gl = useThree((s) => s.gl)
  const chips = useMemo(layout, [])
  const facings = useMemo(() => groupFacings(chips), [chips])
  const { texture, rects, draw } = useMemo(() => atlas(chips), [chips])
  // Drawn at once with whatever font is ready; again when the site's font is.
  useEffect(() => {
    let live = true
    void document.fonts.ready.then(() => live && draw())
    return () => {
      live = false
    }
  }, [draw])
  /** Eased 0..1 per chip: how lit it is. */
  const lit = useMemo(() => new Float32Array(chips.length), [chips])

  const geometry = useMemo(() => {
    const g = new PlaneGeometry(CHIP_W, CHIP_H)
    g.setAttribute('aRect', new InstancedBufferAttribute(new Float32Array(rects.flat()), 4))
    const tints = new Float32Array(chips.length * 3)
    chips.forEach((c, i) =>
      new Color(GROUP_COLOURS[c.group % GROUP_COLOURS.length]).toArray(tints, i * 3),
    )
    g.setAttribute('aTint', new InstancedBufferAttribute(tints, 3))
    g.setAttribute('aLit', new InstancedBufferAttribute(lit, 1))
    return g
  }, [rects, chips, lit])

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uBase: { value: new Color(PALETTE.mist) },
          uFill: { value: new Color(PALETTE.ink) },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aRect;
          attribute vec3 aTint;
          attribute float aLit;
          varying vec2 vUv;
          varying vec3 vTint;
          varying float vLit;
          varying float vFront;
          void main() {
            // Billboard: the chip's centre goes through the globe's transform,
            // its corners stay square to the camera.
            vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec4 origin = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float scale = length(modelViewMatrix[0].xyz) * (0.8 + aLit * 0.55);
            centre.xy += position.xy * scale;
            gl_Position = projectionMatrix * centre;
            vUv = aRect.xy + uv * aRect.zw;
            vTint = aTint;
            vLit = aLit;
            // 1 on the near side of the globe, 0 on the far side.
            vFront = clamp((centre.z - origin.z) / (length(modelViewMatrix[0].xyz) * ${RADIUS.toFixed(2)}) * 0.5 + 0.5, 0.0, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uBase;
          uniform vec3 uFill;
          varying vec2 vUv;
          varying vec3 vTint;
          varying float vLit;
          varying float vFront;
          void main() {
            vec4 t = texture2D(uMap, vUv);
            // The text and rim take the group colour when lit; the fill stays dark.
            vec3 ink = mix(uBase * 0.8, mix(vec3(1.0), vTint, 0.3), vLit);
            vec3 colour = mix(uFill, ink, t.r);
            float alpha = t.a * mix(0.18, 1.0, vFront) * mix(0.55, 1.0, vLit);
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(colour, alpha);
            #include <colorspace_fragment>
          }
        `,
      }),
    [texture],
  )

  useEffect(() => {
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  }, [texture, gl])
  useEffect(() => () => texture.dispose(), [texture])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  // Instance matrices: positions on the globe, set once.
  useEffect(() => {
    const m = mesh.current
    if (!m) return
    const dummy = new Object3D()
    chips.forEach((c, i) => {
      dummy.position.set(...c.position)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [chips])

  const turn = useRef({ yaw: 0, tilt: 0 })

  useStagedFrame('toolkit', index, group, DISTANCE, (fit, state) => {
    const g = group.current!
    g.scale.setScalar((Math.min(fit.width, fit.height) * 0.86) / (RADIUS * 2 + CHIP_W))

    // The group being read, from the same split of the chapter as the page uses.
    const progress = (fit.travel + 1) / 2
    const active = Math.min(skills.length - 1, Math.floor(progress * skills.length))

    // Turn the active group to the front, easing there; a slow sway keeps it alive.
    const face = facings[active]
    const t = turn.current
    t.yaw += (nearestAngle(t.yaw, face.yaw) - t.yaw) * 0.06
    t.tilt += (face.tilt - t.tilt) * 0.06
    const sway = Math.sin(state.clock.elapsedTime * 0.35) * 0.18
    globe.current!.rotation.set(t.tilt, t.yaw + sway, 0)

    const attr = geometry.getAttribute('aLit') as InstancedBufferAttribute
    chips.forEach((c, i) => {
      lit[i] = MathUtils.lerp(lit[i], c.group === active ? 1 : 0, 0.12)
    })
    attr.needsUpdate = true
  })

  return (
    <group ref={group} visible={false} userData={{ layer: layer.id }}>
      <group ref={globe}>
        <instancedMesh ref={mesh} args={[geometry, material, chips.length]} frustumCulled={false} />
        {/* A faint wire globe, so the chips read as lying on a sphere. */}
        <mesh>
          <icosahedronGeometry args={[RADIUS * 0.96, 2]} />
          <meshBasicMaterial color={layer.color} wireframe transparent opacity={0.06} />
        </mesh>
      </group>
    </group>
  )
}
