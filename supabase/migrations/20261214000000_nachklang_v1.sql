-- Nachklang, Version 1: Datenmodell
-- In Supabase: SQL Editor > New query > diesen ganzen Text einfügen > Run.

-- Einträge -----------------------------------------------------------------
create table if not exists public.eintraege (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titel text not null default '',
  art text not null default 'Sonstiges'
    check (art in ('Buch','Artikel','Film','Podcast','Sonstiges')),
  autor_oder_quelle text not null default '',
  url text,
  eigene_worte text not null default '',
  kernsatz text not null default '',
  ueberraschung text not null default '',
  kontext text not null default '',
  thema text not null default '',
  -- Was Claude aus der Quelle liest (erst nach den eigenen Worten sichtbar)
  quellen_zusammenfassung text not null default '',
  quellen_kernpunkte jsonb not null default '[]'::jsonb,
  quellen_abgleich text not null default '',
  quellen_status text not null default 'keine'
    check (quellen_status in ('keine','offen','fertig','fehler')),
  quellen_hinweis text not null default '',
  status text not null default 'fertig' check (status in ('fertig','unverarbeitet')),
  erfasst_als text not null default 'Schreiben',
  erstellt_am timestamptz not null default now(),
  geaendert_am timestamptz not null default now()
);
create index if not exists eintraege_user_idx on public.eintraege (user_id, erstellt_am desc);

-- Anhänge (Foto, Dokument, Audio) ------------------------------------------
create table if not exists public.anhaenge (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eintrag_id uuid not null references public.eintraege(id) on delete cascade,
  typ text not null check (typ in ('Audio','Foto','Dokument')),
  datei text not null,           -- Pfad im Speicher-Bucket "anhaenge"
  dateiname text not null default '',
  mime text not null default '',
  transkript_oder_text text not null default '',
  erstellt_am timestamptz not null default now()
);
create index if not exists anhaenge_eintrag_idx on public.anhaenge (eintrag_id);

-- Für später: Merkliste, Rückblick, Nachklang-Verlauf ------------------------
create table if not exists public.merkliste (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titel text not null,
  art text not null default 'Sonstiges',
  warum text not null default '',
  erstellt_am timestamptz not null default now(),
  zuletzt_beruehrt_am timestamptz not null default now(),
  wird_zu_eintrag_id uuid references public.eintraege(id) on delete set null
);

create table if not exists public.rueckblicke (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  monat date not null,
  hauptthema text not null default '',
  text text not null default '',
  verknuepfte_eintrag_ids uuid[] not null default '{}',
  erstellt_am timestamptz not null default now()
);

create table if not exists public.nachklang_verlauf (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eintrag_id uuid not null references public.eintraege(id) on delete cascade,
  gezeigt_am timestamptz not null default now(),
  ausgeblendet boolean not null default false
);

-- geaendert_am automatisch setzen
create or replace function public.setze_geaendert_am() returns trigger
language plpgsql as $$ begin new.geaendert_am = now(); return new; end $$;
drop trigger if exists eintraege_geaendert on public.eintraege;
create trigger eintraege_geaendert before update on public.eintraege
  for each row execute function public.setze_geaendert_am();

-- Zugriff: jede Person sieht nur ihre eigenen Daten -------------------------
do $$
declare t text;
begin
  foreach t in array array['eintraege','anhaenge','merkliste','rueckblicke','nachklang_verlauf'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "nur_eigene" on public.%I', t);
    execute format('create policy "nur_eigene" on public.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Wachhalter: winzige öffentliche Funktion, die nichts verrät.
-- Ein geplanter Aufruf alle paar Tage verhindert, dass Supabase das Projekt pausiert.
create or replace function public.ping() returns text language sql stable as $$ select 'ok'::text $$;
grant execute on function public.ping() to anon;

-- Dateispeicher für Anhänge (privat) ---------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('anhaenge', 'anhaenge', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "anhaenge_eigene_lesen" on storage.objects;
drop policy if exists "anhaenge_eigene_schreiben" on storage.objects;
drop policy if exists "anhaenge_eigene_loeschen" on storage.objects;
create policy "anhaenge_eigene_lesen" on storage.objects for select to authenticated
  using (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "anhaenge_eigene_schreiben" on storage.objects for insert to authenticated
  with check (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "anhaenge_eigene_loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'anhaenge' and (storage.foldername(name))[1] = (select auth.uid())::text);
