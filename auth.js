// =========================================
// MELLOW BEAN 회원 기능 (수파베이스 Auth)
// 모든 페이지에서 쓰여요. script.js보다 먼저 불러와야 해요.
// 1) 수파베이스 주소 · 키
// 2) 로그인 상태 저장 · 불러오기
// 3) Header 오른쪽: 로그인 · 회원가입 / 이메일 · 로그아웃
// 4) 로그인 페이지 (로그인.html)
// 5) 회원가입 페이지 (회원가입.html)
// =========================================


// ---------- 1) 수파베이스 주소 · 키 ----------

const SUPABASE_URL = "https://otyrhscnxrqtymbutyin.supabase.co";
const SUPABASE_KEY = "sb_publishable_BvRjZV2l1wl_mXnnBOtCug_IFqZUQ4d";   // publishable 키 (secret 키는 절대 X)

const SESSION_KEY = "mellow-bean-session";   // 브라우저에 로그인 정보를 저장하는 이름

// 사이트 맨 위 폴더 주소 = auth.js가 있는 폴더.
// index.html은 맨 위, 나머지 페이지는 pages/ 안에 있어서
// 스크립트에서 다른 페이지 · 사진으로 갈 때는 sitePath("pages/로그인.html")처럼 맨 위 기준으로 적어요.
const SITE_ROOT = new URL(".", document.currentScript.src).href;
function sitePath(path) {
  return new URL(path, SITE_ROOT).href;
}


// 수파베이스 Auth에 요청 보내기
async function authRequest(path, body, accessToken) {
  const headers = {
    apikey: SUPABASE_KEY,
    "Content-Type": "application/json"
  };
  if (accessToken) headers.Authorization = "Bearer " + accessToken;

  const response = await fetch(SUPABASE_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: headers,
    body: JSON.stringify(body || {})
  });

  const data = await response.json().catch(function () { return {}; });
  return { ok: response.ok, status: response.status, data: data };
}

// 수파베이스가 보낸 영어 오류를 한국어 문장으로 바꾸기
function toKoreanError(status, data) {
  const code = data.error_code || data.error || "";
  const text = (data.msg || data.error_description || data.message || "").toLowerCase();

  if (code === "invalid_credentials" || text.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 틀렸습니다.";
  }
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) {
    return "이메일 인증이 아직 끝나지 않았습니다. 메일함에서 인증 링크를 눌러 주세요.";
  }
  if (code === "user_already_exists" || code === "email_exists" || text.includes("already registered")) {
    return "이미 가입된 이메일입니다.";
  }
  if (code === "weak_password" || text.includes("password should be")) {
    return "비밀번호는 6자 이상이어야 합니다.";
  }
  if (code === "email_address_invalid" || text.includes("validate email") || text.includes("invalid format")) {
    return "이메일 형식이 올바르지 않습니다.";
  }
  if (code === "email_address_not_authorized") {
    return "이 이메일 주소로는 가입 메일을 보낼 수 없습니다. 다른 이메일로 시도해 주세요.";
  }
  if (code === "same_password" || text.includes("different from the old")) {
    return "지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요.";
  }
  if (code === "reauthentication_needed") {
    return "보안을 위해 로그아웃 후 다시 로그인한 뒤 바꿔 주세요.";
  }
  if (status === 401) {
    return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  }
  if (code === "signup_disabled") {
    return "지금은 회원가입을 받지 않고 있습니다.";
  }
  if (status === 429 || code.includes("rate_limit")) {
    return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  }
  return "문제가 생겼습니다. 잠시 후 다시 시도해 주세요.";
}

const NETWORK_ERROR = "서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.";


// ---------- 2) 로그인 상태 저장 · 불러오기 ----------

// Header에 보여 줄 이름 (수파베이스 user_metadata에 저장돼 있어요)
// 이메일 가입: 회원가입 때 적은 nickname / 카카오 · 구글: 그 계정의 이름
function getNickname(user) {
  const meta = (user && user.user_metadata) || {};
  return meta.nickname || meta.name || meta.full_name || "";
}

function saveSession(data) {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in,
    email: data.user ? data.user.email : "",
    nickname: getNickname(data.user)
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (error) {
    // 저장이 막힌 브라우저(사생활 보호 모드 등)에서는 그냥 넘어가요
  }
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch (error) {
    return null;
  }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (error) {}
}

// 지금 로그인되어 있으면 로그인 정보를, 아니면 null을 돌려줘요.
// 로그인 유효 시간(1시간)이 지났으면 refresh_token으로 새로 받아요.
async function getSession() {
  const session = readSession();
  if (!session || !session.access_token) return null;

  const now = Math.floor(Date.now() / 1000);
  if (session.expires_at > now + 60) return session;

  try {
    const result = await authRequest("token?grant_type=refresh_token", {
      refresh_token: session.refresh_token
    });
    if (!result.ok) {
      clearSession();
      return null;
    }
    saveSession(result.data);
    return readSession();
  } catch (error) {
    return session;   // 인터넷이 잠깐 끊긴 경우엔 일단 로그인 상태로 둬요
  }
}


// ---------- 3) Header 오른쪽 ----------
// 로그인 전: 로그인 · 회원가입 (HTML에 이미 있어요)
// 로그인 후: 닉네임(없으면 이메일) · 로그아웃 으로 바꿔요

const authNav = document.querySelector(".auth-nav");

// 로그아웃하고 메인 페이지로
async function logout() {
  const session = readSession();
  try {
    if (session) await authRequest("logout", {}, session.access_token);
  } catch (error) {
    // 서버에 못 알려도 이 브라우저에서는 로그아웃해요
  }
  clearSession();
  location.href = sitePath("index.html");
}

async function renderAuthNav() {
  if (!authNav) return;

  const session = await getSession();
  if (!session) return;

  // 닉네임을 누르면 마이페이지로
  const user = document.createElement("a");
  user.className = "auth-user auth-link";
  user.href = sitePath("pages/마이페이지.html");
  user.textContent = session.nickname ? session.nickname + "님" : session.email;
  if (document.body.classList.contains("mypage")) user.setAttribute("aria-current", "page");

  const logoutButton = document.createElement("button");
  logoutButton.type = "button";
  logoutButton.className = "auth-button";
  logoutButton.textContent = "로그아웃";
  logoutButton.addEventListener("click", function () {
    logoutButton.disabled = true;
    logout();
  });

  // 장바구니 (담은 개수는 불러온 뒤에 붙여요)
  const cart = document.createElement("a");
  cart.className = "auth-link cart-link";
  cart.href = sitePath("pages/장바구니.html");
  cart.textContent = "장바구니";
  if (document.body.classList.contains("cart-page")) cart.setAttribute("aria-current", "page");

  authNav.replaceChildren(cart, user, logoutButton);
  updateCartCount();
}

// Header '장바구니' 옆에 담은 개수 표시 (담거나 뺄 때마다 다시 불러요)
async function updateCartCount() {
  const cart = document.querySelector(".cart-link");
  if (!cart) return;

  try {
    const session = await getSession();
    if (!session) return;
    const rows = await dbRequest(session, "cart_items?select=quantity");
    const count = rows.reduce(function (sum, row) { return sum + row.quantity; }, 0);

    // "장바구니" 글자 옆에 작은 구리색 동그라미로 개수 (0개면 동그라미 없음)
    cart.textContent = "장바구니";
    cart.removeAttribute("aria-label");
    if (count > 0) {
      const badge = document.createElement("span");
      badge.className = "cart-badge";
      badge.textContent = count > 99 ? "99+" : count;
      badge.setAttribute("aria-hidden", "true");
      cart.append(badge);
      cart.setAttribute("aria-label", "장바구니 " + count + "개");   // 화면 읽기 프로그램용
    }
  } catch (error) {
    console.error("장바구니 개수를 불러오지 못했어요:", error);
  }
}

renderAuthNav();


// ---------- 공통: 로그인한 사람으로 수파베이스 요청 보내기 ----------

// 내 정보 불러오기 (이메일 · 닉네임 · 가입일 · 로그인 방법 등)
async function fetchMyUser(session) {
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + session.access_token }
  });
  if (response.status === 401 || response.status === 403) sessionExpired();
  if (!response.ok) throw new Error("응답 코드 " + response.status);
  return response.json();
}

// 브라우저에 저장된 로그인 정보가 수파베이스에서 더 이상 통하지 않을 때
// (계정이 지워졌거나, 로그인 정보가 오래되어 망가진 경우)
// → 로그아웃 상태로 바꾸고 다시 로그인하게 해요.
//   예전에는 Header는 '로그인됨'인데 장바구니 · 마이페이지는 "불러오지 못했어요"만 보였어요.
let sessionExpiredOnce = false;
function sessionExpired() {
  if (sessionExpiredOnce) return;
  sessionExpiredOnce = true;
  clearSession();

  const needsLogin = document.body.classList.contains("mypage")
    || document.body.classList.contains("cart-page");
  if (needsLogin) {
    location.href = sitePath("pages/로그인.html") + "?expired=1";
  } else {
    location.reload();   // 메인 페이지는 로그아웃된 Header로 다시 그리기
  }
}

// 내 정보 바꾸기 (body 예: { data: { nickname: "..." } } 또는 { password: "..." })
async function updateMyUser(session, body) {
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    method: "PUT",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(function () { return {}; });
  return { ok: response.ok, status: response.status, data: data };
}

// 표(favorites 등) 읽기 · 쓰기. path 예: "favorites?select=menu_id"
async function dbRequest(session, path, options) {
  options = options || {};
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: "Bearer " + session.access_token,
    "Content-Type": "application/json"
  };
  // 표에 쓸 때는 결과를 돌려받지 않아요. 함수(rpc/…)는 결과(예: 주문 번호)를 받아야 해서 빼요.
  if (!path.startsWith("rpc/")) headers.Prefer = "return=minimal";

  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method: options.method || "GET",
    headers: headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  if (!response.ok) {
    // 수파베이스가 보낸 에러 문구도 함께 남겨요 (예: 장바구니가 비어 있습니다.)
    let detail = "";
    let code = "";
    try { const json = JSON.parse(text); detail = json.message || ""; code = json.code || ""; } catch (error) {}

    // 401인데 '권한 없음(42501)'이 아니면 → 저장된 로그인 정보가 더 이상 맞지 않는 거예요
    if (response.status === 401 && code !== "42501") sessionExpired();

    const err = new Error("응답 코드 " + response.status + (detail ? " · " + detail : ""));
    err.detail = detail;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

// 브라우저에 저장된 닉네임만 바꾸기 (정보 수정 후 Header에 바로 반영)
function updateSavedNickname(nickname) {
  const session = readSession();
  if (!session) return;
  session.nickname = nickname;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (error) {}
}


// ---------- 공통: 폼 아래 결과 메시지 ----------

function showMessage(box, text, type) {
  box.textContent = text;
  box.dataset.type = type;   // "error" 또는 "success" (CSS에서 색을 바꿔요)
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/;   // 010-1234-5678 또는 01012345678


// ---------- 공통: 비밀번호 안내 (회원가입 · 마이페이지) ----------

// 칸 아래 안내 문구 바꾸기. type: "" (기본) · "error" · "success"
function setHint(hint, input, text, type) {
  hint.textContent = text;
  hint.dataset.type = type;
  input.setAttribute("aria-invalid", type === "error" ? "true" : "false");
}

// 비밀번호 · 비밀번호 확인 칸에 입력할 때마다 안내 문구를 바꿔요
function setupPasswordCheck(passwordInput, confirmInput, passwordHint, confirmHint) {
  function checkPassword() {
    const length = passwordInput.value.length;
    if (length === 0) {
      setHint(passwordHint, passwordInput, "6자 이상 입력해 주세요.", "");
    } else if (length < 6) {
      setHint(passwordHint, passwordInput, "6자 이상 입력해야 합니다. (지금 " + length + "자)", "error");
    } else {
      setHint(passwordHint, passwordInput, "사용할 수 있는 비밀번호입니다.", "success");
    }
  }

  function checkConfirm() {
    if (confirmInput.value === "") {
      setHint(confirmHint, confirmInput, "", "");
    } else if (confirmInput.value !== passwordInput.value) {
      setHint(confirmHint, confirmInput, "비밀번호가 틀립니다. 위에 입력한 비밀번호와 똑같이 입력해 주세요.", "error");
    } else {
      setHint(confirmHint, confirmInput, "비밀번호가 일치합니다.", "success");
    }
  }

  passwordInput.addEventListener("input", function () {
    checkPassword();
    checkConfirm();   // 위 비밀번호를 고치면 확인란도 다시 비교
  });
  confirmInput.addEventListener("input", checkConfirm);

  return { checkPassword: checkPassword, checkConfirm: checkConfirm };
}


// ---------- 공통: 추천 닉네임 (회원가입 · 마이페이지) ----------
// 꾸밈말 + 카페 단어를 무작위로 붙여 만들어요. (예: 느긋한 라떼)

const NICK_WORDS_1 = ["느긋한", "포근한", "고소한", "달콤한", "향긋한", "따뜻한",
                      "산뜻한", "부드러운", "조용한", "나른한", "몽글한", "싱그러운"];
const NICK_WORDS_2 = ["원두", "라떼", "드립", "크림", "모카", "에이드",
                      "티라미수", "쿠키", "머그잔", "바리스타", "화분", "창가"];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// box: .nickname-suggest 영역, input: 닉네임 칸
function setupNicknameSuggest(box, input) {
  const options = box.querySelector(".nickname-options");
  const refresh = box.querySelector(".nickname-refresh");

  // 서로 다른 추천 닉네임 3개 보여 주기
  function showSuggestions() {
    const names = [];
    while (names.length < 3) {
      const name = pick(NICK_WORDS_1) + " " + pick(NICK_WORDS_2);
      if (!names.includes(name)) names.push(name);
    }

    const buttons = names.map(function (name) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nickname-option";
      btn.textContent = name;
      btn.addEventListener("click", function () {
        input.value = name;
        input.focus();
      });
      return btn;
    });

    options.replaceChildren(...buttons);
  }

  refresh.addEventListener("click", showSuggestions);
  showSuggestions();
}


// ---------- 4) 로그인 페이지 ----------

const loginForm = document.querySelector("#login-form");

if (loginForm) {
  const message = loginForm.querySelector(".auth-message");
  const submit = loginForm.querySelector("button[type=submit]");

  // 로그인 정보가 만료되어 넘어온 경우 안내
  if (new URLSearchParams(location.search).get("expired") === "1") {
    showMessage(message, "로그인이 만료되었습니다. 다시 로그인해 주세요.", "error");
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;

    if (!email || !password) {
      showMessage(message, "이메일과 비밀번호를 모두 입력해 주세요.", "error");
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      showMessage(message, "이메일 형식이 올바르지 않습니다.", "error");
      return;
    }

    submit.disabled = true;
    submit.textContent = "로그인 중…";

    try {
      const result = await authRequest("token?grant_type=password", {
        email: email,
        password: password
      });

      if (result.ok) {
        saveSession(result.data);
        showMessage(message, "로그인되었습니다. 메인 페이지로 이동합니다.", "success");
        setTimeout(function () {
          location.href = sitePath("index.html");
        }, 800);
        return;
      }

      showMessage(message, toKoreanError(result.status, result.data), "error");
    } catch (error) {
      console.error("로그인 오류:", error);
      showMessage(message, NETWORK_ERROR, "error");
    }

    submit.disabled = false;
    submit.textContent = "로그인";
  });


  // ----- 4-1) 소셜 로그인 (카카오 · 구글) -----
  // 버튼을 누르면 수파베이스 → 카카오/구글 로그인 화면으로 갔다가,
  // 끝나면 이 페이지(로그인.html)로 돌아와요. 주소 # 뒤에 로그인 정보가 붙어 와요.

  loginForm.querySelectorAll(".social-button").forEach(function (button) {
    button.addEventListener("click", function () {
      // 파일을 더블클릭해서 연 경우(file://)에는 돌아올 주소가 없어서 쓸 수 없어요
      if (!location.protocol.startsWith("http")) {
        showMessage(message, "소셜 로그인은 Live Server처럼 웹 주소(http://)로 열었을 때만 쓸 수 있습니다.", "error");
        return;
      }

      const backTo = location.href.split("#")[0].split("?")[0];   // 돌아올 주소 = 지금 페이지
      location.href = SUPABASE_URL + "/auth/v1/authorize"
        + "?provider=" + button.dataset.provider
        + "&redirect_to=" + encodeURIComponent(backTo);
    });
  });

  // 소셜 로그인을 마치고 돌아왔을 때 처리
  async function handleSocialReturn() {
    const hash = new URLSearchParams(location.hash.slice(1));
    const query = new URLSearchParams(location.search);
    const error = hash.get("error") || query.get("error");
    const accessToken = hash.get("access_token");

    if (!error && !accessToken) return;   // 그냥 들어온 경우

    // 주소창에서 로그인 정보 지우기 (새로고침 · 공유 때 남지 않게)
    history.replaceState(null, "", location.pathname);

    if (error) {
      const detail = (hash.get("error_description") || query.get("error_description") || "").toLowerCase();
      if (error === "access_denied") {
        showMessage(message, "소셜 로그인이 취소되었습니다.", "error");
      } else if (detail.includes("email")) {
        showMessage(message, "이메일 제공에 동의해야 로그인할 수 있습니다. 다시 시도해 주세요.", "error");
      } else {
        showMessage(message, "소셜 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.", "error");
      }
      return;
    }

    showMessage(message, "로그인하는 중입니다…", "success");

    try {
      // 받은 토큰으로 내 정보(이메일 · 이름) 불러오기
      const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + accessToken }
      });
      if (!response.ok) throw new Error("응답 코드 " + response.status);
      const user = await response.json();

      saveSession({
        access_token: accessToken,
        refresh_token: hash.get("refresh_token"),
        expires_at: Number(hash.get("expires_at")),
        expires_in: Number(hash.get("expires_in")),
        user: user
      });

      showMessage(message, "로그인되었습니다. 메인 페이지로 이동합니다.", "success");
      setTimeout(function () {
        location.href = sitePath("index.html");
      }, 800);
    } catch (err) {
      console.error("소셜 로그인 오류:", err);
      showMessage(message, "소셜 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.", "error");
    }
  }

  handleSocialReturn();
}


// ---------- 5) 회원가입 페이지 ----------

const signupForm = document.querySelector("#signup-form");

if (signupForm) {
  const message = signupForm.querySelector(".auth-message");
  const submit = signupForm.querySelector("button[type=submit]");

  // ----- 5-1) 비밀번호 · 비밀번호 확인: 입력할 때마다 바로 안내 -----

  const passwordInput = signupForm.password;
  const confirmInput = signupForm.passwordConfirm;
  const passwordCheck = setupPasswordCheck(
    passwordInput, confirmInput,
    document.querySelector("#password-hint"), document.querySelector("#confirm-hint")
  );
  const checkPassword = passwordCheck.checkPassword;
  const checkConfirm = passwordCheck.checkConfirm;


  // ----- 5-2) 추천 닉네임 -----

  const nicknameInput = signupForm.nickname;
  setupNicknameSuggest(signupForm.querySelector(".nickname-suggest"), nicknameInput);


  // ----- 5-3) 회원가입 보내기 -----

  signupForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = signupForm.email.value.trim();
    const password = signupForm.password.value;
    const passwordConfirm = signupForm.passwordConfirm.value;
    const nickname = signupForm.nickname.value.trim();
    const phone = signupForm.phone.value.trim();
    const birthday = signupForm.birthday.value;   // "2000-01-26" 모양

    // 위 칸부터 차례로 확인해서, 처음 걸린 문제 하나만 알려 줘요
    if (!email || !password || !passwordConfirm || !nickname) {
      showMessage(message, "이메일, 비밀번호, 비밀번호 확인, 닉네임은 꼭 입력해 주세요.", "error");
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      showMessage(message, "이메일 형식이 올바르지 않습니다.", "error");
      return;
    }
    if (password.length < 6) {
      checkPassword();
      showMessage(message, "비밀번호는 6자 이상이어야 합니다.", "error");
      passwordInput.focus();
      return;
    }
    if (password !== passwordConfirm) {
      checkConfirm();
      showMessage(message, "비밀번호가 틀립니다. 비밀번호 확인란을 다시 입력해 주세요.", "error");
      confirmInput.focus();
      return;
    }
    if (nickname.length < 2 || nickname.length > 12) {
      showMessage(message, "닉네임은 2~12자로 입력해 주세요. 추천 닉네임을 눌러도 됩니다.", "error");
      nicknameInput.focus();
      return;
    }
    if (phone && !PHONE_PATTERN.test(phone)) {
      showMessage(message, "휴대폰 번호를 010-1234-5678 모양으로 입력해 주세요.", "error");
      return;
    }
    if (birthday && birthday > new Date().toISOString().slice(0, 10)) {
      showMessage(message, "생일은 오늘보다 앞선 날짜여야 합니다.", "error");
      return;
    }

    submit.disabled = true;
    submit.textContent = "가입 중…";

    // 인증 메일 링크를 누르면 이 사이트의 메인 페이지로 돌아오게 해요
    // (수파베이스 Redirect URLs에 등록된 주소일 때만 적용돼요)
    let path = "signup";
    if (location.protocol.startsWith("http")) {
      path += "?redirect_to=" + encodeURIComponent(sitePath("index.html"));
    }

    try {
      // 닉네임 · 휴대폰 · 생일은 data에 담으면 수파베이스 user_metadata에 저장돼요
      const result = await authRequest(path, {
        email: email,
        password: password,
        data: {
          nickname: nickname,
          phone: phone.replace(/[^0-9]/g, ""),   // 숫자만 저장 (01012345678)
          birthday: birthday
        }
      });

      if (!result.ok) {
        showMessage(message, toKoreanError(result.status, result.data), "error");
      } else if (result.data.access_token) {
        // 이메일 인증을 끈 경우: 바로 가입 완료
        signupForm.reset();
        showMessage(message, "회원가입이 완료되었습니다. 로그인 페이지로 이동합니다.", "success");
        setTimeout(function () {
          location.href = sitePath("pages/로그인.html");
        }, 1500);
        return;
      } else {
        // 이메일 인증을 켠 경우: 수파베이스는 이미 가입된 이메일이어도 성공처럼 답해요.
        // 이때 identities가 비어 있으면 이미 가입된 이메일이에요.
        const user = result.data.user || result.data;
        if (Array.isArray(user.identities) && user.identities.length === 0) {
          showMessage(message, "이미 가입된 이메일입니다.", "error");
        } else {
          signupForm.reset();
          checkPassword();
          checkConfirm();
          showMessage(message, "가입 신청이 완료되었습니다. 메일함에서 인증 링크를 누른 뒤 로그인해 주세요.", "success");
        }
      }
    } catch (error) {
      console.error("회원가입 오류:", error);
      showMessage(message, NETWORK_ERROR, "error");
    }

    submit.disabled = false;
    submit.textContent = "회원가입";
  });
}
