// Datenzugriff: Supabase (synchronisiert) oder Probemodus (nur dieses Gerät).
// Einträge werden zusätzlich lokal zwischengespeichert, damit Suche und Lesen auch offline gehen.
import { sb, probemodus } from './supabase'

const CACHE = 'nachklang-eintraege'
const AUSSTEHEND = 'nachklang-ausstehend'
const PROBE = 'nachklang-probe'

const lies = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const schreib = (k, v) => localStorage.setItem(k, JSON.stringify(v))
const neueId = () => crypto.randomUUID()

const LEER = {
  titel: '', art: 'Sonstiges', autor_oder_quelle: '', url: null, eigene_worte: '', kernsatz: '',
  ueberraschung: '', kontext: '', thema: '', quellen_zusammenfassung: '', quellen_kernpunkte: [],
  quellen_abgleich: '', quellen_status: 'keine', quellen_hinweis: '', status: 'fertig', erfasst_als: 'Schreiben',
}

export const gecacht = () => lies(probemodus ? PROBE : CACHE, [])
export const ausstehend = () => lies(AUSSTEHEND, [])

async function uid() {
  const { data } = await sb.auth.getSession()
  return data.session?.user?.id
}

export async function ladeEintraege() {
  if (probemodus) return lies(PROBE, [])
  const { data, error } = await sb.from('eintraege')
    .select('*, anhaenge(*)').order('erstellt_am', { ascending: false })
  if (error) throw error
  schreib(CACHE, data)
  return data
}

// Neuer Eintrag. dateien: [{ typ, file, text? }]
export async function erstelleEintrag(felder, dateien = []) {
  const zeile = { ...LEER, ...felder }
  if (probemodus) {
    const e = { ...zeile, id: neueId(), erstellt_am: zeile.erstellt_am || new Date().toISOString(), geaendert_am: new Date().toISOString(),
      anhaenge: dateien.map(d => ({ id: neueId(), typ: d.typ, dateiname: d.file.name, mime: d.file.type, transkript_oder_text: d.text || '' })) }
    schreib(PROBE, [e, ...lies(PROBE, [])])
    return e
  }
  if (!navigator.onLine && !dateien.length) return merkeAusstehend(zeile)
  let e = null
  const hochgeladen = []
  try {
    const { data, error } = await sb.from('eintraege').insert(zeile).select().single()
    if (error) throw error
    e = data
    e.anhaenge = []
    const u = await uid()
    for (const d of dateien) {
      const pfad = `${u}/${e.id}/${neueId()}-${d.file.name.replace(/[^\w.-]+/g, '_')}`
      const up = await sb.storage.from('anhaenge').upload(pfad, d.file, { contentType: d.file.type })
      if (up.error) throw up.error
      hochgeladen.push(pfad)
      const { data: a, error: aErr } = await sb.from('anhaenge').insert({
        eintrag_id: e.id, typ: d.typ, datei: pfad, dateiname: d.file.name, mime: d.file.type, transkript_oder_text: d.text || '',
      }).select().single()
      if (aErr) throw aErr
      e.anhaenge.push(a)
    }
    return e
  } catch (err) {
    // Hat der Anhang nicht geklappt, den halben Eintrag wieder entfernen.
    // Sonst entsteht beim erneuten Tippen auf "Behalten" ein doppelter Eintrag ohne Anhang.
    if (e && dateien.length) {
      try {
        if (hochgeladen.length) await sb.storage.from('anhaenge').remove(hochgeladen)
        await sb.from('eintraege').delete().eq('id', e.id)
      } catch { /* Aufräumen ist best effort */ }
    }
    if (!dateien.length && istNetzfehler(err)) return merkeAusstehend(zeile)
    throw err
  }
}

const istNetzfehler = err => !navigator.onLine || /fetch|network|load failed/i.test(String(err?.message || err))

function merkeAusstehend(zeile) {
  const e = { ...zeile, id: 'lokal-' + neueId(), erstellt_am: new Date().toISOString(), geaendert_am: new Date().toISOString(), anhaenge: [], _ausstehend: true }
  schreib(AUSSTEHEND, [e, ...ausstehend()])
  return e
}

// Offline Gemerktes hochladen, sobald wieder Verbindung da ist.
// Läuft nie zweimal gleichzeitig: "online" und "wieder sichtbar" kommen oft im selben Moment,
// und zwei parallele Läufe würden jeden Eintrag doppelt anlegen.
let laufenderAbgleich = null
export function sendeAusstehende() {
  if (!laufenderAbgleich) laufenderAbgleich = sendeAusstehendeJetzt().finally(() => { laufenderAbgleich = null })
  return laufenderAbgleich
}

async function sendeAusstehendeJetzt() {
  if (probemodus) return []
  const liste = ausstehend()
  const erledigt = []
  for (const e of [...liste].reverse()) {
    // eslint-disable-next-line no-unused-vars
    const { id, anhaenge, _ausstehend, geaendert_am, ...zeile } = e
    const { data, error } = await sb.from('eintraege').insert(zeile).select().single()
    if (error) break
    erledigt.push({ altId: id, neu: { ...data, anhaenge: [] } })
    schreib(AUSSTEHEND, ausstehend().filter(x => x.id !== id))
  }
  return erledigt
}

// Beim Abmelden die Kopie auf diesem Gerät entfernen. Noch nicht hochgeladene Einträge bleiben.
export function vergissGeraetekopie() {
  localStorage.removeItem(CACHE)
  localStorage.removeItem('nachklang-name')
  localStorage.removeItem(MUSTER)
  localStorage.removeItem('nachklang-merkliste')
}

export async function aktualisiereEintrag(id, felder) {
  if (probemodus) {
    const liste = lies(PROBE, []).map(e => e.id === id ? { ...e, ...felder, geaendert_am: new Date().toISOString() } : e)
    schreib(PROBE, liste)
    return liste.find(e => e.id === id)
  }
  if (id.startsWith('lokal-')) {
    const liste = ausstehend().map(e => e.id === id ? { ...e, ...felder } : e)
    schreib(AUSSTEHEND, liste)
    return liste.find(e => e.id === id)
  }
  const { data, error } = await sb.from('eintraege').update(felder).eq('id', id).select('*, anhaenge(*)').single()
  if (error) throw error
  return data
}

export async function loescheEintrag(e) {
  if (probemodus) return schreib(PROBE, lies(PROBE, []).filter(x => x.id !== e.id))
  if (e.id.startsWith('lokal-')) return schreib(AUSSTEHEND, ausstehend().filter(x => x.id !== e.id))
  const pfade = (e.anhaenge || []).map(a => a.datei).filter(Boolean)
  if (pfade.length) await sb.storage.from('anhaenge').remove(pfade)
  const { error } = await sb.from('eintraege').delete().eq('id', e.id)
  if (error) throw error
}

export async function anhangUrl(a) {
  if (probemodus || !a.datei) return null
  const { data } = await sb.storage.from('anhaenge').createSignedUrl(a.datei, 3600)
  return data?.signedUrl || null
}

export async function anhangBlob(a) {
  if (probemodus || !a.datei) return null
  const { data } = await sb.storage.from('anhaenge').download(a.datei)
  return data
}

// Ist Claude eingerichtet? Nachklang funktioniert auch ohne: Festhalten, Diktieren und Suche
// brauchen Claude nicht. Das Ergebnis wird gemerkt, damit die App offline weiß, was sie anbieten kann.
const CLAUDE = 'nachklang-claude'
export const claudeGemerkt = () => (probemodus ? false : lies(CLAUDE, false) === true)

export async function pruefeClaude() {
  if (probemodus) return false
  if (!navigator.onLine) return claudeGemerkt()
  try {
    const { data, error } = await sb.functions.invoke('nachklang-ki', { body: { aktion: 'status' } })
    // Fehlt die Funktion (Claude nie eingerichtet) oder ist der Zugang gesperrt, gilt: ohne Claude.
    const bereit = !error && data?.bereit === true
    schreib(CLAUDE, bereit)
    return bereit
  } catch {
    return claudeGemerkt()
  }
}

// Claude über die Supabase Edge Function. Gibt null zurück, wenn Claude nicht erreichbar ist.
export async function ki(aktion, daten) {
  if (probemodus || !navigator.onLine) return null
  const { data, error } = await sb.functions.invoke('nachklang-ki', { body: { aktion, ...daten } })
  if (error) { console.warn('Claude nicht erreichbar:', error); return null }
  return data
}

// Muster über mehrere Einträge hinweg (kommen aus der Anreicherung mit Claude).
const MUSTER = 'nachklang-muster'
export async function ladeMuster() {
  if (probemodus) return lies(MUSTER, [])
  const { data, error } = await sb.from('muster').select('*').order('erstellt_am', { ascending: false })
  if (error) throw error
  schreib(MUSTER, data)
  return data
}
export const gecachteMuster = () => lies(MUSTER, [])

export async function speichereMuster(liste) {
  if (!liste.length) return []
  if (probemodus) {
    const neu = liste.map(m => ({ ...m, id: neueId(), erstellt_am: new Date().toISOString() }))
    schreib(MUSTER, [...neu, ...lies(MUSTER, [])])
    return neu
  }
  const { data, error } = await sb.from('muster').insert(liste).select()
  if (error) throw error
  return data
}

export async function fuegeBeispieleEin(beispiele) {
  const neu = []
  for (const b of beispiele) neu.push(await erstelleEintrag(b))
  return neu
}

export async function entferneBeispiele(eintraege) {
  for (const e of eintraege.filter(x => x.erfasst_als === 'Beispiel')) await loescheEintrag(e)
}
