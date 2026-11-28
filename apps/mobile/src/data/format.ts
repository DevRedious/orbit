import i18next from 'i18next'

/**
 * The web's date and time wording (`lib/format.ts`, `features/chat/lib/time.ts`). `locale` is for tests; the app passes
 * none, so the interface language decides, as on the web. The words come from the catalogs at call time.
 */
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** `Oct 15`. */
export const shortDate = (iso: string, locale: string = i18next.language) => new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' })

/** `Thu, Oct 15, 2026`. */
export const fullDate = (iso: string, locale: string = i18next.language) => new Date(iso).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

/** `09:52 PM` (or the locale's 24-hour form): the time beside an author. */
export const timeOfDay = (iso: string, locale: string = i18next.language) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

/** `now`, `5m`, `3h`, `2d`, then the short date. */
export function relativeTime(iso: string, now: Date = new Date(), locale?: string): string {
  const diff = now.getTime() - new Date(iso).getTime()
  if (diff < MINUTE) return i18next.t('common:now')
  if (diff < HOUR) return i18next.t('common:minutesShort', { count: Math.floor(diff / MINUTE) })
  if (diff < DAY) return i18next.t('common:hoursShort', { count: Math.floor(diff / HOUR) })
  if (diff < 7 * DAY) return i18next.t('common:daysShort', { count: Math.floor(diff / DAY) })
  return shortDate(iso, locale)
}

/** `just now`, `5m ago` … then the short date: a thread's last reply. */
export function relativeAgo(iso: string, now: Date = new Date(), locale?: string): string {
  const diff = now.getTime() - new Date(iso).getTime()
  if (diff < MINUTE) return i18next.t('chat:conversation.time.justNow')
  const short = relativeTime(iso, now, locale)
  return diff >= 7 * DAY ? short : i18next.t('chat:conversation.time.ago', { time: short })
}

/** `Today`, `Yesterday` or the full date: the chat day pill. */
export function dayLabel(iso: string, now: Date = new Date(), locale?: string): string {
  const date = new Date(iso)
  if (date.toDateString() === now.toDateString()) return i18next.t('common:today')
  if (date.toDateString() === new Date(now.getTime() - DAY).toDateString()) return i18next.t('common:yesterday')
  return fullDate(iso, locale)
}
