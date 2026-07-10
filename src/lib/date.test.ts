import { describe, expect, it } from 'vitest'
import {
  daysBetween,
  friendlyDate,
  isInWeek,
  lastNDates,
  parseLocalDate,
  toLocalDateStr,
  todayStr,
  weekDates,
  weekStartStr,
  weekdayShort,
} from './date'

describe('toLocalDateStr / parseLocalDate', () => {
  it('round-trips a local date', () => {
    const d = new Date(2026, 6, 4) // Jul 4 2026, local
    expect(toLocalDateStr(d)).toBe('2026-07-04')
    expect(toLocalDateStr(parseLocalDate('2026-07-04'))).toBe('2026-07-04')
  })

  it('zero-pads month and day', () => {
    expect(toLocalDateStr(new Date(2026, 0, 9))).toBe('2026-01-09')
  })

  it('todayStr matches toLocalDateStr(now)', () => {
    expect(todayStr()).toBe(toLocalDateStr(new Date()))
  })
})

describe('daysBetween', () => {
  it('counts calendar days ignoring time', () => {
    expect(daysBetween('2026-07-01', '2026-07-04')).toBe(3)
    expect(daysBetween('2026-07-04', '2026-07-01')).toBe(-3)
    expect(daysBetween('2026-07-04', '2026-07-04')).toBe(0)
  })

  it('spans month and year boundaries', () => {
    expect(daysBetween('2026-01-31', '2026-02-01')).toBe(1)
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1)
  })

  it('is unaffected by daylight-saving shifts', () => {
    // US DST began 2026-03-08; a 23/25-hour day must still read as whole days.
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
  })
})

describe('week helpers', () => {
  it('startOfWeek is the Monday for any day of the week', () => {
    // 2026-07-01 is a Wednesday → Monday is 2026-06-29.
    expect(weekStartStr(new Date(2026, 6, 1))).toBe('2026-06-29')
    // Sunday 2026-07-05 still belongs to the week starting Mon 2026-06-29.
    expect(weekStartStr(new Date(2026, 6, 5))).toBe('2026-06-29')
    // Monday maps to itself.
    expect(weekStartStr(new Date(2026, 5, 29))).toBe('2026-06-29')
  })

  it('weekDates returns 7 consecutive Mon–Sun strings', () => {
    const days = weekDates(new Date(2026, 6, 1))
    expect(days).toHaveLength(7)
    expect(days[0]).toBe('2026-06-29') // Monday
    expect(days[6]).toBe('2026-07-05') // Sunday
  })

  it('isInWeek is inclusive of the whole Mon–Sun span', () => {
    const ref = new Date(2026, 6, 1)
    expect(isInWeek('2026-06-29', ref)).toBe(true)
    expect(isInWeek('2026-07-05', ref)).toBe(true)
    expect(isInWeek('2026-07-06', ref)).toBe(false)
    expect(isInWeek('2026-06-28', ref)).toBe(false)
  })
})

describe('lastNDates', () => {
  it('returns N dates ending today, oldest first', () => {
    const out = lastNDates(3, new Date(2026, 6, 4))
    expect(out).toEqual(['2026-07-02', '2026-07-03', '2026-07-04'])
  })
})

describe('friendlyDate', () => {
  it('labels today and yesterday relative to now', () => {
    expect(friendlyDate(todayStr())).toBe('Today')
    const y = new Date()
    y.setDate(y.getDate() - 1)
    expect(friendlyDate(toLocalDateStr(y))).toBe('Yesterday')
  })
})

describe('weekdayShort', () => {
  it('names the weekday for a date string', () => {
    // 2026-06-29 is a Monday.
    expect(weekdayShort('2026-06-29')).toMatch(/^Mon/)
  })
})
