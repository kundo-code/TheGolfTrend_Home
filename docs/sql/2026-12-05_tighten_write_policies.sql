-- 쓰기 권한을 '로그인한 모든 계정'에서 '관리자(tgt_is_admin())'로 좁힘 — Supabase에 이미 적용됨 (여러 번 실행해도 안전)
-- 대상: 상품·등록부 상태(kundo_site_state), 블로그·유튜브 수집 글(channel_posts), 이미지 저장소(TGT_product-media)
-- 읽기 권한(공개)은 그대로. 되돌리기: 아래 ROLLBACK 블록 실행
drop policy if exists "authenticated insert" on public.kundo_site_state;
drop policy if exists "authenticated update" on public.kundo_site_state;
drop policy if exists "admin insert" on public.kundo_site_state;
drop policy if exists "admin update" on public.kundo_site_state;
create policy "admin insert" on public.kundo_site_state for insert to authenticated with check (public.tgt_is_admin());
create policy "admin update" on public.kundo_site_state for update to authenticated using (public.tgt_is_admin()) with check (public.tgt_is_admin());

drop policy if exists "authenticated can insert channel posts" on public.channel_posts;
drop policy if exists "authenticated can update channel posts" on public.channel_posts;
drop policy if exists "authenticated can delete channel posts" on public.channel_posts;
drop policy if exists "admin insert channel posts" on public.channel_posts;
drop policy if exists "admin update channel posts" on public.channel_posts;
drop policy if exists "admin delete channel posts" on public.channel_posts;
create policy "admin insert channel posts" on public.channel_posts for insert to authenticated with check (public.tgt_is_admin());
create policy "admin update channel posts" on public.channel_posts for update to authenticated using (public.tgt_is_admin()) with check (public.tgt_is_admin());
create policy "admin delete channel posts" on public.channel_posts for delete to authenticated using (public.tgt_is_admin());

drop policy if exists "Authenticated users can upload" on storage.objects;
drop policy if exists "Authenticated users can update" on storage.objects;
drop policy if exists "Authenticated users can delete" on storage.objects;
drop policy if exists "tgt product media admin insert" on storage.objects;
drop policy if exists "tgt product media admin update" on storage.objects;
drop policy if exists "tgt product media admin delete" on storage.objects;
create policy "tgt product media admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'TGT_product-media' and public.tgt_is_admin());
create policy "tgt product media admin update" on storage.objects for update to authenticated using (bucket_id = 'TGT_product-media' and public.tgt_is_admin());
create policy "tgt product media admin delete" on storage.objects for delete to authenticated using (bucket_id = 'TGT_product-media' and public.tgt_is_admin());

/* ROLLBACK (예전: 로그인한 모든 계정이 쓰기 가능)
drop policy "admin insert" on public.kundo_site_state; drop policy "admin update" on public.kundo_site_state;
create policy "authenticated insert" on public.kundo_site_state for insert to authenticated with check (true);
create policy "authenticated update" on public.kundo_site_state for update to authenticated using (true) with check (true);
drop policy "admin insert channel posts" on public.channel_posts; drop policy "admin update channel posts" on public.channel_posts; drop policy "admin delete channel posts" on public.channel_posts;
create policy "authenticated can insert channel posts" on public.channel_posts for insert to authenticated with check (true);
create policy "authenticated can update channel posts" on public.channel_posts for update to authenticated using (true) with check (true);
create policy "authenticated can delete channel posts" on public.channel_posts for delete to authenticated using (true);
drop policy "tgt product media admin insert" on storage.objects; drop policy "tgt product media admin update" on storage.objects; drop policy "tgt product media admin delete" on storage.objects;
create policy "Authenticated users can upload" on storage.objects for insert to public with check (bucket_id = 'TGT_product-media' and auth.role() = 'authenticated');
create policy "Authenticated users can update" on storage.objects for update to public using (bucket_id = 'TGT_product-media' and auth.role() = 'authenticated');
create policy "Authenticated users can delete" on storage.objects for delete to public using (bucket_id = 'TGT_product-media' and auth.role() = 'authenticated');
*/
