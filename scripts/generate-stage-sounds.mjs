// Generates the room-screen cues and act music beds from code, so every file is our own work.
// Usage: node scripts/generate-stage-sounds.mjs  (needs `lame` on PATH to encode MP3)
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 22050
const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio')

const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 * 2 - 1 }
const env = (t, attack, release, length) => Math.min(1, t / attack) * Math.min(1, Math.max(0, (length - t) / release))

function render(seconds, sample) {
  const data = new Float32Array(Math.round(seconds * RATE))
  for (let i = 0; i < data.length; i += 1) data[i] = sample(i / RATE)
  let peak = 0
  for (const value of data) peak = Math.max(peak, Math.abs(value))
  if (peak > 0) for (let i = 0; i < data.length; i += 1) data[i] = data[i] / peak * 0.9
  return data
}

function writeMp3(relative, data) {
  const wav = join(out, `${relative}.wav`)
  const pcm = Buffer.alloc(44 + data.length * 2)
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + data.length * 2, 4); pcm.write('WAVE', 8); pcm.write('fmt ', 12)
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(RATE, 24)
  pcm.writeUInt32LE(RATE * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(data.length * 2, 40)
  data.forEach((value, index) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + index * 2))
  mkdirSync(dirname(wav), { recursive: true })
  writeFileSync(wav, pcm)
  execFileSync('lame', ['--quiet', '-m', 'm', '-b', '64', wav, join(out, `${relative}.mp3`)])
  rmSync(wav)
}

const noise = seeded(7)
const sine = (f, t) => Math.sin(2 * Math.PI * f * t)

const cues = {
  act: render(1.4, (t) => (sine(80 + 320 * Math.min(1, t / 0.9) ** 2, t) * 0.6 + noise() * 0.25 * Math.max(0, 1 - t / 0.9)) * env(t, 0.05, 0.4, 1.4) + (t > 0.9 ? sine(55, t) * Math.exp(-(t - 0.9) * 6) : 0)),
  evidence: render(0.9, (t) => (sine(880, t) + 0.6 * sine(1320, t) * (t > 0.12 ? 1 : 0)) * Math.exp(-t * 5)),
  verdict: render(1.9, (t) => (sine(49, t) * 1.2 + noise() * 0.4 * Math.exp(-t * 18)) * Math.exp(-t * 2.2) + (sine(196, t) + sine(233, t) + sine(294, t)) * 0.25 * env(t, 0.02, 1.2, 1.9)),
  tick: render(0.16, (t) => (sine(1800, t) * 0.7 + noise() * 0.3) * Math.exp(-t * 45)),
  reveal: render(3.2, (t) => (t < 2.8 ? (sine(110 + 440 * (t / 2.8) ** 3, t) * 0.5 + noise() * 0.2 * (t / 2.8)) * (t / 2.8) : 0) + (t >= 2.8 ? (sine(41, t) + noise() * 0.5 * Math.exp(-(t - 2.8) * 20)) * Math.exp(-(t - 2.8) * 5) : 0)),
}

// One 16-second loop per act: a low drone plus a pulse whose tempo follows the tension of the act.
const beds = { lobby: [70, 55], role_reveal: [60, 49], briefing: [64, 52], discovery: [90, 55], comparison: [100, 62], pressure: [120, 58], deliberation: [80, 52], final_vote: [110, 49], reveal: [56, 41] }
function bed(bpm, root) {
  const beat = 60 / bpm
  return render(16, (t) => {
    const phase = (t % beat) / beat
    const pulse = sine(root * 2, t) * Math.exp(-phase * 9) * 0.5
    const drone = (sine(root, t) + 0.5 * sine(root * 1.5, t) + 0.25 * sine(root * 2.01, t)) * 0.35 * (0.8 + 0.2 * sine(0.125, t))
    const edge = Math.min(1, t / 0.05, (16 - t) / 0.05)
    return (drone + pulse) * edge
  })
}

for (const [name, data] of Object.entries(cues)) writeMp3(`sfx/${name}`, data)
for (const [phase, [bpm, root]] of Object.entries(beds)) writeMp3(`music/${phase}`, bed(bpm, root))

const manifest = {
  cues: Object.fromEntries(Object.keys(cues).map((name) => [name, `sfx/${name}.mp3`])),
  music: Object.fromEntries(Object.keys(beds).map((phase) => [phase, `music/${phase}.mp3`])),
}
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`Stage sounds written to ${out}`)
