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

function saveSession(data) {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in,
    email: data.user ? data.user.email : "",
    // 회원가입 때 적은 닉네임 (수파베이스 user_metadata에 저장돼 있어요)
    nickname: data.user && data.user.user_metadata ? data.user.user_metadata.nickname || "" : ""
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

async function renderAuthNav() {
  if (!authNav) return;

  const session = await getSession();
  if (!session) return;

  const user = document.createElement("span");
  user.className = "auth-user";
  user.textContent = session.nickname ? session.nickname + "님" : session.email;

  const logout = document.createElement("button");
  logout.type = "button";
  logout.className = "auth-button";
  logout.textContent = "로그아웃";
  logout.addEventListener("click", async function () {
    logout.disabled = true;
    try {
      await authRequest("logout", {}, session.access_token);
    } catch (error) {
      // 서버에 못 알려도 이 브라우저에서는 로그아웃해요
    }
    clearSession();
    location.reload();
  });

  authNav.replaceChildren(user, logout);
}

renderAuthNav();


// ---------- 공통: 폼 아래 결과 메시지 ----------

function showMessage(box, text, type) {
  box.textContent = text;
  box.dataset.type = type;   // "error" 또는 "success" (CSS에서 색을 바꿔요)
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/;   // 010-1234-5678 또는 01012345678


// ---------- 4) 로그인 페이지 ----------

const loginForm = document.querySelector("#login-form");

if (loginForm) {
  const message = loginForm.querySelector(".auth-message");
  const submit = loginForm.querySelector("button[type=submit]");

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
          location.href = "index.html";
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
}


// ---------- 5) 회원가입 페이지 ----------

const signupForm = document.querySelector("#signup-form");

if (signupForm) {
  const message = signupForm.querySelector(".auth-message");
  const submit = signupForm.querySelector("button[type=submit]");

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
      showMessage(message, "비밀번호는 6자 이상이어야 합니다.", "error");
      return;
    }
    if (password !== passwordConfirm) {
      showMessage(message, "비밀번호가 서로 다릅니다. 다시 확인해 주세요.", "error");
      return;
    }
    if (nickname.length < 2 || nickname.length > 12) {
      showMessage(message, "닉네임은 2~12자로 입력해 주세요.", "error");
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
      path += "?redirect_to=" + encodeURIComponent(new URL("index.html", location.href).href);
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
          location.href = "로그인.html";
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
