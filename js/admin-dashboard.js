"use strict";

(async () => {

    const $ = id => document.getElementById(id);

    // ==========================================
    // 1. XÁC THỰC SESSION ADMIN QUA LARAVEL (HN15)
    // ==========================================

    let session = null;

    try {
        const meRes = await API.get("/auth/me");
        session = meRes && meRes.user ? meRes.user : meRes;
    } catch (err) {
        if (err && err.status === 401) {
            API.redirectToLogin();
            return;
        }
    }

    if (!session || !session.id) {
        API.redirectToLogin();
        return;
    }

    if (session.role !== "admin" || session.status === "locked") {
        alert("Bạn không có quyền truy cập trang quản trị!");
        window.location.replace("./index.html");
        return;
    }

    // Hiện giao diện quản trị sau khi xác thực thành công
    if ($("loadingMessage")) $("loadingMessage").hidden = true;
    document.querySelectorAll(".app-header, main, .site-footer")
        .forEach(el => { el.style.visibility = "visible"; });

    const today = () => new Date().toISOString().slice(0, 10);
    const salonCode = id => "S" + String(id).padStart(3, "0");

    // ==========================================
    // 2. DỮ LIỆU THẬT TỪ MYSQL (qua 13 API /admin/*)
    // ==========================================

    let data = {
        users: [],
        salons: [],
        blogs: [],
        reviews: [],
        hairModels: [],
        dashboard: {}
    };

    let realBookingRows = [];
let realPaymentRows = [];
const bkFilter = { salon: "", date: "", status: "" };
const payFilter = { method: "", status: "" };

    function mapUser(u) {
        return {
            rawId: u.id,
            userId: "U" + String(u.id).padStart(3, "0"),
            name: u.full_name || u.name || "—",
            email: u.email || "",
            phone: u.phone || "",
            role: u.role || "customer",
            status: u.status || "active"
        };
    }

    function mapSalon(s) {
        return {
            rawId: s.id,
            salonId: salonCode(s.id),
            name: s.name || "—",
            district: s.district || "",
            type: s.salon_type || s.type || "unisex",
            address: s.address || "",
            ownerId: s.owner_id ? "U" + String(s.owner_id).padStart(3, "0") : null,
            ownerName: s.owner?.full_name || "Chưa cập nhật",
            status: s.status || "active"
        };
    }

    function mapBlog(b) {
        return {
            rawId: b.id,
            blogId: "B" + String(b.id).padStart(3, "0"),
            title: b.title || "—",
            category: b.category || "Tin tức",
            authorId: b.author_id ? "U" + String(b.author_id).padStart(3, "0") : null,
            authorName: b.author?.full_name || "Administrator",
            content: b.content || "",
            status: b.status || "published",
            createdAt: String(b.created_at || "").slice(0, 10)
        };
    }

    function mapReview(r) {
        return {
            rawId: r.id,
            reviewId: "R" + String(r.id).padStart(3, "0"),
            salonId: salonCode(r.salon_id),
            salonRawId: r.salon_id,
            salonName: r.salon?.name || `Salon #${r.salon_id}`,
            userName: r.user?.full_name || "Khách hàng",
            rating: Number(r.rating) || 5,
            content: r.comment || "",
            createdAt: String(r.created_at || "").slice(0, 10),
            status: "visible"
        };
    }

    function mapHairModel(hm) {
        return {
            rawId: hm.id,
            hairModelId: "HM" + String(hm.id).padStart(3, "0"),
            title: hm.title || "—",
            salonName: hm.salon?.name || `Salon #${hm.salon_id}`,
            slots: hm.slots ?? 0,
            deadline: String(hm.deadline || "").slice(0, 10),
            status: hm.status || "active"
        };
    }

    // NG33 - Net revenue calculation.
    function buildBookingRows(bookings, payments) {
        const payByBooking = new Map();

        payments.forEach(p => {
            const key = Number(p.booking_id);
            const list = payByBooking.get(key) || [];
            list.push(p);
            payByBooking.set(key, list);
        });

        return bookings.map(b => {
            const list = payByBooking.get(Number(b.id)) || [];
            const paid = list.filter(p => p.status === "paid");

            const pay = [...(paid.length ? paid : list)]
                .sort((a, b) => Number(b.id) - Number(a.id))[0];

            const method = pay
                ? (pay.method === "vnpay"
                    || pay.payment_method === "vnpay"
                    ? "vnpay" : "cash")
                : "cash";

            const paymentStatus = pay ? (pay.status || "") : "";

            const grossAmount = paid.reduce(
                (total, p) => total + Number(p.amount || 0),
                0
            );

            const refundedAmount = paid.reduce(
                (total, p) => total + (
                    p.refund?.status === "succeeded"
                        ? Number(p.refund.amount || 0)
                        : 0
                ),
                0
            );

            const netAmount = grossAmount - refundedAmount;

            return {
                id: "BK-" + String(b.id).padStart(3, "0"),
                rawId: b.id,
                salonId: Number(b.salon_id),
                salonName: b.salon?.name || `Salon #${b.salon_id}`,
                date: String(b.booking_date || "").slice(0, 10),
                status: b.status || "pending",
                method,
                paymentStatus,
                refundStatus: pay?.refund?.status || "",
                counted: paid.length > 0,
                customer: b.user?.full_name || "-",
                service: b.customer_note || `Booking #${b.id}`,
                grossAmount,
                refundedAmount,
                netAmount,
                amount: paid.length
                    ? netAmount
                    : Number(b.total_price || 0)
            };
        });
    }

    // NG33 - Load all financial data pages.
    async function loadAllPages(path) {
        const first = await API.get(path, { page: 1 });

        if (Array.isArray(first)) return first;

        if (!Array.isArray(first?.data)) {
            throw new Error("Invalid paginated response.");
        }

        const items = [...first.data];
        const lastPage = Number(first.last_page || 1);

        if (!Number.isInteger(lastPage) || lastPage < 1) {
            throw new Error("Invalid pagination metadata.");
        }

        for (let page = 2; page <= lastPage; page++) {
            const response = await API.get(path, { page });

            if (!Array.isArray(response?.data)) {
                throw new Error("Invalid page response.");
            }

            items.push(...response.data);
        }

        return [...new Map(
            items.map(item => [String(item.id), item])
        ).values()];
    }

    async function loadAllData() {
        const [
            dashRes,
            usersRes,
            salonsRes,
            bookingsRes,
            paymentsRes,
            hairModelsRes,
            blogsRes,
            reviewsRes
        ] = await Promise.all([
            API.get("/admin/dashboard"),
            API.get("/admin/users"),
            API.get("/admin/salons"),
            loadAllPages("/admin/bookings"),
            loadAllPages("/admin/payments"),
            API.get("/admin/hair-models"),
            API.get("/admin/blogs"),
            API.get("/admin/reviews")
        ]);

        data.dashboard = dashRes || {};
        data.users = API.items(usersRes).map(mapUser);
        data.salons = API.items(salonsRes).map(mapSalon);
        data.blogs = API.items(blogsRes).map(mapBlog);
        data.reviews = API.items(reviewsRes).map(mapReview);
        data.hairModels = API.items(hairModelsRes).map(mapHairModel);

       realBookingRows = buildBookingRows(
            API.items(bookingsRes),
            API.items(paymentsRes)
        );

        realPaymentRows = API.items(paymentsRes).map(p => ({
            id: "PAY-" + String(p.id).padStart(3, "0"),
            bookingId: "BK-" + String(p.booking_id).padStart(3, "0"),
            customer: p.booking?.user?.full_name || "—",
            salonName: p.booking?.salon?.name || "—",
            method: (p.method === "vnpay" || p.payment_method === "vnpay") ? "vnpay" : "cash",
            txRef: p.transaction_ref || p.order_code || "—",
            amount: Number(p.amount || 0),
            refundStatus: p.refund?.status || "",
            refundedAmount: p.refund?.status === "succeeded"
                ? Number(p.refund.amount || 0)
                : 0,
            status: p.status || "pending",
            paidAt: p.paid_at ? String(p.paid_at).replace("T", " ").slice(0, 16) : "Chưa thanh toán"
        }));

        data.salons.forEach(salon => {
            labels[salon.salonId] = salon.name;
        });
    }

    const self = user =>
        (
            Boolean(session.email) &&
            String(user.email || "").toLowerCase() === String(session.email).toLowerCase()
        ) ||
        (
            session.id != null &&
            String(user.rawId) === String(session.id)
        );

    const esc = value =>
        String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[character]
        );

    // ==========================================
    // 4. KHAI BÁO TÊN VAI TRÒ & TRẠNG THÁI
    // ==========================================

    const labels = {
        active: "Đang hoạt động",
        pending: "Chờ duyệt",
        locked: "Đã khóa",
        closed: "Đã đóng",

        customer: "Khách hàng",
        salon_owner: "Chủ salon",
        admin: "Quản trị viên",

        male: "Salon Nam / Barbershop",
        female: "Salon Nữ",
        unisex: "Salon Unisex",

        published: "Đã xuất bản",
        draft: "Bản nháp",

        visible: "Đang hiển thị",
        hidden: "Đã ẩn"
    };

    ["1", "2", "3", "4", "5"].forEach(star => {
        labels[star] = star + " ★";
    });

    const names = {
        overview: [
            "Tổng quan hệ thống",
            "Theo dõi và quản lý hoạt động trên nền tảng SalonBook."
        ],
        users: [
            "Quản lý tài khoản",
            "Quản lý vai trò và trạng thái người dùng."
        ],
        salons: [
            "Quản lý Salon",
            "Theo dõi, phê duyệt và quản lý salon đối tác."
        ],
        blogs: [
            "Quản lý Blog",
            "Kiểm duyệt và quản lý nội dung bài viết trên hệ thống."
        ],
        reviews: [
            "Kiểm duyệt đánh giá",
            "Xem nội dung đánh giá và xóa những đánh giá vi phạm."
        ],
        revenue: [
            "Doanh thu",
            "Lọc theo ngày, tháng, năm và từng salon · VNPAY & Tiền mặt chỉ tính khi paid."
        ]
    };

    const ids = {
        users: "userId",
        salons: "salonId",
        blogs: "blogId",
        reviews: "reviewId"
    };

    let tab = "overview";
    let editing = null;
    let timer;

    const filters = {};

    // ==========================================
    // 5. THÔNG BÁO
    // ==========================================

    function notify(message) {
        $("toast").textContent = message;
        $("toast").classList.add("show");
        clearTimeout(timer);
        timer = setTimeout(() => {
            $("toast").classList.remove("show");
        }, 3000);
    }

    // ==========================================
    // 6. COMPONENT GIAO DIỆN DÙNG CHUNG
    // ==========================================

    function status(value) {
        return `
            <span class="status ${esc(value)}">
                ${esc(labels[value] || value)}
            </span>
        `;
    }

    function btn(action, id, text, style = "outline") {
        return `
            <button
                type="button"
                class="${style}"
                data-action="${esc(action)}"
                data-id="${esc(id)}"
            >
                ${esc(text)}
            </button>
        `;
    }

    function opts(array, current = "") {
        return array.map(value => `
            <option
                value="${esc(value)}"
                ${value === current ? "selected" : ""}
            >
                ${esc(labels[value] || value)}
            </option>
        `).join("");
    }

    function select(field, values, placeholder) {
        return `
            <select
                data-filter="${field}"
                aria-label="${esc(placeholder)}"
            >
                <option value="">
                    ${esc(placeholder)}
                </option>
                ${opts(values, filters[tab]?.[field])}
            </select>
        `;
    }

    function toolbar(extra = "") {
        return `
            <div class="toolbar">
                <input
                    data-filter="q"
                    type="search"
                    aria-label="Tìm kiếm"
                    placeholder="Tìm kiếm..."
                    value="${esc(filters[tab]?.q || "")}"
                >
                ${extra}
            </div>
        `;
    }

    function table(headers, rows) {
        return `
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            ${headers.map(header => `
                                <th scope="col">${esc(header)}</th>
                            `).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.length
                            ? rows.map(row => `
                                <tr>
                                    ${row.map(cell => `<td>${cell}</td>`).join("")}
                                </tr>
                            `).join("")
                            : `
                                <tr>
                                    <td colspan="${headers.length}" class="empty">
                                        Không tìm thấy dữ liệu phù hợp.
                                    </td>
                                </tr>
                            `
                        }
                    </tbody>
                </table>
            </div>
        `;
    }

    // ==========================================
    // 7. TÌM KIẾM VÀ LỌC DỮ LIỆU
    // ==========================================

    function matching() {
        const currentFilters = filters[tab] || {};
        return data[tab].filter(item =>
            Object.entries(currentFilters).every(([key, value]) => {
                if (!value) return true;
                if (key === "q") {
                    return Object.values(item)
                        .join(" ")
                        .toLocaleLowerCase("vi")
                        .includes(value.toLocaleLowerCase("vi"));
                }
                return String(item[key]) === value;
            })
        );
    }

    // ==========================================
    // 8. RENDER DANH SÁCH TÀI KHOẢN (HN03, HN04)
    // ==========================================

    function renderUsers(list) {
        const headers = ["Mã", "Tài khoản", "Vai trò", "Trạng thái", "Thao tác"];
        const rows = list.map(user => [
            esc(user.userId),
            `<b>${esc(user.name)}</b><small>${esc(user.email)}</small>`,
            esc(labels[user.role] || user.role),
            status(user.status),
            self(user)
                ? "Tài khoản hiện tại"
                : `
                    <div class="actions">
                        ${btn(
                            "toggleUser",
                            user.userId,
                            user.status === "locked" ? "Mở khóa" : "Khóa",
                            user.status === "locked" ? "outline" : "danger"
                        )}
                    </div>
                `
        ]);
        return table(headers, rows);
    }
    function renderHairModels() {
        const headers = ["Mã tin", "Tiêu đề tuyển mẫu", "Salon đăng", "Số lượng / Hạn", "Trạng thái", "Kiểm duyệt"];
        const rows = data.hairModels.map(hm => [
            esc(hm.hairModelId),
            `<b>${esc(hm.title)}</b>`,
            esc(hm.salonName),
            `${esc(hm.slots)} mẫu · Hạn ${formatDate(hm.deadline)}`,
            status(hm.status),
            `
                <div class="actions">
                    ${btn(
                        "toggleHairModel",
                        hm.hairModelId,
                        hm.status === "active" ? "Đóng tin" : "Mở lại tin",
                        hm.status === "active" ? "danger" : "primary"
                    )}
                </div>
            `
        ]);
        return table(headers, rows);
    }

    // ==========================================
    // 9. RENDER DANH SÁCH SALON (HN05, HN06)
    // ==========================================

    function renderSalons(list) {
        const headers = ["Mã", "Salon", "Khu vực", "Loại hình", "Trạng thái", "Thao tác"];
        const rows = list.map(salon => [
            esc(salon.salonId),
            `<b>${esc(salon.name)}</b><small>${esc(salon.address)}</small>`,
            esc(salon.district),
            esc(labels[salon.type] || salon.type),
            status(salon.status),
            `
                <div class="actions">
                    ${btn("viewSalon", salon.salonId, "Chi tiết")}
                    ${btn(
                        "toggleSalon",
                        salon.salonId,
                        salon.status === "pending"
                            ? "Phê duyệt"
                            : salon.status === "locked"
                                ? "Mở khóa"
                                : "Khóa",
                        salon.status === "active" ? "danger" : "primary"
                    )}
                </div>
            `
        ]);
        return table(headers, rows);
    }

    // ==========================================
    // 10. RENDER DANH SÁCH BLOG (HN12)
    // ==========================================

    function renderBlogs(list) {
        const headers = ["Mã", "Bài viết", "Tác giả", "Ngày tạo", "Trạng thái", "Thao tác"];
        const rows = list.map(blog => [
            esc(blog.blogId),
            `<b>${esc(blog.title)}</b>`,
            esc(blog.authorName),
            esc(blog.createdAt),
            status(blog.status),
            `
                <div class="actions">
                    ${btn("viewBlog", blog.blogId, "Xem")}
                    ${btn("deleteBlog", blog.blogId, "Xóa", "danger")}
                </div>
            `
        ]);
        return table(headers, rows);
    }

    // ==========================================
    // 11. RENDER DANH SÁCH ĐÁNH GIÁ (HN13)
    // ==========================================

    const stars = rating =>
        "★".repeat(Math.max(0, Math.min(5, Number(rating) || 0))) +
        "☆".repeat(5 - Math.max(0, Math.min(5, Number(rating) || 0)));

    function renderReviews(list) {
        const headers = ["Khách hàng / Salon", "Đánh giá", "Nội dung", "Ngày tạo", "Thao tác"];
        const rows = list.map(review => [
            `<b>${esc(review.userName)}</b><small>${esc(review.salonName)}</small>`,
            `
                <span class="stars ${review.rating <= 2 ? "low" : ""}"
                      aria-label="${esc(review.rating)} trên 5 sao">
                    ${stars(review.rating)}
                </span>
                <small>${esc(review.rating)}/5</small>
            `,
            `${esc(review.content)}`,
            `${esc(review.createdAt)}`,
            `
                <div class="actions">
                    ${btn("viewReview", review.reviewId, "Xem")}
                    ${btn("deleteReview", review.reviewId, "Xóa vi phạm", "danger")}
                </div>
            `
        ]);
        return table(headers, rows);
    }

    // ==========================================
    // 12. RENDER BẢNG THEO TAB
    // ==========================================

    function renderRows() {
        const list = matching();
        let html = "";

        switch (tab) {
            case "users":
                html = renderUsers(list);
                break;
            case "salons":
                html = renderSalons(list);
                break;
            case "blogs":
                html = renderBlogs(list);
                break;
            case "reviews":
                html = renderReviews(list);
                break;
        }

        $("rows").innerHTML = html;
        $("count").textContent = `${list.length} / ${data[tab].length} kết quả`;
    }

    // ==========================================
    // 13. DỮ LIỆU LỊCH HẸN & DOANH THU TOÀN SÀN (THẬT TỪ MYSQL)
    // ==========================================

    const pad = value => String(value).padStart(2, "0");
    const money = value => Number(value || 0).toLocaleString("vi-VN") + " ₫";

    function shortMoney(value) {
        const number = Number(value || 0);
        if (number >= 1000000) {
            return (number / 1000000)
                .toFixed(number % 1000000 === 0 ? 0 : 1)
                .replace(".", ",") + "tr";
        }
        if (number >= 1000) return Math.round(number / 1000) + "k";
        return String(number);
    }

    function localISO(date = new Date()) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function daysAgoISO(days) {
        const date = new Date();
        date.setDate(date.getDate() - days);
        return localISO(date);
    }

    function salonName(salonId) {
        const numeric = String(salonId).replace(/^S0*/, "");
        return (
            data.salons.find(s => String(s.rawId) === numeric)?.name ||
            `Salon #${numeric}`
        );
    }

    function getRows() {
        return { rows: realBookingRows, usingSample: false };
    }

    const sumOf = list => list.reduce((total, row) => total + row.amount, 0);

    const formatDate = value => {
        const [year, month, day] = String(value).split("-");
        return day ? `${day}/${month}/${year}` : "—";
    };

    function bookingBadge(value) {
        const text = {
            completed: "Hoàn thành",
            confirmed: "Đã xác nhận",
            pending: "Chờ xác nhận",
            cancelled: "Đã hủy"
        }[value] || value;
        return `<span class="bk-badge bk-${esc(value)}">${esc(text)}</span>`;
    }

    function barChart(items, format, options = {}) {
        const max = Math.max(1, ...items.map(item => item.value));
        const dense = items.length > 14;

        const cols = items.map(item => {
            const percent = item.value > 0
                ? Math.max(8, Math.round(item.value / max * 100))
                : 3;
            const showValue = item.value > 0 && (!dense || item.value === max);
            const inner = `
                <span class="bar-val">${showValue ? esc(format(item.value)) : ""}</span>
                <div class="bar-fill ${options.gold ? "gold" : ""} ${item.current ? "current" : ""}"
                     style="height: ${percent}%"></div>
            `;
            const tip = `${item.title}: ${format(item.value)}`;

            return item.drill
                ? `
                    <button type="button"
                            class="bar-col drill"
                            data-drill="${esc(item.drill)}"
                            title="${esc(tip)} · bấm để xem chi tiết">
                        ${inner}
                    </button>
                `
                : `<div class="bar-col" title="${esc(tip)}">${inner}</div>`;
        }).join("");

        const axis = items.map(item =>
            `<span title="${esc(item.title)}">${esc(item.axis ?? item.label)}</span>`
        ).join("");

        return `
            <div class="bar-chart ${options.tall ? "tall" : ""}">${cols}</div>
            <div class="bar-axis">${axis}</div>
        `;
    }

    // ==========================================
    // 14a. TỔNG QUAN HỆ THỐNG (HN02)
    // ==========================================

    let ovMode = "day";

    function overviewSeries(rows, mode) {
        const make = (label, title, list) => ({
            label,
            title,
            count: list.filter(row => row.status !== "cancelled").length,
            value: sumOf(list.filter(row => row.counted))
        });

        const now = new Date();

        if (mode === "weekday") {
            return [
                [1, "T2"], [2, "T3"], [3, "T4"], [4, "T5"],
                [5, "T6"], [6, "T7"], [0, "CN"]
            ].map(([index, label]) => make(
                label,
                label,
                rows.filter(row =>
                    /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
                    new Date(`${row.date}T12:00:00`).getDay() === index
                )
            ));
        }

        if (mode === "month") {
            return Array.from({ length: 12 }, (_, index) => {
                const prefix = `${now.getFullYear()}-${pad(index + 1)}`;
                return make(
                    `T${index + 1}`,
                    `Tháng ${index + 1}/${now.getFullYear()}`,
                    rows.filter(row => row.date.startsWith(prefix))
                );
            });
        }

        if (mode === "year") {
            return [-2, -1, 0].map(offset => {
                const year = String(now.getFullYear() + offset);
                return make(
                    year,
                    `Năm ${year}`,
                    rows.filter(row => row.date.startsWith(year))
                );
            });
        }

        return Array.from({ length: 14 }, (_, index) => {
            const iso = daysAgoISO(13 - index);
            return make(
                `${iso.slice(8)}/${iso.slice(5, 7)}`,
                formatDate(iso),
                rows.filter(row => row.date === iso)
            );
        });
    }

    function overviewModeTabs() {
        return `
            <div class="mode-tabs" data-ov-mode>
                ${[
                    ["day", "Theo ngày"],
                    ["weekday", "Theo thứ"],
                    ["month", "Theo tháng"],
                    ["year", "Theo năm"]
                ].map(([mode, text]) => `
                    <button type="button"
                            class="mode-tab ${ovMode === mode ? "active" : ""}"
                            data-mode="${mode}">
                        ${text}
                    </button>
                `).join("")}
            </div>
        `;
    }

    function renderOverview() {
        const { rows } = getRows();
        const todayISO = localISO();
        const yearPrefix = todayISO.slice(0, 4);
        const live = rows.filter(row => row.status !== "cancelled");

        // Doanh thu thật từ MySQL (chỉ tính payment status = paid)
        const countedRows = rows.filter(row => row.counted);
        const totalRevenue = Number(data.dashboard.total_revenue ?? sumOf(countedRows));
        const vnpayRevenue = sumOf(countedRows.filter(row => row.method === "vnpay"));
        const cashRevenue = sumOf(countedRows.filter(row => row.method === "cash"));

        const expected = sumOf(rows.filter(row =>
            !row.counted &&
            ["confirmed", "pending"].includes(row.status) &&
            row.date >= todayISO
        ));

        const completedCount = data.dashboard.completed_bookings ?? live.filter(r => r.status === "completed").length;
        const confirmedCount = live.filter(r => r.status === "confirmed").length;
        const pendingCount = data.dashboard.pending_bookings ?? live.filter(r => r.status === "pending").length;
        const totalBookings = data.dashboard.total_bookings ?? live.length;
        const donePct = totalBookings ? Math.round(completedCount / totalBookings * 100) : 0;

        const salonCount = st => data.salons.filter(s => s.status === st).length;
        const activeSalons = salonCount("active");
        const activePct = data.salons.length ? Math.round(activeSalons / data.salons.length * 100) : 0;

        const userCount = role => data.users.filter(u => u.role === role).length;
        const lockedUsers = data.users.filter(u => u.status === "locked").length;

        const lowReviews = data.reviews.filter(r => r.rating <= 2).length;
        const average = data.reviews.length
            ? (data.reviews.reduce((t, r) => t + r.rating, 0) / data.reviews.length).toFixed(1)
            : "—";

        const series = overviewSeries(rows, ovMode);
        const countItems = series.map(item => ({ ...item, value: item.count }));
        const periodTotal = series.reduce((t, item) => t + item.value, 0);
        const periodCount = series.reduce((t, item) => t + item.count, 0);

        const yearRows = rows.filter(row => row.counted && row.date.startsWith(yearPrefix));
        const yearTotal = sumOf(yearRows);

        const topSalons = [...new Set(yearRows.map(row => row.salonId))]
            .map(salonId => {
                const list = yearRows.filter(row => row.salonId === salonId);
                const value = sumOf(list);
                return {
                    salonId,
                    value,
                    count: list.length,
                    share: yearTotal ? value / yearTotal * 100 : 0
                };
            })
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);

        const recentBookings = [...countedRows]
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 6);

        const upcoming = rows
            .filter(row => !row.counted && ["confirmed", "pending"].includes(row.status))
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 5);

        const recentReviews = data.reviews.slice(0, 4);

        const reminders = [
            ["salons", "Salon chờ phê duyệt", `${salonCount("pending")} salon`],
            ["users", "Tài khoản đang bị khóa", `${lockedUsers} tài khoản`],
            ["reviews", "Đánh giá 1–2★ cần xem", `${lowReviews} đánh giá`],
            ["blogs", "Tổng bài viết Blog", `${data.blogs.length} bài`]
        ];

        $("content").innerHTML = `
            <!-- HÀNG CHỈ SỐ CHÍNH -->
            <div class="kpi-row">
                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Tổng doanh thu (paid)</div>
                        <div class="kpi-main-num">${money(totalRevenue)}</div>
                        <div class="kpi-sub">
                            ${countedRows.length} đơn · dự kiến +${shortMoney(expected)}
                        </div>
                    </div>
                    <div class="kpi-breakdown">
                        <div class="kpi-line">
                            <span>VNPAY (paid)</span>
                            <strong>${shortMoney(vnpayRevenue)}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Tiền mặt (paid)</span>
                            <strong>${shortMoney(cashRevenue)}</strong>
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Lịch hẹn toàn sàn</div>
                        <div class="kpi-main-num">${totalBookings} đơn</div>
                        <div class="kpi-sub">${donePct}% đã hoàn thành</div>
                    </div>
                    <div class="kpi-breakdown">
                        <div class="kpi-line">
                            <span><i class="dot dot-green"></i>Hoàn thành</span>
                            <strong>${completedCount}</strong>
                        </div>
                        <div class="kpi-line">
                            <span><i class="dot dot-blue"></i>Đã xác nhận</span>
                            <strong>${confirmedCount}</strong>
                        </div>
                        <div class="kpi-line">
                            <span><i class="dot dot-amber"></i>Chờ xác nhận</span>
                            <strong>${pendingCount}</strong>
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Salon đối tác</div>
                        <div class="kpi-main-num">${data.dashboard.total_salons ?? data.salons.length} salon</div>
                        <div class="kpi-sub">${activeSalons} đang hoạt động</div>
                    </div>
                    <div class="ring-stat"
                         style="background: conic-gradient(var(--green) ${activePct}%, #e3e9e7 0)">
                        <span>${activePct}%</span>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Tài khoản</div>
                        <div class="kpi-main-num">${data.dashboard.total_users ?? data.users.length}</div>
                        <div class="kpi-sub">
                            TB ${average}★ · ${data.dashboard.total_reviews ?? data.reviews.length} đánh giá
                        </div>
                    </div>
                    <div class="kpi-breakdown">
                        <div class="kpi-line">
                            <span>Khách hàng</span>
                            <strong>${data.dashboard.total_customers ?? userCount("customer")}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Chủ salon</span>
                            <strong>${data.dashboard.total_salon_owners ?? userCount("salon_owner")}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Tuyển mẫu tóc</span>
                            <strong>${data.dashboard.total_hair_models ?? data.hairModels.length}</strong>
                        </div>
                    </div>
                </div>
            </div>

            <div class="overview-grid">
                <div class="dash-col">
                    <div class="charts-pair">
                        <div class="panel">
                            <div class="card-head">
                                <h2>Lượng lịch hẹn</h2>
                                <span class="pill-count">${periodCount} lịch</span>
                            </div>
                            ${overviewModeTabs()}
                            ${barChart(countItems, value => String(value))}
                        </div>

                        <div class="panel">
                            <div class="card-head">
                                <h2>Doanh thu toàn sàn</h2>
                                <span class="pill-count">${money(periodTotal)}</span>
                            </div>
                            ${overviewModeTabs()}
                            ${barChart(series.map(item => ({ ...item })), shortMoney, { gold: true })}
                        </div>
                    </div>

                    <div class="charts-pair">
                        <div class="panel">
                            <div class="card-head">
                                <h2>Top salon năm ${yearPrefix}</h2>
                                <button type="button" class="outline small" data-go="revenue">
                                    Chi tiết doanh thu →
                                </button>
                            </div>
                            ${topSalons.length ? topSalons.map(item => `
                                <div class="top-salon">
                                    <div class="top-salon-line">
                                        <strong>${esc(salonName(item.salonId))}</strong>
                                        <span>${shortMoney(item.value)}</span>
                                    </div>
                                    <span class="rev-share"><i style="width: ${item.share}%"></i></span>
                                    <small class="muted">${item.count} lịch · ${item.share.toFixed(1)}%</small>
                                </div>
                            `).join("") : `<p class="muted">Chưa có doanh thu trong năm nay.</p>`}
                        </div>

                        <div class="panel">
                            <div class="card-head">
                                <h2>Đánh giá mới</h2>
                                <button type="button" class="outline small" data-go="reviews">
                                    Xem tất cả →
                                </button>
                            </div>
                            ${recentReviews.length ? recentReviews.map(review => `
                                <div class="mini-review">
                                    <div class="mini-review-top">
                                        <strong>${esc(review.userName)}</strong>
                                        <span class="stars ${review.rating <= 2 ? "low" : ""}">
                                            ${stars(review.rating)}
                                        </span>
                                    </div>
                                    <small class="muted">
                                        ${esc(review.salonName)} · ${esc(review.createdAt)}
                                    </small>
                                    <p>${esc(review.content)}</p>
                                </div>
                            `).join("") : `<p class="muted">Chưa có đánh giá nào.</p>`}
                        </div>
                    </div>

                    <div class="panel">
                        <div class="card-head">
                            <h2>Giao dịch tính doanh thu gần đây</h2>
                            <button type="button" class="outline small" data-go="revenue">
                                Xem tất cả →
                            </button>
                        </div>
                        ${table(
                            ["Mã lịch", "Salon", "Ngày", "Khách hàng", "Thanh toán", "Số tiền"],
                            recentBookings.map(row => [
                                esc(row.id),
                                esc(row.salonName),
                                formatDate(row.date),
                                esc(row.customer),
                                row.method === "vnpay" ? "VNPAY · paid" : "Tiền mặt · paid",
                                `<span class="rev-num">${money(row.amount)}</span>`
                            ])
                        )}
                    </div>
                </div>

                <div class="dash-col">
                    <div class="panel">
                        <div class="card-head">
                            <h3>Nhắc việc quản trị</h3>
                        </div>
                        <div class="reminder-list">
                            ${reminders.map(([target, text, value]) => `
                                <button type="button" class="reminder-item" data-go="${target}">
                                    <span>${text}</span>
                                    <strong>${value}</strong>
                                </button>
                            `).join("")}
                        </div>
                    </div>

                    <div class="panel">
                        <div class="card-head">
                            <h3>Lịch hẹn đang chờ / xác nhận</h3>
                            <span class="pill-count">${upcoming.length}</span>
                        </div>
                        ${upcoming.length ? upcoming.map(row => `
                            <div class="upcoming-item">
                                <div>
                                    <div><strong>${esc(row.salonName)}</strong></div>
                                    <div class="muted small-text">${esc(row.customer)} · ${formatDate(row.date)}</div>
                                </div>
                                ${bookingBadge(row.status)}
                            </div>
                        `).join("") : `<p class="muted">Chưa có lịch hẹn nào.</p>`}
                    </div>

                    <div class="panel">
                        <div class="card-head">
                            <h3>Trạng thái Salon</h3>
                            <button type="button" class="outline small" data-go="salons">
                                Quản lý →
                            </button>
                        </div>
                        ${["active", "pending", "locked"].map(value => {
                            const count = salonCount(value);
                            const percentage = data.salons.length ? count / data.salons.length * 100 : 0;
                            return `
                                <div class="status-line">
                                    <span>${labels[value]}</span>
                                    <strong>${count}</strong>
                                </div>
                                <div class="bar ${value}"><i style="width: ${percentage}%"></i></div>
                            `;
                        }).join("")}
                    </div>
                </div>
            </div>
        `;
    }

    // ==========================================
    // 14b. DOANH THU TOÀN SÀN (HN08, HN09, HN14)
    // ==========================================

    const nowDate = new Date();

    const rv = {
        mode: "month",
        year: nowDate.getFullYear(),
        month: nowDate.getMonth() + 1,
        salon: "all"
    };

    function revWindow() {
        if (rv.mode === "day") {
            const prefix = `${rv.year}-${pad(rv.month)}`;
            return {
                start: `${prefix}-01`,
                end: `${prefix}-31`,
                label: `Tháng ${rv.month}/${rv.year}`
            };
        }
        if (rv.mode === "month") {
            return {
                start: `${rv.year}-01-01`,
                end: `${rv.year}-12-31`,
                label: `Năm ${rv.year}`
            };
        }
        return {
            start: "0000-00-00",
            end: "9999-99-99",
            label: "Tất cả các năm"
        };
    }

    function revSeries(counted) {
        const todayStr = localISO();

        if (rv.mode === "day") {
            const days = new Date(rv.year, rv.month, 0).getDate();
            return Array.from({ length: days }, (_, index) => {
                const day = index + 1;
                const iso = `${rv.year}-${pad(rv.month)}-${pad(day)}`;
                const list = counted.filter(row => row.date === iso);
                return {
                    label: String(day),
                    axis: day === 1 || day % 5 === 0 ? String(day) : "",
                    title: formatDate(iso),
                    value: sumOf(list),
                    count: list.length,
                    current: iso === todayStr
                };
            });
        }

        if (rv.mode === "month") {
            return Array.from({ length: 12 }, (_, index) => {
                const month = index + 1;
                const prefix = `${rv.year}-${pad(month)}`;
                const list = counted.filter(row => row.date.startsWith(prefix));
                return {
                    label: `T${month}`,
                    title: `Tháng ${month}/${rv.year}`,
                    value: sumOf(list),
                    count: list.length,
                    current: prefix === todayStr.slice(0, 7),
                    drill: `day:${rv.year}:${month}`
                };
            });
        }

        const years = counted
            .map(row => Number(row.date.slice(0, 4)))
            .filter(Number.isFinite);
        const last = nowDate.getFullYear();
        const first = Math.min(last - 2, ...years);

        return Array.from({ length: last - first + 1 }, (_, index) => {
            const year = first + index;
            const list = counted.filter(row => row.date.startsWith(String(year)));
            return {
                label: String(year),
                title: `Năm ${year}`,
                value: sumOf(list),
                count: list.length,
                current: year === last,
                drill: `month:${year}:1`
            };
        });
    }

    function previousTotal(counted) {
        if (rv.mode === "day") {
            const date = new Date(rv.year, rv.month - 2, 1);
            const prefix = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
            return sumOf(counted.filter(row => row.date.startsWith(prefix)));
        }
        if (rv.mode === "month") {
            return sumOf(counted.filter(row => row.date.startsWith(String(rv.year - 1))));
        }
        return null;
    }

    function revPresetActive(name) {
        const year = nowDate.getFullYear();
        const month = nowDate.getMonth() + 1;
        const previous = new Date(year, month - 2, 1);

        const checks = {
            thisMonth: rv.mode === "day" && rv.year === year && rv.month === month,
            lastMonth: rv.mode === "day" && rv.year === previous.getFullYear() && rv.month === previous.getMonth() + 1,
            thisYear: rv.mode === "month" && rv.year === year,
            lastYear: rv.mode === "month" && rv.year === year - 1,
            all: rv.mode === "year"
        };
        return Boolean(checks[name]);
    }

    function applyRevPreset(name) {
        const year = nowDate.getFullYear();
        const month = nowDate.getMonth() + 1;

        if (name === "thisMonth") Object.assign(rv, { mode: "day", year, month });
        if (name === "lastMonth") {
            const previous = new Date(year, month - 2, 1);
            Object.assign(rv, { mode: "day", year: previous.getFullYear(), month: previous.getMonth() + 1 });
        }
        if (name === "thisYear") Object.assign(rv, { mode: "month", year });
        if (name === "lastYear") Object.assign(rv, { mode: "month", year: year - 1 });
        if (name === "all") rv.mode = "year";
    }

    function renderRevenue() {
        const { rows } = getRows();
        const scoped = rows.filter(row => rv.salon === "all" || String(row.salonId) === rv.salon);
        const win = revWindow();
        const inWindow = row => row.date >= win.start && row.date <= win.end;

        const countedAll = scoped.filter(row => row.counted);
        const completed = countedAll.filter(inWindow);
        const upcoming = scoped.filter(row => !row.counted && ["confirmed", "pending"].includes(row.status) && inWindow(row));

        const total = sumOf(completed);
        const expected = sumOf(upcoming);
        const average = completed.length ? Math.round(total / completed.length) : 0;

        const vnpay = completed.filter(row => row.method === "vnpay");
        const cash = completed.filter(row => row.method === "cash");

        const previous = previousTotal(countedAll);
        let delta = "";
        if (previous !== null) {
            if (previous > 0) {
                const change = (total - previous) / previous * 100;
                delta = ` · ${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toFixed(0)}% so với ` +
                    (rv.mode === "day" ? "tháng trước" : "năm trước");
            } else if (total > 0) {
                delta = " · kỳ trước chưa có doanh thu";
            }
        }

        const series = revSeries(countedAll);
        const peak = series.reduce((best, item) => item.value > best.value ? item : best, { value: 0 });

        const years = new Set([nowDate.getFullYear(), rv.year]);
        rows.forEach(row => {
            const year = Number(row.date.slice(0, 4));
            if (Number.isFinite(year) && year > 2000) years.add(year);
        });
        const yearOptions = [...years].sort((a, b) => b - a);

        const salonIds = [...new Set(completed.map(row => row.salonId))];
        const bySalon = salonIds.map(salonId => {
            const list = completed.filter(row => row.salonId === salonId);
            const value = sumOf(list);
            return {
                salonId,
                count: list.length,
                value,
                share: total ? value / total * 100 : 0
            };
        }).sort((a, b) => b.value - a.value);

        const recent = [...completed].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
        const salonOptions = data.salons.map(s => [String(s.rawId), s.name]);

        const modes = [
            ["day", "Theo ngày"],
            ["month", "Theo tháng"],
            ["year", "Theo năm"]
        ];

        const presets = [
            ["thisMonth", "Tháng này"],
            ["lastMonth", "Tháng trước"],
            ["thisYear", "Năm nay"],
            ["lastYear", "Năm ngoái"],
            ["all", "Tất cả"]
        ];

        const salonLabel = rv.salon === "all" ? "Tất cả salon" : salonName(rv.salon);

        $("content").innerHTML = `
            <!-- BỘ LỌC -->
            <div class="panel rev-filter">
                <div class="rev-filter-row">
                    <div class="mode-tabs" data-rev-mode>
                        ${modes.map(([mode, text]) => `
                            <button type="button"
                                    class="mode-tab ${rv.mode === mode ? "active" : ""}"
                                    data-mode="${mode}">
                                ${text}
                            </button>
                        `).join("")}
                    </div>

                    <div class="rev-pickers">
                        ${rv.mode === "day" ? `
                            <label>
                                Tháng
                                <select id="revMonth">
                                    ${Array.from({ length: 12 }, (_, index) => `
                                        <option value="${index + 1}" ${rv.month === index + 1 ? "selected" : ""}>
                                            Tháng ${index + 1}
                                        </option>
                                    `).join("")}
                                </select>
                            </label>
                        ` : ""}

                        ${rv.mode !== "year" ? `
                            <label>
                                Năm
                                <select id="revYear">
                                    ${yearOptions.map(year => `
                                        <option value="${year}" ${rv.year === year ? "selected" : ""}>
                                            ${year}
                                        </option>
                                    `).join("")}
                                </select>
                            </label>
                        ` : ""}

                        <label>
                            Salon
                            <select id="revSalon">
                                <option value="all">Tất cả salon</option>
                                ${salonOptions.map(([id, name]) => `
                                    <option value="${esc(id)}" ${rv.salon === id ? "selected" : ""}>
                                        ${esc(name)}
                                    </option>
                                `).join("")}
                            </select>
                        </label>

                        <button type="button" class="outline" id="revRefresh">↻ Làm mới</button>
                    </div>
                </div>

                <div class="rev-presets" role="group" aria-label="Chọn nhanh khoảng thời gian">
                    <span class="muted">Chọn nhanh:</span>
                    ${presets.map(([name, text]) => `
                        <button type="button"
                                class="chip ${revPresetActive(name) ? "active" : ""}"
                                data-preset="${name}">
                            ${text}
                        </button>
                    `).join("")}
                </div>
            </div>

            <!-- CHỈ SỐ THEO BỘ LỌC -->
            <div class="kpi-row">
                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Tổng doanh thu hợp lệ (paid)</div>
                        <div class="kpi-main-num">${money(total)}</div>
                        <div class="kpi-sub">
                            ${completed.length} đơn · TB ${money(average)}${esc(delta)}
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Doanh thu VNPAY (paid)</div>
                        <div class="kpi-main-num">${money(sumOf(vnpay))}</div>
                        <div class="kpi-sub">${vnpay.length} đơn đã thanh toán</div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Tiền mặt (paid)</div>
                        <div class="kpi-main-num">${money(sumOf(cash))}</div>
                        <div class="kpi-sub">${cash.length} đơn đã thanh toán</div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Doanh thu dự kiến</div>
                        <div class="kpi-main-num">${money(expected)}</div>
                        <div class="kpi-sub">${upcoming.length} đơn chờ / đã xác nhận</div>
                    </div>
                </div>
            </div>

            <div class="rev-grid">
                <div class="panel">
                    <div class="card-head">
                        <h2>Doanh thu · ${esc(win.label)}</h2>
                        <span class="pill-count">${esc(salonLabel)}</span>
                    </div>
                    ${barChart(series, shortMoney, { gold: true, tall: true })}
                    <p class="chart-note muted">
                        ${peak.value > 0
                            ? `Cao nhất: <strong>${esc(peak.title)}</strong> · ${money(peak.value)}.`
                            : "Chưa có doanh thu trong khoảng thời gian này."}
                        ${rv.mode === "day" ? "" : " Bấm vào một cột để xem chi tiết."}
                        Cột xanh là kỳ hiện tại.
                    </p>
                </div>

                <div class="panel">
                    <div class="card-head">
                        <h2>Theo Salon</h2>
                        <span class="pill-count">${bySalon.length} salon</span>
                    </div>
                    ${bySalon.length ? bySalon.slice(0, 8).map(item => `
                        <div class="top-salon">
                            <div class="top-salon-line">
                                <strong>${esc(salonName(item.salonId))}</strong>
                                <span>${shortMoney(item.value)}</span>
                            </div>
                            <span class="rev-share"><i style="width: ${item.share}%"></i></span>
                            <small class="muted">${money(item.value)} · ${item.count} lịch · ${item.share.toFixed(1)}%</small>
                        </div>
                    `).join("") : `<p class="muted">Chưa có doanh thu trong khoảng thời gian này.</p>`}
                </div>
            </div>

            <div class="panel">
                <h2>Đơn đã tính doanh thu · ${esc(win.label)}</h2>
                ${recent.length ? `
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Mã lịch</th>
                                    <th>Salon</th>
                                    <th>Ngày</th>
                                    <th>Khách hàng</th>
                                    <th>Thanh toán</th>
                                    <th class="rev-num">Số tiền</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${recent.map(row => `
                                    <tr>
                                        <td>${esc(row.id)}</td>
                                        <td>${esc(row.salonName)}</td>
                                        <td>${formatDate(row.date)}</td>
                                        <td>${esc(row.customer)}</td>
                                        <td>${row.method === "vnpay" ? "VNPAY · paid" : "Tiền mặt · paid"}</td>
                                        <td class="rev-num">${money(row.amount)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                ` : `<p class="empty">Chưa có đơn nào đạt điều kiện tính doanh thu trong khoảng thời gian này.</p>`}
         </div>

         <!-- 0: DANH SÁCH BOOKING TOÀN SÀN + BỘ LỌC -->
         <div class="panel" style="margin-top: 20px;">
             <div class="card-head">
                 <h2>Giám sát Booking toàn sàn</h2>
                 <span class="pill-count">${realBookingRows.length} lịch hẹn</span>
             </div>
             <div class="toolbar" style="margin-bottom: 12px;">
                 <select id="bkFilterSalon">
                     <option value="">Tất cả salon</option>
                     ${salonOptions.map(([id, name]) => `
                         <option value="${esc(id)}" ${bkFilter.salon === id ? "selected" : ""}>${esc(name)}</option>
                     `).join("")}
                 </select>
                 <input type="date" id="bkFilterDate" value="${esc(bkFilter.date)}">
                 <select id="bkFilterStatus">
                     <option value="">Tất cả trạng thái</option>
                     <option value="pending" ${bkFilter.status === "pending" ? "selected" : ""}>Chờ xác nhận</option>
                     <option value="confirmed" ${bkFilter.status === "confirmed" ? "selected" : ""}>Đã xác nhận</option>
                     <option value="completed" ${bkFilter.status === "completed" ? "selected" : ""}>Hoàn thành</option>
                     <option value="cancelled" ${bkFilter.status === "cancelled" ? "selected" : ""}>Đã hủy</option>
                 </select>
             </div>
             ${(() => {
                 const filteredBk = realBookingRows.filter(b =>
                     (!bkFilter.salon || String(b.salonId) === bkFilter.salon) &&
                     (!bkFilter.date || b.date === bkFilter.date) &&
                     (!bkFilter.status || b.status === bkFilter.status)
                 );
                 return table(
                     ["Mã Booking", "Khách hàng", "Salon", "Ngày hẹn", "Số tiền", "Trạng thái"],
                     filteredBk.map(b => [
                         esc(b.id),
                         esc(b.customer),
                         esc(b.salonName),
                         formatDate(b.date),
                         `<span class="rev-num">${money(b.amount)}</span>`,
                         bookingBadge(b.status)
                     ])
                 );
             })()}
         </div>

         <!-- THEO DÕI THANH TOÁN TOÀN SÀN (MỌI TRẠNG THÁI) -->
         <div class="panel" style="margin-top: 20px;">
             <div class="card-head">
                 <h2>Theo dõi thanh toán toàn sàn - VNPAY & Tiền mặt</h2>
                 <span class="pill-count">${realPaymentRows.length} giao dịch</span>
             </div>
             <div class="toolbar" style="margin-bottom: 12px;">
                 <select id="payFilterMethod">
                     <option value="">Tất cả phương thức</option>
                     <option value="vnpay" ${payFilter.method === "vnpay" ? "selected" : ""}>VNPAY</option>
                     <option value="cash" ${payFilter.method === "cash" ? "selected" : ""}>Tiền mặt</option>
                 </select>
                 <select id="payFilterStatus">
                     <option value="">Tất cả trạng thái</option>
                     <option value="paid" ${payFilter.status === "paid" ? "selected" : ""}>Đã thanh toán (paid)</option>
                     <option value="pending" ${payFilter.status === "pending" ? "selected" : ""}>Chờ thanh toán (pending)</option>
                     <option value="expired" ${payFilter.status === "expired" ? "selected" : ""}>Hết hạn (expired)</option>
                     <option value="failed" ${payFilter.status === "failed" ? "selected" : ""}>Thất bại (failed)</option>
                 </select>
             </div>
             ${(() => {
                 const filteredPay = realPaymentRows.filter(p =>
                     (!payFilter.method || p.method === payFilter.method) &&
                     (!payFilter.status || p.status === payFilter.status)
                 );
                 return table(
                     ["Mã GD", "Booking", "Khách hàng / Salon", "Phương thức", "Mã tham chiếu", "Số tiền", "Trạng thái", "Thời điểm thanh toán"],
                     filteredPay.map(p => [
                         esc(p.id),
                         esc(p.bookingId),
                         `<b>${esc(p.customer)}</b><small>${esc(p.salonName)}</small>`,
                         p.method === "vnpay" ? "VNPAY" : "Tiền mặt",
                         esc(p.txRef),
                         `<span class="rev-num">${money(p.amount)}</span>`,
                         esc(p.status + (p.refundStatus ? " / refund: " + p.refundStatus : "")),
                         esc(p.paidAt)
                     ])
                 );
             })()}
         </div>

            <!-- NG33 - Refund management -->
            <div class="panel"
                 id="ng33-refund-panel"
                 style="margin-top:20px">
            </div>

`;
        renderRefundPanel();
 }

    // ==========================================
    // 15. RENDER GIAO DIỆN CHÍNH
    // ==========================================


    // NG33 - Admin refund management.
    function renderRefundPanel() {
        const host = document.getElementById("ng33-refund-panel");

        if (!host) return;

        const labels = {
            all: "Tất cả trạng thái",
            pending: "Chờ duyệt",
            processing: "Đang xử lý",
            succeeded: "Đã hoàn tiền",
            failed: "Chưa thành công",
            unknown: "Chờ xác minh",
            rejected: "Đã từ chối"
        };

        host.innerHTML = `
            <div class="card-head">
                <h2>Quản lý hoàn tiền VNPAY</h2>
                <span class="pill-count" id="ng33-refund-count">-</span>
            </div>

            <p class="muted" id="ng33-refund-mode">
                Chức năng duyệt hoàn tiền đang được kiểm thử.
            </p>

            <div class="toolbar" style="margin-bottom:12px">
                <select id="ng33-refund-status"
                        aria-label="Trạng thái hoàn tiền">
                    ${Object.entries(labels).map(([key, label]) =>
                        `<option value="${esc(key)}">${esc(label)}</option>`
                    ).join("")}
                </select>

                <button type="button" class="outline"
                        id="ng33-refund-refresh">
                    Làm mới
                </button>
            </div>

            <div id="ng33-refund-results" role="status"></div>

            <div class="toolbar" style="margin-top:12px">
                <button type="button" class="outline"
                        id="ng33-refund-prev" disabled>
                    Trang trước
                </button>

                <span id="ng33-refund-page">1 / 1</span>

                <button type="button" class="outline"
                        id="ng33-refund-next" disabled>
                    Trang sau
                </button>
            </div>
        `;

        const results = host.querySelector("#ng33-refund-results");
        const count = host.querySelector("#ng33-refund-count");
        const statusFilter = host.querySelector("#ng33-refund-status");
        const previous = host.querySelector("#ng33-refund-prev");
        const next = host.querySelector("#ng33-refund-next");
        const pageLabel = host.querySelector("#ng33-refund-page");

        let page = 1;
        let lastPage = 1;
        let revision = 0;

        async function loadRefunds() {
            const currentRevision = ++revision;

            results.textContent = "Đang tải dữ liệu hoàn tiền...";

            previous.disabled = true;
            next.disabled = true;

            try {
                const response = await API.get("/admin/refunds", {
                    status: statusFilter.value,
                    per_page: 20,
                    page
                });

                if (
                    !host.isConnected
                    || revision !== currentRevision
                ) {
                    return;
                }

                if (!Array.isArray(response?.data)) {
                    throw new Error("Invalid refund response.");
                }

                const modeNotice = host.querySelector(
                    "#ng33-refund-mode"
                );

                if (modeNotice) {
                    modeNotice.textContent =
                        response.demo_mode === true
                        ? "DEMO - Hoàn tiền mô phỏng, không chuyển tiền thật."
                        : "Chức năng duyệt hoàn tiền đang được kiểm thử.";
                }

                const rows = response.data;

                page = Number(response.current_page) || 1;
                lastPage = Number(response.last_page) || 1;

                count.textContent =
                    String(response.total ?? rows.length)
                    + " yêu cầu";

                pageLabel.textContent = `${page} / ${lastPage}`;

                previous.disabled = page <= 1;
                next.disabled = page >= lastPage;

                if (!rows.length) {
                    results.textContent =
                        "Chưa có yêu cầu hoàn tiền.";
                    return;
                }

                results.innerHTML = table(
                    [
                        "Mã hoàn tiền",
                        "Booking",
                        "Payment",
                        "Số tiền",
                        "Trạng thái",
                        "Lý do",
                        "Ngày yêu cầu",
                        "Ghi chú quản trị",
                        "Xử lý"
                    ],
                    rows.map(refund => [
                        esc("#" + refund.id),
                        esc(refund.booking_id),
                        esc(refund.payment_id),
                        `<span class="rev-num">
                            ${esc(money(Number(refund.amount) || 0))}
                        </span>`,
                        esc(labels[refund.status] || refund.status),
                        esc(refund.reason || "-"),
                        esc(refund.requested_at
                            ? new Date(refund.requested_at)
                                .toLocaleString("vi-VN", {
                                    timeZone: "Asia/Ho_Chi_Minh"
                                })
                            : "-"),
                        esc(refund.admin_note || "-"),
                        refund.status === "pending"
                            ? (
                                response.demo_mode === true
                                ? `<button type="button"
                                    data-refund-demo="approve"
                                    data-refund-id="${esc(refund.id)}">
                                    Duyệt (Demo)
                                   </button>
                                   <button type="button"
                                    class="outline"
                                    data-refund-demo="reject"
                                    data-refund-id="${esc(refund.id)}">
                                    Từ chối (Demo)
                                   </button>`
                                : `<button type="button" disabled>
                                    Đang kiểm thử
                                   </button>`
                            )
                            : "-"
                    ])
                );

            } catch (error) {
                if (
                    host.isConnected
                    && revision === currentRevision
                ) {
                    results.textContent =
                        "Không thể tải danh sách hoàn tiền. "
                        + (error.message || "");

                    count.textContent = "-";
                    pageLabel.textContent = "-";
                }
            }
        }

        statusFilter.addEventListener("change", () => {
            page = 1;
            void loadRefunds();
        });

        host.querySelector("#ng33-refund-refresh")
            .addEventListener("click", () => {
                page = 1;
                void loadRefunds();
            });

        previous.addEventListener("click", () => {
            if (page > 1) {
                page--;
                void loadRefunds();
            }
        });

        next.addEventListener("click", () => {
            if (page < lastPage) {
                page++;
                void loadRefunds();
            }
        });

        // NG33 - Admin Demo actions

        let refundActionBusy = false;

        results.addEventListener("click", async event => {

            const button = event.target.closest(
                "button[data-refund-demo]"
            );

            if (
                !button ||
                button.disabled ||
                refundActionBusy ||
                !host.isConnected
            ) return;

            const action = button.dataset.refundDemo;
            const id = button.dataset.refundId;

            if (
                !["approve", "reject"].includes(action) ||
                !/^\d+$/.test(id)
            ) return;

            const input = prompt(
                action === "approve"
                    ? "Ghi chú duyệt hoàn tiền mô phỏng:"
                    : "Nhập lý do từ chối hoàn tiền:",
                ""
            );

            if (input === null) return;

            const note = input.trim();

            if (
                note.length > 1000 ||
                (action === "reject" && !note)
            ) {
                alert("Ghi chú không hợp lệ.");
                return;
            }

            if (!confirm(
                action === "approve"
                    ? "Duyệt hoàn tiền DEMO, không chuyển tiền thật?"
                    : "Xác nhận từ chối yêu cầu?"
            )) return;

            refundActionBusy = true;

            results.querySelectorAll(
                "button[data-refund-demo]"
            ).forEach(b => b.disabled = true);

            try {
                await API.post(
                    "/admin/refunds/" +
                    encodeURIComponent(id) +
                    "/" + action,
                    { note }
                );

                notify("Đã cập nhật yêu cầu hoàn tiền DEMO.");

                await loadAllData();

                if (tab === "revenue") {
                    render();
                }

            } catch (error) {
                notify(
                    error.message ||
                    "Không thể xác nhận kết quả xử lý."
                );

                if (host.isConnected) {
                    await loadRefunds();
                }

            } finally {
                refundActionBusy = false;
            }
        });

        void loadRefunds();
    }

    function render() {
        $("heading").textContent = names[tab][0];
        $("subtitle").textContent = names[tab][1];

        if ($("crumb")) {
            $("crumb").textContent = "SalonBook / Quản trị hệ thống / " + names[tab][0];
        }

        document.querySelectorAll("[data-tab]").forEach(button => {
            const selected = button.dataset.tab === tab;
            button.classList.toggle("selected", selected);
            if (selected) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });

        if (tab === "hairModels") {
            const content = $("content");

            if (window.AdminHairModels) {
                window.AdminHairModels.render(content);
            } else {
                content.textContent = "Cannot load hair model module.";
            }

            return;
        }

        if (tab === "overview") {
            renderOverview();
            return;
        }

        if (tab === "revenue") {
            renderRevenue();
            return;
        }

        let extra = "";

        if (tab === "users") {
            extra =
                select("role", ["customer", "salon_owner", "admin"], "Tất cả vai trò") +
                select("status", ["active", "locked"], "Tất cả trạng thái");
        }

        if (tab === "salons") {
            const districts = [...new Set(data.salons.map(s => s.district).filter(Boolean))];
            extra =
                select("district", districts, "Tất cả khu vực") +
                select("type", ["male", "female", "unisex"], "Tất cả loại hình") +
                select("status", ["active", "pending", "locked"], "Tất cả trạng thái");
        }

        if (tab === "reviews") {
            extra =
                select("rating", ["5", "4", "3", "2", "1"], "Tất cả điểm") +
                select("salonId", data.salons.map(s => s.salonId), "Tất cả salon");
        }

       $("content").innerHTML = `
            <div class="panel">
                ${toolbar(extra)}
                <p id="count" class="muted"></p>
                <div id="rows"></div>
            </div>

            ${tab === "salons" ? `
                <div class="panel" style="margin-top: 20px;">
                    <div class="card-head">
                        <h2>Kiểm duyệt tin tuyển mẫu tóc</h2>
                        <span class="pill-count">${data.hairModels.length} tin</span>
                    </div>
                    ${renderHairModels()}
                </div>
            ` : ""}
        `;

        renderRows();
    }

    // ==========================================
    // 16. CHUYỂN TAB SIDEBAR
    // ==========================================

    function go(nextTab) {
        if (nextTab === "hairModels") {
            names.hairModels = [
                "Tin tuy\u1EC3n m\u1EABu",
                "Ki\u1EC3m duy\u1EC7t v\u00E0 qu\u1EA3n l\u00FD tin tuy\u1EC3n m\u1EABu t\u00F3c."
            ];
        }
        if (!Object.hasOwn(names, nextTab)) return;
        tab = nextTab;
        $("sidebar").classList.remove("open");
        $("menu").setAttribute("aria-expanded", "false");
        render();
    }

    // ==========================================
    // 17. MODAL
    // ==========================================

    function modal(title, fields, save = null) {
        $("modalTitle").textContent = title;
        $("fields").innerHTML = fields;
        $("saveModal").hidden = !save;
        editing = save;
        $("modal").showModal();
    }

    $("editor").addEventListener("submit", event => {
        event.preventDefault();
        const formData = Object.fromEntries(new FormData(event.target));
        if (editing && editing(formData)) $("modal").close();
    });

    ["closeModal", "cancelModal"].forEach(id => {
        $(id).onclick = () => $("modal").close();
    });

    // ==========================================
    // 18. SỰ KIỆN SIDEBAR & LỌC
    // ==========================================

    $("nav").addEventListener("click", event => {
        const button = event.target.closest("[data-tab]");
        if (button) go(button.dataset.tab);
    });

    $("brandLink")?.addEventListener("click", event => {
        event.preventDefault();
        go("overview");
        window.scrollTo({ top: 0 });
    });

    function filter(event) {
        const key = event.target.dataset.filter;
        if (!key) return;
        filters[tab] ??= {};
        filters[tab][key] = event.target.value;
        renderRows();
    }

    $("content").addEventListener("input", event => {
        if (event.target.matches("input[data-filter]")) filter(event);
    });

    $("content").addEventListener("change", event => {
        if (event.target.matches("select[data-filter]")) filter(event);
    });

    $("content").addEventListener("change", event => {
        const target = event.target;
        if (target.id === "revMonth") { rv.month = Number(target.value); renderRevenue(); }
        if (target.id === "revYear") { rv.year = Number(target.value); renderRevenue(); }
        if (target.id === "revSalon") { rv.salon = target.value; renderRevenue(); }
   if (target.id === "bkFilterSalon") { bkFilter.salon = target.value; renderRevenue(); }
     if (target.id === "bkFilterDate") { bkFilter.date = target.value; renderRevenue(); }
     if (target.id === "bkFilterStatus") { bkFilter.status = target.value; renderRevenue(); }
     if (target.id === "payFilterMethod") { payFilter.method = target.value; renderRevenue(); }
     if (target.id === "payFilterStatus") { payFilter.status = target.value; renderRevenue(); }
    });

    $("content").addEventListener("click", async event => {
        const revMode = event.target.closest("[data-rev-mode] [data-mode]");
        if (revMode) { rv.mode = revMode.dataset.mode; renderRevenue(); return; }

        const preset = event.target.closest("[data-preset]");
        if (preset) { applyRevPreset(preset.dataset.preset); renderRevenue(); return; }

        const drill = event.target.closest("[data-drill]");
        if (drill) {
            const [mode, year, month] = drill.dataset.drill.split(":");
            rv.mode = mode;
            rv.year = Number(year);
            rv.month = Number(month);
            renderRevenue();
            return;
        }

        if (event.target.closest("#revRefresh")) {
            await loadAllData();
            renderRevenue();
            notify("Đã làm mới dữ liệu doanh thu từ MySQL.");
            return;
        }

        const ovTab = event.target.closest("[data-ov-mode] [data-mode]");
        if (ovTab) { ovMode = ovTab.dataset.mode; renderOverview(); }
    });

    // ==========================================
    // 19. XỬ LÝ CÁC THAO TÁC QUẢN TRỊ QUA API LARAVEL
    // ==========================================

    $("content").addEventListener("click", async event => {
        const button = event.target.closest("button");
        if (!button) return;

        if (button.dataset.go) {
            go(button.dataset.go);
            return;
        }

        const { action, id } = button.dataset;
        if (!action) return;

        const item = data[tab]?.find(row => String(row[ids[tab]]) === id);

        try {
            switch (action) {
                case "toggleUser":
                    if (item && !self(item) && confirm("Xác nhận thay đổi trạng thái tài khoản?")) {
                        const res = await API.patch(`/admin/users/${item.rawId}/toggle`);
                        await loadAllData();
                        render();
                        notify(res.message || "Đã cập nhật trạng thái tài khoản.");
                    }
                    break;

                case "viewSalon":
                    if (item) {
                        modal(
                            "Chi tiết Salon",
                            `
                                <h3>${esc(item.name)}</h3>
                                <p><b>Mã Salon:</b> ${esc(item.salonId)}</p>
                                <p><b>Địa chỉ:</b> ${esc(item.address)}</p>
                                <p><b>Khu vực:</b> ${esc(item.district)}</p>
                                <p><b>Loại hình:</b> ${esc(labels[item.type] || item.type)}</p>
                                <p><b>Chủ salon:</b> ${esc(item.ownerName)}</p>
                                <p><b>Trạng thái:</b> ${status(item.status)}</p>
                            `
                        );
                    }
                    break;

                case "toggleSalon":
                    if (item && confirm("Xác nhận thay đổi trạng thái salon?")) {
                        const nextStatus = item.status === "active" ? "locked" : "active";
                        const res = await API.patch(`/admin/salons/${item.rawId}/status`, { status: nextStatus });
                        await loadAllData();
                        render();
                        notify(res.message || "Đã cập nhật trạng thái salon.");
                    }
                    break;
                    case "toggleHairModel": {
                    const hm = data.hairModels.find(row => row.hairModelId === id);
                    if (hm && confirm("Xác nhận thay đổi trạng thái tin tuyển mẫu tóc?")) {
                        const nextStatus = hm.status === "active" ? "closed" : "active";
                        const res = await API.patch(`/admin/hair-models/${hm.rawId}/status`, { status: nextStatus });
                        await loadAllData();
                        render();
                        notify(res.message || "Đã cập nhật trạng thái tin tuyển mẫu.");
                    }
                    break;
                }

                case "viewBlog":
                    if (item) {
                        modal(
                            "Chi tiết bài viết",
                            `
                                <h3>${esc(item.title)}</h3>
                                <p><b>Tác giả:</b> ${esc(item.authorName)} · ${esc(item.createdAt)}</p>
                                <p>${esc(item.content)}</p>
                            `
                        );
                    }
                    break;

                case "deleteBlog":
                    if (item && confirm("Bạn có chắc muốn xóa bài viết này khỏi hệ thống?")) {
                        const res = await API.delete(`/admin/blogs/${item.rawId}`);
                        await loadAllData();
                        render();
                        notify(res.message || "Đã xóa bài viết thành công.");
                    }
                    break;

                case "viewReview":
                    if (item) {
                        modal(
                            "Chi tiết đánh giá",
                            `
                                <p><b>Khách hàng:</b> ${esc(item.userName)}</p>
                                <p><b>Salon:</b> ${esc(item.salonName)}</p>
                                <p><b>Điểm đánh giá:</b> <span class="stars ${item.rating <= 2 ? "low" : ""}">${stars(item.rating)}</span> ${esc(item.rating)}/5</p>
                                <p><b>Ngày đánh giá:</b> ${esc(item.createdAt)}</p>
                                <p><b>Nội dung:</b> ${esc(item.content)}</p>
                            `
                        );
                    }
                    break;

                case "deleteReview":
                    if (item && confirm("Xóa đánh giá vi phạm này và cập nhật lại điểm sao của Salon?")) {
                        const res = await API.delete(`/admin/reviews/${item.rawId}`);
                        await loadAllData();
                        render();
                        notify(res.message || "Đã xóa đánh giá và cập nhật điểm salon.");
                    }
                    break;
            }
        } catch (err) {
            notify(err.message || "Thao tác thất bại.");
        }
    });

    // ==========================================
    // 20. MENU RESPONSIVE & ĐĂNG XUẤT
    // ==========================================

    $("menu").onclick = () => {
        const opened = $("sidebar").classList.toggle("open");
        $("menu").setAttribute("aria-expanded", String(opened));
    };

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            $("sidebar").classList.remove("open");
            $("menu").setAttribute("aria-expanded", "false");
        }
    });

    $("logout").onclick = async () => {
        if (confirm("Bạn có muốn đăng xuất khỏi hệ thống?")) {
            try {
                await API.post("/logout");
            } catch (_) {}
            localStorage.removeItem("currentUser");
            window.location.replace("index.html");
        }
    };

    // ==========================================
    // 21. KHỞI CHẠY ADMIN DASHBOARD
    // ==========================================

    $("adminName").textContent =
        session.full_name || session.name || session.email || "Administrator";

    const weekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
    const now = new Date();

    if ($("todayLabel")) {
        $("todayLabel").textContent =
            weekdays[now.getDay()] + ", " +
            String(now.getDate()).padStart(2, "0") + "/" +
            String(now.getMonth() + 1).padStart(2, "0") + "/" +
            now.getFullYear();
    }

    await loadAllData();
    render();
    document.body.hidden = false;

})();