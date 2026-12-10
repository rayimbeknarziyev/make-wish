export function localDate(instant: string | Date, timezone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant))
}
export function calendarDay(
  start: string,
  serverNow: string,
  timezone: string,
) {
  return Math.max(
    0,
    Math.min(
      31,
      Math.floor(
        (Date.parse(localDate(serverNow, timezone)) - Date.parse(start)) /
          86400000,
      ) + 1,
    ),
  )
}
export function unlockDate(start: string, day: number) {
  const date = new Date(`${start}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + day - 1)
  return date.toISOString().slice(0, 10)
}
export function progressPercent(completed: number) {
  return Math.round((Math.max(0, Math.min(31, completed)) / 31) * 100)
}
