import { hall, type Seat } from './layout'

type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type StudentId = `${Digit}${Digit}_${'man' | 'woman'}`

function dancing(id: StudentId, x: number, z: number, yaw: number) {
  return { id, x, z, yaw, activity: 'dance' as const }
}

// Models face +Z. Turn both partners along the line between them.
function pair(a: StudentId, b: StudentId, x: number, z: number, dx: number, dz: number) {
  const yaw = Math.atan2(dx, dz)
  return [
    { id: a, x, z, yaw, activity: 'chat' as const },
    { id: b, x: x + dx, z: z + dz, yaw: yaw + Math.PI, activity: 'chat' as const },
  ]
}

// Thigh angles are fitted to the individual inseams with both feet on the parquet.
function sitting(id: StudentId, seat: Seat, bend: number) {
  const yaw = seat.yaw + Math.PI
  return { id, seat, bend, x: seat.x + 0.015 * Math.sin(yaw), z: seat.z, yaw, activity: 'sit' as const }
}

const [windows, doors] = hall.chairs.rows
export const students = [
  dancing('01_woman', -1.55, -4.4, 2.65),
  dancing('04_man', -1.12, -6.2, -0.48),
  dancing('17_woman', 1.3, -5.95, 0.62),
  dancing('10_man', 2.85, -5.2, -1.41),
  dancing('06_woman', 1.46, -4.08, 2.96),
  dancing('14_man', -1.72, 1.85, 0.42),
  dancing('07_woman', -1.35, 3.65, 2.86),
  dancing('11_man', 1.23, 2.87, -0.84),
  dancing('16_woman', 1.84, 4.86, -2.37),
  dancing('05_man', -0.41, 5.45, 2.38),
  ...pair('13_man', '19_woman', -4.06, -5.86, 0.52, 1.03),
  ...pair('20_woman', '08_man', 3.92, -0.86, 0.16, 1.12),
  ...pair('02_woman', '09_man', -4.11, 1.6, 0.31, 1.16),
  sitting('03_man', windows[7], 1.22),
  sitting('18_woman', windows[14], 1.28),
  sitting('15_woman', doors[6], 1.18),
  sitting('12_man', doors[10], 1.10),
]

export type Student = typeof students[number]
