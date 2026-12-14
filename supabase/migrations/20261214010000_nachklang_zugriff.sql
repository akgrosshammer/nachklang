-- Nachklang: Zugriff der angemeldeten App auf die Tabellen freigeben.
-- In Supabase: SQL Editor > New query > diesen ganzen Text einfügen > Run.
--
-- Warum: Neue Supabase-Projekte (seit Mai 2026) geben neue Tabellen nicht mehr
-- automatisch für die App frei. Ohne diese Freigabe kann Nachklang weder laden
-- noch speichern ("permission denied for table eintraege").
-- Nur angemeldete Nutzer bekommen Zugriff, nicht anonyme Besucher. Welche Zeilen
-- jemand sieht, regelt weiterhin die Zeilen-Sicherheit (RLS) aus der ersten Datei:
-- jede Person nur ihre eigenen Einträge.
-- Die Datei kann gefahrlos mehrmals ausgeführt werden.

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.eintraege,
  public.anhaenge,
  public.merkliste,
  public.rueckblicke,
  public.nachklang_verlauf
to authenticated;

-- Anonyme Besucher brauchen keinen Tabellenzugriff, nur den Wachhalter-Ping.
revoke all on
  public.eintraege,
  public.anhaenge,
  public.merkliste,
  public.rueckblicke,
  public.nachklang_verlauf
from anon;
