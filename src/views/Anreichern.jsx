import { useEffect, useState } from 'react'
import { ladeMuster, gecachteMuster } from '../lib/daten'
import { exportiereFuerClaude, leseAnreicherung, uebernimmAnreicherung, letzterExport, nochOffen } from '../lib/claudeDesktop'

// Sammlung mit Claude anreichern, ohne API-Guthaben: exportieren, in Claude hochladen, Ergebnis zurückholen.
export default function Anreichern({ app }) {
  const { eintraege, ersetze, gehe } = app
  const gespeichert = eintraege.filter(e => !e._ausstehend)
  const offen = gespeichert.filter(nochOffen)
  const [nurOffen, setNurOffen] = useState(offen.length > 0)
  const [export_, setExport] = useState(null)
  const [beschaeftigt, setBeschaeftigt] = useState('')
  const [text, setText] = useState('')
  const [meldung, setMeldung] = useState(null)
  const [muster, setMuster] = useState(gecachteMuster)
  useEffect(() => { ladeMuster().then(setMuster).catch(() => {}) }, [])
  const letzter = letzterExport()
  const auswahl = nurOffen ? offen : gespeichert

  async function exportieren() {
    setBeschaeftigt('export'); setMeldung(null)
    try { setExport(await exportiereFuerClaude(auswahl)) }
    catch (err) { console.error(err); setMeldung({ fehler: true, text: 'Der Export hat gerade nicht geklappt. Versuch es gleich nochmal.' }) }
    setBeschaeftigt('')
  }

  async function uebernehmen(inhalt) {
    setMeldung(null)
    const ergebnis = leseAnreicherung(inhalt)
    if (!ergebnis) {
      return setMeldung({ fehler: true, text: 'Darin habe ich Claudes Ergebnis nicht gefunden. Nimm die Datei nachklang-anreicherung.json oder kopier Claudes ganze Antwort hier hinein.' })
    }
    setBeschaeftigt('import')
    try {
      const { geaendert, unbekannt, muster: neu } = await uebernimmAnreicherung(eintraege, ergebnis)
      geaendert.forEach(ersetze)
      if (neu.length) setMuster(m => [...neu, ...m])
      setText('')
      setMeldung({ text: `${geaendert.length === 1 ? 'Ein Eintrag ist' : `${geaendert.length} Einträge sind`} jetzt angereichert.` +
        (neu.length ? ` Claude hat dazu ${neu.length === 1 ? 'ein Muster' : `${neu.length} Muster`} in deiner Sammlung entdeckt, du findest ${neu.length === 1 ? 'es' : 'sie'} unten.` : '') +
        (unbekannt ? ` ${unbekannt} Ergebnis${unbekannt === 1 ? '' : 'se'} passte${unbekannt === 1 ? '' : 'n'} zu keinem Eintrag und ${unbekannt === 1 ? 'wurde' : 'wurden'} übersprungen.` : '') })
    } catch (err) {
      console.error(err)
      setMeldung({ fehler: true, text: 'Beim Übernehmen hat etwas nicht geklappt. Was schon übernommen war, bleibt. Versuch es gleich nochmal.' })
    }
    setBeschaeftigt('')
  }

  async function dateiGewaehlt(ev) {
    const f = ev.target.files?.[0]
    ev.target.value = ''
    if (f) await uebernehmen(await f.text())
  }

  return (
    <>
      <button className="zurueck" onClick={() => history.length > 1 ? history.back() : gehe('einstellungen')}>‹ Zurück</button>
      <h1 style={{ marginTop: 16 }}>Mit Claude anreichern</h1>
      <p className="muted">Ohne Guthaben, mit deinem Claude-Abo: Du gibst Claude deine Sammlung, Claude liest die Quellen und gleicht sie mit deinen Worten ab, und Nachklang übernimmt das Ergebnis in deine Einträge.</p>

      <h2>1. Sammlung exportieren</h2>
      {gespeichert.length ? (
        <>
          <div className="seg" role="group" aria-label="Welche Einträge">
            <button type="button" className={nurOffen ? 'an' : ''} aria-pressed={nurOffen} onClick={() => setNurOffen(true)} disabled={!offen.length}>
              Noch nicht angereichert ({offen.length})
            </button>
            <button type="button" className={!nurOffen ? 'an' : ''} aria-pressed={!nurOffen} onClick={() => setNurOffen(false)}>
              Alle ({gespeichert.length})
            </button>
          </div>
          <button className="pri breit" style={{ marginTop: 12 }} disabled={!!beschaeftigt || !auswahl.length} onClick={exportieren}>
            {beschaeftigt === 'export' ? 'Wird vorbereitet …' : `${auswahl.length === 1 ? 'Einen Eintrag' : `${auswahl.length} Einträge`} exportieren`}
          </button>
          {letzter && <p className="muted">Zuletzt exportiert am {new Date(letzter).toLocaleDateString('de-DE')}.</p>}
          {!offen.length && <p className="muted">Alle Einträge sind schon angereichert. Neue kommen hier automatisch dazu.</p>}
        </>
      ) : (
        <p className="muted">Sobald du etwas festgehalten hast, kannst du es hier exportieren.</p>
      )}

      <h2>2. In Claude hochladen</h2>
      <ol className="muted" style={{ paddingLeft: 20 }}>
        {(export_?.zip ?? true) && <li>Öffne den heruntergeladenen ZIP-Ordner mit einem Doppelklick. Ohne Anhänge ist es nur eine einzelne Datei, dann fällt dieser Schritt weg.</li>}
        <li>Öffne in der Claude-App oder auf claude.ai einen neuen Chat.</li>
        <li>Zieh alle Dateien aus dem Ordner in den Chat, oder wähl sie über die Büroklammer aus.</li>
        <li>Schreib dazu: <b>„Bitte folge der Anleitung in der Datei.“</b></li>
        <li>Claude erstellt eine Datei <b>nachklang-anreicherung.json</b>. Lad sie herunter.</li>
      </ol>
      {export_ && <p className="ok" role="status">Heruntergeladen: {export_.name}{export_.anhaenge ? ` mit ${export_.anhaenge} Anhang${export_.anhaenge === 1 ? '' : 'en'}` : ''}.</p>}
      <p className="note">Tipp: Bei sehr vielen Fotos oder PDFs lieber in kleineren Portionen exportieren, Claude nimmt pro Chat nur eine begrenzte Zahl an Dateien.</p>

      <h2>3. Ergebnis zurückholen</h2>
      <label className="drop">
        {beschaeftigt === 'import' ? 'Wird übernommen …' : 'Datei von Claude auswählen'}
        <span className="muted">nachklang-anreicherung.json</span>
        <input type="file" hidden accept=".json,.md,.txt,application/json,text/plain" onChange={dateiGewaehlt} disabled={!!beschaeftigt} />
      </label>
      <details style={{ marginTop: 12 }}>
        <summary>Claude hat keine Datei erstellt?</summary>
        <p className="muted">Dann kopier Claudes ganze Antwort und füg sie hier ein.</p>
        <textarea value={text} onChange={e => setText(e.target.value)} aria-label="Claudes Antwort" />
        <button className="breit" style={{ marginTop: 8 }} disabled={!text.trim() || !!beschaeftigt} onClick={() => uebernehmen(text)}>Übernehmen</button>
      </details>

      {meldung && <p className={meldung.fehler ? 'fehler' : 'ok'} role={meldung.fehler ? 'alert' : 'status'} style={{ marginTop: 16 }}>{meldung.text}</p>}
      {muster.length > 0 && (
        <>
          <h2>Was Claude in deiner Sammlung sieht</h2>
          {muster.map(m => (
            <div className="card" key={m.id}>
              <p className="muted" style={{ margin: 0 }}>{new Date(m.erstellt_am).toLocaleDateString('de-DE')}</p>
              <p className="serif" style={{ fontSize: 18, margin: '4px 0' }}>{m.titel}</p>
              <p style={{ margin: 0 }}>{m.text}</p>
              {(m.eintrag_ids || []).map(id => eintraege.find(e => e.id === id)).filter(Boolean).map(e => (
                <button key={e.id} className="leise" style={{ display: 'block', textTransform: 'none' }} onClick={() => gehe(`eintrag/${e.id}`)}>{e.titel || 'Ohne Titel'}</button>
              ))}
            </div>
          ))}
        </>
      )}

      <p className="note">Deine eigenen Worte und dein Kernsatz werden dabei nie verändert. Claude ergänzt nur Thema, Zusammenfassung, Kernpunkte, den Abgleich, Verbindungen zu anderen Einträgen und Muster über die ganze Sammlung.</p>
    </>
  )
}
