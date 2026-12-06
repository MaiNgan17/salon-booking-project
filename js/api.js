/**
 * SALONBOOK - API CLIENT DÙNG CHUNG (js/api.js)
 * Phụ trách: Phi (PH03). Mọi module gọi Laravel qua đúng một cách này.
 *
 * Cách dùng (sau khi nạp <script src="js/api.js"></script>):
 *   const home    = await API.get('/');                         // salon nổi bật + blog
 *   const page    = await API.get('/salons', { district: 'quan-1', page: 2 });
 *   const salons  = API.items(page);                            // lấy mảng data trong paginator
 *   const profile = await API.get('/profile');
 *   const booking = await API.post('/booking', bookingData);    // tự gửi CSRF + cookie session
 *   await API.put('/profile', { full_name: 'Phi' });
 *   await API.patch(`/owner/bookings/${id}/status`, { status: 'confirmed' });
 *   await API.delete(`/owner/services/${id}`);
 *   await API.upload('/consultation/ai', formData);             // FormData, không tự đặt boundary
 *
 * Lỗi: mọi lỗi HTTP ném ra API.Error có .status, .message (tiếng Việt), .errors (lỗi 422 theo trường), .data
 *   try { await API.post('/login', form) }
 *   catch (e) { if (e.status === 422) API.showFieldErrors(formEl, e.errors); else alert(e.message); }
 *
 * Quy ước: frontend và Laravel chạy CÙNG ORIGIN (vd http://127.0.0.1:8000), xác thực bằng session
 * Laravel. Không lưu mật khẩu, role hay token giả vào localStorage.
 */
(function (window) {
  "use strict";

  // ---------- 1. CẤU HÌNH ----------
  // Mặc định gọi cùng origin. Chỉ khi cần thử từ Live Server mới đặt
  // <meta name="salonbook-api-base" content="http://127.0.0.1:8000"> (session/CSRF chỉ chạy đầy đủ khi cùng origin).
  const meta = document.querySelector('meta[name="salonbook-api-base"]');
  const BASE_URL = String(window.SALONBOOK_API_BASE || (meta && meta.content) || "").replace(/\/+$/, "");
  const SAME_ORIGIN = !BASE_URL || BASE_URL === window.location.origin;
  const TIMEOUT_MS = 20000;

  const MESSAGES = {
    0: "Không kết nối được máy chủ. Hãy kiểm tra mạng hoặc chắc chắn Laravel đang chạy (php artisan serve).",
    400: "Yêu cầu không hợp lệ.",
    401: "Bạn cần đăng nhập để tiếp tục.",
    403: "Bạn không có quyền thực hiện thao tác này hoặc tài khoản đang bị khóa.",
    404: "Không tìm thấy dữ liệu.",
    405: "Phương thức gửi không được hỗ trợ.",
    408: "Máy chủ phản hồi quá lâu, vui lòng thử lại.",
    419: "Phiên làm việc đã hết hạn. Vui lòng tải lại trang và thử lại.",
    422: "Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.",
    429: "Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.",
    500: "Hệ thống đang gặp lỗi. Vui lòng thử lại sau."
  };

  class ApiError extends Error {
    constructor(status, message, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.data = data;
      this.errors = (data && data.errors) || {};
    }
  }

  // ---------- 2. CSRF ----------
  // Laravel gửi cookie XSRF-TOKEN trong mọi response web; gửi lại qua header X-XSRF-TOKEN là hợp lệ.
  // Token tự đổi sau đăng nhập/đăng xuất, nên đọc lại cookie ở MỖI request.
  let csrfToken = null;

  function readCookie(name) {
    const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return match ? decodeURIComponent(match[1]) : null;
  }

  async function refreshCsrf() {
    const data = await send("GET", "/csrf-token", { skipCsrf: true });
    csrfToken = data && data.csrf_token ? data.csrf_token : null;
    return csrfToken;
  }

  async function csrfHeaders() {
    const xsrf = SAME_ORIGIN ? readCookie("XSRF-TOKEN") : null;
    if (xsrf) return { "X-XSRF-TOKEN": xsrf };
    if (!csrfToken) await refreshCsrf();
    return csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {};
  }

  // ---------- 3. GỬI REQUEST ----------
  function buildUrl(path, query) {
    const url = new URL(/^https?:\/\//.test(path) ? path : BASE_URL + (path.startsWith("/") ? path : "/" + path), window.location.origin);
    if (query) {
      Object.entries(query).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        if (Array.isArray(value) && value.length === 0) return;
        url.searchParams.set(key, Array.isArray(value) ? value.join(",") : value);
      });
    }
    return url.toString();
  }

  async function parse(response) {
    if (response.status === 204) return null;
    const type = response.headers.get("content-type") || "";
    if (type.includes("application/json")) return response.json();
    const text = await response.text();
    return text ? { message: text.slice(0, 300) } : null;
  }

  function messageFor(status, data) {
    // 422: ưu tiên lỗi đầu tiên theo trường (Laravel đã dịch nếu có lang/vi)
    if (status === 422 && data && data.errors) {
      const first = Object.values(data.errors)[0];
      if (Array.isArray(first) && first[0]) return first[0];
    }
    // Thông báo tiếng Việt do backend tự viết thì giữ nguyên; thông báo mặc định tiếng Anh thì thay
    const serverMessage = data && typeof data.message === "string" ? data.message : "";
    const looksVietnamese = /[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i.test(serverMessage);
    if (serverMessage && looksVietnamese) return serverMessage;
    return MESSAGES[status] || (status >= 500 ? MESSAGES[500] : MESSAGES[400]);
  }

  async function send(method, path, options = {}) {
    const { body, query, headers = {}, skipCsrf = false, retry = true, timeout = TIMEOUT_MS } = options;
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const finalHeaders = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", ...headers };

    if (body !== undefined && !isForm) finalHeaders["Content-Type"] = "application/json";
    if (method !== "GET" && !skipCsrf) Object.assign(finalHeaders, await csrfHeaders());

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(buildUrl(path, query), {
        method,
        headers: finalHeaders,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
        credentials: SAME_ORIGIN ? "same-origin" : "include",
        signal: controller.signal
      });
    } catch (error) {
      const status = error.name === "AbortError" ? 408 : 0;
      throw new ApiError(status, MESSAGES[status], null);
    } finally {
      clearTimeout(timer);
    }

    const data = await parse(response);

    if (!response.ok) {
      // 419: token hết hạn -> lấy token mới và thử lại đúng một lần
      if (response.status === 419 && retry && method !== "GET") {
        csrfToken = null;
        await refreshCsrf().catch(() => null);
        return send(method, path, { ...options, retry: false });
      }
      const error = new ApiError(response.status, messageFor(response.status, data), data);
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent("salonbook:unauthorized", { detail: { path } }));
      }
      throw error;
    }
    return data;
  }

  // ---------- 4. TIỆN ÍCH CHO GIAO DIỆN ----------
  /** Paginator Laravel {data:[...], current_page, ...} hoặc mảng -> mảng */
  function items(result) {
    if (Array.isArray(result)) return result;
    return result && Array.isArray(result.data) ? result.data : [];
  }

  /** Thông tin phân trang gọn để vẽ nút trang */
  function pageInfo(result) {
    if (!result || !Array.isArray(result.data)) return null;
    return {
      page: result.current_page,
      lastPage: result.last_page,
      perPage: result.per_page,
      total: result.total,
      from: result.from,
      to: result.to
    };
  }

  /** Gắn lỗi 422 vào đúng ô nhập: input[name="email"] -> phần tử [data-error-for="email"] hoặc thẻ ngay sau input */
  function showFieldErrors(form, errors) {
    if (!form) return;
    form.querySelectorAll("[data-api-error]").forEach(el => el.remove());
    form.querySelectorAll("[aria-invalid='true']").forEach(el => el.removeAttribute("aria-invalid"));
    Object.entries(errors || {}).forEach(([field, messages]) => {
      const input = form.querySelector(`[name="${CSS.escape(field)}"]`);
      const text = Array.isArray(messages) ? messages[0] : String(messages);
      const slot = form.querySelector(`[data-error-for="${CSS.escape(field)}"]`);
      if (input) input.setAttribute("aria-invalid", "true");
      if (slot) {
        slot.textContent = text;
        return;
      }
      if (input) {
        const note = document.createElement("small");
        note.dataset.apiError = field;
        note.className = "api-field-error";
        note.style.cssText = "display:block;color:#b42318;margin-top:4px;font-size:.85rem";
        note.textContent = text;
        input.insertAdjacentElement("afterend", note);
      }
    });
  }

  /** Chuyển tới trang đăng nhập rồi quay lại trang hiện tại */
  function redirectToLogin() {
    const back = encodeURIComponent(window.location.pathname.replace(/^\//, "") + window.location.search);
    window.location.href = `auth.html?redirect=${back}`;
  }

  // ---------- 5. XUẤT RA window.API ----------
  window.API = {
    baseUrl: BASE_URL || window.location.origin,
    sameOrigin: SAME_ORIGIN,
    get: (path, query, options) => send("GET", path, { ...options, query }),
    post: (path, body, options) => send("POST", path, { ...options, body }),
    put: (path, body, options) => send("PUT", path, { ...options, body }),
    patch: (path, body, options) => send("PATCH", path, { ...options, body }),
    delete: (path, body, options) => send("DELETE", path, { ...options, body }),
    upload: (path, formData, options) => send("POST", path, { ...options, body: formData }),
    request: send,
    refreshCsrf,
    items,
    pageInfo,
    showFieldErrors,
    redirectToLogin,
    Error: ApiError
  };
})(window);
