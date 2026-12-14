// Merkliste: Dinge, die du noch lesen, sehen oder hören willst.
// Wie die Einträge: Supabase, mit einer Kopie auf dem Gerät. Im Probemodus nur auf dem Gerät.
import { sb, probemodus } from './supabase'

export const CACHE = 'nachklang-merkliste'
const PROBE = 'nachklang-probe-merkliste'
const lies = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const schreib = (k, v) => localStorage.setItem(k, JSON.stringify(v))

// Was so lange nicht angefasst wurde, rutscht leise nach unten in "Vielleicht irgendwann".
export const VERBLASST_NACH_TAGEN = 90
export const verblasst = m => Date.now() - new Date(m.zuletzt_beruehrt_am || m.erstellt_am).getTime() > VERBLASST_NACH_TAGEN * 86400000

export const gecachteMerkliste = () => lies(probemodus ? PROBE : CACHE, [])

export async function ladeMerkliste() {
  if (probemodus) return lies(PROBE, [])
  const { data, error } = await sb.from('merkliste').select('*').order('zuletzt_beruehrt_am', { ascending: false })
  if (error) throw error
  schreib(CACHE, data)
  return data
}

// Link und "Von wem?" kommen aus der dritten Datenbank-Datei. Ist die noch nicht ausgeführt,
// speichert Nachklang ohne diese beiden Felder, statt gar nicht.
const fehltSpalte = err => err?.code === 'PGRST204' || /column .*(url|autor_oder_quelle)/i.test(err?.message || '')
const ohneNeueFelder = ({ url, autor_oder_quelle, ...rest }) => rest // eslint-disable-line no-unused-vars

async function mitRueckfall(felder, aufruf) {
  let r = await aufruf(felder)
  if (r.error && fehltSpalte(r.error)) r = await aufruf(ohneNeueFelder(felder))
  if (r.error) throw r.error
  return r.data
}

export async function merke(felder) {
  const jetzt = new Date().toISOString()
  if (probemodus) {
    const m = { id: crypto.randomUUID(), art: 'Sonstiges', warum: '', url: null, autor_oder_quelle: '', wird_zu_eintrag_id: null,
      ...felder, erstellt_am: jetzt, zuletzt_beruehrt_am: jetzt }
    schreib(PROBE, [m, ...lies(PROBE, [])])
    return m
  }
  const m = await mitRueckfall(felder, f => sb.from('merkliste').insert(f).select().single())
  schreib(CACHE, [m, ...lies(CACHE, [])])
  return m
}

export async function aendereMerk(id, felder) {
  if (probemodus) {
    const liste = lies(PROBE, []).map(m => m.id === id ? { ...m, ...felder } : m)
    schreib(PROBE, liste)
    return liste.find(m => m.id === id)
  }
  const m = await mitRueckfall(felder, f => sb.from('merkliste').update(f).eq('id', id).select().single())
  schreib(CACHE, lies(CACHE, []).map(x => x.id === id ? m : x))
  return m
}

export const holeHoch = id => aendereMerk(id, { zuletzt_beruehrt_am: new Date().toISOString() })
export const wurdeEintrag = (id, eintragId) => aendereMerk(id, { wird_zu_eintrag_id: eintragId, zuletzt_beruehrt_am: new Date().toISOString() })

export async function vergiss(id) {
  if (probemodus) return schreib(PROBE, lies(PROBE, []).filter(m => m.id !== id))
  const { error } = await sb.from('merkliste').delete().eq('id', id)
  if (error) throw error
  schreib(CACHE, lies(CACHE, []).filter(m => m.id !== id))
}
