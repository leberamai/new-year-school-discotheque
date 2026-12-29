import { crc32, deflateSync } from 'node:zlib'

// Small RGBA maps generated offline. No canvas or external texture files.
function uint(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(name, bytes) {
  const data = Buffer.concat([Buffer.from(name), bytes])
  return Buffer.concat([uint(bytes.length), data, uint(crc32(data))])
}
export function png(w, h, pixel) {
  const pixels = Buffer.alloc((4 * w + 1) * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      pixels.set(pixel(x, y), (4 * w + 1) * y + 1 + x * 4)
    }
  }
  const header = Buffer.concat([uint(w), uint(h), Buffer.from([8, 6, 0, 0, 0])])
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))])
}

export function wool(colors) {
  const palette = Object.fromEntries(Object.entries(colors).map(([k, hex]) => [k, Buffer.from(hex.slice(1), 'hex')]))
  // One repeat is 72 cm in the garment's flat pattern. Rows run up from the hem.
  return png(1024, 1024, (x, y) => {
    const row = Math.abs(Math.floor(y / 4) - 128)
    const col = Math.abs((Math.floor(x / 4) + 16) % 32 - 16)
    let yarn = 'body'
    if (row < 17) {
      const a = Math.max(col, row), b = Math.min(col, row)
      const star = (a <= 11 && (b <= 1 || Math.abs(a - b - 6) <= 1)) ||
        (a <= 7 && a - b <= 1) || (a <= 7 && b >= 4 && a + b <= 11)
      const diamond = col + row >= 14 && col + row <= 15
      yarn = star || diamond || col + row >= 28 ? 'yarn' : 'band'
    } else if (row <= 19 || row === 27) yarn = 'yarn'
    else if (row <= 25 && Math.abs(row - 23) + Math.abs(col % 8 - 4) <= 2) yarn = 'trim'
    const shade = [0.94, 1, 0.98, 0.9][(x + (x % 8 < 4 ? y : -y) + 1024) % 4]
    const [r,g,b] = palette[yarn]
    return [r * shade, g * shade, b * shade, 255]
  })
}

export function strands(random, trimmed = false, tapered = false) {
  const fibers = Array.from({length: 86}, () => ({
    value: 126 + 129 * random(), length: 0.67 + 0.33 * random(), phase: random() * 6.28,
  }))
  return png(256, 512, (x, y) => {
    const t = y / 511
    const f = fibers[Math.floor((x + 5 * Math.sin(t * 5) + 7) / 3.2)]
    const brightness = f.value * (0.9 + 0.1 * Math.cos(t * 11 + f.phase))
    const end = trimmed
      ? 0.82 + (f.length - 0.84) * 0.32 - 0.16 * Math.abs(x / 128 - 1) ** 2
      : f.length - 0.2 * Math.abs(x / 128 - 1) ** 2
    // Long pointed locks already taper in geometry. Keep tips solid at lower mip levels.
    const alpha = tapered ? 255 : Math.min(1, Math.max(0, (end - t) * 32)) * 255
    return [brightness, brightness, brightness, alpha]
  })
}
