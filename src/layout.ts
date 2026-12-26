// Keep the original furnishings at the 12 × 4 m width/height scale.
export const hallScale = 10 / 9
const halfLength = 25 / 2 / hallScale

export type Seat = { x: number, y: number, z: number, yaw: number }

// The tree is at the origin. Facing the stage, +X is right and -Z is forward.
function layout(scale: number) {
  const tierDepth = 1.2 * scale
  const tiers = 3
  const rise = 0.15 * scale
  const startZ = halfLength * scale - tiers * tierDepth
  const stageFront = (3.6 - halfLength) * scale
  const desk = {
    x: 0, y: tiers * rise, z: (halfLength - 0.63) * scale,
    width: 1.2 * scale, depth: 0.5 * scale, height: 0.75 * scale,
  }
  const riserHalfWidth = 3.6 * scale
  const spacing = 0.55 * scale
  const width = 0.46 * scale
  const rows: Seat[][] = []
  for (const [x, firstZ, count] of [[-4.97, -4, 17], [4.97, -1.25, 12]]) {
    rows.push(Array.from({ length: count }, (_, i) => ({
      x: x * scale, y: 0, z: firstZ * scale + i * spacing, yaw: Math.sign(x) * Math.PI / 2,
    })))
  }
  // Two blocks facing the Stage, with room to walk in front of each row.
  const innerSeat = 0.75 * scale + width / 2
  for (let tier = 0; tier < tiers; tier++) {
    const y = (tier + 1) * rise
    // Leave room to turn into either half of the top row in front of the desk.
    const offset = tier === tiers - 1 ? 0.82 : 0.69
    const z = startZ + tier * tierDepth + offset * scale
    for (const side of [-1, 1]) {
      rows.push(Array.from({ length: 5 }, (_, i) => ({
        x: side * (innerSeat + i * spacing), y, z, yaw: 0,
      })))
    }
  }
  return {
    halfWidth: 5.4 * scale,
    halfLength: halfLength * scale,
    ceiling: 3.6 * scale,
    stage: {
      front: stageFront,
      height: 0.6 * scale,
      tread: 0.36 * scale,
      steps: 2,
      stairHalfWidth: 4.8 * scale,
      backdrop: (-halfLength + 0.45) * scale,
      curtains: [
        { x: 3.6 * scale, z: stageFront - 2.45 * scale, width: 0.95 * scale },
        { x: 4.9 * scale, z: stageFront - 1.15 * scale, width: scale },
      ],
      foldDepth: 0.047 * scale,
    },
    speakers: {
      x: 4.4 * scale, z: stageFront - 0.56 * scale,
      width: 0.82 * scale, depth: 0.75 * scale,
    },
    piano: {
      x: 3.38 * scale, z: stageFront - 1.46 * scale, top: 1.78 * scale,
      width: 0.68 * scale, depth: 1.46 * scale,
    },
    desk,
    // Reserved for the operator. Only chairs.rows are selectable by the player.
    operatorSeat: { x: desk.x, y: desk.y, z: desk.z + 0.39 * scale, yaw: 0 },
    rearRiser: {
      halfWidth: riserHalfWidth,
      railXs: [-riserHalfWidth, riserHalfWidth],
      startZ, tierDepth, rise,
      railHeight: 0.85 * scale,
      railWidth: 0.09 * scale,
      tiers,
    },
    treeRadius: 1.25 * scale,
    entranceZ: -2.7 * scale,
    chairs: {
      depth: 0.4 * scale,
      width,
      seatHeight: 0.45 * scale,
      backHeight: 0.93 * scale,
      rows,
    },
  }
}

// Geometry uses model coordinates, walking uses world metres.
export const model = layout(1)
export const hall = layout(hallScale)

// Player measurements stay in world metres.
export const eyeHeight = 1.58
export const seatedEyeHeight = 1.15
export const playerRadius = 0.28
export const chairClearance = hall.chairs.depth / 2 + playerRadius
