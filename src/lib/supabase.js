import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Ohne Supabase-Werte läuft Nachklang im Probemodus: alles bleibt nur auf diesem Gerät.
export const sb = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } }) : null
export const probemodus = !sb
