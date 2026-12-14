-- Nachklang: Zugriff der angemeldeten App auf die Tabellen freigeben,
-- dazu Platz für Verbindungen zwischen Einträgen und für Muster, die Claude in der Sammlung erkennt.
-- In Supabase: SQL Editor > New query > diesen ganzen Text einfügen > Run.
--
-- Warum: Neue Supabase-Projekte (seit Mai 2026) geben neue Tabellen nicht mehr
-- automatisch für die App frei. Ohne diese Freigabe kann Nachklang weder laden
-- noch speichern ("permission denied for table eintraege").
-- Nur angemeldete Nutzer bekommen Zugriff, nicht anonyme Besucher. Welche Zeilen
-- jemand sieht, regelt weiterhin die Zeilen-Sicherheit (RLS) aus der ersten Datei:
-- jede Person nur ihre eigenen Einträge.
-- Die Datei kann gefahrlos mehrmals ausgeführt werden.

-- Verbindungen: zu welchen anderen Einträgen dieser passt, und warum. [{ "id": "...", "warum": "..." }]
alter table public.eintraege add column if not exists verbindungen jsonb not null default '[]'::jsonb;

-- Muster: was Claude über mehrere Einträge hinweg sieht (wiederkehrende Themen, Spannungen, Entwicklungen).
create table if not exists public.muster (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titel text not null default '',
  text text not null default '',
  eintrag_ids uuid[] not null default '{}',
  quelle text not null default 'Claude',
  erstellt_am timestamptz not null default now()
);
create index if not exists muster_user_idx on public.muster (user_id, erstellt_am desc);
alter table public.muster enable row level security;
drop policy if exists "nur_eigene" on public.muster;
create policy "nur_eigene" on public.muster for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.eintraege,
  public.anhaenge,
  public.merkliste,
  public.rueckblicke,
  public.nachklang_verlauf,
  public.muster
to authenticated;

-- Anonyme Besucher brauchen keinen Tabellenzugriff, nur den Wachhalter-Ping.
revoke all on
  public.eintraege,
  public.anhaenge,
  public.merkliste,
  public.rueckblicke,
  public.nachklang_verlauf,
  public.muster
from anon;
