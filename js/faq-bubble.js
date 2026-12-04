(() => {
  "use strict";

  // 1. Điều kiện chỉ hiển thị bóng chat ở trang chủ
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

  // 2. Bộ câu hỏi & câu trả lời có sẵn (trả lời tĩnh, không gọi AI)
  const FAQ_ITEMS = [
    {
      q: "SalonBook có những hình thức thanh toán nào?",
      a: "Bạn có thể chọn thanh toán online qua mã QR PayOS hoặc thanh toán offline (tiền mặt) trực tiếp tại salon."
    },
    {
      q: "Chọn thanh toán online PayOS giữ slot bao lâu?",
      a: "Slot lịch hẹn được giữ trong vòng 30 phút kể từ lúc tạo đơn thanh toán online. Nếu quá 30 phút chưa thanh toán thì đơn sẽ hết hạn và mở lại slot."
    },
    {
      q: "Hủy ngang khi thanh toán online có thanh toán lại được không?",
      a: "Được, nếu đơn của bạn vẫn còn trong thời gian giữ slot 30 phút, bạn có thể vào lại đơn và bấm thanh toán lại để tạo giao dịch mới."
    },
    {
      q: "Thanh toán tiền mặt tại salon tính doanh thu khi nào?",
      a: "Với đơn thanh toán trực tiếp tại salon, doanh thu được ghi nhận khi lịch hẹn chuyển sang trạng thái hoàn thành."
    },
    {
      q: "Có thể áp dụng mã voucher khi đặt lịch không?",
      a: "Có, nếu đơn đặt lịch đáp ứng điều kiện của voucher (giá trị đơn tối thiểu, thời hạn và lượt dùng), hệ thống sẽ tự trừ tiền giảm trước khi chốt số tiền cuối cùng."
    }
  ];

  const toggleBtn = document.getElementById("sb-faq-toggle");
  const closeBtn = document.getElementById("sb-faq-close");
  const box = document.getElementById("sb-faq-box");
  const messagesEl = document.getElementById("sb-faq-messages");
  const listEl = document.getElementById("sb-faq-list");

  function addMessage(text, type = "bot") {
    if (!messagesEl) return;
    const div = document.createElement("div");
    div.className = `sb-faq-msg ${type}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  if (listEl && messagesEl) {
    FAQ_ITEMS.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-faq-item-btn";
      btn.textContent = item.q;
      btn.addEventListener("click", () => {
        addMessage(item.q, "user");
        addMessage(item.a, "bot");
      });
      listEl.appendChild(btn);
    });
  }

  toggleBtn?.addEventListener("click", () => {
    if (!box) return;
    const nextOpen = box.hidden;
    box.hidden = !nextOpen;
    toggleBtn.setAttribute("aria-expanded", String(nextOpen));
  });

  closeBtn?.addEventListener("click", () => {
    if (!box) return;
    box.hidden = true;
    toggleBtn?.setAttribute("aria-expanded", "false");
  });
})();
