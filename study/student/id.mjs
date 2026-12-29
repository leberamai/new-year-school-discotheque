// One sequence for all students. The DJ and the template have no student number.
export function studentNumber(id) {
  const match = /^student_(0[1-9]|[1-9][0-9]+)_(woman|man)$/.exec(id)
  if (!match) throw Error('Expected student_NN_woman or student_NN_man')
  return match[1]
}
