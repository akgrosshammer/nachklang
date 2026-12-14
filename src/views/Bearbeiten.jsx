import { useState } from 'react'
import { aktualisiereEintrag } from '../lib/daten'
import { ArtWahl } from './Festhalten'

const FELDER = ['titel', 'autor_oder_quelle', 'url', 'eigene_worte', 'kernsatz', 'ueberraschung', 'kontext', 'thema', 'art']

export default function Bearbeiten({ app, id }) {
  const { eintraege, ersetze, gehe, anreichern } = app
  const e = eintraege.find(x => x.id === id)
  const [f, setF] = useState(() => Object.fromEntries(FELDER.map(k => [k, e?.[k] ?? ''])))
  const [speichert, setSpeichert] = useState(false)
  const [fehler, setFehler] = useState('')
  if (!e) return <p className="muted">Diesen Eintrag gibt es nicht mehr.</p>

  const feld = (k, label, props = {}) => (
    <>
      <label htmlFor={k}>{label}</label>
      {props.lang
        ? <textarea id={k} value={f[k]} onChange={ev => setF({ ...f, [k]: ev.target.value })} />
        : <input id={k} value={f[k]} onChange={ev => setF({ ...f, [k]: ev.target.value })} {...props} />}
    </>
  )

  async function speichern(ev) {
    ev.preventDefault()
    setSpeichert(true); setFehler('')
    const daten = { ...f, url: f.url?.trim() || null }
    const hatSatz = daten.kernsatz.trim() || daten.eigene_worte.trim()
    if (e.status === 'unverarbeitet' && hatSatz) daten.status = 'fertig'
    try {
      const neu = await aktualisiereEintrag(e.id, daten)
      ersetze(neu)
      // Neuer Link: Claude liest die neue Quelle, statt die alte Zusammenfassung stehen zu lassen.
      if ((daten.url || null) !== (e.url || null) && daten.url) anreichern(neu)
      gehe(`eintrag/${e.id}`, true)
    } catch {
      setFehler('Speichern hat gerade nicht geklappt. Versuch es gleich nochmal.')
      setSpeichert(false)
    }
  }

  return (
    <form onSubmit={speichern}>
      <button type="button" className="zurueck" onClick={() => history.back()}>‹ Abbrechen</button>
      <h1 style={{ marginTop: 16 }}>Bearbeiten</h1>
      {feld('titel', 'Was war das?')}
      <ArtWahl art={f.art} setArt={a => setF({ ...f, art: a })} />
      {feld('autor_oder_quelle', 'Von wem?')}
      {(e.url || e.erfasst_als === 'Link') && feld('url', 'Link', { type: 'url', inputMode: 'url' })}
      {feld('eigene_worte', 'Deine Worte', { lang: true })}
      {feld('kernsatz', 'Ein Kernsatz: Was willst du in einem Jahr noch wissen?')}
      {feld('ueberraschung', 'Was hat dich überrascht?', { lang: true })}
      {feld('kontext', 'Wo, wann, mit wem?')}
      {feld('thema', 'Thema')}
      <button className="pri breit" style={{ marginTop: 20 }} disabled={speichert}>Speichern</button>
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
    </form>
  )
}
