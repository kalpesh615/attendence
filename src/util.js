export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const nowHM = (h = 0) => new Date(Date.now() + h * 3600e3).toTimeString().slice(0, 5)
export const byRoll = (a, b) => (a.roll_no || '').localeCompare(b.roll_no || '', undefined, { numeric: true })
export const label = (iso) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
