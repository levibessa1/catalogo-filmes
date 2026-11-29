create table public.favoritos (
  user_id       uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  mode          text        not null check (mode in ('familia', 'casal')),
  movie_id      integer     not null check (movie_id > 0),
  title         text        not null,
  year          integer,
  poster_path   text,
  backdrop_path text,
  rating        jsonb,
  added_at      timestamptz not null default now(),
  primary key (user_id, mode, movie_id)
);

alter table public.favoritos enable row level security;
revoke all on public.favoritos from anon;

create policy "favoritos: dono lê"     on public.favoritos for select to authenticated using ((select auth.uid()) = user_id);
create policy "favoritos: dono cria"   on public.favoritos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "favoritos: dono altera" on public.favoritos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "favoritos: dono apaga"  on public.favoritos for delete to authenticated using ((select auth.uid()) = user_id);
