// Derives a genuine health status from a plant's real watering
// schedule (last watered + species interval), instead of the DB's
// static placeholder 'health' text field, which has no numeric meaning.
// Shared by plantController (My Plants / Dashboard plant cards) and
// userController (care tasks) so the same due-date logic drives both.
const computeCareStatus = (dueDate) => {
  if (!dueDate) {
    return { daysOverdue: null, healthScore: 95, careText: '💧 Schedule not set' }
  }

  const diffDays = Math.floor((Date.now() - new Date(dueDate).getTime()) / 86400000)

  if (diffDays < 0) {
    const daysUntil = Math.abs(diffDays)
    return { daysOverdue: null, healthScore: 95, careText: `💧 Water in ${daysUntil}d` }
  }

  if (diffDays === 0) {
    return { daysOverdue: 0, healthScore: 80, careText: '💧 Water today' }
  }

  const healthScore = Math.max(30, 80 - diffDays * 10)
  return { daysOverdue: diffDays, healthScore, careText: `⚠️ Overdue ${diffDays}d` }
}

module.exports = { computeCareStatus }
