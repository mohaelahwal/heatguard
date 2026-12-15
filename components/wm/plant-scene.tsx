'use client'

/* ──────────────────────────────────────────────────────────────────
   3D digital twin of the desert gas plant (stylised, procedural).
   Inside the fence 1 km = 140 units; outside, distances are radially
   compressed (kmToScene) so camp, roads and well pads stay in view.
   +x = east, −z = north.  Equipment and vehicles are exaggerated in
   size so they read at dashboard zoom levels.
────────────────────────────────────────────────────────────────── */

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { Decision, Snapshot } from '@/lib/wm/snapshot'
import { CAMERAS, DEFAULT_ZONE_CONTROLS, EDITION_FEATURES, MUSTER_POINTS, ROAD_NETWORK, ROUTES, smoothPath, type Features } from '@/lib/wm/config'
import { formatVis } from '@/lib/wm/physics'
import { STORM } from '@/lib/wm/storm'

const C = {
  sand: '#E9D6B4',
  pad: '#E7E3DC',
  padDark: '#D9D3C9',
  terracotta: '#D8A487',
  terracottaDark: '#C48C6E',
  roof: '#F7F4EF',
  steel: '#CDD3DA',
  pipe: '#B8C0C9',
  asphalt: '#8C857B',
  gravel: '#C9B48F',
  sulphur: '#F1CF3B',
  green: '#00D15A',
  dark: '#0C2A1F',
}
const DECISION_HEX: Record<Decision, string> = { go: '#00D15A', caution: '#F59E0B', stop: '#EF4444' }
const DECISION_LABEL: Record<Decision, string> = { go: 'GO', caution: 'CAUTION', stop: 'STOP' }

/* plant fence half-extents (units) */
const FX = 120, FZ = 95

/* ── helpers ────────────────────────────────────────────────────── */

/** km (east, north) from plant centre → scene position, radially compressed beyond 1 km */
function kmToScene(e: number, n: number, y = 0) {
  const r = Math.hypot(e, n)
  const rs = r <= 1 ? r * 140 : 140 + (r - 1) * 30
  const k = r > 1e-6 ? rs / r : 0
  return new THREE.Vector3(e * k, y, -n * k)
}
/** unit vector pointing where the wind blows TO (scene coords) */
function downwind(dirFromDeg: number) {
  const r = ((dirFromDeg + 180) * Math.PI) / 180
  return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r))
}
function hourOfDay(time: string) { return Number(time.slice(11, 13)) + Number(time.slice(14, 16)) / 60 }
const v3 = (x: number, z: number) => new THREE.Vector3(x, 0, z)

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function makeSandTexture() {
  const t = canvasTexture(256, 256, g => {
    g.fillStyle = C.sand; g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(150,110,60,0.05)'
      g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 1 + Math.random() * 2)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(60, 60)
  return t
}

/** asphalt with edge lines + dashed centre line (u across the road, v along it) */
function makeRoadTexture(kind: 'asphalt' | 'gravel') {
  const t = canvasTexture(64, 256, g => {
    g.fillStyle = kind === 'asphalt' ? C.asphalt : C.gravel; g.fillRect(0, 0, 64, 256)
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(${kind === 'asphalt' ? '255,255,255' : '120,90,50'},${Math.random() * 0.07})`
      g.fillRect(Math.random() * 64, Math.random() * 256, 2, 2)
    }
    if (kind === 'asphalt') {
      g.fillStyle = '#EDE7DA'; g.fillRect(3, 0, 2, 256); g.fillRect(59, 0, 2, 256)
      g.fillStyle = '#F4E3A1'; g.fillRect(31, 0, 2, 120)
    } else {
      g.fillStyle = 'rgba(120,90,50,0.18)'; g.fillRect(14, 0, 6, 256); g.fillRect(44, 0, 6, 256) // wheel ruts
    }
  })
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  return t
}

function makeDustWallTexture() {
  const t = canvasTexture(1024, 256, g => {
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * 1024
      const y = 256 - Math.pow(Math.random(), 1.25) * 240
      const r = 18 + Math.random() * 46
      const grd = g.createRadialGradient(x, y, 0, x, y, r)
      const a = 0.10 + Math.random() * 0.12
      grd.addColorStop(0, `rgba(140,92,48,${a * 1.6})`)
      grd.addColorStop(1, 'rgba(140,92,48,0)')
      g.fillStyle = grd
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
    }
    const fade = g.createLinearGradient(0, 0, 0, 256)
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.35, 'rgba(0,0,0,0)')
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, 1024, 256)
  })
  t.wrapS = THREE.RepeatWrapping
  return t
}

function makeDotTexture() {
  return canvasTexture(64, 64, g => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  })
}

/** flat ribbon along a polyline (roads, route glows) */
function ribbonGeometry(points: THREE.Vector3[], width: number, vScale: number) {
  const n = points.length
  const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4)
  const idx: number[] = []
  let acc = 0
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1
    const nx = -dz / L, nz = dx / L, h = width / 2
    if (i > 0) acc += p.distanceTo(points[i - 1])
    pos.set([p.x + nx * h, 0, p.z + nz * h, p.x - nx * h, 0, p.z - nz * h], i * 6)
    nor.set([0, 1, 0, 0, 1, 0], i * 6)
    uv.set([0, acc / vScale, 1, acc / vScale], i * 4)
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** arc-length sampler for moving vehicles along a road */
class PathSampler {
  pts: THREE.Vector3[]; cum: number[]; total: number
  constructor(pts: THREE.Vector3[]) {
    this.pts = pts; this.cum = [0]
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + pts[i].distanceTo(pts[i - 1]))
    this.total = this.cum[this.cum.length - 1]
  }
  at(s: number, pos: THREE.Vector3, dir: THREE.Vector3) {
    let i = 1
    while (i < this.cum.length - 1 && this.cum[i] < s) i++
    const a = this.pts[i - 1], b = this.pts[i]
    const seg = this.cum[i] - this.cum[i - 1] || 1
    pos.lerpVectors(a, b, THREE.MathUtils.clamp((s - this.cum[i - 1]) / seg, 0, 1))
    dir.subVectors(b, a).normalize()
  }
}

/** smoothed road polyline in scene coordinates */
function roadPoints(kmPath: [number, number][]) {
  return smoothPath(kmPath, 8).map(([e, n]) => kmToScene(e, n))
}

/* ── atmosphere: sky, fog, sun ──────────────────────────────────── */

function Atmosphere({ snap }: { snap: Snapshot }) {
  const { scene } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const target = useRef({ far: 7, color: new THREE.Color('#CFE3EE'), sunI: 2.2, hemiI: 0.9 })

  useMemo(() => {
    const plantVis = Math.min(...snap.stations.filter(s => s.area === 'Main plant').map(s => s.visM))
    const dustF = THREE.MathUtils.clamp(Math.log10(Math.max(1, snap.plant.maxDust) / 120) / 2, 0, 1)
    const hr = hourOfDay(snap.time)
    const day = THREE.MathUtils.clamp(Math.sin(((hr - 6) / 12) * Math.PI) * 1.4, 0, 1)
    const sky = new THREE.Color('#0F1B26').lerp(new THREE.Color('#CFE3EE'), day)
    sky.lerp(new THREE.Color(day > 0.2 ? '#C29466' : '#3A2A1C'), dustF * 0.85)
    target.current = {
      // fog as a multiple of camera distance: thickest dust leaves faint silhouettes, clear air ~unlimited
      far: 1.05 + THREE.MathUtils.clamp(Math.log10(Math.max(1, plantVis / 10)) / 3, 0, 1) * 6,
      color: sky,
      sunI: (0.15 + 2.3 * day) * (1 - dustF * 0.75),
      hemiI: 0.35 + 0.6 * day,
    }
  }, [snap])

  useEffect(() => {
    scene.fog = new THREE.Fog('#CFE3EE', 50, 2000)
    scene.background = new THREE.Color('#CFE3EE')
    return () => { scene.fog = null }
  }, [scene])

  const farK = useRef(7)
  useFrame((state, dt) => {
    const k = 1 - Math.pow(0.02, dt)
    const fog = scene.fog as THREE.Fog
    farK.current += (target.current.far - farK.current) * k
    const camDist = state.camera.position.length()
    fog.far = Math.min(6000, camDist * farK.current)
    fog.near = camDist * Math.min(0.6, 0.1 * farK.current)
    fog.color.lerp(target.current.color, k)
    ;(scene.background as THREE.Color).lerp(target.current.color, k)
    if (sun.current) sun.current.intensity += (target.current.sunI - sun.current.intensity) * k
    if (hemi.current) hemi.current.intensity += (target.current.hemiI - hemi.current.intensity) * k
    const hr = hourOfDay(snap.time)
    const a = ((hr - 6) / 12) * Math.PI
    sun.current?.position.set(Math.cos(a) * 450, Math.max(70, Math.sin(a) * 560), 200)
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#FFF6E8', '#B89B74', 0.9]} />
      <directionalLight ref={sun} castShadow position={[300, 400, 180]} intensity={2.2} color="#FFF1DC"
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-left={-270} shadow-camera-right={270} shadow-camera-top={270} shadow-camera-bottom={-270}
        shadow-camera-far={1600} shadow-bias={-0.0004} />
    </>
  )
}

/* ── building blocks ────────────────────────────────────────────── */

type P3 = [number, number, number]

function Block({ pos, size, color = C.terracotta, roof = true, rotY = 0 }: { pos: P3; size: P3; color?: string; roof?: boolean; rotY?: number }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <RoundedBox args={size} radius={0.6} smoothness={2} position={[0, size[1] / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.85} />
      </RoundedBox>
      {roof && (
        <mesh position={[0, size[1] + 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[size[0] + 1.2, 0.7, size[2] + 1.2]} />
          <meshStandardMaterial color={C.roof} roughness={0.7} />
        </mesh>
      )}
    </group>
  )
}

function Column({ pos, r, h }: { pos: P3; r: number; h: number }) {
  return (
    <group position={pos}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 1.05, h, 20]} />
        <meshStandardMaterial color={C.roof} roughness={0.5} metalness={0.15} />
      </mesh>
      <mesh position={[0, h * 0.62, 0]}><cylinderGeometry args={[r * 1.08, r * 1.08, 1.2, 20]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>
      <mesh position={[0, h + r * 0.6, 0]} castShadow><sphereGeometry args={[r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={C.roof} /></mesh>
    </group>
  )
}

function HVessel({ pos, len, r, rotY = 0 }: { pos: P3; len: number; r: number; rotY?: number }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {[-len * 0.3, len * 0.3].map(x => <mesh key={x} position={[x, r * 0.6, 0]}><boxGeometry args={[1, r * 1.2, r * 1.4]} /><meshStandardMaterial color={C.steel} /></mesh>)}
      <mesh position={[0, r * 1.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><capsuleGeometry args={[r, len, 6, 16]} /><meshStandardMaterial color={C.roof} roughness={0.45} /></mesh>
    </group>
  )
}

function PipeRack({ from, to, z, h = 8 }: { from: number; to: number; z: number; h?: number }) {
  const len = to - from
  const posts = Math.floor(len / 9)
  return (
    <group position={[from, 0, z]}>
      {Array.from({ length: posts + 1 }, (_, i) => (
        <group key={i} position={[i * 9, 0, 0]}>
          <mesh position={[0, h / 2, -3]} castShadow><boxGeometry args={[0.6, h, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[0, h / 2, 3]} castShadow><boxGeometry args={[0.6, h, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[0, h, 0]} castShadow><boxGeometry args={[0.6, 0.5, 6.6]} /><meshStandardMaterial color={C.steel} /></mesh>
        </group>
      ))}
      {[-2.2, -0.9, 0.4, 1.7].map((dz, i) => (
        <mesh key={i} position={[len / 2, h + 0.75, dz]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.45 + (i % 2) * 0.2, 0.45 + (i % 2) * 0.2, len, 10]} />
          <meshStandardMaterial color={i === 2 ? C.terracottaDark : C.pipe} metalness={0.3} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function Tank({ pos, r = 9, h = 13 }: { pos: P3; r?: number; h?: number }) {
  return (
    <group position={pos}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow><cylinderGeometry args={[r, r, h, 32]} /><meshStandardMaterial color={C.roof} roughness={0.55} /></mesh>
      <mesh position={[0, h * 0.8, 0]}><cylinderGeometry args={[r * 1.01, r * 1.01, 1.1, 32]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.15} /></mesh>
      <mesh position={[0, h + 0.8, 0]} castShadow><cylinderGeometry args={[r * 0.2, r, 1.6, 32]} /><meshStandardMaterial color={C.roof} /></mesh>
      {/* spiral-ish stair */}
      <mesh position={[r * 0.72, h / 2, r * 0.72]} rotation={[0, Math.PI / 4, 0.55]}><boxGeometry args={[0.5, h * 1.15, 1.2]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>
    </group>
  )
}

function Sphere({ pos, r = 6.5 }: { pos: P3; r?: number }) {
  const leg = r * 0.55
  return (
    <group position={pos}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => (
        <mesh key={i} position={[x * leg, r * 0.55, z * leg]} castShadow><cylinderGeometry args={[0.4, 0.4, r * 1.1, 8]} /><meshStandardMaterial color={C.steel} /></mesh>
      ))}
      <mesh position={[0, r * 1.7, 0]} castShadow receiveShadow><sphereGeometry args={[r, 32, 20]} /><meshStandardMaterial color={C.roof} roughness={0.4} metalness={0.1} /></mesh>
      <mesh position={[0, r * 1.7, 0]}><torusGeometry args={[r * 1.002, 0.25, 6, 40]} /><meshStandardMaterial color={C.green} /></mesh>
    </group>
  )
}

function Flare({ pos, night }: { pos: P3; night: boolean }) {
  const flame = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const f = 1 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05
    flame.current?.scale.set(f, f * (1.1 + Math.sin(t * 5) * 0.1), f)
    if (light.current) light.current.intensity = (night ? 900 : 250) * f
  })
  return (
    <group position={pos}>
      {/* sterile radius */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}><ringGeometry args={[30, 31.5, 64]} /><meshBasicMaterial color="#E58A4A" transparent opacity={0.6} /></mesh>
      <mesh position={[0, 35, 0]} castShadow><cylinderGeometry args={[0.9, 1.4, 70, 12]} /><meshStandardMaterial color={C.steel} /></mesh>
      {[12, 30, 48].map(y => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[1.6, 1.6, 0.6, 12]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>)}
      {[0, 2.1, 4.2].map(a => <mesh key={a} position={[Math.cos(a) * 10, 25, Math.sin(a) * 10]} rotation={[Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38]}><cylinderGeometry args={[0.12, 0.12, 54, 4]} /><meshStandardMaterial color="#8a939c" /></mesh>)}
      <mesh ref={flame} position={[0, 74, 0]}>
        <coneGeometry args={[2.2, 8, 12]} />
        <meshBasicMaterial color="#FF8A1F" transparent opacity={0.9} />
      </mesh>
      <pointLight ref={light} position={[0, 76, 0]} color="#FF9A3C" distance={160} decay={1.6} />
      <HVessel pos={[14, 0, -10]} len={8} r={2} rotY={0.6} />
    </group>
  )
}

function Label({ children, y, dark = true, factor = 160 }: { children: React.ReactNode; y: number; dark?: boolean; factor?: number }) {
  return (
    <Html position={[0, y, 0]} center distanceFactor={factor} zIndexRange={[20, 0]}>
      <div className={dark
        ? 'px-2 py-0.5 rounded-md bg-[#0C2A1F]/90 text-white text-[10px] font-bold whitespace-nowrap shadow'
        : 'px-2 py-0.5 rounded-md bg-white/95 text-gray-900 text-[10px] font-bold whitespace-nowrap shadow ring-1 ring-black/5'}>
        {children}
      </div>
    </Html>
  )
}

function ControlRoom({ night }: { night: boolean }) {
  return (
    <group position={[-34, 0, 42]}>
      <Block pos={[0, 0, 0]} size={[30, 9, 15]} color={C.terracotta} />
      <mesh position={[0, 5, 7.6]}><boxGeometry args={[26, 2.2, 0.3]} /><meshStandardMaterial color="#1B2B33" emissive={night ? '#FFD9A0' : '#000000'} emissiveIntensity={night ? 1.2 : 0} /></mesh>
      <mesh position={[0, 9.9, 7.9]}><boxGeometry args={[12, 1, 0.3]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.8} /></mesh>
      {/* telecom mast */}
      <group position={[20, 0, -4]}>
        <mesh position={[0, 16, 0]} castShadow><cylinderGeometry args={[0.35, 0.9, 32, 6]} /><meshStandardMaterial color={C.steel} /></mesh>
        {[22, 27].map(y => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[2.6, 1.4, 0.5]} /><meshStandardMaterial color={C.roof} /></mesh>)}
        <mesh position={[0, 32.5, 0]}><sphereGeometry args={[0.5, 8, 6]} /><meshBasicMaterial color="#FF3B30" /></mesh>
      </group>
      <Html position={[0, 15, 0]} center distanceFactor={160} zIndexRange={[10, 0]}>
        <div className="px-2 py-0.5 rounded-md bg-[#0C2A1F] text-[#00D15A] text-[10px] font-bold whitespace-nowrap shadow">CONTROL ROOM · ERT</div>
      </Html>
    </group>
  )
}

/* air-cooler (fin-fan) bank on top of the main pipe rack */
function FinFans({ x0, x1, z, night }: { x0: number; x1: number; z: number; night: boolean }) {
  const fans = useRef<(THREE.Group | null)[]>([])
  const cells = useMemo(() => {
    const out: [number, number][] = []
    for (let x = x0 + 5; x <= x1 - 5; x += 10) for (const dz of [-3.2, 3.2]) out.push([x, z + dz])
    return out
  }, [x0, x1, z])
  useFrame((_, dt) => fans.current.forEach((f, i) => { if (f) f.rotation.y += dt * (5 + (i % 3)) }))
  return (
    <group>
      <mesh position={[(x0 + x1) / 2, 10.2, z]} castShadow receiveShadow><boxGeometry args={[x1 - x0, 1.2, 13.5]} /><meshStandardMaterial color={C.steel} /></mesh>
      {cells.map(([x, cz], i) => (
        <group key={i} position={[x, 10.9, cz]}>
          <mesh><cylinderGeometry args={[3.1, 3.1, 1.1, 20, 1, true]} /><meshStandardMaterial color={C.roof} side={THREE.DoubleSide} /></mesh>
          <group ref={g => { fans.current[i] = g }}>
            <mesh><boxGeometry args={[5.6, 0.12, 0.8]} /><meshStandardMaterial color="#5B6670" /></mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}><boxGeometry args={[5.6, 0.12, 0.8]} /><meshStandardMaterial color="#5B6670" /></mesh>
          </group>
        </group>
      ))}
      {night && <pointLight position={[(x0 + x1) / 2, 18, z]} color="#FFE2B0" intensity={120} distance={60} />}
    </group>
  )
}

function Substation({ pos }: { pos: P3 }) {
  return (
    <group position={pos}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]} receiveShadow><planeGeometry args={[24, 22]} /><meshStandardMaterial color="#B9B3A8" /></mesh>
      {[-6, 0, 6].map(x => (
        <group key={x} position={[x, 0, -3]}>
          <mesh position={[0, 2.4, 0]} castShadow><boxGeometry args={[3.6, 4.8, 3]} /><meshStandardMaterial color="#8D9AA6" /></mesh>
          {[-1, 0, 1].map(k => <mesh key={k} position={[k * 1.1, 5.8, 0]}><cylinderGeometry args={[0.22, 0.32, 2, 8]} /><meshStandardMaterial color="#C9724C" /></mesh>)}
        </group>
      ))}
      <Block pos={[0, 0, 7]} size={[18, 5, 6]} color={C.terracottaDark} />
      {/* gantry */}
      {[-10, 10].map(x => <mesh key={x} position={[x, 7, -3]}><boxGeometry args={[0.6, 14, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>)}
      <mesh position={[0, 13.5, -3]}><boxGeometry args={[20.6, 0.6, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
    </group>
  )
}

function SlugCatcher({ pos }: { pos: P3 }) {
  return (
    <group position={pos}>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0, 1.4, i * 2.6 - 6.5]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.9, 0.9, 26, 12]} /><meshStandardMaterial color={C.roof} /></mesh>
      ))}
      <mesh position={[13.5, 2.6, 0]} castShadow><boxGeometry args={[1.6, 5.2, 16]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>
      <HVessel pos={[2, 0, 14]} len={12} r={2.4} />
    </group>
  )
}

function SulphurArea() {
  return (
    <group>
      {/* sulphur recovery unit */}
      <group position={[46, 0, 38]}>
        <Block pos={[0, 0, 0]} size={[22, 7, 14]} color={C.terracottaDark} />
        <Column pos={[-6, 7.5, 0]} r={1.8} h={24} />
        <Column pos={[3, 7.5, -2]} r={1.2} h={16} />
        <HVessel pos={[0, 7.5, 4]} len={10} r={1.6} />
        <mesh position={[9, 22, 3]} castShadow><cylinderGeometry args={[1.2, 1.5, 44, 12]} /><meshStandardMaterial color={C.steel} /></mesh>
      </group>
      {/* sulphur yard */}
      {[[96, 62, 12], [106, 76, 9], [92, 80, 10]].map(([x, z, s], i) => (
        <mesh key={i} position={[x, s / 3, z]} castShadow receiveShadow><boxGeometry args={[s, (s * 2) / 3, s]} /><meshStandardMaterial color={C.sulphur} roughness={0.9} /></mesh>
      ))}
      {/* conveyor from SRU to yard */}
      <mesh position={[71, 6, 50]} rotation={[0, -0.45, 0]} castShadow><boxGeometry args={[50, 1, 2]} /><meshStandardMaterial color={C.steel} /></mesh>
      {/* truck loading bays */}
      {[22, 38, 54].map(x => (
        <group key={x} position={[x, 0, 74]}>
          {[-3, 3].map(dx => <mesh key={dx} position={[dx, 4, -4]}><boxGeometry args={[0.5, 8, 0.5]} /><meshStandardMaterial color={C.steel} /></mesh>)}
          <mesh position={[0, 8.2, 0]} castShadow><boxGeometry args={[9, 0.6, 12]} /><meshStandardMaterial color={C.roof} /></mesh>
          <StaticTruck pos={[0, 0, 1]} rotY={0} trailer={C.sulphur} />
        </group>
      ))}
    </group>
  )
}

function Admin({ night }: { night: boolean }) {
  return (
    <group position={[42, 0, -76]}>
      <Block pos={[0, 0, 0]} size={[34, 10, 14]} color={C.terracotta} />
      <mesh position={[0, 6, 7.2]}><boxGeometry args={[30, 3, 0.3]} /><meshStandardMaterial color="#1E3640" emissive={night ? '#FFE0B0' : '#000'} emissiveIntensity={night ? 1 : 0} /></mesh>
      <mesh position={[-13, 10.9, 7.4]}><boxGeometry args={[6, 1.2, 0.3]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.6} /></mesh>
      {/* flagpoles */}
      {[-6, 0, 6].map(x => <mesh key={x} position={[x, 7, 14]}><cylinderGeometry args={[0.15, 0.15, 14, 6]} /><meshStandardMaterial color={C.steel} /></mesh>)}
      <Label y={17} dark={false}>ADMIN · SECURITY · HSE</Label>
    </group>
  )
}

const CAR_COLORS = ['#F4F4F2', '#D8DDE2', '#2A2F35', '#B8BEC6', '#F4F4F2', '#7F1D1D', '#F4F4F2', '#1E3A5F']

function StaticCar({ pos, rotY, color }: { pos: P3; rotY: number; color: string }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.8, 0]} castShadow><boxGeometry args={[2.3, 1.1, 4.4]} /><meshStandardMaterial color={color} roughness={0.4} metalness={0.3} /></mesh>
      <mesh position={[0, 1.75, -0.3]}><boxGeometry args={[2, 0.9, 2.3]} /><meshStandardMaterial color="#26323A" roughness={0.2} metalness={0.4} /></mesh>
    </group>
  )
}

function StaticTruck({ pos, rotY, trailer = C.roof }: { pos: P3; rotY: number; trailer?: string }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh position={[0, 1.7, 3.4]} castShadow><boxGeometry args={[2.6, 2.6, 2.4]} /><meshStandardMaterial color="#F4F4F2" /></mesh>
      <mesh position={[0, 1.9, -1.6]} castShadow><boxGeometry args={[2.6, 2.8, 7.2]} /><meshStandardMaterial color={trailer} /></mesh>
    </group>
  )
}

function Parking() {
  const cars = useMemo(() => {
    const out: { p: P3; c: string }[] = []
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
      if ((r * 7 + i) % 5 === 3) continue // a few empty bays
      out.push({ p: [-50 + i * 4.2, 0, -84 + r * 9], c: CAR_COLORS[(r * 7 + i) % CAR_COLORS.length] })
    }
    return out
  }, [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-37, 0.1, -75]} receiveShadow><planeGeometry args={[34, 28]} /><meshStandardMaterial color="#9C958B" /></mesh>
      {/* shade canopies (very UAE) */}
      {[0, 1, 2].map(r => <mesh key={r} position={[-37, 4, -84 + r * 9]} castShadow><boxGeometry args={[31, 0.4, 5]} /><meshStandardMaterial color="#F7F4EF" /></mesh>)}
      {cars.map((c, i) => <StaticCar key={i} pos={c.p} rotY={0} color={c.c} />)}
    </group>
  )
}

function LightPoles({ night }: { night: boolean }) {
  const pts = useMemo(() => {
    const out: [number, number][] = []
    for (let x = -FX + 10; x <= FX - 10; x += 40) { out.push([x, -FZ + 3], [x, FZ - 3]) }
    for (let z = -FZ + 25; z <= FZ - 25; z += 40) { out.push([-FX + 3, z], [FX - 3, z]) }
    return out
  }, [])
  return (
    <group>
      {pts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 8, 0]}><cylinderGeometry args={[0.2, 0.3, 16, 6]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[0, 16.2, 0]}><boxGeometry args={[1.6, 0.5, 1.6]} /><meshStandardMaterial color="#FFF3D6" emissive="#FFD58A" emissiveIntensity={night ? 2.2 : 0} /></mesh>
        </group>
      ))}
    </group>
  )
}

/** perimeter fence with openings at the four gates */
function Fence() {
  const segs = useMemo(() => {
    const gap = 11
    const s: [number, number, number, number][] = [] // x, z, w, d
    for (const z of [-FZ, FZ]) { s.push([(-FX - gap) / 2, z, FX - gap, 0.4], [(FX + gap) / 2, z, FX - gap, 0.4]) }
    for (const x of [-FX, FX]) { s.push([x, (-FZ - gap) / 2, 0.4, FZ - gap], [x, (FZ + gap) / 2, 0.4, FZ - gap]) }
    return s
  }, [])
  return (
    <group>
      {segs.map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 1.4, z]}><boxGeometry args={[w, 2.8, d]} /><meshStandardMaterial color="#9AA3AC" transparent opacity={0.55} /></mesh>
      ))}
    </group>
  )
}

function Windsock({ pos, snap }: { pos: P3; snap: Snapshot }) {
  const sock = useRef<THREE.Group>(null)
  const dw = downwind(snap.plant.windDir)
  const w = THREE.MathUtils.clamp(snap.plant.windKmh / 35, 0, 1)
  useFrame(({ clock }) => {
    if (!sock.current) return
    const t = clock.elapsedTime
    const yaw = Math.atan2(dw.x, dw.z) + Math.sin(t * 2.3) * 0.08 * (0.3 + w)
    const pitch = (1 - w) * 1.25 + Math.sin(t * 3.1) * 0.05
    sock.current.rotation.set(pitch, yaw, 0, 'YXZ')
  })
  return (
    <group position={pos}>
      <mesh position={[0, 6, 0]}><cylinderGeometry args={[0.18, 0.25, 12, 6]} /><meshStandardMaterial color={C.steel} /></mesh>
      <group ref={sock} position={[0, 11.6, 0]}>
        {[0, 1, 2].map(i => (
          <mesh key={i} position={[0, 0, 0.9 + i * 1.6]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.85 - i * 0.18, 0.67 - i * 0.18 + 0.0, 1.6, 12, 1, true]} />
            <meshStandardMaterial color={i % 2 ? '#FFFFFF' : '#FF6A1A'} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Helipad({ pos, snap }: { pos: P3; snap: Snapshot }) {
  return (
    <group position={pos}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} receiveShadow><circleGeometry args={[13, 40]} /><meshStandardMaterial color="#9C958B" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, 0]}><ringGeometry args={[10.6, 11.4, 40]} /><meshBasicMaterial color="#F7F4EF" /></mesh>
      {[[-2.6, 0, 1, 8], [2.6, 0, 1, 8], [0, 0, 5.2, 1]].map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.14, z]}><planeGeometry args={[w, d]} /><meshBasicMaterial color="#F7F4EF" /></mesh>
      ))}
      <Windsock pos={[16, 0, -6]} snap={snap} />
    </group>
  )
}

function SolarField({ pos }: { pos: P3 }) {
  return (
    <group position={pos}>
      {Array.from({ length: 5 }, (_, r) => (
        <mesh key={r} position={[0, 1.6, r * 7]} rotation={[-0.45, 0, 0]} castShadow><boxGeometry args={[46, 0.3, 4.4]} /><meshStandardMaterial color="#1F3A5A" metalness={0.5} roughness={0.25} /></mesh>
      ))}
    </group>
  )
}

function Camp({ center, night }: { center: THREE.Vector3; night: boolean }) {
  return (
    <group position={center}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[34, 0.06, 0]} receiveShadow><planeGeometry args={[86, 80]} /><meshStandardMaterial color={C.padDark} /></mesh>
      {/* fence */}
      {[[34, -40, 86, 0.3], [34, 40, 86, 0.3], [77, 0, 0.3, 80], [-9, -22, 0.3, 36], [-9, 22, 0.3, 36]].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 1.2, z]}><boxGeometry args={[w, 2.4, d]} /><meshStandardMaterial color="#9AA3AC" transparent opacity={0.5} /></mesh>
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <Block key={i} pos={[18 + (i % 5) * 13, 0, (i < 5 ? -24 : 22)]} size={[10, 4.5, 14]} color="#E6CBB8" />
      ))}
      <Block pos={[30, 0, -2]} size={[26, 6, 12]} color={C.terracotta} />
      {night && <pointLight position={[40, 14, 0]} color="#FFD9A0" intensity={300} distance={90} />}
      {/* prayer room */}
      <group position={[66, 0, -2]}>
        <Block pos={[0, 0, 0]} size={[12, 6, 12]} color="#F1E7D6" roof={false} />
        <mesh position={[0, 6, 0]} castShadow><sphereGeometry args={[4.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={C.green} roughness={0.4} /></mesh>
        <mesh position={[7.5, 7, 5]} castShadow><cylinderGeometry args={[0.8, 1, 14, 10]} /><meshStandardMaterial color="#F1E7D6" /></mesh>
      </group>
      {/* water tower */}
      <group position={[4, 0, 30]}>
        {[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([x, z], i) => <mesh key={i} position={[x, 7, z]}><cylinderGeometry args={[0.3, 0.3, 14, 6]} /><meshStandardMaterial color={C.steel} /></mesh>)}
        <mesh position={[0, 16, 0]} castShadow><sphereGeometry args={[4, 20, 14]} /><meshStandardMaterial color={C.roof} /></mesh>
      </group>
      <Label y={20}>ACCOMMODATION CAMP</Label>
    </group>
  )
}

function Dunes() {
  const dunes = useMemo(() => {
    const out: { p: P3; s: P3; r: number }[] = []
    let seed = 7
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, d = 560 + rnd() * 620
      if (Math.abs(a - Math.PI * 1.5) < 0.22) continue // keep the main access road clear
      out.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], s: [60 + rnd() * 90, 8 + rnd() * 14, 30 + rnd() * 40], r: rnd() * Math.PI })
    }
    return out
  }, [])
  return (
    <group>
      {dunes.map((d, i) => (
        <mesh key={i} position={d.p} rotation={[0, d.r, 0]} scale={d.s} receiveShadow castShadow>
          <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#E3C9A0" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

/* ── roads, gates, traffic ──────────────────────────────────────── */

type RoadDef = { id: string; pts: THREE.Vector3[]; width: number; kind: 'asphalt' | 'gravel'; route?: string }

function useRoads(): RoadDef[] {
  return useMemo(() => {
    const roads: RoadDef[] = [
      // internal plant roads
      { id: 'spine', pts: [v3(0, -FZ - 2), v3(0, FZ + 2)], width: 7, kind: 'asphalt' },
      { id: 'cross', pts: [v3(-FX - 2, 0), v3(FX + 2, 0)], width: 7, kind: 'asphalt' },
      { id: 'park', pts: [v3(-55, -56), v3(0, -56)], width: 5, kind: 'asphalt' },
      { id: 'load', pts: [v3(0, 64), v3(62, 64)], width: 6, kind: 'asphalt' },
    ]
    for (const [route, paths] of Object.entries(ROAD_NETWORK)) {
      paths.forEach((p, i) => roads.push({
        id: `${route}-${i}`, route, pts: roadPoints(p),
        width: i === 0 ? (route === 'MAR' ? 8 : 6.5) : 4.5,
        kind: i === 0 ? 'asphalt' : 'gravel',
      }))
    }
    return roads
  }, [])
}

function Roads({ roads, decisions }: { roads: RoadDef[]; decisions: Record<string, Decision> }) {
  const tex = useMemo(() => ({ asphalt: makeRoadTexture('asphalt'), gravel: makeRoadTexture('gravel') }), [])
  const geos = useMemo(() => roads.map(r => ({
    road: ribbonGeometry(r.pts, r.width, 24),
    glow: r.route ? ribbonGeometry(r.pts, r.width + 6, 24) : null,
  })), [roads])
  return (
    <group>
      {roads.map((r, i) => (
        <group key={r.id}>
          {geos[i].glow && (
            <mesh geometry={geos[i].glow!} position={[0, 0.11, 0]}>
              <meshBasicMaterial color={DECISION_HEX[decisions[r.route!] ?? 'go']} transparent opacity={0.42} depthWrite={false} />
            </mesh>
          )}
          <mesh geometry={geos[i].road} position={[0, 0.16 + (r.route ? 0.01 : 0), 0]} receiveShadow>
            <meshStandardMaterial map={tex[r.kind]} roughness={1} polygonOffset polygonOffsetFactor={-1} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** gate: guard booth on a central island, canopy, barrier per lane, painted IN/OUT arrows.
 *  `out` = direction leaving the plant. Right-hand traffic (UAE). */
function Gate({ at, out, label, decision, main = false }: { at: THREE.Vector3; out: THREE.Vector3; label: string; decision: Decision; main?: boolean }) {
  const rotY = Math.atan2(-out.x, -out.z) // local −z = outward
  const arms = useRef<(THREE.Group | null)[]>([])
  const open = decision !== 'stop'
  useFrame((_, dt) => {
    arms.current.forEach((a, i) => {
      if (!a) return
      const target = (open ? 1.25 : 0) * (i === 0 ? 1 : -1)
      a.rotation.z += (target - a.rotation.z) * (1 - Math.pow(0.02, dt))
    })
  })
  const w = main ? 18 : 14
  const color = DECISION_HEX[decision]
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      {/* island + booth */}
      <mesh position={[0, 0.4, 0]}><boxGeometry args={[2.4, 0.8, 9]} /><meshStandardMaterial color="#E8E2D6" /></mesh>
      <mesh position={[0, 2.4, 0]} castShadow><boxGeometry args={[2, 3.2, 3.6]} /><meshStandardMaterial color={C.terracotta} /></mesh>
      <mesh position={[0, 2.8, 0]}><boxGeometry args={[2.06, 1.1, 3.66]} /><meshStandardMaterial color="#20323A" emissive="#9FE8C2" emissiveIntensity={0.25} /></mesh>
      {/* canopy */}
      {[[-w / 2, -4], [w / 2, -4], [-w / 2, 4], [w / 2, 4]].map(([x, z], i) => (
        <mesh key={i} position={[x, 3.8, z]}><boxGeometry args={[0.6, 7.6, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
      ))}
      <mesh position={[0, 7.9, 0]} castShadow><boxGeometry args={[w + 2, 0.7, 10]} /><meshStandardMaterial color={C.roof} /></mesh>
      <mesh position={[0, 7.9, -5.05]}><boxGeometry args={[w + 2, 0.72, 0.2]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.5} /></mesh>
      {/* status light bar on the canopy */}
      <mesh position={[0, 8.5, 0]}><boxGeometry args={[4, 0.5, 0.5]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} /></mesh>
      {/* barrier arms: [outbound lane (+x), inbound lane (−x)] */}
      {[1, -1].map((side, i) => (
        <group key={side} ref={g => { arms.current[i] = g }} position={[side * 1.3, 1.6, side * -3.2]}>
          <mesh position={[side * 3.2, 0, 0]}><boxGeometry args={[6.4, 0.35, 0.35]} /><meshStandardMaterial color="#F7F4EF" /></mesh>
          {[-2, 0, 2].map(o => <mesh key={o} position={[side * (3.2 + o), 0, 0]}><boxGeometry args={[0.8, 0.37, 0.37]} /><meshStandardMaterial color="#E11D48" /></mesh>)}
        </group>
      ))}
      {/* painted lane arrows: OUT on the right of the outward direction, IN on the left */}
      {[[1, -1], [-1, 1]].map(([side, dir]) => (
        [-12, 12].map(z => (
          <mesh key={`${side}${z}`} rotation={[-Math.PI / 2, 0, dir < 0 ? Math.PI / 2 : -Math.PI / 2]} position={[side * 2.4, 0.2, z]}>
            <circleGeometry args={[1.3, 3]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        ))
      ))}
      <Html position={[0, 12.5, 0]} center distanceFactor={150} zIndexRange={[25, 0]}>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#0C2A1F]/90 shadow whitespace-nowrap">
          <span className="text-[10px] font-bold text-white">{label}</span>
          <span className="text-[9px] font-semibold text-white/60">IN ⇅ OUT</span>
          <span className="text-[9px] font-bold px-1.5 rounded" style={{ background: color, color: '#0C2A1F' }}>{decision === 'stop' ? 'CLOSED' : 'OPEN'}</span>
        </div>
      </Html>
    </group>
  )
}

type VehicleKind = 'car' | 'pickup' | 'truck' | 'bus' | 'tanker'
const KIND_COLOR: Record<VehicleKind, string> = { car: '#F4F4F2', pickup: '#F4F4F2', truck: C.sulphur, bus: '#F7F4EF', tanker: '#D8DDE2' }

/** vehicles moving along one route; they slow in CAUTION and halt with hazards on STOP */
function Traffic({ pts, decision, fleet, night }: { pts: THREE.Vector3[]; decision: Decision; fleet: { kind: VehicleKind; at: number; dir: 1 | -1 }[]; night: boolean }) {
  const sampler = useMemo(() => new PathSampler(pts), [pts])
  const refs = useRef<(THREE.Group | null)[]>([])
  const state = useRef(fleet.map(f => ({ s: f.at * sampler.total, v: 0 })))
  const hazard = useMemo(() => new THREE.MeshStandardMaterial({ color: '#FFB020', emissive: '#FFB020', emissiveIntensity: 0 }), [])
  const head = useMemo(() => new THREE.MeshStandardMaterial({ color: '#FFF8E0', emissive: '#FFF3C4', emissiveIntensity: 0 }), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const dir = useMemo(() => new THREE.Vector3(), [])
  const target = decision === 'go' ? 16 : decision === 'caution' ? 6 : 0

  useFrame(({ clock }, dt) => {
    const step = Math.min(dt, 0.1)
    hazard.emissiveIntensity = decision === 'go' ? 0 : (Math.sin(clock.elapsedTime * 8) > 0 ? 2.5 : 0.1)
    head.emissiveIntensity = night || decision !== 'go' ? 2 : 0.2
    fleet.forEach((f, i) => {
      const st = state.current[i]
      const g = refs.current[i]
      if (!g) return
      st.v += (target * (0.85 + (i % 3) * 0.1) - st.v) * (1 - Math.pow(0.15, step))
      st.s += f.dir * st.v * step
      if (st.s > sampler.total) st.s -= sampler.total
      if (st.s < 0) st.s += sampler.total
      sampler.at(st.s, pos, dir)
      if (f.dir < 0) dir.negate()
      // keep right (UAE): offset to the right of travel
      const lane = f.kind === 'bus' || f.kind === 'truck' || f.kind === 'tanker' ? 1.9 : 1.6
      g.position.set(pos.x - dir.z * lane, 0, pos.z + dir.x * lane)
      g.rotation.y = Math.atan2(dir.x, dir.z)
      const fade = THREE.MathUtils.clamp(Math.min(st.s, sampler.total - st.s) / 10, 0, 1)
      g.scale.setScalar(Math.max(0.001, fade))
    })
  })

  return (
    <group>
      {fleet.map((f, i) => (
        <group key={i} ref={g => { refs.current[i] = g }}>
          {f.kind === 'car' || f.kind === 'pickup' ? (
            <>
              <mesh position={[0, 0.85, 0]} castShadow><boxGeometry args={[2.3, 1.1, 4.6]} /><meshStandardMaterial color={KIND_COLOR[f.kind]} roughness={0.4} metalness={0.3} /></mesh>
              <mesh position={[0, 1.8, f.kind === 'pickup' ? 0.6 : -0.2]}><boxGeometry args={[2, 0.9, f.kind === 'pickup' ? 1.8 : 2.4]} /><meshStandardMaterial color="#26323A" /></mesh>
            </>
          ) : f.kind === 'bus' ? (
            <>
              <mesh position={[0, 1.8, 0]} castShadow><boxGeometry args={[2.6, 2.8, 9.5]} /><meshStandardMaterial color={KIND_COLOR.bus} /></mesh>
              <mesh position={[0, 2.2, 0]}><boxGeometry args={[2.64, 0.9, 8.6]} /><meshStandardMaterial color="#20323A" /></mesh>
              <mesh position={[0, 1, 0]}><boxGeometry args={[2.64, 0.35, 9.5]} /><meshStandardMaterial color={C.green} /></mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 1.7, 3.6]} castShadow><boxGeometry args={[2.6, 2.6, 2.4]} /><meshStandardMaterial color="#F4F4F2" /></mesh>
              {f.kind === 'tanker'
                ? <mesh position={[0, 2, -1.4]} rotation={[Math.PI / 2, 0, 0]} castShadow><capsuleGeometry args={[1.25, 5.4, 4, 12]} /><meshStandardMaterial color={KIND_COLOR.tanker} metalness={0.5} roughness={0.3} /></mesh>
                : <mesh position={[0, 1.9, -1.4]} castShadow><boxGeometry args={[2.6, 2.8, 7.4]} /><meshStandardMaterial color={KIND_COLOR.truck} /></mesh>}
            </>
          )}
          {/* headlights (front = +z) and hazard lights */}
          {[-0.8, 0.8].map(x => <mesh key={`h${x}`} position={[x, 1, f.kind === 'bus' ? 4.8 : f.kind === 'car' || f.kind === 'pickup' ? 2.32 : 4.82]} material={head}><boxGeometry args={[0.5, 0.35, 0.1]} /></mesh>)}
          {[-1.05, 1.05].map(x => <mesh key={`z${x}`} position={[x, 1.2, f.kind === 'bus' ? -4.78 : f.kind === 'car' || f.kind === 'pickup' ? -2.32 : -5.12]} material={hazard}><boxGeometry args={[0.45, 0.35, 0.1]} /></mesh>)}
        </group>
      ))}
    </group>
  )
}

const FLEETS: Record<string, { kind: VehicleKind; at: number; dir: 1 | -1 }[]> = {
  MAR: [
    { kind: 'car', at: 0.08, dir: 1 }, { kind: 'truck', at: 0.3, dir: -1 }, { kind: 'pickup', at: 0.45, dir: 1 },
    { kind: 'tanker', at: 0.6, dir: -1 }, { kind: 'car', at: 0.18, dir: -1 }, { kind: 'bus', at: 0.75, dir: 1 },
  ],
  CMP: [{ kind: 'bus', at: 0.25, dir: 1 }, { kind: 'pickup', at: 0.6, dir: -1 }, { kind: 'car', at: 0.85, dir: -1 }],
  WPN: [{ kind: 'pickup', at: 0.55, dir: 1 }, { kind: 'pickup', at: 0.8, dir: -1 }],
  WPS: [{ kind: 'pickup', at: 0.35, dir: 1 }, { kind: 'truck', at: 0.7, dir: -1 }],
  WPW: [{ kind: 'pickup', at: 0.4, dir: -1 }, { kind: 'tanker', at: 0.75, dir: 1 }],
}

/** route traffic path: from inside the plant, through the gate, out along the trunk road */
function trafficPath(route: string): THREE.Vector3[] {
  const inside: Record<string, THREE.Vector3[]> = {
    MAR: [v3(-30, -56), v3(0, -56)], WPN: [v3(-30, -56), v3(0, -56)],
    CMP: [v3(40, 0)], WPS: [v3(40, 64), v3(0, 64)], WPW: [v3(-40, 0)],
  }
  const km = route === 'WPN'
    ? [...ROAD_NETWORK.MAR[0].slice(0, 3), ...ROAD_NETWORK.WPN[0].slice(1)]
    : ROAD_NETWORK[route][0]
  return [...inside[route], ...roadPoints(km)]
}

function routeLabelPoint(pts: THREE.Vector3[], r: number) {
  return pts.find(p => p.length() > r) ?? pts[pts.length - 1]
}

function RoutesAndGates({ snap, night, journeys }: { snap: Snapshot; night: boolean; journeys: boolean }) {
  const roads = useRoads()
  const decisions = useMemo(() => Object.fromEntries(snap.routes.map(r => [r.id, r.decision])) as Record<string, Decision>, [snap.routes])
  const paths = useMemo(() => Object.fromEntries(Object.keys(FLEETS).map(id => [id, trafficPath(id)])), [])
  const redZoneHeld = snap.alerts.some(a => a.access?.target === 'Red Zone boom barrier')
  const labels = useMemo(() => ROUTES.map(r => {
    const trunk = roads.find(x => x.id === `${r.id}-0`)!.pts
    return { id: r.id, at: r.id === 'CMP' ? trunk[Math.floor(trunk.length * 0.45)] : routeLabelPoint(trunk, r.id === 'MAR' ? 205 : 250) }
  }), [roads])

  return (
    <group>
      <Roads roads={roads} decisions={decisions} />
      {journeys ? (<>
        <Gate at={v3(0, -FZ)} out={v3(0, -1)} label="MAIN GATE" decision={decisions.MAR} main />
        <Gate at={v3(FX, 0)} out={v3(1, 0)} label="CAMP GATE" decision={decisions.CMP} />
        <Gate at={v3(0, FZ)} out={v3(0, 1)} label="SOUTH GATE · TRUCKS" decision={decisions.WPS} />
        <Gate at={v3(-FX, 0)} out={v3(-1, 0)} label="WEST GATE" decision={decisions.WPW} />
      </>) : (<>
        {/* the Red Zone boom barrier is on EBI today; the other gates can be added later */}
        <Gate at={v3(0, -FZ)} out={v3(0, -1)} label="RED ZONE BOOM BARRIER" decision={redZoneHeld ? 'stop' : 'go'} main />
        <Gate at={v3(FX, 0)} out={v3(1, 0)} label="SECURITY GATE 2" decision="go" />
        <Gate at={v3(0, FZ)} out={v3(0, 1)} label="SULPHUR GATE" decision="go" />
        <Gate at={v3(-FX, 0)} out={v3(-1, 0)} label="SECURITY GATE 1" decision="go" />
      </>)}
      {Object.entries(FLEETS).map(([id, fleet]) => (
        <Traffic key={id} pts={paths[id]} decision={decisions[id] ?? 'go'} fleet={fleet} night={night} />
      ))}
      {journeys && labels.map(l => {
        const r = snap.routes.find(x => x.id === l.id)!
        return (
          <group key={l.id} position={l.at}>
            <Html position={[0, 9, 0]} center distanceFactor={170} zIndexRange={[22, 0]}>
              <div className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-lg bg-white/95 shadow-md ring-1 ring-black/5 whitespace-nowrap">
                <span className="text-[9px] font-bold text-white px-1.5 py-0.5 rounded" style={{ background: DECISION_HEX[r.decision] }}>{DECISION_LABEL[r.decision]}</span>
                <span className="text-[10px] font-bold text-gray-900">{r.id}</span>
                <span className="text-[10px] text-gray-500">→ {r.to}</span>
              </div>
            </Html>
          </group>
        )
      })}
      {/* CCTV poles with a status LED */}
      {CAMERAS.map(c => {
        const cam = snap.cameras.find(x => x.id === c.id)
        const p = kmToScene(c.eastKm, c.northKm).add(new THREE.Vector3(6, 0, 0))
        const col = DECISION_HEX[cam?.decision ?? 'go']
        return (
          <group key={c.id} position={p}>
            <mesh position={[0, 4.5, 0]}><cylinderGeometry args={[0.18, 0.25, 9, 6]} /><meshStandardMaterial color={C.steel} /></mesh>
            <mesh position={[-0.6, 9, 0]} rotation={[0, 0, -0.2]}><boxGeometry args={[1.8, 0.8, 0.9]} /><meshStandardMaterial color="#F7F4EF" /></mesh>
            <mesh position={[0.5, 9.6, 0]}><sphereGeometry args={[0.45, 10, 8]} /><meshStandardMaterial color={col} emissive={col} emissiveIntensity={1.8} /></mesh>
          </group>
        )
      })}
    </group>
  )
}

/* ── the plant ──────────────────────────────────────────────────── */

function Plant({ snap, night }: { snap: Snapshot; night: boolean }) {
  return (
    <group>
      {/* concrete pad, unit plots */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow><planeGeometry args={[FX * 2, FZ * 2]} /><meshStandardMaterial color={C.pad} roughness={0.95} /></mesh>
      {[[-62, -42, 104, 74], [62, -46, 104, 82], [-62, 48, 104, 82], [62, 48, 104, 82]].map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.07, z]} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color={C.padDark} roughness={1} /></mesh>
      ))}
      <Fence />
      <LightPoles night={night} />

      {/* NW: inlet facilities + compression */}
      <SlugCatcher pos={[-96, 0, -78]} />
      <group position={[-58, 0, -40]}>
        <Block pos={[0, 0, 0]} size={[40, 10, 14]} color={C.terracotta} />
        {[-14, -5, 4, 13].map(x => <mesh key={x} position={[x, 14, 0]} castShadow><cylinderGeometry args={[0.8, 0.8, 8, 10]} /><meshStandardMaterial color={C.steel} /></mesh>)}
        <Label y={20} dark={false}>GAS COMPRESSION</Label>
      </group>
      <HVessel pos={[-96, 0, -40]} len={12} r={2.6} rotY={Math.PI / 2} />
      <HVessel pos={[-104, 0, -40]} len={12} r={2.6} rotY={Math.PI / 2} />

      {/* NE: gas-treating trains */}
      {[30, 52, 74, 96].map((x, i) => (
        <group key={x} position={[x, 0, -38]}>
          <Block pos={[0, 0, 0]} size={[17, 7, 22]} />
          <Column pos={[-4, 7.5, -5]} r={2.3} h={24 + (i % 2) * 6} />
          <Column pos={[4, 7.5, 4]} r={1.6} h={18 + (i % 3) * 3} />
          <mesh position={[5, 9, -7]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[1.4, 1.4, 8, 16]} /><meshStandardMaterial color={C.roof} /></mesh>
        </group>
      ))}
      <Admin night={night} />
      <Parking />

      {/* main pipe rack with air coolers */}
      <PipeRack from={-112} to={112} z={-16} />
      <FinFans x0={14} x1={108} z={-16} night={night} />

      {/* SW: utilities, storage, control */}
      <Sphere pos={[-100, 0, 20]} r={6} /><Sphere pos={[-100, 0, 40]} r={6} /><Sphere pos={[-84, 0, 30]} r={5} />
      <Tank pos={[-46, 0, 70]} r={8} h={12} /><Tank pos={[-24, 0, 70]} r={8} h={12} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-35, 0.09, 70]} receiveShadow><planeGeometry args={[46, 24]} /><meshStandardMaterial color="#CFC6B6" /></mesh>
      <Substation pos={[-100, 0, 72]} />
      <ControlRoom night={night} />
      <Windsock pos={[-12, 0, -84]} snap={snap} />

      {/* SE: sulphur recovery, yard, truck loading, condensate tanks */}
      <SulphurArea />
      <Tank pos={[86, 0, 22]} r={7} h={11} /><Tank pos={[106, 0, 22]} r={7} h={11} />

      {/* outside the fence */}
      <Flare pos={[-165, 0, 135]} night={night} />
      <mesh position={[-136.5, 1.2, 108]} rotation={[0, Math.atan2(40, 43), Math.PI / 2]}><cylinderGeometry args={[0.7, 0.7, 59, 8]} /><meshStandardMaterial color={C.pipe} /></mesh>
      <Helipad pos={[175, 0, -88]} snap={snap} />
      <SolarField pos={[-215, 0, -150]} />
      <Camp center={kmToScene(4.0, 0.4)} night={night} />
      <Dunes />
    </group>
  )
}

/* ── stations, well pads, muster points ─────────────────────────── */

function Anemometer({ speed }: { speed: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * (0.6 + speed / 6) })
  return (
    <group ref={g} position={[0, 13.2, 0]}>
      {[0, 1, 2].map(i => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
          <mesh position={[1.4, 0, 0]}><boxGeometry args={[2.8, 0.15, 0.15]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[2.8, 0, 0]}><sphereGeometry args={[0.45, 10, 8]} /><meshStandardMaterial color={C.roof} /></mesh>
        </group>
      ))}
    </group>
  )
}

function StationMast({ s, at, label }: { s: Snapshot['stations'][number]; at: THREE.Vector3; label: string }) {
  const ring = useRef<THREE.Mesh>(null)
  const color = s.stale ? '#94A3B8' : DEFAULT_ZONE_CONTROLS[s.zone].color
  useFrame(({ clock }) => {
    if (!ring.current) return
    const k = (clock.elapsedTime * 0.6) % 1
    ring.current.scale.setScalar(1 + k * 2.4)
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k)
  })
  return (
    <group position={at}>
      <mesh position={[0, 6.5, 0]} castShadow><cylinderGeometry args={[0.3, 0.35, 13, 8]} /><meshStandardMaterial color={C.steel} /></mesh>
      <mesh position={[0, 9, 0.6]} castShadow><boxGeometry args={[1.4, 1.8, 0.8]} /><meshStandardMaterial color={C.roof} /></mesh>
      <mesh position={[0, 11, -0.5]} rotation={[-0.6, 0, 0]}><boxGeometry args={[1.6, 0.1, 1.1]} /><meshStandardMaterial color="#1F3A5A" /></mesh>
      <Anemometer speed={s.windKmh} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]}><ringGeometry args={[2.6, 3.3, 40]} /><meshBasicMaterial color={color} /></mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}><ringGeometry args={[2.6, 3.1, 40]} /><meshBasicMaterial color={color} transparent opacity={0.5} /></mesh>
      <Html position={[0, 19, 0]} center distanceFactor={170} zIndexRange={[20, 0]}>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/95 shadow-md ring-1 ring-black/5 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full" style={{ background: color }} />
          <span className="text-[10px] font-bold text-gray-900">{s.id}</span>
          <span className="text-[10px] text-gray-500">{label}</span>
        </div>
      </Html>
    </group>
  )
}

function WellPad({ s, dust }: { s: Snapshot['stations'][number]; dust: boolean }) {
  const dist = Math.hypot(s.eastKm, s.northKm)
  const at = kmToScene(s.eastKm, s.northKm)
  return (
    <group>
      <group position={at}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} receiveShadow><planeGeometry args={[26, 26]} /><meshStandardMaterial color={C.pad} /></mesh>
        {[[4, 4], [-3, 6]].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, 2.5, 0]} castShadow><cylinderGeometry args={[0.8, 1, 5, 10]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>
            <mesh position={[0, 5.4, 0]} castShadow><boxGeometry args={[2.6, 0.8, 0.8]} /><meshStandardMaterial color={C.roof} /></mesh>
          </group>
        ))}
        <HVessel pos={[6, 0, -6]} len={5} r={1.2} />
        <Block pos={[-6, 0, -7]} size={[5, 3, 4]} color={C.terracotta} />
      </group>
      <StationMast s={s} at={at.clone().add(new THREE.Vector3(-8, 0, 3))} label={s.stale ? `${dist.toFixed(0)} km · offline` : dust ? `${dist.toFixed(0)} km · ${formatVis(s.visM)}` : `${dist.toFixed(0)} km · ${s.twl} W/m²`} />
    </group>
  )
}

function Muster({ snap, show }: { snap: Snapshot; show: boolean }) {
  if (!show) return null
  return (
    <>
      {MUSTER_POINTS.map(m => {
        const st = snap.muster.find(x => x.id === m.id)!
        const color = st.status === 'upwind' ? '#00D15A' : st.status === 'crosswind' ? '#F59E0B' : '#EF4444'
        // nudge off the access roads
        const at = kmToScene(m.eastKm + (m.eastKm === 0 ? 0.16 : 0), m.northKm + (m.northKm === 0 ? -0.15 : 0))
        return (
          <group key={m.id} position={at}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}><circleGeometry args={[8, 32]} /><meshBasicMaterial color={color} transparent opacity={0.45} /></mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.35, 0]}><ringGeometry args={[7.4, 8.2, 32]} /><meshBasicMaterial color={color} /></mesh>
            <Html position={[0, 6, 0]} center distanceFactor={170} zIndexRange={[20, 0]}>
              <div className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white whitespace-nowrap shadow" style={{ background: color }}>
                {m.id} · {st.status === 'upwind' ? 'USE' : st.status === 'crosswind' ? 'CAUTION' : 'AVOID'}
              </div>
            </Html>
          </group>
        )
      })}
    </>
  )
}

function H2SPlume({ snap, show }: { snap: Snapshot; show: boolean }) {
  const mesh = useRef<THREE.Mesh>(null)
  const dir = downwind(snap.plant.windDir)
  const len = 220 + snap.plant.windKmh * 2.4
  useFrame(({ clock }) => {
    if (!mesh.current) return
    ;(mesh.current.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(clock.elapsedTime * 2) * 0.05
  })
  if (!show) return null
  const origin = new THREE.Vector3(46, 6, 38)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate())
  return (
    <group position={origin.clone().add(dir.clone().multiplyScalar(len / 2))} quaternion={quat}>
      <mesh ref={mesh}>
        <coneGeometry args={[len * 0.32, len, 32, 1, true]} />
        <meshBasicMaterial color="#C8E03A" transparent opacity={0.25} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ── dust: approaching wall + particles ─────────────────────────── */

function DustWall({ snap }: { snap: Snapshot }) {
  const tex = useMemo(() => makeDustWallTexture(), [])
  const group = useRef<THREE.Group>(null)
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  const storm = snap.storm
  const visible = !!storm && (storm.phase === 'approaching' || (storm.phase === 'clear' && storm.etaHours != null && storm.frontKm < 420))
  const dist = storm ? 170 + Math.max(0, storm.frontKm) * 1.05 : 9999
  const from = new THREE.Vector3(Math.sin((STORM.fromDeg * Math.PI) / 180), 0, -Math.cos((STORM.fromDeg * Math.PI) / 180))

  useFrame(({ clock }, dt) => {
    if (!group.current) return
    const targetPos = from.clone().multiplyScalar(dist)
    group.current.position.lerp(targetPos, 1 - Math.pow(0.05, dt))
    mats.current.forEach((m, i) => {
      if (!m.map) return
      m.map.offset.x = clock.elapsedTime * (0.004 + i * 0.002)
      m.opacity += ((visible ? 0.95 - i * 0.18 : 0) - m.opacity) * (1 - Math.pow(0.05, dt))
    })
  })

  return (
    <group ref={group} position={from.clone().multiplyScalar(dist)} rotation={[0, Math.atan2(from.x, from.z), 0]}>
      {[0, 1, 2].map(i => (
        <mesh key={i} position={[0, 80 + i * 10, i * 24]}>
          <planeGeometry args={[2200, 190 + i * 40]} />
          <meshBasicMaterial ref={m => { if (m) mats.current[i] = m }} map={tex} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} color={i === 0 ? '#C99868' : '#B48452'} />
        </mesh>
      ))}
    </group>
  )
}

function DustParticles({ snap }: { snap: Snapshot }) {
  const N = 9000, SPAN = 1000
  const tex = useMemo(() => makeDotTexture(), [])
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => {
    const a = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      a[i * 3] = (Math.random() - 0.5) * SPAN
      a[i * 3 + 1] = Math.pow(Math.random(), 1.8) * 100
      a[i * 3 + 2] = (Math.random() - 0.5) * SPAN
    }
    return a
  }, [])
  const dustF = THREE.MathUtils.clamp(Math.log10(Math.max(1, snap.plant.maxDust) / 150) / 2, 0, 1)
  const wind = downwind(snap.plant.windDir).multiplyScalar(Math.max(4, snap.plant.windKmh) * 0.9)

  useFrame(({ clock }, dt) => {
    const pts = ref.current
    if (!pts) return
    const arr = (pts.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array
    const t = clock.elapsedTime, h = SPAN / 2
    for (let i = 0; i < N; i++) {
      const ix = i * 3
      arr[ix] += (wind.x + Math.sin(t + i) * 2) * dt
      arr[ix + 1] += Math.sin(t * 0.7 + i * 0.3) * dt * 1.5
      arr[ix + 2] += (wind.z + Math.cos(t + i * 1.3) * 2) * dt
      if (arr[ix] > h) arr[ix] -= SPAN; else if (arr[ix] < -h) arr[ix] += SPAN
      if (arr[ix + 2] > h) arr[ix + 2] -= SPAN; else if (arr[ix + 2] < -h) arr[ix + 2] += SPAN
    }
    pts.geometry.attributes.position.needsUpdate = true
    const m = pts.material as THREE.PointsMaterial
    m.opacity += ((0.04 + dustF * 0.6) - m.opacity) * (1 - Math.pow(0.05, dt))
    m.size = 2.4 + dustF * 2.8
  })

  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial map={tex} color="#C99A63" size={2.5} sizeAttenuation transparent opacity={0.1} depthWrite={false} />
    </points>
  )
}

/* ── camera: intro glide, then orbit ────────────────────────────── */

const CAM_FROM: P3 = [-40, 980, 760]
const CAM_TO: P3 = [262, 142, 348]
const LOOK: P3 = [0, 10, 10]
const GLIDE_S = 3.2

function CameraRig({ introKey, autoRotate }: { introKey: number; autoRotate: boolean }) {
  const { camera } = useThree()
  const controls = useRef<OrbitControlsImpl>(null)
  const t0 = useRef<number | null>(null)
  const from = useMemo(() => new THREE.Vector3(...CAM_FROM), [])
  const to = useMemo(() => new THREE.Vector3(...CAM_TO), [])
  const look = useMemo(() => new THREE.Vector3(...LOOK), [])

  useEffect(() => { t0.current = null; camera.position.copy(from); camera.lookAt(look) }, [introKey, camera, from, look])

  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime
    const k = Math.min(1, (clock.elapsedTime - t0.current) / GLIDE_S)
    if (k < 1) {
      // ease-out only: the glide starts at full speed so it continues the map's motion without a pause
      const e = 1 - Math.pow(1 - k, 3)
      camera.position.lerpVectors(from, to, e)
      camera.lookAt(look)
      if (controls.current) { controls.current.enabled = false; controls.current.target.copy(look) }
    } else if (controls.current && !controls.current.enabled) {
      camera.position.copy(to)
      controls.current.target.copy(look)
      controls.current.enabled = true
      controls.current.update()
    }
  })

  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={60} maxDistance={1400}
    maxPolarAngle={Math.PI / 2.15} autoRotate={autoRotate} autoRotateSpeed={0.35} />
}

/* ── scene root ─────────────────────────────────────────────────── */

/* stable object: a new camera prop on every render can make r3f re-apply it */
const CAMERA = { fov: 38, near: 1, far: 7000, position: CAM_FROM }

export default function PlantScene({ snap, introKey, showH2S, autoRotate, features = EDITION_FEATURES.scope }: {
  snap: Snapshot; introKey: number; showH2S: boolean; autoRotate: boolean; features?: Features
}) {
  const sand = useMemo(() => (typeof document !== 'undefined' ? makeSandTexture() : null), [])
  const hr = hourOfDay(snap.time)
  const night = hr < 6 || hr >= 18.5
  const plantStations = snap.stations.filter(s => s.area === 'Main plant')
  const pads = snap.stations.filter(s => s.area === 'Well pad')

  return (
    <Canvas shadows dpr={[1, 1.75]} camera={CAMERA} gl={{ antialias: true }}>
      <Atmosphere snap={snap} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial map={sand ?? undefined} color={C.sand} roughness={1} />
      </mesh>
      <Plant snap={snap} night={night} />
      <RoutesAndGates snap={snap} night={night} journeys={features.journeys} />
      {plantStations.map(s => (
        <StationMast key={s.id} s={s} at={kmToScene(s.eastKm, s.northKm)} label={s.stale ? 'offline' : `${s.twl} W/m²`} />
      ))}
      {pads.map(s => <WellPad key={s.id} s={s} dust={features.dustStorm} />)}
      <Muster snap={snap} show={showH2S} />
      <H2SPlume snap={snap} show={showH2S} />
      <DustWall snap={snap} />
      <DustParticles snap={snap} />
      <CameraRig introKey={introKey} autoRotate={autoRotate} />
    </Canvas>
  )
}
