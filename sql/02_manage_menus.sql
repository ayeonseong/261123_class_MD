-- =========================================================
-- MELLOW BEAN 메뉴 관리용 SQL 모음
-- 필요한 부분만 골라서 복사 → SQL Editor 에 붙여넣고 Run 하세요.
-- 작은따옴표(' ') 안의 내용만 바꿔서 쓰면 됩니다.
-- =========================================================


-- [보기] 전체 메뉴 확인
select id, name, price, sort_order, is_visible from menus order by sort_order;


-- [추가] 새 메뉴 넣기 (여러 개 넣는 방법은 04_add_menu.sql 참고)
insert into menus (name, price, description, image_url, sort_order) values
  ('Strawberry Latte', 6800, '생딸기를 듬뿍 갈아 넣은 계절 한정 라떼', 'images/menu-strawberry-latte.jpg', 4);


-- [수정] 가격 바꾸기
update menus set price = 7000 where name = 'Cream Latte';


-- [수정] 설명 바꾸기
update menus set description = '새로운 설명을 여기에 적어요' where name = 'Cream Latte';


-- [숨기기] 잠깐 판매 중지 (삭제하지 않고 페이지에서만 안 보이게)
update menus set is_visible = false where name = 'Mellow Ade';


-- [다시 보이기]
update menus set is_visible = true where name = 'Mellow Ade';


-- [순서 바꾸기] 숫자가 작을수록 위에 보여요
update menus set sort_order = 1 where name = 'Classic Tiramisu';


-- [삭제] 완전히 지우기 (되돌릴 수 없어요)
delete from menus where name = 'Strawberry Latte';
