// =========================================
// MELLOW BEAN 마이페이지 스크립트 (마이페이지.html 전용)
// auth.js 다음에 불러와요. (getSession, fetchMyUser 등은 auth.js에 있어요)
// 1) 로그인 확인 → 내 정보 불러오기
// 2) 탭: 내 정보 · 즐겨찾는 메뉴 · 주문 내역 · 비밀번호 변경
// 3) 내 정보 보기 · 수정 (수정 칸은 서서히 나타나요)
// 4) 즐겨찾는 메뉴 · 4-1) 주문 내역
// 5) 비밀번호 변경 (이메일 가입자만)
// 6) 로그아웃 · 회원 탈퇴
// =========================================

let session = null;   // 로그인 정보
let me = null;        // 수파베이스에서 받은 내 정보


// ---------- 작은 도우미 ----------

// "2026-12-02T..." → "2026.12.02"
function formatDate(text) {
  if (!text) return "";
  return text.slice(0, 10).replaceAll("-", ".");
}

// "01012345678" → "010-1234-5678"
function formatPhone(digits) {
  if (!digits) return "";
  return digits.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
}

// "01012345678" → "010-****-5678" (화면에 보여 줄 때는 가운데를 가려요)
function maskPhone(digits) {
  if (!digits) return "";
  return digits.replace(/^(\d{3})(\d{3,4})(\d{4})$/, function (all, a, b, c) {
    return a + "-" + "*".repeat(b.length) + "-" + c;
  });
}

const PROVIDER_NAMES = { email: "이메일 로그인", kakao: "카카오 로그인", google: "구글 로그인" };


// ---------- 1) 로그인 확인 → 내 정보 불러오기 ----------

const greetName = document.querySelector(".greet-name");
const summaryText = document.querySelector(".summary-text");
let favoriteCount = null;   // 즐겨찾기 개수 (불러오기 전에는 null)

async function startMypage() {
  session = await getSession();
  if (!session) {
    location.href = sitePath("pages/로그인.html");   // 로그인 안 했으면 로그인 페이지로
    return;
  }

  try {
    me = await fetchMyUser(session);
  } catch (error) {
    console.error("내 정보를 불러오지 못했어요:", error);
    summaryText.textContent = "내 정보를 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
    return;
  }

  renderInfo();

  // 비밀번호 변경은 이메일로 가입한 사람만
  if (getProvider() === "email") {
    document.querySelector('[data-tab="password"]').hidden = false;
  }
  showTab(location.hash.slice(1));

  loadFavorites();
  loadOrders();
}

function getProvider() {
  return (me.app_metadata && me.app_metadata.provider) || "email";
}

function getMeta() {
  return me.user_metadata || {};
}

// 인사 · 요약 띠 · 내 정보 표 채우기
function renderInfo() {
  const meta = getMeta();
  const nickname = getNickname(me) || "회원";

  greetName.textContent = nickname;
  renderSummary();

  document.querySelector(".view-nickname").textContent = nickname;
  document.querySelector(".view-email").textContent = me.email || "등록되지 않음";
  document.querySelector(".view-phone").textContent = maskPhone(meta.phone) || "등록되지 않음";
  document.querySelector(".view-birthday").textContent = formatDate(meta.birthday) || "등록되지 않음";
}

// 요약 띠: 가입일 · 로그인 방법 · 즐겨찾는 메뉴 N개
function renderSummary() {
  const parts = [
    "가입일 " + formatDate(me.created_at),
    PROVIDER_NAMES[getProvider()] || "소셜 로그인"
  ];
  if (favoriteCount !== null) parts.push("즐겨찾는 메뉴 " + favoriteCount + "개");
  summaryText.textContent = parts.join(" · ");
}


// ---------- 2) 탭 ----------
// 주소 # 뒤가 탭 이름이에요. (#info, #favorites, #orders, #password)

const tabs = document.querySelectorAll(".mypage-tabs a");

function showTab(name) {
  const tab = document.querySelector('[data-tab="' + name + '"]');
  if (!tab || tab.hidden) name = "info";   // 없는 탭이면 내 정보

  tabs.forEach(function (link) {
    if (link.dataset.tab === name) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  document.querySelectorAll(".mypage-panel").forEach(function (panel) {
    panel.hidden = panel.id !== "panel-" + name;
  });
}

window.addEventListener("hashchange", function () {
  showTab(location.hash.slice(1));
});


// ---------- 3) 내 정보 수정 ----------

const infoView = document.querySelector(".info-view");
const viewMessage = infoView.querySelector(".auth-message");
const editForm = document.querySelector(".info-edit");
const editMessage = editForm.querySelector(".auth-message");
const editSubmit = editForm.querySelector("button[type=submit]");

setupNicknameSuggest(editForm.querySelector(".nickname-suggest"), editForm.nickname);

// '정보 수정 →': 표를 숨기고 수정 칸을 서서히 보여 줘요
document.querySelector(".edit-open").addEventListener("click", function () {
  const meta = getMeta();
  editForm.nickname.value = getNickname(me);
  editForm.phone.value = formatPhone(meta.phone);
  editForm.birthday.value = meta.birthday || "";
  editForm.birthday.max = new Date().toISOString().slice(0, 10);
  showMessage(editMessage, "", "");
  showMessage(viewMessage, "", "");

  infoView.hidden = true;
  editForm.hidden = false;
  requestAnimationFrame(function () {
    editForm.classList.add("is-open");   // CSS에서 0.2초 동안 서서히 나타나요
  });
  editForm.nickname.focus();
});

function closeEdit() {
  editForm.classList.remove("is-open");
  editForm.hidden = true;
  infoView.hidden = false;
}

editForm.querySelector(".edit-cancel").addEventListener("click", closeEdit);

editForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const nickname = editForm.nickname.value.trim();
  const phone = editForm.phone.value.trim();
  const birthday = editForm.birthday.value;

  if (nickname.length < 2 || nickname.length > 12) {
    showMessage(editMessage, "닉네임은 2~12자로 입력해 주세요. 추천 닉네임을 눌러도 됩니다.", "error");
    editForm.nickname.focus();
    return;
  }
  if (phone && !PHONE_PATTERN.test(phone)) {
    showMessage(editMessage, "휴대폰 번호를 010-1234-5678 모양으로 입력해 주세요.", "error");
    editForm.phone.focus();
    return;
  }
  if (birthday && birthday > new Date().toISOString().slice(0, 10)) {
    showMessage(editMessage, "생일은 오늘보다 앞선 날짜여야 합니다.", "error");
    editForm.birthday.focus();
    return;
  }

  editSubmit.disabled = true;
  editSubmit.textContent = "저장 중…";

  try {
    session = await getSession();
    const result = await updateMyUser(session, {
      data: {
        nickname: nickname,
        phone: phone.replace(/[^0-9]/g, ""),
        birthday: birthday
      }
    });

    if (result.ok) {
      me = result.data;
      updateSavedNickname(nickname);
      renderInfo();
      renderAuthNav();   // Header의 '닉네임님'도 바꾸기
      closeEdit();
      showMessage(viewMessage, "저장되었습니다.", "success");
    } else {
      showMessage(editMessage, toKoreanError(result.status, result.data), "error");
    }
  } catch (error) {
    console.error("정보 수정 오류:", error);
    showMessage(editMessage, NETWORK_ERROR, "error");
  }

  editSubmit.disabled = false;
  editSubmit.textContent = "저장";
});


// ---------- 4) 즐겨찾는 메뉴 ----------
// 메인 페이지의 메뉴 팝업에서 '♡ 즐겨찾기'를 누르면 담겨요.

const favoriteStatus = document.querySelector(".favorite-status");
const favoriteList = document.querySelector(".favorite-list");

async function loadFavorites() {
  try {
    // favorites 표 + 연결된 menus 표 정보를 한 번에 (최근에 담은 순서)
    const rows = await dbRequest(session,
      "favorites?select=menu_id,menus(id,name,price,image_url,image_width,image_height)&order=created_at.desc");

    const menus = rows.map(function (row) { return row.menus; }).filter(Boolean);
    favoriteCount = menus.length;
    renderSummary();

    if (menus.length === 0) {
      favoriteStatus.innerHTML = '아직 담은 메뉴가 없어요. <a href="' + sitePath("index.html#menu") + '">메뉴</a>에서 ♡ 즐겨찾기를 눌러 담아 보세요.';
      favoriteList.replaceChildren();
      return;
    }

    favoriteStatus.textContent = "";
    favoriteList.replaceChildren(...menus.map(makeFavoriteItem));
  } catch (error) {
    console.error("즐겨찾기를 불러오지 못했어요:", error);
    favoriteStatus.textContent = "즐겨찾는 메뉴를 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
  }
}

// 메뉴 하나: 사진 + (이름 · 가격) + '빼기' 버튼
function makeFavoriteItem(menu) {
  const li = document.createElement("li");
  li.className = "menu-item favorite-item";

  const img = document.createElement("img");
  img.className = "menu-photo";
  img.src = sitePath(menu.image_url);
  img.alt = menu.name;
  img.loading = "lazy";
  if (menu.image_width) img.width = menu.image_width;
  if (menu.image_height) img.height = menu.image_height;

  const head = document.createElement("div");
  head.className = "menu-head";

  const name = document.createElement("h3");
  name.className = "menu-name";
  name.textContent = menu.name;

  const price = document.createElement("p");
  price.className = "menu-price";
  price.textContent = Number(menu.price).toLocaleString("ko-KR");

  head.append(name, price);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "text-button favorite-remove";
  remove.textContent = "즐겨찾기에서 빼기";
  remove.addEventListener("click", async function () {
    remove.disabled = true;
    try {
      session = await getSession();
      await dbRequest(session, "favorites?menu_id=eq." + menu.id, { method: "DELETE" });
      loadFavorites();
    } catch (error) {
      console.error("즐겨찾기 빼기 오류:", error);
      remove.disabled = false;
      remove.textContent = "다시 시도해 주세요";
    }
  });

  li.append(img, head, remove);
  return li;
}


// ---------- 4-1) 주문 내역 ----------
// 장바구니 페이지에서 [결제하기]를 누르면 생긴 주문을 최근 순으로 보여 줘요.
// (orders · order_items 표는 sql/08_create_cart_orders.sql 에서 만들어요)

const orderStatus = document.querySelector(".order-status");
const orderList = document.querySelector(".order-list");

async function loadOrders() {
  try {
    const orders = await dbRequest(session,
      "orders?select=id,total_price,status,created_at,order_items(menu_name,quantity)&order=id.desc");

    if (orders.length === 0) {
      orderStatus.innerHTML = '아직 주문한 내역이 없어요. <a href="' + sitePath("index.html#menu") + '">메뉴</a>에서 주문하기를 눌러 장바구니에 담아 보세요.';
      orderList.replaceChildren();
      return;
    }

    orderStatus.textContent = "";
    orderList.replaceChildren(...orders.map(makeOrderItem));
  } catch (error) {
    console.error("주문 내역을 불러오지 못했어요:", error);
    orderStatus.textContent = "주문 내역을 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
  }
}

// 주문 하나: "주문 번호 12 · 2026.12.07 · 결제완료" / "Cream Latte 2개, Mellow Ade 1개" / "13,000원"
function makeOrderItem(order) {
  const li = document.createElement("li");
  li.className = "order-item";

  const head = document.createElement("p");
  head.className = "order-head";
  head.textContent = "주문 번호 " + order.id + " · " + formatDate(order.created_at) + " · " + order.status;

  const menus = document.createElement("p");
  menus.className = "order-menus";
  menus.textContent = order.order_items
    .map(function (item) { return item.menu_name + " " + item.quantity + "개"; })
    .join(", ");

  const price = document.createElement("p");
  price.className = "menu-price order-price";
  price.textContent = Number(order.total_price).toLocaleString("ko-KR") + "원";

  li.append(head, menus, price);
  return li;
}


// ---------- 5) 비밀번호 변경 ----------

const passwordForm = document.querySelector(".password-form");
const passwordMessage = passwordForm.querySelector(".auth-message");
const passwordSubmit = passwordForm.querySelector("button[type=submit]");
const passwordCheck = setupPasswordCheck(
  passwordForm.password, passwordForm.passwordConfirm,
  document.querySelector("#new-password-hint"), document.querySelector("#new-confirm-hint")
);

passwordForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const password = passwordForm.password.value;
  const passwordConfirm = passwordForm.passwordConfirm.value;

  if (password.length < 6) {
    passwordCheck.checkPassword();
    showMessage(passwordMessage, "비밀번호는 6자 이상이어야 합니다.", "error");
    passwordForm.password.focus();
    return;
  }
  if (password !== passwordConfirm) {
    passwordCheck.checkConfirm();
    showMessage(passwordMessage, "비밀번호가 틀립니다. 비밀번호 확인란을 다시 입력해 주세요.", "error");
    passwordForm.passwordConfirm.focus();
    return;
  }

  passwordSubmit.disabled = true;
  passwordSubmit.textContent = "바꾸는 중…";

  try {
    session = await getSession();
    const result = await updateMyUser(session, { password: password });

    if (result.ok) {
      passwordForm.reset();
      passwordCheck.checkPassword();
      passwordCheck.checkConfirm();
      showMessage(passwordMessage, "비밀번호가 변경되었습니다.", "success");
    } else {
      showMessage(passwordMessage, toKoreanError(result.status, result.data), "error");
    }
  } catch (error) {
    console.error("비밀번호 변경 오류:", error);
    showMessage(passwordMessage, NETWORK_ERROR, "error");
  }

  passwordSubmit.disabled = false;
  passwordSubmit.textContent = "비밀번호 변경";
});


// ---------- 6) 로그아웃 · 회원 탈퇴 ----------

document.querySelector(".logout-button").addEventListener("click", logout);

document.querySelector(".withdraw-button").addEventListener("click", async function () {
  const sure = confirm("정말 탈퇴할까요?\n즐겨찾는 메뉴 · 장바구니 · 주문 기록도 모두 지워지고, 되돌릴 수 없습니다.");
  if (!sure) return;

  try {
    session = await getSession();
    // sql/07_create_favorites.sql 에서 만든 함수: 로그인한 본인 계정만 지워요
    await dbRequest(session, "rpc/delete_my_account", { method: "POST", body: {} });
    clearSession();
    alert("탈퇴되었습니다. 그동안 MELLOW BEAN을 이용해 주셔서 감사합니다.");
    location.href = sitePath("index.html");
  } catch (error) {
    console.error("회원 탈퇴 오류:", error);
    alert("탈퇴하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
});


startMypage();
