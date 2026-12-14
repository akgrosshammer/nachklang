import { useEffect, useMemo, useState } from 'react'
import Icon from '../Icon'
import { ArtWahl } from './Festhalten'
import { relativ } from '../lib/zeit'
import { gecachteMerkliste, ladeMerkliste, merke, holeHoch, vergiss, verblasst } from '../lib/merkliste'

const VERB = { Buch: 'Gelesen', Artikel: 'Gelesen', Film: 'Gesehen', Podcast: 'Gehört' }
const host = url => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

function Merk({ m, offen, setOffen, gehe, weg, hoch }) {
  const [sicher, setSicher] = useState(false)
  const meta = [m.art !== 'Sonstiges' && m.art, m.autor_oder_quelle, m.url && host(m.url), relativ(m.erstellt_am)].filter(Boolean).join(' · ')
  return (
    <div className="merk">
      <button className="item" aria-expanded={offen} onClick={() => { setOffen(offen ? null : m.id); setSicher(false) }}>
        <b>{m.titel}</b>
        <span className="meta">{meta}</span>
        {m.warum && <span className="schnipsel warum">{m.warum}</span>}
      </button>
      {offen && (
        <div className="row merk-tun">
          <button className="pri" onClick={() => gehe(`festhalten?merk=${m.id}`)}>
            <Icon name="festhalten" size={18} />{VERB[m.art] || 'Erledigt'}, festhalten
          </button>
          {m.url && <a className="btn" href={m.url} target="_blank" rel="noreferrer">Öffnen</a>}
          {hoch && <button onClick={() => hoch(m)}>Wieder nach oben</button>}
          {!sicher
            ? <button className="leise" onClick={() => setSicher(true)}>Doch nicht</button>
            : <><span className="muted">Von der Liste nehmen?</span><button onClick={() => weg(m)}>Ja</button><button className="leise" onClick={() => setSicher(false)}>Nein</button></>}
        </div>
      )}
    </div>
  )
}

export default function Merkliste({ app }) {
  const { gehe } = app
  const [liste, setListe] = useState(gecachteMerkliste)
  const [offen, setOffen] = useState(null)
  const [titel, setTitel] = useState('')
  const [art, setArt] = useState('Sonstiges')
  const [warum, setWarum] = useState('')
  const [url, setUrl] = useState('')
  const [autor, setAutor] = useState('')
  const [speichert, setSpeichert] = useState(false)
  const [meldung, setMeldung] = useState(null)

  useEffect(() => { ladeMerkliste().then(setListe).catch(err => console.warn('Merkliste offline, zeige Kopie.', err)) }, [])

  const { aktuell, irgendwann } = useMemo(() => {
    const offene = liste.filter(m => !m.wird_zu_eintrag_id)
      .sort((a, b) => (b.zuletzt_beruehrt_am || b.erstellt_am).localeCompare(a.zuletzt_beruehrt_am || a.erstellt_am))
    return { aktuell: offene.filter(m => !verblasst(m)), irgendwann: offene.filter(verblasst) }
  }, [liste])

  async function merken(ev) {
    ev.preventDefault()
    if (!titel.trim()) return setMeldung({ fehler: true, text: 'Ein Titel reicht, alles andere ist optional.' })
    if (url.trim() && !host(url.trim())) return setMeldung({ fehler: true, text: 'Der Link sieht nicht ganz richtig aus.' })
    setSpeichert(true); setMeldung(null)
    try {
      const m = await merke({ titel: titel.trim(), art, warum: warum.trim(), url: url.trim() || null, autor_oder_quelle: autor.trim() })
      setListe(l => [m, ...l])
      setTitel(''); setArt('Sonstiges'); setWarum(''); setUrl(''); setAutor('')
    } catch (err) {
      console.error(err)
      setMeldung({ fehler: true, text: navigator.onLine ? 'Merken hat gerade nicht geklappt. Versuch es gleich nochmal.' : 'Gerade ist keine Verbindung. Deine Eingaben bleiben stehen, versuch es gleich nochmal.' })
    }
    setSpeichert(false)
  }

  async function weg(m) {
    try { await vergiss(m.id); setListe(l => l.filter(x => x.id !== m.id)); setOffen(null) }
    catch { setMeldung({ fehler: true, text: 'Das hat gerade nicht geklappt.' }) }
  }
  async function hoch(m) {
    try { const neu = await holeHoch(m.id); setListe(l => l.map(x => x.id === m.id ? neu : x)); setOffen(null) }
    catch { setMeldung({ fehler: true, text: 'Das hat gerade nicht geklappt.' }) }
  }

  return (
    <>
      <h1>Will ich noch</h1>
      <p className="muted" style={{ marginTop: -8 }}>Für später, ganz ohne Druck.</p>

      <form onSubmit={merken}>
        <label htmlFor="merk-titel">Was willst du noch lesen, sehen oder hören?</label>
        <input id="merk-titel" value={titel} onChange={e => setTitel(e.target.value)} placeholder="Buch, Film, Artikel …" />
        {titel.trim() && (
          <>
            <ArtWahl art={art} setArt={setArt} />
            <label htmlFor="merk-warum" className="opt">Warum wolltest du das? Ein halber Satz reicht</label>
            <input id="merk-warum" className="opt" value={warum} onChange={e => setWarum(e.target.value)} placeholder="z. B. Lena hat davon geschwärmt" />
            <details>
              <summary>Link oder von wem</summary>
              <label htmlFor="merk-url" className="opt">Link</label>
              <input id="merk-url" className="opt" type="url" inputMode="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} />
              <label htmlFor="merk-autor" className="opt">Von wem?</label>
              <input id="merk-autor" className="opt" value={autor} onChange={e => setAutor(e.target.value)} placeholder="Autorin, Regie, Website" />
            </details>
            <button className="pri breit" style={{ marginTop: 16 }} disabled={speichert}>{speichert ? 'Wird gemerkt …' : 'Merken'}</button>
          </>
        )}
        {meldung && <p className={meldung.fehler ? 'hinweis fehler' : 'hinweis ok'} role={meldung.fehler ? 'alert' : 'status'}>{meldung.text}</p>}
      </form>

      <div style={{ marginTop: 20 }}>
        {aktuell.map(m => <Merk key={m.id} m={m} offen={offen === m.id} setOffen={setOffen} gehe={gehe} weg={weg} />)}
        {!aktuell.length && !irgendwann.length && (
          <p className="serif" style={{ color: 'var(--soft)', fontSize: 18, lineHeight: 1.45, marginTop: 28 }}>
            Hier sammelst du, was dich neugierig macht. Wenn du es gelesen oder gesehen hast, wird mit einem Tipp ein Eintrag daraus.
          </p>
        )}
      </div>

      {irgendwann.length > 0 && (
        <details className="irgendwann" style={{ marginTop: 20 }}>
          <summary>Vielleicht irgendwann</summary>
          <p className="muted">Lag eine Weile hier. Ganz ohne Eile.</p>
          {irgendwann.map(m => <Merk key={m.id} m={m} offen={offen === m.id} setOffen={setOffen} gehe={gehe} weg={weg} hoch={hoch} />)}
        </details>
      )}
    </>
  )
}
