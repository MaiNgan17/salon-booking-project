/**
 * SALONBOOK - CHỦ SALON QUẢN LÝ TIN TUYỂN MẪU TÓC (DY15 / BUG11)
 * Dữ liệu thật từ MySQL qua API (session Laravel của chủ salon, CSRF do js/api.js gửi):
 *   GET    /owner/hair-models                          tin của salon mình + hồ sơ ứng viên
 *   POST   /owner/hair-models                          đăng tin -> "pending" (chờ Admin duyệt)
 *   PUT    /owner/hair-models/{id}                     sửa tin -> quay về "pending"
 *   PATCH  /owner/hair-models/{id}/close               đóng tin
 *   DELETE /owner/hair-models/{id}                     xóa tin chưa có hồ sơ
 *   PATCH  /owner/hair-model-applications/{id}/status  chọn / từ chối ứng viên
 * Trạng thái tin thống nhất: pending (Chờ duyệt) · open (Đang mở) · rejected (Bị từ chối) · closed (Đã đóng)
 */
(function (window, document) {
  "use strict";

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LABELS = { pending: "Chờ duyệt", open: "Đang mở", rejected: "Bị từ chối", closed: "Đã đóng" };
  const APP_LABELS = { pending: "Chờ xét", approved: "Đã chọn", rejected: "Không chọn" };

  function fmtDate(v) {
    if (!v) return "—";
    const [y, m, d] = String(v).slice(0, 10).split("-");
    return d ? `${d}/${m}/${y}` : v;
  }
  function today(offset = 0) {
    const d = new Date(Date.now() + offset * 864e5);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function message(err) {
    switch (err && err.status) {
      case 0: return "Không kết nối được máy chủ.";
      case 401: return "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại tài khoản chủ salon.";
      case 403: return err.message || "Bạn không có quyền thực hiện thao tác này.";
      case 404: return "Không tìm thấy tin tuyển mẫu (hoặc tin không thuộc salon của bạn).";
      case 419: return "Phiên làm việc hết hạn, vui lòng tải lại trang.";
      case 422: return err.message || "Dữ liệu chưa hợp lệ.";
      case 429: return "Thao tác quá nhanh, vui lòng đợi một chút.";
      default: return "Hệ thống đang gặp lỗi, vui lòng thử lại sau.";
    }
  }

  let root = null;
  let items = [];
  let options = {};

  async function load() {
    root.innerHTML = '<div class="card"><p>Đang tải tin tuyển mẫu…</p></div>';
    try {
      const res = await window.API.get("/owner/hair-models");
      items = res.data || [];
      draw();
    } catch (err) {
      root.innerHTML = `<div class="card"><p class="hm-reason">${esc(message(err))}</p>
        <button type="button" class="btn btn-outline" data-hm-action="reload">Thử lại</button></div>`;
      if (err.status === 401) setTimeout(() => window.location.replace("/auth.html"), 1500);
    }
  }

  function draw() {
    const apps = items.flatMap((m) => (m.applications || []).map((a) => ({ ...a, model: m })));
    root.innerHTML = `
      <div class="card">
        <div class="toolbar"><h2 style="margin:0;font-size:17px;">Tin tuyển mẫu tóc</h2>
          <button type="button" class="btn btn-yellow" data-hm-action="add">+ Đăng tin</button></div>
        <p style="margin:8px 0 14px;font-size:13px;color:#587269;">Tin mới hoặc vừa sửa sẽ ở trạng thái <strong>Chờ duyệt</strong>; chỉ hiển thị với khách sau khi Admin duyệt (<strong>Đang mở</strong>).</p>
        ${items.length ? items.map((m) => `
          <article class="hm-admin-card">
            <div class="hm-admin-meta"><span class="hm-badge hm-badge-${esc(m.status)}">${esc(LABELS[m.status] || m.status)}</span>
              <span>🎯 ${Number(m.slots || 0)} suất</span><span>⏰ Hạn: ${esc(fmtDate(m.deadline))}${m.is_expired ? " (đã hết hạn)" : ""}</span>
              <span>👥 ${(m.applications || []).length} hồ sơ</span>${m.salon ? `<span>🏠 ${esc(m.salon.name)}</span>` : ""}</div>
            <strong>${esc(m.title)}</strong>
            ${m.service_name ? `<span style="font-size:13px;">Dịch vụ: ${esc(m.service_name)}</span>` : ""}
            ${m.requirement ? `<span style="font-size:13px;color:#587269;">Yêu cầu: ${esc(m.requirement)}</span>` : ""}
            ${m.status === "rejected" && m.reject_reason ? `<p class="hm-reason">Lý do Admin từ chối: ${esc(m.reject_reason)}</p>` : ""}
            <div class="hm-admin-actions">
              ${m.status !== "closed" ? `<button type="button" class="btn btn-outline" data-hm-action="edit" data-id="${Number(m.id)}">Sửa${m.status === "rejected" ? " & gửi duyệt lại" : ""}</button>` : ""}
              ${m.status !== "closed" ? `<button type="button" class="btn btn-outline" data-hm-action="close" data-id="${Number(m.id)}">Đóng tin</button>` : ""}
              ${(m.applications || []).length === 0 ? `<button type="button" class="btn btn-danger" data-hm-action="delete" data-id="${Number(m.id)}">Xóa</button>` : ""}
            </div>
          </article>`).join("") : '<p>Chưa có tin tuyển mẫu tóc.</p>'}
      </div>
      <div class="card"><h2 style="margin:0 0 12px;font-size:17px;">Hồ sơ ứng tuyển</h2>
        ${apps.length ? `<div style="overflow-x:auto;"><table><thead><tr><th>Ảnh tóc</th><th>Ứng viên</th><th>Liên hệ</th><th>Tin tuyển</th><th>Ghi chú</th><th>Ngày gửi</th><th>Trạng thái</th><th>Xử lý</th></tr></thead><tbody>
          ${apps.map((a) => `<tr>
            <td>${a.photo_url ? `<a href="${esc(a.photo_url)}" target="_blank" rel="noopener"><img class="hm-app-photo" src="${esc(a.photo_url)}" alt="Ảnh tóc của ${esc(a.full_name)}" loading="lazy"></a>` : "—"}</td>
            <td>${esc(a.full_name || "—")}</td>
            <td>${esc(a.phone || "—")}<br><small>${esc(a.email || "")}</small></td>
            <td>${esc(a.model.title)}</td>
            <td>${esc(a.note || "—")}</td>
            <td>${esc(fmtDate(a.created_at))}</td>
            <td>${esc(APP_LABELS[a.status] || a.status)}</td>
            <td>${a.status === "pending" ? `<button type="button" class="btn btn-yellow" data-hm-action="approve" data-id="${Number(a.id)}">Chọn</button> <button type="button" class="btn btn-danger" data-hm-action="reject" data-id="${Number(a.id)}">Từ chối</button>` : "Đã xử lý"}</td>
          </tr>`).join("")}</tbody></table></div>` : "<p>Chưa có hồ sơ ứng tuyển.</p>"}
      </div>`;
  }

  // Form đăng / sửa tin dùng <dialog> riêng để không đụng modal của trang chủ salon
  function openForm(model) {
    let dlg = document.getElementById("owner-hm-dialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "owner-hm-dialog";
      dlg.className = "hm-dialog";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `
      <form class="hm-form" novalidate>
        <div class="hm-dialog-head"><h2>${model ? "Sửa tin tuyển mẫu" : "Đăng tin tuyển mẫu"}</h2>
          <button type="button" class="hm-close" data-close aria-label="Đóng">✕</button></div>
        ${model && model.status === "open" ? '<p class="hm-reason">Lưu thay đổi sẽ đưa tin về trạng thái Chờ duyệt cho đến khi Admin duyệt lại.</p>' : ""}
        <label class="hm-field">Tiêu đề *<input name="title" maxlength="255" value="${esc(model?.title || "")}"><small class="hm-error" data-error-for="title"></small></label>
        <label class="hm-field">Dịch vụ<input name="service_name" maxlength="100" value="${esc(model?.service_name || "")}" placeholder="VD: Nhuộm tóc"><small class="hm-error" data-error-for="service_name"></small></label>
        <label class="hm-field">Yêu cầu mẫu<textarea name="requirement" rows="3" maxlength="2000">${esc(model?.requirement || "")}</textarea><small class="hm-error" data-error-for="requirement"></small></label>
        <label class="hm-field">Chi phí / quyền lợi<input name="benefit" maxlength="255" value="${esc(model?.benefit || "Miễn phí 100%")}"><small class="hm-error" data-error-for="benefit"></small></label>
        <div class="hm-row">
          <label class="hm-field">Số suất *<input name="slots" type="number" min="1" max="1000" value="${esc(model?.slots ?? 2)}"><small class="hm-error" data-error-for="slots"></small></label>
          <label class="hm-field">Hạn ứng tuyển *<input name="deadline" type="date" min="${today()}" value="${esc(model?.deadline ? String(model.deadline).slice(0, 10) : today(14))}"><small class="hm-error" data-error-for="deadline"></small></label>
        </div>
        <p class="hm-form-error" hidden></p>
        <div class="hm-actions"><button type="button" class="btn btn-outline" data-close>Hủy</button>
          <button type="submit" class="btn btn-yellow">${model ? "Lưu & gửi duyệt" : "Gửi Admin duyệt"}</button></div>
      </form>`;
    const form = dlg.querySelector("form");
    dlg.onclick = (e) => { if (e.target.closest("[data-close]") || e.target === dlg) dlg.close(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      dlg.querySelectorAll("[data-error-for]").forEach((el) => (el.textContent = ""));
      const errBox = dlg.querySelector(".hm-form-error");
      errBox.hidden = true;
      const body = {
        title: form.title.value.trim(),
        service_name: form.service_name.value.trim() || null,
        requirement: form.requirement.value.trim() || null,
        benefit: form.benefit.value.trim() || null,
        slots: Number(form.slots.value),
        deadline: form.deadline.value
      };
      if (/^\d+$/.test(String(options.salonId || ""))) body.salon_id = Number(options.salonId);
      if (body.title.length < 5) { dlg.querySelector('[data-error-for="title"]').textContent = "Tiêu đề tối thiểu 5 ký tự."; return; }
      if (!Number.isInteger(body.slots) || body.slots < 1) { dlg.querySelector('[data-error-for="slots"]').textContent = "Số suất tối thiểu là 1."; return; }
      if (!body.deadline) { dlg.querySelector('[data-error-for="deadline"]').textContent = "Vui lòng chọn hạn ứng tuyển."; return; }
      try {
        const res = model
          ? await window.API.put(`/owner/hair-models/${model.id}`, body)
          : await window.API.post("/owner/hair-models", body);
        dlg.close();
        notify(res.message);
        load();
      } catch (err) {
        if (err.status === 422 && err.errors && Object.keys(err.errors).length) {
          Object.entries(err.errors).forEach(([f, m]) => {
            const slot = dlg.querySelector(`[data-error-for="${f}"]`);
            if (slot) slot.textContent = m[0];
            else { errBox.hidden = false; errBox.textContent = m[0]; }
          });
        } else {
          errBox.hidden = false;
          errBox.textContent = message(err);
        }
      }
    };
    dlg.showModal();
  }

  function notify(text) {
    if (window.HairModelsUI && window.HairModelsUI.toast) return window.HairModelsUI.toast(text);
    const t = document.getElementById("toast");
    if (t) { t.textContent = text; t.hidden = false; setTimeout(() => (t.hidden = true), 3000); } else window.alert(text);
  }

  async function act(action, id) {
    try {
      let res;
      if (action === "close") {
        if (!window.confirm("Đóng tin này? Khách sẽ không thể ứng tuyển thêm.")) return;
        res = await window.API.patch(`/owner/hair-models/${id}/close`);
      } else if (action === "delete") {
        if (!window.confirm("Xóa tin tuyển mẫu này?")) return;
        res = await window.API.delete(`/owner/hair-models/${id}`);
      } else if (action === "approve" || action === "reject") {
        res = await window.API.patch(`/owner/hair-model-applications/${id}/status`, { status: action === "approve" ? "approved" : "rejected" });
      }
      notify(res && res.message ? res.message : "Đã cập nhật.");
      load();
    } catch (err) {
      notify(message(err));
    }
  }

  function render(container, opts = {}) {
    root = container;
    options = opts;
    if (!root.dataset.hmBound) {
      root.dataset.hmBound = "1";
      root.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-hm-action]");
        if (!btn || !root.contains(btn)) return;
        e.stopPropagation();
        const { hmAction, id } = btn.dataset;
        if (hmAction === "reload") return load();
        if (hmAction === "add") return openForm(null);
        if (hmAction === "edit") return openForm(items.find((m) => String(m.id) === id));
        act(hmAction, id);
      });
    }
    if (!window.API) {
      root.innerHTML = '<div class="card"><p class="hm-reason">Không tải được js/api.js.</p></div>';
      return;
    }
    load();
  }

  window.OwnerHairModels = { render };
})(window, document);
