'use client'

/* ──────────────────────────────────────────────────────────────────
   3D digital twin of the desert gas plant (stylised, procedural).
   1 scene unit = 10 m.  +x = east, −z = north.
────────────────────────────────────────────────────────────────── */

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { Snapshot } from '@/lib/wm/snapshot'
import { DEFAULT_ZONE_CONTROLS, MUSTER_POINTS } from '@/lib/wm/config'
import { formatVis } from '@/lib/wm/physics'
import { STORM } from '@/lib/wm/storm'

const C = {
  sand: '#E9D6B4',
  pad: '#E7E3DC',
  terracotta: '#D8A487',
  terracottaDark: '#C48C6E',
  roof: '#F7F4EF',
  steel: '#CDD3DA',
  pipe: '#B8C0C9',
  road: '#A79F94',
  sulphur: '#F1CF3B',
  green: '#00D15A',
  dark: '#0C2A1F',
}

/* ── helpers ────────────────────────────────────────────────────── */

const toScene = (eastKm: number, northKm: number) => new THREE.Vector3(eastKm * 100, 0, -northKm * 100)
/** unit vector pointing where the wind blows TO (scene coords) */
function downwind(dirFromDeg: number) {
  const r = ((dirFromDeg + 180) * Math.PI) / 180
  return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r))
}
function hourOfDay(time: string) { return Number(time.slice(11, 13)) + Number(time.slice(14, 16)) / 60 }
const smooth = (t: number) => t * t * (3 - 2 * t)

function makeSandTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = C.sand; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const v = Math.random()
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(150,110,60,0.05)'
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 1 + Math.random() * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(60, 60)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeDustWallTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256
  const g = c.getContext('2d')!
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
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeDotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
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
    sun.current?.position.set(Math.cos(a) * 400, Math.max(60, Math.sin(a) * 500), 180)
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#FFF6E8', '#B89B74', 0.9]} />
      <directionalLight ref={sun} castShadow position={[300, 400, 180]} intensity={2.2} color="#FFF1DC"
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-left={-220} shadow-camera-right={220} shadow-camera-top={220} shadow-camera-bottom={-220}
        shadow-camera-far={1400} shadow-bias={-0.0004} />
    </>
  )
}

/* ── plant geometry ─────────────────────────────────────────────── */

function Block({ pos, size, color = C.terracotta, roof = true }: { pos: [number, number, number]; size: [number, number, number]; color?: string; roof?: boolean }) {
  return (
    <group position={pos}>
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

function Column({ pos, r, h }: { pos: [number, number, number]; r: number; h: number }) {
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

function PipeRack({ from, to, z }: { from: number; to: number; z: number }) {
  const len = to - from
  const posts = Math.floor(len / 9)
  return (
    <group position={[from, 0, z]}>
      {Array.from({ length: posts + 1 }, (_, i) => (
        <group key={i} position={[i * 9, 0, 0]}>
          <mesh position={[0, 4, -3]} castShadow><boxGeometry args={[0.6, 8, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[0, 4, 3]} castShadow><boxGeometry args={[0.6, 8, 0.6]} /><meshStandardMaterial color={C.steel} /></mesh>
          <mesh position={[0, 8, 0]} castShadow><boxGeometry args={[0.6, 0.5, 6.6]} /><meshStandardMaterial color={C.steel} /></mesh>
        </group>
      ))}
      {[-2.2, -0.9, 0.4, 1.7].map((dz, i) => (
        <mesh key={i} position={[len / 2, 8.75, dz]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.45 + (i % 2) * 0.2, 0.45 + (i % 2) * 0.2, len, 10]} />
          <meshStandardMaterial color={i === 2 ? C.terracottaDark : C.pipe} metalness={0.3} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function Tank({ pos, r = 9, h = 13 }: { pos: [number, number, number]; r?: number; h?: number }) {
  return (
    <group position={pos}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow><cylinderGeometry args={[r, r, h, 32]} /><meshStandardMaterial color={C.roof} roughness={0.55} /></mesh>
      <mesh position={[0, h * 0.8, 0]}><cylinderGeometry args={[r * 1.01, r * 1.01, 1.1, 32]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.15} /></mesh>
      <mesh position={[0, h + 0.8, 0]} castShadow><cylinderGeometry args={[r * 0.2, r, 1.6, 32]} /><meshStandardMaterial color={C.roof} /></mesh>
    </group>
  )
}

function Sphere({ pos }: { pos: [number, number, number] }) {
  return (
    <group position={pos}>
      {[[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]].map(([x, z], i) => (
        <mesh key={i} position={[x, 3.5, z]} castShadow><cylinderGeometry args={[0.4, 0.4, 7, 8]} /><meshStandardMaterial color={C.steel} /></mesh>
      ))}
      <mesh position={[0, 11, 0]} castShadow receiveShadow><sphereGeometry args={[6.5, 32, 20]} /><meshStandardMaterial color={C.roof} roughness={0.4} metalness={0.1} /></mesh>
    </group>
  )
}

function Flare({ pos, night }: { pos: [number, number, number]; night: boolean }) {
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
      <mesh position={[0, 35, 0]} castShadow><cylinderGeometry args={[0.9, 1.4, 70, 12]} /><meshStandardMaterial color={C.steel} /></mesh>
      {[12, 30, 48].map(y => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[1.6, 1.6, 0.6, 12]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>)}
      <mesh ref={flame} position={[0, 74, 0]}>
        <coneGeometry args={[2.2, 8, 12]} />
        <meshBasicMaterial color="#FF8A1F" transparent opacity={0.9} />
      </mesh>
      <pointLight ref={light} position={[0, 76, 0]} color="#FF9A3C" distance={160} decay={1.6} />
    </group>
  )
}

function ControlRoom({ night }: { night: boolean }) {
  return (
    <group position={[-30, 0, 42]}>
      <Block pos={[0, 0, 0]} size={[30, 9, 15]} color={C.terracotta} />
      <mesh position={[0, 5, 7.6]}><boxGeometry args={[26, 2.2, 0.3]} /><meshStandardMaterial color="#1B2B33" emissive={night ? '#FFD9A0' : '#000000'} emissiveIntensity={night ? 1.2 : 0} /></mesh>
      <mesh position={[0, 9.9, 7.9]}><boxGeometry args={[12, 1, 0.3]} /><meshStandardMaterial color={C.green} emissive={C.green} emissiveIntensity={0.8} /></mesh>
      <Html position={[0, 15, 0]} center distanceFactor={160} zIndexRange={[10, 0]}>
        <div className="px-2 py-0.5 rounded-md bg-[#0C2A1F] text-[#00D15A] text-[10px] font-bold whitespace-nowrap shadow">CONTROL ROOM · ERT</div>
      </Html>
    </group>
  )
}

function Plant({ night }: { night: boolean }) {
  return (
    <group>
      {/* concrete pad + fence */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow><planeGeometry args={[150, 118]} /><meshStandardMaterial color={C.pad} roughness={0.95} /></mesh>
      {[[0, -59, 150, 0.4], [0, 59, 150, 0.4], [-75, 0, 0.4, 118], [75, 0, 0.4, 118]].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 1.2, z]}><boxGeometry args={[w, 2.4, d]} /><meshStandardMaterial color="#9AA3AC" transparent opacity={0.55} /></mesh>
      ))}

      {/* gas-treating trains */}
      {[-28, 0, 28].map((x, i) => (
        <group key={i} position={[x, 0, -18]}>
          <Block pos={[0, 0, 0]} size={[18, 7, 26]} />
          <Column pos={[-5, 7.5, -6]} r={2.2} h={26 + i * 4} />
          <Column pos={[4, 7.5, 4]} r={1.7} h={20} />
          <mesh position={[6, 9, -8]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[1.5, 1.5, 9, 16]} /><meshStandardMaterial color={C.roof} /></mesh>
        </group>
      ))}
      <PipeRack from={-50} to={50} z={6} />
      <PipeRack from={-50} to={-10} z={-40} />

      {/* storage & spheres */}
      <Tank pos={[52, 0, -30]} /><Tank pos={[52, 0, -8]} r={7} h={11} />
      <Sphere pos={[-58, 0, -28]} /><Sphere pos={[-58, 0, -6]} />

      {/* sulphur recovery & yard */}
      <group position={[42, 0, 32]}>
        <Block pos={[-10, 0, 0]} size={[14, 6, 12]} color={C.terracottaDark} />
        <Column pos={[-10, 6.5, 0]} r={1.4} h={22} />
        {[[6, 0, 9], [14, 2, 7], [10, -6, 8]].map(([x, z, s], i) => (
          <mesh key={i} position={[x, s / 3, z]} castShadow receiveShadow><boxGeometry args={[s, (s * 2) / 3, s]} /><meshStandardMaterial color={C.sulphur} roughness={0.9} /></mesh>
        ))}
      </group>

      <ControlRoom night={night} />
      <Flare pos={[-66, 0, 48]} night={night} />

      {/* roads */}
      {[[0, -150, 10, 180], [150, 30, 190, 9], [-160, 0, 170, 8], [0, 160, 8, 200]].map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.08, z]} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color={C.road} roughness={1} /></mesh>
      ))}
      {/* accommodation camp (east) */}
      {Array.from({ length: 8 }, (_, i) => (
        <Block key={i} pos={[205 + (i % 4) * 16, 0, 12 + Math.floor(i / 4) * 18]} size={[12, 4, 8]} color="#E6CBB8" />
      ))}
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
      <Anemometer speed={s.windKmh} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}><ringGeometry args={[2.6, 3.3, 40]} /><meshBasicMaterial color={color} /></mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]}><ringGeometry args={[2.6, 3.1, 40]} /><meshBasicMaterial color={color} transparent opacity={0.5} /></mesh>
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

function WellPad({ s }: { s: Snapshot['stations'][number] }) {
  const dist = Math.hypot(s.eastKm, s.northKm)
  const dir = new THREE.Vector3(s.eastKm, 0, -s.northKm).normalize()
  const at = dir.clone().multiplyScalar(290 + (dist - 7) * 8)
  return (
    <group>
      <group position={at}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} receiveShadow><planeGeometry args={[22, 22]} /><meshStandardMaterial color={C.pad} /></mesh>
        <mesh position={[4, 2.5, 4]} castShadow><cylinderGeometry args={[0.8, 1, 5, 10]} /><meshStandardMaterial color={C.terracottaDark} /></mesh>
        <mesh position={[4, 5.4, 4]} castShadow><boxGeometry args={[2.6, 0.8, 0.8]} /><meshStandardMaterial color={C.roof} /></mesh>
      </group>
      <StationMast s={s} at={at.clone().add(new THREE.Vector3(-5, 0, -5))} label={`${dist.toFixed(0)} km · ${formatVis(s.visM)}`} />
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
        const at = toScene(m.eastKm * 0.85, m.northKm * 0.85)
        return (
          <group key={m.id} position={at}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}><circleGeometry args={[7, 32]} /><meshBasicMaterial color={color} transparent opacity={0.45} /></mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.35, 0]}><ringGeometry args={[6.4, 7.2, 32]} /><meshBasicMaterial color={color} /></mesh>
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
  const len = 180 + snap.plant.windKmh * 2
  useFrame(({ clock }) => {
    if (!mesh.current) return
    ;(mesh.current.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(clock.elapsedTime * 2) * 0.05
  })
  if (!show) return null
  const origin = new THREE.Vector3(32, 6, 32)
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
  const dist = storm ? 110 + Math.max(0, storm.frontKm) * 1.05 : 9999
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
          <planeGeometry args={[1800, 190 + i * 40]} />
          <meshBasicMaterial ref={m => { if (m) mats.current[i] = m }} map={tex} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} color={i === 0 ? '#C99868' : '#B48452'} />
        </mesh>
      ))}
    </group>
  )
}

function DustParticles({ snap }: { snap: Snapshot }) {
  const N = 7000
  const tex = useMemo(() => makeDotTexture(), [])
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => {
    const a = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      a[i * 3] = (Math.random() - 0.5) * 700
      a[i * 3 + 1] = Math.pow(Math.random(), 1.8) * 90
      a[i * 3 + 2] = (Math.random() - 0.5) * 700
    }
    return a
  }, [])
  const dustF = THREE.MathUtils.clamp(Math.log10(Math.max(1, snap.plant.maxDust) / 150) / 2, 0, 1)
  const wind = downwind(snap.plant.windDir).multiplyScalar(Math.max(4, snap.plant.windKmh) * 0.9)

  useFrame(({ clock }, dt) => {
    const pts = ref.current
    if (!pts) return
    const arr = (pts.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array
    const t = clock.elapsedTime
    for (let i = 0; i < N; i++) {
      const ix = i * 3
      arr[ix] += (wind.x + Math.sin(t + i) * 2) * dt
      arr[ix + 1] += Math.sin(t * 0.7 + i * 0.3) * dt * 1.5
      arr[ix + 2] += (wind.z + Math.cos(t + i * 1.3) * 2) * dt
      if (arr[ix] > 350) arr[ix] -= 700; else if (arr[ix] < -350) arr[ix] += 700
      if (arr[ix + 2] > 350) arr[ix + 2] -= 700; else if (arr[ix + 2] < -350) arr[ix + 2] += 700
    }
    pts.geometry.attributes.position.needsUpdate = true
    const m = pts.material as THREE.PointsMaterial
    m.opacity += ((0.04 + dustF * 0.6) - m.opacity) * (1 - Math.pow(0.05, dt))
    m.size = 2.2 + dustF * 2.5
  })

  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial map={tex} color="#C99A63" size={2.5} sizeAttenuation transparent opacity={0.1} depthWrite={false} />
    </points>
  )
}

/* ── camera: intro dolly, then orbit ────────────────────────────── */

function CameraRig({ introKey, autoRotate }: { introKey: number; autoRotate: boolean }) {
  const { camera } = useThree()
  const controls = useRef<OrbitControlsImpl>(null)
  const t0 = useRef<number | null>(null)
  const from = useMemo(() => new THREE.Vector3(-60, 760, 620), [])
  const to = useMemo(() => new THREE.Vector3(235, 112, 290), [])

  useEffect(() => { t0.current = null; camera.position.copy(from) }, [introKey, camera, from])

  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime
    const k = Math.min(1, (clock.elapsedTime - t0.current) / 3.6)
    if (k < 1) {
      camera.position.lerpVectors(from, to, smooth(smooth(k)))
      camera.lookAt(0, 12, 0)
      if (controls.current) { controls.current.enabled = false; controls.current.target.set(0, 12, 0) }
    } else if (controls.current && !controls.current.enabled) {
      camera.position.copy(to)
      controls.current.target.set(0, 12, 0)
      controls.current.enabled = true
      controls.current.update()
    }
  })

  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={70} maxDistance={1100}
    maxPolarAngle={Math.PI / 2.15} autoRotate={autoRotate} autoRotateSpeed={0.35} />
}

/* ── scene root ─────────────────────────────────────────────────── */

/* stable object: a new camera prop on every render can make r3f re-apply it */
const CAMERA = { fov: 38, near: 1, far: 6000, position: [-60, 760, 620] as [number, number, number] }

export default function PlantScene({ snap, introKey, showH2S, autoRotate }: {
  snap: Snapshot; introKey: number; showH2S: boolean; autoRotate: boolean
}) {
  const sand = useMemo(() => (typeof document !== 'undefined' ? makeSandTexture() : null), [])
  const hr = hourOfDay(snap.time)
  const night = hr < 6 || hr >= 18.5
  const plantStations = snap.stations.filter(s => s.area === 'Main plant')
  const pads = snap.stations.filter(s => s.area === 'Well pad')

  return (
    <Canvas shadows dpr={[1, 1.75]} camera={CAMERA}
      gl={{ antialias: true }}>
      <Atmosphere snap={snap} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial map={sand ?? undefined} color={C.sand} roughness={1} />
      </mesh>
      <Plant night={night} />
      {plantStations.map(s => (
        <StationMast key={s.id} s={s} at={toScene(s.eastKm * 0.92, s.northKm * 0.92)} label={s.stale ? 'offline' : `${s.twl} W/m²`} />
      ))}
      {pads.map(s => <WellPad key={s.id} s={s} />)}
      <Muster snap={snap} show={showH2S} />
      <H2SPlume snap={snap} show={showH2S} />
      <DustWall snap={snap} />
      <DustParticles snap={snap} />
      <CameraRig introKey={introKey} autoRotate={autoRotate} />
    </Canvas>
  )
}
