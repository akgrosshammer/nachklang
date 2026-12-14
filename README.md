# Nachklang

Eine ruhige, private App, um zu behalten, was du gelesen, gehört und gesehen hast. Version 1 kann **Festhalten**, **Eintrag ansehen**, **Suche** („Woher hab ich das?“) und die **Merkliste** („Will ich noch“), dazu eine schlichte Startseite und den Export. Rückblick und die Nachklang-Karte sind nur leise angedeutet und kommen später.

Die App ist eine Web-App (PWA): Auf deinem Android-Handy installierst du sie wie eine normale App, am Computer öffnest du sie im Browser. Deine Einträge liegen in deinem eigenen Supabase-Projekt und sind überall gleich.

## Was das kostet

| Baustein | Wofür | Kosten |
|---|---|---|
| Supabase (Free) | Datenbank, Login per E-Mail-Link, Speicher für Fotos und PDFs | 0 € |
| Netlify (Free) | Stellt die App ins Internet | 0 € |
| GitHub | Hier liegt der Code | 0 € |
| Claude API (optional) | Titel- und Kernsatz-Vorschläge, Quellen lesen, Suche „um die Ecke“ | Pro Nutzung, bei einer Person meist wenige Euro im Monat. Ohne Claude: 0 € |

Die Claude-Kosten entstehen nur, wenn die App Claude wirklich fragt: nach dem Sprechen, nach dem Speichern eines Eintrags (Quelle lesen und Thema vergeben) und bei der Suche. Du zahlst sie mit Guthaben in der Claude Console, getrennt von einem Claude-Abo. Dort kannst du ein monatliches Limit setzen.

Standardmodell ist `claude-opus-5-5`. Wenn es noch günstiger sein soll, setz in Supabase das Secret `CLAUDE_MODEL` auf `claude-haiku-5-5` (etwa vierzigmal günstiger, etwas weniger feinfühlig).

## Einrichten, Schritt für Schritt

Du brauchst etwa 20 Minuten. Claude ist dabei nicht nötig und lässt sich später dazuschalten. Nirgends musst du Code schreiben. Schlüssel gibst du nur in den jeweiligen Webseiten ein, nie in einen Chat.

### 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) ein kostenloses Konto anlegen und **New project** wählen. Name: `nachklang`. Region: Frankfurt (eu-central-1). Das Datenbank-Passwort kannst du generieren lassen und musst es dir nicht merken.
2. Wenn das Projekt bereit ist: links **SQL Editor** öffnen, **New query**, den kompletten Inhalt der Datei [`supabase/migrations/20261214000000_nachklang_v1.sql`](supabase/migrations/20261214000000_nachklang_v1.sql) einfügen und **Run** drücken. Das legt die Tabellen und den privaten Speicher für Anhänge an.
3. Danach noch einmal **New query**, den Inhalt von [`supabase/migrations/20261214010000_nachklang_zugriff.sql`](supabase/migrations/20261214010000_nachklang_zugriff.sql) einfügen und **Run** drücken. Das gibt deiner angemeldeten App Zugriff auf die Tabellen und legt Platz für Verbindungen und Muster an, die Claude später findet. Neue Supabase-Projekte machen das nicht mehr von selbst, und ohne diesen Schritt kann die App nichts laden oder speichern.
4. Und ein drittes Mal: **New query**, den Inhalt von [`supabase/migrations/20261214020000_nachklang_merkliste.sql`](supabase/migrations/20261214020000_nachklang_merkliste.sql) einfügen und **Run** drücken. Das ergänzt die Merkliste um einen Link und „Von wem?“.

### 2. App ins Internet stellen (Netlify)

1. Auf [netlify.com](https://www.netlify.com) mit deinem GitHub-Konto anmelden.
2. **Add new project > Import an existing project > GitHub** und das Repository `nachklang` auswählen. Die Einstellungen für den Build kommen automatisch aus `netlify.toml`.
3. Bevor du auf **Deploy** drückst, unter **Environment variables** zwei Werte eintragen. Du findest sie in Supabase über den Button **Connect** oben (oder unter **Project Settings > API Keys**):
   - `VITE_SUPABASE_URL` = die Project URL, z. B. `https://abcd1234.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = der **publishable** Key (beginnt mit `sb_publishable_`) oder, bei älteren Projekten, der `anon` Key
   Diese beiden Werte sind öffentlich gedacht und dürfen in die App. Den geheimen Schlüssel (`secret` oder `service_role`) bitte nirgends eintragen.
4. Deploy. Netlify zeigt dir danach die Adresse, z. B. `https://nachklang-frida.netlify.app`. Unter **Domain management** kannst du den Namen ändern.

### 3. Login einrichten

1. In Supabase unter **Authentication > URL Configuration** bei **Site URL** deine Netlify-Adresse eintragen und speichern.
2. Öffne die App, gib deine E-Mail-Adresse ein und tipp auf den Link in der Mail.
3. Danach, damit sich niemand sonst anmelden kann: **Authentication > Sign In / Providers**, dort **Allow new users to sign up** ausschalten.

### 4. Auf dem Android-Handy installieren

1. Die Netlify-Adresse in **Chrome** öffnen und anmelden.
2. Menü (⋮) > **Zum Startbildschirm hinzufügen** bzw. **App installieren**.
3. Beim ersten Sprechen fragt Chrome nach dem Mikrofon: erlauben.

### 5. Wachhalter einschalten (empfohlen)

Supabase pausiert kostenlose Projekte nach 7 Tagen ohne Nutzung. Wenn du Nachklang regelmäßig öffnest, passiert das nicht. Für Urlaubswochen gibt es einen kleinen automatischen Ping alle drei Tage:

1. Im GitHub-Repository **Settings > Secrets and variables > Actions > New repository secret**.
2. `SUPABASE_URL` und `SUPABASE_ANON_KEY` mit denselben Werten wie bei Netlify anlegen.
3. Unter **Actions** einmal „Supabase wachhalten“ öffnen und **Run workflow** drücken, um es zu testen.

Falls das Projekt doch einmal pausiert: im Supabase-Dashboard auf **Restore** drücken, nichts geht verloren.

## Claude dazuschalten (optional, jederzeit)

Nachklang läuft komplett ohne Claude und kostet dann nichts. Festhalten in eigenen Worten, Diktieren über die Spracherkennung deines Handys, Links, Fotos und PDFs als Anhang und die Suche funktionieren ganz normal.

Mit Claude kommen dazu: Links und PDFs auslesen, der Abgleich der Quelle mit deinen eigenen Worten, Vorschläge für Titel und Kernsatz nach dem Sprechen und eine Suche, die auch halbe Gedanken findet. Das kostet ein wenig Guthaben (siehe oben). Sobald die beiden Schritte erledigt sind, tippst du in Nachklang unter **Einstellungen > Claude** auf **Nochmal nachsehen**. Ältere Einträge kannst du danach einzeln mit **Claude fragen** auslesen lassen.

### Ohne Guthaben: mit deiner Claude-App anreichern

Wenn du ein Claude-Abo hast, geht das Anreichern auch ganz ohne API-Guthaben. In Nachklang unter **Einstellungen > Mit Claude anreichern** steht alles in drei Schritten:

1. **Exportieren:** nur die Einträge, die noch nicht angereichert sind, oder alle. Du bekommst eine Datei mit deinen Einträgen und einer fertigen Anleitung für Claude, bei Anhängen als ZIP mit deinen Fotos und PDFs.
2. **In Claude hochladen:** alle Dateien in einen neuen Chat ziehen und „Bitte folge der Anleitung in der Datei.“ schreiben. Claude erstellt die Datei `nachklang-anreicherung.json`.
3. **Zurückholen:** diese Datei in Nachklang auswählen (oder Claudes Antwort einfügen). Thema, Zusammenfassung, Kernpunkte, Abgleich, Verbindungen zwischen Einträgen und Muster über die ganze Sammlung landen in der App. Deine eigenen Worte werden nie verändert.

Das kannst du so oft wiederholen, wie du magst, zum Beispiel einmal im Monat.

### Schritt A: Claude-Schlüssel anlegen

1. Auf [console.anthropic.com](https://console.anthropic.com) ein Konto anlegen, unter **Billing** ein kleines Guthaben aufladen (z. B. 5 €) und am besten ein monatliches Limit setzen.
2. Unter **API Keys** einen neuen Schlüssel erstellen, z. B. „Nachklang“. Er wird nur einmal angezeigt, also gleich in Schritt B verwenden.

### Schritt B: Die Claude-Funktion in Supabase anlegen

1. In Supabase links **Edge Functions** öffnen, **Deploy a new function** und dann **Via Editor** wählen.
2. Als Namen genau `nachklang-ki` eintragen.
3. Den gesamten Inhalt der Datei [`supabase/functions/nachklang-ki/index.ts`](supabase/functions/nachklang-ki/index.ts) in den Editor einfügen (vorhandenen Beispielcode ersetzen) und **Deploy** drücken.
4. Unter **Edge Functions > Secrets** zwei Secrets anlegen:
   - `ANTHROPIC_API_KEY` = dein Schlüssel aus Schritt A
   - `ERLAUBTE_EMAIL` = deine E-Mail-Adresse (nur dein Konto darf Claude nutzen; ohne dieses Secret bleibt Claude gesperrt)

## Ausprobieren ohne Einrichtung

Ohne Supabase-Werte startet die App im **Probemodus**: Einträge bleiben nur in diesem Browser, Claude ist nicht verbunden. Unter Einstellungen kannst du fünf Beispieleinträge laden und die Suche testen, z. B. mit „irgendwas mit Licht und müde“.

Lokal starten (für Entwickler): `npm install`, dann `npm run dev`. Für die Verbindung eine Datei `.env.local` nach dem Muster von `.env.example` anlegen.

## Wie die App aufgebaut ist

- `src/` React-App (Vite), mobil zuerst. Texte auf Deutsch in du-Form.
  - `views/` Heute, Festhalten, Eintrag, Bearbeiten, Suche, Einstellungen, Anmelden, „Bald“-Seiten
  - `lib/daten.js` Speichern und Laden über Supabase, mit Zwischenspeicher fürs Lesen ohne Netz und einer Warteschlange für Einträge, die offline entstehen
  - `lib/suche.js` Suche direkt auf dem Gerät: sofort, auch offline; eigene Worte zählen mehr als der Quellentext. Online ergänzt Claude verwandte Wörter, damit auch halbe Gedanken treffen.
  - `lib/merkliste.js` Merkliste: Bücher, Filme, Artikel, die du noch willst. Ohne Zähler und Erinnerungen; was 90 Tage liegt, rutscht leise nach „Vielleicht irgendwann“. Ein Tipp macht daraus einen Eintrag.
  - `lib/sprache.js` Spracheingabe über die Web Speech API von Chrome (kostenlos)
- `supabase/migrations/` Datenmodell inklusive der Tabellen für Merkliste, Rückblick und Nachklang-Verlauf, damit diese später ohne Umbau dazukommen
- `supabase/functions/nachklang-ki/` die einzige Stelle, die mit der Claude API spricht. Der Schlüssel bleibt auf dem Server.

## Bewusst noch nicht in Version 1

- Monatsrückblick und Nachklang-Karte (nur angedeutet)
- Audio der Sprachaufnahme mitspeichern (es wird nur der Text gespeichert)
- Bei sehr großen PDFs nur die ersten Seiten lesen (aktuell: Hinweis bei Dateien über 20 MB)
- Import eines Exports
- Semantische Suche mit pgvector (die Suche nutzt vorerst Wortstämme plus Claudes verwandte Wörter)
- Dunkler Modus
