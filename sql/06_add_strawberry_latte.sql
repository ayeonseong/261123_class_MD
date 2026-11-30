-- =========================================================
-- Strawberry Latte 메뉴 추가
-- 사용법: SQL Editor > New query 에 붙여넣고 Run (한 번만 실행)
-- 사진: images/menu-strawberry-latte.jpg (800 × 1098)
-- =========================================================

insert into menus (name, price, description, image_url, image_width, image_height, sort_order) values
  ('Strawberry Latte', 6800, '생딸기를 직접 졸여 만든 청에 우유를 부어 부드럽게 마시는 딸기 라떼', 'images/menu-strawberry-latte.jpg', 800, 1098, 4);


-- [확인] 4번째에 Strawberry Latte 가 보이면 성공
select id, name, price, sort_order from menus order by sort_order, id;
