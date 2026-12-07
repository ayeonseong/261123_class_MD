// =========================================
// MELLOW BEAN 장바구니 페이지 (pages/장바구니.html 전용)
// auth.js 다음에 불러와요. (getSession, dbRequest, sitePath, updateCartCount는 auth.js에 있어요)
// 1) 로그인 확인 → 장바구니 불러오기
// 2) 메뉴 한 줄: 사진 · 이름 · 개수(− 1 +) · 금액 · 빼기
// 3) 결제하기 → 주문 완료 화면
//
// 표와 함수는 sql/08_create_cart_orders.sql 에서 만들어요.
// 지금은 테스트 결제라서 실제로 돈이 나가지 않아요.
// =========================================

const cartView = document.querySelector(".cart-view");
const cartStatus = document.querySelector(".cart-status");
const cartList = document.querySelector(".cart-list");
const cartSummary = document.querySelector(".cart-summary");
const cartTotalPrice = document.querySelector(".cart-total-price");
const payButton = document.querySelector(".pay-button");
const payMessage = cartSummary.querySelector(".auth-message");
const orderComplete = document.querySelector(".order-complete");

let cartItems = [];   // [{ quantity, menus: { id, name, price, image_url, ... } }, ...]

// 6500 → "6,500"
function formatPrice(price) {
  return Number(price).toLocaleString("ko-KR");
}

// 장바구니 총액
function cartTotal() {
  return cartItems.reduce(function (sum, item) {
    return sum + item.menus.price * item.quantity;
  }, 0);
}


// ---------- 1) 로그인 확인 → 장바구니 불러오기 ----------

async function loadCart() {
  const session = await getSession();
  if (!session) {
    location.href = sitePath("pages/로그인.html");   // 로그인 안 했으면 로그인 페이지로
    return;
  }

  try {
    // cart_items 표 + 연결된 menus 표 정보를 한 번에 (먼저 담은 순서)
    const rows = await dbRequest(session,
      "cart_items?select=quantity,menus(id,name,price,image_url,image_width,image_height,is_visible)&order=created_at.asc");

    // 숨긴 메뉴는 주문할 수 없어서 빼고 보여 줘요
    cartItems = rows.filter(function (row) { return row.menus && row.menus.is_visible !== false; });
    renderCart();
  } catch (error) {
    console.error("장바구니를 불러오지 못했어요:", error);
    cartStatus.textContent = "장바구니를 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
  }
}

function renderCart() {
  if (cartItems.length === 0) {
    cartStatus.innerHTML = '장바구니가 비어 있어요. <a href="' + sitePath("index.html#menu") + '">메뉴</a>에서 주문하기를 눌러 담아 보세요.';
    cartList.replaceChildren();
    cartSummary.hidden = true;
    return;
  }

  cartStatus.textContent = "";
  cartList.replaceChildren(...cartItems.map(makeCartItem));
  cartTotalPrice.textContent = formatPrice(cartTotal()) + "원";
  cartSummary.hidden = false;
}


// ---------- 2) 메뉴 한 줄 ----------

function makeCartItem(item) {
  const menu = item.menus;

  const li = document.createElement("li");
  li.className = "cart-item";

  const img = document.createElement("img");
  img.className = "cart-photo";
  img.src = sitePath(menu.image_url);
  img.alt = menu.name;
  if (menu.image_width) img.width = menu.image_width;
  if (menu.image_height) img.height = menu.image_height;

  // 이름 + 한 개 가격
  const info = document.createElement("div");
  info.className = "cart-info";
  const name = document.createElement("h2");
  name.className = "menu-name";
  name.textContent = menu.name;
  const unit = document.createElement("p");
  unit.className = "cart-unit";
  unit.textContent = formatPrice(menu.price);
  info.append(name, unit);

  // 개수: − 1 +
  const qty = document.createElement("div");
  qty.className = "cart-qty";
  const minus = makeQtyButton("−", menu.name + " 1개 빼기", item.quantity <= 1);
  const count = document.createElement("span");
  count.className = "cart-count";
  count.textContent = item.quantity;
  count.setAttribute("aria-label", item.quantity + "개");
  const plus = makeQtyButton("+", menu.name + " 1개 더하기", item.quantity >= 99);
  minus.addEventListener("click", function () { changeQuantity(item, item.quantity - 1, li); });
  plus.addEventListener("click", function () { changeQuantity(item, item.quantity + 1, li); });
  qty.append(minus, count, plus);

  // 이 메뉴 금액 (한 개 가격 × 개수)
  const line = document.createElement("p");
  line.className = "menu-price cart-line-price";
  line.textContent = formatPrice(menu.price * item.quantity);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "text-button cart-remove";
  remove.textContent = "빼기";
  remove.setAttribute("aria-label", menu.name + " 장바구니에서 빼기");
  remove.addEventListener("click", function () { removeItem(item, li); });

  li.append(img, info, qty, line, remove);
  return li;
}

function makeQtyButton(text, label, disabled) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "qty-button";
  btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.disabled = disabled;
  return btn;
}

// 이 줄의 버튼을 모두 잠그기 / 풀기 (요청 중에 두 번 눌리지 않게)
function lockRow(li, locked) {
  li.querySelectorAll("button").forEach(function (btn) { btn.disabled = locked; });
}

async function changeQuantity(item, quantity, li) {
  if (quantity < 1 || quantity > 99) return;
  lockRow(li, true);

  try {
    const session = await getSession();
    await dbRequest(session, "cart_items?menu_id=eq." + item.menus.id, {
      method: "PATCH",
      body: { quantity: quantity }
    });
    item.quantity = quantity;
    renderCart();
    updateCartCount();
  } catch (error) {
    console.error("개수 바꾸기 오류:", error);
    lockRow(li, false);
    showMessage(payMessage, "개수를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
  }
}

async function removeItem(item, li) {
  lockRow(li, true);

  try {
    const session = await getSession();
    await dbRequest(session, "cart_items?menu_id=eq." + item.menus.id, { method: "DELETE" });
    cartItems = cartItems.filter(function (other) { return other !== item; });
    renderCart();
    updateCartCount();
  } catch (error) {
    console.error("장바구니 빼기 오류:", error);
    lockRow(li, false);
    showMessage(payMessage, "메뉴를 빼지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
  }
}


// ---------- 3) 결제하기 → 주문 완료 ----------
// place_order 함수가 장바구니를 주문으로 옮기고 장바구니를 비워요.
// 금액은 수파베이스가 menus 표의 가격으로 다시 계산해요.

payButton.addEventListener("click", async function () {
  const total = cartTotal();
  const sure = confirm("총 " + formatPrice(total) + "원을 결제할까요?\n(테스트 결제라 실제로 돈이 나가지 않습니다)");
  if (!sure) return;

  payButton.disabled = true;
  payButton.textContent = "결제하는 중…";
  payMessage.textContent = "";

  try {
    const session = await getSession();
    if (!session) {
      location.href = sitePath("pages/로그인.html");
      return;
    }

    const orderId = await dbRequest(session, "rpc/place_order", { method: "POST", body: {} });

    // 방금 만든 주문을 다시 불러와서 보여 줘요 (수파베이스에 잘 저장됐는지 확인하는 셈)
    const orders = await dbRequest(session,
      "orders?select=id,total_price,order_items(menu_name,quantity)&id=eq." + orderId);
    showComplete(orders[0]);
    updateCartCount();
  } catch (error) {
    console.error("결제 오류:", error);
    showMessage(payMessage, error.detail === "장바구니가 비어 있습니다."
      ? "장바구니가 비어 있습니다. 새로고침해 주세요."
      : "결제하지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
    payButton.disabled = false;
    payButton.textContent = "결제하기";
  }
});

function showComplete(order) {
  orderComplete.querySelector(".complete-id").textContent = order.id;
  orderComplete.querySelector(".complete-items").textContent = order.order_items
    .map(function (item) { return item.menu_name + " " + item.quantity + "개"; })
    .join(", ");
  orderComplete.querySelector(".complete-price").textContent = formatPrice(order.total_price) + "원";

  cartView.hidden = true;
  orderComplete.hidden = false;
  orderComplete.focus();   // 화면 읽기 프로그램이 완료 문구를 바로 읽도록
}


loadCart();
