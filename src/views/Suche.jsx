import { useEffect, useMemo, useRef, useState } from 'react'
import { suche, ausschnitt } from '../lib/suche'
import { relativ } from '../lib/zeit'
import { ki } from '../lib/daten'

function Treffer({ r, gehe }) {
  const e = r.eintrag
  return (
    <button className="item" onClick={() => gehe(`eintrag/${e.id}`)}>
      <b>{e.titel || 'Ohne Titel'}</b>
      <span className="meta">{[e.autor_oder_quelle, relativ(e.erstellt_am)].filter(Boolean).join(' · ')}</span>
      {r.treffer && (
        <span className="schnipsel">{ausschnitt(e, r.treffer).map((t, i) => t.mark ? <mark key={i}>{t.text}</mark> : t.text)}</span>
      )}
    </button>
  )
}

export default function Suche({ app, q }) {
  const { eintraege, gehe, claude } = app
  const [anfrage, setAnfrage] = useState(q.q || '')
  const [extra, setExtra] = useState({ fuer: '', woerter: [] })
  const [denkt, setDenkt] = useState(false)
  const feld = useRef(null)

  useEffect(() => { feld.current?.focus() }, [])

  // Zuerst sofort auf dem Gerät suchen, dann nach einer kurzen Pause Claude nach verwandten Wörtern fragen.
  useEffect(() => {
    const a = anfrage.trim()
    history.replaceState(null, '', '#/suche' + (a ? '?q=' + encodeURIComponent(a) : ''))
    if (a.length < 4 || !eintraege.length || !claude) return
    let ab = false
    const t = setTimeout(async () => {
      setDenkt(true)
      const r = await ki('suchwoerter', { q: a })
      if (!ab) { setDenkt(false); if (r?.woerter) setExtra({ fuer: a, woerter: r.woerter }) }
    }, 700)
    return () => { ab = true; clearTimeout(t); setDenkt(false) }
  }, [anfrage, eintraege.length, claude])

  const ergebnisse = useMemo(() => {
    const a = anfrage.trim()
    return suche(eintraege, a, extra.fuer === a ? extra.woerter : [])
  }, [anfrage, extra, eintraege])

  const neueste = useMemo(() => [...eintraege].sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am)), [eintraege])

  return (
    <>
      <h1>Woher hab ich das?</h1>
      <form role="search" onSubmit={ev => { ev.preventDefault(); feld.current?.blur() }}>
        <label htmlFor="q">Ein halber Gedanke reicht</label>
        <input id="q" ref={feld} type="search" enterKeyHint="search" value={anfrage} onChange={e => setAnfrage(e.target.value)}
          placeholder="z. B. irgendwas mit Licht und müde" autoComplete="off" />
      </form>

      <div aria-live="polite">
        {anfrage.trim() ? (
          ergebnisse.length ? (
            <>
              <p className="muted" style={{ marginTop: 14 }}>Klingt nach:</p>
              {ergebnisse.slice(0, 20).map(r => <Treffer key={r.eintrag.id} r={r} gehe={gehe} />)}
            </>
          ) : (
            <p className="muted" style={{ marginTop: 14 }}>{denkt ? 'Ich denke noch um die Ecke …' : 'Noch nichts gefunden. Versuch ein anderes Wort.'}</p>
          )
        ) : eintraege.length ? (
          <>
            <p className="muted" style={{ marginTop: 14 }}>Alles, was du festgehalten hast</p>
            {neueste.map(e => <Treffer key={e.id} r={{ eintrag: e }} gehe={gehe} />)}
          </>
        ) : (
          <p className="muted" style={{ marginTop: 14 }}>Hier findest du später alles wieder, was du festhältst.</p>
        )}
      </div>
    </>
  )
}
