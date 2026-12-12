/*
  SALONBOOK AUTH
  TH01 - Đăng ký
  TH02 - Đăng nhập
  TH03 - Session và CSRF
  TH04 - Kiểm tra người dùng
  TH05 - Phân quyền
  TH06 - Đăng xuất
  TH07 - Quên mật khẩu
*/

(function () {
  "use strict";

  const RETURN_KEY = "salonbook_auth_return";

  const ROLES = [
    "customer",
    "salon_owner",
    "admin"
  ];

  let sessionUser = null;
  let apiPromise = null;

  // =========================
  // API CLIENT
  // =========================

  function getAPI() {
    if (window.API) {
      return Promise.resolve(window.API);
    }

    if (!apiPromise) {
      apiPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");

        script.src = "/js/api.js";

        script.onload = () => {
          if (window.API) {
            resolve(window.API);
          } else {
            reject(new Error("Không tìm thấy API Client."));
          }
        };

        script.onerror = () => {
          apiPromise = null;
          reject(new Error("Không tải được API Client."));
        };

        document.head.appendChild(script);
      });
    }

    return apiPromise;
  }

  // =========================
  // QUẢN LÝ SESSION
  // =========================

  function publicUser(user) {
    if (
      !user ||
      !user.id ||
      !ROLES.includes(user.role) ||
      user.status !== "active"
    ) {
      return null;
    }

    return {
      id: user.id,
      userId: user.id,
      fullName: user.full_name || user.fullName || "",
      full_name: user.full_name || user.fullName || "",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role,
      status: user.status,
      avatar_url: user.avatar_url || null
    };
  }

  function updateSession(user) {
    sessionUser = publicUser(user);

    window.dispatchEvent(
      new Event("salonbook:auth-changed")
    );

    return sessionUser;
  }

  function currentUser() {
    return sessionUser;
  }

  // Xóa dữ liệu xác thực giả lập cũ
  function clearDemoData() {
    localStorage.removeItem("salonbook_users");
    localStorage.removeItem("currentUser");
  }

  // TH04 - Kiểm tra Session thật từ Laravel
  async function refreshSession() {
    try {
      const api = await getAPI();

      const result = await api.get("/auth/me");

      if (result?.authenticated && result.user) {
        return updateSession(result.user);
      }

      return updateSession(null);
    } catch (error) {
      updateSession(null);

      if (![401, 403].includes(error.status)) {
        console.error(
          "Không kiểm tra được Session:",
          error
        );
      }

      return null;
    }
  }

  // =========================
  // VALIDATE
  // =========================

  function emailValid(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function phoneValid(value) {
    return /^0[35789]\d{8}$/.test(value);
  }

  function normalizeRegistration(data) {
    return {
      fullName: String(data.fullName || "").trim(),
      email: String(data.email || "").trim().toLowerCase(),
      phone: String(data.phone || "").trim(),
      password: String(data.password || ""),
      confirmPassword: String(data.confirmPassword || "")
    };
  }

  function validateRegistration(data) {
    const input = normalizeRegistration(data);
    const errors = {};

    if (!input.fullName) {
      errors.fullName = "Vui lòng nhập họ và tên.";
    }

    if (!input.email) {
      errors.email = "Vui lòng nhập email.";
    } else if (!emailValid(input.email)) {
      errors.email = "Email không đúng định dạng.";
    }

    if (!input.phone) {
      errors.phone = "Vui lòng nhập số điện thoại.";
    } else if (!phoneValid(input.phone)) {
      errors.phone =
        "Số điện thoại cần có 10 chữ số và đầu số hợp lệ.";
    }

    if (
      input.password.length < 8 ||
      input.password.length > 72 ||
      !/[A-Za-z]/.test(input.password) ||
      !/\d/.test(input.password)
    ) {
      errors.password =
        "Mật khẩu cần từ 8 đến 72 ký tự, gồm chữ và số.";
    }

    if (!input.confirmPassword) {
      errors.confirmPassword =
        "Vui lòng xác nhận mật khẩu.";
    } else if (
      input.password !== input.confirmPassword
    ) {
      errors.confirmPassword =
        "Mật khẩu xác nhận không khớp.";
    }

    return errors;
  }

  function mapErrors(errors = {}) {
    const result = {};

    const fields = {
      full_name: "fullName",
      password_confirmation: "confirmPassword"
    };

    Object.entries(errors).forEach(([field, value]) => {
      result[fields[field] || field] =
        Array.isArray(value) ? value[0] : String(value);
    });

    return result;
  }

  // =========================
  // TH01 - ĐĂNG KÝ
  // =========================

  async function register(data) {
    const input = normalizeRegistration(data);

    const errors = validateRegistration(input);

    if (Object.keys(errors).length) {
      return {
        ok: false,
        errors
      };
    }

    try {
      const api = await getAPI();

      const result = await api.post("/register", {
        full_name: input.fullName,
        email: input.email,
        phone: input.phone,
        password: input.password,
        password_confirmation: input.confirmPassword
      });

      const user = updateSession(result?.user);

      if (!user) {
        throw new Error("Không nhận được thông tin tài khoản.");
      }

      return {
        ok: true,
        user,
        redirect: result.redirect
      };
    } catch (error) {
      return {
        ok: false,
        error: error.message,
        errors: mapErrors(error.errors)
      };
    }
  }

  // =========================
  // TH02 - ĐĂNG NHẬP
  // =========================

  async function login(
    email,
    password,
    selectedRole = "customer"
  ) {
    const normalized = String(email || "")
      .trim()
      .toLowerCase();

    if (!normalized || !password) {
      return {
        ok: false,
        error: "Vui lòng nhập đầy đủ email và mật khẩu."
      };
    }

    if (!emailValid(normalized)) {
      return {
        ok: false,
        error: "Email không đúng định dạng."
      };
    }

    if (!ROLES.includes(selectedRole)) {
      return {
        ok: false,
        error: "Vai trò đăng nhập không hợp lệ."
      };
    }

    try {
      const api = await getAPI();

      const result = await api.post("/login", {
        email: normalized,
        password: password
      });

      const user = publicUser(result?.user);

      if (!user) {
        throw new Error("Không nhận được tài khoản hợp lệ.");
      }

      // Role thực tế luôn lấy từ database
      if (user.role !== selectedRole) {
        await api.post("/logout");
        updateSession(null);

        return {
          ok: false,
          error:
            "Vai trò đã chọn không khớp với tài khoản. " +
            "Vui lòng chọn đúng vai trò."
        };
      }

      updateSession(result.user);

      return {
        ok: true,
        user,
        redirect: result.redirect
      };
    } catch (error) {
      await refreshSession();

      return {
        ok: false,
        error: error.message,
        errors: mapErrors(error.errors)
      };
    }
  }

  // =========================
  // TH06 - ĐĂNG XUẤT
  // =========================

  async function logout() {
    try {
      const api = await getAPI();

      await api.post("/logout");
    } catch (error) {
      if (error.status !== 401) {
        alert(
          error.message ||
          "Không thể đăng xuất. Vui lòng thử lại."
        );

        return false;
      }
    }

    updateSession(null);

    clearDemoData();

    sessionStorage.removeItem(RETURN_KEY);

    location.assign("/auth.html");

    return true;
  }

  // =========================
  // TH05 - ĐIỀU HƯỚNG
  // =========================

  function safeReturn(value) {
    if (
      !value ||
      /[\\\r\n]/.test(value) ||
      value.startsWith("//")
    ) {
      return null;
    }

    try {
      const url = new URL(value, location.origin);

      if (url.origin !== location.origin) {
        return null;
      }

      const blocked =
        /^\/(?:auth(?:\.html|\/|$)|admin|owner|salon-owner|login|register|logout|forgot-password|reset-password)/i;

      if (blocked.test(url.pathname)) {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  function navigateAfterLogin(user) {
    if (!user) return;

    if (user.role === "admin") {
      sessionStorage.removeItem(RETURN_KEY);
      location.assign("/admin-dashboard.html");
      return;
    }

    if (user.role === "salon_owner") {
      sessionStorage.removeItem(RETURN_KEY);
      location.assign("/salon-owner.html");
      return;
    }

    const params = new URLSearchParams(location.search);

    const target =
      safeReturn(sessionStorage.getItem(RETURN_KEY)) ||
      safeReturn(params.get("next")) ||
      safeReturn(params.get("redirect"));

    sessionStorage.removeItem(RETURN_KEY);

    location.assign(target || "/profile.html");
  }

  function requireLogin() {
    const user = currentUser();

    if (user?.role === "customer") {
      return true;
    }

    if (user) {
      alert("Chỉ tài khoản Khách hàng mới có thể đặt lịch.");
      return false;
    }

    sessionStorage.setItem(
      RETURN_KEY,
      location.href
    );

    const returnPath =
      location.pathname +
      location.search +
      location.hash;

    location.assign(
      "/auth.html?next=" +
      encodeURIComponent(returnPath)
    );

    return false;
  }

  // =========================
  // HEADER
  // =========================

  function renderHeader() {
    const user = currentUser();

    document
      .querySelectorAll("#auth-action-container")
      .forEach(holder => {
        holder.replaceChildren();

        if (!user) {
          const link = document.createElement("a");

          link.href = "/auth.html";
          link.className = "btn btn-yellow btn-top";
          link.textContent = "Đăng ký/Đăng nhập";

          holder.append(link);

          return;
        }

        const row = document.createElement("div");

        row.className = "auth-header-actions";

        const name = document.createElement("span");

        name.className = "auth-user-name";
        name.textContent = user.fullName;

        row.append(name);

        const link = document.createElement("a");

        link.className = "auth-owner-link";

        if (user.role === "admin") {
          link.href = "/admin-dashboard.html";
          link.textContent = "Quản trị";
        } else if (user.role === "salon_owner") {
          link.href = "/salon-owner.html";
          link.textContent = "Quản lý Salon";
        } else {
          link.href = "/profile.html";
          link.textContent = "Tài khoản";
        }

        row.append(link);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "auth-logout";
        button.textContent = "Đăng xuất";

        button.addEventListener("click", logout);

        row.append(button);

        holder.append(row);
      });
  }

  // =========================
  // THÔNG BÁO VÀ HIỂN THỊ LỖI
  // =========================

  function showMessage(message = "", type = "error") {
    const element =
      document.getElementById("auth-message");

    if (!element) return;

    element.textContent = message;
    element.hidden = !message;
    element.className = "auth-message is-" + type;
  }

  function showErrors(prefix, errors = {}) {
    const form = document.getElementById(
      prefix + "-form"
    );

    if (!form) return;

    form.querySelectorAll(".field-error")
      .forEach(element => {
        element.textContent = "";
      });

    form.querySelectorAll(".is-invalid")
      .forEach(element => {
        element.classList.remove("is-invalid");
        element.removeAttribute("aria-invalid");
      });

    Object.entries(errors).forEach(([field, value]) => {
      const id = prefix + "-" + field;

      const input = document.getElementById(id);

      const error = document.querySelector(
        `[data-error="${id}"]`
      );

      if (input) {
        input.classList.add("is-invalid");
        input.setAttribute("aria-invalid", "true");
      }

      if (error) {
        error.textContent = value;
      }
    });
  }

  function setBusy(form, busy) {
    const button = form.querySelector(
      'button[type="submit"]'
    );

    if (button) {
      button.disabled = busy;
    }
  }

  // =========================
  // TH07 - QUÊN MẬT KHẨU
  // =========================

  async function forgotPassword(email) {
    const normalized = String(email || "")
      .trim()
      .toLowerCase();

    if (!emailValid(normalized)) {
      return {
        ok: false,
        error: "Vui lòng nhập email hợp lệ."
      };
    }

    try {
      const api = await getAPI();

      const result = await api.post(
        "/forgot-password",
        { email: normalized }
      );

      return {
        ok: true,
        message: result.message
      };
    } catch (error) {
      return {
        ok: false,
        error: error.message
      };
    }
  }

  // =========================
  // XỬ LÝ FORM
  // =========================

  function initForm() {
    const loginForm =
      document.getElementById("login-form");

    const registerForm =
      document.getElementById("register-form");

    const forgotForm =
      document.getElementById("forgot-form");

    if (!loginForm || !registerForm) return;

    function switchTab(tab) {
      ["login", "register", "forgot"].forEach(name => {
        const panel = document.getElementById(
          name + "-panel"
        );

        if (panel) {
          panel.hidden = name !== tab;
        }
      });

      document.querySelectorAll("[data-tab]")
        .forEach(button => {
          const active = button.dataset.tab === tab;

          button.classList.toggle(
            "is-active",
            active
          );

          button.setAttribute(
            "aria-selected",
            String(active)
          );
        });

      showMessage("");
    }

    document.querySelectorAll("[data-tab]")
      .forEach(button => {
        button.addEventListener("click", () => {
          switchTab(button.dataset.tab);
        });
      });

    document
      .getElementById("forgot-link")
      ?.addEventListener("click", event => {
        event.preventDefault();
        switchTab("forgot");
      });

    document
      .getElementById("back-to-login")
      ?.addEventListener("click", event => {
        event.preventDefault();
        switchTab("login");
      });

    // Đăng nhập
    loginForm.addEventListener(
      "submit",
      async event => {
        event.preventDefault();

        showMessage("");
        showErrors("login");
        setBusy(loginForm, true);

        try {
          const email = document
            .getElementById("login-email")
            .value;

          const password = document
            .getElementById("login-password")
            .value;

          const role = document.querySelector(
            'input[name="loginRole"]:checked'
          )?.value || "customer";

          const result = await login(
            email,
            password,
            role
          );

          if (!result.ok) {
            showErrors("login", result.errors);

            showMessage(
              result.error || "Đăng nhập thất bại."
            );

            return;
          }

          showMessage(
            "Đăng nhập thành công!",
            "success"
          );

          navigateAfterLogin(result.user);
        } finally {
          setBusy(loginForm, false);
        }
      }
    );

    // Đăng ký
    registerForm.addEventListener(
      "submit",
      async event => {
        event.preventDefault();

        showMessage("");
        showErrors("register");
        setBusy(registerForm, true);

        try {
          const fields = [
            "fullName",
            "email",
            "phone",
            "password",
            "confirmPassword"
          ];

          const data = Object.fromEntries(
            fields.map(name => [
              name,
              document.getElementById(
                "register-" + name
              ).value
            ])
          );

          const result = await register(data);

          if (!result.ok) {
            showErrors(
              "register",
              result.errors
            );

            showMessage(
              result.error ||
              "Vui lòng kiểm tra thông tin đăng ký."
            );

            return;
          }

          showMessage(
            "Đăng ký thành công!",
            "success"
          );

          navigateAfterLogin(result.user);
        } finally {
          setBusy(registerForm, false);
        }
      }
    );

    // Quên mật khẩu
    if (forgotForm) {
      forgotForm.addEventListener(
        "submit",
        async event => {
          event.preventDefault();

          setBusy(forgotForm, true);
          showMessage("");

          try {
            const email = document
              .getElementById("forgot-email")
              .value;

            const result = await forgotPassword(email);

            showMessage(
              result.ok
                ? result.message
                : result.error,
              result.ok ? "success" : "error"
            );
          } finally {
            setBusy(forgotForm, false);
          }
        }
      );
    }

    const tab = new URLSearchParams(
      location.search
    ).get("tab");

    switchTab(
      ["login", "register", "forgot"].includes(tab)
        ? tab
        : "login"
    );

    if (
      new URLSearchParams(location.search)
        .get("error") === "account_unavailable"
    ) {
      showMessage(
        "Tài khoản đã bị khóa hoặc không còn hoạt động."
      );
    }
  }

  // =========================
  // API DÙNG CHUNG
  // =========================

  window.SalonBookAuth = {
    currentUser,
    refreshSession,
    requireLogin,
    logout,
    renderHeader,
    validateRegistration,
    register,
    login,
    forgotPassword,
    navigateAfterLogin
  };

  // =========================
  // KHỞI TẠO
  // =========================

  async function boot() {
    clearDemoData();

    const user = await refreshSession();

    renderHeader();

    const isAuthPage =
      location.pathname.toLowerCase() === "/auth.html";

    if (isAuthPage && user) {
      navigateAfterLogin(user);
      return;
    }

    initForm();
  }

  window.addEventListener(
    "salonbook:auth-changed",
    renderHeader
  );

  window.addEventListener(
    "salonbook:unauthorized",
    () => updateSession(null)
  );

  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      refreshSession();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      boot
    );
  } else {
    boot();
  }
})();