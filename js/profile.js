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
        location.replace((location.hostname === "philipng09.github.io" ? "/salon-booking-project/auth.html?next=profile.html" : "/auth.html?next=profile.html"));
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

    // NG29 - Kiem tra giao dich VNPAY con hieu luc.

    // NG33 - Refund information.
    async function renderRefundSection(booking, body) {
        return; // Temporarily hide customer refund section.
        if (!booking || !belongsToCurrentUser(booking)) {
            return;
        }

        const statusLabels = {
            pending: "Chờ duyệt hoàn tiền",
            processing: "Đang xử lý hoàn tiền",
            succeeded: "Đã hoàn tiền",
            failed: "Hoàn tiền chưa thành công",
            unknown: "Đang chờ xác minh",
            rejected: "Yêu cầu bị từ chối"
        };

        const hasPaidVnpay = Array.isArray(booking.payments)
            && booking.payments.some(payment =>
                (payment.method || payment.payment_method) === "vnpay"
                && payment.status === "paid"
            );

        if (!hasPaidVnpay) return;

        const section = document.createElement("section");
        section.className = "profile-refund-section";

        section.style.cssText =
            "margin-top:16px;padding:14px;border:1px solid #dce5df;" +
            "border-radius:10px;overflow-wrap:anywhere;";

        const heading = document.createElement("h3");
        heading.textContent = "Hoàn tiền VNPAY";

        const content = document.createElement("div");
        content.setAttribute("role", "status");
        content.textContent = "Đang tải thông tin hoàn tiền...";

        section.append(heading, content);
        body.append(section);

        function addRow(container, label, value) {
            const row = document.createElement("p");
            row.style.margin = "8px 0";

            const strong = document.createElement("strong");
            strong.textContent = label + ": ";

            row.append(
                strong,
                document.createTextNode(String(value ?? "-"))
            );

            container.append(row);
        }

        try {
            const response = await api.get(
                "/my-bookings/" +
                encodeURIComponent(booking.id) +
                "/refund"
            );

            // Ignore stale responses after closing or switching booking.
            if (
                selectedBooking !== booking
                || !section.isConnected
            ) {
                return;
            }

            if (!Array.isArray(response?.refunds)) {
                throw new Error("Invalid refund response.");
            }

            content.replaceChildren();

            if (response.demo_mode === true) {
                addRow(
                    content,
                    "DEMO",
                    "Giao dịch mô phỏng, không hoàn tiền thật."
                );

                heading.textContent = "Hoàn tiền VNPAY (Demo)";
            }

            if (response.refunds.length === 0) {

                if (response.demo_mode !== true) {
                    content.textContent =
                        "Chưa có yêu cầu hoàn tiền. " +
                        "Chức năng gửi yêu cầu đang được kiểm thử.";
                    return;
                }

                // NG33 - Customer Demo form

                const paid = booking.payments.filter(
                    payment => payment.status === "paid"
                );

                if (
                    booking.status !== "confirmed" ||
                    paid.length !== 1 ||
                    (paid[0].method || paid[0].payment_method)
                        !== "vnpay"
                ) {
                    addRow(
                        content,
                        "Thông báo",
                        "Lịch hẹn không đủ điều kiện hoàn tiền."
                    );
                    return;
                }

                addRow(
                    content,
                    "Số tiền hoàn dự kiến",
                    new Intl.NumberFormat("vi-VN", {
                        style: "currency",
                        currency: "VND"
                    }).format(Number(paid[0].amount))
                );

                const label = document.createElement("label");
                label.textContent = "Lý do hoàn tiền";
                label.htmlFor = "ng33-refund-reason";

                const reason = document.createElement("textarea");

                reason.id = "ng33-refund-reason";
                reason.rows = 3;
                reason.maxLength = 1000;
                reason.placeholder =
                    "Nhập lý do yêu cầu hoàn tiền...";

                reason.style.cssText =
                    "display:block;width:100%;box-sizing:border-box;" +
                    "margin:8px 0;padding:10px;border:1px solid #ccc;" +
                    "border-radius:8px;font:inherit;";

                const button = document.createElement("button");

                button.type = "button";
                button.textContent =
                    "Gửi yêu cầu hoàn tiền (Demo)";

                button.style.cssText =
                    "background:#125440;color:white;border:0;" +
                    "border-radius:8px;padding:10px 16px;" +
                    "cursor:pointer;font:inherit;";

                const message = document.createElement("p");
                message.setAttribute("role", "status");

                button.addEventListener("click", async () => {

                    if (
                        selectedBooking !== booking ||
                        !section.isConnected ||
                        button.disabled
                    ) return;

                    const value = reason.value.trim();

                    if (!value) {
                        message.textContent =
                            "Vui lòng nhập lý do hoàn tiền.";
                        return;
                    }

                    if (!confirm(
                        "Gửi yêu cầu hoàn tiền mô phỏng?"
                    )) return;

                    button.disabled = true;

                    try {
                        await api.post(
                            "/my-bookings/" +
                            encodeURIComponent(booking.id) +
                            "/refund",
                            { reason: value }
                        );

                        if (
                            selectedBooking === booking &&
                            section.isConnected
                        ) {
                            section.remove();
                            await renderRefundSection(
                                booking,
                                body
                            );
                        }

                    } catch (error) {
                        message.textContent =
                            error.message ||
                            "Không thể gửi yêu cầu.";

                        button.disabled = false;
                    }
                });

                content.append(
                    label,
                    reason,
                    button,
                    message
                );

                return;
            }

            response.refunds.forEach(refund => {
                const item = document.createElement("div");
                item.style.marginTop = "10px";

                const amount = Number(refund.amount);

                addRow(
                    item,
                    "Mã hoàn tiền",
                    "#" + refund.id
                );

                addRow(
                    item,
                    "Trạng thái",
                    statusLabels[refund.status]
                        || "Cần xác minh"
                );

                addRow(
                    item,
                    "Số tiền",
                    Number.isFinite(amount)
                        ? new Intl.NumberFormat("vi-VN", {
                            style: "currency",
                            currency: "VND"
                        }).format(amount)
                        : "-"
                );

                addRow(item, "Lý do", refund.reason);

                if (refund.requested_at) {
                    const requestedAt =
                        new Date(refund.requested_at);

                    if (!Number.isNaN(requestedAt.getTime())) {
                        addRow(
                            item,
                            "Ngày yêu cầu",
                            requestedAt.toLocaleString("vi-VN", {
                                timeZone: "Asia/Ho_Chi_Minh"
                            })
                        );
                    }
                }

                if (refund.status === "unknown") {
                    addRow(
                        item,
                        "Lưu ý",
                        "Giao dịch đang chờ xác minh. " +
                        "Vui lòng liên hệ quản trị viên."
                    );
                }

                content.append(item);
            });

        } catch (error) {
            if (
                selectedBooking === booking
                && section.isConnected
            ) {
                content.textContent =
                    "Không thể tải thông tin hoàn tiền. " +
                    "Vui lòng thử lại sau.";
            }
        }
    }

    function canResumePayment(booking) {
        if (!booking || booking.status !== "pending") {
            return false;
        }

        if (!Array.isArray(booking.payments)) {
            return false;
        }

        const now = Date.now();
        const bookingExpiry = Date.parse(booking.expires_at);

        if (!Number.isFinite(bookingExpiry) || bookingExpiry <= now) {
            return false;
        }

        if (booking.payments.length !== 1) {
            return false;
        }

        const payment = booking.payments[0];
        const paymentExpiry = Date.parse(payment.expires_at);

        return (
            payment.method === "vnpay" &&
            payment.status === "pending" &&
            payment.paid_at == null &&
            Number.isFinite(paymentExpiry) &&
            paymentExpiry > now
        );
    }
    // NG28 - Kiem tra dieu kien huy lich
    function canCancelBooking(booking) {
        if (!booking) return false;

        if (!["pending", "confirmed"].includes(booking.status)) {
            return false;
        }

        // Khong cho huy neu thieu du lieu thanh toan.
        if (!Array.isArray(booking.payments)) {
            return false;
        }

        return booking.payments.every(payment => {
            if (payment.status === "paid" || payment.paid_at != null) {
                return false;
            }

            if (
                payment.method === "cash" &&
                payment.status === "pending"
            ) {
                return true;
            }

            if (
                ["cash", "vnpay"].includes(payment.method) &&
                ["failed", "cancelled", "expired"].includes(payment.status)
            ) {
                return true;
            }

            return false;
        });
    }

    function cancellationMessage(booking) {
        if (!["pending", "confirmed"].includes(booking.status)) {
            return "";
        }

        if (!Array.isArray(booking.payments)) {
            return "Chưa có đủ dữ liệu để kiểm tra điều kiện hủy lịch.";
        }

        if (booking.payments.some(payment =>
            payment.status === "paid" || payment.paid_at != null
        )) {
            return "Lịch hẹn đã thanh toán. Vui lòng liên hệ hỗ trợ để xử lý.";
        }

        if (booking.payments.some(payment =>
            payment.method === "vnpay" &&
            payment.status === "pending"
        )) {
            return "Giao dịch VNPAY đang chờ đối soát. Chưa thể hủy lịch.";
        }

        if (!canCancelBooking(booking)) {
            return "Trạng thái thanh toán hiện tại chưa cho phép hủy lịch.";
        }

        return "";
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
            // NG28 - Dong bo dieu kien huy voi backend.
            const canCancel = canCancelBooking(booking);
            const canResume = canResumePayment(booking);
            $("dialog-cancel-booking").hidden = !canCancel;
            $("dialog-resume-payment").hidden = !canResume;
            $("dialog-message").textContent = canResume
                ? "Giao dịch VNPAY còn thời hạn. Bạn có thể tiếp tục thanh toán."
                : cancellationMessage(booking);
            renderReview(booking, body);
            void renderRefundSection(booking, body);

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
    // NG29 - TIEP TUC THANH TOAN VNPAY
    // =========================

    $("dialog-resume-payment")?.addEventListener(
        "click",
        async () => {
            const booking = selectedBooking;

            if (!booking || !belongsToCurrentUser(booking)) {
                return;
            }

            if (!canResumePayment(booking)) {
                $("dialog-resume-payment").hidden = true;

                $("dialog-message").textContent =
                    "Giao dịch đã hết hạn hoặc không còn đủ điều kiện thanh toán.";

                return;
            }

            const button = $("dialog-resume-payment");
            button.disabled = true;

            try {
                const result = await api.post(
                    "/my-bookings/" +
                    encodeURIComponent(booking.id) +
                    "/vnpay",
                    {}
                );

                if (!result?.checkout_url) {
                    throw new Error(
                        "Không tìm thấy liên kết thanh toán VNPAY."
                    );
                }

                const url = new URL(result.checkout_url);

                if (
                    url.protocol !== "https:" ||
                    url.hostname !== "sandbox.vnpayment.vn"
                ) {
                    throw new Error(
                        "Liên kết thanh toán không hợp lệ."
                    );
                }

                window.location.assign(url.href);

            } catch (error) {
                $("dialog-message").textContent =
                    errorMessage(error);

            } finally {
                button.disabled = false;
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


            // NG28 - Kiem tra lai truoc khi gui API.
            if (!canCancelBooking(booking)) {
                $("dialog-message").textContent =
                    cancellationMessage(booking) ||
                    "Lịch hẹn hiện không thể hủy.";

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
    window.SalonBookNotifications?.load();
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
                (location.hostname === "philipng09.github.io" ? "/salon-booking-project/auth.html?next=profile.html" : "/auth.html?next=profile.html")
            );
        }
    );

    // =========================
    // KHOI TAO
    // =========================

// TH10 - Open related booking from notifications.

window.SalonBookOpenBooking = function (bookingId) {
    if (!bookingId) return;

    openPanel("bookings");

    openBooking(bookingId);
};

// TH10 - Open notification panel from header.

const profileParams = new URLSearchParams(
    window.location.search
);

const requestedPanel = profileParams.get("tab");

const allowedPanels = [
    "personal",
    "bookings",
    "notifications",
    "security",
    "consultations"
];

openPanel(
    allowedPanels.includes(requestedPanel)
        ? requestedPanel
        : "personal"
);
    await loadProfile();

    if (root) {
        root.hidden = false;
    }

})();