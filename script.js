// =========================================
// MELLOW BEAN 스크립트
// 1) 첫 화면 사진 크로스페이드 슬라이드
// 2) 스크롤하면 메뉴가 아래에서 위로 올라오기
//    2-1) 수파베이스에서 메뉴 불러오기 (한 페이지 12개, 넘치면 페이지 번호)
//    2-2) 메뉴를 누르면 설명 팝업
// 3) "#"으로 시작하는 링크를 누르면 그 Section으로 부드럽게 이동
// =========================================

// 기기에서 '움직임 줄이기'를 켰는지 확인
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;


// ---------- 1) 첫 화면 슬라이드 ----------

const SLIDE_TIME = 6000; // 한 장을 보여 주는 시간 (6초)

const hero = document.querySelector(".hero");
const slides = document.querySelectorAll(".hero-slide");
const dots = document.querySelectorAll(".hero-dot");

let current = 0;     // 지금 보이는 사진 번호 (0부터 시작)
let timer = null;    // 자동 넘김 타이머

// n번 사진을 보여 주기
function showSlide(n) {
  slides[current].classList.remove("is-active");
  dots[current].classList.remove("is-active");

  current = n;

  slides[current].classList.add("is-active");
  dots[current].classList.add("is-active");
}

// 다음 사진으로 (마지막 다음은 처음으로)
function nextSlide() {
  showSlide((current + 1) % slides.length);
}

function startSlides() {
  if (reduceMotion) return;   // 움직임 줄이기를 켠 사람은 첫 장만
  stopSlides();
  timer = setInterval(nextSlide, SLIDE_TIME);
}

function stopSlides() {
  clearInterval(timer);
}

// 점을 누르면 그 사진으로
dots.forEach(function (dot, index) {
  dot.addEventListener("click", function () {
    showSlide(index);
  });
});

// 마우스를 올리거나 키보드로 들어가면 멈추고, 벗어나면 다시 시작
hero.addEventListener("mouseenter", stopSlides);
hero.addEventListener("mouseleave", startSlides);
hero.addEventListener("focusin", stopSlides);
hero.addEventListener("focusout", startSlides);

startSlides();


// ---------- 2) 스크롤하면 아래에서 위로 올라오기 ----------
// class="reveal"이 붙은 요소가 화면에 들어오면 is-visible을 붙여요.
// 한 번 올라온 요소는 다시 숨기지 않아요.

let revealObserver = null;

if (!reduceMotion && "IntersectionObserver" in window) {
  document.documentElement.classList.add("reveal-ready");

  revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });   // 요소가 15% 보이면 시작
}

// 받은 요소들에 '올라오기' 효과 걸기 (나중에 새로 생긴 메뉴에도 쓰여요)
function watchReveal(elements) {
  elements.forEach(function (el) {
    if (revealObserver) {
      revealObserver.observe(el);
    } else {
      el.classList.add("is-visible");
    }
  });
}

watchReveal(document.querySelectorAll(".reveal"));


// ---------- 2-1) 수파베이스에서 메뉴 불러오기 ----------
// 수파베이스 menus 표에서 메뉴를 가져와 화면에 채워요.
// 메뉴 추가·수정·삭제는 sql 폴더의 SQL로 하면 새로고침할 때 바로 반영돼요.

// 수파베이스 주소(SUPABASE_URL)와 키(SUPABASE_KEY)는 auth.js에 있어요.

const PER_PAGE = 12;   // 한 페이지에 보여 줄 메뉴 수 (한 줄 4개 × 3줄)

const menuSection = document.querySelector("#menu");
const menuList = document.querySelector(".menu-list");
const menuStatus = document.querySelector(".menu-status");
const pagination = document.querySelector(".pagination");

let allMenus = [];     // 수파베이스에서 받은 전체 메뉴
let currentPage = 1;   // 지금 보고 있는 페이지

// 6500 → "6,500"
function formatPrice(price) {
  return Number(price).toLocaleString("ko-KR");
}

// 메뉴 하나를 <li>로 만들기: 사진 + (이름 · 가격). 누르면 팝업이 열려요.
function makeMenuItem(menu) {
  const li = document.createElement("li");
  li.className = "menu-item reveal";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-card";
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", function () {
    openMenuModal(menu);
  });

  const img = document.createElement("img");
  img.className = "menu-photo";
  img.src = menu.image_url;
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
  price.textContent = formatPrice(menu.price);

  head.append(name, price);
  button.append(img, head);
  li.append(button);
  return li;
}

// n번 페이지의 메뉴 12개 보여 주기
function showPage(page) {
  currentPage = page;

  const start = (page - 1) * PER_PAGE;
  const pageMenus = allMenus.slice(start, start + PER_PAGE);

  const items = pageMenus.map(makeMenuItem);
  menuList.replaceChildren(...items);
  watchReveal(items);

  renderPagination();
}

// 페이지 번호 버튼 만들기 (메뉴가 12개 이하면 숨김)
function renderPagination() {
  const totalPages = Math.ceil(allMenus.length / PER_PAGE);

  if (totalPages <= 1) {
    pagination.hidden = true;
    pagination.replaceChildren();
    return;
  }

  const buttons = [];

  buttons.push(makePageButton("←", currentPage - 1, "이전 페이지", currentPage === 1));

  for (let page = 1; page <= totalPages; page++) {
    const btn = makePageButton(String(page), page, page + "페이지", false);
    if (page === currentPage) btn.setAttribute("aria-current", "page");
    buttons.push(btn);
  }

  buttons.push(makePageButton("→", currentPage + 1, "다음 페이지", currentPage === totalPages));

  pagination.replaceChildren(...buttons);
  pagination.hidden = false;
}

function makePageButton(text, page, label, disabled) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "page-btn";
  btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.disabled = disabled;

  btn.addEventListener("click", function () {
    showPage(page);

    // 페이지를 바꾸면 메뉴 Section 맨 위로 (Header에 가려지지 않게)
    const headerHeight = document.querySelector(".header").offsetHeight;
    const top = menuSection.getBoundingClientRect().top + window.scrollY - headerHeight;
    window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });
  });

  return btn;
}

async function loadMenus() {
  try {
    const response = await fetch(
      SUPABASE_URL + "/rest/v1/menus?select=*&is_visible=eq.true&order=sort_order.asc,id.asc",
      { headers: { apikey: SUPABASE_KEY } }
    );
    if (!response.ok) throw new Error("응답 코드 " + response.status);

    allMenus = await response.json();

    if (allMenus.length === 0) {
      menuStatus.textContent = "준비 중인 메뉴예요.";
      return;
    }

    menuStatus.textContent = "";
    showPage(1);
  } catch (error) {
    console.error("메뉴를 불러오지 못했어요:", error);
    menuStatus.textContent = "메뉴를 불러오지 못했어요. 잠시 후 새로고침해 주세요.";
  }
}

loadMenus();


// ---------- 2-2) 메뉴 설명 팝업 ----------
// 메뉴를 누르면 열리고, 닫기 버튼 · Esc 키 · 바깥 어두운 곳을 누르면 닫혀요.

const modal = document.querySelector(".menu-modal");
const modalPhoto = modal.querySelector(".modal-photo");
const modalName = modal.querySelector(".menu-name");
const modalPrice = modal.querySelector(".menu-price");
const modalDesc = modal.querySelector(".modal-desc");
const modalClose = modal.querySelector(".modal-close");

function openMenuModal(menu) {
  modalMenu = menu;
  modalPhoto.src = menu.image_url;
  modalPhoto.alt = menu.name;
  modalName.textContent = menu.name;
  modalPrice.textContent = formatPrice(menu.price);
  modalDesc.textContent = menu.description || "";
  updateFavoriteButton();

  modal.showModal();   // 열리면 '닫기' 버튼에 자동으로 커서가 가요 (키보드 사용자용)
}


// ---------- 2-3) 즐겨찾기 (팝업 안 '♡ 즐겨찾기' 버튼) ----------
// 로그인한 사람만 담을 수 있어요. 담은 메뉴는 마이페이지에서 모아 봐요.
// (getSession, dbRequest는 auth.js에 있어요)

const favoriteButton = modal.querySelector(".favorite-toggle");
let modalMenu = null;            // 지금 팝업에 열린 메뉴
let favoriteIds = new Set();     // 내가 담은 메뉴 id들
let isLoggedIn = false;

async function loadFavoriteIds() {
  const session = await getSession();
  isLoggedIn = Boolean(session);
  if (!session) return;

  try {
    const rows = await dbRequest(session, "favorites?select=menu_id");
    favoriteIds = new Set(rows.map(function (row) { return row.menu_id; }));
  } catch (error) {
    console.error("즐겨찾기를 불러오지 못했어요:", error);
  }
}

function updateFavoriteButton() {
  if (!modalMenu) return;

  if (!isLoggedIn) {
    favoriteButton.textContent = "♡ 로그인하고 즐겨찾기";
    favoriteButton.setAttribute("aria-pressed", "false");
    return;
  }

  const saved = favoriteIds.has(modalMenu.id);
  favoriteButton.textContent = saved ? "♥ 즐겨찾기에 담음" : "♡ 즐겨찾기";
  favoriteButton.setAttribute("aria-pressed", saved ? "true" : "false");
}

favoriteButton.addEventListener("click", async function () {
  const session = await getSession();
  if (!session) {
    location.href = "로그인.html";
    return;
  }

  const menuId = modalMenu.id;
  favoriteButton.disabled = true;

  try {
    if (favoriteIds.has(menuId)) {
      await dbRequest(session, "favorites?menu_id=eq." + menuId, { method: "DELETE" });
      favoriteIds.delete(menuId);
    } else {
      await dbRequest(session, "favorites", { method: "POST", body: { menu_id: menuId } });
      favoriteIds.add(menuId);
    }
    updateFavoriteButton();
  } catch (error) {
    console.error("즐겨찾기 오류:", error);
    favoriteButton.textContent = "잠시 후 다시 시도해 주세요";
  }

  favoriteButton.disabled = false;
});

loadFavoriteIds();

modalClose.addEventListener("click", function () {
  modal.close();
});

// 팝업 바깥(어두운 막)을 누르면 닫기
modal.addEventListener("click", function (event) {
  if (event.target === modal) modal.close();
});


// ---------- 3) 부드럽게 이동 ----------

const header = document.querySelector(".header");
const links = document.querySelectorAll('a[href^="#"]');

links.forEach(function (link) {
  link.addEventListener("click", function (event) {
    const target = document.querySelector(link.getAttribute("href"));
    if (!target) return;

    event.preventDefault();

    // 따라오는 Header에 가려지지 않게 Header 높이만큼 덜 내려가기
    const top = target.getBoundingClientRect().top + window.scrollY - header.offsetHeight;

    // 움직임 줄이기를 켠 사람에게는 바로 이동
    window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });

    // 주소창에도 위치 표시 (#menu 등)
    history.pushState(null, "", link.getAttribute("href"));
  });
});
