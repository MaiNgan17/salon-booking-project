/**
 * SALONBOOK - ADMIN KIỂM DUYỆT TIN TUYỂN MẪU TÓC (DY15 / BUG11)
 * Dữ liệu thật từ MySQL (session Laravel của Admin):
 *   GET   /admin/hair-models?status=pending|open|rejected|closed|all
 *   PATCH /admin/hair-models/{id}/status   { status: open | rejected | closed, reject_reason? }
 * Luồng: pending -> open | rejected ; open -> closed | rejected ; rejected -> open ; closed -> open
 */
(function (window) {
  "use strict";

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LABELS = { pending: "Chờ duyệt", open: "Đang mở", rejected: "Bị từ chối", closed: "Đã đóng", all: "Tất cả" };
  const ACTIONS = {
    pending: [["open", "Duyệt mở", "btn-yellow"], ["rejected", "Từ chối", "btn-danger"]],
    open: [["closed", "Đóng tin", ""], ["rejected", "Gỡ / từ chối", "btn-danger"]],
    rejected: [["open", "Duyệt lại", "btn-yellow"]],
    closed: [["open", "Mở lại", ""]]
  };

  let root = null;
  let filter = "pending";

  function fmtDate(v) {
    if (!v) return "—";
    const [y, m, d] = String(v).slice(0, 10).split("-");
    return d ? `${d}/${m}/${y}` : v;
  }

  function message(err) {
    switch (err && err.status) {
      case 0: return "Không kết nối được máy chủ.";
      case 401: return "Phiên đăng nhập hết hạn, vui lòng đăng nhập lại.";
      case 403: return err.message || "Bạn không có quyền kiểm duyệt.";
      case 404: return "Không tìm thấy tin tuyển mẫu.";
      case 419: return "Phiên làm việc hết hạn, vui lòng tải lại trang.";
      case 422: return err.message || "Không thể cập nhật trạng thái.";
      case 429: return "Thao tác quá nhanh, vui lòng đợi.";
      default: return "Hệ thống đang gặp lỗi, vui lòng thử lại sau.";
    }
  }

  function toast(text) {
    const t = document.getElementById("toast");
    if (!t) return window.alert(text);
    t.textContent = text;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 3000);
  }

  async function load() {
    root.innerHTML = "<p>Đang tải tin tuyển mẫu…</p>";
    try {
      const res = await window.API.get("/admin/hair-models", { status: filter, per_page: 50 });
      const counts = res.counts || {};
      const list = window.API.items(res.items);
      root.innerHTML = `
        <div class="hm-admin-toolbar" role="group" aria-label="Lọc theo trạng thái">
          ${["pending", "open", "rejected", "closed", "all"].map((s) => `<button type="button" class="hm-filter" data-filter="${s}" aria-pressed="${s === filter}">${LABELS[s]}${s !== "all" ? ` (${Number(counts[s] || 0)})` : ""}</button>`).join("")}
        </div>
        ${list.length ? list.map((m) => `
          <article class="hm-admin-card">
            <div class="hm-admin-meta"><span class="hm-badge hm-badge-${esc(m.status)}">${esc(LABELS[m.status] || m.status)}</span>
              <span>🏠 ${esc(m.salon ? m.salon.name : "—")}${m.salon && m.salon.status !== "active" ? " (salon chưa hoạt động)" : ""}</span>
              <span>🎯 ${Number(m.slots || 0)} suất</span><span>⏰ Hạn: ${esc(fmtDate(m.deadline))}${m.is_expired ? " · đã hết hạn" : ""}</span>
              <span>👥 ${Number(m.applications_count || 0)} hồ sơ</span></div>
            <strong>${esc(m.title)}</strong>
            ${m.service_name ? `<span style="font-size:13px;">Dịch vụ: ${esc(m.service_name)}</span>` : ""}
            ${m.requirement ? `<span style="font-size:13px;color:#587269;">Yêu cầu: ${esc(m.requirement)}</span>` : ""}
            ${m.benefit ? `<span style="font-size:13px;color:#587269;">Quyền lợi: ${esc(m.benefit)}</span>` : ""}
            ${m.reject_reason ? `<p class="hm-reason">Lý do từ chối: ${esc(m.reject_reason)}</p>` : ""}
            <div class="hm-admin-actions">
              ${(ACTIONS[m.status] || []).map(([to, label, cls]) => `<button type="button" class="btn ${cls}" data-moderate="${esc(to)}" data-id="${Number(m.id)}">${esc(label)}</button>`).join("")}
            </div>
          </article>`).join("") : `<p>Không có tin ở trạng thái “${esc(LABELS[filter])}”.</p>`}`;
    } catch (err) {
      root.innerHTML = `<p class="hm-reason">${esc(message(err))}</p><button type="button" class="btn" data-reload>Thử lại</button>`;
    }
  }

  async function moderate(id, status) {
    const body = { status };
    if (status === "rejected") {
      const reason = window.prompt("Nhập lý do từ chối (chủ salon sẽ thấy lý do này):", "");
      if (reason === null) return;
      if (!reason.trim()) return toast("Vui lòng nhập lý do từ chối.");
      body.reject_reason = reason.trim();
    }
    try {
      const res = await window.API.patch(`/admin/hair-models/${id}/status`, body);
      toast(res.message || "Đã cập nhật.");
      load();
    } catch (err) {
      toast(message(err));
    }
  }

  function render(container) {
    root = document.createElement("div");
    root.className = "hm-admin";
    container.replaceChildren(root);
    root.addEventListener("click", (e) => {
      const f = e.target.closest("[data-filter]");
      if (f) { filter = f.dataset.filter; return load(); }
      if (e.target.closest("[data-reload]")) return load();
      const b = e.target.closest("[data-moderate]");
      if (b) moderate(b.dataset.id, b.dataset.moderate);
    });
    if (!window.API) {
      root.innerHTML = '<p class="hm-reason">Không tải được js/api.js.</p>';
      return;
    }
    load();
  }

  window.AdminHairModels = { render };
})(window);
