import { BoxGeometry, CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

// Draw the repeating surfaces locally so a clean build needs no image files.
export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 4
  return texture
}

export const boardTextureSize = { width: 1.8, length: 3.6 }

export function boards() {
  return paint(512, 1024, ctx => {
    for (let i = 0; i < 16; i++) {
      const x = i * 32
      ctx.fillStyle = `hsl(28 55% ${42 + i * 7 % 12}%)`
      ctx.fillRect(x, 0, 32, 1024)
      ctx.fillStyle = '#ffd39266'
      ctx.fillRect(x + 1, 0, 1, 1024)
      ctx.fillStyle = '#3e1b16aa'
      ctx.fillRect(x, 0, 1, 1024)
      ctx.fillRect(x, i * 397 % 1024, 32, 1)
      for (let j = 0; j < 420; j++) {
        ctx.fillStyle = j % 2 ? '#ffdb9826' : '#38120a27'
        ctx.fillRect(x + Math.random() * 32, Math.random() * 1024, 1, Math.random() * 125)
      }
      for (let j = 0; j < 6; j++) {
        const y = Math.random() * 1024
        ctx.strokeStyle = '#4b1b0b47'
        for (let r = 1; r <= 5; r++) {
          ctx.beginPath()
          ctx.ellipse(x + 16, y, 1.5 * r, r * 11, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
    }
  })
}

export function woodenStep(width: number, height: number, depth: number, index: number) {
  const block = new BoxGeometry(width, height, depth)
  // Keep the same plank size across the treads and vertical faces.
  const { position, normal, uv } = block.attributes
  for (let j = 0; j < position.count; j++) {
    const across = normal.getY(j) ? position.getZ(j) : position.getY(j)
    const along = normal.getX(j) ? position.getZ(j) : position.getX(j)
    uv.setXY(j, across / boardTextureSize.width + index / 3, along / boardTextureSize.length)
  }
  return block
}

export function doorLeaf() {
  return paint(384, 1024, ctx => {
    ctx.fillStyle = '#c57945'
    ctx.fillRect(0, 0, 384, 1024)
    for (const x of [52, 206]) {
      for (const y of [58, 366, 674]) {
        const arch = x === 52 ? 38 : -38
        ctx.beginPath()
        ctx.moveTo(x, y + Math.max(0, arch))
        ctx.lineTo(x + 126, y - Math.min(0, arch))
        ctx.lineTo(x + 126, y + 256)
        ctx.lineTo(x, y + 256)
        ctx.closePath()
        ctx.fillStyle = '#ab5c32'
        ctx.fill()
        for (const [line, color] of [[28, '#e49756'], [20, '#854125'], [8, '#5c2d1e']] as const) {
          ctx.lineWidth = line
          ctx.strokeStyle = color
          ctx.stroke()
        }
      }
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = i % 2 ? '#ffc98324' : '#361b132b'
      ctx.fillRect(Math.random() * 384, Math.random() * 1100 - 76, Math.random() * 3, Math.random() * 180)
    }
  })
}

// Indirect light drops off at the wall, floor and ceiling junctions.
export function edgeShade() {
  return paint(256, 256, ctx => {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 4; i++) {
      const shade = ctx.createLinearGradient(0, 0, 0, i % 2 ? 18 : 52)
      shade.addColorStop(0, '#0c0a1c90')
      shade.addColorStop(0.3, '#0c0a1c43')
      shade.addColorStop(1, '#0c0a1c00')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, 256, 256)
      ctx.translate(256, 0)
      ctx.rotate(Math.PI / 2)
    }
  })
}

export function ceilingTiles() {
  return paint(512, 512, ctx => {
    ctx.fillStyle = '#e1dcd0'
    ctx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 512; i += 128) {
      ctx.fillStyle = '#99948e'
      ctx.fillRect(i, 0, 2, 512)
      ctx.fillRect(0, i, 512, 2)
    }
    ctx.fillStyle = '#686769'
    ctx.fillRect(8, 8, 112, 112)
    ctx.fillStyle = '#c0babb'
    for (let i = 12; i < 120; i += 9) ctx.fillRect(i, 8, 3, 112)
    for (let i = 16; i < 120; i += 24) ctx.fillRect(8, i, 112, 3)
  })
}

export function glow() {
  return paint(64, 64, ctx => {
    const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    light.addColorStop(0.15, '#fff')
    light.addColorStop(0.24, '#ffffff80')
    light.addColorStop(0.48, '#ffffff30')
    light.addColorStop(1, '#ffffff00')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 64, 64)
  })
}
