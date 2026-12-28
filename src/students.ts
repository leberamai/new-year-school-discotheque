import { hall, type Seat } from './layout'

type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type StudentId = `${Digit}${Digit}_${'man' | 'woman'}`

export type Student = {
  id: StudentId
  x: number
  z: number
  yaw: number
  activity: 'dance' | 'walk' | 'sit'
  seat?: Seat
  seated: number
  walking: number
  stride: number
  pivot: number
  turning: number
  dancing: number
}

function dancing(id: StudentId, x: number, z: number, yaw: number): Student {
  return { id, x, z, yaw, activity: 'dance', seated: 0, walking: 0, stride: 0, dancing: 1, pivot: 0, turning: 0 }
}

function sitting(id: StudentId, seat: Seat): Student {
  const yaw = seat.yaw + Math.PI
  return {
    ...dancing(id, seat.x + 0.015 * Math.sin(yaw), seat.z, yaw),
    activity: 'sit', seat, seated: 1, dancing: 0,
  }
}

// Starting positions only. Each visit has its own moving Students.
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
  dancing('13_man', -4.06, -5.86, 0.61),
  dancing('19_woman', -3.54, -4.53, 3.56),
  dancing('20_woman', 3.92, -1.22, -0.28),
  dancing('08_man', 4.08, 0.14, -2.82),
  dancing('02_woman', -4.11, 1.6, 0.32),
  dancing('09_man', -3.8, 3.13, 3.42),
  sitting('03_man', windows[7]),
  sitting('18_woman', windows[14]),
  sitting('15_woman', doors[6]),
  sitting('12_man', doors[10]),
]
