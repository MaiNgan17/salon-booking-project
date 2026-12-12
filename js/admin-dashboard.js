
"use strict";

(async () => {

    const $ = id => document.getElementById(id);

    // ==========================================
    // 1. LOCAL STORAGE & PHÂN QUYỀN ADMIN
    // ==========================================

    function read(key, fallback) {
        try {
            const value = localStorage.getItem(key);

            return value === null
                ? fallback
                : JSON.parse(value);

        } catch {
            return fallback;
        }
    }

    let session = null;

    try {
        const response = await fetch("/auth/me", {
            credentials: "same-origin",
            cache: "no-store",
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            throw new Error("Session unavailable");
        }

        const result = await response.json();

        if (!result.authenticated || !result.user) {
            location.replace("/auth.html");
            return;
        }

        session = result.user;

        if (session.role !== "admin" ||
            session.status !== "active") {
            location.replace("/index.html");
            return;
        }

    } catch (error) {
        document.getElementById("loadingMessage")
            .textContent = "Khong the kiem tra phien dang nhap.";
        return;
    }

    session.fullName = session.full_name;

const today = () => new Date().toISOString().slice(0, 10);

    // ==========================================
    // 2. DỮ LIỆU SALON THẬT (lấy từ js/products.js)
    // ==========================================

    // Danh sách salon đang hiển thị trên website: admin dùng đúng nguồn này
    // nên tên salon ở mọi tab (Salon, Đánh giá, Doanh thu) luôn khớp thực tế.

    const catalog = (
        typeof products !== "undefined" &&
        Array.isArray(products)
    ) ? products : [];

    const salonCode = id => "S" + String(id).padStart(3, "0");

    const typeOf = value =>
        ({ nam: "male", nu: "female" })[value] || value || "unisex";

    const catalogSalons = catalog.map(item => ({
        salonId: salonCode(item.id),
        name: item.name,
        district: item.districtName || "",
        type: typeOf(item.salonType),
        address: item.address || "",
        ownerId: null,
        status: "active"
    }));

    // Chủ salon đã có tài khoản mẫu
    const ownerOf = {
        S001: "U004",
        S002: "U005"
    };

    const seed = {

        // DANH SÁCH TÀI KHOẢN

        users: [
            {
                userId: "U001",
                name: "Administrator",
                email: "admin@salonbook.test",
                role: "admin",
                status: "active"
            },
            {
                userId: "U002",
                name: "Nguyễn Văn Thông",
                email: "thong@example.test",
                role: "customer",
                status: "active"
            },
            {
                userId: "U003",
                name: "Trần Thị Liễu",
                email: "lieu@example.test",
                role: "customer",
                status: "active"
            },
            {
                userId: "U004",
                name: "Chủ The Hair Space",
                email: "owner@example.test",
                role: "salon_owner",
                status: "active"
            },
            {
                userId: "U005",
                name: "Chủ JUNO HAIR STUDIO",
                email: "juno@example.test",
                role: "salon_owner",
                status: "active"
            },
            {
                userId: "U006",
                name: "Khách hàng mẫu",
                email: "customer@example.test",
                role: "customer",
                status: "locked"
            }
        ],

        // DANH SÁCH SALON (đồng bộ từ catalog)

        salons: catalogSalons.map(salon => ({
            ...salon,
            ownerId: ownerOf[salon.salonId] ?? null
        })),

        // DANH SÁCH BLOG

        blogs: [
            {
                blogId: "B001",
                title: "Xu hướng tóc Layer",
                category: "Kiểu tóc",
                authorId: "U001",
                content:
                    "Khám phá các kiểu tóc Layer phù hợp với phong cách của bạn.",
                status: "published",
                createdAt: "2026-11-01"
            },
            {
                blogId: "B002",
                title: "Bí quyết chăm sóc tóc nhuộm",
                category: "Chăm sóc tóc",
                authorId: "U001",
                content:
                    "Sử dụng sản phẩm phù hợp và hạn chế nhiệt độ cao.",
                status: "draft",
                createdAt: "2026-11-02"
            }
        ],

        // ĐÁNH GIÁ: lấy từ trang chi tiết salon (xem collectReviews)

        reviews: []
    };

    // ==========================================
    // 3. KHỞI TẠO DỮ LIỆU
    // ==========================================

    const key = "salonbook.admin.v1";
    const SCHEMA = 2;

    // Gom đánh giá thật: đánh giá có sẵn của salon + đánh giá khách vừa gửi
    // (localStorage "salonbook_reviews_<id>"). Giữ lại trạng thái "đã ẩn".

    function collectReviews(existing) {

        if (!catalog.length) {
            return Array.isArray(existing) ? existing : [];
        }

        const old = new Map(
            (Array.isArray(existing) ? existing : [])
                .map(review => [review.reviewId, review])
        );

        const seen = new Set();
        const list = [];

        catalog.forEach(item => {

            const code = salonCode(item.id);

            const extra = read(`salonbook_reviews_${item.id}`, []);

            const all = [
                ...(Array.isArray(extra) ? extra : []),
                ...(Array.isArray(item.reviewsList) ? item.reviewsList : [])
            ];

            all.forEach(review => {

                const reviewId = `${code}:${review.id}`;

                if (seen.has(reviewId)) {
                    return;
                }

                seen.add(reviewId);

                list.push({
                    reviewId,
                    rawId: String(review.id),
                    salonId: code,
                    salonName: item.name,
                    userName: review.userName || "Khách hàng",
                    rating: Number(review.rating) || 5,
                    content: review.comment || "",
                    createdAt: review.date || "",
                    status:
                        old.get(reviewId)?.status === "hidden"
                            ? "hidden"
                            : "visible"
                });
            });
        });

        return list.sort((a, b) =>
            String(b.createdAt).localeCompare(String(a.createdAt)) ||
            a.reviewId.localeCompare(b.reviewId)
        );
    }

    // Đưa dữ liệu đã lưu về đúng cấu trúc hiện tại

    function reconcile(stored) {

        const base =
            stored &&
            Object.keys(seed).every(k => Array.isArray(stored[k]))
                ? stored
                : seed;

        const migrated = base.schema !== SCHEMA;

        const next = { ...base, schema: SCHEMA };

        // Tài khoản: sửa tên chủ salon cũ
        next.users = base.users.map(user =>
            /DOTH/i.test(user.name || "") && user.userId === "U005"
                ? {
                    ...user,
                    name: "Chủ JUNO HAIR STUDIO",
                    email: "juno@example.test"
                }
                : user
        );

        // Salon: luôn lấy tên/địa chỉ từ catalog, giữ trạng thái đã đặt
        if (catalogSalons.length) {

            const byCode = new Map(
                base.salons.map(salon => [salon.salonId, salon])
            );

            next.salons = catalogSalons.map(salon => {

                const old = byCode.get(salon.salonId);

                const keep = old && (
                    !migrated ||
                    ["S001", "S002"].includes(salon.salonId)
                );

                return {
                    ...salon,
                    ownerId:
                        (keep ? old.ownerId : null) ??
                        ownerOf[salon.salonId] ??
                        null,
                    status: keep ? old.status : "active"
                };
            });
        }

        // Đánh giá: dữ liệu mẫu cũ bị thay bằng đánh giá thật
        next.reviews = collectReviews(migrated ? [] : base.reviews);

        return next;
    }

    function saveQuiet(next) {

        try {
            localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // Không lưu được thì vẫn hiển thị dữ liệu trong phiên này
        }
    }

    let data = reconcile(read(key, null));

    saveQuiet(data);

    // Cập nhật đánh giá mới khách vừa gửi mỗi khi mở tab liên quan

    function refreshReviews() {

        data = {
            ...data,
            reviews: collectReviews(data.reviews)
        };

        saveQuiet(data);
    }

    // Kiểm tra tài khoản đang đăng nhập

    const self = user =>
        (
            Boolean(session.email) &&
            String(user.email || "").toLowerCase() ===
            String(session.email).toLowerCase()
        ) ||
        (
            session.userId != null &&
            String(user.userId) === String(session.userId)
        );

    // Chống chèn HTML từ dữ liệu nhập vào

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

    // Tên salon thật và nhãn điểm sao dùng cho bộ lọc

    data.salons.forEach(salon => {
        labels[salon.salonId] = salon.name;
    });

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
            "Tạo và cập nhật nội dung dành cho khách hàng."
        ],

        reviews: [
            "Kiểm duyệt đánh giá",
            "Xem nội dung đánh giá và ẩn những đánh giá vi phạm."
        ],

        hairModels: [
            "Kiểm duyệt tin tuyển mẫu",
            "Duyệt / từ chối / đóng tin tuyển mẫu tóc của salon (dữ liệu thật từ MySQL)."
        ],

        revenue: [
            "Doanh thu",
            "Lọc theo ngày, tháng, năm và từng salon · PayOS tính khi paid, tiền mặt tính khi completed."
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

        timer = setTimeout(async () => {
            $("toast").classList.remove("show");
        }, 3000);
    }

    // ==========================================
    // 6. LƯU, CẬP NHẬT & XÓA DỮ LIỆU
    // ==========================================

    function commit(next) {

        try {

            localStorage.setItem(
                key,
                JSON.stringify(next)
            );

            data = next;

            render();

            notify("Đã lưu thay đổi.");

            return true;

        } catch {

            notify(
                "Không thể lưu dữ liệu. Kiểm tra bộ nhớ trình duyệt."
            );

            return false;
        }
    }

    // Cập nhật dữ liệu

    function update(group, id, patch) {

        return commit({

            ...data,

            [group]: data[group].map(item =>

                String(item[ids[group]]) === String(id)

                    ? {
                        ...item,
                        ...patch
                    }

                    : item
            )
        });
    }

    // Xóa dữ liệu

    function remove(group, id) {

        const confirmed = confirm(
            "Bạn có chắc muốn xóa nội dung này?"
        );

        if (!confirmed) {
            return;
        }

        commit({

            ...data,

            [group]: data[group].filter(item =>
                String(item[ids[group]]) !== String(id)
            )
        });
    }

    // ==========================================
    // 7. COMPONENT GIAO DIỆN DÙNG CHUNG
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

                ${opts(
                    values,
                    filters[tab]?.[field]
                )}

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
                                <th scope="col">
                                    ${esc(header)}
                                </th>
                            `).join("")}
                        </tr>
                    </thead>

                    <tbody>

                        ${rows.length

                            ? rows.map(row => `

                                <tr>
                                    ${row.map(cell => `
                                        <td>${cell}</td>
                                    `).join("")}
                                </tr>

                            `).join("")

                            : `
                                <tr>
                                    <td
                                        colspan="${headers.length}"
                                        class="empty"
                                    >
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
    // 8. TÌM KIẾM VÀ LỌC DỮ LIỆU
    // ==========================================

    function matching() {

        const currentFilters = filters[tab] || {};

        return data[tab].filter(item =>

            Object.entries(currentFilters).every(
                ([key, value]) => {

                    if (!value) {
                        return true;
                    }

                    if (key === "q") {

                        return Object.values(item)
                            .join(" ")
                            .toLocaleLowerCase("vi")
                            .includes(
                                value.toLocaleLowerCase("vi")
                            );
                    }

                    return String(item[key]) === value;
                }
            )
        );
    }

    // ==========================================
    // 9. RENDER DANH SÁCH TÀI KHOẢN
    // ==========================================

    function renderUsers(list) {

        const headers = [
            "Mã",
            "Tài khoản",
            "Vai trò",
            "Trạng thái",
            "Thao tác"
        ];

        const rows = list.map(user => [

            esc(user.userId),

            `
                <b>${esc(user.name)}</b>
                <small>${esc(user.email)}</small>
            `,

            esc(labels[user.role] || user.role),

            status(user.status),

            self(user)

                ? "Tài khoản hiện tại"

                : `
                    <div class="actions">

                        ${btn(
                            "editUser",
                            user.userId,
                            "Đổi vai trò"
                        )}

                        ${btn(
                            "toggleUser",
                            user.userId,
                            user.status === "locked"
                                ? "Mở khóa"
                                : "Khóa",
                            user.status === "locked"
                                ? "outline"
                                : "danger"
                        )}

                    </div>
                `
        ]);

        return table(headers, rows);
    }

    // ==========================================
    // 10. RENDER DANH SÁCH SALON
    // ==========================================

    function renderSalons(list) {

        const headers = [
            "Mã",
            "Salon",
            "Khu vực",
            "Loại hình",
            "Trạng thái",
            "Thao tác"
        ];

        const rows = list.map(salon => [

            esc(salon.salonId),

            `
                <b>${esc(salon.name)}</b>
                <small>${esc(salon.address)}</small>
            `,

            esc(salon.district),

            esc(labels[salon.type] || salon.type),

            status(salon.status),

            `
                <div class="actions">

                    ${btn(
                        "viewSalon",
                        salon.salonId,
                        "Chi tiết"
                    )}

                    ${btn(
                        "toggleSalon",
                        salon.salonId,

                        salon.status === "pending"
                            ? "Phê duyệt"

                            : salon.status === "locked"
                                ? "Mở khóa"
                                : "Khóa",

                        salon.status === "active"
                            ? "danger"
                            : "primary"
                    )}

                </div>
            `
        ]);

        return table(headers, rows);
    }

    // ==========================================
    // 11. RENDER DANH SÁCH BLOG
    // ==========================================

    function renderBlogs(list) {

        const headers = [
            "Mã",
            "Bài viết",
            "Danh mục",
            "Ngày tạo",
            "Trạng thái",
            "Thao tác"
        ];

        const rows = list.map(blog => [

            esc(blog.blogId),

            `<b>${esc(blog.title)}</b>`,

            esc(blog.category),

            esc(blog.createdAt),

            status(blog.status),

            `
                <div class="actions">

                    ${btn(
                        "editBlog",
                        blog.blogId,
                        "Sửa"
                    )}

                    ${btn(
                        "deleteBlog",
                        blog.blogId,
                        "Xóa",
                        "danger"
                    )}

                </div>
            `
        ]);

        return table(headers, rows);
    }

    // ==========================================
    // 12. RENDER DANH SÁCH ĐÁNH GIÁ
    // (chỉ xem nội dung và ẩn / hiện lại đánh giá vi phạm)
    // ==========================================

    const stars = rating =>
        "★".repeat(Math.max(0, Math.min(5, Number(rating) || 0))) +
        "☆".repeat(5 - Math.max(0, Math.min(5, Number(rating) || 0)));

    function renderReviews(list) {

        const headers = [
            "Khách hàng / Salon",
            "Đánh giá",
            "Nội dung",
            "Trạng thái",
            "Thao tác"
        ];

        const rows = list.map(review => [

            `
                <b>${esc(review.userName)}</b>
                <small>${esc(salonName(review.salonId))}</small>
            `,

            `
                <span class="stars ${review.rating <= 2 ? "low" : ""}"
                      aria-label="${esc(review.rating)} trên 5 sao">
                    ${stars(review.rating)}
                </span>
                <small>${esc(review.rating)}/5</small>
            `,

            `
                ${esc(review.content)}
                <small>${esc(review.createdAt)}</small>
            `,

            status(review.status),

            `
                <div class="actions">

                    ${btn(
                        "viewReview",
                        review.reviewId,
                        "Xem"
                    )}

                    ${review.status === "visible"

                        ? btn(
                            "toggleReview",
                            review.reviewId,
                            "Ẩn",
                            "danger"
                        )

                        : btn(
                            "toggleReview",
                            review.reviewId,
                            "Hiện lại",
                            "primary"
                        )
                    }

                </div>
            `
        ]);

        return table(headers, rows);
    }

    // ==========================================
    // 13. RENDER BẢNG THEO TAB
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

        $("count").textContent =
            `${list.length} / ${data[tab].length} kết quả`;
    }

    // ==========================================
    // 14. DỮ LIỆU LỊCH HẸN & DOANH THU TOÀN SÀN
    // ==========================================

    // Lịch hẹn của từng salon được Salon Owner lưu ở key:
    // salonbook.salon.<salonId>.bookings.v1
    const BOOKING_KEY = /^salonbook\.salon\.(\d+)\.bookings\.v1$/;

    const pad = value => String(value).padStart(2, "0");

    const money = value =>
        Number(value || 0).toLocaleString("vi-VN") + " ₫";

    // 1.400.000 -> 1,4tr · 350.000 -> 350k (giống trang Chủ Salon)

    function shortMoney(value) {

        const number = Number(value || 0);

        if (number >= 1000000) {

            return (number / 1000000)
                .toFixed(number % 1000000 === 0 ? 0 : 1)
                .replace(".", ",") + "tr";
        }

        if (number >= 1000) {
            return Math.round(number / 1000) + "k";
        }

        return String(number);
    }

    function localISO(date = new Date()) {

        return `${date.getFullYear()}-` +
            `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function daysAgoISO(days) {

        const date = new Date();

        date.setDate(date.getDate() - days);

        return localISO(date);
    }

    // Tên salon thật: ưu tiên catalog trên website, không dùng mã dự phòng

    function salonName(salonId) {

        const numeric = String(salonId).replace(/^S0*/, "");

        return (
            catalog.find(item => String(item.id) === numeric)?.name ||
            data.salons.find(
                salon => salon.salonId === salonCode(numeric)
            )?.name ||
            `Salon #${numeric}`
        );
    }

    // Số tiền của một lịch hẹn: ưu tiên "total" (đã trừ voucher),
    // nếu không có thì cộng giá các dịch vụ đã chọn.

    function bookingAmount(booking, services) {

        if (
            booking.total !== undefined &&
            booking.total !== null &&
            booking.total !== "" &&
            Number.isFinite(Number(booking.total))
        ) {
            return Number(booking.total);
        }

        const serviceIds = Array.isArray(booking.serviceIds) &&
            booking.serviceIds.length
            ? booking.serviceIds
            : [booking.serviceId];

        return serviceIds.reduce((sum, serviceId) => {

            const service = services.find(item =>
                String(item.serviceId || item.id) === String(serviceId)
            );

            return sum + Number(service?.price || 0);

        }, 0);
    }

    // Tên dịch vụ: lấy từ danh mục dịch vụ của salon nếu lịch không lưu sẵn

    function serviceNames(booking, services) {

        const serviceIds = Array.isArray(booking.serviceIds) &&
            booking.serviceIds.length
            ? booking.serviceIds
            : [booking.serviceId];

        return serviceIds.map(serviceId =>

            (Array.isArray(services) ? services : []).find(item =>
                String(item.serviceId || item.id) === String(serviceId)
            )?.name

        ).filter(Boolean).join(", ");
    }

    function isRevenue(method, paymentStatus, status) {

        return (
            (method === "payos" && paymentStatus === "paid") ||
            (method === "cash" && status === "completed")
        );
    }

    function loadBookings() {

        const rows = [];

        for (let i = 0; i < localStorage.length; i += 1) {

            const storageKey = localStorage.key(i) || "";

            const match = BOOKING_KEY.exec(storageKey);

            if (!match) {
                continue;
            }

            const salonId = Number(match[1]);

            const list = read(storageKey, []);

            if (!Array.isArray(list)) {
                continue;
            }

            const services = read(
                `salonbook.salon.${salonId}.services.v1`,
                []
            );

            list.forEach(booking => {

                const status = booking.status || "confirmed";

                const method =
                    booking.payment_method === "payos" ? "payos" : "cash";

                const paymentStatus = booking.payment_status || "";

                rows.push({
                    id: String(booking.bookingId || booking.id || ""),
                    salonId,
                    date: String(booking.date || "").slice(0, 10),
                    status,
                    method,
                    paymentStatus,
                    // Quy tắc giống trang Chủ Salon:
                    // PayOS tính khi paid; tiền mặt tính khi completed.
                    counted: isRevenue(method, paymentStatus, status),
                    customer: booking.customerName ||
                        booking.customer || "—",
                    service: booking.serviceName || booking.service ||
                        serviceNames(booking, services) || "—",
                    amount: bookingAmount(
                        booking,
                        Array.isArray(services) ? services : []
                    )
                });
            });
        }

        return rows;
    }

    // Dữ liệu mẫu (dựa trên dịch vụ và giá thật của các salon) để minh họa
    // khi chưa có lịch nào đạt điều kiện tính doanh thu. Cố định theo seed
    // nên mỗi lần tải lại biểu đồ không bị đổi số.

    function sampleBookings() {

        const pool = catalog.filter(salon =>
            Array.isArray(salon.servicesList) &&
            salon.servicesList.length
        );

        if (!pool.length) {
            return [];
        }

        let state = 20261206;

        const random = () => {

            state = (state + 0x6D2B79F5) | 0;

            let t = Math.imul(state ^ (state >>> 15), 1 | state);

            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };

        const rows = [];

        // 300 lịch đã hoàn thành trong ~14 tháng gần nhất;
        // salon đầu danh sách đông khách hơn để bảng xếp hạng có chênh lệch.

        for (let i = 0; i < 300; i += 1) {

            const salon = pool[
                Math.floor(random() * random() * pool.length)
            ];

            const service = salon.servicesList[
                Math.floor(random() * salon.servicesList.length)
            ];

            const method = random() < 0.5 ? "payos" : "cash";

            rows.push({
                id: `MAU-${String(i + 1).padStart(3, "0")}`,
                salonId: salon.id,
                date: daysAgoISO(Math.floor(random() * 430)),
                status: "completed",
                method,
                paymentStatus: method === "payos" ? "paid" : "unpaid",
                counted: true,
                customer: "Khách hàng mẫu",
                service: service.name,
                amount: service.price
            });
        }

        // Lịch sắp tới (chưa tính doanh thu)

        for (let i = 0; i < 8; i += 1) {

            const salon = pool[Math.floor(random() * pool.length)];

            const service = salon.servicesList[
                Math.floor(random() * salon.servicesList.length)
            ];

            const method = random() < 0.5 ? "payos" : "cash";

            const confirmed = i % 3 !== 0;

            rows.push({
                id: `MAU-${String(201 + i)}`,
                salonId: salon.id,
                date: daysAgoISO(-(1 + Math.floor(random() * 10))),
                status: confirmed ? "confirmed" : "pending",
                method,
                paymentStatus: method === "payos" ? "pending" : "unpaid",
                counted: false,
                customer: "Khách hàng mẫu",
                service: service.name,
                amount: service.price
            });
        }

        return rows;
    }

    // Lịch hẹn thật nếu đã có đơn đạt điều kiện, nếu chưa thì dữ liệu mẫu

    function getRows() {

        const real = loadBookings();

        if (real.some(row => row.counted)) {
            return { rows: real, usingSample: false };
        }

        return { rows: sampleBookings(), usingSample: true };
    }

    const sumOf = list =>
        list.reduce((total, row) => total + row.amount, 0);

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

    // Biểu đồ cột dùng chung (cùng kiểu với trang Chủ Salon)
    // items: [{ label, title, value, drill? , current? }]

    function barChart(items, format, options = {}) {

        const max = Math.max(1, ...items.map(item => item.value));

        const dense = items.length > 14;

        const cols = items.map(item => {

            const percent = item.value > 0
                ? Math.max(8, Math.round(item.value / max * 100))
                : 3;

            // Biểu đồ nhiều cột chỉ ghi số trên cột cao nhất cho đỡ rối
            const showValue = item.value > 0 &&
                (!dense || item.value === max);

            const inner = `
                <span class="bar-val">
                    ${showValue ? esc(format(item.value)) : ""}
                </span>
                <div class="bar-fill ${options.gold ? "gold" : ""}
                     ${item.current ? "current" : ""}"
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

                : `
                    <div class="bar-col" title="${esc(tip)}">
                        ${inner}
                    </div>
                `;

        }).join("");

        const axis = items.map(item =>
            `<span title="${esc(item.title)}">${esc(item.axis ?? item.label)}</span>`
        ).join("");

        return `
            <div class="bar-chart ${options.tall ? "tall" : ""}">
                ${cols}
            </div>
            <div class="bar-axis">${axis}</div>
        `;
    }

    // ==========================================
    // 14a. TỔNG QUAN HỆ THỐNG (dashboard)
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

        // Theo ngày: 14 ngày gần nhất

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

        const { rows, usingSample } = getRows();

        const todayISO = localISO();

        const monthPrefix = todayISO.slice(0, 7);

        const yearPrefix = todayISO.slice(0, 4);

        const live = rows.filter(row => row.status !== "cancelled");

        // Doanh thu tháng này

        const monthRows = rows.filter(row =>
            row.counted && row.date.startsWith(monthPrefix)
        );

        const monthRevenue = sumOf(monthRows);

        const monthPayos = sumOf(
            monthRows.filter(row => row.method === "payos")
        );

        const monthCash = monthRevenue - monthPayos;

        const expected = sumOf(rows.filter(row =>
            !row.counted &&
            ["confirmed", "pending"].includes(row.status) &&
            row.date >= todayISO
        ));

        // Lịch hẹn

        const completedCount = live.filter(
            row => row.status === "completed"
        ).length;

        const confirmedCount = live.filter(
            row => row.status === "confirmed"
        ).length;

        const pendingCount = live.filter(
            row => row.status === "pending"
        ).length;

        const donePct = live.length
            ? Math.round(completedCount / live.length * 100)
            : 0;

        // Salon

        const salonCount = status =>
            data.salons.filter(salon => salon.status === status).length;

        const activeSalons = salonCount("active");

        const activePct = data.salons.length
            ? Math.round(activeSalons / data.salons.length * 100)
            : 0;

        // Tài khoản

        const userCount = role =>
            data.users.filter(user => user.role === role).length;

        const lockedUsers = data.users.filter(
            user => user.status === "locked"
        ).length;

        // Đánh giá & blog

        const visibleReviews = data.reviews.filter(
            review => review.status === "visible"
        );

        const hiddenReviews = data.reviews.length - visibleReviews.length;

        const lowReviews = visibleReviews.filter(
            review => review.rating <= 2
        ).length;

        const average = visibleReviews.length
            ? (
                visibleReviews.reduce(
                    (total, review) => total + review.rating, 0
                ) / visibleReviews.length
            ).toFixed(1)
            : "—";

        const draftBlogs = data.blogs.filter(
            blog => blog.status === "draft"
        ).length;

        // Biểu đồ

        const series = overviewSeries(rows, ovMode);

        const countItems = series.map(item => ({
            ...item,
            value: item.count
        }));

        const periodTotal = series.reduce(
            (total, item) => total + item.value, 0
        );

        const periodCount = series.reduce(
            (total, item) => total + item.count, 0
        );

        // Top salon theo doanh thu năm nay

        const yearRows = rows.filter(row =>
            row.counted && row.date.startsWith(yearPrefix)
        );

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

        // Danh sách ngắn

        const recentBookings = rows
            .filter(row => row.counted)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 6);

        const upcoming = rows
            .filter(row =>
                !row.counted &&
                ["confirmed", "pending"].includes(row.status) &&
                row.date >= todayISO
            )
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 5);

        const recentReviews = data.reviews.slice(0, 4);

        const reminders = [
            ["salons", "Salon chờ phê duyệt", `${salonCount("pending")} salon`],
            ["users", "Tài khoản đang bị khóa", `${lockedUsers} tài khoản`],
            ["reviews", "Đánh giá 1–2★ cần xem", `${lowReviews} đánh giá`],
            ["reviews", "Đánh giá đang bị ẩn", `${hiddenReviews} đánh giá`],
            ["blogs", "Blog đang ở bản nháp", `${draftBlogs} bài`]
        ];

        $("content").innerHTML = `

            ${usingSample ? `
                <p class="rev-note">
                    Chưa có lịch hẹn nào đạt điều kiện tính doanh thu.
                    Số liệu lịch hẹn và doanh thu bên dưới là
                    <strong>dữ liệu mẫu</strong> để minh họa.
                </p>
            ` : ""}

            <!-- HÀNG CHỈ SỐ CHÍNH -->

            <div class="kpi-row">

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Doanh thu tháng này</div>
                        <div class="kpi-main-num">${money(monthRevenue)}</div>
                        <div class="kpi-sub">
                            ${monthRows.length} đơn · dự kiến
                            +${shortMoney(expected)}
                        </div>
                    </div>
                    <div class="kpi-breakdown">
                        <div class="kpi-line">
                            <span>PayOS (paid)</span>
                            <strong>${shortMoney(monthPayos)}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Tiền mặt (done)</span>
                            <strong>${shortMoney(monthCash)}</strong>
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Lịch hẹn toàn sàn</div>
                        <div class="kpi-main-num">${live.length} đơn</div>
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
                        <div class="kpi-main-num">${data.salons.length} salon</div>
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
                        <div class="kpi-main-num">${data.users.length}</div>
                        <div class="kpi-sub">
                            TB ${average}★ · ${visibleReviews.length} đánh giá
                        </div>
                    </div>
                    <div class="kpi-breakdown">
                        <div class="kpi-line">
                            <span>Khách hàng</span>
                            <strong>${userCount("customer")}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Chủ salon</span>
                            <strong>${userCount("salon_owner")}</strong>
                        </div>
                        <div class="kpi-line">
                            <span>Quản trị viên</span>
                            <strong>${userCount("admin")}</strong>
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
                            ${barChart(
                                series.map(item => ({ ...item })),
                                shortMoney,
                                { gold: true }
                            )}
                        </div>

                    </div>

                    <div class="charts-pair">

                        <div class="panel">
                            <div class="card-head">
                                <h2>Top salon năm ${yearPrefix}</h2>
                                <button type="button"
                                        class="outline small"
                                        data-go="revenue">
                                    Chi tiết doanh thu →
                                </button>
                            </div>

                            ${topSalons.length ? topSalons.map(item => `
                                <div class="top-salon">
                                    <div class="top-salon-line">
                                        <strong>${esc(salonName(item.salonId))}</strong>
                                        <span>${shortMoney(item.value)}</span>
                                    </div>
                                    <span class="rev-share">
                                        <i style="width: ${item.share}%"></i>
                                    </span>
                                    <small class="muted">
                                        ${item.count} lịch · ${item.share.toFixed(1)}%
                                    </small>
                                </div>
                            `).join("") : `
                                <p class="muted">Chưa có doanh thu trong năm nay.</p>
                            `}
                        </div>

                        <div class="panel">
                            <div class="card-head">
                                <h2>Đánh giá mới</h2>
                                <button type="button"
                                        class="outline small"
                                        data-go="reviews">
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
                                        ${esc(salonName(review.salonId))}
                                        · ${esc(review.createdAt)}
                                        ${review.status === "hidden" ? " · Đã ẩn" : ""}
                                    </small>
                                    <p>${esc(review.content)}</p>
                                </div>
                            `).join("") : `
                                <p class="muted">Chưa có đánh giá nào.</p>
                            `}
                        </div>

                    </div>

                    <div class="panel">

                        <div class="card-head">
                            <h2>Giao dịch tính doanh thu gần đây</h2>
                            <button type="button"
                                    class="outline small"
                                    data-go="revenue">
                                Xem tất cả →
                            </button>
                        </div>

                        ${table(
                            [
                                "Mã lịch", "Salon", "Ngày",
                                "Dịch vụ", "Thanh toán", "Số tiền"
                            ],
                            recentBookings.map(row => [
                                esc(row.id),
                                esc(salonName(row.salonId)),
                                formatDate(row.date),
                                esc(row.service),
                                row.method === "payos"
                                    ? "PayOS · paid"
                                    : "Tiền mặt · completed",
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
                                <button type="button"
                                        class="reminder-item"
                                        data-go="${target}">
                                    <span>${text}</span>
                                    <strong>${value}</strong>
                                </button>
                            `).join("")}
                        </div>
                    </div>

                    <div class="panel">
                        <div class="card-head">
                            <h3>Lịch hẹn sắp tới</h3>
                            <span class="pill-count">${upcoming.length}</span>
                        </div>
                        ${upcoming.length ? upcoming.map(row => `
                            <div class="upcoming-item">
                                <div>
                                    <div>
                                        <strong>${esc(salonName(row.salonId))}</strong>
                                    </div>
                                    <div class="muted small-text">
                                        ${esc(row.service)} · ${formatDate(row.date)}
                                    </div>
                                </div>
                                ${bookingBadge(row.status)}
                            </div>
                        `).join("") : `
                            <p class="muted">Chưa có lịch sắp tới.</p>
                        `}
                    </div>

                    <div class="panel">
                        <div class="card-head">
                            <h3>Trạng thái Salon</h3>
                            <button type="button"
                                    class="outline small"
                                    data-go="salons">
                                Quản lý →
                            </button>
                        </div>

                        ${["active", "pending", "locked"].map(value => {

                            const count = salonCount(value);

                            const percentage = data.salons.length
                                ? count / data.salons.length * 100
                                : 0;

                            return `
                                <div class="status-line">
                                    <span>${labels[value]}</span>
                                    <strong>${count}</strong>
                                </div>
                                <div class="bar ${value}">
                                    <i style="width: ${percentage}%"></i>
                                </div>
                            `;

                        }).join("")}
                    </div>

                </div>

            </div>
        `;
    }

    // ==========================================
    // 14b. DOANH THU TOÀN SÀN
    // ==========================================

    const nowDate = new Date();

    // Bộ lọc: xem theo ngày (trong 1 tháng) / theo tháng (trong 1 năm) /
    // theo năm (tất cả các năm), kèm lọc theo từng salon.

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

    // Các cột của biểu đồ theo bộ lọc hiện tại

    function revSeries(counted) {

        const today = localISO();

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
                    current: iso === today
                };
            });
        }

        if (rv.mode === "month") {

            return Array.from({ length: 12 }, (_, index) => {

                const month = index + 1;

                const prefix = `${rv.year}-${pad(month)}`;

                const list = counted.filter(
                    row => row.date.startsWith(prefix)
                );

                return {
                    label: `T${month}`,
                    title: `Tháng ${month}/${rv.year}`,
                    value: sumOf(list),
                    count: list.length,
                    current: prefix === today.slice(0, 7),
                    drill: `day:${rv.year}:${month}`
                };
            });
        }

        const years = counted
            .map(row => Number(row.date.slice(0, 4)))
            .filter(Number.isFinite);

        const last = nowDate.getFullYear();

        const first = Math.min(last - 2, ...years);

        return Array.from(
            { length: last - first + 1 },
            (_, index) => {

                const year = first + index;

                const list = counted.filter(
                    row => row.date.startsWith(String(year))
                );

                return {
                    label: String(year),
                    title: `Năm ${year}`,
                    value: sumOf(list),
                    count: list.length,
                    current: year === last,
                    drill: `month:${year}:1`
                };
            }
        );
    }

    // Doanh thu của kỳ liền trước (để so sánh)

    function previousTotal(counted) {

        if (rv.mode === "day") {

            const date = new Date(rv.year, rv.month - 2, 1);

            const prefix = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

            return sumOf(
                counted.filter(row => row.date.startsWith(prefix))
            );
        }

        if (rv.mode === "month") {

            return sumOf(counted.filter(
                row => row.date.startsWith(String(rv.year - 1))
            ));
        }

        return null;
    }

    function revPresetActive(name) {

        const year = nowDate.getFullYear();

        const month = nowDate.getMonth() + 1;

        const previous = new Date(year, month - 2, 1);

        const checks = {
            thisMonth: rv.mode === "day" &&
                rv.year === year && rv.month === month,

            lastMonth: rv.mode === "day" &&
                rv.year === previous.getFullYear() &&
                rv.month === previous.getMonth() + 1,

            thisYear: rv.mode === "month" && rv.year === year,

            lastYear: rv.mode === "month" && rv.year === year - 1,

            all: rv.mode === "year"
        };

        return Boolean(checks[name]);
    }

    function applyRevPreset(name) {

        const year = nowDate.getFullYear();

        const month = nowDate.getMonth() + 1;

        if (name === "thisMonth") {
            Object.assign(rv, { mode: "day", year, month });
        }

        if (name === "lastMonth") {

            const previous = new Date(year, month - 2, 1);

            Object.assign(rv, {
                mode: "day",
                year: previous.getFullYear(),
                month: previous.getMonth() + 1
            });
        }

        if (name === "thisYear") {
            Object.assign(rv, { mode: "month", year });
        }

        if (name === "lastYear") {
            Object.assign(rv, { mode: "month", year: year - 1 });
        }

        if (name === "all") {
            rv.mode = "year";
        }
    }

    function renderRevenue() {

        const { rows, usingSample } = getRows();

        const scoped = rows.filter(row =>
            rv.salon === "all" || String(row.salonId) === rv.salon
        );

        const win = revWindow();

        const inWindow = row => row.date >= win.start && row.date <= win.end;

        const countedAll = scoped.filter(row => row.counted);

        const completed = countedAll.filter(inWindow);

        const upcoming = scoped.filter(row =>
            !row.counted &&
            ["confirmed", "pending"].includes(row.status) &&
            inWindow(row)
        );

        const total = sumOf(completed);

        const expected = sumOf(upcoming);

        const average = completed.length
            ? Math.round(total / completed.length)
            : 0;

        const payos = completed.filter(row => row.method === "payos");

        const cash = completed.filter(row => row.method === "cash");

        // So sánh với kỳ trước

        const previous = previousTotal(countedAll);

        let delta = "";

        if (previous !== null) {

            if (previous > 0) {

                const change = (total - previous) / previous * 100;

                delta = ` · ${change >= 0 ? "▲" : "▼"} ` +
                    `${Math.abs(change).toFixed(0)}% so với ` +
                    (rv.mode === "day" ? "tháng trước" : "năm trước");

            } else if (total > 0) {
                delta = " · kỳ trước chưa có doanh thu";
            }
        }

        const series = revSeries(countedAll);

        const peak = series.reduce(
            (best, item) => item.value > best.value ? item : best,
            { value: 0 }
        );

        // Danh sách năm để chọn

        const years = new Set([nowDate.getFullYear(), rv.year]);

        rows.forEach(row => {

            const year = Number(row.date.slice(0, 4));

            if (Number.isFinite(year) && year > 2000) {
                years.add(year);
            }
        });

        const yearOptions = [...years].sort((a, b) => b - a);

        // Doanh thu theo salon (theo bộ lọc)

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

        const recent = [...completed]
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 8);

        const salonOptions = catalog.length
            ? catalog.map(item => [String(item.id), item.name])
            : data.salons.map(salon => [
                salon.salonId.replace(/^S0*/, ""),
                salon.name
            ]);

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

        const salonLabel = rv.salon === "all"
            ? "Tất cả salon"
            : salonName(rv.salon);

        $("content").innerHTML = `

            ${usingSample ? `
                <p class="rev-note">
                    Chưa có đơn nào đạt điều kiện tính doanh thu (PayOS paid hoặc tiền mặt completed).
                    Đang hiển thị <strong>dữ liệu mẫu</strong> để minh họa.
                </p>
            ` : ""}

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
                                        <option value="${index + 1}"
                                            ${rv.month === index + 1 ? "selected" : ""}>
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
                                        <option value="${year}"
                                            ${rv.year === year ? "selected" : ""}>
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
                                    <option value="${esc(id)}"
                                        ${rv.salon === id ? "selected" : ""}>
                                        ${esc(name)}
                                    </option>
                                `).join("")}
                            </select>
                        </label>

                        <button type="button"
                                class="outline"
                                id="revRefresh">
                            ↻ Làm mới
                        </button>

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
                        <div class="kpi-title">Tổng doanh thu hợp lệ</div>
                        <div class="kpi-main-num">${money(total)}</div>
                        <div class="kpi-sub">
                            ${completed.length} đơn · TB ${money(average)}${esc(delta)}
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Doanh thu PayOS (paid)</div>
                        <div class="kpi-main-num">${money(sumOf(payos))}</div>
                        <div class="kpi-sub">${payos.length} đơn đã thanh toán</div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div>
                        <div class="kpi-title">Tiền mặt (completed)</div>
                        <div class="kpi-main-num">${money(sumOf(cash))}</div>
                        <div class="kpi-sub">${cash.length} đơn đã hoàn thành</div>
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
                        ${rv.mode === "day"
                            ? ""
                            : " Bấm vào một cột để xem chi tiết."}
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
                            <span class="rev-share">
                                <i style="width: ${item.share}%"></i>
                            </span>
                            <small class="muted">
                                ${money(item.value)} · ${item.count} lịch ·
                                ${item.share.toFixed(1)}%
                            </small>
                        </div>
                    `).join("") : `
                        <p class="muted">
                            Chưa có doanh thu trong khoảng thời gian này.
                        </p>
                    `}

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
                                    <th>Dịch vụ</th>
                                    <th>Khách hàng</th>
                                    <th>Thanh toán</th>
                                    <th class="rev-num">Số tiền</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${recent.map(row => `
                                    <tr>
                                        <td>${esc(row.id)}</td>
                                        <td>${esc(salonName(row.salonId))}</td>
                                        <td>${formatDate(row.date)}</td>
                                        <td>${esc(row.service)}</td>
                                        <td>${esc(row.customer)}</td>
                                        <td>${row.method === "payos"
                                            ? "PayOS · paid"
                                            : "Tiền mặt · completed"}</td>
                                        <td class="rev-num">
                                            ${money(row.amount)}
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                ` : `
                    <p class="empty">
                        Chưa có đơn nào đạt điều kiện tính doanh thu trong khoảng thời gian này.
                    </p>
                `}

            </div>
        `;
    }

    // ==========================================
    // 15. RENDER GIAO DIỆN CHÍNH
    // ==========================================

    function render() {

        $("heading").textContent = names[tab][0];

        $("subtitle").textContent = names[tab][1];

        if ($("crumb")) {

            $("crumb").textContent =
                "SalonBook / Quản trị hệ thống / " + names[tab][0];
        }

        document.querySelectorAll("[data-tab]")
            .forEach(button => {

                const selected =
                    button.dataset.tab === tab;

                button.classList.toggle(
                    "selected",
                    selected
                );

                if (selected) {

                    button.setAttribute(
                        "aria-current",
                        "page"
                    );

                } else {

                    button.removeAttribute(
                        "aria-current"
                    );
                }
            });

        // Lấy thêm đánh giá khách vừa gửi trên trang salon

        if (tab === "overview" || tab === "reviews") {

            refreshReviews();
        }

        if (tab === "overview") {

            renderOverview();

            return;
        }

        if (tab === "revenue") {

            renderRevenue();

            return;
        }

        // DY15 / BUG11: kiểm duyệt tin tuyển mẫu qua API Laravel (js/admin-hairmodels.js)
        if (tab === "hairModels") {

            if (window.AdminHairModels) {
                window.AdminHairModels.render($("content"));
            } else {
                $("content").innerHTML = "<p>Không tải được module kiểm duyệt tin tuyển mẫu.</p>";
            }

            return;
        }

        let extra = "";

        // Bộ lọc tài khoản

        if (tab === "users") {

            extra =

                select(
                    "role",
                    [
                        "customer",
                        "salon_owner",
                        "admin"
                    ],
                    "Tất cả vai trò"
                )

                +

                select(
                    "status",
                    [
                        "active",
                        "locked"
                    ],
                    "Tất cả trạng thái"
                );
        }

        // Bộ lọc salon

        if (tab === "salons") {

            const districts = [
                ...new Set(
                    data.salons.map(
                        salon => salon.district
                    )
                )
            ];

            extra =

                select(
                    "district",
                    districts,
                    "Tất cả khu vực"
                )

                +

                select(
                    "type",
                    [
                        "male",
                        "female",
                        "unisex"
                    ],
                    "Tất cả loại hình"
                )

                +

                select(
                    "status",
                    [
                        "active",
                        "pending",
                        "locked"
                    ],
                    "Tất cả trạng thái"
                );
        }

        // Bộ lọc Blog

        if (tab === "blogs") {

            extra =

                select(
                    "status",
                    [
                        "draft",
                        "published"
                    ],
                    "Tất cả trạng thái"
                )

                +

                btn(
                    "addBlog",
                    "",
                    "+ Thêm bài viết",
                    "primary"
                );
        }

        // Bộ lọc đánh giá (chỉ còn hiển thị / đã ẩn)

        if (tab === "reviews") {

            extra =

                select(
                    "status",
                    [
                        "visible",
                        "hidden"
                    ],
                    "Tất cả trạng thái"
                )

                +

                select(
                    "rating",
                    ["5", "4", "3", "2", "1"],
                    "Tất cả điểm"
                )

                +

                select(
                    "salonId",
                    data.salons.map(salon => salon.salonId),
                    "Tất cả salon"
                );
        }

        $("content").innerHTML = `

            <div class="panel">

                ${toolbar(extra)}

                <p id="count" class="muted"></p>

                <div id="rows"></div>

            </div>
        `;

        renderRows();
    }

    // ==========================================
    // 16. CHUYỂN TAB SIDEBAR
    // ==========================================

    function go(nextTab) {

        if (!Object.hasOwn(names, nextTab)) {
            return;
        }

        tab = nextTab;

        $("sidebar").classList.remove("open");

        $("menu").setAttribute(
            "aria-expanded",
            "false"
        );

        render();
    }

    // ==========================================
    // 17. MODAL & FORM
    // ==========================================

    function modal(title, fields, save = null) {

        $("modalTitle").textContent = title;

        $("fields").innerHTML = fields;

        $("saveModal").hidden = !save;

        editing = save;

        $("modal").showModal();
    }

    function field(
        label,
        name,
        value = "",
        type = "text"
    ) {

        return `

            <label>

                ${esc(label)}

                <input
                    name="${name}"
                    type="${type}"
                    value="${esc(value)}"
                    required
                >

            </label>
        `;
    }

    function choice(label, name, values, value) {

        return `

            <label>

                ${esc(label)}

                <select name="${name}">

                    ${opts(values, value)}

                </select>

            </label>
        `;
    }

    // ==========================================
    // 18. THÊM & CHỈNH SỬA BLOG
    // ==========================================

    function blogForm(blog) {

        const title = blog

            ? "Chỉnh sửa bài viết"

            : "Thêm bài viết";

        const fields =

            field(
                "Tiêu đề",
                "title",
                blog?.title
            )

            +

            field(
                "Danh mục",
                "category",
                blog?.category
            )

            +

            `

                <label>

                    Nội dung

                    <textarea
                        name="content"
                        required
                    >${esc(blog?.content)}</textarea>

                </label>
            `

            +

            choice(
                "Trạng thái",
                "status",
                ["draft", "published"],
                blog?.status || "draft"
            );

        modal(title, fields, values => {

            if (
                !values.title.trim() ||
                !values.category.trim() ||
                !values.content.trim()
            ) {

                notify("Vui lòng nhập đầy đủ nội dung.");

                return false;
            }

            const patch = {

                title: values.title.trim(),

                category: values.category.trim(),

                content: values.content.trim(),

                status: values.status,

                updatedAt: today()
            };

            // Cập nhật bài viết cũ

            if (blog) {

                return update(
                    "blogs",
                    blog.blogId,
                    patch
                );
            }

            // Tạo bài viết mới

            const newBlog = {

                blogId:
                    globalThis.crypto?.randomUUID?.()
                    || "B" + Date.now(),

                authorId:
                    me?.userId
                    || session.userId
                    || null,

                createdAt: today(),

                ...patch
            };

            return commit({

                ...data,

                blogs: [
                    ...data.blogs,
                    newBlog
                ]
            });
        });
    }

    // ==========================================
    // 19. SỰ KIỆN SUBMIT MODAL
    // ==========================================

    $("editor").addEventListener(
        "submit",
        event => {

            event.preventDefault();

            const formData = Object.fromEntries(
                new FormData(event.target)
            );

            if (editing && editing(formData)) {

                $("modal").close();
            }
        }
    );

    ["closeModal", "cancelModal"].forEach(id => {

        $(id).onclick = () => {

            $("modal").close();
        };
    });

    // ==========================================
    // 20. SỰ KIỆN SIDEBAR
    // ==========================================

    $("nav").addEventListener(
        "click",
        event => {

            const button = event.target.closest(
                "[data-tab]"
            );

            if (button) {

                go(button.dataset.tab);
            }
        }
    );

    // Bấm logo: quay về Tổng quan, không rời khỏi trang quản trị

    $("brandLink")?.addEventListener(
        "click",
        event => {

            event.preventDefault();

            go("overview");

            window.scrollTo({ top: 0 });
        }
    );

    // ==========================================
    // 21. SỰ KIỆN TÌM KIẾM & LỌC
    // ==========================================

    function filter(event) {

        const key = event.target.dataset.filter;

        if (!key) {
            return;
        }

        filters[tab] ??= {};

        filters[tab][key] = event.target.value;

        renderRows();
    }

    $("content").addEventListener(
        "input",
        event => {

            if (
                event.target.matches(
                    "input[data-filter]"
                )
            ) {
                filter(event);
            }
        }
    );

    $("content").addEventListener(
        "change",
        event => {

            if (
                event.target.matches(
                    "select[data-filter]"
                )
            ) {
                filter(event);
            }
        }
    );

    // Bộ lọc của tab Doanh thu & tab chuyển chế độ biểu đồ ở Tổng quan

    $("content").addEventListener(
        "change",
        event => {

            const target = event.target;

            if (target.id === "revMonth") {
                rv.month = Number(target.value);
                renderRevenue();
            }

            if (target.id === "revYear") {
                rv.year = Number(target.value);
                renderRevenue();
            }

            if (target.id === "revSalon") {
                rv.salon = target.value;
                renderRevenue();
            }
        }
    );

    $("content").addEventListener(
        "click",
        event => {

            // Chế độ xem biểu đồ doanh thu (ngày / tháng / năm)

            const revMode = event.target.closest("[data-rev-mode] [data-mode]");

            if (revMode) {

                rv.mode = revMode.dataset.mode;

                renderRevenue();

                return;
            }

            // Chọn nhanh khoảng thời gian

            const preset = event.target.closest("[data-preset]");

            if (preset) {

                applyRevPreset(preset.dataset.preset);

                renderRevenue();

                return;
            }

            // Bấm vào cột: xem chi tiết kỳ đó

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

                renderRevenue();

                notify("Đã làm mới dữ liệu doanh thu.");

                return;
            }

            // Chế độ biểu đồ ở Tổng quan

            const ovTab = event.target.closest("[data-ov-mode] [data-mode]");

            if (ovTab) {

                ovMode = ovTab.dataset.mode;

                renderOverview();
            }
        }
    );

    // ==========================================
    // 22. XỬ LÝ CÁC THAO TÁC QUẢN TRỊ
    // ==========================================

    $("content").addEventListener(
        "click",
        event => {

            const button = event.target.closest(
                "button"
            );

            if (!button) {
                return;
            }

            // Chuyển tab từ card Tổng quan

            if (button.dataset.go) {

                go(button.dataset.go);

                return;
            }

            const {
                action,
                id
            } = button.dataset;

            if (!action) {
                return;
            }

            const item = data[tab]?.find(
                row =>
                    String(row[ids[tab]]) === id
            );

            switch (action) {

                // ==============================
                // ĐỔI VAI TRÒ TÀI KHOẢN
                // ==============================

                case "editUser":

                    if (item && !self(item)) {

                        modal(

                            "Đổi vai trò tài khoản",

                            choice(
                                "Vai trò",
                                "role",
                                [
                                    "customer",
                                    "salon_owner",
                                    "admin"
                                ],
                                item.role
                            ),

                            values => update(
                                "users",
                                id,
                                {
                                    role: values.role
                                }
                            )
                        );
                    }

                    break;

                // ==============================
                // KHÓA / MỞ KHÓA TÀI KHOẢN
                // ==============================

                case "toggleUser":

                    if (
                        item &&
                        !self(item) &&
                        confirm(
                            "Xác nhận thay đổi trạng thái tài khoản?"
                        )
                    ) {

                        update(
                            "users",
                            id,
                            {
                                status:
                                    item.status === "locked"

                                    ? "active"

                                    : "locked"
                            }
                        );
                    }

                    break;

                // ==============================
                // XEM CHI TIẾT SALON
                // ==============================

                case "viewSalon":

                    if (item) {

                        const owner = data.users.find(
                            user =>
                                user.userId === item.ownerId
                        );

                        modal(

                            "Chi tiết Salon",

                            `

                                <h3>
                                    ${esc(item.name)}
                                </h3>

                                <p>
                                    <b>Mã Salon:</b>
                                    ${esc(item.salonId)}
                                </p>

                                <p>
                                    <b>Địa chỉ:</b>
                                    ${esc(item.address)}
                                </p>

                                <p>
                                    <b>Khu vực:</b>
                                    ${esc(item.district)}
                                </p>

                                <p>
                                    <b>Loại hình:</b>
                                    ${esc(labels[item.type])}
                                </p>

                                <p>
                                    <b>Chủ salon:</b>
                                    ${esc(
                                        owner?.name
                                        || "Chưa cập nhật"
                                    )}
                                </p>

                                <p>
                                    <b>Trạng thái:</b>
                                    ${status(item.status)}
                                </p>
                            `
                        );
                    }

                    break;

                // ==============================
                // DUYỆT / KHÓA / MỞ KHÓA SALON
                // ==============================

                case "toggleSalon":

                    if (
                        item &&
                        confirm(
                            "Xác nhận thay đổi trạng thái salon?"
                        )
                    ) {

                        update(
                            "salons",
                            id,
                            {
                                status:
                                    item.status === "active"

                                    ? "locked"

                                    : "active"
                            }
                        );
                    }

                    break;

                // ==============================
                // THÊM BLOG
                // ==============================

                case "addBlog":

                    blogForm();

                    break;

                // ==============================
                // SỬA BLOG
                // ==============================

                case "editBlog":

                    if (item) {

                        blogForm(item);
                    }

                    break;

                // ==============================
                // XÓA BLOG
                // ==============================

                case "deleteBlog":

                    if (item) {

                        remove("blogs", id);
                    }

                    break;

                // ==============================
                // XEM CHI TIẾT ĐÁNH GIÁ
                // ==============================

                case "viewReview":

                    if (item) {

                        modal(

                            "Chi tiết đánh giá",

                            `

                                <p>
                                    <b>Khách hàng:</b>
                                    ${esc(item.userName)}
                                </p>

                                <p>
                                    <b>Salon:</b>
                                    ${esc(salonName(item.salonId))}
                                </p>

                                <p>
                                    <b>Điểm đánh giá:</b>
                                    <span class="stars ${item.rating <= 2 ? "low" : ""}">
                                        ${stars(item.rating)}
                                    </span>
                                    ${esc(item.rating)}/5
                                </p>

                                <p>
                                    <b>Ngày đánh giá:</b>
                                    ${esc(item.createdAt)}
                                </p>

                                <p>
                                    <b>Nội dung:</b>
                                    ${esc(item.content)}
                                </p>

                                ${status(item.status)}

                            `
                        );
                    }

                    break;

                // ==============================
                // ẨN / HIỆN LẠI ĐÁNH GIÁ VI PHẠM
                // ==============================

                case "toggleReview":

                    if (item) {

                        const hiding = item.status === "visible";

                        if (
                            hiding &&
                            !confirm(
                                "Ẩn đánh giá này khỏi trang chi tiết salon?"
                            )
                        ) {
                            break;
                        }

                        update(
                            "reviews",
                            id,
                            {
                                status: hiding ? "hidden" : "visible"
                            }
                        );
                    }

                    break;
            }
        }
    );

    // ==========================================
    // 23. MENU RESPONSIVE
    // ==========================================

    $("menu").onclick = () => {

        const opened =
            $("sidebar").classList.toggle("open");

        $("menu").setAttribute(
            "aria-expanded",
            String(opened)
        );
    };

    document.addEventListener(
        "keydown",
        event => {

            if (event.key === "Escape") {

                $("sidebar").classList.remove("open");

                $("menu").setAttribute(
                    "aria-expanded",
                    "false"
                );
            }
        }
    );

    // ==========================================
    // 24. ĐĂNG XUẤT
    // ==========================================

    $("logout").onclick = async () => {
        if (!confirm("Ban muon dang xuat?")) return;

        try {
            const tokenResponse = await fetch("/csrf-token", {
                credentials: "same-origin",
                cache: "no-store"
            });

            if (!tokenResponse.ok) {
                throw new Error("CSRF error");
            }

            const token = await tokenResponse.json();

            const response = await fetch("/logout", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json",
                    "X-CSRF-TOKEN": token.csrf_token
                }
            });

            if (!response.ok) {
                throw new Error("Logout failed");
            }

            localStorage.removeItem("currentUser");
            location.replace("/auth.html");

        } catch (error) {
            alert("Khong the dang xuat. Vui long thu lai.");
        }
    };

    // ==========================================
    // 25. KHỞI CHẠY ADMIN DASHBOARD
    // ==========================================

    $("adminName").textContent =

        session.name

        || session.fullName

        || session.email

        || "Administrator";

    const weekdays = [
        "CN", "T2", "T3", "T4", "T5", "T6", "T7"
    ];

    const now = new Date();

    if ($("todayLabel")) $("todayLabel").textContent =
        weekdays[now.getDay()] + ", " +
        String(now.getDate()).padStart(2, "0") + "/" +
        String(now.getMonth() + 1).padStart(2, "0") + "/" +
        now.getFullYear();

    render();

    document.body.hidden = false; document.getElementById("loadingMessage").hidden = true;

})();
