create function public.active_account() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = (select auth.uid()));
$$;
revoke execute on function public.active_account() from public, anon;
grant execute on function public.active_account() to authenticated;

drop policy receipt_insert on storage.objects;
create policy receipt_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'receipts'
  and (select public.active_account())
  and name ~ ('^' || (select auth.uid())::text || '/[a-f0-9-]+\.(jpg|png|webp)$')
);
