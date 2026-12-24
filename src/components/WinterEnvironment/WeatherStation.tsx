import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { ConeGeometry, Group, SphereGeometry } from 'three'
import { damp } from '@/utilities/math'
import { env } from './env'
import { box, cyl, merge, paint } from './geometry'
import { M } from './materials'
import { groundHeight, PLACES } from './terrain'

const [X, Z] = PLACES.weather

/** A small station whose vane and cups answer to the real wind value. */
export function WeatherStation() {
  const vane = useRef<Group>(null!)
  const cups = useRef<Group>(null!)
  const heading = useRef(0)
  const y = useMemo(() => groundHeight(X, Z), [])

  const { post, arrow, spinner } = useMemo(() => {
    const post = [
      cyl(0.06, 0.09, 3.5, 0, 1.75, 0, '#e9effb', 10),
      cyl(0.34, 0.46, 0.34, 0, 0.12, 0, '#8d9cc6', 12),
      cyl(0.13, 0.13, 0.1, 0, 3.0, 0, '#d7b176', 12),
      cyl(0.11, 0.11, 0.12, 0, 3.52, 0, '#d7b176', 12),
      // Louvred instrument box
      box(0.95, 0.82, 0.62, 0, 1.62, 0, '#f1f5ff'),
      box(1.1, 0.09, 0.78, 0, 2.08, 0, '#5b76b3'),
      box(0.95, 0.06, 0.68, 0, 1.2, 0, '#5b76b3'),
      ...[0, 1, 2, 3, 4].map((i) => box(0.8, 0.055, 0.68, 0, 1.36 + i * 0.13, 0, '#b9c8ea')),
    ]
    const head = new ConeGeometry(0.13, 0.34, 4)
    head.rotateZ(-Math.PI / 2)
    head.translate(0.76, 0, 0)
    const arrow = [
      cyl(0.022, 0.022, 0.3, 0, 0, 0, '#3a4f86', 6),
      box(1.3, 0.045, 0.045, 0.05, 0.12, 0, '#3a4f86'),
      paint(head.translate(0, 0.12, 0), '#e58c5a'),
      box(0.36, 0.34, 0.03, -0.62, 0.12, 0, '#e58c5a'),
    ]
    const spinner = [0, 1, 2].flatMap((i) => {
      const a = (i / 3) * Math.PI * 2
      const cup = new SphereGeometry(0.12, 12, 8, 0, Math.PI)
      cup.rotateY(-a)
      cup.translate(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46)
      const arm = box(0.46, 0.024, 0.024, 0.23, 0, 0, '#3a4f86')
      arm.rotateY(-a)
      return [paint(cup, '#d7b176'), arm]
    })
    return { post: merge(post), arrow: merge(arrow), spinner: merge(spinner) }
  }, [])

  useFrame((_, dt) => {
    const goal = Math.atan2(-env.wind.y, env.wind.x)
    let d = goal - heading.current
    d = Math.atan2(Math.sin(d), Math.cos(d))
    heading.current = damp(heading.current, heading.current + d, 2.4, dt)
    vane.current.rotation.y = heading.current + Math.sin(env.time * 3) * env.windPower * 0.14
    cups.current.rotation.y += dt * (0.4 + env.windPower * 22)
  })

  return (
    <group position={[X, y, Z]} scale={1.15}>
      <mesh geometry={post} material={M.painted} castShadow receiveShadow />
      <group ref={vane} position={[0, 3.74, 0]}>
        <mesh geometry={arrow} material={M.plain} castShadow />
      </group>
      <group ref={cups} position={[0, 3.12, 0]}>
        <mesh geometry={spinner} material={M.plain} castShadow />
      </group>
    </group>
  )
}
