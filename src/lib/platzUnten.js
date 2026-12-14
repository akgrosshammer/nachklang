// Netlify blendet auf kostenlosen Projekten unten rechts "Powered by Netlify" ein.
// Das liegt außerhalb der App. Das Menü sitzt deshalb oben, und damit der Hinweis
// nicht das Ende einer Seite verdeckt, bekommt der Inhalt unten so viel Platz.
// Hier wird gemessen, wie hoch solche fremden, fest angehefteten Elemente vom unteren
// Rand reichen (CSS-Variable --platz-unten).
// Ohne solchen Hinweis (z. B. lokal oder auf anderem Hosting) bleibt alles wie gehabt.
function miss() {
  const app = document.getElementById('root')
  let frei = 0
  // Unten über die ganze Breite abtasten und schauen, was dort außerhalb der App liegt.
  for (let y = innerHeight - 4; y > innerHeight - 64; y -= 12) {
    for (let x = 4; x < innerWidth; x += 32) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (el === document.body || el === document.documentElement || app.contains(el)) continue
        const r = el.getBoundingClientRect()
        if (r.height && r.top > innerHeight / 2) frei = Math.max(frei, Math.ceil(innerHeight - r.top) + 6)
      }
    }
  }
  document.documentElement.style.setProperty('--platz-unten', Math.min(frei, 120) + 'px')
}

export function beobachtePlatzUnten() {
  miss()
  let t
  const bald = () => { clearTimeout(t); t = setTimeout(miss, 150) }
  new MutationObserver(bald).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] })
  addEventListener('resize', bald)
  addEventListener('load', bald)
}
