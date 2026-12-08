/*
 * SALONBOOK - ADMIN AUTH
 * TH02, TH05, TH06, TH13
 * Xac thuc bang Session Laravel
 */

(function () {
    "use strict";

    function getAuth() {
        return window.SalonBookAuth;
    }

    function currentUser() {
        return getAuth()?.currentUser() || null;
    }

    function isAdmin(user = currentUser()) {
        return Boolean(
            user &&
            user.role === "admin" &&
            user.status === "active"
        );
    }

    async function refreshSession() {
        const auth = getAuth();

        if (!auth) {
            return null;
        }

        const user = await auth.refreshSession();

        return isAdmin(user) ? user : null;
    }

    async function loginAdmin(email, password) {
        const auth = getAuth();

        if (!auth) {
            return {
                ok: false,
                error: "Chưa tải hệ thống xác thực."
            };
        }

        return auth.login(
            email,
            password,
            "admin"
        );
    }

    async function logout() {
        const auth = getAuth();

        if (!auth) {
            return false;
        }

        return auth.logout();
    }

    async function requireAdmin() {
        const user = await refreshSession();

        if (!user) {
            window.location.replace("/auth.html");
            return false;
        }

        return true;
    }

    window.SalonBookAdminAuth = {
        currentUser,
        isAdmin,
        login: loginAdmin,
        logout,
        refreshSession,
        requireAdmin
    };

})();