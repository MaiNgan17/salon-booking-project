(function () {
    "use strict";

    const STORAGE_KEY = "salonbook_promo_seen_v1";

    function initPromo() {
        try {
            if (sessionStorage.getItem(STORAGE_KEY)) return;
        } catch (_) {}

        const popup = document.createElement("div");

        popup.className = "salon-promo-overlay";
        popup.hidden = true;

        popup.innerHTML = `
            <div class="salon-promo-dialog"
                 role="dialog"
                 aria-modal="true"
                 aria-label="Uu dai SalonBook">
                <button type="button"
                        class="salon-promo-close"
                        aria-label="Dong quang cao">&times;</button>

                <a class="salon-promo-link"
                   href="products.html">
                    <img class="salon-promo-image"
                         src="images/banners/promo-01.png"
                         alt="Uu dai dat lich SalonBook">
                </a>
            </div>
        `;

        document.body.appendChild(popup);

        const closeButton = popup.querySelector(".salon-promo-close");
        const bannerLink = popup.querySelector(".salon-promo-link");
        const bannerImage = popup.querySelector(".salon-promo-image");

        let previousFocus = null;

        function markSeen() {
            try {
                sessionStorage.setItem(STORAGE_KEY, "1");
            } catch (_) {}
        }

        function closePromo() {
            popup.hidden = true;
            document.body.classList.remove("salon-promo-open");
            markSeen();

            if (previousFocus) previousFocus.focus();
        }

        closeButton.addEventListener("click", closePromo);

        popup.addEventListener("click", function (event) {
            if (event.target === popup) closePromo();
        });

        bannerLink.addEventListener("click", markSeen);

        document.addEventListener("keydown", function (event) {
            if (popup.hidden) return;

            if (event.key === "Escape") {
                closePromo();
            }

            if (event.key === "Tab") {
                event.preventDefault();

                if (document.activeElement === closeButton) {
                    bannerLink.focus();
                } else {
                    closeButton.focus();
                }
            }
        });

        function showPromo() {
            previousFocus = document.activeElement;
            popup.hidden = false;
            document.body.classList.add("salon-promo-open");
            markSeen();
            closeButton.focus();
        }

        setTimeout(function () {
            if (bannerImage.complete && bannerImage.naturalWidth > 0) {
                showPromo();
            } else if (!bannerImage.complete) {
                bannerImage.addEventListener("load", showPromo, {
                    once: true
                });
            }
        }, 1500);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initPromo);
    } else {
        initPromo();
    }
})();