const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto' })

export function relativ(iso) {
  const d = (new Date(iso).getTime() - Date.now()) / 1000
  const a = Math.abs(d)
  if (a < 60) return 'gerade eben'
  if (a < 3600) return rtf.format(Math.round(d / 60), 'minute')
  if (a < 86400) return rtf.format(Math.round(d / 3600), 'hour')
  if (a < 86400 * 14) return rtf.format(Math.round(d / 86400), 'day')
  if (a < 86400 * 60) return rtf.format(Math.round(d / 604800), 'week')
  if (a < 86400 * 365) return rtf.format(Math.round(d / 2592000), 'month')
  return rtf.format(Math.round(d / 31536000), 'year')
}

export function gruss(name) {
  const h = new Date().getHours()
  const g = h < 11 ? 'Guten Morgen' : h < 17 ? 'Schönen Nachmittag' : 'Guten Abend'
  return name ? `${g}, ${name}.` : `${g}.`
}
