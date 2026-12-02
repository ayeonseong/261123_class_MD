-- =========================================================
-- 즐겨찾는 메뉴 표 + 회원 탈퇴 함수 만들기 (마이페이지용)
-- 사용법: 수파베이스 > SQL Editor > New query 에
--         이 파일 내용을 전부 붙여넣고 Run 을 누르세요.
-- (한 번만 실행하면 됩니다)
-- =========================================================

-- 1) 즐겨찾기 표: "누가(user_id) 어떤 메뉴(menu_id)를 담았나"
create table favorites (
  user_id uuid not null default auth.uid()          -- 담은 사람 (로그인한 사람이 자동으로 들어가요)
    references auth.users (id) on delete cascade,   -- 회원이 탈퇴하면 그 사람 즐겨찾기도 함께 삭제
  menu_id bigint not null
    references menus (id) on delete cascade,        -- 메뉴를 지우면 즐겨찾기에서도 삭제
  created_at timestamptz default now(),
  primary key (user_id, menu_id)                    -- 같은 메뉴를 두 번 담지 못하게
);

-- 2) 보안 설정: 자기 즐겨찾기만 보고 · 담고 · 뺄 수 있어요
alter table favorites enable row level security;

create policy "내 즐겨찾기 보기"
  on favorites for select to authenticated
  using (user_id = auth.uid());

create policy "내 즐겨찾기 담기"
  on favorites for insert to authenticated
  with check (user_id = auth.uid());

create policy "내 즐겨찾기 빼기"
  on favorites for delete to authenticated
  using (user_id = auth.uid());

-- 로그인한 사람(authenticated)에게만 권한 주기 (방문자 anon은 X)
grant select, insert, delete on public.favorites to authenticated;


-- 3) 회원 탈퇴 함수: 로그인한 본인 계정만 지워요
--    (사이트에서 auth.users를 직접 지울 수 없어서 함수로 만들어요)
create or replace function public.delete_my_account()
returns void
language sql
security definer          -- 관리자 권한으로 실행 (그래서 아래에서 본인만 지우도록 막아요)
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

-- 방문자는 못 쓰고, 로그인한 사람만 쓸 수 있게
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
