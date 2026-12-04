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

  // Link trang Facebook của bạn
  const FACEBOOK_URL = "https://www.facebook.com/";

  // 2. Bộ câu hỏi & đáp án có sẵn (trả lời tĩnh, không gọi AI)
  const FAQ_ITEMS = [
    {
      label: "📅 Cách đặt lịch nhanh",
      q: "Làm sao để đặt lịch trên SalonBook?",
      a: "Bạn chọn khu vực, dịch vụ, salon mong muốn, sau đó chọn stylist, ngày và khung giờ trống rồi gửi yêu cầu đặt lịch.",
      keywords: ["đặt lịch", "cách đặt", "book", "lịch hẹn", "thao tác"]
    },
    {
      label: "✂️ Chọn Stylist & khung giờ",
      q: "Tôi có được chọn stylist và khung giờ làm tóc không?",
      a: "Có, trên trang chi tiết salon bạn có thể xem danh sách stylist, khung giờ mở theo ngày và chọn slot phù hợp với lịch cá nhân.",
      keywords: ["stylist", "thợ", "khung giờ", "giờ làm", "ca"]
    },
    {
      label: "💳 Hình thức thanh toán",
      q: "SalonBook có những hình thức thanh toán nào?",
      a: "Bạn có thể chọn thanh toán online qua mã QR PayOS hoặc thanh toán offline (tiền mặt) trực tiếp tại salon.",
      keywords: ["thanh toán", "payos", "tiền mặt", "offline", "online", "qr"]
    },
    {
      label: "⏱️ Giữ slot 30 phút",
      q: "Chọn thanh toán online PayOS giữ slot bao lâu?",
      a: "Slot lịch hẹn được giữ trong vòng 30 phút kể từ lúc tạo đơn thanh toán online. Nếu quá 30 phút chưa thanh toán thì đơn sẽ hết hạn và mở lại slot.",
      keywords: ["30", "phút", "slot", "giữ", "hết hạn"]
    },
    {
      label: "🔄 Hủy & thanh toán lại",
      q: "Hủy ngang khi thanh toán online có thanh toán lại được không?",
      a: "Được, nếu đơn của bạn vẫn còn trong thời gian giữ slot 30 phút, bạn có thể vào lại đơn và bấm thanh toán lại để tạo giao dịch mới.",
      keywords: ["hủy", "thanh toán lại", "lỗi", "ngang"]
    },
    {
      label: "🧾 Doanh thu đơn tiền mặt",
      q: "Thanh toán tiền mặt tại salon tính doanh thu khi nào?",
      a: "Với đơn thanh toán trực tiếp tại salon, doanh thu được ghi nhận khi lịch hẹn chuyển sang trạng thái hoàn thành.",
      keywords: ["doanh thu", "hoàn thành", "tính tiền", "quầy"]
    },
    {
      label: "🎟️ Mã voucher giảm giá",
      q: "Có thể áp dụng mã voucher khi đặt lịch không?",
      a: "Có, nếu đơn đặt lịch đáp ứng điều kiện của voucher (giá trị đơn tối thiểu, thời hạn và lượt dùng), hệ thống sẽ tự trừ tiền giảm trước khi chốt số tiền cuối cùng.",
      keywords: ["voucher", "mã", "giảm giá", "ưu đãi"]
    },
    {
      label: "❌ Chính sách hủy lịch",
      q: "Khi cần thì tôi có thể hủy lịch hẹn đã đặt không?",
      a: "Bạn vào mục quản lý lịch hẹn của mình và chọn hủy lịch nếu đơn đang ở trạng thái cho phép hủy theo quy định của hệ thống.",
      keywords: ["hủy lịch", "đổi lịch", "bận", "không đi được"]
    },
    {
      label: "✧ Tuyển mẫu tóc",
      q: "Chương trình tuyển mẫu tóc hoạt động như thế nào?",
      a: "Các salon đăng tin tuyển mẫu tóc kèm yêu cầu, dịch vụ, chi phí/ưu đãi và hạn đăng ký; bạn có thể xem tin và gửi đơn ứng tuyển trực tiếp.",
      keywords: ["mẫu tóc", "tuyển mẫu", "ứng tuyển", "model"]
    },
    {
      label: "✨ Gợi ý kiểu tóc",
      q: "SalonBook có hỗ trợ tư vấn kiểu tóc phù hợp không?",
      a: "Có, bạn có thể vào mục Tư vấn để tham khảo gợi ý kiểu tóc hoặc xem các dịch vụ cắt tạo kiểu, nhuộm, phục hồi trên hệ thống.",
      keywords: ["kiểu tóc", "tư vấn", "gợi ý", "hợp mặt", "tóc"]
    }
  ];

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

    const matched = FAQ_ITEMS.find(item =>
      item.keywords.some(kw => lower.includes(kw)) ||
      item.q.toLowerCase().includes(lower)
    );

    if (matched) {
      addMessage(matched.a, "bot");
    } else {
      addMessage("Hiện hỗ trợ nhanh chỉ trả lời theo các mục gợi ý có sẵn. Bạn hãy bấm một gợi ý bên trên hoặc chọn 'Liên hệ với nhân viên' để nhắn qua Facebook nhé!", "bot");
    }
  }

  if (listEl && messagesEl) {
    FAQ_ITEMS.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-faq-item-btn";
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        addMessage(item.q, "user");
        addMessage(item.a, "bot");
      });
      listEl.appendChild(btn);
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
    if (popupEl) popupEl.hidden = open;
    if (open) inputEl?.focus();
  }

  toggleBtn?.addEventListener("click", () => {
    setOpenState(box ? box.hidden : false);
  });

  closeBtn?.addEventListener("click", () => {
    setOpenState(false);
  });

  popupCloseBtn?.addEventListener("click", () => {
    if (popupEl) popupEl.hidden = true;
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
