/* ============================================================
   SALONBOOK - QUẢN LÝ TRANG CHI TIẾT SALON / DỊCH VỤ
   - Bước 1: Giữ bảng tóm tắt; lấy đúng salon theo salonId & dịch vụ theo serviceId
   - Bước 2: Hiển thị ảnh, địa chỉ, giờ hoạt động, dịch vụ, giá, đánh giá từ products.js
   - Bước 6: Tuyển mẫu tóc của salon (hairmodels.js) & Nhận xét khách hàng
   ============================================================ */

// Trang chi tiết nạp file này SAU khi đã lấy salon từ Laravel (xem product-detail.html),
// nên chạy ngay nếu trang đã tải xong, ngược lại chờ DOMContentLoaded như trước.
function initSalonDetailPage() {
    const params = new URLSearchParams(window.location.search);

    // 1. Lấy đúng salonId và serviceId từ URL (hỗ trợ cả ?salonId=, ?id=, ?salon=)
    const rawSalonId = params.get("salonId") || params.get("id") || params.get("salon") || "1";
    const requestedServiceId = params.get("serviceId") || "";

    const catalog = (typeof products !== "undefined" && Array.isArray(products)) ? products : [];
    const product = catalog.find(
        p => String(p.id) === String(rawSalonId) || String(p.slug) === String(rawSalonId)
    );

    if (!product) {
        const mainEl = document.getElementById("main-content");
        if (mainEl) {
            mainEl.innerHTML = `
                <div style="text-align: center; padding: 80px 20px;">
                    <h2>Salon không tồn tại hoặc đã bị xóa.</h2>
                    <p style="color:#587269; margin: 10px 0 20px;">Vui lòng quay lại danh sách để chọn salon khác.</p>
                    <a href="products.html" class="btn btn-yellow" style="display: inline-block;">Quay lại danh sách</a>
                </div>
            `;
        }
        return;
    }

    document.title = `${product.name || "Chi tiết salon"} | SalonBook`;

    // --- BƯỚC 2: HIỂN THỊ ẢNH, ĐỊA CHỈ, GIỜ HOẠT ĐỘNG, ĐÁNH GIÁ TỪ PRODUCTS.JS ---
    const labelEl = document.getElementById("detail-category-district");
    const titleEl = document.getElementById("detail-title");
    const ratingSummaryEl = document.getElementById("detail-rating-summary");
    const descEl = document.querySelector(".detail-description");
    const addressEl = document.getElementById("detail-address");
    const imgEl = document.querySelector(".detail-image img");

    const typeMap = { nam: "SALON NAM / BARBERSHOP", nu: "SALON NỮ", unisex: "SALON UNISEX" };
    const typeLabel = typeMap[product.salonType] || (product.category || "SALON TÓC").toUpperCase();

    if (labelEl) {
        labelEl.textContent = `${typeLabel} · ${(product.districtName || "TP.HCM").toUpperCase()}`;
    }
    if (titleEl) {
        titleEl.textContent = product.name || "Đang cập nhật tên salon";
    }
    if (descEl) {
        descEl.textContent = product.description || "Chưa có mô tả chi tiết cho salon này.";
    }
    if (imgEl) {
        imgEl.src = product.image || "images/salonbook-mark.png";
        imgEl.alt = product.name || "Hình ảnh salon";
        imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = "images/salonbook-mark.png"; };
    }

    // Hiển thị Giờ hoạt động & Địa chỉ an toàn (không lỗi nếu thiếu openingHours)
    const hours = product.openingHours || {};
    const openDays = hours.days || "Thứ Hai - Chủ Nhật";
    const openRange = (hours.open && hours.close) ? `${hours.open} – ${hours.close}` : "Đang cập nhật giờ mở cửa";
    const closedNote = Array.isArray(hours.closedDays) && hours.closedDays.length > 0
        ? ` (Nghỉ: ${hours.closedDays.join(", ")})`
        : "";

    if (addressEl) {
        addressEl.innerHTML = `
            <div style="font-size: 14px; color: #0a4336; margin-bottom: 8px; font-weight: 600;">
                📍 ${product.address || "Địa chỉ đang cập nhật"}
            </div>
            <div style="font-size: 14px; color: #0c513f; margin-bottom: 12px; font-weight: 600;">
                🕒 Giờ hoạt động: <span style="font-weight: 500;">${openDays} (${openRange})${closedNote}</span>
            </div>
            <div>
                <a href="${product.map || '#'}" target="_blank" rel="noopener noreferrer" class="btn-map-highlight">
                    📍 Xem vị trí trên Google Maps ↗
                </a>
            </div>
        `;
    }

    function renderTopRating(reviewsArr) {
        if (!ratingSummaryEl) return;
        const count = Array.isArray(reviewsArr) ? reviewsArr.length : (product.reviewCount || 0);
        const avg = (Array.isArray(reviewsArr) && reviewsArr.length > 0)
            ? (reviewsArr.reduce((s, r) => s + Number(r.rating || 5), 0) / reviewsArr.length).toFixed(1)
            : (product.rating || "Chưa có");
        ratingSummaryEl.innerHTML = `⭐ ${avg} / 5.0 <span style="color:#587269; font-weight:500;">(${count} nhận xét)</span>`;
    }

    // Đổ thông tin salon ban đầu vào Bảng tóm tắt xanh
    const summarySalonName = document.getElementById("summary-salon-name");
    const summarySalonLocation = document.getElementById("summary-salon-location");
    if (summarySalonName) summarySalonName.textContent = product.name || "Đang cập nhật";
    if (summarySalonLocation) summarySalonLocation.textContent = product.address || product.districtName || "TP.HCM";

    // --- BƯỚC 1 & 2: RENDER DỊCH VỤ, GIÁ VÀ ĐỒNG BỘ BẢNG TÓM TẮT ---
    const serviceGrid = document.getElementById("detail-service-grid");
    const serviceSelect = document.getElementById("detail-service-select");
    const stylistSelect = document.getElementById("detail-stylist-select");
    const dateInput = document.getElementById("detail-date");
    const timeGrid = document.getElementById("detail-time-grid");

    const summaryServiceName = document.getElementById("summary-service-name");
    const summaryStylistName = document.getElementById("summary-stylist-name");
    const summaryTime = document.getElementById("summary-time");
    const summaryPrice = document.getElementById("summary-price");

    const servicesList = Array.isArray(product.servicesList) ? product.servicesList : [];
    const stylistsList = Array.isArray(product.stylists) ? product.stylists : [];

    const todayDate = new Date();
    const todayLocal = new Date(todayDate.getTime() - todayDate.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (dateInput) dateInput.min = todayLocal;

    let currentSelection = {
        salonId: product.id,
        serviceId: "",
        serviceName: "",
        servicePrice: 0,
        stylistId: "",
        stylistName: "",
        date: "",
        time: ""
    };

    function updateSummaryUI() {
        if (summaryServiceName) summaryServiceName.textContent = currentSelection.serviceName || "Chưa chọn dịch vụ";
        if (summaryStylistName) summaryStylistName.textContent = currentSelection.stylistName || "Chưa chọn chuyên viên";
        if (summaryTime) {
            if (currentSelection.time && currentSelection.date) {
                summaryTime.textContent = `${currentSelection.time} · ${currentSelection.date}`;
            } else if (currentSelection.date) {
                summaryTime.textContent = `${currentSelection.date} · Chưa chọn giờ`;
            } else {
                summaryTime.textContent = "Chưa chọn ngày/giờ";
            }
        }
        if (summaryPrice) {
            summaryPrice.textContent = currentSelection.servicePrice > 0
                ? `${currentSelection.servicePrice.toLocaleString("vi-VN")} ₫`
                : "Đang cập nhật";
        }
    }

    function selectServiceById(targetServiceId) {
        const found = servicesList.find(
            s => String(s.id) === String(targetServiceId) || String(s.value) === String(targetServiceId)
        );
        if (found) {
            currentSelection.serviceId = String(found.id);
            currentSelection.serviceName = found.name;
            currentSelection.servicePrice = Number(found.price) || 0;
            if (serviceSelect) serviceSelect.value = String(found.id);
        } else {
            currentSelection.serviceId = "";
            currentSelection.serviceName = "";
            currentSelection.servicePrice = 0;
            if (serviceSelect) serviceSelect.value = "";
        }
        updateSummaryUI();
    }

    // Render động thẻ dịch vụ ở Phần 2
    if (serviceGrid) {
        if (servicesList.length === 0) {
            serviceGrid.innerHTML = `<p style="color:#587269;">Salon hiện chưa cập nhật bảng giá dịch vụ.</p>`;
        } else {
            serviceGrid.innerHTML = servicesList.map((srv, idx) => `
                <article class="detail-service-card" data-service-id="${srv.id}">
                    <span class="detail-service-number">0${idx + 1} · ${srv.duration ? srv.duration + " PHÚT" : "DỊCH VỤ"}</span>
                    <h3>${srv.name}</h3>
                    <p>Dịch vụ chuyên nghiệp tại ${product.name}. Bấm nút bên dưới để chọn vào bảng tóm tắt.</p>
                    <div class="detail-service-bottom">
                        <span style="font-size:18px; font-weight:800; color:#0c513f;">${Number(srv.price).toLocaleString("vi-VN")} ₫</span>
                        <a href="#booking" class="btn-pick-service" data-service-id="${srv.id}" title="Chọn dịch vụ này">↗</a>
                    </div>
                </article>
            `).join("");

            serviceGrid.querySelectorAll(".btn-pick-service").forEach(btn => {
                btn.addEventListener("click", () => {
                    selectServiceById(btn.getAttribute("data-service-id"));
                });
            });
        }
    }

    // Nạp Dropdown 01. Dịch vụ
    if (serviceSelect) {
        serviceSelect.innerHTML = '<option value="">Chọn dịch vụ</option>' +
            servicesList.map(s => `<option value="${s.id}">${s.name} - ${Number(s.price).toLocaleString("vi-VN")} ₫</option>`).join("");
        serviceSelect.addEventListener("change", (e) => {
            selectServiceById(e.target.value);
            queueMicrotask(() => renderTimeSlots());
        });
    }

    // Tự động chọn dịch vụ nếu URL truyền ?serviceId=...
    if (requestedServiceId) {
        selectServiceById(requestedServiceId);
    }

    // Nạp Dropdown 02. Chuyên viên
    if (stylistSelect) {
        stylistSelect.innerHTML = '<option value="">Chọn chuyên viên</option>' +
            stylistsList.map(st => `<option value="${st.id}">${st.name}${st.experience ? ` (${st.experience})` : ""}</option>`).join("");
    }

    let slotRequestSequence = 0;
    let pendingSlot = null;

    async function renderTimeSlots(preferredTime) {
        if (!timeGrid) return;
        const requestId = ++slotRequestSequence;
        const checked = window.SalonBookCheckedServices?.getIds?.();
        const serviceIds = Array.isArray(checked) ? checked.map(Number)
            : currentSelection.serviceId ? [Number(currentSelection.serviceId)] : [];
        const key = JSON.stringify([currentSelection.stylistId, currentSelection.date, serviceIds]);
        const previousTime = preferredTime || currentSelection.time ||
            (pendingSlot?.key === key ? pendingSlot.time : "");
        pendingSlot = { key, time: previousTime };
        currentSelection.time = "";
        function updateTimeSummary() {
            if (summaryTime) summaryTime.textContent = currentSelection.date
                ? `${currentSelection.date} · ${currentSelection.time || "Chưa chọn giờ"}`
                : "Chưa chọn ngày/giờ";
        }
        updateTimeSummary();
        timeGrid.removeAttribute("aria-busy");
        if (!currentSelection.stylistId || !currentSelection.date || !serviceIds.length) {
            pendingSlot = null;
            timeGrid.textContent = !serviceIds.length ? "Vui lòng chọn dịch vụ."
                : !currentSelection.stylistId ? "Vui lòng chọn chuyên viên."
                : "Vui lòng chọn ngày dự kiến.";
            return;
        }
        timeGrid.setAttribute("aria-busy", "true");
        timeGrid.textContent = "Đang kiểm tra khung giờ còn trống...";
        try {
            const response = await window.API.get('/booking/available-slots', {
                salon_id: product.id,
                stylist_id: currentSelection.stylistId,
                date: currentSelection.date,
                service_ids: serviceIds
            });
            if (requestId !== slotRequestSequence) return;
            const slots = Array.isArray(response?.available_slots) ? response.available_slots : [];
            const times = [...new Set(slots.map(slot => String(slot.start_time || "").slice(0, 5))
                .filter(time => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))];
            currentSelection.time = times.includes(previousTime) ? previousTime : "";
            timeGrid.replaceChildren();
            if (!times.length) timeGrid.textContent = response?.message || "Không còn khung giờ phù hợp. Vui lòng chọn ngày hoặc chuyên viên khác.";
            for (const hour of times) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn-time-slot";
                btn.dataset.time = hour;
                btn.textContent = hour;
                btn.style.cssText = "padding:8px 14px; margin:4px; border:1px solid #0c513f; border-radius:6px; color:#0c513f; cursor:pointer; font-weight:600;";
                const active = currentSelection.time === hour;
                btn.style.background = active ? "#ffc501" : "#fff";
                btn.setAttribute("aria-pressed", String(active));
                btn.addEventListener("click", () => {
                    currentSelection.time = hour;
                    timeGrid.querySelectorAll(".btn-time-slot").forEach(b => {
                        b.style.background = b === btn ? "#ffc501" : "#fff";
                        b.setAttribute("aria-pressed", String(b === btn));
                    });
                    updateTimeSummary();
                });
                timeGrid.append(btn);
            }
        } catch (error) {
            if (requestId !== slotRequestSequence) return;
            currentSelection.time = "";
            timeGrid.textContent = "Không thể kiểm tra khung giờ. Vui lòng thử lại.";
        } finally {
            if (requestId === slotRequestSequence) {
                pendingSlot = null;
                timeGrid.removeAttribute("aria-busy");
                updateTimeSummary();
            }
        }
    }

    if (stylistSelect) {
        stylistSelect.addEventListener("change", (e) => {
            const stObj = stylistsList.find(s => String(s.id) === String(e.target.value));
            currentSelection.stylistId = stObj ? String(stObj.id) : "";
            currentSelection.stylistName = stObj ? stObj.name : "";
            currentSelection.time = "";
            renderTimeSlots();
            updateSummaryUI();
        });
    }

    if (dateInput) {
        dateInput.addEventListener("change", (e) => {
            currentSelection.date = e.target.value;
            currentSelection.time = "";
            renderTimeSlots();
            updateSummaryUI();
        });
    }

    document.addEventListener("salonbook:services-changed", () => renderTimeSlots());
    const refreshVisibleSlots = () => {
        if (!document.hidden && currentSelection.stylistId && currentSelection.date) renderTimeSlots();
    };
    document.addEventListener("visibilitychange", refreshVisibleSlots);
    window.addEventListener("focus", refreshVisibleSlots);
    renderTimeSlots();

    // Hỗ trợ chỉnh sửa từ Giỏ dịch vụ (?editKey=...)
    const editKey = params.get("editKey");
    const editItem = (editKey && window.SalonCart)
        ? window.SalonCart.getCart().find(item => item.key === editKey && String(item.salonId) === String(product.id))
        : null;

    if (editItem) {
        selectServiceById(editItem.serviceId);
        if (stylistSelect && editItem.stylistId) {
            stylistSelect.value = editItem.stylistId;
            stylistSelect.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (dateInput && editItem.date && editItem.date >= todayLocal) {
            dateInput.value = editItem.date;
            dateInput.dispatchEvent(new Event("change", { bubbles: true }));
            renderTimeSlots(editItem.time || "");
        }
        const addBtn = document.getElementById("add-to-cart-btn");
        if (addBtn) addBtn.textContent = "✓ Lưu thay đổi lịch hẹn vào giỏ";
    }

    // --- CHUYỂN DỮ LIỆU SANG GIỎ DỊCH VỤ (CART.JS) ---
    const addToCartBtn = document.getElementById("add-to-cart-btn");
    if (addToCartBtn) {
        addToCartBtn.addEventListener("click", (e) => {
            e.preventDefault();
            if (!currentSelection.serviceId) return alert("Vui lòng chọn 01. Dịch vụ!");
            if (!currentSelection.stylistId) return alert("Vui lòng chọn 02. Chuyên viên!");
            if (!currentSelection.date) return alert("Vui lòng chọn 03. Ngày dự kiến!");
            if (!currentSelection.time) return alert("Vui lòng chọn 04. Khung giờ!");
            if (currentSelection.date < todayLocal) return alert("Ngày đã qua, vui lòng chọn lại ngày dự kiến!");
            if (!window.SalonCart) return alert("Giỏ hàng chưa sẵn sàng. Vui lòng tải lại trang.");

            const booking = {
                stylistId: currentSelection.stylistId,
                date: currentSelection.date,
                time: currentSelection.time
            };
            const saved = editItem
                ? window.SalonCart.updateBooking(editItem.key, { ...booking, serviceId: currentSelection.serviceId })
                : window.SalonCart.addToCart(product.id, currentSelection.serviceId, 1, booking);

            if (!saved) return alert("Không lưu được vào giỏ. Hãy kiểm tra lại thông tin đã chọn.");
            showToastSuccess("Đã thêm dịch vụ & lịch dự kiến vào giỏ!");
        });
    }

    function showToastSuccess(message) {
        let toast = document.getElementById("cart-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "cart-toast";
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed !important; right: 24px !important; bottom: 24px !important;
            background-color: #0c513f !important; color: #ffffff !important;
            padding: 14px 22px !important; border-radius: 14px !important;
            font-weight: 700 !important; font-size: 14px !important;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25) !important;
            z-index: 999999 !important; display: block !important; opacity: 1 !important;
        `;
        clearTimeout(window.toastTimer);
        window.toastTimer = setTimeout(() => { toast.style.display = "none"; }, 2500);
    }

    // --- BƯỚC 6A: MỤC TUYỂN MẪU TÓC CỦA SALON ---
    // DY12–DY14: tin tuyển mẫu đọc từ MySQL (GET /hair-models?salon_id=) và ứng tuyển bằng form F04 (js/hairmodels.js)
    const hairModelsContainer = document.getElementById("hair-models-list");
    if (hairModelsContainer && window.HairModelsUI) {
        window.HairModelsUI.mount(hairModelsContainer, { salonId: product.id, salonName: product.name });
    }

    // --- BƯỚC 6B: MỤC NHẬN XÉT & ĐÁNH GIÁ CỦA SALON ---
    const reviewsListEl = document.getElementById("salon-reviews-list");
    const reviewForm = document.getElementById("review-form");
    const storageReviewKey = `salonbook_reviews_${product.id}`;

    function getCombinedReviews() {
        const baseReviews = Array.isArray(product.reviewsList) ? product.reviewsList : [];
        let extraReviews = [];
        try {
            const raw = localStorage.getItem(storageReviewKey);
            if (raw) extraReviews = JSON.parse(raw);
        } catch (_) {}
        // Đánh giá bị Admin ẩn (tab Kiểm duyệt đánh giá) không hiển thị công khai
        let hiddenIds = new Set();
        try {
            const admin = JSON.parse(localStorage.getItem("salonbook.admin.v1") || "{}");
            const code = "S" + String(product.id).padStart(3, "0");
            hiddenIds = new Set((admin.reviews || [])
                .filter(r => r.status === "hidden" && r.salonId === code)
                .map(r => String(r.rawId)));
        } catch (_) {}

        return [...extraReviews, ...baseReviews].filter(r => !hiddenIds.has(String(r.id)));
    }

    function renderReviews() {
        const allReviews = getCombinedReviews();
        renderTopRating(allReviews);

        if (!reviewsListEl) return;
        if (allReviews.length === 0) {
            reviewsListEl.innerHTML = `
                <div style="background:#fff; border:1px dashed #dce7df; border-radius:18px; padding:24px; color:#587269;">
                    Chưa có nhận xét nào cho salon này. Hãy là người đầu tiên để lại đánh giá!
                </div>
            `;
            return;
        }

        reviewsListEl.innerHTML = allReviews.map(rev => {
            const stars = "⭐".repeat(Math.max(1, Math.min(5, Number(rev.rating) || 5)));
            return `
                <article style="background:#fff; border:1px solid #dce7df; border-radius:18px; padding:20px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                        <strong style="color:#0a4336; font-size:15px;">${rev.userName || "Khách hàng"}</strong>
                        <span style="font-size:12px; color:#587269;">${rev.date || ""}</span>
                    </div>
                    <div style="margin-bottom:8px; font-size:13px;">${stars}</div>
                    <p style="margin:0; font-size:14px; color:#1f2937; line-height:1.6;">${rev.comment || ""}</p>
                </article>
            `;
        }).join("");
    }

    renderReviews();

    if (reviewForm) {
        reviewForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const nameInput = document.getElementById("review-user-name");
            const ratingInput = document.getElementById("review-rating");
            const commentInput = document.getElementById("review-comment");

            const userName = nameInput.value.trim();
            const rating = Number(ratingInput.value) || 5;
            const comment = commentInput.value.trim();
            if (!userName || !comment) return;

            let savedList = [];
            try {
                savedList = JSON.parse(localStorage.getItem(storageReviewKey) || "[]");
            } catch (_) {}

            savedList.unshift({
                id: "rev_" + Date.now(),
                userName,
                rating,
                comment,
                date: todayLocal
            });

            try {
                localStorage.setItem(storageReviewKey, JSON.stringify(savedList));
            } catch (_) {}

            reviewForm.reset();
            renderReviews();
            showToastSuccess("Cảm ơn bạn đã gửi nhận xét!");
        });
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSalonDetailPage);
} else {
    initSalonDetailPage();
}
