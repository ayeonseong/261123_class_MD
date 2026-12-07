-- =========================================================
-- 장바구니 · 주문 표 + 주문 함수 만들기
-- 사용법: 수파베이스 > SQL Editor > New query 에
--         이 파일 내용을 전부 붙여넣고 Run 을 누르세요.
-- (한 번만 실행하면 됩니다)
--
-- 흐름: 메뉴 팝업 [주문하기] → cart_items(장바구니)에 담김
--       → 장바구니 페이지 [결제하기] → place_order() 함수가
--         orders(주문) + order_items(주문한 메뉴)를 만들고 장바구니를 비워요.
-- 지금은 테스트 결제라서 실제로 돈이 나가지 않아요.
-- =========================================================


-- 1) 장바구니 표: "누가(user_id) 어떤 메뉴(menu_id)를 몇 개(quantity) 담았나"
create table cart_items (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,   -- 탈퇴하면 장바구니도 삭제
  menu_id bigint not null
    references menus (id) on delete cascade,        -- 메뉴를 지우면 장바구니에서도 삭제
  quantity integer not null default 1
    check (quantity between 1 and 99),              -- 1~99개까지
  created_at timestamptz default now(),
  primary key (user_id, menu_id)                    -- 같은 메뉴는 한 줄로 (개수만 늘어나요)
);


-- 2) 주문 표: 결제하기를 누를 때마다 한 줄씩 생겨요
create table orders (
  id bigint generated always as identity primary key,   -- 주문 번호
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  total_price integer not null,                         -- 총 결제 금액
  status text not null default '결제완료'
    check (status in ('결제완료', '준비중', '완료', '취소')),
  payment_method text not null default '테스트 결제',
  created_at timestamptz default now()
);


-- 3) 주문한 메뉴 표: 주문 하나에 메뉴 여러 줄
--    이름과 가격은 주문할 때 값을 그대로 적어 둬요 (나중에 메뉴 가격이 바뀌어도 주문 기록은 그대로)
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null
    references orders (id) on delete cascade,
  menu_id bigint
    references menus (id) on delete set null,       -- 메뉴를 지워도 주문 기록은 남아요
  menu_name text not null,
  price integer not null,                           -- 한 개 가격
  quantity integer not null check (quantity between 1 and 99)
);


-- 4) 보안 설정
alter table cart_items  enable row level security;
alter table orders      enable row level security;
alter table order_items enable row level security;

-- 장바구니: 자기 것만 보고 · 담고 · 개수 바꾸고 · 뺄 수 있어요
create policy "내 장바구니 보기" on cart_items for select to authenticated
  using (user_id = auth.uid());
create policy "내 장바구니 담기" on cart_items for insert to authenticated
  with check (user_id = auth.uid());
create policy "내 장바구니 개수 바꾸기" on cart_items for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "내 장바구니 빼기" on cart_items for delete to authenticated
  using (user_id = auth.uid());

-- 주문: 자기 주문 '보기'만 가능. 만들기는 아래 place_order() 함수로만 해요
--       (사이트에서 금액을 마음대로 바꿔 주문하지 못하게)
create policy "내 주문 보기" on orders for select to authenticated
  using (user_id = auth.uid());
create policy "내 주문 메뉴 보기" on order_items for select to authenticated
  using (exists (select 1 from orders where orders.id = order_items.order_id and orders.user_id = auth.uid()));

grant select, insert, update, delete on public.cart_items to authenticated;
grant select on public.orders, public.order_items to authenticated;


-- 5) 장바구니에 담기 함수: 고른 수량(p_quantity)만큼 담아요.
--    이미 담긴 메뉴면 원래 개수에 더해요 (최대 99)
create or replace function public.add_to_cart(p_menu_id bigint, p_quantity integer default 1)
returns integer            -- 담은 뒤 그 메뉴의 개수
language sql
as $$
  insert into public.cart_items (menu_id, quantity)
  values (p_menu_id, least(greatest(p_quantity, 1), 99))
  on conflict (user_id, menu_id)
  do update set quantity = least(public.cart_items.quantity + excluded.quantity, 99)
  returning quantity;
$$;

revoke execute on function public.add_to_cart(bigint, integer) from public, anon;
grant execute on function public.add_to_cart(bigint, integer) to authenticated;


-- 6) 결제하기(주문 완료) 함수
--    장바구니 → 주문으로 옮기고 장바구니를 비워요. 만든 주문 번호를 돌려줘요.
--    가격은 사이트가 보낸 값이 아니라 menus 표의 지금 가격으로 계산해요.
create or replace function public.place_order()
returns bigint
language plpgsql
security definer          -- orders 표에 직접 쓰기 권한이 없어서 관리자 권한으로 실행 (본인 것만 처리)
set search_path = ''
as $$
declare
  my_id uuid := auth.uid();
  new_order_id bigint;
  total integer;
begin
  if my_id is null then
    raise exception '로그인이 필요합니다.';
  end if;

  -- 장바구니 총액 (보이는 메뉴만)
  select sum(m.price * c.quantity) into total
  from public.cart_items c
  join public.menus m on m.id = c.menu_id
  where c.user_id = my_id and m.is_visible;

  if total is null then
    raise exception '장바구니가 비어 있습니다.';
  end if;

  -- 주문 한 줄 만들기
  insert into public.orders (user_id, total_price)
  values (my_id, total)
  returning id into new_order_id;

  -- 주문한 메뉴 옮겨 적기
  insert into public.order_items (order_id, menu_id, menu_name, price, quantity)
  select new_order_id, m.id, m.name, m.price, c.quantity
  from public.cart_items c
  join public.menus m on m.id = c.menu_id
  where c.user_id = my_id and m.is_visible;

  -- 장바구니 비우기
  delete from public.cart_items where user_id = my_id;

  return new_order_id;
end;
$$;

revoke execute on function public.place_order() from public, anon;
grant execute on function public.place_order() to authenticated;
