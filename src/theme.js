// Hell, dunkel oder automatisch (folgt dem Gerät). Grundform schaltet über <html data-theme>.
const KEY = 'gf-theme'
const FARBE = { light: '#fbfaf7', dark: '#14152a' }

export function holeTheme() {
  try { return localStorage.getItem(KEY) || '' } catch { return '' }
}

function wende(modus) {
  const root = document.documentElement
  if (modus) root.dataset.theme = modus
  else delete root.dataset.theme
  const dunkel = modus === 'dark' || (!modus && matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dunkel ? FARBE.dark : FARBE.light)
}

export function setzeTheme(modus) {
  try { modus ? localStorage.setItem(KEY, modus) : localStorage.removeItem(KEY) } catch { /* privat */ }
  wende(modus)
}

export function initTheme() {
  wende(holeTheme())
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => wende(holeTheme()))
}
