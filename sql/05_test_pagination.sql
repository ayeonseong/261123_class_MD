-- =========================================================
-- 페이지 넘김 테스트용 (확인 후 꼭 지우세요)
-- 기존 사진을 돌려 써서 '테스트 메뉴' 12개를 넣어요.
-- 기존 3개 + 12개 = 15개 → 1페이지 12개, 2페이지 3개
-- =========================================================


-- [1단계] 테스트 메뉴 12개 넣기
insert into menus (name, price, description, image_url, sort_order)
select
  '테스트 메뉴 ' || n,
  5000 + n * 100,
  '페이지 넘김을 확인하기 위한 테스트 메뉴예요.',
  (array['images/menu-cream-latte.jpg',
         'images/menu-classic-tiramisu.jpg',
         'images/menu-mellow-ade.jpg',
         'images/menu-strawberry-latte.jpg'])[(n - 1) % 4 + 1],
  100 + n
from generate_series(1, 12) as n;


-- [2단계] 확인이 끝나면 테스트 메뉴만 지우기
--   파일 전체를 실행하면 넣자마자 지워지니까 일부러 막아 뒀어요.
--   확인이 끝난 뒤, 아래 줄 맨 앞의 "-- "를 지우고 그 줄만 실행하세요.
-- delete from menus where name like '테스트 메뉴 %';
