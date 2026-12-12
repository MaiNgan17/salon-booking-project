/*
 * SALONBOOK - CUSTOMER PROFILE
 * TH08 - Quan ly ho so
 * TH09 - Doi mat khau
 * TH10 - Lich su dat lich
 * TH11 - Huy lich
 * TH12 - Danh gia salon
 */

(async function () {
    "use strict";

    const auth = window.SalonBookAuth;
    const api = window.API;

    if (!auth || !api) {
        alert("Không tải được hệ thống.");
        return;
    }

    // Cho Laravel tra ve Session truoc khi kiem tra quyen.
    const signedIn = await auth.refreshSession();

    if (!signedIn) {
        location.replace("/auth.html?next=profile.html");
        return;
    }

    if (signedIn.role !== "customer") {
        auth.navigateAfterLogin(signedIn);
        return;
    }

    const $ = id => document.getElementById(id);

    const root = $("profile-main");

    const tabs = [
        ...document.querySelectorAll("[data-panel]")
    ];

    const statuses = {
        pending: "Đang chờ xử lý",
        confirmed: "Đã xác nhận",
        completed: "Hoàn thành",
        cancelled: "Đã hủy"
    };

    const paymentStatuses = {
        pending: "Chờ thanh toán",
        paid: "Đã thanh toán",
        failed: "Thất bại",
        cancelled: "Đã hủy giao dịch",
        expired: "Hết hạn"
    };

    let bookings = [];
    let bookingLoaded = false;
    let selectedBooking = null;

    // =========================
    // CAC HAM DUNG CHUNG
    // =========================

    function create(tag, content = "", className = "") {
        const element = document.createElement(tag);

        element.textContent =
            content == null ? "—" : String(content);

        if (className) {
            element.className = className;
        }

        return element;
    }

    function showMessage(message, success = false) {
        const element = $("profile-alert");

        if (!element) return;

        element.textContent = message;

        element.classList.toggle(
            "is-success",
            success
        );

        element.hidden = false;

        element.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function clearMessage() {
        if ($("profile-alert")) {
            $("profile-alert").hidden = true;
        }
    }

    function errorMessage(error) {
        return error?.message ||
            "Không thể thực hiện thao tác.";
    }

    function formatMoney(value) {
        if (
            value == null ||
            !Number.isFinite(Number(value))
        ) {
            return "Chưa có";
        }

        return new Intl.NumberFormat("vi-VN")
            .format(Number(value)) + " ₫";
    }

    function setBusy(form, busy) {
        form.querySelectorAll(
            'button[type="submit"]'
        ).forEach(button => {
            button.disabled = busy;
        });
    }

    function belongsToCurrentUser(booking) {
        return String(booking?.user_id) ===
            String(signedIn.id);
    }

    function paintAvatar(element) {
        if (!element) return;

        element.innerHTML = `
            <svg viewBox="0 0 24 24"
                 aria-hidden="true"
                 fill="none">

                <circle cx="12" cy="12" r="10"
                        stroke="currentColor"
                        stroke-width="1.6"/>

                <circle cx="12" cy="9" r="3.2"
                        fill="currentColor"/>

                <path
                    d="M5.6 18.4c.6-3.4 3-5.2 6.4-5.2s5.8 1.8 6.4 5.2"
                    fill="currentColor"/>

            </svg>
        `;
    }

    // =========================
    // TH08 - XEM PROFILE
    // =========================

    async function loadProfile() {
        try {
            const result = await api.get("/profile");

            const user = result.user;

            if (!user) {
                throw new Error(
                    "Không tìm thấy thông tin tài khoản."
                );
            }

            $("profile-display-name").textContent =
                user.full_name || "Khách hàng";

            $("profile-display-role").textContent =
                "Khách hàng";

            $("profile-fullname").value =
                user.full_name || "";

            $("profile-phone").value =
                user.phone || "";

            $("profile-email").value =
                user.email || "";

            const headerName = $("header-user-name");

            if (headerName) {
                headerName.textContent =
                    user.full_name || "Khách hàng";
            }

            paintAvatar($("profile-avatar"));

            paintAvatar($("profile-avatar-preview"));

        } catch (error) {
            showMessage(errorMessage(error));
        }
    }

    // Cac truong chua co ho tro tu backend.
    // Khong luu gia lap vao LocalStorage.

    [
        "profile-birthdate",
        "profile-gender",
        "profile-avatar-upload"
    ].forEach(id => {
        const element = $(id);

        if (!element) return;

        element.disabled = true;

        element.title =
            "Chức năng này chưa được backend hỗ trợ.";
    });

    // =========================
    // TH08 - CAP NHAT PROFILE
    // =========================

    $("profile-form")?.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            clearMessage();

            const form = event.currentTarget;

            const fullName =
                $("profile-fullname").value.trim();

            const email =
                $("profile-email").value
                    .trim()
                    .toLowerCase();

            const phone =
                $("profile-phone").value.trim();

            if (!fullName || !email) {
                showMessage(
                    "Vui lòng nhập họ tên và email."
                );
                return;
            }

            if (
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
                    .test(email)
            ) {
                showMessage("Email không hợp lệ.");
                return;
            }

            if (phone && !/^0\d{9}$/.test(phone)) {
                showMessage(
                    "Số điện thoại phải gồm 10 chữ số."
                );
                return;
            }

            setBusy(form, true);

            try {
                const result = await api.put(
                    "/profile",
                    {
                        full_name: fullName,
                        email: email,
                        phone: phone || null
                    }
                );

                await auth.refreshSession();

                await loadProfile();

                showMessage(
                    result.message ||
                    "Cập nhật thông tin thành công.",
                    true
                );

            } catch (error) {
                showMessage(errorMessage(error));

            } finally {
                setBusy(form, false);
            }
        }
    );

    // =========================
    // TH09 - DOI MAT KHAU
    // =========================

    $("password-form")?.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            clearMessage();

            const form = event.currentTarget;

            const values = Object.fromEntries(
                new FormData(form)
            );

            const currentPassword =
                values.currentPassword || "";

            const newPassword =
                values.newPassword || "";

            const confirmation =
                values.confirmPassword || "";

            if (
                !currentPassword ||
                !newPassword ||
                !confirmation
            ) {
                showMessage(
                    "Vui lòng nhập đủ thông tin mật khẩu."
                );
                return;
            }

            if (
                newPassword.length < 8 ||
                newPassword.length > 72
            ) {
                showMessage(
                    "Mật khẩu mới phải từ 8 đến 72 ký tự."
                );
                return;
            }

            if (newPassword !== confirmation) {
                showMessage(
                    "Mật khẩu xác nhận không khớp."
                );
                return;
            }

            if (newPassword === currentPassword) {
                showMessage(
                    "Mật khẩu mới phải khác mật khẩu cũ."
                );
                return;
            }

            setBusy(form, true);

            try {
                const result = await api.put(
                    "/profile/password",
                    {
                        current_password: currentPassword,
                        password: newPassword,
                        password_confirmation: confirmation
                    }
                );

                form.reset();

                await auth.refreshSession();

                showMessage(
                    result.message ||
                    "Đổi mật khẩu thành công.",
                    true
                );

            } catch (error) {
                showMessage(errorMessage(error));

            } finally {
                setBusy(form, false);
            }
        }
    );

    // =========================
    // TH10 - LICH SU DAT LICH
    // =========================

    function serviceText(booking) {
        const services = booking.services || [];

        if (!Array.isArray(services)) {
            return "Chưa có";
        }

        return services.map(service =>
            service.name ||
            service.service?.name ||
            "Dịch vụ"
        ).join(", ") || "Chưa có";
    }

    function paymentText(booking) {
        if (!Array.isArray(booking.payments)) {
            return "Chưa có dữ liệu thanh toán";
        }

        if (!booking.payments.length) {
            return "Chưa tạo giao dịch";
        }

        return booking.payments.map(payment =>
            paymentStatuses[payment.status] ||
            "Không rõ trạng thái"
        ).join(", ");
    }

    async function loadBookings() {
        const box = $("bookings-message");

        box.hidden = false;

        box.textContent = "Đang tải lịch hẹn…";

        try {
            let page = 1;
            let lastPage = 1;

            const allBookings = [];

            do {
                const result = await api.get(
                    "/my-bookings",
                    { page }
                );

                const items = api.items(result);

                allBookings.push(...items);

                lastPage =
                    Number(result?.last_page) || 1;

                page++;

            } while (page <= lastPage);

            bookings = allBookings.filter(
                belongsToCurrentUser
            );

            bookingLoaded = true;

            renderBookings();

        } catch (error) {
            box.textContent = errorMessage(error);
        }
    }

    function renderBookings() {
        const list = $("booking-list");
        const box = $("bookings-message");

        list.replaceChildren();

        const filter =
            $("booking-status")?.value || "all";

        const filtered = bookings.filter(booking =>
            filter === "all" ||
            booking.status === filter
        );

        box.hidden = filtered.length > 0;

        if (!filtered.length) {
            box.textContent = bookings.length
                ? "Không có lịch thuộc trạng thái này."
                : "Bạn chưa có lịch hẹn.";
        }

        filtered.forEach(booking => {
            const card = create(
                "article",
                "",
                "booking-card"
            );

            const top = create(
                "div",
                "",
                "booking-top"
            );

            top.append(
                create(
                    "h3",
                    booking.salon?.name ||
                    "Salon"
                ),

                create(
                    "span",
                    statuses[booking.status] ||
                    "Không rõ",
                    "booking-status " +
                    booking.status
                )
            );

            const meta = create(
                "div",
                "",
                "booking-meta"
            );

            [
                "Dịch vụ: " + serviceText(booking),

                "Chuyên viên: " +
                    (booking.stylist?.name ||
                    "Chưa chọn"),

                "Ngày: " +
                    (booking.booking_date || "—"),

                "Giờ: " +
                    (booking.start_time || "—"),

                "Tổng tiền: " +
                    formatMoney(booking.total_price),

                "Thanh toán: " +
                    paymentText(booking)

            ].forEach(text => {
                meta.append(create("span", text));
            });

            const button = create(
                "button",
                "Xem chi tiết",
                "profile-secondary"
            );

            button.type = "button";

            button.addEventListener(
                "click",
                () => openBooking(booking.id)
            );

            card.append(top, meta, button);

            list.append(card);
        });
    }

    $("booking-status")?.addEventListener(
        "change",
        renderBookings
    );

    // =========================
    // TH10 - CHI TIET LICH HEN
    // =========================

    async function openBooking(id) {
        try {
            const result = await api.get(
                "/my-bookings/" +
                encodeURIComponent(id)
            );

            const booking =
                result.booking || result;

            if (!belongsToCurrentUser(booking)) {
                throw new Error(
                    "Bạn không có quyền xem lịch này."
                );
            }

            selectedBooking = booking;

            const body = $("booking-dialog-body");

            body.replaceChildren();

            const rows = [
                ["Mã lịch", booking.id],

                [
                    "Salon",
                    booking.salon?.name
                ],

                [
                    "Dịch vụ",
                    serviceText(booking)
                ],

                [
                    "Chuyên viên",
                    booking.stylist?.name
                ],

                [
                    "Ngày hẹn",
                    booking.booking_date
                ],

                [
                    "Giờ bắt đầu",
                    booking.start_time
                ],

                [
                    "Tổng tiền",
                    formatMoney(booking.total_price)
                ],

                [
                    "Trạng thái lịch",
                    statuses[booking.status]
                ],

                [
                    "Thanh toán",
                    paymentText(booking)
                ]
            ];

            const dl = document.createElement("dl");

            rows.forEach(([title, value]) => {
                const row = document.createElement("div");

                row.append(
                    create("dt", title),
                    create("dd", value)
                );

                dl.append(row);
            });

            body.append(dl);

            // Backend se kiem tra dieu kien huy.
            // Neu co Payment thi khong tu huy.

            const canCancel =
                ["pending", "confirmed"]
                    .includes(booking.status) &&
                (
                    !Array.isArray(booking.payments) ||
                    booking.payments.length === 0
                );

            $("dialog-cancel-booking").hidden =
                !canCancel;

            $("dialog-message").textContent = "";

            renderReview(booking, body);

            $("booking-dialog").showModal();

        } catch (error) {
            showMessage(errorMessage(error));
        }
    }

    function closeBooking() {
        const dialog = $("booking-dialog");

        if (dialog.open) {
            dialog.close();
        }

        selectedBooking = null;
    }

    $("dialog-close")?.addEventListener(
        "click",
        closeBooking
    );

    $("dialog-dismiss")?.addEventListener(
        "click",
        closeBooking
    );

    $("booking-dialog")?.addEventListener(
        "click",
        event => {
            if (event.target === $("booking-dialog")) {
                closeBooking();
            }
        }
    );

    // =========================
    // TH11 - HUY LICH HEN
    // =========================

    $("dialog-cancel-booking")?.addEventListener(
        "click",
        async () => {
            const booking = selectedBooking;

            if (!booking) return;

            if (!belongsToCurrentUser(booking)) {
                return;
            }

            if (
                !["pending", "confirmed"]
                    .includes(booking.status)
            ) {
                return;
            }

            if (
                Array.isArray(booking.payments) &&
                booking.payments.length
            ) {
                $("dialog-message").textContent =
                    "Lịch đã phát sinh thanh toán. " +
                    "Vui lòng liên hệ hỗ trợ.";

                return;
            }

            const agreed = confirm(
                "Bạn có chắc chắn muốn hủy lịch này?"
            );

            if (!agreed) return;

            const button = $("dialog-cancel-booking");

            button.disabled = true;

            try {
                const result = await api.post(
                    "/my-bookings/" +
                    encodeURIComponent(booking.id) +
                    "/cancel"
                );

                closeBooking();

                bookingLoaded = false;

                await loadBookings();

                showMessage(
                    result.message ||
                    "Hủy lịch thành công.",
                    true
                );

            } catch (error) {
                $("dialog-message").textContent =
                    errorMessage(error);

            } finally {
                button.disabled = false;
            }
        }
    );

    // =========================
    // TH12 - DANH GIA SALON
    // =========================

    function renderReview(booking, container) {
        if (booking.status !== "completed") {
            return;
        }

        if (booking.review) {
            const section = create("section");

            section.append(
                create("h3", "Đánh giá của bạn"),

                create(
                    "p",
                    booking.review.rating + "/5 sao"
                ),

                create(
                    "p",
                    booking.review.comment || ""
                )
            );

            container.append(section);

            return;
        }

        const form = document.createElement("form");

        form.className = "profile-form";

        const heading = create(
            "h3",
            "Đánh giá salon"
        );

        const ratingLabel = create(
            "label",
            "Điểm đánh giá"
        );

        const rating = document.createElement("select");

        rating.name = "rating";
        rating.required = true;

        for (let i = 5; i >= 1; i--) {
            const option = create(
                "option",
                i + " sao"
            );

            option.value = i;

            rating.append(option);
        }

        ratingLabel.append(rating);

        const commentLabel = create(
            "label",
            "Nhận xét"
        );

        const comment = document.createElement("textarea");

        comment.name = "comment";
        comment.rows = 4;
        comment.maxLength = 2000;

        comment.placeholder =
            "Chia sẻ trải nghiệm của bạn tại salon";

        commentLabel.append(comment);

        const button = create(
            "button",
            "Gửi đánh giá",
            "profile-primary"
        );

        button.type = "submit";

        form.append(
            heading,
            ratingLabel,
            commentLabel,
            button
        );

        form.addEventListener(
            "submit",
            async event => {
                event.preventDefault();

                button.disabled = true;

                try {
                    const result = await api.post(
                        "/bookings/" +
                        encodeURIComponent(booking.id) +
                        "/review",
                        {
                            rating: Number(rating.value),
                            comment: comment.value.trim()
                        }
                    );

                    closeBooking();

                    await loadBookings();

                    showMessage(
                        result.message ||
                        "Gửi đánh giá thành công.",
                        true
                    );

                } catch (error) {
                    $("dialog-message").textContent =
                        errorMessage(error);

                } finally {
                    button.disabled = false;
                }
            }
        );

        container.append(form);
    }

    // =========================
    // CHUYEN TAB PROFILE
    // =========================

    function openPanel(name) {
        const panel = $("panel-" + name);

        if (!panel) return;

        tabs.forEach(button => {
            const active =
                button.dataset.panel === name;

            button.classList.toggle(
                "is-active",
                active
            );

            if (active) {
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

        document
            .querySelectorAll(".profile-panel")
            .forEach(section => {
                section.hidden = section !== panel;
            });

        clearMessage();

        if (
            name === "bookings" &&
            !bookingLoaded
        ) {
            loadBookings();
        }

        if (name === "notifications") {
            const box = $("notifications-message");

            if (box) {
                box.hidden = false;

                box.textContent =
                    "Chưa kết nối API thông báo.";
            }
        }

        if (name === "consultations") {
            const box = $("consultations-message");

            if (box) {
                box.hidden = false;

                box.textContent =
                    "Chưa kết nối API lịch sử tư vấn.";
            }
        }
    }

    tabs.forEach(button => {
        button.addEventListener("click", () => {
            openPanel(button.dataset.panel);
        });
    });

    // =========================
    // TH06 - DANG XUAT
    // =========================

    $("profile-logout")?.addEventListener(
        "click",
        () => auth.logout()
    );

    window.addEventListener(
        "salonbook:unauthorized",
        () => {
            location.replace(
                "/auth.html?next=profile.html"
            );
        }
    );

    // =========================
    // KHOI TAO
    // =========================

    openPanel("personal");

    await loadProfile();

    if (root) {
        root.hidden = false;
    }

})();