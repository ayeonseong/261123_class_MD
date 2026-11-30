-- =========================================================
-- 새 메뉴 추가하기 (복사해서 쓰는 틀)
-- 사용법: SQL Editor > New query 에 붙여넣고
--         작은따옴표(' ') 안의 내용과 숫자만 바꿔서 Run
--
-- 칸 설명
--   name          메뉴 이름 (팝업 제목, 사진 설명으로도 쓰여요)
--   price         가격, 숫자만 (쉼표 없이 6500)
--   description   팝업에 나오는 설명
--   image_url     사진 주소: images 폴더에 사진을 넣고 'images/파일이름.jpg'
--   sort_order    보여줄 순서 (작은 숫자가 먼저, 같으면 먼저 넣은 메뉴가 먼저)
--
-- 사진은 4:5 비율 칸에 맞춰 잘려서 보여요. (세로로 긴 사진이 잘 어울려요)
-- 한 페이지에 12개까지 나오고, 13번째부터는 2페이지로 넘어가요.
-- =========================================================


-- [메뉴 1개 추가]
insert into menus (name, price, description, image_url, sort_order) values
  ('메뉴 이름', 6500, '팝업에 나올 메뉴 설명', 'images/파일이름.jpg', 10);


-- [메뉴 여러 개 한 번에 추가] 줄 끝은 쉼표(,), 마지막 줄만 세미콜론(;)
insert into menus (name, price, description, image_url, sort_order) values
  ('메뉴 이름 A', 6000, '설명 A', 'images/파일이름-a.jpg', 11),
  ('메뉴 이름 B', 6500, '설명 B', 'images/파일이름-b.jpg', 12),
  ('메뉴 이름 C', 7000, '설명 C', 'images/파일이름-c.jpg', 13);


-- [추가됐는지 확인]
select id, name, price, sort_order, is_visible from menus order by sort_order, id;
