/*
 * SALONBOOK - HEADER UNIFIED
 * Dong bo thong tin tai khoan tu Session Laravel.
 * Giu nguyen chuc nang tim kiem salon.
 */

(function () {
    "use strict";

    function initHeader() {
        const holder = document.getElementById(
            "auth-action-container"
        );

        const auth = window.SalonBookAuth;

        if (!holder || !auth) return;

        const icon = `
            <svg viewBox="0 0 24 24"
                 width="24"
                 height="24"
                 aria-hidden="true"
                 fill="none">

                <circle cx="12" cy="12" r="10"
                        stroke="currentColor"
                        stroke-width="1.7"/>

                <circle cx="12" cy="9" r="3.1"
                        fill="currentColor"/>

                <path
                    d="M5.5 18.5c.6-3.3 2.9-5 6.5-5s5.9 1.7 6.5 5"
                    fill="currentColor"/>

            </svg>
        `;

        function sync() {
            const user = auth.currentUser();

            if (!user) return;

            const row = holder.querySelector(
                ".auth-header-actions"
            );

            if (!row) return;

            if (user.role !== "customer") return;

            let link = row.querySelector(
                ".sb-profile-link"
            );

            if (!link) {
                link = document.createElement("a");

                link.href = "/profile.html";

                link.className = "sb-profile-link";

                link.setAttribute(
                    "aria-label",
                    "Thông tin tài khoản"
                );

                link.innerHTML =
                    '<span class="sb-profile-avatar">' +
                    icon +
                    '</span>' +
                    '<span class="sb-profile-name" ' +
                    'id="header-user-name"></span>';

                const label = row.querySelector(
                    ".auth-user-name"
                );

                if (label) {
                    label.replaceWith(link);
                } else {
                    row.prepend(link);
                }
            }

            const name = link.querySelector(
                ".sb-profile-name"
            );

            // NG32 - Render real avatar
            const avatar = link.querySelector(".sb-profile-avatar");
            let avatarUrl = "";

            try {
                if (user.avatar_url) {
                    const parsed = new URL(
                        user.avatar_url,
                        location.origin
                    );

                    if (
                        parsed.origin === location.origin &&
                        ["http:", "https:"].includes(parsed.protocol) &&
                        parsed.pathname.startsWith("/storage/avatars/")
                    ) {
                        avatarUrl = parsed.href;
                    }
                }
            } catch (_) {}

            if (
                avatar &&
                avatar.dataset.avatarUrl !== avatarUrl
            ) {
                avatar.dataset.avatarUrl = avatarUrl;

                if (avatarUrl) {
                    const image = document.createElement("img");

                    image.alt = "";
                    image.className = "sb-header-avatar-image";

                    image.addEventListener("error", () => {
                        if (
                            avatar.dataset.avatarUrl === avatarUrl &&
                            avatar.contains(image)
                        ) {
                            avatar.innerHTML = icon;
                        }
                    }, { once: true });

                    avatar.replaceChildren(image);
                    image.src = avatarUrl;
                } else {
                    avatar.innerHTML = icon;
                }
            }

            const fullName =
                user.fullName || "Khách hàng";

            if (
                name &&
                name.textContent !== fullName
            ) {
                name.textContent = fullName;
            }

            // Bo link tai khoan trung lap.
            const duplicate = row.querySelector(
                '.auth-owner-link[href="/profile.html"]'
            );

            duplicate?.remove();

            // Giu nut Dang xuat cua auth.js.
        }

        const observer = new MutationObserver(sync);

        observer.observe(holder, {
            childList: true,
            subtree: true
        });

        window.addEventListener(
            "salonbook:auth-changed",
            sync
        );

        sync();
    }

    // NG30 - Mobile account navigation
    function initMobileAccount() {
        const holder = document.getElementById(
            "auth-action-container"
        );

        const nav = document.querySelector(
            ".site-header .main-nav"
        );

        const auth = window.SalonBookAuth;

        if (!holder || !nav || !auth) return;

        const mobileLink = document.createElement("a");

        mobileLink.className = "sb-mobile-account-link";

        nav.appendChild(mobileLink);

        function syncMobileAccount() {
            const user = auth.currentUser();

            const base =
                location.hostname === "philipng09.github.io"
                    ? "/salon-booking-project/"
                    : "/";

            let href = base + "auth.html";
            let label = "Đăng ký/Đăng nhập";

            if (user) {
                if (user.role === "admin") {
                    href = base + "admin-dashboard.html";
                    label = "Quản trị";
                } else if (user.role === "salon_owner") {
                    href = base + "salon-owner.html";
                    label = "Quản lý Salon";
                } else {
                    href = base + "profile.html";
                    label = "Tài khoản của tôi";
                }
            }

            if (mobileLink.getAttribute("href") !== href) {
                mobileLink.setAttribute("href", href);
            }

            if (mobileLink.textContent !== label) {
                mobileLink.textContent = label;
            }
        }

        const observer = new MutationObserver(
            syncMobileAccount
        );

        observer.observe(holder, {
            childList: true,
            subtree: true
        });

        window.addEventListener(
            "salonbook:auth-changed",
            syncMobileAccount
        );

        syncMobileAccount();
    }

    function initSearch() {
        const input = document.getElementById(
            "header-quick-search"
        );

        if (!input) return;

        input.setAttribute(
            "aria-label",
            "Tìm kiếm salon theo tên hoặc khu vực"
        );

        input.addEventListener(
            "keydown",
            function (event) {
                if (
                    event.key !== "Enter" ||
                    event.isComposing
                ) {
                    return;
                }

                const term = input.value.trim();

                if (!term) return;

                event.preventDefault();
                event.stopImmediatePropagation();

                const params = new URLSearchParams({
                    q: term
                });

                window.location.assign(
                    "/products.html?" +
                    params.toString() +
                    "#salon-grid"
                );
            },
            true
        );
    }

    function init() {
        initHeader();
        initSearch();
        initMobileAccount();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init
        );
    } else {
        init();
    }
})();
/*
 * TH10 - Load customer notification module.
 */

(function () {
    "use strict";

    function loadNotificationModule() {
        if (
            !document.getElementById(
                "auth-action-container"
            )
        ) {
            return;
        }

        if (
            document.getElementById(
                "sb-header-notifications-script"
            )
        ) {
            return;
        }

        function loadHeaderNotifications() {
            const script =
                document.createElement("script");

            script.id =
                "sb-header-notifications-script";

            script.src =
                "/js/header-notifications.js";

            document.head.appendChild(script);
        }

        if (window.API) {
            loadHeaderNotifications();
            return;
        }

        const apiScript =
            document.createElement("script");

        apiScript.src = "/js/api.js";

        apiScript.onload =
            loadHeaderNotifications;

        document.head.appendChild(apiScript);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            loadNotificationModule
        );
    } else {
        loadNotificationModule();
    }
})();