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

function sitting(id: StudentId, seat: Seat): Student {
  const yaw = seat.yaw + Math.PI
  return {
    id, x: seat.x + 0.015 * Math.sin(yaw), z: seat.z, yaw,
    activity: 'sit', seat, seated: 1, dancing: 0, walking: 0, stride: 0, pivot: 0, turning: 0,
  }
}

// Leave gaps at both walls for the Player. The order also staggers departures.
const [windows, doors] = hall.chairs.rows
export const students = [
  sitting('01_woman', windows[1]),
  sitting('04_man', windows[5]),
  sitting('17_woman', doors[1]),
  sitting('10_man', doors[8]),
  sitting('06_woman', windows[10]),
  sitting('14_man', windows[13]),
  sitting('07_woman', doors[9]),
  sitting('11_man', windows[16]),
  sitting('16_woman', doors[11]),
  sitting('05_man', windows[8]),
  sitting('13_man', windows[0]),
  sitting('19_woman', windows[4]),
  sitting('20_woman', doors[0]),
  sitting('08_man', doors[5]),
  sitting('02_woman', windows[9]),
  sitting('09_man', windows[12]),
  sitting('03_man', windows[7]),
  sitting('18_woman', windows[14]),
  sitting('15_woman', doors[6]),
  sitting('12_man', doors[10]),
]
