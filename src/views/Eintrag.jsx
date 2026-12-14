import { useEffect, useState } from 'react'
import { relativ } from '../lib/zeit'
import { anhangUrl, loescheEintrag } from '../lib/daten'
import { probemodus } from '../lib/supabase'
import { gecachteMerkliste } from '../lib/merkliste'

function Anhang({ a }) {
  const [url, setUrl] = useState(null)
  useEffect(() => { anhangUrl(a).then(setUrl) }, [a])
  if (a.typ === 'Foto') return url ? <img className="foto" src={url} alt={`Foto zu diesem Eintrag: ${a.dateiname}`} /> : null
  return (
    <div className="chip">
      <span>{a.typ}: {a.dateiname}</span>
      {url ? <a href={url} target="_blank" rel="noreferrer" className="muted">öffnen</a> : <span className="muted">angehängt</span>}
    </div>
  )
}

// Steht ein Eintrag sehr lange auf "liest noch" (z. B. App zwischendurch geschlossen),
// ist das Lesen abgebrochen. Dann wieder einen Versuch anbieten.
const haengt = e => e.quellen_status === 'offen' && Date.now() - new Date(e.geaendert_am || e.erstellt_am).getTime() > 3 * 60 * 1000

function Quelle({ e, app }) {
  const st = haengt(e) ? 'fehler' : e.quellen_status
  const nochmal = app.claude ? (
    <button className="leise" onClick={() => app.anreichern(e)}>{st === 'fehler' ? 'Nochmal versuchen' : 'Claude fragen'}</button>
  ) : (
    <p className="muted">Claude kann die Quelle lesen und mit deinen Worten abgleichen, auch ohne Guthaben über deine Claude-App. <button className="leise" onClick={() => app.gehe('anreichern')}>So geht’s</button></p>
  )
  return (
    <details style={{ marginTop: 8 }}>
      <summary>Und was sagt die Quelle?</summary>
      {st === 'offen' && <p className="muted">Claude liest noch. Das dauert meist nur einen Moment.</p>}
      {st === 'fehler' && <><p>{e.quellen_hinweis || 'Das Auslesen hat nicht geklappt.'}</p>{nochmal}</>}
      {st !== 'offen' && st !== 'fehler' && !e.quellen_zusammenfassung && (
        <><p className="muted">Hierzu gibt es noch keine Zusammenfassung der Quelle.</p>{!probemodus && !e._ausstehend && nochmal}</>
      )}
      {e.quellen_zusammenfassung && st !== 'offen' && (
        <>
          <p>{e.quellen_zusammenfassung}</p>
          {(e.quellen_kernpunkte || []).length > 0 && (
            <ul className="punkte">{e.quellen_kernpunkte.map((p, i) => <li key={i}>{p}</li>)}</ul>
          )}
          {e.quellen_abgleich && (
            <div className="card"><p className="muted">Im Abgleich mit deinen Worten</p><p style={{ margin: 0 }}>{e.quellen_abgleich}</p></div>
          )}
          {e.quellen_hinweis && <p className="muted">{e.quellen_hinweis}</p>}
        </>
      )}
      <p className="muted">Erst deine Erinnerung, dann der Abgleich.</p>
    </details>
  )
}

export default function Eintrag({ app, id }) {
  const { eintraege, gehe, entferne } = app
  const e = eintraege.find(x => x.id === id)
  const [loeschen, setLoeschen] = useState(false)
  const [fehler, setFehler] = useState('')

  if (!e) return (
    <>
      <button className="zurueck" onClick={() => history.back()}>‹ Zurück</button>
      <p className="muted" style={{ marginTop: 24 }}>Diesen Eintrag gibt es nicht mehr.</p>
    </>
  )

  async function wegdamit() {
    try { await loescheEintrag(e); entferne(e.id); gehe('heute', true) }
    catch { setFehler('Löschen hat gerade nicht geklappt.') }
  }

  const merkWarum = gecachteMerkliste().find(m => m.wird_zu_eintrag_id === e.id)?.warum
  const kopf = [e.art !== 'Sonstiges' && e.art, e.autor_oder_quelle !== e.art && e.autor_oder_quelle, relativ(e.erstellt_am)].filter(Boolean).join(' · ')

  return (
    <>
      <button className="zurueck" onClick={() => history.length > 1 ? history.back() : gehe('heute')}>‹ Zurück</button>
      <p className="muted" style={{ marginTop: 16 }}>{kopf}</p>
      <h1>{e.titel || 'Ohne Titel'}</h1>
      {e.thema && <span className="tag">{e.thema}</span>}
      {e.kontext && <span className="tag">{e.kontext}</span>}
      {e.status === 'unverarbeitet' && <span className="tag">Unverarbeitet</span>}
      {e._ausstehend && <span className="tag">Wird gespeichert, sobald du online bist</span>}
      {e.url && <p style={{ marginTop: 8 }}><a href={e.url} target="_blank" rel="noreferrer" style={{ color: 'var(--acc)' }}>{(() => { try { return new URL(e.url).hostname.replace(/^www\./, '') } catch { return e.url } })()}</a></p>}

      {e.eigene_worte && <><h2>Deine Worte</h2><p className="wortlaut">{e.eigene_worte}</p></>}
      {e.kernsatz && (
        <div className="card"><p className="muted">Dein Kernsatz</p><p className="quote" style={{ margin: 0 }}>„{e.kernsatz}“</p></div>
      )}
      {e.status === 'unverarbeitet' && (
        <div className="hinweis">Noch ohne deinen Satz. <button className="leise" onClick={() => gehe(`eintrag/${e.id}/bearbeiten`)}>Jetzt einen Satz dazu schreiben</button></div>
      )}
      {merkWarum && <p className="muted" style={{ marginTop: 16 }}>Stand auf deiner Merkliste, weil: <span className="serif" style={{ fontStyle: 'italic' }}>{merkWarum}</span></p>}
      {e.ueberraschung && <><p className="muted" style={{ marginTop: 16 }}>Was dich überrascht hat</p><p>{e.ueberraschung}</p></>}

      {(e.anhaenge || []).map(a => <Anhang key={a.id} a={a} />)}

      <Quelle e={e} app={app} />

      {(e.verbindungen || []).length > 0 && (
        <>
          <p className="muted" style={{ marginTop: 16 }}>Klingt zusammen mit</p>
          {e.verbindungen.map(v => ({ ...v, ziel: eintraege.find(x => x.id === v.id) })).filter(v => v.ziel).map(v => (
            <button key={v.id} className="item" onClick={() => gehe(`eintrag/${v.id}`)}>
              <b>{v.ziel.titel || 'Ohne Titel'}</b>
              {v.warum && <span className="schnipsel">{v.warum}</span>}
            </button>
          ))}
        </>
      )}

      <div className="row" style={{ marginTop: 28 }}>
        <button onClick={() => gehe(`eintrag/${e.id}/bearbeiten`)}>Bearbeiten</button>
        {!loeschen
          ? <button className="leise" onClick={() => setLoeschen(true)}>Löschen</button>
          : <><span className="muted">Wirklich löschen?</span><button onClick={wegdamit}>Ja, löschen</button><button className="leise" onClick={() => setLoeschen(false)}>Doch nicht</button></>}
      </div>
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
    </>
  )
}
