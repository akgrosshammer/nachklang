// Schnelle Suche direkt auf dem Gerät. Eigene Worte zählen mehr als der Quellentext.

const FELDER = [
  ['eigene_worte', 3], ['kernsatz', 3], ['ueberraschung', 2], ['kontext', 2],
  ['titel', 2], ['autor_oder_quelle', 1.5], ['thema', 1.5],
  ['quellen_zusammenfassung', 0.7], ['quellen_kernpunkte', 0.7],
]

const STOPP = new Set(('der die das und oder aber ein eine einen einem einer eines mit von zu im in am an auf aus bei für ist sind war waren wie was wer wo es er sie ich du wir ihr man nicht nur noch auch so dass da den dem des sich hat habe hatte irgendwas irgendwie etwas mal ganz sehr mehr mir mich dir dich uns the and of to a in is it that').split(' '))

export function falte(s) {
  return String(s || '').toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
}

function stamm(w) {
  for (const suf of ['ungen', 'ung', 'lich', 'keit', 'heit', 'ern', 'en', 'er', 'es', 'em', 'st', 'e', 'n', 's', 't']) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length)
  }
  return w
}

export function woerter(s) {
  return falte(s).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOPP.has(w))
}

function feldText(e, f) {
  const v = e[f]
  return Array.isArray(v) ? v.join(' ') : v || ''
}

function passt(token, q) {
  if (token === q) return 1
  const ts = stamm(token)
  if (ts === q || token.startsWith(q) || (q.length >= 4 && q.startsWith(ts) && ts.length >= 4)) return 0.9
  if (q.length >= 5 && token.includes(q)) return 0.7 // Morgenlicht enthält licht
  return 0
}

// Liefert [{ eintrag, punkte, treffer: Set(token) }]
export function suche(eintraege, anfrage, extra = []) {
  const haupt = [...new Set(woerter(anfrage).map(stamm))]
  const zusatz = [...new Set(extra.flatMap(w => woerter(w)).map(stamm))].filter(w => !haupt.includes(w))
  if (!haupt.length && !zusatz.length) return []
  const out = []
  for (const e of eintraege) {
    let punkte = 0
    const treffer = new Set()
    const gefunden = new Set()
    for (const [f, gewicht] of FELDER) {
      const toks = woerter(feldText(e, f))
      for (const [liste, faktor] of [[haupt, 1], [zusatz, 0.45]]) {
        for (const q of liste) {
          let best = 0
          for (const t of toks) {
            const p = passt(t, q)
            if (p) { treffer.add(t); if (p > best) best = p }
          }
          if (best) { punkte += best * gewicht * faktor; gefunden.add(q) }
        }
      }
    }
    // Wer mehr der gesuchten Wörter enthält, steht weiter oben.
    const abdeckung = haupt.length ? haupt.filter(q => gefunden.has(q)).length / haupt.length : 0
    punkte *= 1 + abdeckung
    if (punkte > 0) out.push({ eintrag: e, punkte, treffer })
  }
  return out.sort((a, b) => b.punkte - a.punkte)
}

// Ein kurzer Ausschnitt mit markierten Treffern: [{ text, mark }]
export function ausschnitt(e, treffer) {
  const felder = ['eigene_worte', 'kernsatz', 'ueberraschung', 'kontext', 'quellen_zusammenfassung']
  let text = ''
  for (const f of felder) {
    const t = feldText(e, f)
    if (t && woerter(t).some(w => treffer.has(w))) { text = t; break }
  }
  if (!text) text = e.kernsatz || e.eigene_worte || ''
  if (text.length > 180) {
    const teile = text.split(/(\s+)/)
    const i = teile.findIndex(t => treffer.has(falte(t).replace(/[^a-z0-9]/g, '')))
    const start = Math.max(0, i - 12)
    text = (start > 0 ? '… ' : '') + teile.slice(start, start + 50).join('') + (start + 50 < teile.length ? ' …' : '')
  }
  return text.split(/(\s+)/).map(t => ({ text: t, mark: treffer.has(falte(t).replace(/[^a-z0-9]/g, '')) }))
}
