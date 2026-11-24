/**
 * Minimal QR encoder: byte mode, error correction M, versions 1–10, fixed mask selection by penalty.
 * Enough for join links; avoids a runtime dependency and works offline.
 */
const EC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346]
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, x = 1; i < 255; i += 1) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d }
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0)

function ecBytes(data: number[], count: number): number[] {
  let gen = [1]
  for (let i = 0; i < count; i += 1) {
    const next = new Array<number>(gen.length + 1).fill(0)
    gen.forEach((value, j) => { next[j] ^= value; next[j + 1] ^= mul(value, EXP[i]) })
    gen = next
  }
  const rest = [...data, ...new Array<number>(count).fill(0)]
  for (let i = 0; i < data.length; i += 1) {
    const factor = rest[i]
    if (factor) gen.forEach((value, j) => { rest[i + j] ^= mul(value, factor) })
  }
  return rest.slice(data.length)
}

function codewords(text: string): { version: number; words: number[] } {
  const bytes = [...new TextEncoder().encode(text)]
  const version = TOTAL.findIndex((total, i) => total - EC_PER_BLOCK[i] * BLOCKS[i] >= bytes.length + (i >= 9 ? 3 : 2)) + 1
  if (!version) throw new Error('QR_TEXT_TOO_LONG')
  const i = version - 1
  const capacity = TOTAL[i] - EC_PER_BLOCK[i] * BLOCKS[i]
  const bits: number[] = []
  const push = (value: number, length: number) => { for (let b = length - 1; b >= 0; b -= 1) bits.push((value >> b) & 1) }
  push(4, 4); push(bytes.length, version >= 10 ? 16 : 8); bytes.forEach((byte) => push(byte, 8))
  push(0, Math.min(4, capacity * 8 - bits.length))
  while (bits.length % 8) bits.push(0)
  const data: number[] = []
  for (let b = 0; b < bits.length; b += 8) data.push(parseInt(bits.slice(b, b + 8).join(''), 2))
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad)
  const short = Math.floor(capacity / BLOCKS[i])
  const longFrom = BLOCKS[i] - (capacity % BLOCKS[i])
  const blocks: number[][] = []
  for (let b = 0, at = 0; b < BLOCKS[i]; b += 1) { const size = short + (b >= longFrom ? 1 : 0); blocks.push(data.slice(at, at + size)); at += size }
  const ecs = blocks.map((block) => ecBytes(block, EC_PER_BLOCK[i]))
  const words: number[] = []
  for (let n = 0; n <= short; n += 1) blocks.forEach((block) => { if (n < block.length) words.push(block[n]) })
  for (let n = 0; n < EC_PER_BLOCK[i]; n += 1) ecs.forEach((ec) => words.push(ec[n]))
  return { version, words }
}

const MASKS: ReadonlyArray<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

function bch(value: number, poly: number, shift: number): number {
  const width = poly.toString(2).length
  let rest = value << shift
  while (rest.toString(2).length >= width && rest) rest ^= poly << (rest.toString(2).length - width)
  return (value << shift) | rest
}

function penalty(m: boolean[][]): number {
  const n = m.length
  let score = 0
  const line = (get: (i: number) => boolean) => {
    for (let i = 0, run = 0; i < n; i += 1) { run = i && get(i) === get(i - 1) ? run + 1 : 1; if (run === 5) score += 3; else if (run > 5) score += 1 }
    for (let i = 0; i + 10 < n; i += 1) {
      const s = Array.from({ length: 11 }, (_, k) => (get(i + k) ? '1' : '0')).join('')
      if (s === '10111010000' || s === '00001011101') score += 40
    }
  }
  let dark = 0
  for (let a = 0; a < n; a += 1) {
    line((i) => m[a][i]); line((i) => m[i][a])
    for (let b = 0; b < n; b += 1) {
      if (m[a][b]) dark += 1
      if (a && b && m[a][b] === m[a - 1][b] && m[a][b] === m[a][b - 1] && m[a][b] === m[a - 1][b - 1]) score += 3
    }
  }
  return score + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10
}

export function qrMatrix(text: string): boolean[][] {
  const { version, words } = codewords(text)
  const n = version * 4 + 17
  const base: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null))
  const square = (r: number, c: number, reach: number, dark: (d: number) => boolean) => {
    for (let y = -reach; y <= reach; y += 1) for (let x = -reach; x <= reach; x += 1) {
      if (base[r + y]?.[c + x] !== undefined) base[r + y][c + x] = dark(Math.max(Math.abs(x), Math.abs(y)))
    }
  }
  ;[[3, 3], [3, n - 4], [n - 4, 3]].forEach(([r, c]) => square(r, c, 4, (d) => d !== 2 && d !== 4))
  const marks = ALIGN[version - 1]
  marks.forEach((r) => marks.forEach((c) => { if (base[r][c] === null) square(r, c, 2, (d) => d !== 1) }))
  for (let i = 8; i < n - 8; i += 1) { base[6][i] ??= i % 2 === 0; base[i][6] ??= i % 2 === 0 }
  const versionBits = version >= 7 ? bch(version, 0x1f25, 12) : 0
  if (version >= 7) for (let i = 0; i < 18; i += 1) { const on = Boolean((versionBits >> i) & 1); base[Math.floor(i / 3)][n - 11 + (i % 3)] = on; base[n - 11 + (i % 3)][Math.floor(i / 3)] = on }
  const format = (m: (boolean | null)[][], mask: number) => {
    const bits = bch(mask, 0x537, 10) ^ 0x5412 // EC level M = 00
    for (let i = 0; i < 15; i += 1) {
      const on = Boolean((bits >> i) & 1)
      if (i < 6) m[i][8] = on; else if (i < 8) m[i + 1][8] = on; else m[n - 15 + i][8] = on
      if (i < 8) m[8][n - 1 - i] = on; else if (i === 8) m[8][7] = on; else m[8][14 - i] = on
    }
    m[n - 8][8] = true
  }
  format(base, 0)
  const free: [number, number][] = []
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5
    for (let i = 0; i < n; i += 1) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (base[r][c] === null) free.push([r, c]) }
  }
  let best: boolean[][] = []
  let bestScore = Infinity
  MASKS.forEach((mask, index) => {
    const m = base.map((row) => [...row])
    free.forEach(([r, c], k) => { m[r][c] = Boolean(((words[k >> 3] ?? 0) >> (7 - (k & 7))) & 1) !== mask(r, c) })
    format(m, index)
    const done = m as boolean[][]
    const score = penalty(done)
    if (score < bestScore) { best = done; bestScore = score }
  })
  return best
}
