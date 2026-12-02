import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  Object3D,
  RingGeometry,
  ShaderMaterial,
} from 'three'
import type { Layer } from '../layers'
import { PALETTE } from '../palette'
import { Glow } from '../shared/Glow'
import { useStagedFrame } from '../useStagedFrame'

/**
 * Contact — a beacon. A slim black-glass mast on a plinth, its tip lit in the
 * accent, sending rings of signal out across a floor grid: the last thing on
 * the page is a message going out. Drawn into the empty space under the
 * contact details on desktop. The rings are one instanced mesh with a shader
 * that fades each by its age, so the whole piece is a handful of draw calls.
 */

const DISTANCE = 6
const RINGS = 5
/** Seconds for one ring to cross the floor. */
const PERIOD = 4.2
const REACH = 1.9

export function Beacon({ layer, index }: { layer: Layer; index: number }) {
  const group = useRef<Group>(null)
  const rings = useRef<InstancedMesh>(null)
  const tip = useRef<Group>(null)

  const ages = useMemo(() => new Float32Array(RINGS), [])
  const geometry = useMemo(() => {
    const g = new RingGeometry(0.96, 1, 96, 1)
    g.setAttribute('aAge', new InstancedBufferAttribute(ages, 1))
    return g
  }, [ages])
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uColor: { value: new Color(PALETTE.accent) } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aAge;
          varying float vAge;
          void main() {
            vAge = aAge;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vAge;
          void main() {
            // Bright as it leaves the mast, gone by the edge of the floor.
            float a = smoothstep(0.0, 0.08, vAge) * pow(1.0 - vAge, 1.6) * 0.9;
            gl_FragColor = vec4(uColor * a, a);
          }
        `,
      }),
    [],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const dummy = useMemo(() => new Object3D(), [])

  useStagedFrame('beacon', index, group, DISTANCE, (fit, state) => {
    const g = group.current!
    // The floor is REACH * 2 wide; the mast about 2.2 tall.
    g.scale.setScalar(Math.min((fit.width * 0.9) / (REACH * 2), (fit.height * 0.85) / 2.6))
    g.rotateX(0.32 + fit.travel * -0.06)
    g.rotateY(Math.sin(state.clock.elapsedTime * 0.2) * 0.15)

    const t = state.clock.elapsedTime / PERIOD
    const m = rings.current!
    for (let i = 0; i < RINGS; i++) {
      const age = (t + i / RINGS) % 1
      ages[i] = age
      dummy.position.set(0, -0.98, 0)
      dummy.rotation.set(-Math.PI / 2, 0, 0)
      dummy.scale.setScalar(0.15 + age * REACH)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    geometry.getAttribute('aAge').needsUpdate = true

    // The tip breathes.
    tip.current!.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 2.4) * 0.12)
  })

  return (
    <group ref={group} visible={false} userData={{ layer: layer.id }}>
      {/* Plinth and mast, black glass like the phone and the monolith. */}
      <RoundedBox args={[0.7, 0.08, 0.7]} radius={0.02} position={[0, -1, 0]}>
        <meshPhysicalMaterial
          color={PALETTE.ink}
          roughness={0.3}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={2}
        />
      </RoundedBox>
      <RoundedBox args={[0.12, 1.9, 0.12]} radius={0.03} position={[0, -0.03, 0]}>
        <meshPhysicalMaterial
          color={PALETTE.ink}
          roughness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.05}
          envMapIntensity={2.5}
        />
      </RoundedBox>
      <group ref={tip} position={[0, 0.98, 0]}>
        <mesh>
          <sphereGeometry args={[0.07, 24, 16]} />
          <meshBasicMaterial color={PALETTE.accent} toneMapped={false} />
        </mesh>
        <Glow color={PALETTE.accent} width={0.9} height={0.9} />
      </group>
      <instancedMesh ref={rings} args={[geometry, material, RINGS]} frustumCulled={false} />
      {/* Floor grid the rings cross. */}
      <gridHelper
        args={[REACH * 2, 12, PALETTE.mist, PALETTE.mist]}
        position={[0, -1.04, 0]}
        material-transparent
        material-opacity={0.16}
      />
    </group>
  )
}
