// Nachklang: die einzige Stelle, die mit der Claude API spricht.
// Der API-Schlüssel liegt als Secret ANTHROPIC_API_KEY in Supabase, nie in der App.
//
// Aktionen (POST JSON, mit Login-Token der App):
//   { aktion: "vorschlag", text, titel? }   -> Titel, Art, Autor, Kernsatz vorschlagen (nichts wird gespeichert)
//   { aktion: "suchwoerter", q }            -> verwandte Wörter für die Suche
//   { aktion: "anreichern", eintrag_id }    -> Quelle lesen, Thema vergeben, Ergebnis im Eintrag speichern
//   { aktion: "status" }                    -> { bereit, grund }: ist Claude eingerichtet? (kostet nichts)

import Anthropic from "npm:@anthropic-ai/sdk@^1.20.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

// Modell ist über das Secret CLAUDE_MODEL umstellbar, z. B. "claude-haiku-5-5" für noch weniger Kosten.
const MODEL = Deno.env.get("CLAUDE_MODEL") || "claude-opus-5-5";
// Erst beim ersten echten Aufruf anlegen: Ohne Schlüssel soll die Funktion trotzdem starten
// und der App sagen können, dass Claude noch nicht eingerichtet ist.
let anthropicClient: Anthropic | null = null;
const anthropic = () => (anthropicClient ??= new Anthropic()); // liest ANTHROPIC_API_KEY

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `Du arbeitest in "Nachklang", einer ruhigen, privaten App, in der eine Person festhält, was sie gelesen, gehört oder gesehen hat, in ihren eigenen Worten.
Grundsätze: Ihre eigenen Worte sind das Wichtigste. Du ergänzt nur, du ersetzt nichts. Schreib Deutsch, in du-Form, warm, knapp und beobachtend, nie belehrend, ohne Leistungssprache und ohne Lob-Floskeln.`;

type Schema = Record<string, unknown>;
const obj = (props: Record<string, Schema>): Schema => ({
  type: "object",
  properties: props,
  required: Object.keys(props),
  additionalProperties: false,
});
const str = (description: string): Schema => ({ type: "string", description });
const ART = { type: "string", enum: ["Buch", "Artikel", "Film", "Podcast", "Sonstiges"] };

// Ein Aufruf an Claude mit strukturierter JSON-Antwort.
async function frageClaude(
  content: Anthropic.Beta.BetaContentBlockParam[] | string,
  schema: Schema,
  effort: "low" | "medium",
  maxTokens: number,
) {
  // Server-seitiger Fallback bei einer Ablehnung, wo das Modell es unterstützt (nicht bei Haiku).
  const mitFallback = !MODEL.startsWith("claude-haiku");
  // deno-lint-ignore no-explicit-any
  const params: any = {
    model: MODEL,
    max_tokens: maxTokens,
    system: SYSTEM,
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content }],
  };
  if (mitFallback) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  const res = await anthropic().beta.messages.create(params);
  if (res.stop_reason === "refusal") throw new Error("Claude hat diese Anfrage abgelehnt.");
  if (res.stop_reason === "max_tokens") throw new Error("Die Antwort wurde zu lang.");
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return JSON.parse(text);
}

// --- Quellen lesen --------------------------------------------------------

function htmlZuText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|h\d|li|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
}

// Keine Adressen im internen Netz abrufen (localhost, private IP-Bereiche, Metadaten-Dienste).
function istInternerHost(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (/^\d+$/.test(h)) return true; // Zahl-Schreibweise einer IP
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) {
    return h === "::" || h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") || h.startsWith("::ffff:");
  }
  return false;
}

async function ladeLink(url: string): Promise<{ block?: Anthropic.Beta.BetaContentBlockParam; fehler?: string }> {
  let u: URL;
  try {
    u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error();
  } catch {
    return { fehler: "Der Link sieht nicht ganz richtig aus." };
  }
  if (istInternerHost(u.hostname)) return { fehler: "Diese Adresse kann Nachklang nicht öffnen." };
  try {
    // Weiterleitungen selbst verfolgen, damit auch deren Ziel geprüft wird.
    const signal = AbortSignal.timeout(15000);
    let r: Response | null = null;
    for (let i = 0; i < 6; i++) {
      r = await fetch(u, {
        redirect: "manual",
        signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Nachklang/1.0)", "Accept-Language": "de,en;q=0.8" },
      });
      const ziel = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!ziel) break;
      await r.body?.cancel();
      u = new URL(ziel, u);
      if (!/^https?:$/.test(u.protocol) || istInternerHost(u.hostname)) {
        return { fehler: "Der Link leitet an eine Adresse weiter, die Nachklang nicht öffnen kann." };
      }
      r = null;
    }
    if (!r) return { fehler: "Der Link leitet zu oft weiter." };
    if (!r.ok) return { fehler: "Die Seite war nicht erreichbar." };
    const typ = r.headers.get("content-type") || "";
    const laenge = Number(r.headers.get("content-length") || 0);
    if (laenge > 25 * 1024 * 1024) {
      await r.body?.cancel();
      return { fehler: "Die Datei hinter dem Link ist zu groß." };
    }
    if (typ.includes("pdf")) {
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.byteLength > 25 * 1024 * 1024) return { fehler: "Das PDF hinter dem Link ist zu groß." };
      return { block: { type: "document", source: { type: "base64", media_type: "application/pdf", data: encodeBase64(buf) } } };
    }
    const text = htmlZuText(await r.text()).slice(0, 120000);
    if (text.length < 600) {
      return { fehler: "Die Seite ließ sich nicht lesen, vielleicht wegen einer Bezahlschranke oder eines Logins." };
    }
    return { block: { type: "document", source: { type: "text", media_type: "text/plain", data: text }, title: u.hostname } };
  } catch {
    return { fehler: "Die Seite hat nicht rechtzeitig geantwortet." };
  }
}

// deno-lint-ignore no-explicit-any
async function ladeAnhang(sb: any, a: any): Promise<{ block?: Anthropic.Beta.BetaContentBlockParam; fehler?: string }> {
  if (a.typ === "Dokument" && a.transkript_oder_text && !a.mime.includes("pdf")) {
    return { block: { type: "document", source: { type: "text", media_type: "text/plain", data: a.transkript_oder_text.slice(0, 200000) }, title: a.dateiname } };
  }
  const { data, error } = await sb.storage.from("anhaenge").download(a.datei);
  if (error || !data) return { fehler: "Der Anhang ließ sich nicht laden." };
  const buf = new Uint8Array(await data.arrayBuffer());
  if (a.typ === "Foto") {
    const mt = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(a.mime) ? a.mime : "image/jpeg";
    return { block: { type: "image", source: { type: "base64", media_type: mt, data: encodeBase64(buf) } } };
  }
  if (a.mime.includes("pdf")) {
    return { block: { type: "document", source: { type: "base64", media_type: "application/pdf", data: encodeBase64(buf) }, title: a.dateiname } };
  }
  const text = new TextDecoder().decode(buf);
  return { block: { type: "document", source: { type: "text", media_type: "text/plain", data: text.slice(0, 200000) }, title: a.dateiname } };
}

const ANREICHERN_SCHEMA = obj({
  quelle_lesbar: { type: "boolean", description: "false, wenn eine beigefügte Quelle unleserlich oder leer war" },
  titel: str("Titel des Werks, falls erkennbar, sonst leer"),
  art: ART,
  autor_oder_quelle: str("Autorin, Autor, Medium oder Website, falls erkennbar, sonst leer"),
  thema: str("Ein bis zwei Wörter, das übergeordnete Thema, z. B. Schlaf, Aufmerksamkeit, Menschsein"),
  zusammenfassung: str("2 bis 4 Sätze, was die Quelle sagt. Leer, wenn nichts Verlässliches vorliegt."),
  kernpunkte: { type: "array", items: { type: "string" }, description: "3 bis 5 Kernpunkte der Quelle, je ein Satz. Leer, wenn nichts Verlässliches vorliegt." },
  abgleich: str("1 bis 3 Sätze: Was die eigenen Worte anders gewichten, auslassen oder anders verstanden haben, freundlich und ohne Wertung. Leer, wenn es keine eigenen Worte gibt oder nichts auffällt."),
  aus_eigenem_wissen: { type: "boolean", description: "true, wenn die Zusammenfassung nicht aus einer beigefügten Quelle stammt, sondern aus deinem Wissen über ein bekanntes Werk" },
});

// deno-lint-ignore no-explicit-any
async function anreichern(sb: any, id: string) {
  const { data: e, error } = await sb.from("eintraege").select("*").eq("id", id).single();
  if (error || !e) return json({ fehler: "Eintrag nicht gefunden." }, 404);
  const { data: anhaenge } = await sb.from("anhaenge").select("*").eq("eintrag_id", id);

  const bloecke: Anthropic.Beta.BetaContentBlockParam[] = [];
  const fehler: string[] = [];
  if (e.url) {
    const r = await ladeLink(e.url);
    if (r.block) bloecke.push(r.block); else if (r.fehler) fehler.push(r.fehler);
  }
  for (const a of anhaenge || []) {
    if (a.typ === "Audio") continue;
    const r = await ladeAnhang(sb, a);
    if (r.block) bloecke.push(r.block); else if (r.fehler) fehler.push(r.fehler);
  }
  const hatteQuelle = Boolean(e.url) || (anhaenge || []).some((a: { typ: string }) => a.typ !== "Audio");

  const eigenes = [
    e.titel && `Was es war: ${e.titel}${e.autor_oder_quelle ? ` (${e.autor_oder_quelle})` : ""}, Art: ${e.art}`,
    e.url && `Link: ${e.url}`,
    e.eigene_worte && `Eigene Worte: ${e.eigene_worte}`,
    e.kernsatz && `Kernsatz: ${e.kernsatz}`,
    e.ueberraschung && `Was überrascht hat: ${e.ueberraschung}`,
  ].filter(Boolean).join("\n");

  const auftrag = bloecke.length
    ? `Oben steht die Quelle, die zu diesem Eintrag gehört. Lies sie und fülle die Felder. Bei einem Foto: lies den Text darauf (z. B. Buchseite, Zitat, Notiz) und fasse ihn zusammen.`
    : hatteQuelle
      ? `Die beigefügte Quelle ließ sich nicht lesen. Vergib nur Thema und, falls aus den Angaben erkennbar, Titel, Art und Autor. Lass Zusammenfassung, Kernpunkte und Abgleich leer.`
      : `Es ist keine Quelle beigefügt. Wenn du das genannte Werk sicher kennst, fasse es aus deinem Wissen zusammen und setze aus_eigenem_wissen auf true. Wenn du es nicht sicher kennst, lass Zusammenfassung, Kernpunkte und Abgleich leer. Erfinde nichts.`;

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...bloecke,
    { type: "text", text: `Der Eintrag:\n${eigenes || "(noch keine eigenen Worte)"}\n\n${auftrag}` },
  ];

  try {
    const r = await frageClaude(content, ANREICHERN_SCHEMA, "medium", 12000);
    const unlesbar = hatteQuelle && (!bloecke.length || r.quelle_lesbar === false);
    const update: Record<string, unknown> = {
      thema: r.thema || e.thema,
      quellen_zusammenfassung: r.zusammenfassung || "",
      quellen_kernpunkte: Array.isArray(r.kernpunkte) ? r.kernpunkte : [],
      quellen_abgleich: r.abgleich || "",
      quellen_status: unlesbar ? "fehler" : (r.zusammenfassung ? "fertig" : "keine"),
      quellen_hinweis: unlesbar
        ? (fehler[0] || "Die Quelle war nicht lesbar.") + " Du kannst den Text auch einfügen oder ein Foto bzw. PDF anhängen."
        : (r.aus_eigenem_wissen && r.zusammenfassung ? "Aus Claudes allgemeinem Wissen über das Werk, nicht aus dem Text selbst." : ""),
    };
    // Nur leere Felder ergänzen, nie etwas Eigenes überschreiben.
    if (!e.titel && r.titel) update.titel = r.titel;
    if (!e.autor_oder_quelle && r.autor_oder_quelle) update.autor_oder_quelle = r.autor_oder_quelle;
    if (e.art === "Sonstiges" && r.art && r.art !== "Sonstiges") update.art = r.art;
    const { data: neu, error: upErr } = await sb.from("eintraege").update(update).eq("id", id).select().single();
    if (upErr) throw upErr;
    return json({ eintrag: neu });
  } catch (err) {
    await sb.from("eintraege").update({
      quellen_status: "fehler",
      quellen_hinweis: "Das Auslesen hat gerade nicht geklappt. Du kannst es später noch einmal versuchen.",
    }).eq("id", id);
    console.error(err);
    return json({ fehler: String((err as Error).message || err) }, 500);
  }
}

// Neue Projekte haben "publishable keys", ältere den "anon key". Beide gehen.
function oeffentlicherSchluessel(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    if (keys.default) return keys.default;
  } catch { /* weiter mit dem alten Schlüssel */ }
  return Deno.env.get("SUPABASE_ANON_KEY")!;
}

// --- Server ---------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ fehler: "Nur POST." }, 405);

  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, oeffentlicherSchluessel(), {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user } } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user) return json({ fehler: "Nicht angemeldet." }, 401);
  // Nur diese E-Mail-Adresse darf Claude nutzen (Secret ERLAUBTE_EMAIL, mehrere mit Komma getrennt).
  // Ohne das Secret ist Claude für alle gesperrt, damit niemand Fremdes auf deine Kosten fragt.
  const erlaubt = (Deno.env.get("ERLAUBTE_EMAIL") || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!erlaubt.length) {
    console.error("Secret ERLAUBTE_EMAIL fehlt: Claude bleibt gesperrt.");
    return json({ fehler: "In Supabase fehlt noch das Secret ERLAUBTE_EMAIL." }, 403);
  }
  if (!erlaubt.includes((user.email || "").toLowerCase())) return json({ fehler: "Nicht erlaubt." }, 403);

  let body: Record<string, string>;
  try { body = await req.json(); } catch { return json({ fehler: "Ungültige Anfrage." }, 400); }

  // Ohne Claude-Schlüssel läuft Nachklang einfach ohne Claude weiter.
  const hatSchluessel = Boolean((Deno.env.get("ANTHROPIC_API_KEY") || "").trim());
  if (body.aktion === "status") return json({ bereit: hatSchluessel, grund: hatSchluessel ? "" : "kein_schluessel" });
  if (!hatSchluessel) return json({ fehler: "Claude ist noch nicht eingerichtet.", grund: "kein_schluessel" }, 503);

  try {
    if (body.aktion === "vorschlag") {
      const text = String(body.text || "").slice(0, 20000);
      if (!text.trim()) return json({ fehler: "Kein Text." }, 400);
      const r = await frageClaude(
        `Hier ist, was die Person gerade erzählt oder geschrieben hat${body.titel ? ` (sie nennt es: ${body.titel})` : ""}:\n\n"""${text}"""\n\nSchlag vor: worum es ging (Titel des Werks, falls genannt oder eindeutig, sonst ein kurzer Arbeitstitel), die Art, Autor oder Quelle falls genannt, und einen Kernsatz. Der Kernsatz ist ein Satz in IHREN Worten und ihrem Ton, so nah wie möglich an dem, was sie gesagt hat: das, was sie in einem Jahr noch wissen will. Außerdem eine leicht geglättete Fassung ihres Textes (nur Füllwörter und Versprecher entfernen, nichts hinzufügen).`,
        obj({
          titel: str("Titel oder kurzer Arbeitstitel"),
          art: ART,
          autor_oder_quelle: str("falls genannt, sonst leer"),
          kernsatz: str("ein Satz in ihren Worten"),
          text_geglaettet: str("ihr Text, minimal geglättet"),
        }),
        "low",
        4000,
      );
      return json(r);
    }

    if (body.aktion === "suchwoerter") {
      const q = String(body.q || "").slice(0, 300);
      if (!q.trim()) return json({ woerter: [] });
      const r = await frageClaude(
        `Jemand sucht in den eigenen Notizen zu Büchern, Artikeln, Filmen und Podcasts nach einem halb erinnerten Gedanken: "${q}"\nNenne bis zu 15 deutsche Wörter (und, falls naheliegend, englische), die in so einer Notiz wahrscheinlich vorkommen: Synonyme, verwandte Begriffe, typische Formulierungen. Einzelne Wörter, keine Sätze.`,
        obj({ woerter: { type: "array", items: { type: "string" } } }),
        "low",
        2000,
      );
      return json({ woerter: (r.woerter || []).slice(0, 20) });
    }

    if (body.aktion === "anreichern") {
      if (!body.eintrag_id) return json({ fehler: "eintrag_id fehlt." }, 400);
      return await anreichern(sb, body.eintrag_id);
    }

    return json({ fehler: "Unbekannte Aktion." }, 400);
  } catch (err) {
    console.error(err);
    return json({ fehler: String((err as Error).message || err) }, 500);
  }
});
