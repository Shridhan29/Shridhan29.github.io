import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  type Group,
  MathUtils,
  type Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
  Vector4,
} from 'three'
import { fitToStage } from './stage'
import { ROWS } from '@/data/reel'

/**
 * The wall that opens Work, in 3D: every screenshot of the four projects as a
 * panel on a wall standing in space, seen at an angle, drawn into the reel's
 * frame (`[data-stage="reel"]`). As the reel's pinned scroll plays, the wall
 * swings from leaning back to facing the viewer and its rows slide past each
 * other in opposite directions, with a slow drift of their own. Panels are
 * cut to the frame, so it still reads as a window onto the wall.
 *
 * Mounted only once the frame comes near the viewport, so nothing downloads
 * before Work. The flat wall in the page is hidden once this has drawn
 * (`data-in-3d` on the frame).
 */

const DISTANCE = 4.5
/** Panel height, and the gap between panels and rows, in wall units. */
const ROW_H = 1
const GAP = 0.14
const ASPECT = { phone: 420 / 747, web: 800 / 414 }

export function ReelWall() {
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = document.querySelector<HTMLElement>('[data-stage="reel"]')
    setFrame(el)
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: '100% 0px',
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      el.removeAttribute('data-in-3d')
    }
  }, [])

  if (!frame || !near) return null
  return (
    <Suspense fallback={null}>
      <Wall frame={frame} />
    </Suspense>
  )
}

function Wall({ frame }: { frame: HTMLElement }) {
  const group = useRef<Group>(null)
  const rows = useRef<(Group | null)[]>([])
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const target = useMemo(() => new Vector3(), [])
  const clip = useMemo(() => new Vector4(), [])
  const track = useMemo(() => frame.closest<HTMLElement>('.pin-track'), [frame])

  const tiles = ROWS.flat()
  const urls = [...new Set(tiles.map((t) => t.src))]
  const textures = useTexture(urls, (loaded) => {
    for (const t of Array.isArray(loaded) ? loaded : [loaded]) {
      t.colorSpace = SRGBColorSpace
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    }
  }) as Texture[]

  // One material per screenshot, all sharing the frame's clip rectangle.
  const materials = useMemo(
    () =>
      urls.map((url, i) => {
        const phone = tiles.find((t) => t.src === url)?.phone
        return new ShaderMaterial({
          uniforms: {
            uMap: { value: textures[i] },
            uClip: { value: clip },
            uAspect: { value: phone ? ASPECT.phone : ASPECT.web },
          },
          transparent: true,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D uMap;
            uniform vec4 uClip;
            uniform float uAspect;
            varying vec2 vUv;
            void main() {
              vec2 f = gl_FragCoord.xy;
              if (f.x < uClip.x || f.x > uClip.z || f.y < uClip.y || f.y > uClip.w) discard;
              // Rounded corners, 6% of the height.
              vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
              vec2 q = abs(p) - vec2(uAspect, 1.0) * 0.5 + 0.06;
              float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06;
              // Soft by one screen pixel, so the far panels' corners do not step.
              float aa = max(fwidth(d), 1e-4);
              float edge = 1.0 - smoothstep(-aa, aa, d);
              if (edge <= 0.0) discard;
              gl_FragColor = vec4(texture2D(uMap, vUv).rgb, edge);
            }
          `,
        })
      }),
    [textures, clip],
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])

  // Each row laid out once, twice over, so it can slide and wrap without a seam.
  const layout = useMemo(
    () =>
      ROWS.map((row) => {
        let x = 0
        const items = [...row, ...row].map((t) => {
          const w = ROW_H * (t.phone ? ASPECT.phone : ASPECT.web)
          const item = { material: materials[urls.indexOf(t.src)], x: x + w / 2, w }
          x += w + GAP
          return item
        })
        return { items, length: x / 2 }
      }),
    [materials],
  )

  useFrame((state) => {
    const g = group.current
    if (!g) return
    const camera = state.camera as PerspectiveCamera
    const fit = fitToStage(frame, camera, size, DISTANCE, target)
    g.visible = fit.visible && document.documentElement.dataset.sceneOff === undefined
    if (!g.visible) return

    // Progress through the reel's pinned scroll, 0 to 1.
    let progress = 0.5
    if (track) {
      const r = track.getBoundingClientRect()
      const run = r.height - window.innerHeight
      if (run > 0) progress = MathUtils.clamp(-r.top / run, 0, 1)
    }

    g.position.copy(target)
    g.quaternion.copy(camera.quaternion)
    // Leaning back at the start, nearly square to the viewer by the end.
    g.rotateX(MathUtils.lerp(-0.62, -0.18, progress))
    g.rotateZ(-0.14)
    g.rotateY(MathUtils.lerp(0.22, -0.08, progress))
    // Three rows of panels fill the frame's height with room to spare.
    g.scale.setScalar((fit.height / (ROWS.length * (ROW_H + GAP) - GAP)) * 1.15)

    const drift = state.clock.elapsedTime * 0.08 + progress * 3
    rows.current.forEach((row, r) => {
      if (!row) return
      const { length } = layout[r]
      const shift = MathUtils.euclideanModulo(drift * (r % 2 ? -1 : 1) + r * 0.7, length)
      row.position.x = -shift - length / 2
    })

    const box = frame.getBoundingClientRect()
    const dpr = gl.getPixelRatio()
    clip.set(
      box.left * dpr,
      (size.height - box.bottom) * dpr,
      box.right * dpr,
      (size.height - box.top) * dpr,
    )
    if (!frame.hasAttribute('data-in-3d')) frame.setAttribute('data-in-3d', '')
  })

  const middle = (ROWS.length - 1) / 2
  return (
    <group ref={group} visible={false}>
      {layout.map((row, r) => (
        <group
          key={r}
          ref={(g) => {
            rows.current[r] = g
          }}
          position={[0, (middle - r) * (ROW_H + GAP), 0]}
        >
          {row.items.map((item, i) => (
            <Panel key={i} x={item.x} w={item.w} material={item.material} />
          ))}
        </group>
      ))}
    </group>
  )
}

function Panel({ x, w, material }: { x: number; w: number; material: ShaderMaterial }) {
  const ref = useRef<Mesh>(null)
  return (
    <mesh ref={ref} position={[x, 0, 0]} material={material}>
      <planeGeometry args={[w, ROW_H]} />
    </mesh>
  )
}
