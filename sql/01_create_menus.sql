-- =========================================================
-- MELLOW BEAN 메뉴 테이블 만들기
-- 사용법: 수파베이스 > SQL Editor > New query 에
--         이 파일 내용을 전부 붙여넣고 Run 을 누르세요.
-- (한 번만 실행하면 됩니다)
-- =========================================================

-- 1) 메뉴 표 만들기
create table menus (
  id bigint generated always as identity primary key,
  name text not null,                 -- 메뉴 이름 (예: Cream Latte)
  price integer not null,             -- 가격, 숫자만 (예: 6500)
  description text,                   -- 메뉴 설명
  image_url text,                     -- 사진 주소 (예: images/menu-cream-latte.jpg)
  image_width integer,                -- 사진 가로 크기 (페이지 깜빡임 방지용)
  image_height integer,               -- 사진 세로 크기
  sort_order integer default 0,       -- 보여줄 순서 (작은 숫자가 먼저)
  is_visible boolean default true,    -- false 로 바꾸면 페이지에서 숨김
  created_at timestamptz default now()
);

-- 2) 지금 사이트에 있는 메뉴 3개 넣기
insert into menus (name, price, description, image_url, image_width, image_height, sort_order) values
  ('Cream Latte',      6500, '부드러운 크림과 에스프레소가 어우러진 시그니처 라떼', 'images/menu-cream-latte.jpg',      800, 691,  1),
  ('Classic Tiramisu', 7000, '진한 마스카포네 크림과 커피 향을 담은 수제 티라미수', 'images/menu-classic-tiramisu.jpg', 800, 602,  2),
  ('Mellow Ade',       6000, '레몬과 허브를 사용한 상큼한 시그니처 에이드',         'images/menu-mellow-ade.jpg',       800, 1062, 3);

-- 3) 보안 설정: 사이트 방문자는 '보기'만 가능
--    (메뉴 수정은 수파베이스 대시보드에서만 할 수 있어요)
alter table menus enable row level security;

create policy "누구나 메뉴 보기 가능"
  on menus for select
  using (true);

-- 4) 방문자(anon)에게 표 읽기 권한 주기
--    (최근 수파베이스는 이 권한을 자동으로 주지 않아요)
grant select on public.menus to anon, authenticated;
