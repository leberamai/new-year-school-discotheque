// Keep the original furnishings at the 12 × 4 m width/height scale.
export const hallScale = 10 / 9
const halfLength = 25 / 2 / hallScale

// The tree is at the origin. Facing the stage, +X is right and -Z is forward.
function layout(scale: number) {
  const tierDepth = 1.2
  const tiers = 3
  return {
    halfWidth: 5.4 * scale,
    halfLength: halfLength * scale,
    ceiling: 3.6 * scale,
    stageFront: (3.6 - halfLength) * scale,
    tread: 0.36 * scale,
    stageSteps: 2,
    rearRiser: {
      halfWidth: 3.6 * scale,
      startZ: (halfLength - tiers * tierDepth) * scale,
      tierDepth: tierDepth * scale,
      rise: 0.15 * scale,
      tiers,
    },
    treeRadius: 1.25 * scale,
    entranceZ: -2.7 * scale,
  }
}

// Geometry uses model coordinates, walking uses world metres.
export const model = layout(1)
export const hall = layout(hallScale)

// Player measurements stay in world metres.
export const eyeHeight = 1.58
export const playerRadius = 0.28
