import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Color,
  type Mesh,
  MathUtils,
  type PerspectiveCamera,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
  Vector4,
} from 'three'
import { fitToStage } from './stage'

/**
 * Every screenshot in the page's strips, drawn as a card in the 3D scene.
 *
 * The strip keeps its layout and does everything it did — it plays with the
 * page's scroll, opens the lightbox, is read by screen readers — but each frame marked
 * `data-shot3d` is drawn here instead: a card on the camera ray through the
 * frame, at the frame's size, its screenshot taken straight from the page's
 * already-decoded <img> (no second download). Cards turn toward the middle of
 * the screen as they travel across it, like a cover flow, tip with the page
 * as it scrolls, and lift toward the viewer under the pointer or keyboard
 * focus. Each is clipped to its strip, so a card scrolled out of the strip is
 * cut off where the page would cut it.
 *
 * A frame's flat picture is hidden only once its card has drawn
 * (`data-in-3d`), so nothing is ever blank; if the scene fails the attribute
 * goes and the picture is back.
 */

/** Distance from the camera, in front of every layer's content. */
const DISTANCE = 3.5
/** Largest turn, in radians, at the screen's left and right edges. */
const TURN = 0.42

export function ScreenCards() {
  const [frames, setFrames] = useState<HTMLElement[]>([])

  useEffect(() => {
    setFrames([...document.querySelectorAll<HTMLElement>('[data-shot3d]')])
    return () => {
      for (const el of document.querySelectorAll<HTMLElement>('[data-in-3d]')) {
        el.removeAttribute('data-in-3d')
      }
    }
  }, [])

  return (
    <>
      {frames.map((frame, i) => (
        <Card key={i} frame={frame} />
      ))}
    </>
  )
}

function Card({ frame }: { frame: HTMLElement }) {
  const mesh = useRef<Mesh>(null)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const [texture, setTexture] = useState<Texture | null>(null)
  const target = useMemo(() => new Vector3(), [])
  const forward = useMemo(() => new Vector3(), [])
  const lift = useRef(0)
  /** 1 when this card's strip is playing another screen: it recedes and dims. */
  const back = useRef(0)
  const item = useMemo(() => frame.closest<HTMLElement>('li'), [frame])

  const img = useMemo(
    () => frame.querySelector<HTMLImageElement>('img:not([role="presentation"])'),
    [frame],
  )
  const scroller = useMemo(
    () => frame.closest<HTMLElement>('.gallery-scroller, [data-clip]'),
    [frame],
  )
  const phone = useMemo(() => !!frame.closest('[data-phone]'), [frame])

  // The page's own screenshot, by the source the browser chose for it (already
  // in its cache), loaded again whenever the browser swaps the source.
  useEffect(() => {
    if (!img) return
    let current: Texture | null = null
    let alive = true
    const loader = new TextureLoader()
    const take = () => {
      const src = img.currentSrc || img.src
      if (!img.complete || !img.naturalWidth || !src) return
      loader.load(src, (t) => {
        if (!alive) return t.dispose()
        current?.dispose()
        current = t
        t.colorSpace = SRGBColorSpace
        t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
        setTexture(t)
      })
    }
    take()
    img.addEventListener('load', take)
    return () => {
      alive = false
      img.removeEventListener('load', take)
      current?.dispose()
      frame.removeAttribute('data-in-3d')
    }
  }, [img, gl, frame])

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uMap: { value: null },
          uSize: { value: [1, 1] },
          uRadius: { value: 12 },
          uImage: { value: new Vector4(0, 0, 1, 1) },
          uImageRadius: { value: 8 },
          uClip: { value: new Vector4(0, 0, 1e5, 1e5) },
          uFrame: { value: new Color('#111522') },
          uBorder: { value: new Color('#2a3146') },
          uGlow: { value: new Color('#4d7cfe') },
          uLift: { value: 0 },
          uDim: { value: 0 },
        },
        // Blended only at the rounded edge, which is drawn at partial coverage.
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
          uniform vec2 uSize;
          uniform float uRadius;
          uniform vec4 uImage;
          uniform float uImageRadius;
          uniform vec4 uClip;
          uniform vec3 uFrame;
          uniform vec3 uBorder;
          uniform vec3 uGlow;
          uniform float uLift;
          uniform float uDim;
          varying vec2 vUv;

          float box(vec2 p, vec2 half_, float r) {
            vec2 q = abs(p) - half_ + r;
            return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
          }

          void main() {
            // Cut to the strip, in drawing-buffer pixels.
            vec2 f = gl_FragCoord.xy;
            if (f.x < uClip.x || f.x > uClip.z || f.y < uClip.y || f.y > uClip.w) discard;

            vec2 p = vUv * uSize;
            float d = box(p - uSize * 0.5, uSize * 0.5, uRadius);
            // How many of the card's CSS px one screen pixel covers here: turned
            // away, a card is squeezed, and a fixed-width line would break up.
            float aa = max(fwidth(d), 0.001);
            float edge = 1.0 - smoothstep(-aa, aa, d);
            if (edge <= 0.0) discard;

            // Frame: dark glass, a rim that warms to the accent when lifted, and a
            // faint sheen down from the top edge. The rim is never thinner than
            // one and a half screen pixels, so it stays a line at any angle.
            vec3 colour = uFrame + vec3(0.03) * smoothstep(0.0, 1.0, vUv.y);
            float width = max(1.6, aa * 1.5);
            float rim = smoothstep(-width - aa, -width + aa, d);
            colour = mix(colour, mix(uBorder, uGlow, uLift), rim);

            // The screenshot, in its own rounded rectangle inside the frame, with a
            // soft pixel at its edge rather than a hard step.
            vec2 lo = uImage.xy * uSize;
            vec2 hi = uImage.zw * uSize;
            float di = box(p - (lo + hi) * 0.5, (hi - lo) * 0.5, uImageRadius);
            float inside = 1.0 - smoothstep(-aa, aa, di);
            // Sampled on every pixel, never inside a branch: a branch splits the
            // 2 × 2 pixel blocks the GPU picks a mip level from, and along the
            // screenshot's top edge that picked the wrong one and drew a dashed line.
            vec2 iuv = clamp((p - lo) / (hi - lo), 0.0, 1.0);
            colour = mix(colour, texture2D(uMap, iuv).rgb, inside);
            gl_FragColor = vec4(colour * (1.0 - 0.55 * uDim), edge);
          }
        `,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => {
    material.uniforms.uMap.value = texture
  }, [texture, material])

  useFrame((state) => {
    const m = mesh.current
    if (!m) return
    if (!texture || !img || document.documentElement.dataset.sceneOff !== undefined) {
      m.visible = false
      return
    }
    const camera = state.camera as PerspectiveCamera
    const fit = fitToStage(frame, camera, size, DISTANCE, target)
    const box = frame.getBoundingClientRect()
    const clip = scroller?.getBoundingClientRect()
    if (!fit.visible || (clip && (box.right < clip.left || box.left > clip.right))) {
      m.visible = false
      return
    }
    m.visible = true

    // The screen the strip's scroll has put forward lifts toward the viewer, as
    // does one under the pointer or focus; while a strip plays, the rest recede.
    const active = !!item?.hasAttribute('data-active')
    const playing = !!scroller?.hasAttribute('data-playing')
    const hot = active || frame.matches(':hover') || frame.contains(document.activeElement)
    lift.current = MathUtils.lerp(lift.current, hot ? 1 : 0, 0.12)
    back.current = MathUtils.lerp(back.current, playing && !hot ? 1 : 0, 0.12)
    const screenX = ((box.left + box.width / 2) / size.width) * 2 - 1
    // Along the line of sight through the frame, so a card grows or shrinks in
    // place rather than sliding sideways.
    forward.copy(target).sub(camera.position).normalize()
    // A tall card lifts less, so it never grows over the caption under it: the
    // growth stays near 10 px a side whatever the card's size.
    const reach = 0.3 * Math.min(1, 240 / box.height)
    m.position.copy(target).addScaledVector(forward, -reach * lift.current + 0.6 * back.current)
    m.quaternion.copy(camera.quaternion)
    m.rotateY(-MathUtils.clamp(screenX, -1.2, 1.2) * TURN * (1 - lift.current * 0.7))
    // Entering from below the card is tipped back; leaving at the top, forward.
    m.rotateX(MathUtils.clamp(fit.screenY, -1, 1) * -0.35 * (1 - lift.current))
    m.scale.set(fit.width, fit.height, 1)

    // Uniforms in the frame's own CSS pixels, so radii match the page.
    const u = material.uniforms
    u.uSize.value = [box.width, box.height]
    u.uRadius.value = phone ? 22 : 12
    u.uImageRadius.value = phone ? 17 : 0
    u.uLift.value = lift.current
    u.uDim.value = back.current
    const content = containedRect(img)
    const image = u.uImage.value as Vector4
    image.set(
      (content.left - box.left) / box.width,
      1 - (content.bottom - box.top) / box.height,
      (content.right - box.left) / box.width,
      1 - (content.top - box.top) / box.height,
    )
    const dpr = gl.getPixelRatio()
    const c = u.uClip.value as Vector4
    if (clip) {
      // A little margin, so a lifted card is not cut where it grows past its slot.
      const M = 28
      c.set(
        (clip.left - M) * dpr,
        (size.height - clip.bottom - M) * dpr,
        (clip.right + M) * dpr,
        (size.height - clip.top + M) * dpr,
      )
    }

    if (!frame.hasAttribute('data-in-3d')) frame.setAttribute('data-in-3d', '')
  })

  return (
    <mesh ref={mesh} material={material} visible={false} renderOrder={10}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}

/** Where an `object-fit: contain` image actually draws inside its box. */
function containedRect(img: HTMLImageElement) {
  const r = img.getBoundingClientRect()
  const ratio = img.naturalWidth / img.naturalHeight
  let [w, h] = [r.width, r.height]
  if (w / h > ratio) w = h * ratio
  else h = w / ratio
  const left = r.left + (r.width - w) / 2
  const top = r.top + (r.height - h) / 2
  return { left, top, right: left + w, bottom: top + h }
}
