import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

// Draw the repeating surfaces locally so a clean build needs no image files.
function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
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

export function boards() {
  return paint(512, 1024, ctx => {
    for (let i = 0; i < 16; i++) {
      const x = i * 32
      ctx.fillStyle = `hsl(26 52% ${44 + i * 7 % 9}%)`
      ctx.fillRect(x, 0, 32, 1024)
      ctx.fillStyle = '#3e1b16aa'
      ctx.fillRect(x, 0, 1, 1024)
      ctx.fillRect(x, i * 397 % 1024, 32, 1)
      for (let j = 0; j < 240; j++) {
        ctx.fillStyle = j % 2 ? '#ffdb9818' : '#38120a16'
        ctx.fillRect(x + Math.random() * 32, Math.random() * 1024, 1, Math.random() * 95)
      }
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

export function winterSky() {
  return paint(1024, 768, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 768)
    sky.addColorStop(0, '#0c1532')
    sky.addColorStop(0.8, '#3861a2')
    sky.addColorStop(1, '#94bdea')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 1024, 768)
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * 1024
      const y = 260 + Math.random() * 470
      ctx.fillStyle = i < 35 ? '#1d366180' : '#12264ac0'
      for (let j = 0; j < 6; j++) {
        const w = (j + 2) * 8
        ctx.beginPath()
        ctx.moveTo(x, y + j * 42)
        ctx.lineTo(x - w, y + j * 42 + 100)
        ctx.lineTo(x + w, y + j * 42 + 100)
        ctx.fill()
      }
    }
    ctx.fillStyle = '#101b39'
    ctx.fillRect(313, 493, 6, 275)
    const light = ctx.createRadialGradient(316, 490, 4, 316, 490, 148)
    light.addColorStop(0, '#ffffdd')
    light.addColorStop(0.09, '#ffb444')
    light.addColorStop(0.28, '#ff873575')
    light.addColorStop(1, '#ff852100')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 1024, 768)
    ctx.fillStyle = '#e9f7ffbc'
    for (let i = 0; i < 1400; i++) {
      const size = 0.6 + Math.random() ** 3 * 3
      ctx.fillRect(Math.random() * 1024, Math.random() * 768, size, size)
    }
  })
}
