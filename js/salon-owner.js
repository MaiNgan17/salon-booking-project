/**
 * SALONBOOK - DASHBOARD CHỦ SALON (js/salon-owner.js)
 * Phụ trách: Duyên (MY01 - MY15). Toàn bộ dữ liệu lấy từ Laravel qua js/api.js,
 * không dùng localStorage để lưu dữ liệu salon, booking hay thanh toán.
 */
(async function () {
  "use strict";

  const $ = id => document.getElementById(id);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);

  const money = value => Number(value || 0).toLocaleString("vi-VN") + " ₫";
  const hhmm = value => String(value || "").slice(0, 5);

  // Nhãn hiển thị theo bảng trạng thái chung của nhóm (NG15)
  const BOOKING_LABELS = {
    pending: "Chờ xác nhận",
    confirmed: "Đã xác nhận",
    completed: "Đã hoàn thành",
    cancelled: "Đã hủy"
  };
  const PAYMENT_LABELS = {
    pending: "Chờ thanh toán",
    paid: "Đã thanh toán",
    failed: "Thanh toán thất bại",
    cancelled: "Giao dịch đã hủy",
    expired: "Giao dịch hết hạn"
  };
  const METHOD_LABELS = { cash: "Tiền mặt", vnpay: "VNPAY", payos: "PayOS" };
  const APPLICATION_LABELS = {
    pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Từ chối"
  };

  const HOURS = [
    "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
    "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00",
    "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"
  ];

  const state = {
    user: null,
    dash: null,
    salon: null,
    tab: "overview",
    filters: { q: "", date: "", status: "", payment_status: "", payment_method: "" },
    page: 1,
    revenuePage: 1,
    hairModels: [],
    applications: null,
    hoursDraft: {},
    dayDraft: {},
    applicationsData: null
  };

  let toastTimer;
  let modalCallback = null;
  let renderToken = 0;

  // ---------- Tiện ích giao diện ----------
  function notify(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3200);
  }

  function badge(value, labels) {
    const css = value === "failed" ? "cancelled" : value;
    return `<span class="badge ${esc(css)}">${esc(labels[value] || value)}</span>`;
  }

  function button(action, id, text, type) {
    return `<button type="button" class="btn btn-sm ${type || "btn-outline"}" ` +
      `data-action="${esc(action)}" data-id="${esc(id)}">${esc(text)}</button>`;
  }

  function table(headers, rows) {
    return `<div class="table-wrap"><table>
      <thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.length
        ? rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")
        : `<tr><td class="empty" colspan="${headers.length}">Chưa có dữ liệu.</td></tr>`}
      </tbody></table></div>`;
  }

  function pager(info, action) {
    if (!info || info.lastPage <= 1) return "";
    return `<div class="toolbar" style="justify-content:flex-end;margin-top:10px;">
      <span style="font-size:13px;color:var(--muted);">Trang ${info.page}/${info.lastPage} · ${info.total} lịch</span>
      <button type="button" class="btn btn-outline btn-sm" data-action="${action}" data-id="${info.page - 1}" ${info.page <= 1 ? "disabled" : ""}>← Trước</button>
      <button type="button" class="btn btn-outline btn-sm" data-action="${action}" data-id="${info.page + 1}" ${info.page >= info.lastPage ? "disabled" : ""}>Sau →</button>
    </div>`;
  }

  function showError(error, form) {
    if (error && error.errors && form) API.showFieldErrors(form, error.errors);
    notify((error && error.message) || "Có lỗi xảy ra, vui lòng thử lại.");
  }

  // ---------- Modal ----------
  function openModal(title, fields, callback) {
    $("modal-title").textContent = title;
    $("modal-fields").innerHTML = fields;
    modalCallback = callback;
    $("modal").showModal();
  }

  $("close-modal").onclick = () => $("modal").close();

  $("modal-form").onsubmit = async event => {
    event.preventDefault();
    const submit = event.submitter;
    const formData = new FormData(event.target);
    const values = Object.fromEntries(formData);
    if (submit) submit.disabled = true;
    try {
      if (modalCallback) await modalCallback(values, formData);
      $("modal").close();
    } catch (error) {
      showError(error, event.target);
    } finally {
      if (submit) submit.disabled = false;
    }
  };

  // ---------- Dữ liệu ----------
  async function loadDashboard() {
    state.dash = await API.get("/owner/dashboard");
    const salons = Array.isArray(state.dash.salons) ? state.dash.salons : [];
    state.salon = salons[0] || null;
    $("active-salon-label").textContent = state.salon ? state.salon.name : "Chưa có salon";
  }

  function salonId() {
    return state.salon ? state.salon.id : undefined;
  }

  function paymentsOf(booking) {
    return Array.isArray(booking.payments) ? booking.payments : [];
  }

  function latestPayment(booking) {
    const list = paymentsOf(booking);
    return list.length ? list[list.length - 1] : null;
  }

  // ---------- Bảng lịch hẹn (dùng cho Tổng quan, Lịch hẹn, Doanh thu) ----------
  function holdInfo(booking) {
    const pay = latestPayment(booking);
    if (!pay || pay.method !== "vnpay" || pay.status !== "pending" || !pay.expires_at) {
      return `<span style="color:var(--muted);font-size:12px;">—</span>`;
    }
    const exp = new Date(pay.expires_at).getTime();
    const diff = Math.ceil((exp - Date.now()) / 60000);
    if (Number.isNaN(diff)) return `<span style="color:var(--muted);font-size:12px;">—</span>`;
    return diff > 0
      ? `<span class="hold-note">Còn ~${diff} phút</span>`
      : `<span class="hold-note">Đã quá hạn, chờ hệ thống xác minh</span>`;
  }

  function bookingActions(booking) {
    const pays = paymentsOf(booking);
    const paid = pays.some(p => p.status === "paid");
    const cashPending = pays.some(p => p.method === "cash" && p.status === "pending");
    const vnpayPending = pays.some(p => p.method === "vnpay" && p.status === "pending");
    const out = [];

    if (booking.status === "pending") {
      if (cashPending) out.push(button("confirm", booking.id, "Xác nhận", "btn-primary"));
      if (vnpayPending) out.push(`<span class="hold-note">Chờ VNPAY xác nhận</span>`);
      if (!pays.length) out.push(`<span class="hold-note">Khách chưa chọn thanh toán</span>`);
      if (!paid && !vnpayPending) out.push(button("cancel", booking.id, "Hủy lịch", "btn-danger"));
    }

    if (booking.status === "confirmed") {
      if (cashPending) {
        // Thu tiền mặt và hoàn tất lịch trong cùng một thao tác.
        out.push(button("cashComplete", booking.id, "Thu tiền & hoàn thành", "btn-yellow"));
      }
      if (paid) out.push(button("complete", booking.id, "Hoàn thành", "btn-primary"));
      if (!paid && !vnpayPending) out.push(button("cancel", booking.id, "Hủy lịch", "btn-danger"));
    }

    return out.join(" ") || "—";
  }

  function appointmentTable(list) {
    return table(
      ["Mã lịch", "Khách hàng", "Dịch vụ & Tổng tiền", "Ngày giờ", "Voucher", "Thanh toán", "Giữ chỗ", "Trạng thái", "Thao tác"],
      list.map(b => {
        const pay = latestPayment(b);
        const customer = b.user
          ? `<strong>${esc(b.user.full_name)}</strong><div style="font-size:12px;color:var(--muted);">${esc(b.user.phone || "")}</div>`
          : "—";
        const services = (b.services || []).map(s => esc(s.name)).join(", ") || "—";
        const stylist = b.stylist ? `<div style="font-size:12px;color:var(--muted);">Stylist: ${esc(b.stylist.name)}</div>` : "";
        return [
          "#" + esc(b.id),
          customer,
          `<div><strong>${services}</strong></div>${stylist}<div style="color:var(--primary);font-weight:700;">${money(b.total_price)}</div>`,
          esc(String(b.booking_date || "").slice(0, 10) + " " + hhmm(b.start_time)),
          b.voucher && b.voucher.code ? `<span class="voucher-tag">${esc(b.voucher.code)}</span>` : `<span style="color:var(--muted);">—</span>`,
          pay
            ? `<div><strong>${esc(METHOD_LABELS[pay.method] || pay.method)}</strong></div><div style="margin-top:3px;">${badge(pay.status, PAYMENT_LABELS)}</div>`
            : `<span style="color:var(--muted);">Chưa chọn</span>`,
          holdInfo(b),
          badge(b.status, BOOKING_LABELS),
          bookingActions(b)
        ];
      })
    );
  }

  // ---------- Trang: Tổng quan (MY01 - MY02) ----------
  function renderOverview() {
    const d = state.dash;
    const recent = API.items(d.bookings).slice(0, 6);
    const upcoming = Array.isArray(d.upcoming_bookings) ? d.upcoming_bookings : [];
    const total = Number(d.total_bookings || 0);
    const donePct = total ? Math.round((Number(d.completed_bookings || 0) / total) * 100) : 0;

    $("content").innerHTML = `
      <div class="kpi-row">
        <div class="kpi-card">
          <div>
            <div class="kpi-title">Lịch hẹn hôm nay</div>
            <div class="kpi-main-num">${Number(d.today_bookings || 0)} lịch</div>
            <div class="kpi-sub">Tổng ${total} lịch · ${Number(d.completed_bookings || 0)} hoàn thành</div>
          </div>
          <div class="ring-stat" style="background:conic-gradient(var(--primary) ${donePct * 3.6}deg, #e2e8f0 0deg);"><span>${donePct}%</span></div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-title">Trạng thái lịch hẹn</div>
            <div class="kpi-main-num">${total} đơn</div>
          </div>
          <div class="kpi-breakdown">
            <div class="kpi-line"><span><i class="dot dot-green"></i>Hoàn thành</span><strong>${Number(d.completed_bookings || 0)}</strong></div>
            <div class="kpi-line"><span><i class="dot dot-blue"></i>Đã xác nhận</span><strong>${Number(d.confirmed_bookings || 0)}</strong></div>
            <div class="kpi-line"><span><i class="dot dot-amber"></i>Chờ xác nhận</span><strong>${Number(d.pending_bookings || 0)}</strong></div>
            <div class="kpi-line"><span>Đã hủy</span><strong>${Number(d.cancelled_bookings || 0)}</strong></div>
          </div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-title">Tiền thực thu (Payment paid)</div>
            <div class="kpi-main-num">${money(d.paid_revenue)}</div>
          </div>
          <div class="kpi-breakdown">
            <div class="kpi-line"><span>VNPAY</span><strong>${money(d.paid_revenue_vnpay)}</strong></div>
            <div class="kpi-line"><span>Tiền mặt</span><strong>${money(d.paid_revenue_cash)}</strong></div>
          </div>
        </div>
      </div>

      <div class="overview-grid">
        <div>
          <div class="card">
            <div class="card-head"><h2>Lịch hẹn mới nhất</h2><button class="btn btn-outline btn-sm" data-go="appointments">Xem tất cả →</button></div>
            ${appointmentTable(recent)}
          </div>
        </div>
        <div>
          <div class="card">
            <div class="card-head"><h3>Nhắc việc vận hành</h3></div>
            <div class="reminder-list">
              <div class="reminder-item"><span>Lịch chờ xác nhận</span><strong>${Number(d.pending_bookings || 0)} đơn</strong></div>
              <div class="reminder-item"><span>Tiền mặt chờ thu</span><strong>${Number(d.cash_to_collect || 0)} đơn</strong></div>
              <div class="reminder-item"><span>Hồ sơ mẫu tóc chờ duyệt</span><strong>${Number(d.pending_applications || 0)} hồ sơ</strong></div>
              <div class="reminder-item"><span>Dịch vụ / Stylist</span><strong>${(state.salon?.services || []).length} / ${(state.salon?.stylists || []).length}</strong></div>
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h3>Lịch hẹn sắp tới</h3><span class="pill-count">${upcoming.length}</span></div>
            ${upcoming.length ? upcoming.map(u => `
              <div class="upcoming-item">
                <div>
                  <div><strong>${esc(u.user?.full_name || "Khách hàng")}</strong> · ${esc(hhmm(u.start_time))}</div>
                  <div style="font-size:12px;color:var(--muted);">${esc((u.services || []).map(s => s.name).join(", "))} (${esc(String(u.booking_date).slice(0, 10))})</div>
                </div>
                ${badge(u.status, BOOKING_LABELS)}
              </div>`).join("") : `<div class="empty">Chưa có lịch sắp tới.</div>`}
          </div>
        </div>
      </div>`;
  }

  // ---------- Trang: Lịch hẹn (MY10 - MY13) ----------
  function renderAppointments() {
    const f = state.filters;
    $("content").innerHTML = `
      <div class="card">
        <div class="toolbar">
          <input id="f-q" placeholder="Tìm tên, SĐT khách hoặc mã lịch..." value="${esc(f.q)}">
          <input type="date" id="f-date" aria-label="Lọc theo ngày" value="${esc(f.date)}">
          <select id="f-method" aria-label="Lọc phương thức thanh toán">
            <option value="">Tất cả phương thức</option>
            <option value="cash" ${f.payment_method === "cash" ? "selected" : ""}>Tiền mặt</option>
            <option value="vnpay" ${f.payment_method === "vnpay" ? "selected" : ""}>VNPAY</option>
          </select>
          <select id="f-pay" aria-label="Lọc trạng thái thanh toán">
            <option value="">Tất cả TT thanh toán</option>
            ${["none", "pending", "paid", "failed", "cancelled", "expired"].map(v =>
              `<option value="${v}" ${f.payment_status === v ? "selected" : ""}>${v === "none" ? "Chưa chọn thanh toán" : PAYMENT_LABELS[v]}</option>`).join("")}
          </select>
          <select id="f-status" aria-label="Lọc trạng thái lịch">
            <option value="">Tất cả trạng thái lịch</option>
            ${Object.keys(BOOKING_LABELS).map(v =>
              `<option value="${v}" ${f.status === v ? "selected" : ""}>${BOOKING_LABELS[v]}</option>`).join("")}
          </select>
        </div>
        <div id="booking-table"><div class="empty">Đang tải...</div></div>
      </div>`;

    let timer;
    const apply = () => {
      state.filters = {
        q: $("f-q").value.trim(),
        date: $("f-date").value,
        payment_method: $("f-method").value,
        payment_status: $("f-pay").value,
        status: $("f-status").value
      };
      state.page = 1;
      refreshBookingTable();
    };
    $("f-q").oninput = () => { clearTimeout(timer); timer = setTimeout(apply, 350); };
    ["f-date", "f-method", "f-pay", "f-status"].forEach(id => { $(id).onchange = apply; });

    return refreshBookingTable();
  }

  async function refreshBookingTable() {
    const box = $("booking-table");
    if (!box) return;
    try {
      const result = await API.get("/owner/bookings", { ...state.filters, page: state.page });
      box.innerHTML = appointmentTable(API.items(result)) + pager(API.pageInfo(result), "bookingPage");
    } catch (error) {
      box.innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    }
  }

  // ---------- Trang: Doanh thu ----------
  async function renderRevenue() {
    const d = state.dash;
    $("content").innerHTML = `
      <div class="kpi-row">
        <div class="kpi-card"><div><div class="kpi-title">Tổng tiền thực thu</div><div class="kpi-main-num">${money(d.paid_revenue)}</div><div class="kpi-sub">${Number(d.paid_payments_count || 0)} giao dịch paid</div></div></div>
        <div class="kpi-card"><div><div class="kpi-title">Thu qua VNPAY</div><div class="kpi-main-num">${money(d.paid_revenue_vnpay)}</div></div></div>
        <div class="kpi-card"><div><div class="kpi-title">Thu tiền mặt</div><div class="kpi-main-num">${money(d.paid_revenue_cash)}</div></div></div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Lịch hẹn đã thanh toán</h2></div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 10px;">Chỉ cộng giao dịch có trạng thái paid. Chưa tính hoàn tiền vì hệ thống chưa có quy trình hoàn tiền.</p>
        <div id="revenue-table"><div class="empty">Đang tải...</div></div>
      </div>`;

    try {
      const result = await API.get("/owner/bookings", { payment_status: "paid", page: state.revenuePage });
      $("revenue-table").innerHTML = appointmentTable(API.items(result)) + pager(API.pageInfo(result), "revenuePage");
    } catch (error) {
      $("revenue-table").innerHTML = `<div class="empty">${esc(error.message)}</div>`;
    }
  }

  // ---------- Trang: Stylist & Khung giờ (MY07 - MY09) ----------
  const DAYS = [
    ["T2", "Thứ 2"], ["T3", "Thứ 3"], ["T4", "Thứ 4"], ["T5", "Thứ 5"],
    ["T6", "Thứ 6"], ["T7", "Thứ 7"], ["CN", "Chủ nhật"]
  ];
  const DAY_BY_NUMBER = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

  // Chuyển available_hours từ server (dạng phẳng hoặc theo thứ) thành {T2:[..],...,CN:[..]}
  function weeklyFromRaw(raw) {
    const week = {};
    const flat = Array.isArray(raw) && raw.every(v => typeof v === "string");
    DAYS.forEach(([key]) => {
      if (flat) week[key] = [...raw];
      else if (raw && typeof raw === "object" && Array.isArray(raw[key])) week[key] = [...raw[key]];
      else week[key] = [];
    });
    return week;
  }

  function weeklyOf(stylist) {
    if (!state.hoursDraft[stylist.id]) {
      state.hoursDraft[stylist.id] = weeklyFromRaw(stylist.available_hours);
    }
    return state.hoursDraft[stylist.id];
  }

  function selectedDay(stylist) {
    if (!state.dayDraft[stylist.id]) {
      const week = weeklyOf(stylist);
      const firstWorking = DAYS.find(([key]) => week[key].length);
      state.dayDraft[stylist.id] = firstWorking ? firstWorking[0] : "T2";
    }
    return state.dayDraft[stylist.id];
  }

  // Giờ làm của stylist vào một ngày cụ thể (YYYY-MM-DD), dựa trên lịch đã lưu
  function hoursForDate(stylist, dateText) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText || "")) return [];
    const key = DAY_BY_NUMBER[new Date(dateText + "T00:00:00").getDay()];
    return weeklyFromRaw(stylist.available_hours)[key] || [];
  }

  function workingDaysText(stylist) {
    const week = weeklyOf(stylist);
    const working = DAYS.filter(([key]) => week[key].length);
    if (!working.length) return `<span class="badge cancelled">Nghỉ cả tuần</span>`;
    if (working.length === 7) return "Cả tuần";
    return esc(working.map(([, label]) => label).join(", "));
  }

  function renderStylists() {
    const stylists = state.salon ? state.salon.stylists || [] : [];

    $("content").innerHTML = `
      <div class="card">
        <div class="toolbar">
          <h2 style="margin:0;font-size:17px;">Đội ngũ Stylist</h2>
          ${button("addStylist", "", "+ Thêm Stylist", "btn-yellow")}
        </div>
        ${table(
          ["Mã", "Họ tên", "SĐT", "Kinh nghiệm", "Ngày làm việc", "Thao tác"],
          stylists.map(s => [
            "#" + esc(s.id),
            esc(s.name),
            esc(s.phone || "—"),
            s.experience_years != null ? esc(s.experience_years) + " năm" : "—",
            workingDaysText(s),
            button("editStylist", s.id, "Sửa") + " " + button("deleteStylist", s.id, "Xóa", "btn-danger")
          ])
        )}
      </div>

      <div class="card">
        <div class="toolbar"><h2 style="margin:0;font-size:17px;">Lịch làm việc theo ngày của Stylist</h2></div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 12px;">
          Chọn từng thứ trong tuần, bật các giờ bắt đầu mà stylist nhận khách rồi bấm "Lưu lịch làm việc".
          Ngày không chọn giờ nào được tính là ngày nghỉ: khách không đặt được ngày đó.
          Lịch đã đặt trước đó không bị hủy tự động.
        </p>
        <div class="owner-stylist-grid">
          ${stylists.map(s => {
            const week = weeklyOf(s);
            const day = selectedDay(s);
            const active = week[day];
            const grid = [...new Set([...HOURS, ...active])].sort();
            return `<article class="owner-stylist-card">
              <h3>${esc(s.name)} <small>(#${esc(s.id)})</small></h3>
              <div class="owner-presets" style="margin:0 0 12px;">
                ${DAYS.map(([key, label]) => `<button type="button"
                  class="btn btn-sm ${key === day ? "btn-primary" : "btn-outline"}"
                  data-action="pickDay" data-id="${esc(s.id)}" data-day="${key}">${label}${week[key].length ? "" : " (nghỉ)"}</button>`).join("")}
              </div>
              <p>${active.length ? active.length + " khung giờ đang bật" : "Đang nghỉ ngày này"}</p>
              <div class="owner-slot-grid">${grid.map(h => {
                const on = active.includes(h);
                return `<button type="button" class="owner-slot ${on ? "selected" : ""}" data-action="toggleHour" data-id="${esc(s.id)}" data-hour="${h}" aria-pressed="${on}">${h}</button>`;
              }).join("")}</div>
              <div class="owner-presets">
                ${[["morning", "Ca sáng"], ["afternoon", "Ca chiều"], ["evening", "Ca tối"], ["all", "Chọn tất cả"], ["none", "Nghỉ cả ngày"]].map(([v, label]) =>
                  `<button class="btn btn-outline btn-sm" type="button" data-action="presetHours" data-preset="${v}" data-id="${esc(s.id)}">${label}</button>`).join("")}
              </div>
              <div class="owner-presets">
                <button class="btn btn-outline btn-sm" type="button" data-action="copyDay" data-id="${esc(s.id)}">Áp dụng giờ này cho mọi ngày</button>
                <button class="btn btn-yellow btn-sm" type="button" data-action="saveHours" data-id="${esc(s.id)}">Lưu lịch làm việc</button>
              </div>
            </article>`;
          }).join("") || `<div class="empty">Chưa có stylist.</div>`}
        </div>
      </div>`;
  }

  function stylistForm(item) {
    openModal(item ? "Chỉnh sửa Stylist" : "Thêm Stylist", `
      <label>Họ và tên<input name="name" value="${esc(item?.name || "")}" required maxlength="255"></label>
      <label>Số điện thoại<input name="phone" value="${esc(item?.phone || "")}" maxlength="20"></label>
      <label>Số năm kinh nghiệm<input name="experience_years" type="number" min="0" max="80" value="${esc(item?.experience_years ?? "")}"></label>
    `, async values => {
      const body = {
        name: values.name.trim(),
        phone: values.phone.trim() || null,
        experience_years: values.experience_years === "" ? null : Number(values.experience_years)
      };
      if (item) {
        await API.put(`/owner/stylists/${item.id}`, body);
      } else {
        await API.post("/owner/stylists", { ...body, salon_id: salonId() });
      }
      await loadDashboard();
      state.hoursDraft = {};
      state.dayDraft = {};
      renderStylists();
      notify(item ? "Đã cập nhật stylist." : "Đã thêm stylist.");
    });
  }

  // ---------- Trang: Salon & Dịch vụ (MY03 - MY06) ----------
  function renderSalon() {
    const s = state.salon;
    if (!s) {
      $("content").innerHTML = `<div class="card"><div class="empty">Tài khoản chưa được gán salon nào.</div></div>`;
      return;
    }
    const services = s.services || [];

    $("content").innerHTML = `
      <div class="two-col-grid">
        <div class="card">
          <div class="card-head"><h2>Thông tin Salon</h2></div>
          <form id="salon-form">
            <div class="form-grid">
              <label class="form-field">Tên Salon<input name="name" value="${esc(s.name)}" required maxlength="255"></label>
              <label class="form-field">Số điện thoại<input name="phone" value="${esc(s.phone || "")}" maxlength="20"></label>
              <label class="form-field full-width">Địa chỉ<input name="address" value="${esc(s.address)}" required maxlength="255"></label>
              <label class="form-field">Quận/Huyện<input name="district" value="${esc(s.district || "")}" maxlength="50"></label>
              <label class="form-field">Loại salon
                <select name="salon_type">
                  ${[["nam", "Nam"], ["nu", "Nữ"], ["unisex", "Unisex"]].map(([v, l]) =>
                    `<option value="${v}" ${s.salon_type === v ? "selected" : ""}>${l}</option>`).join("")}
                </select>
              </label>
              <label class="form-field full-width">Giờ hoạt động
                <input name="opening_hours" value="${esc(s.opening_hours || "")}" required maxlength="255" placeholder="Thứ Hai - Chủ Nhật, 09:00 - 20:30 (nghỉ Thứ Hai)">
                <small style="font-weight:400;color:var(--muted);">Phải có dạng "09:00 - 20:30". Có thể thêm "(nghỉ Thứ Hai, Thứ Ba)" để chặn đặt lịch những ngày đó.</small>
              </label>
              <label class="form-field full-width">Giới thiệu Salon<textarea name="description" maxlength="5000">${esc(s.description || "")}</textarea></label>
            </div>
            <div style="margin-top:14px;"><button class="btn btn-yellow" type="submit">Lưu thông tin</button></div>
          </form>
        </div>

        <div class="card">
          <div class="card-head">
            <h2>Danh sách dịch vụ</h2>
            ${button("addService", "", "+ Thêm dịch vụ", "btn-yellow")}
          </div>
          ${table(
            ["Tên dịch vụ", "Giá", "Thời lượng", "Trạng thái", "Thao tác"],
            services.map(sv => [
              `<strong>${esc(sv.name)}</strong>${sv.category ? `<div style="font-size:12px;color:var(--muted);">${esc(sv.category)}</div>` : ""}`,
              money(sv.price),
              esc(sv.duration) + " phút",
              isServiceActive(sv)
                ? `<span class="badge active">Đang cung cấp</span>`
                : `<span class="badge cancelled">Ngừng cung cấp</span>`,
              button("editService", sv.id, "Sửa") + " " +
              button("toggleService", sv.id, isServiceActive(sv) ? "Ngừng cung cấp" : "Mở lại") + " " +
              button("deleteService", sv.id, "Xóa", "btn-danger")
            ])
          )}
          <p style="font-size:12.5px;color:var(--muted);margin:10px 0 0;">Giá mới chỉ áp dụng cho lịch đặt sau đó. Lịch đã đặt giữ nguyên giá cũ. Dịch vụ "Ngừng cung cấp" bị ẩn khỏi trang khách và không đặt mới được, nhưng lịch sử đặt lịch vẫn giữ nguyên. Dịch vụ đã có lịch sử không xóa được, hãy chọn "Ngừng cung cấp".</p>
        </div>
      </div>`;

    $("salon-form").onsubmit = async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.target));
      const submit = event.submitter;
      if (submit) submit.disabled = true;
      try {
        await API.put("/owner/salon", {
          salon_id: s.id,
          name: values.name.trim(),
          address: values.address.trim(),
          district: values.district.trim() || null,
          phone: values.phone.trim() || null,
          description: values.description.trim() || null,
          opening_hours: values.opening_hours.trim(),
          salon_type: values.salon_type
        });
        await loadDashboard();
        renderSalon();
        notify("Đã lưu thông tin salon.");
      } catch (error) {
        showError(error, event.target);
      } finally {
        if (submit) submit.disabled = false;
      }
    };
  }

  function isServiceActive(service) {
    return service.is_active === undefined || service.is_active === null
      ? true
      : Boolean(service.is_active);
  }

  function serviceForm(item) {
    openModal(item ? "Chỉnh sửa dịch vụ" : "Thêm dịch vụ mới", `
      <label>Tên dịch vụ<input name="name" value="${esc(item?.name || "")}" required maxlength="255"></label>
      <label>Nhóm dịch vụ<input name="category" value="${esc(item?.category || "")}" maxlength="50" placeholder="Ví dụ: cat, nhuom, uon"></label>
      <label>Giá dịch vụ (VNĐ)<input type="number" name="price" min="0" step="1000" value="${esc(item ? Math.round(Number(item.price)) : "")}" required></label>
      <label>Thời lượng (phút)<input type="number" name="duration" min="1" max="1440" value="${esc(item?.duration || "")}" required></label>
      <label>Mô tả<textarea name="description" maxlength="5000">${esc(item?.description || "")}</textarea></label>
    `, async values => {
      const body = {
        name: values.name.trim(),
        category: values.category.trim() || null,
        price: Number(values.price),
        duration: Number(values.duration),
        description: values.description.trim() || null
      };
      if (item) {
        await API.put(`/owner/services/${item.id}`, body);
      } else {
        await API.post("/owner/services", { ...body, salon_id: salonId() });
      }
      await loadDashboard();
      renderSalon();
      notify(item ? "Đã cập nhật dịch vụ." : "Đã thêm dịch vụ.");
    });
  }

  // ---------- Trang: Mẫu tóc (MY14 - MY15) ----------
  async function renderModels() {
    const result = await API.get("/owner/hair-models");
    state.hairModels = result.hair_models || [];

    $("content").innerHTML = `
      <div class="card">
        <div class="toolbar"><h2 style="margin:0;font-size:17px;">Tin tuyển mẫu tóc</h2>${button("addModel", "", "+ Đăng tin", "btn-yellow")}</div>
        <p style="font-size:12.5px;color:var(--muted);margin:0 0 10px;">Tin mới đăng ở trạng thái chờ duyệt và chỉ hiển thị công khai sau khi được Admin phê duyệt.</p>
        ${table(
          ["Tin tuyển", "Số suất", "Hạn đăng ký", "Trạng thái", "Hồ sơ", "Thao tác"],
          state.hairModels.map(m => [
            `<strong>${esc(m.title)}</strong>`,
            esc(m.slots ?? "—"),
            esc(m.deadline ? String(m.deadline).slice(0, 10) : "—"),
            ({
              open: `<span class="badge active">Đang tuyển</span>`,
              active: `<span class="badge active">Đang tuyển</span>`,
              pending: `<span class="badge pending">Chờ Admin duyệt</span>`,
              rejected: `<span class="badge cancelled">Bị từ chối</span>`,
              closed: `<span class="badge cancelled">Đã đóng</span>`
            }[m.status] || `<span class="badge pending">Chưa xác định</span>`),
            esc(m.applications_count ?? 0),
            button("viewApplications", m.id, "Xem hồ sơ")
          ])
        )}
      </div>
      <div class="card" id="applications-card">
        <h2 style="margin:0 0 12px;font-size:17px;">Hồ sơ ứng tuyển</h2>
        <div class="empty">Chọn "Xem hồ sơ" ở một tin tuyển để xem danh sách ứng viên.</div>
      </div>`;

    if (state.applications) await loadApplications(state.applications);
  }

  async function loadApplications(modelId) {
    state.applications = modelId;
    const card = $("applications-card");
    if (!card) return;
    const result = await API.get(`/owner/hair-models/${modelId}/applications`);
    const list = result.applications || [];
    state.applicationsData = result;

    card.innerHTML = `
      <h2 style="margin:0 0 12px;font-size:17px;">Hồ sơ ứng tuyển · ${esc(result.hair_model.title)}</h2>
      ${table(
        ["Mã đơn", "Ứng viên", "Liên hệ", "Ngày nộp", "Trạng thái", "Xử lý"],
        list.map(a => [
          "#" + esc(a.id),
          esc(a.user?.full_name || "—"),
          `${esc(a.user?.email || "")}<div style="font-size:12px;color:var(--muted);">${esc(a.user?.phone || "")}</div>`,
          esc(String(a.created_at || "").slice(0, 10)),
          `<span class="badge ${a.status === "approved" ? "active" : a.status === "rejected" ? "cancelled" : "pending"}">${esc(APPLICATION_LABELS[a.status] || a.status)}</span>`,
          a.status === "pending"
            ? button("approveApplication", a.id, "Duyệt", "btn-primary") + " " + button("rejectApplication", a.id, "Từ chối", "btn-danger")
            : a.status === "approved"
              ? (a.booking_id
                  ? `Đã tạo lịch #${esc(a.booking_id)}`
                  : button("bookApplication", a.id, "Tạo lịch hẹn", "btn-yellow"))
              : "Đã xử lý"
        ])
      )}`;
  }

  function modelForm() {
    const nextWeek = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    openModal("Đăng tin tuyển mẫu", `
      <label>Tiêu đề<input name="title" required minlength="5" maxlength="150"></label>
      <label>Mô tả / yêu cầu<textarea name="description" maxlength="5000"></textarea></label>
      <label>Số suất<input name="slots" type="number" min="1" max="100" value="2" required></label>
      <label>Hạn đăng ký<input name="deadline" type="date" value="${nextWeek}" required></label>
    `, async values => {
      await API.post("/owner/hair-models", {
        salon_id: salonId(),
        title: values.title.trim(),
        description: values.description.trim() || null,
        slots: Number(values.slots),
        deadline: values.deadline
      });
      await renderModels();
      notify("Đã đăng tin. Tin đang chờ Admin duyệt.");
    });
  }

  // MY16: Tạo lịch hẹn cho ứng viên đã duyệt
  function applicationBookingForm(application) {
    const salon = state.salon;
    const stylists = salon.stylists || [];
    const services = (salon.services || []).filter(isServiceActive);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    if (!stylists.length || !services.length) {
      notify("Salon cần có ít nhất 1 stylist và 1 dịch vụ đang cung cấp.");
      return;
    }

    openModal("Tạo lịch hẹn cho " + (application.user?.full_name || "ứng viên"), `
      <label>Stylist
        <select name="stylist_id" required>
          ${stylists.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}
        </select>
      </label>
      <label>Ngày hẹn<input type="date" name="booking_date" min="${tomorrow}" value="${tomorrow}" required></label>
      <label>Giờ bắt đầu
        <select name="start_time" required></select>
      </label>
      <div style="font-size:13px;font-weight:600;margin:6px 0;">Dịch vụ</div>
      ${services.map(sv => `
        <label style="display:flex;gap:8px;align-items:center;font-weight:400;">
          <input type="checkbox" name="service_ids" value="${esc(sv.id)}" style="width:auto;">
          ${esc(sv.name)} · ${money(sv.price)} · ${esc(sv.duration)} phút
        </label>`).join("")}
      <label>Ghi chú<textarea name="note" maxlength="500"></textarea></label>
      <p style="font-size:12px;color:var(--muted);margin:6px 0 0;">Lịch được tạo ở trạng thái chờ xác nhận. Ứng viên cần chọn cách thanh toán trong thời gian giữ chỗ.</p>
    `, async (values, formData) => {
      const serviceIds = formData.getAll("service_ids").map(Number);
      if (!serviceIds.length) throw new Error("Vui lòng chọn ít nhất một dịch vụ.");
      if (!values.start_time) throw new Error("Stylist nghỉ hoặc không có khung giờ vào ngày đã chọn.");
      await API.post(`/owner/applications/${application.id}/booking`, {
        stylist_id: Number(values.stylist_id),
        service_ids: serviceIds,
        booking_date: values.booking_date,
        start_time: values.start_time,
        note: values.note.trim() || null
      });
      await loadApplications(state.applications);
      notify("Đã tạo lịch hẹn cho ứng viên.");
    });

    // Cập nhật danh sách giờ theo stylist và ngày đã chọn
    const form = $("modal-form");
    const refreshTimes = () => {
      const stylist = stylists.find(s => String(s.id) === form.elements.stylist_id.value);
      const hours = stylist ? hoursForDate(stylist, form.elements.booking_date.value) : [];
      form.elements.start_time.innerHTML = hours.length
        ? hours.map(h => `<option value="${h}">${h}</option>`).join("")
        : `<option value="">Stylist nghỉ ngày này</option>`;
    };
    form.elements.stylist_id.onchange = refreshTimes;
    form.elements.booking_date.onchange = refreshTimes;
    refreshTimes();
  }

  // NG34 - Real voucher management.
  let ownerVouchers = [];
  async function renderVouchers() {
    const token = renderToken;
    const result = await API.get(`/owner/vouchers?salon_id=${encodeURIComponent(salonId())}`);
    if (state.tab !== "vouchers" || token !== renderToken) return;
    ownerVouchers = result.vouchers || [];
    $("content").innerHTML = `<div class="card">
      <div class="toolbar"><h2 style="margin:0;font-size:17px;">Danh sách Voucher</h2>
        ${button("addVoucher", "", "+ Tạo Voucher", "btn-yellow")}</div>
      ${table(["Mã / Tên", "Giảm giá", "Giảm tối đa", "Đơn tối thiểu", "Lượt dùng", "Hiệu lực (giờ VN)", "Trạng thái", "Thao tác"], ownerVouchers.map(v => [
        `<span class="voucher-tag">${esc(v.code)}</span><br>${esc(v.name)}`,
        v.discount_type === "percent" ? `${esc(Number(v.discount_value))}%` : money(v.discount_value),
        v.max_discount == null ? "—" : money(v.max_discount), money(v.min_order_value),
        `${esc(v.used_count)} / ${esc(v.usage_limit ?? "Không giới hạn")}`,
        `${esc(v.starts_local.replace("T", " "))}<br>→ ${esc(v.expires_local.replace("T", " "))}`,
        esc(v.status !== "active" ? "Tạm ngưng" : new Date(v.expires_at) <= new Date() ? "Hết hạn" : new Date(v.starts_at) > new Date() ? "Chưa bắt đầu" : v.usage_limit != null && v.used_count >= v.usage_limit ? "Hết lượt" : "Hoạt động"),
        button("editVoucher", v.id, "Sửa") + " " + button("toggleVoucher", v.id, v.status === "active" ? "Tạm ngưng" : "Kích hoạt")
      ]))}</div>`;
  }

  function voucherLocalTime(date) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {timeZone:"Asia/Ho_Chi_Minh", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).formatToParts(date).map(p => [p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  }

  function voucherForm(item) {
    const v = item || {code:"", name:"", discount_type:"percent", discount_value:10, min_order_value:0, usage_limit:50, status:"active", starts_local:voucherLocalTime(new Date()), expires_local:voucherLocalTime(new Date(Date.now()+30*86400000))};
    openModal(item ? "Chỉnh sửa Voucher" : "Tạo Voucher mới", `
      <label>Mã voucher<input name="code" required maxlength="30" value="${esc(v.code)}"></label>
      <label>Tên chương trình<input name="name" required maxlength="255" value="${esc(v.name)}"></label>
      <label>Loại giảm giá<select name="discount_type"><option value="percent" ${v.discount_type === "percent" ? "selected" : ""}>Phần trăm (%)</option><option value="fixed" ${v.discount_type === "fixed" ? "selected" : ""}>Số tiền (VNĐ)</option></select></label>
      <label>Giá trị giảm<input name="discount_value" required type="number" min="0.01" step="0.01" value="${esc(v.discount_value)}"></label>
      <label>Giảm tối đa (VNĐ, chỉ áp dụng cho %)<input name="max_discount" type="number" min="0.01" step="0.01" value="${esc(v.max_discount ?? "")}"></label>
      <label>Đơn tối thiểu (VNĐ)<input name="min_order_value" required type="number" min="0" step="0.01" value="${esc(v.min_order_value)}"></label>
      <label>Giới hạn lượt (để trống nếu không giới hạn)<input name="usage_limit" type="number" min="1" step="1" value="${esc(v.usage_limit ?? "")}"></label>
      <label>Bắt đầu (giờ VN)<input name="starts_at" type="datetime-local" required value="${esc(v.starts_local)}"></label>
      <label>Kết thúc (giờ VN)<input name="expires_at" type="datetime-local" required value="${esc(v.expires_local)}"></label>
      <label>Trạng thái<select name="status"><option value="active" ${v.status === "active" ? "selected" : ""}>Hoạt động</option><option value="inactive" ${v.status === "inactive" ? "selected" : ""}>Tạm ngưng</option></select></label>
      ${item ? `<p>Đã sử dụng: ${esc(v.used_count)} lượt (hệ thống tự quản lý).</p>` : ""}
    `, async values => {
      const body = {...values, code:values.code.trim().toUpperCase(), max_discount:values.max_discount || null, usage_limit:values.usage_limit || null};
      if (item) await API.put(`/owner/vouchers/${item.id}`, body);
      else await API.post("/owner/vouchers", {...body, salon_id:salonId()});
      notify("Đã lưu voucher.");
      await render();
    });
  }

  // ---------- Điều hướng ----------
  const pages = {
    overview: ["Tổng quan", renderOverview, true],
    appointments: ["Lịch hẹn", renderAppointments, false],
    revenue: ["Doanh thu", renderRevenue, true],
    stylists: ["Stylist & Khung giờ", renderStylists, false],
    salon: ["Salon & Dịch vụ", renderSalon, false],
    vouchers: ["Quản lý Voucher", renderVouchers, false],
    models: ["Mẫu tóc", renderModels, false]
  };

  async function render() {
    const token = ++renderToken;
    const page = pages[state.tab] || pages.overview;
    $("page-title").textContent = page[0] + (state.salon ? " · " + state.salon.name : "");
    if (!state.salon) {
      $("content").innerHTML = `<div class="card"><div class="empty">Tài khoản này chưa được gán salon nào. Vui lòng liên hệ quản trị viên.</div></div>`;
      return;
    }
    try {
      await page[1]();
    } catch (error) {
      if (token === renderToken) {
        $("content").innerHTML = `<div class="card"><div class="empty">${esc(error.message || "Không tải được dữ liệu.")}</div></div>`;
      }
    }
  }

  async function go(tab) {
    if (!Object.hasOwn(pages, tab)) return;
    state.tab = tab;
    state.page = 1;
    state.revenuePage = 1;
    document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    // Tab Tổng quan và Doanh thu cần số liệu mới nhất
    if (pages[tab][2]) {
      try { await loadDashboard(); } catch (error) { notify(error.message); }
    }
    render();
  }

  document.querySelectorAll("[data-tab]").forEach(b => { b.onclick = () => go(b.dataset.tab); });

  // Chạy một thao tác gọi API, báo lỗi nếu có, rồi làm mới dữ liệu
  async function run(task, successMessage) {
    try {
      await task();
      const text = typeof successMessage === "function" ? successMessage() : successMessage;
      if (text) notify(text);
      await loadDashboard();
      await render();
    } catch (error) {
      notify(error.message || "Có lỗi xảy ra, vui lòng thử lại.");
      await loadDashboard().catch(() => null);
      await render();
    }
  }

  const PRESETS = {
    morning: h => h < "12:00",
    afternoon: h => h >= "12:00" && h < "17:00",
    evening: h => h >= "17:00",
    all: () => true,
    none: () => false
  };

  $("content").addEventListener("click", async event => {
    const goBtn = event.target.closest("[data-go]");
    if (goBtn) { go(goBtn.dataset.go); return; }

    const btn = event.target.closest("button[data-action]");
    if (!btn || btn.disabled) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const salon = state.salon;

    switch (action) {
      case "addVoucher": return voucherForm();
      case "editVoucher": {
        const voucher = ownerVouchers.find(v => String(v.id) === id);
        if (voucher) voucherForm(voucher);
        return;
      }
      case "toggleVoucher": {
        const voucher = ownerVouchers.find(v => String(v.id) === id);
        if (!voucher) return;
        const status = voucher.status === "active" ? "inactive" : "active";
        btn.disabled = true;
        try {
          await API.patch(`/owner/vouchers/${voucher.id}/status`, {status});
          notify("Đã cập nhật trạng thái voucher.");
          await render();
        } catch (error) { showError(error); }
        finally { btn.disabled = false; }
        return;
      }
      // --- Lịch hẹn ---
      case "confirm":
        return run(() => API.patch(`/owner/bookings/${id}/status`, { status: "confirmed" }), "Đã xác nhận lịch hẹn.");
      case "complete":
        return run(() => API.patch(`/owner/bookings/${id}/status`, { status: "completed" }), "Đã hoàn thành lịch hẹn.");
      case "cancel":
        if (!confirm("Hủy lịch hẹn này? Voucher (nếu có) sẽ được hoàn lại 1 lượt.")) return;
        return run(() => API.patch(`/owner/bookings/${id}/status`, { status: "cancelled" }), "Đã hủy lịch hẹn.");
      case "cashComplete":
        if (!confirm("Xác nhận đã thu tiền mặt và khách đã dùng xong dịch vụ?")) return;
        return run(() => API.patch(`/owner/bookings/${id}/cash-paid`, { complete: true }), "Đã thu tiền và hoàn thành lịch.");
      case "bookingPage":
        state.page = Number(id);
        return refreshBookingTable();
      case "revenuePage":
        state.revenuePage = Number(id);
        return renderRevenue();

      // --- Stylist ---
      case "addStylist": return stylistForm();
      case "editStylist": return stylistForm((salon.stylists || []).find(s => String(s.id) === id));
      case "deleteStylist":
        if (!confirm("Xóa stylist này?")) return;
        return run(async () => {
          await API.delete(`/owner/stylists/${id}`);
          delete state.hoursDraft[id];
          delete state.dayDraft[id];
        }, "Đã xóa stylist.");
      case "pickDay": {
        state.dayDraft[id] = btn.dataset.day;
        return renderStylists();
      }
      case "toggleHour": {
        const st = (salon.stylists || []).find(s => String(s.id) === id);
        if (!st) return;
        const week = weeklyOf(st);
        const day = selectedDay(st);
        const hour = btn.dataset.hour;
        week[day] = week[day].includes(hour) ? week[day].filter(h => h !== hour) : [...week[day], hour].sort();
        return renderStylists();
      }
      case "presetHours": {
        const st = (salon.stylists || []).find(s => String(s.id) === id);
        if (!st) return;
        weeklyOf(st)[selectedDay(st)] = HOURS.filter(PRESETS[btn.dataset.preset]);
        return renderStylists();
      }
      case "copyDay": {
        const st = (salon.stylists || []).find(s => String(s.id) === id);
        if (!st) return;
        const week = weeklyOf(st);
        const hours = [...week[selectedDay(st)]];
        DAYS.forEach(([key]) => { week[key] = [...hours]; });
        notify("Đã áp dụng giờ này cho cả tuần. Nhớ bấm \"Lưu lịch làm việc\".");
        return renderStylists();
      }
      case "saveHours": {
        const st = (salon.stylists || []).find(s => String(s.id) === id);
        if (!st) return;
        const week = weeklyOf(st);
        if (!DAYS.some(([key]) => week[key].length) &&
            !confirm("Cả tuần đều nghỉ nghĩa là khách không đặt được stylist này. Vẫn lưu?")) return;
        let message = "Đã lưu lịch làm việc.";
        return run(async () => {
          const result = await API.patch(`/owner/stylists/${id}/schedule`, { weekly_hours: week });
          delete state.hoursDraft[id];
          delete state.dayDraft[id];
          if (result && result.affected_bookings > 0) {
            message = `Đã lưu. Có ${result.affected_bookings} lịch sắp tới nằm ngoài lịch làm việc mới, hãy kiểm tra ở tab Lịch hẹn.`;
          }
        }, () => message);
      }

      // --- Dịch vụ ---
      case "addService": return serviceForm();
      case "editService": return serviceForm((salon.services || []).find(s => String(s.id) === id));
      case "toggleService": {
        const sv = (salon.services || []).find(x => String(x.id) === id);
        if (!sv) return;
        const next = !isServiceActive(sv);
        if (!next && !confirm("Ngừng cung cấp dịch vụ này? Khách sẽ không đặt mới được, lịch đã đặt vẫn giữ nguyên.")) return;
        return run(() => API.patch(`/owner/services/${id}/availability`, { is_active: next }),
          next ? "Đã mở lại dịch vụ." : "Đã ngừng cung cấp dịch vụ.");
      }
      case "deleteService":
        if (!confirm("Xóa dịch vụ này?")) return;
        return run(() => API.delete(`/owner/services/${id}`), "Đã xóa dịch vụ.");

      // --- Mẫu tóc ---
      case "addModel": return modelForm();
      case "viewApplications":
        try { await loadApplications(id); } catch (error) { notify(error.message); }
        return;
      case "bookApplication": {
        const app = (state.applicationsData?.applications || []).find(a => String(a.id) === id);
        if (app) applicationBookingForm(app);
        return;
      }
      case "approveApplication":
      case "rejectApplication": {
        const status = action === "approveApplication" ? "approved" : "rejected";
        try {
          await API.patch(`/owner/applications/${id}/status`, { status });
          notify(status === "approved" ? "Đã duyệt hồ sơ." : "Đã từ chối hồ sơ.");
          await loadApplications(state.applications);
        } catch (error) {
          notify(error.message);
        }
        return;
      }
    }
  });

  // ---------- Khởi động ----------
  $("demo-owner-login").onclick = () => location.replace(location.hostname === "philipng09.github.io" ? "/salon-booking-project/auth.html" : "/auth.html");

  $("logout").onclick = async () => {
    if (!confirm("Bạn muốn đăng xuất?")) return;
    try { await API.post("/logout", {}); } catch (error) { /* vẫn chuyển về trang đăng nhập */ }
    localStorage.removeItem("currentUser");
    sessionStorage.removeItem("salonbook_auth_return");
    location.replace(location.hostname === "philipng09.github.io" ? "/salon-booking-project/auth.html" : "/auth.html");
  };

  ["sidebar-logo-link", "header-logo-link"].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener("click", e => { e.preventDefault(); location.href = "/index.html"; });
  });

  $("strip-today").textContent = new Date().toLocaleDateString("vi-VN", {
    weekday: "short", day: "2-digit", month: "2-digit", year: "numeric"
  });

  try {
    const me = await API.get("/auth/me");
    if (!me || !me.authenticated || !me.user) { location.replace(location.hostname === "philipng09.github.io" ? "/salon-booking-project/auth.html" : "/auth.html"); return; }
    if (me.user.role !== "salon_owner" || me.user.status !== "active") { location.replace("/index.html"); return; }
    state.user = me.user;
    await loadDashboard();
  } catch (error) {
    document.body.textContent = "Không thể tải phiên đăng nhập hoặc dữ liệu salon. Vui lòng tải lại trang.";
    return;
  }

  localStorage.removeItem("currentUser");

  $("owner-name").textContent = state.user.full_name || "Chủ Salon";
  $("owner-avatar-badge").textContent = String(state.user.full_name || "C").trim().charAt(0).toUpperCase();
  $("auth-wall").hidden = true;
  $("app-shell").hidden = false;

  render();
})();
