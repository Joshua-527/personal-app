-- 上岸系统 · Supabase 初始化脚本
-- 用法：Supabase 控制台 → 左侧 SQL Editor → New query → 整段粘贴 → Run
-- 生成后无需再跑第二次（脚本是幂等的：重复执行不会报错，也不会清数据）

create table if not exists public.records (
  id          text primary key,
  entity      text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create index if not exists records_entity_idx on public.records (entity);
create index if not exists records_updated_idx on public.records (updated_at desc);

alter table public.records enable row level security;

-- 个人单用户应用：只允许用 publishable(anon) key 的客户端读写这一张表。
-- 注意：publishable key 会写在前端代码里，拿到它的人理论上能读写你的数据。
-- 个人自查表够用；以后要更安全，改成登录后按 user_id 隔离。
drop policy if exists "personal all" on public.records;
create policy "personal all" on public.records
  for all to anon
  using (true)
  with check (true);

grant select, insert, update, delete on public.records to anon;
grant select, insert, update, delete on public.records to authenticated;

-- 自检：应返回 0 行、不报错
select count(*) as rows_now from public.records;
