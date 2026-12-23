begin;
create table public.club_members(user_id uuid primary key references auth.users, participant text unique not null check(participant in ('Kaio','Caroline','Nayra')),active boolean not null default true);
create function public.is_club_member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.club_members where active and user_id=auth.uid())
$$;
revoke all on function public.is_club_member() from public,anon;
grant execute on function public.is_club_member() to authenticated;
create table public.profiles(user_id uuid primary key references public.club_members,display_name text not null check(length(trim(display_name)) between 1 and 32 and display_name !~ '@'),avatar_path text check(avatar_path=user_id::text||'/avatar.webp'),color text not null check(color~'^#[0-9a-fA-F]{6}$'));
create table public.reader_preferences(user_id uuid primary key references public.club_members,mode text default 'single' not null check(mode in ('single','double','vertical')),fit text not null default 'height' check(fit in ('height','width','original')),zoom numeric not null default 1 check(zoom between 0.5 and 4), direction text not null default 'ltr' check(direction in ('ltr','rtl')),spoiler_protection boolean not null default true, keep_awake boolean not null default false);
create function public.setup_member() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.profiles values(new.user_id,new.participant,null,case new.participant when 'Kaio' then '#D9BA79' when 'Caroline' then '#9C87D5' else '#76B69D' end);
 insert into public.reader_preferences(user_id) values(new.user_id);
 return new;
end $$;
create trigger setup after insert on public.club_members for each row execute function public.setup_member();
create table public.arcs(id integer primary key,title text not null,sort_order integer unique not null);
create table public.comics(id text primary key,reading_order integer not null unique deferrable,series text not null,display_series text not null,issue_number text not null,publication_year integer not null,arc_id integer not null references public.arcs,writer text not null,title text,file_format text,file_path text,cover_path text,page_count integer check(page_count between 1 and 250),checksum text,file_size bigint check(file_size between 1 and 181000000),availability boolean default false not null,is_optional boolean default false not null,unique(series,publication_year,issue_number),check(not availability or (file_format is not distinct from 'CBZ' and num_nonnulls(file_path,cover_path,page_count,checksum,file_size)=5)));
create type public.read_state as enum ('new','reading','done');
create table public.reading_progress(user_id uuid references public.club_members,comic_id text references public.comics,primary key(user_id,comic_id),status public.read_state not null,current_page integer not null,total_pages integer not null,furthest_page integer not null,revision integer not null,updated_at timestamptz not null default now(),check(current_page between 1 and furthest_page and furthest_page<=total_pages and revision>0));
create function public.progress(book text,expected integer,action text,position_in_book integer) returns public.reading_progress language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.reading_progress; n integer; s public.read_state; f integer;
begin
 if not public.is_club_member() then raise exception 'forbidden';end if;
 select page_count into n from public.comics where id=book for share;
 if n is null or position_in_book not between 1 and n or action not in ('reset','save','finish') or action is null then raise exception 'invalid page';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text||book));
 select * into p from public.reading_progress where user_id=u and comic_id=book for update;
 if expected is distinct from coalesce(p.revision,0) then raise exception 'revision conflict';end if;
 s:=case when action='reset' then 'new' when action='finish' or p.status='done' then 'done' else 'reading' end;
 f:=case when action='reset' then 1 when s='done' then n else greatest(position_in_book,p.furthest_page) end;
 insert into public.reading_progress values(u,book,s,case when action='reset' then 1 else position_in_book end,n,f,expected+1,clock_timestamp())
 on conflict(user_id,comic_id) do update set status=excluded.status,current_page=excluded.current_page,total_pages=n,furthest_page=f,revision=expected+1,updated_at=excluded.updated_at returning * into p;
 return p;
end $$;
revoke all on function public.progress from public,anon;
grant execute on function public.progress to authenticated;
create table public.notes(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references public.club_members,comic_id text references public.comics,arc_id integer references public.arcs,page integer check(page>0),body text not null check(length(trim(body)) between 1 and 3000),visibility text not null default 'private' check(visibility in ('private','shared')),created_at timestamptz default now() not null,updated_at timestamptz default now() not null,check(comic_id is not null or (arc_id is not null and page is null)));
create table public.comments(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references public.club_members,comic_id text not null references public.comics,parent_id uuid references public.comments,page integer check(page>0),body text not null check(length(trim(body)) between 1 and 3000),is_spoiler boolean not null default false,deleted boolean not null default false,created_at timestamptz default now() not null,updated_at timestamptz default now() not null);
create table public.comment_reactions(comment_id uuid references public.comments,user_id uuid default auth.uid() references public.club_members,primary key(comment_id,user_id));
create table public.ratings(user_id uuid default auth.uid() references public.club_members,comic_id text references public.comics,stars integer not null check(stars between 1 and 5),primary key(user_id,comic_id));
create table public.favorites(user_id uuid default auth.uid() references public.club_members,comic_id text references public.comics,visibility text not null default 'shared' check(visibility in ('private','shared')),primary key(user_id,comic_id));
create table public.bookmarks(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references public.club_members,comic_id text not null references public.comics,page integer not null check(page>0),label text not null check(length(label)<=120),unique(user_id,comic_id,page));
create function public.validate_entry() returns trigger language plpgsql set search_path='' as $$
begin
 if new.page is not null and not exists(select from public.comics where id=new.comic_id and page_count>=new.page) then raise exception 'invalid page'; end if;
 if tg_table_name='comments' then
 if tg_op='UPDATE' and old.deleted then raise exception 'deleted';end if;
 if tg_op='INSERT' and new.parent_id is not null and not exists(select from public.comments where id=new.parent_id and parent_id is null and comic_id=new.comic_id and not deleted) then raise exception 'invalid parent';end if;
 if new.deleted then new.body:='Comentário removido';end if;
 end if;
 if tg_table_name<>'bookmarks' then new.updated_at:=now();end if;
 return new;
end $$;
create index comments_order on public.comments(comic_id,created_at);
create index comments_author on public.comments(user_id);
create index notes_author on public.notes(user_id);
create index notes_comic on public.notes(comic_id);
create index progress_comic on public.reading_progress(comic_id);
create index ratings_comic on public.ratings(comic_id);
create index favorites_comic on public.favorites(comic_id);
do $$
declare t text; cols text; own text:='public.is_club_member() and user_id=auth.uid()'; predicate text;
begin
 foreach t in array array['club_members','profiles','reader_preferences','arcs','comics','reading_progress','notes','comments','comment_reactions','ratings','favorites','bookmarks'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated, public',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 predicate:=case when t in ('bookmarks','reader_preferences') then own when t in ('favorites','notes') then 'public.is_club_member() and (visibility=''shared'' or user_id=auth.uid())' when t='club_members' then 'public.is_club_member() and active' else 'public.is_club_member()' end;
 execute format('create policy see on public.%I for select to authenticated using (%s)',t,predicate);
 if t in ('comments','notes','bookmarks') then execute format('create trigger validate before insert or update on public.%I for each row execute function public.validate_entry()',t);end if;
 if t in ('comments','notes','ratings','favorites','bookmarks','comment_reactions') then
 cols:=case t when 'comments' then 'comic_id,parent_id,body,page,is_spoiler' when 'notes' then 'comic_id,arc_id,page,body,visibility' when 'ratings' then 'comic_id,stars' when 'favorites' then 'comic_id,visibility' when 'bookmarks' then 'comic_id,page,label' else 'comment_id' end;
 execute format('grant insert(%s) on public.%I to authenticated',cols,t);
 execute format('create policy add_own on public.%I for insert to authenticated with check (%s)',t,own);
 if t<>'comments' then
 execute format('grant delete on public.%I to authenticated',t);
 execute format('create policy remove_own on public.%I for delete to authenticated using (%s)',t,own);
 end if;
 end if;
 cols:=case t when 'profiles' then 'display_name,color,avatar_path' when 'reader_preferences' then 'mode,fit,zoom,direction,spoiler_protection,keep_awake' when 'notes' then 'body,visibility' when 'comments' then 'body,deleted,is_spoiler' when 'ratings' then 'stars' when 'favorites' then 'visibility' when 'bookmarks' then 'label' end;
 if cols is not null then
 execute format('grant update(%s) on public.%I to authenticated',cols,t);
 execute format('create policy edit_own on public.%I for update to authenticated using (%s) with check (%s)',t,own,own);
 end if;
 if t in ('comments','reading_progress','ratings','comment_reactions','profiles','notes') then execute format('alter publication supabase_realtime add table public.%I',t);end if;
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',false,1048576,array['image/webp']),('covers','covers',false,2097152,array['image/webp']),('comics','comics',false,181000000,array['application/zip']);
create policy club_read on storage.objects for select to authenticated using(bucket_id in ('comics','covers','avatars') and public.is_club_member());
create policy avatar_insert on storage.objects for insert to authenticated with check(bucket_id='avatars' and public.is_club_member() and name=auth.uid()::text||'/avatar.webp');
create policy avatar_edit on storage.objects for update to authenticated using(bucket_id='avatars' and public.is_club_member() and name=auth.uid()::text||'/avatar.webp') with check(bucket_id='avatars' and public.is_club_member() and name=auth.uid()::text||'/avatar.webp');
create policy avatar_delete on storage.objects for delete to authenticated using(bucket_id='avatars' and public.is_club_member() and name=auth.uid()::text||'/avatar.webp');
commit;
