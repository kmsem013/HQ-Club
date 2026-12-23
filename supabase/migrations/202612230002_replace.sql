begin;
-- A new file can shift existing page numbers. Require a reviewed one-based map.
alter table public.bookmarks drop constraint bookmarks_user_id_comic_id_page_key;
alter table public.bookmarks add unique(user_id,comic_id,page) deferrable initially immediate;
create function public.publish_edition(book text,previous_hash text,version_hash text,cover_hash text,bytes bigint,pages integer,page_map integer[] default null)
returns void language plpgsql security invoker set search_path='' as $$
declare prior public.comics;
begin
 select * into strict prior from public.comics where id=book for update;
 if prior.checksum is distinct from previous_hash then raise exception 'version conflict';end if;
 if version_hash !~ '^[a-f0-9]{64}$' or cover_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid checksum';end if;
 update public.comics set file_path=book||'/'||version_hash||'.cbz',cover_path=book||'/'||cover_hash||'.webp',
 file_format='CBZ',availability=true,file_size=bytes,checksum=version_hash,page_count=pages where id=book;
 if prior.page_count is not null and prior.page_count<>pages then
 if page_map is null or cardinality(page_map)<>prior.page_count or array_ndims(page_map)<>1 or array_lower(page_map,1)<>1 or
 exists(select from generate_subscripts(page_map,1) i where page_map[i] is null or page_map[i] not between 1 and pages or page_map[i]<page_map[i-1])
 then raise exception 'invalid page map'; end if;
 set constraints all deferred;
 update public.reading_progress set total_pages=pages,revision=revision+1,updated_at=now(),
 current_page=page_map[current_page],furthest_page=case when status='done' then pages else page_map[furthest_page] end where comic_id=book;
 update public.notes set page=page_map[page] where comic_id=book and page is not null;
 update public.comments set page=page_map[page] where comic_id=book and page is not null and not deleted;
 update public.bookmarks set page=page_map[page] where comic_id=book;
 end if;
end $$;
revoke all on function public.publish_edition from public,anon,authenticated;
grant execute on function public.publish_edition to service_role;
commit;
