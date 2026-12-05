-- Private storage for child photos, videos, audio and documents.
-- Object paths must start with the child id: "<child_id>/<area>/<file>".
-- Files are only ever served through short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit)
values ('child-media', 'child-media', false, 52428800)
on conflict (id) do update set public = false;

create policy child_media_select on storage.objects for select to authenticated using (
  bucket_id = 'child-media'
  and public.has_child_access(public.try_uuid((storage.foldername(name))[1]), 'media', false));

create policy child_media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'child-media'
  and public.has_child_access(public.try_uuid((storage.foldername(name))[1]), 'media', true));

create policy child_media_update on storage.objects for update to authenticated using (
  bucket_id = 'child-media'
  and public.has_child_access(public.try_uuid((storage.foldername(name))[1]), 'media', true));

create policy child_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'child-media'
  and public.has_child_access(public.try_uuid((storage.foldername(name))[1]), 'media', true));
