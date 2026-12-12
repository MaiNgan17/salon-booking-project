/**
 * SALONBOOK - TIN TUYỂN MẪU TÓC (js/hairmodels.js) - DY12, DY13, DY14
 *
 * Dữ liệu đọc THẬT từ MySQL qua API Laravel (không còn mảng tĩnh / localStorage):
 *   GET  /hair-models?salon_id=&page=     chỉ tin đã được Admin duyệt (open), còn hạn, salon active
 *   POST /hair-models/{id}/apply          FormData: full_name, phone, email, hair_photo, note (Customer + CSRF)
 *
 * Cách dùng:  HairModelsUI.mount(document.getElementById("hair-models-list"), { salonId: 1, salonName: "..." })
 *            (không truyền salonId = toàn bộ tin công khai)
 * Phụ trách: Duyên (DY12–DY14)
 */
(function (window, document) {
  "use strict";

  const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  const PHOTO_TYPES = /^image\/(jpeg|png|webp)$/;
  const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;
  const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function formatDate(value) {
    if (!value) return "Không giới hạn";
    const [y, m, d] = String(value).slice(0, 10).split("-");
    return d && m && y ? `${d}/${m}/${y}` : String(value);
  }

  function currentUser() {
    return window.SalonBookAuth && window.SalonBookAuth.currentUser ? window.SalonBookAuth.currentUser() : null;
  }

  function errorMessage(err) {
    switch (err && err.status) {
      case 0: return "Không kết nối được máy chủ. Hãy kiểm tra mạng hoặc Laravel đang chạy.";
      case 401: return "Bạn cần đăng nhập tài khoản Khách hàng để ứng tuyển.";
      case 403: return err.message || "Tài khoản của bạn không có quyền ứng tuyển hoặc đang bị khóa.";
      case 404: return "Tin tuyển mẫu không còn tồn tại.";
      case 419: return "Phiên làm việc đã hết hạn. Vui lòng tải lại trang rồi gửi lại.";
      case 422: return err.message || "Thông tin ứng tuyển chưa hợp lệ.";
      case 429: return "Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.";
      default: return "Hệ thống đang gặp lỗi. Vui lòng thử lại sau.";
    }
  }

  // ---------------------------------------------------------------------
  // THẺ TIN TUYỂN MẪU
  // ---------------------------------------------------------------------
  function applyButtonHTML(model) {
    const user = currentUser();
    if (model.has_applied) {
      const label = { pending: "Đã ứng tuyển · chờ salon xét", approved: "Bạn đã được chọn 🎉", rejected: "Hồ sơ chưa được chọn" }[model.my_application_status] || "Đã ứng tuyển";
      return `<button type="button" class="btn btn-outline-forest hm-apply" disabled>${esc(label)}</button>`;
    }
    if (model.is_full) return '<button type="button" class="btn btn-outline-forest hm-apply" disabled>Đã đủ số lượng</button>';
    if (!user) return `<button type="button" class="btn btn-yellow hm-apply" data-login="1">Đăng nhập để ứng tuyển</button>`;
    if (user.role !== "customer") return '<button type="button" class="btn btn-outline-forest hm-apply" disabled>Chỉ tài khoản Khách hàng được ứng tuyển</button>';
    return `<button type="button" class="btn btn-yellow hm-apply" data-apply="${Number(model.id)}">Ứng tuyển làm mẫu ↗</button>`;
  }

  function cardHTML(model, opts) {
    const salon = model.salon || {};
    const remaining = model.remaining_slots == null ? "Không giới hạn" : `Còn ${Number(model.remaining_slots)}/${Number(model.slots)} suất`;
    return `
      <article class="hm-card" data-model-id="${Number(model.id)}">
        <div class="hm-card-top">
          <span class="hm-chip">${esc(model.service_name || "Tuyển mẫu")}</span>
          <span class="hm-status hm-status-${esc(model.status)}">${esc(model.status_label || "Đang mở")} · ${esc(remaining)}</span>
        </div>
        <h3 class="hm-title">${esc(model.title)}</h3>
        ${opts.salonId ? "" : `<p class="hm-salon"><a href="product-detail.html?id=${Number(salon.id)}">${esc(salon.name || "")}</a>${salon.district ? ` · ${esc(salon.district)}` : ""}</p>`}
        ${model.requirement ? `<p class="hm-text"><strong>Yêu cầu:</strong> ${esc(model.requirement)}</p>` : ""}
        ${model.description ? `<p class="hm-text">${esc(model.description)}</p>` : ""}
        ${model.benefit ? `<p class="hm-benefit">💰 ${esc(model.benefit)}</p>` : ""}
        <small class="hm-deadline">Hạn ứng tuyển: ${esc(formatDate(model.deadline))}</small>
        ${applyButtonHTML(model)}
      </article>`;
  }

  // ---------------------------------------------------------------------
  // FORM ỨNG TUYỂN (dialog) - F04
  // ---------------------------------------------------------------------
  let dialog = null;
  let activeModel = null;
  let onApplied = null;
  let previewUrl = "";

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "hm-dialog";
    dialog.setAttribute("aria-labelledby", "hm-dialog-title");
    dialog.innerHTML = `
      <form class="hm-form" id="hm-apply-form" novalidate>
        <div class="hm-dialog-head">
          <h2 id="hm-dialog-title">Ứng tuyển làm mẫu tóc</h2>
          <button type="button" class="hm-close" data-close aria-label="Đóng">✕</button>
        </div>
        <p class="hm-dialog-sub" id="hm-dialog-sub"></p>
        <label class="hm-field">Họ và tên *
          <input type="text" name="full_name" maxlength="100" autocomplete="name" required>
          <small class="hm-error" data-error-for="full_name"></small>
        </label>
        <div class="hm-row">
          <label class="hm-field">Số điện thoại *
            <input type="tel" name="phone" maxlength="12" autocomplete="tel" inputmode="tel" placeholder="0912345678" required>
            <small class="hm-error" data-error-for="phone"></small>
          </label>
          <label class="hm-field">Email *
            <input type="email" name="email" maxlength="255" autocomplete="email" required>
            <small class="hm-error" data-error-for="email"></small>
          </label>
        </div>
        <label class="hm-field">Ảnh tình trạng tóc hiện tại * <span class="hm-hint">(JPG, PNG, WEBP · tối đa 5MB)</span>
          <input type="file" name="hair_photo" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" required>
          <small class="hm-error" data-error-for="hair_photo"></small>
        </label>
        <img class="hm-photo-preview" id="hm-photo-preview" alt="Xem trước ảnh tóc" hidden>
        <label class="hm-field">Ghi chú cho salon <span class="hm-hint">(không bắt buộc)</span>
          <textarea name="note" rows="3" maxlength="500" placeholder="VD: Tóc dài 30cm, rảnh cuối tuần"></textarea>
          <small class="hm-error" data-error-for="note"></small>
        </label>
        <p class="hm-privacy">Ảnh tóc chỉ chủ salon đăng tin và bạn xem được. Mỗi tài khoản chỉ gửi 1 hồ sơ cho mỗi tin.</p>
        <p class="hm-form-error" id="hm-form-error" role="alert" hidden></p>
        <div class="hm-actions">
          <button type="button" class="btn btn-outline-forest" data-close>Hủy</button>
          <button type="submit" class="btn btn-yellow" id="hm-submit">Gửi hồ sơ</button>
        </div>
      </form>`;
    document.body.appendChild(dialog);

    const form = dialog.querySelector("form");
    dialog.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]") || e.target === dialog) closeDialog();
    });
    form.hair_photo.addEventListener("change", () => {
      const file = form.hair_photo.files[0];
      const preview = dialog.querySelector("#hm-photo-preview");
      setError("hair_photo", "");
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = "";
      preview.hidden = true;
      if (!file) return;
      const problem = photoProblem(file);
      if (problem) {
        setError("hair_photo", problem);
        form.hair_photo.value = "";
        return;
      }
      previewUrl = URL.createObjectURL(file);
      preview.src = previewUrl;
      preview.hidden = false;
    });
    form.addEventListener("submit", submitApplication);
    return dialog;
  }

  function photoProblem(file) {
    if (!file) return "Vui lòng tải ảnh tình trạng tóc hiện tại.";
    if (!PHOTO_TYPES.test(file.type) || !PHOTO_EXT.test(file.name)) return "Ảnh tóc chỉ nhận JPG, JPEG, PNG hoặc WEBP.";
    if (file.size > MAX_PHOTO_BYTES) return "Ảnh tóc tối đa 5MB.";
    return "";
  }

  function setError(field, message) {
    const slot = dialog.querySelector(`[data-error-for="${field}"]`);
    const input = dialog.querySelector(`[name="${field}"]`);
    if (slot) slot.textContent = message || "";
    if (input) input.toggleAttribute("aria-invalid", Boolean(message));
  }

  function clearErrors() {
    dialog.querySelectorAll("[data-error-for]").forEach((el) => (el.textContent = ""));
    dialog.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    const formError = dialog.querySelector("#hm-form-error");
    formError.hidden = true;
    formError.textContent = "";
  }

  function openDialog(model, appliedCallback) {
    ensureDialog();
    activeModel = model;
    onApplied = appliedCallback;
    const form = dialog.querySelector("form");
    form.reset();
    clearErrors();
    dialog.querySelector("#hm-photo-preview").hidden = true;
    const user = currentUser() || {};
    form.full_name.value = user.fullName || "";
    form.phone.value = user.phone || "";
    form.email.value = user.email || "";
    dialog.querySelector("#hm-dialog-sub").textContent = `${model.title}${model.salon && model.salon.name ? " · " + model.salon.name : ""}`;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    form.full_name.focus();
  }

  function closeDialog() {
    if (!dialog) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function validateForm(form) {
    clearErrors();
    let ok = true;
    const name = form.full_name.value.trim();
    const phone = form.phone.value.replace(/\s+/g, "");
    const email = form.email.value.trim();
    if (name.length < 2) { setError("full_name", "Vui lòng nhập họ tên (tối thiểu 2 ký tự)."); ok = false; }
    if (!PHONE_RE.test(phone)) { setError("phone", "Số điện thoại không hợp lệ (VD: 0912345678)."); ok = false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("email", "Email không hợp lệ."); ok = false; }
    const problem = photoProblem(form.hair_photo.files[0]);
    if (problem) { setError("hair_photo", problem); ok = false; }
    if (!ok) dialog.querySelector("[aria-invalid]")?.focus();
    return ok;
  }

  async function submitApplication(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!activeModel || !validateForm(form)) return;
    const submit = dialog.querySelector("#hm-submit");
    const formError = dialog.querySelector("#hm-form-error");

    const data = new FormData();   // KHÔNG tự đặt Content-Type: trình duyệt tự thêm boundary
    data.append("full_name", form.full_name.value.trim());
    data.append("phone", form.phone.value.replace(/\s+/g, ""));
    data.append("email", form.email.value.trim());
    data.append("hair_photo", form.hair_photo.files[0]);
    if (form.note.value.trim()) data.append("note", form.note.value.trim());

    submit.disabled = true;
    submit.textContent = "Đang gửi…";
    try {
      const res = await window.API.upload(`/hair-models/${activeModel.id}/apply`, data);
      closeDialog();
      onApplied && onApplied(activeModel, res);
      toast(res.message || "Ứng tuyển thành công.");
    } catch (err) {
      if (err.status === 422 && err.errors && Object.keys(err.errors).length) {
        Object.entries(err.errors).forEach(([field, messages]) => setError(field, messages[0]));
        dialog.querySelector("[aria-invalid]")?.focus();
      } else {
        formError.hidden = false;
        formError.textContent = errorMessage(err);
        // Tin không còn nhận hồ sơ / đã ứng tuyển -> cập nhật lại danh sách
        if (err.status === 422 || err.status === 404) onApplied && onApplied(null, null);
        if (err.status === 401) setTimeout(() => window.SalonBookAuth?.requireLogin?.(), 1200);
      }
    } finally {
      submit.disabled = false;
      submit.textContent = "Gửi hồ sơ";
    }
  }

  // ---------------------------------------------------------------------
  // TOAST
  // ---------------------------------------------------------------------
  let toastEl;
  let toastTimer;
  function toast(message, isError) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "hm-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-show"), 3200);
  }

  // ---------------------------------------------------------------------
  // GẮN VÀO TRANG
  // ---------------------------------------------------------------------
  function mount(container, opts = {}) {
    if (!container) return;
    const state = { items: [], page: 0, lastPage: 1, loading: false };
    container.classList.add("hm-list");
    container.setAttribute("aria-busy", "true");

    async function load(page = 1) {
      if (!window.API) {
        container.innerHTML = '<div class="hm-empty">Không tải được thư viện kết nối máy chủ.</div>';
        return;
      }
      state.loading = true;
      if (page === 1) container.innerHTML = '<div class="hm-empty">Đang tải tin tuyển mẫu…</div>';
      try {
        const res = await window.API.get("/hair-models", { salon_id: opts.salonId || "", page, per_page: opts.perPage || 12 });
        const info = window.API.pageInfo(res) || { page: 1, lastPage: 1 };
        state.items = page === 1 ? window.API.items(res) : [...state.items, ...window.API.items(res)];
        state.page = info.page;
        state.lastPage = info.lastPage;
        render();
      } catch (err) {
        container.innerHTML = `<div class="hm-empty is-error">${esc(errorMessage(err))} <button type="button" class="btn btn-outline-forest" data-retry>Thử lại</button></div>`;
      } finally {
        state.loading = false;
        container.removeAttribute("aria-busy");
      }
    }

    function render() {
      if (!state.items.length) {
        container.innerHTML = `<div class="hm-empty">${opts.salonName ? `Hiện tại <strong>${esc(opts.salonName)}</strong> chưa có` : "Hiện chưa có"} tin tuyển mẫu tóc đang mở.</div>`;
        return;
      }
      container.innerHTML = state.items.map((m) => cardHTML(m, opts)).join("")
        + (state.page < state.lastPage ? '<button type="button" class="btn btn-outline-forest hm-more" data-more>Xem thêm tin</button>' : "");
    }

    container.addEventListener("click", (e) => {
      if (e.target.closest("[data-retry]")) return load(1);
      if (e.target.closest("[data-more]")) return state.loading || load(state.page + 1);
      if (e.target.closest("[data-login]")) {
        if (window.SalonBookAuth?.requireLogin) window.SalonBookAuth.requireLogin();
        else window.location.href = "auth.html?next=" + encodeURIComponent(location.pathname + location.search);
        return;
      }
      const btn = e.target.closest("[data-apply]");
      if (!btn) return;
      const model = state.items.find((m) => String(m.id) === btn.dataset.apply);
      if (!model) return;
      openDialog(model, (applied) => {
        if (applied) {
          applied.has_applied = true;
          applied.my_application_status = "pending";
          render();
        } else {
          load(1);
        }
      });
    });

    // Đăng nhập / đăng xuất -> tải lại để biết đã ứng tuyển tin nào
    window.addEventListener("salonbook:auth-changed", () => load(1));
    load(1);
  }

  window.HairModelsUI = { mount, toast };
})(window, document);
