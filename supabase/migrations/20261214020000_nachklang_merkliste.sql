-- Nachklang: Merkliste ("Will ich noch")
-- In Supabase: SQL Editor > New query > diesen ganzen Text einfügen > Run.
--
-- Die Tabelle "merkliste" gibt es schon seit der ersten Datei. Hier kommen nur zwei
-- optionale Felder dazu: ein Link (z. B. zu einem Artikel) und "Von wem?".
-- Ohne diese Datei funktioniert die Merkliste auch, nur ohne Link und "Von wem?".
-- Die Datei kann gefahrlos mehrmals ausgeführt werden.

alter table public.merkliste add column if not exists url text;
alter table public.merkliste add column if not exists autor_oder_quelle text not null default '';

-- Die Liste wird nach "zuletzt angefasst" sortiert.
create index if not exists merkliste_user_idx on public.merkliste (user_id, zuletzt_beruehrt_am desc);

-- Zugriff wie bei den anderen Tabellen (nur angemeldet, nur eigene Zeilen über RLS).
grant select, insert, update, delete on public.merkliste to authenticated;
revoke all on public.merkliste from anon;

-- Supabase soll die neuen Felder sofort kennen.
notify pgrst, 'reload schema';
