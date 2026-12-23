// The tree is at the origin. Facing the stage, +X is right and -Z is forward.
function layout(scale: number) {
  return {
    halfWidth: 5.4 * scale,
    halfLength: 9 * scale,
    ceiling: 3.6 * scale,
    stageFront: -5.4 * scale,
    tread: 0.36 * scale,
    stageSteps: 2,
    rearRiser: {
      halfWidth: 3.6 * scale,
      startZ: 5.4 * scale,
      tierDepth: 1.2 * scale,
      rise: 0.15 * scale,
      tiers: 3,
    },
    treeRadius: 1.25 * scale,
    entranceZ: -2.7 * scale,
  }
}

// Build in the first plan's coordinates, then scale the whole hall to 12 × 20 × 4 m.
export const model = layout(1)
export const hallScale = 10 / 9
export const hall = layout(hallScale)

// Player measurements stay in world metres.
export const eyeHeight = 1.58
export const playerRadius = 0.28
