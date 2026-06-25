// Local-date helpers. We deliberately use the *device local* date everywhere so
// "today" and the Mon–Sun week match what each brother sees on his own phone.

/** YYYY-MM-DD for a Date in local time (not UTC). */
export function toLocalDateStr(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Today's local date string. */
export function todayStr(): string {
  return toLocalDateStr(new Date())
}

/** Parse a YYYY-MM-DD into a local Date at midnight. */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Days between two local date strings (b - a), ignoring time. */
export function daysBetween(a: string, b: string): number {
  const ms = parseLocalDate(b).getTime() - parseLocalDate(a).getTime()
  return Math.round(ms / 86_400_000)
}

/** Monday 00:00 of the week containing `d` (local). Week is Mon–Sun. */
export function startOfWeek(d: Date = new Date()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7 // 0 = Monday … 6 = Sunday
  x.setDate(x.getDate() - dow)
  return x
}

/** Monday's local date string (YYYY-MM-DD) for the week containing `d`. */
export function weekStartStr(d: Date = new Date()): string {
  return toLocalDateStr(startOfWeek(d))
}

/** Returns the Mon–Sun date strings for the week containing `d`. */
export function weekDates(d: Date = new Date()): string[] {
  const start = startOfWeek(d)
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start)
    day.setDate(start.getDate() + i)
    return toLocalDateStr(day)
  })
}

/** Is `dateStr` within the Mon–Sun week containing `ref`? */
export function isInWeek(dateStr: string, ref: Date = new Date()): boolean {
  return weekDates(ref).includes(dateStr)
}

/** The last N local date strings ending today, oldest first. */
export function lastNDates(n: number, end: Date = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate())
    day.setDate(day.getDate() - (n - 1 - i))
    return toLocalDateStr(day)
  })
}

/** "Mon", "Tue", … for a date string. */
export function weekdayShort(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { weekday: 'short' })
}

/** "Jun 23" style label. */
export function shortLabel(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Friendly relative-ish label for a session date. */
export function friendlyDate(dateStr: string): string {
  const diff = daysBetween(dateStr, todayStr())
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff > 1 && diff < 7) return `${diff} days ago`
  return shortLabel(dateStr)
}
