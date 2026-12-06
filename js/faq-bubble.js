(() => {
  "use strict";

  // 1. Điều kiện chỉ hiển thị ở trang chủ
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isHomePage = path === "/" || path.endsWith("/index.html");
  const isHiddenByPage = document.body.dataset.hideFaqBubble === "1";

  const wrap = document.getElementById("sb-faq-bubble");
  if (!wrap) return;

  if (!isHomePage || isHiddenByPage) {
    wrap.hidden = true;
    return;
  }

  wrap.hidden = false;

  const FACEBOOK_URL = "https://www.facebook.com/mai.thanh.ngan.942829";

  // 2. Gom câu hỏi theo từng nhóm chủ đề (bấm vào nhóm mới xổ câu hỏi con)
  const FAQ_GROUPS = [
    {
      category: "📅 Đặt lịch & Dịch vụ",
      items: [
        {
          q: "Làm sao để đặt lịch trên SalonBook?",
          a: "Bạn chọn khu vực, dịch vụ, salon mong muốn, sau đó chọn stylist, ngày và khung giờ trống rồi gửi yêu cầu đặt lịch.",
          keywords: ["đặt lịch", "cách đặt", "book", "lịch hẹn", "thao tác"]
        },
        {
          q: "Tôi có được chọn stylist và khung giờ làm tóc không?",
          a: "Có, trên trang chi tiết salon bạn có thể xem danh sách stylist, khung giờ mở theo ngày và chọn slot phù hợp với lịch cá nhân.",
          keywords: ["stylist", "thợ", "khung giờ", "giờ làm", "ca"]
        },
        {
          q: "SalonBook có hỗ trợ tư vấn kiểu tóc phù hợp không?",
          a: "Có, bạn có thể vào mục Tư vấn để tham khảo gợi ý kiểu tóc hoặc xem các dịch vụ cắt tạo kiểu, nhuộm, phục hồi trên hệ thống.",
          keywords: ["kiểu tóc", "tư vấn", "gợi ý", "hợp mặt", "tóc"]
        }
      ]
    },
    {
      category: "💳 Thanh toán & Voucher",
      items: [
        {
          q: "SalonBook có những hình thức thanh toán nào?",
          a: "Bạn có thể thanh toán online qua cổng VNPAY (thẻ ATM nội địa, thẻ quốc tế hoặc quét mã QR ngân hàng) hoặc trả tiền mặt trực tiếp tại salon.",
          keywords: ["thanh toán","tiền mặt", "offline", "online", "qr", "vnpay", "thẻ", "atm"]
        },
        {
          q: "Chọn thanh toán online VNPAY giữ slot bao lâu?",
          a: "Slot lịch hẹn được giữ tối đa 30 phút kể từ lúc tạo giao dịch VNPAY. Lịch chỉ được xác nhận khi VNPAY báo thanh toán thành công; nếu quá hạn mà chưa thanh toán, giao dịch hết hạn sau khi hệ thống đối soát với VNPAY và slot được mở lại.",
          keywords: ["30", "phút", "slot", "giữ", "hết hạn", "vnpay"]
        },
        {
          q: "Hủy ngang khi thanh toán online có thanh toán lại được không?",
          a: "Được, nếu đơn của bạn vẫn còn trong thời gian giữ slot 30 phút, bạn có thể vào lại đơn và bấm thanh toán lại để tạo giao dịch mới.",
          keywords: ["hủy", "thanh toán lại", "lỗi", "ngang"]
        },
        {
          q: "Có thể áp dụng mã voucher khi đặt lịch không?",
          a: "Có, nếu đơn đặt lịch đáp ứng điều kiện của voucher (giá trị đơn tối thiểu, thời hạn và lượt dùng), hệ thống sẽ tự trừ tiền giảm trước khi chốt số tiền cuối cùng.",
          keywords: ["voucher", "mã", "giảm giá", "ưu đãi"]
        }
      ]
    },
    {
      category: "📋 Chính sách & Tuyển mẫu",
      items: [
        {
          q: "Khi cần thì tôi có thể hủy lịch hẹn đã đặt không?",
          a: "Bạn vào mục quản lý lịch hẹn của mình và chọn hủy lịch nếu đơn đang ở trạng thái cho phép hủy theo quy định của hệ thống.",
          keywords: ["hủy lịch", "đổi lịch", "bận", "không đi được"]
        },
        {
          q: "Thanh toán tiền mặt tại salon tính doanh thu khi nào?",
          a: "Với đơn trả tiền mặt tại salon, doanh thu chỉ được ghi nhận khi salon xác nhận đã thu tiền (trạng thái thanh toán chuyển sang đã thanh toán).",
          keywords: ["doanh thu", "hoàn thành", "tính tiền", "quầy"]
        },
        {
          q: "Chương trình tuyển mẫu tóc hoạt động như thế nào?",
          a: "Các salon đăng tin tuyển mẫu tóc kèm yêu cầu, dịch vụ, chi phí/ưu đãi và hạn đăng ký; bạn có thể xem tin và gửi đơn ứng tuyển trực tiếp.",
          keywords: ["mẫu tóc", "tuyển mẫu", "ứng tuyển", "model"]
        }
      ]
    }
  ];

  // Làm phẳng danh sách để tìm kiếm khi người dùng nhập tin nhắn vào ô input
  const ALL_FAQS = FAQ_GROUPS.flatMap(group => group.items);

  const toggleBtn = document.getElementById("sb-faq-toggle");
  const closeBtn = document.getElementById("sb-faq-close");
  const popupEl = document.getElementById("sb-faq-popup");
  const popupCloseBtn = document.getElementById("sb-faq-popup-close");
  const box = document.getElementById("sb-faq-box");
  const messagesEl = document.getElementById("sb-faq-messages");
  const listEl = document.getElementById("sb-faq-list");
  const formEl = document.getElementById("sb-faq-form");
  const inputEl = document.getElementById("sb-faq-input");

  function addMessage(text, type = "bot") {
    if (!messagesEl) return;
    const div = document.createElement("div");
    div.className = `sb-faq-msg ${type}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addFacebookRedirectBubble() {
    if (!messagesEl) return;
    const div = document.createElement("div");
    div.className = "sb-faq-msg bot";

    const span = document.createElement("span");
    span.textContent = "Bạn có thể nhắn trực tiếp với nhân viên hỗ trợ qua Facebook tại đây: ";

    const link = document.createElement("a");
    link.href = FACEBOOK_URL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "sb-faq-inline-fb";
    link.textContent = "Mở trang Facebook ↗";

    div.append(span, link);
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function handleUserInput(text) {
    const lower = text.toLowerCase();
    const staffKeywords = ["nhân viên", "tư vấn viên", "liên hệ", "facebook", "fb", "admin", "support"];

    if (staffKeywords.some(kw => lower.includes(kw))) {
      addFacebookRedirectBubble();
      return;
    }

    const matched = ALL_FAQS.find(item =>
      item.keywords.some(kw => lower.includes(kw)) ||
      item.q.toLowerCase().includes(lower)
    );

    if (matched) {
      addMessage(matched.a, "bot");
    } else {
      addMessage("Hiện hỗ trợ nhanh chỉ trả lời theo các mục gợi ý có sẵn. Bạn hãy chọn một nhóm chủ đề bên trên hoặc bấm 'Liên hệ với nhân viên' để nhắn qua Facebook nhé!", "bot");
    }
  }

  // Render các nhóm chủ đề xổ xuống + nút Liên hệ với nhân viên
  if (listEl && messagesEl) {
    FAQ_GROUPS.forEach(group => {
      const groupWrap = document.createElement("div");
      groupWrap.className = "sb-faq-group";

      const headerBtn = document.createElement("button");
      headerBtn.type = "button";
      headerBtn.className = "sb-faq-group-btn";
      headerBtn.setAttribute("aria-expanded", "false");

      const titleSpan = document.createElement("span");
      titleSpan.textContent = group.category;

      const arrowSpan = document.createElement("span");
      arrowSpan.className = "sb-faq-chevron";
      arrowSpan.textContent = "▼";

      headerBtn.append(titleSpan, arrowSpan);

      const subList = document.createElement("div");
      subList.className = "sb-faq-sublist";
      subList.hidden = true;

      group.items.forEach(item => {
        const qBtn = document.createElement("button");
        qBtn.type = "button";
        qBtn.className = "sb-faq-sub-btn";
        qBtn.textContent = item.q;
        qBtn.addEventListener("click", () => {
          addMessage(item.q, "user");
          addMessage(item.a, "bot");
        });
        subList.appendChild(qBtn);
      });

      headerBtn.addEventListener("click", () => {
        const willOpen = subList.hidden;

        // Đóng các nhóm khác để khung chat luôn gọn
        listEl.querySelectorAll(".sb-faq-group").forEach(other => {
          other.classList.remove("is-expanded");
          const otherSub = other.querySelector(".sb-faq-sublist");
          const otherBtn = other.querySelector(".sb-faq-group-btn");
          if (otherSub) otherSub.hidden = true;
          if (otherBtn) otherBtn.setAttribute("aria-expanded", "false");
        });

        subList.hidden = !willOpen;
        groupWrap.classList.toggle("is-expanded", willOpen);
        headerBtn.setAttribute("aria-expanded", String(willOpen));
      });

      groupWrap.append(headerBtn, subList);
      listEl.appendChild(groupWrap);
    });

    const staffLink = document.createElement("a");
    staffLink.href = FACEBOOK_URL;
    staffLink.target = "_blank";
    staffLink.rel = "noopener noreferrer";
    staffLink.className = "sb-faq-item-btn sb-faq-staff-link";
    staffLink.textContent = "👤 Liên hệ với nhân viên";
    listEl.appendChild(staffLink);
  }

  function setOpenState(open) {
    if (!box || !toggleBtn) return;
    box.hidden = !open;
    toggleBtn.setAttribute("aria-expanded", String(open));
    wrap.classList.toggle("is-open", open);
    if (open) inputEl?.focus();
  }

  toggleBtn?.addEventListener("click", () => {
    setOpenState(box ? box.hidden : false);
  });

  closeBtn?.addEventListener("click", () => {
    setOpenState(false);
  });

  popupCloseBtn?.addEventListener("click", () => {
    if (!popupEl) return;
    popupEl.style.animation = "none";
    popupEl.hidden = true;
  });

  formEl?.addEventListener("submit", event => {
    event.preventDefault();
    if (!inputEl) return;
    const text = inputEl.value.trim();
    if (!text) return;
    addMessage(text, "user");
    inputEl.value = "";
    handleUserInput(text);
  });
})();
