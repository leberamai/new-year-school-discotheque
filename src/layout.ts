// Keep the original furnishings at the 12 × 4 m width/height scale.
export const hallScale = 10 / 9
const halfLength = 25 / 2 / hallScale

// The tree is at the origin. Facing the stage, +X is right and -Z is forward.
function layout(scale: number) {
  const tierDepth = 1.2
  const tiers = 3
  const riserHalfWidth = 3.6 * scale
  return {
    halfWidth: 5.4 * scale,
    halfLength: halfLength * scale,
    ceiling: 3.6 * scale,
    stageFront: (3.6 - halfLength) * scale,
    tread: 0.36 * scale,
    stageSteps: 2,
    rearRiser: {
      halfWidth: riserHalfWidth,
      railXs: [-riserHalfWidth, riserHalfWidth],
      startZ: (halfLength - tiers * tierDepth) * scale,
      tierDepth: tierDepth * scale,
      rise: 0.15 * scale,
      railHeight: 0.85 * scale,
      railWidth: 0.09 * scale,
      tiers,
    },
    treeRadius: 1.25 * scale,
    entranceZ: -2.7 * scale,
    chairs: {
      depth: 0.4 * scale,
      width: 0.46 * scale,
      seatHeight: 0.45 * scale,
      backHeight: 0.93 * scale,
      spacing: 0.55 * scale,
      rows: [
        { x: -4.97 * scale, firstZ: -4 * scale, count: 17 },
        { x: 4.97 * scale, firstZ: -1.25 * scale, count: 12 },
      ],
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
