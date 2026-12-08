(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const form = $("profile-form");

    if (!form) return;

    const birth = $("profile-birthdate");
    const gender = $("profile-gender");
    const upload = $("profile-avatar-upload");

    let selectedFile = null;

    function notify(message, success = false) {
        const box = $("profile-alert");

        box.textContent = message;
        box.hidden = false;
        box.style.color = success ? "#176235" : "#b42318";
        box.style.background = success ? "#e5f4e9" : "#fff0ed";
    }

    function showAvatar(url) {
        if (!url) return;

        ["profile-avatar", "profile-avatar-preview"].forEach(id => {
            const el = $(id);

            if (!el) return;

            const image = document.createElement("img");

            image.src = url;
            image.alt = "Ảnh đại diện";
            image.style.cssText =
                "width:100%;height:100%;object-fit:cover;border-radius:50%";

            el.replaceChildren(image);
        });
    }

    function fillProfile(user) {
        $("profile-fullname").value = user.full_name || "";
        $("profile-email").value = user.email || "";
        $("profile-phone").value = user.phone || "";

        birth.value = user.birth_date || "";
        gender.value = user.gender || "";

        birth.disabled = false;
        gender.disabled = false;
        upload.disabled = false;

        $("profile-display-name").textContent = user.full_name;

        if (user.avatar_url) {
            showAvatar(user.avatar_url);
        }
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            cache: "no-store",
            ...options,
            headers: {
                "Accept": "application/json",
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const errors = Object.values(data.errors || {}).flat();

            throw new Error(
                errors[0] ||
                data.message ||
                "Không thể kết nối hệ thống."
            );
        }

        return data;
    }

    async function loadProfile() {
        try {
            const result = await request("/profile");

            if (!result.user) {
                throw new Error("Không nhận được thông tin tài khoản.");
            }

            fillProfile(result.user);

        } catch (error) {
            notify(error.message);
        }
    }

    upload.addEventListener("change", () => {
        const file = upload.files[0];

        if (!file) return;

        if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 2 * 1024 * 1024
        ) {
            selectedFile = null;
            upload.value = "";

            notify("Ảnh phải là JPG, PNG hoặc WebP và không vượt quá 2 MB.");
            return;
        }

        selectedFile = file;

        const reader = new FileReader();

        reader.onload = () => showAvatar(reader.result);
        reader.readAsDataURL(file);
    });

    window.addEventListener("submit", async event => {
        if (event.target !== form) return;

        event.preventDefault();
        event.stopImmediatePropagation();

        const button = form.querySelector('button[type="submit"]');

        button.disabled = true;

        try {
            const token = await request("/csrf-token");

            const body = new FormData();

            body.append("_method", "PUT");
            body.append("full_name", $("profile-fullname").value.trim());
            body.append("email", $("profile-email").value.trim());
            body.append("phone", $("profile-phone").value.trim());
            body.append("birth_date", birth.value);
            body.append("gender", gender.value);

            if (selectedFile) {
                body.append("avatar", selectedFile);
            }

            const result = await request("/profile", {
                method: "POST",
                headers: {
                    "X-CSRF-TOKEN": token.csrf_token
                },
                body
            });

            fillProfile(result.user);

            selectedFile = null;
            upload.value = "";

            notify("Cập nhật thông tin cá nhân thành công.", true);

        } catch (error) {
            notify(error.message);
        } finally {
            button.disabled = false;
        }
    }, true);

    if (document.readyState === "complete") {
        loadProfile();
    } else {
        window.addEventListener("load", loadProfile, { once: true });
    }

})();
/* TH08 - AVATAR PERSISTENCE */
(() => {
    "use strict";

    let avatarUrl = null;

    function renderAvatar() {
        if (!avatarUrl) return;

        const ids = [
            "profile-avatar",
            "profile-avatar-preview"
        ];

        ids.forEach(id => {
            const element = document.getElementById(id);

            if (!element) return;

            const existing = element.querySelector("img");

            if (existing && existing.src === avatarUrl) {
                return;
            }

            const image = document.createElement("img");

            image.src = avatarUrl;
            image.alt = "Avatar";

            image.style.cssText =
                "width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;";

            element.replaceChildren(image);
        });
    }

    async function restoreAvatar() {
        try {
            const response = await fetch("/profile", {
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!response.ok) return;

            const data = await response.json();

            if (!data.user || !data.user.avatar_url) {
                return;
            }

            avatarUrl = new URL(
                data.user.avatar_url,
                location.origin
            ).href;

            renderAvatar();

        } catch (error) {
            console.error("Avatar restore:", error);
        }
    }

    window.addEventListener("load", () => {
        restoreAvatar();
        setTimeout(restoreAvatar, 1000);
    });

})();