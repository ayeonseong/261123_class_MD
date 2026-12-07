-- =========================================================
-- 주문 테스트 확인용 (보기만 해요, 아무것도 바꾸지 않아요)
-- 사용법: 사이트에서 [결제하기]를 누른 뒤
--         수파베이스 > SQL Editor 에 붙여넣고,
--         보고 싶은 부분(1, 2, 3 중 하나)만 드래그해서 선택한 다음 Run
--         (전부 Run 하면 맨 마지막 결과만 보여요)
-- =========================================================

-- 1) 최근 주문 10개: 주문 번호 · 주문한 사람 이메일 · 금액 · 상태 · 시간
select o.id as 주문번호,
       u.email as 이메일,
       o.total_price as 결제금액,
       o.status as 상태,
       o.payment_method as 결제방법,
       o.created_at as 주문시간
from orders o
join auth.users u on u.id = o.user_id
order by o.id desc
limit 10;

-- 2) 가장 최근 주문에 담긴 메뉴
select oi.order_id as 주문번호,
       oi.menu_name as 메뉴,
       oi.price as 가격,
       oi.quantity as 개수,
       oi.price * oi.quantity as 합계
from order_items oi
where oi.order_id = (select max(id) from orders)
order by oi.id;

-- 3) 지금 장바구니에 남아 있는 것 (결제하면 비어 있어야 정상)
select u.email as 이메일, m.name as 메뉴, c.quantity as 개수
from cart_items c
join auth.users u on u.id = c.user_id
join menus m on m.id = c.menu_id;
