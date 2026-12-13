/* ==========================================================================
   SALONBOOK - LOGIC TRANG TƯ VẤN (BƯỚC 1 → BƯỚC 6)
   Bước 4–6 bổ sung: Nhật Phi
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  // 1. DANH SÁCH KIỂU TÓC MẪU: 6 kiểu nữ + 6 kiểu nam (khớp tên file trong thư mục images/)
  const HAIRSTYLES = [
    {
      id: "layer-bob",
      description: "Tóc ngắn ngang cằm, tỉa tầng nhẹ giúp tóc bồng và gọn gàng.",
      tips: ["Hợp tóc mỏng, muốn thêm độ phồng.", "Cắt tỉa lại sau 6–8 tuần để giữ form.", "Sấy cụp nhẹ phần ngọn khi tạo kiểu."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "Layer Bob",
      image: "images/style-layer-bob.png"
    },
    {
      id: "curtain-bangs",
      description: "Mái thưa rẽ hai bên, ôm nhẹ gương mặt và che bớt phần trán.",
      tips: ["Hợp trán cao hoặc muốn mặt trông mềm hơn.", "Mái cần tỉa lại sau 3–4 tuần.", "Dùng lược tròn sấy mái sang hai bên."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "Curtain Bangs",
      image: "images/style-curtain-bangs.png"
    },
    {
      id: "wavy-lob",
      description: "Tóc dài chấm vai với sóng lơi tự nhiên, dễ phối nhiều phong cách.",
      tips: ["Hợp người muốn thay đổi nhưng chưa cắt quá ngắn.", "Có thể tạo sóng bằng máy kẹp thay vì uốn.", "Dùng xịt dưỡng chống xơ khi tạo sóng nhiệt."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "Wavy Lob",
      image: "images/style-wavy-lob.png"
    },
    {
      id: "soft-layer",
      description: "Giữ độ dài, tỉa tầng mềm từ ngang cằm xuống để tóc nhẹ và có chuyển động.",
      tips: ["Hợp tóc dày, nặng.", "Ít phải chăm sóc, cắt tỉa sau 8–10 tuần.", "Sấy hướng ra ngoài để các tầng rõ hơn."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "Soft Layer",
      image: "images/style-soft-layer.png"
    },
    {
      id: "french-bob",
      description: "Bob ngắn kiểu Pháp kết hợp mái ngố, phong cách cổ điển và cá tính.",
      tips: ["Hợp gương mặt thon, cổ cao.", "Cần tỉa định kỳ 4–6 tuần.", "Nên trao đổi kỹ với stylist về độ dày mái."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "French Bob",
      image: "images/style-french-bob.png"
    },
    {
      id: "beach-waves",
      description: "Sóng biển to, bồng bềnh, tạo cảm giác tự nhiên và trẻ trung.",
      tips: ["Hợp tóc dài từ ngang vai trở xuống.", "Có thể tạo sóng tại salon hoặc bằng máy uốn tại nhà.", "Dùng dầu dưỡng để sóng giữ nếp, không bị xơ."],
      serviceValue: "cat-tao-kieu",
      gender: "nu",
      name: "Beach Waves",
      image: "images/style-beach-waves.png"
    },
    // ---------- KIỂU TÓC NAM ----------
    {
      id: "side-part",
      description: "Rẽ ngôi lệch, mái dày phồng nhẹ chải rủ sang một bên trán, hai bên gọn — lịch sự kiểu Hàn.",
      tips: ["Hợp mặt tròn, vuông và môi trường công sở.", "Cắt tỉa lại sau 3–4 tuần.", "Dùng sáp độ bóng vừa, chải theo đường ngôi."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Side Part",
      image: "images/style-side-part.jpg"
    },
    {
      id: "two-block",
      description: "Kiểu Hàn Quốc: hai bên cắt ngắn, phần trên để dài rủ mái tự nhiên xuống trán.",
      tips: ["Hợp trán cao, mặt dài hoặc trái xoan.", "Tỉa lại phần hai bên sau 3–4 tuần.", "Sấy mái cụp xuống, dùng chút sáp mềm tạo độ rời."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Two Block",
      image: "images/style-two-block.jpg"
    },
    {
      id: "undercut",
      description: "Hai bên fade sát, phần trên dài vuốt ngược ra sau, gọn gàng và mạnh mẽ.",
      tips: ["Hợp mặt trái xoan, mặt vuông.", "Fade cần chỉnh lại sau 2–3 tuần.", "Dùng pomade gốc nước để vuốt ngược giữ nếp."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Undercut",
      image: "images/style-undercut.jpg"
    },
    {
      id: "textured-crop",
      description: "Phần trên ngắn tạo texture rối nhẹ, mái bằng ngang trán, hai bên fade.",
      tips: ["Hợp tóc dày, mặt dài hoặc trán cao.", "Ít tốn công tạo kiểu mỗi sáng.", "Dùng bột tạo phồng hoặc sáp mờ để tóc rời sợi."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Textured Crop",
      image: "images/style-textured-crop.jpg"
    },
    {
      id: "quiff",
      description: "Phần trên vuốt dựng rối tạo texture, hai bên mid skin fade sát da — trẻ trung, nổi bật.",
      tips: ["Hợp mặt tròn vì giúp mặt trông dài hơn.", "Cần tóc phần mái dài 6–8 cm.", "Sấy dựng chân tóc rồi dùng sáp giữ nếp mạnh."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Textured Quiff",
      image: "images/style-quiff.jpg"
    },
    {
      id: "buzz-cut",
      description: "Phần trên cắt sát đều, hai bên fade mờ dần xuống da — tối giản, mát mẻ, gần như không cần chăm sóc.",
      tips: ["Hợp đường viền hàm rõ, đầu tròn đều.", "Cắt lại sau 2–3 tuần để giữ độ ngắn.", "Nhớ dùng kem chống nắng cho da đầu."],
      serviceValue: "cat-tao-kieu",
      gender: "nam",
      name: "Buzz Cut",
      image: "images/style-buzz-cut.jpg"
    }
  ];

  // 2. TRẠNG THÁI (STATE)
  const state = {
    imageDataUrl: null,
    imageFile: null,
    fileName: "",
    fileSize: "",
    consentChecked: false,
    selectedStyle: null,
    showAllStyles: false,
    gender: "nu",           // tab kiểu tóc đang xem: nu | nam
    photoMode: "upload",    // upload | camera | ar
    prompt: "",             // yêu cầu khách gửi kèm cho AI
    cameraStream: null
  };

  // Quy định định dạng và dung lượng tối đa (5MB)
  // DY03 - khớp validate backend: jpg, jpeg, png, webp, tối đa 5MB
  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp)$/i;
  const MAX_SIZE_BYTES = 5 * 1024 * 1024;

  // 3. DOM ELEMENTS
  const fileInput = document.getElementById("photo-file-input");
  const cameraInput = document.getElementById("photo-camera-input");
  const uploadArea = document.getElementById("upload-area");
  const btnChooseFile = document.getElementById("btn-choose-file");
  const btnOpenCamera = document.getElementById("btn-open-camera");

  const cameraArea = document.getElementById("camera-area");
  const cameraVideo = document.getElementById("camera-video");
  const cameraCanvas = document.getElementById("camera-canvas");
  const btnCapturePhoto = document.getElementById("btn-capture-photo");
  const btnCancelCamera = document.getElementById("btn-cancel-camera");

  const previewArea = document.getElementById("preview-area");
  const previewImage = document.getElementById("preview-image");
  const previewFileName = document.getElementById("preview-file-name");
  const previewFileSize = document.getElementById("preview-file-size");
  const btnChangePhoto = document.getElementById("btn-change-photo");
  const btnRemovePhoto = document.getElementById("btn-remove-photo");

  const photoStatusBadge = document.getElementById("photo-status-badge");
  const uploadError = document.getElementById("upload-error");
  const consentCheckbox = document.getElementById("consent-checkbox");

  const hairstyleGrid = document.getElementById("hairstyle-grid");
  const selectedStyleLabel = document.getElementById("selected-style-label");
  const genderTabs = document.querySelectorAll("#gender-tabs [data-gender]");
  const btnStartConsult = document.getElementById("btn-start-consult");
  const modeTabs = document.querySelectorAll("#photo-modes [data-mode]");
  const hairTryon = document.getElementById("hair-tryon");
  const promptInput = document.getElementById("ai-prompt");
  const promptCount = document.getElementById("prompt-count");
  const btnViewAllStyles = document.getElementById("btn-view-all-styles");

  // ========================================================================
  // BƯỚC 2: UPLOAD ẢNH JPG/PNG, FILEREADER XEM TRƯỚC, CAMERA & XÓA/ĐỔI ẢNH
  // ========================================================================

  function showError(msg) {
    uploadError.textContent = msg;
    uploadError.hidden = false;
  }

  function clearError() {
    uploadError.textContent = "";
    uploadError.hidden = true;
  }

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function processImageFile(file) {
    clearError();
    if (!file) return;

    // 1. Kiểm tra định dạng JPG / JPEG / PNG / WEBP (MIME type VÀ đuôi file)
    const isValidType =
      ALLOWED_TYPES.includes(file.type) && ALLOWED_EXT_REGEX.test(file.name);
    if (!isValidType) {
      showError("Định dạng không hợp lệ. Chỉ chấp nhận ảnh JPG, JPEG, PNG hoặc WEBP.");
      fileInput.value = "";
      cameraInput.value = "";
      return;
    }

    // 2. Kiểm tra kích thước <= 5MB
    if (file.size > MAX_SIZE_BYTES) {
      showError(
        `Ảnh quá lớn (${formatBytes(file.size)}). Vui lòng chọn ảnh dưới 5MB.`
      );
      fileInput.value = "";
      cameraInput.value = "";
      return;
    }

    // 3. Dùng FileReader để đọc và hiển thị ảnh xem trước
    const reader = new FileReader();
    reader.onload = (e) => {
      state.imageDataUrl = e.target.result;
      state.imageFile = file;            // gửi nguyên file gốc bằng FormData
      state.fileName = file.name;
      state.fileSize = formatBytes(file.size);

      updatePhotoUI();
      updateConsultButton();
    };
    reader.onerror = () => {
      showError("Lỗi khi đọc tệp ảnh. Vui lòng thử lại.");
    };
    reader.readAsDataURL(file);
  }

  function updatePhotoUI() {
    // Chụp ảnh nằm chung tab với Tải ảnh
    const activeTab = state.photoMode === "ar" ? "ar" : "upload";
    modeTabs.forEach((tab) => {
      const on = tab.dataset.mode === activeTab;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
    });
    hairTryon.hidden = state.photoMode !== "ar";
    if (state.photoMode === "ar") {
      uploadArea.hidden = true;
      cameraArea.hidden = true;
      previewArea.hidden = true;
      photoStatusBadge.hidden = !state.imageDataUrl;
      return;
    }
    if (state.imageDataUrl) {
      previewImage.src = state.imageDataUrl;
      previewFileName.textContent = state.fileName;
      previewFileSize.textContent = state.fileSize;

      uploadArea.hidden = true;
      cameraArea.hidden = true;
      previewArea.hidden = false;

      photoStatusBadge.hidden = false;
      photoStatusBadge.classList.add("is-active");
    } else {
      previewImage.removeAttribute("src");
      previewArea.hidden = true;
      cameraArea.hidden = true;
      uploadArea.hidden = false;

      photoStatusBadge.hidden = true;
      photoStatusBadge.classList.remove("is-active");
    }
  }

  function removePhoto() {
    state.imageDataUrl = null;
    state.imageFile = null;
    state.fileName = "";
    state.fileSize = "";
    fileInput.value = "";
    cameraInput.value = "";
    clearError();
    updatePhotoUI();
    updateConsultButton();
  }

  // Sự kiện chọn ảnh / đổi ảnh / xóa ảnh
  btnChooseFile.addEventListener("click", () => fileInput.click());
  btnChangePhoto.addEventListener("click", () => fileInput.click());
  btnRemovePhoto.addEventListener("click", removePhoto);

  fileInput.addEventListener("change", (e) => processImageFile(e.target.files[0]));
  cameraInput.addEventListener("change", (e) => processImageFile(e.target.files[0]));

  // Kéo thả ảnh vào khung upload
  uploadArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadArea.classList.add("is-dragover");
  });

  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("is-dragover");
  });

  uploadArea.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadArea.classList.remove("is-dragover");
    processImageFile(e.dataTransfer.files[0]);
  });

  // Mở camera chụp ảnh
  function stopCamera() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((t) => t.stop());
      state.cameraStream = null;
    }
  }

  async function openCamera() {
    clearError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraInput.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false
      });
      state.cameraStream = stream;
      cameraVideo.srcObject = stream;
      uploadArea.hidden = true;
      previewArea.hidden = true;
      cameraArea.hidden = false;
      cameraArea.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      setMode("upload");
      cameraInput.click();
    }
  }

  // Chuyển giữa: tải / chụp ảnh gửi AI (upload, camera) và gương thử màu nhuộm AR (ar)
  function setMode(mode) {
    if (state.photoMode === "ar" && mode !== "ar") window.SalonBookHairTryOn?.close();
    if (mode !== "camera") stopCamera();
    state.photoMode = mode;
    updatePhotoUI();
    if (mode === "camera") openCamera();
  }

  modeTabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.mode)));
  btnOpenCamera.addEventListener("click", () => setMode("camera"));
  document.getElementById("btn-retake-photo").addEventListener("click", () => setMode("camera"));

  btnCapturePhoto.addEventListener("click", () => {
    const w = cameraVideo.videoWidth || 640;
    const h = cameraVideo.videoHeight || 640;
    cameraCanvas.width = w;
    cameraCanvas.height = h;

    const ctx = cameraCanvas.getContext("2d");
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(cameraVideo, 0, 0, w, h);

    state.imageDataUrl = cameraCanvas.toDataURL("image/jpeg", 0.9);
    state.imageFile = null;              // ảnh camera: chuyển dataURL -> Blob khi gửi
    state.fileName = "anh-chup-camera.jpg";
    state.fileSize = "Ảnh từ camera";

    stopCamera();
    updatePhotoUI();
    updateConsultButton();
  });

  btnCancelCamera.addEventListener("click", () => setMode("upload"));

  // ========================================================================
  // BƯỚC 3: DANH SÁCH KIỂU TÓC, HIGHLIGHT & ĐIỀU KIỆN BẬT NÚT TƯ VẤN
  // ========================================================================

  function renderHairstyles() {
    hairstyleGrid.innerHTML = "";
    const genderList = HAIRSTYLES.filter((s) => s.gender === state.gender);
    const visibleList = state.showAllStyles ? genderList : genderList.slice(0, 3);
    genderTabs.forEach((tab) => {
      const active = tab.dataset.gender === state.gender;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    visibleList.forEach((style) => {
      const isSelected = state.selectedStyle && state.selectedStyle.id === style.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `preset-card${isSelected ? " is-selected" : ""}`;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(Boolean(isSelected)));

      btn.innerHTML = `
        <div class="preset-frame">
          <img src="${style.image}" alt="Kiểu tóc ${style.name}" loading="lazy" onerror="this.closest('.preset-frame').classList.add('is-broken')">
          <span class="preset-check" aria-hidden="true">✓</span>
        </div>
        <span class="preset-name">${style.name}</span>
      `;

      btn.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("salonbook:style-selected", { detail: { id: style.id } }));
        state.selectedStyle = style;
        selectedStyleLabel.textContent = style.name;
        selectedStyleLabel.classList.add("is-active");
        renderHairstyles();
        updateConsultButton();
      });

      hairstyleGrid.appendChild(btn);
    });
  }

  // Chuyển tab Tóc nữ / Tóc nam
  function setGender(gender, notify = true) {
    if (state.gender === gender) return;
    state.gender = gender;
    state.showAllStyles = false;
    btnViewAllStyles.textContent = "Xem tất cả kiểu tóc";
    renderHairstyles();
    // Gương thử tóc AR đổi theo nhóm kiểu tóc đang xem
    if (notify) document.dispatchEvent(new CustomEvent("salonbook:gender-change", { detail: { gender } }));
  }

  genderTabs.forEach((tab) => tab.addEventListener("click", () => setGender(tab.dataset.gender)));

  // Đưa một kiểu tóc ra lưới (đúng tab giới tính, mở rộng nếu nằm ngoài 3 kiểu đầu)
  function revealStyle(style) {
    setGender(style.gender, false);
    const list = HAIRSTYLES.filter((s) => s.gender === style.gender);
    if (list.indexOf(style) >= 3 && !state.showAllStyles) {
      state.showAllStyles = true;
      btnViewAllStyles.textContent = "Thu gọn kiểu tóc";
    }
  }

  btnViewAllStyles.addEventListener("click", () => {
    state.showAllStyles = !state.showAllStyles;
    btnViewAllStyles.textContent = state.showAllStyles
      ? "Thu gọn kiểu tóc"
      : "Xem tất cả kiểu tóc";
    renderHairstyles();
  });

  // ========================================================================
  // YÊU CẦU GỬI KÈM CHO AI (PROMPT)
  // ========================================================================
  function syncPrompt() {
    state.prompt = promptInput.value.trim();
    promptCount.textContent = `${promptInput.value.length}/${promptInput.maxLength}`;
  }
  promptInput.addEventListener("input", syncPrompt);
  document.querySelectorAll("#prompt-chips .prompt-chip").forEach((chip) =>
    chip.addEventListener("click", () => {
      const text = chip.textContent.trim();
      if (promptInput.value.toLowerCase().includes(text.toLowerCase())) return;
      const joined = promptInput.value.trim() ? `${promptInput.value.trim()}, ${text.toLowerCase()}` : text;
      promptInput.value = joined.slice(0, promptInput.maxLength);
      syncPrompt();
      promptInput.focus();
    }));

  consentCheckbox.addEventListener("change", () => {
    state.consentChecked = consentCheckbox.checked;
    updateConsultButton();
  });

  // Bật nút "Bắt đầu tư vấn với AI" khi đã có ảnh + đồng ý gửi ảnh (chọn kiểu tóc là tuỳ chọn)
  function updateConsultButton() {
    const canSubmit = Boolean(state.imageDataUrl) && state.consentChecked;
    const isCustomer = Boolean(currentUser && currentUser.role === "customer");

    if (!isConsulting) {
      if (authChecked && !currentUser) {
        btnStartConsult.disabled = true;
        btnStartConsult.textContent = "Đăng nhập khách hàng để tư vấn AI";
        uploadError.innerHTML = 'Vui lòng <a href="auth.html?redirect=tuvan.html" style="font-weight:600;text-decoration:underline;">đăng nhập tài khoản khách hàng</a> trước khi sử dụng tính năng tư vấn AI.';
        uploadError.hidden = false;
        return;
      }
      if (authChecked && !isCustomer) {
        btnStartConsult.disabled = true;
        btnStartConsult.textContent = "Chỉ dành cho tài khoản Khách hàng";
        showError("Chỉ tài khoản khách hàng mới được phép sử dụng tính năng tư vấn AI.");
        return;
      }
      btnStartConsult.textContent = "Bắt đầu tư vấn với AI";
    }

    btnStartConsult.disabled = !canSubmit || isConsulting;

    // Bước 6: đánh dấu điều kiện đã đạt / còn thiếu
    if (requirementsList) {
      const done = {
        photo: Boolean(state.imageDataUrl),
        consent: state.consentChecked,
        style: Boolean(state.selectedStyle)
      };
      requirementsList.querySelectorAll("li[data-req]").forEach((li) => {
        li.classList.toggle("is-done", done[li.dataset.req]);
      });
      requirementsList.hidden = canSubmit;
    }
  }


  // ========================================================================
  // BƯỚC 4: GỬI ẢNH CHO AI THẬT (Laravel gọi OpenAI) - DY02, DY04, DY05
  //  - Cùng origin với Laravel, xác thực bằng session cookie, CSRF do js/api.js tự gửi.
  //  - Ảnh gửi bằng FormData, KHÔNG tự đặt Content-Type / boundary.
  //  - KHÔNG còn kết quả mô phỏng: khi AI lỗi, hiển thị lý do + chế độ chọn dáng mặt thủ công (DY07).
  // ========================================================================
  const resultSection = document.getElementById("consult-result");
  const loadingBox = document.getElementById("consult-loading");
  const loadingText = document.getElementById("loading-text");
  const loadingFill = document.getElementById("loading-bar-fill");
  const outputBox = document.getElementById("consult-output");
  const requirementsList = document.getElementById("consult-requirements");

  const AI_ENDPOINT = "/api/consultation/ai";
  const API_TIMEOUT_MS = 180000; // phân tích + ghép kiểu tóc lên mặt có thể mất 30–90 giây
  const LOADING_STEPS = [
    "Đang gửi ảnh chân dung tới AI…",
    "AI đang phân tích khuôn mặt và yêu cầu của bạn…",
    "AI đang chọn 3–5 kiểu tóc phù hợp nhất…",
    "Đang ghép kiểu tóc lên chính khuôn mặt bạn (có thể mất 30–60 giây)…"
  ];
  let isConsulting = false;
  let serverConfig = null;   // GET /consultation: ai_available, image_generation, face_shapes...
  let currentUser = null;
  let authChecked = false;
  const styleById = (id) => HAIRSTYLES.find((s) => s.id === id) || null;
  const escapeHtml = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const formatVND = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
  const safeUrl = (u) => (/^(https?:\/\/|\/|images\/|product-detail\.html)/.test(String(u || "")) ? String(u) : "");

  function dataUrlToBlob(dataUrl) {
    const [head, body] = dataUrl.split(",");
    const mime = head.match(/data:(.*?);/)[1];
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function loadServerConfig() {
    if (!window.API) return null;
    try {
      serverConfig = await window.API.get("/consultation");
    } catch (err) {
      serverConfig = null;
    }
    const note = document.getElementById("ai-availability-note");
    if (note) {
      if (serverConfig && !serverConfig.ai_available) {
        note.hidden = false;
        note.textContent = "Máy chủ hiện chưa bật tư vấn AI. Bạn vẫn có thể chọn dáng mặt thủ công ở bên dưới để nhận gợi ý kiểu tóc và salon.";
        openManualFallback(null, { scroll: false });
      } else if (serverConfig && !serverConfig.image_generation) {
        note.hidden = false;
        note.textContent = "Lưu ý: máy chủ đang tắt tính năng ghép kiểu tóc lên ảnh, kết quả chỉ gồm phân tích bằng chữ và ảnh mẫu.";
      } else {
        note.hidden = true;
      }
    }
    return serverConfig;
  }
async function loadCurrentUser() {
    if (!window.API) return null;
    try {
      const res = await window.API.get("/auth/me");
      const u = res && (res.user !== undefined ? res.user : (res.data !== undefined ? res.data : res));
      currentUser = (u && u.id) ? u : null;
    } catch (err) {
      currentUser = null;
    }
    authChecked = true;
    updateConsultButton();
    return currentUser;
  }
  // POST /api/consultation/ai (multipart: image, prompt, gender, selected_style, consent)
  async function requestAiConsultation() {
    if (!window.API) {
      throw Object.assign(new Error("Không tải được thư viện kết nối máy chủ (js/api.js)."), { status: 0 });
    }
    const form = new FormData();
    if (state.imageFile) {
      form.append("image", state.imageFile, state.imageFile.name);
    } else {
      const blob = dataUrlToBlob(state.imageDataUrl);
      form.append("image", blob, blob.type === "image/png" ? "portrait.png" : "portrait.jpg");
    }
    form.append("consent", "1");
    form.append("gender", state.selectedStyle ? state.selectedStyle.gender : state.gender);
    if (state.selectedStyle) form.append("selected_style", state.selectedStyle.id);
    if (state.prompt) form.append("prompt", state.prompt);

    // API.upload: Accept JSON + X-XSRF-TOKEN, credentials same-origin, tự lấy lại CSRF khi gặp 419
    return window.API.upload(AI_ENDPOINT, form, { timeout: API_TIMEOUT_MS });
  }

  /** Thông báo thân thiện theo mã HTTP / mã lỗi backend (DY02, DY07) */
  function describeError(err) {
    const code = err && err.data && err.data.code;
    const status = err ? err.status : 0;
    const server = err && err.message;
    if (status === 422 && err.errors && Object.keys(err.errors).length) {
      return { message: Object.values(err.errors)[0][0], fallback: false };
    }
    switch (status) {
      case 0: return { message: "Không kết nối được máy chủ. Hãy kiểm tra mạng hoặc chắc chắn Laravel đang chạy.", fallback: true };
      case 408: return { message: "AI xử lý quá lâu nên yêu cầu đã dừng. Bạn có thể thử lại hoặc chọn dáng mặt thủ công.", fallback: true };
      case 401: return { message: "Bạn cần đăng nhập để tiếp tục.", fallback: false };
      case 403: return { message: server || "Bạn không có quyền hoặc tài khoản đang bị khóa.", fallback: false };
      case 404: return { message: "Không tìm thấy chức năng tư vấn trên máy chủ.", fallback: true };
      case 419: return { message: "Phiên làm việc đã hết hạn. Vui lòng tải lại trang rồi thử lại.", fallback: false };
      case 422: return { message: server || "Ảnh chưa hợp lệ.", fallback: code === "no_face" || code === "ai_bad_image" };
      case 429: return { message: server || "Bạn đã vượt quá giới hạn lượt tư vấn. Vui lòng đợi một lát.", fallback: true };
      default:
        return {
          message: (code && server) ? server : "Hệ thống tư vấn AI đang gặp sự cố. Vui lòng thử lại sau hoặc chọn dáng mặt thủ công.",
          fallback: true
        };
    }
  }

  // ---------- Hiển thị kết quả AI ----------
  function salonListHTML(salons, styleName) {
    if (!salons || !salons.length) {
      return '<p class="style-salons-empty">Chưa có salon phù hợp trong hệ thống.</p>';
    }
    return `<ul class="style-salons" aria-label="Salon làm kiểu ${escapeHtml(styleName)}">${salons.map((s) => `
      <li>
        <a href="${escapeHtml(safeUrl(s.booking_url) || `product-detail.html?id=${Number(s.id)}`)}">
          <strong>${escapeHtml(s.name)}</strong>
          <span>${escapeHtml(s.district || "")}${s.rating != null ? ` · ★ ${escapeHtml(s.rating)}` : ""}${s.service ? ` · ${escapeHtml(s.service.name)} ${formatVND(s.service.price)}` : ""}</span>
        </a>
      </li>`).join("")}</ul>`;
  }

  // Tầng PHÙ HỢP NHẤT: 3–5 thẻ, mỗi thẻ có lý do + salon thật để đặt lịch
  function renderBestTier(el, items) {
    if (!items || !items.length) {
      el.innerHTML = '<p class="tier-empty">AI chưa đưa ra kiểu phù hợp.</p>';
      return;
    }
    el.innerHTML = `<div class="tier-cards tier-cards-best">${items.map((it) => {
      const style = styleById(it.style_id);
      const media = style
        ? `<img src="${escapeHtml(style.image)}" alt="Ảnh mẫu kiểu ${escapeHtml(it.name)}" loading="lazy">`
        : `<span class="tier-placeholder" aria-hidden="true">Ch&#432;a c&#243; &#7843;nh minh h&#7885;a</span>`;
      return `
        <article class="tier-card is-best">
          <div class="tier-media">${media}${it.score != null ? `<span class="tier-score">${Number(it.score)}/100</span>` : ""}</div>
          <div class="tier-caption">
            <strong>${escapeHtml(it.name)}</strong>
            ${it.short_desc ? `<span>(${escapeHtml(it.short_desc)})</span>` : ""}
            <em>${escapeHtml(it.reason)}</em>
            ${salonListHTML(it.salons, it.name)}
          </div>
        </article>`;
    }).join("")}</div>`;
  }

  // Tầng tham khảo (khá phù hợp / không phù hợp): thẻ gọn
  function renderTier(el, items, tierClass) {
    items = (items || []).slice(0, 4);
    if (!items.length) {
      el.innerHTML = '<p class="tier-empty">Không có kiểu nào trong nhóm này.</p>';
      return;
    }
    el.innerHTML = `<div class="tier-cards">${items.map((it) => {
      const style = styleById(it.style_id);
      const media = style
        ? `<img src="${escapeHtml(style.image)}" alt="" loading="lazy">`
        : `<span class="tier-placeholder" aria-hidden="true">Ch&#432;a c&#243; &#7843;nh minh h&#7885;a</span>`;
      return `
        <figure class="tier-card ${tierClass}">
          <div class="tier-media">${media}${it.score != null ? `<span class="tier-score">${Number(it.score)}/100</span>` : ""}</div>
          <figcaption class="tier-caption">
            <strong>${escapeHtml(it.name)}</strong>
            ${it.short_desc ? `<span>(${escapeHtml(it.short_desc)})</span>` : ""}
            <em>${escapeHtml(it.reason)}</em>
          </figcaption>
        </figure>`;
    }).join("")}</div>`;
  }

  // Ảnh ghép kiểu tóc lên khuôn mặt thật (DY05)
  function renderTryOn(illustration) {
    const box = document.getElementById("result-tryon");
    if (!box) return;
    const info = illustration || {};
    if (info.status === "ok" && info.url) {
      const styles = info.styles || [];
      box.hidden = false;
      box.innerHTML = `
        <h3 class="tier-head"><span aria-hidden="true">🪞</span> ẢNH THỬ KIỂU TÓC TRÊN KHUÔN MẶT BẠN</h3>
        <figure class="tier-strip" style="--cols:${Math.max(1, styles.length)}">
          <img src="${escapeHtml(safeUrl(info.url))}" alt="Ảnh AI ghép các kiểu: ${escapeHtml(styles.join(", "))}">
          <div class="tier-captions">${styles.map((n, i) => `<figcaption class="tier-caption"><strong>${i + 1}. ${escapeHtml(n)}</strong></figcaption>`).join("")}</div>
        </figure>
        <p class="tryon-disclaimer">Ảnh do AI tạo để tham khảo; kết quả thực tế phụ thuộc chất tóc và tay nghề stylist.</p>`;
      return;
    }
    box.hidden = false;
    box.innerHTML = `<p class="tryon-unavailable" role="note">${escapeHtml(info.message
      || "Không có ảnh thử kiểu tóc cho lượt này. Các thẻ bên dưới dùng ảnh mẫu của SalonBook.")}</p>`;
  }

  function fillList(id, lines) {
    const el = document.getElementById(id);
    el.replaceChildren(...(lines || []).map((t) => {
      const li = document.createElement("li");
      li.textContent = t;
      return li;
    }));
    return (lines || []).length > 0;
  }

  function renderResult(result) {
    const a = result.analysis || {};
    document.getElementById("result-source-badge").textContent = "KẾT QUẢ TỪ AI";
    document.getElementById("result-source-badge").classList.add("is-ai");
    document.getElementById("result-source-note").innerHTML =
      "Phân tích do <strong>AI</strong> tạo ra từ ảnh của bạn, mang tính tham khảo. Ảnh của bạn được lưu riêng tư, chỉ bạn xem lại được trong lịch sử tư vấn.";

    // Thời gian xử lý thực tế đo ở backend (F03)
    const timing = document.getElementById("result-timing");
    if (timing) {
      const t = result.timings || {};
      timing.hidden = !result.processing_time_ms;
      timing.textContent = result.processing_time_ms
        ? `Thời gian xử lý trên máy chủ: ${(result.processing_time_ms / 1000).toFixed(1)} giây`
          + (t.analysis_ms ? ` (phân tích ${(t.analysis_ms / 1000).toFixed(1)}s` + (t.image_ms ? `, ghép ảnh ${(t.image_ms / 1000).toFixed(1)}s)` : ")") : "")
        : "";
    }

    document.getElementById("result-user-photo").src = state.imageDataUrl;
    document.getElementById("result-face-shape").textContent = a.face_shape_label || "—";
    fillList("result-features", a.features);
    fillList("result-overall", a.overall_tips);

    renderTryOn(result.illustration);
    renderBestTier(document.getElementById("tier-best"), a.best);
    renderTier(document.getElementById("tier-good"), a.good, "is-good");
    renderTier(document.getElementById("tier-unsuitable"), a.unsuitable, "is-bad");

    const sel = a.selected_style_review;
    document.getElementById("result-selected").hidden = !sel;
    if (sel) {
      const verdict = { phu_hop: "✓ Phù hợp", can_nhac: "★ Cân nhắc", khong_phu_hop: "✕ Không phù hợp" }[sel.verdict] || "";
      const name = styleById(sel.style_id)?.name || "";
      document.getElementById("result-selected-text").textContent = `${name} — ${verdict}. ${sel.comment}`;
    }

    const promptBox = document.getElementById("result-prompt");
    promptBox.hidden = !state.prompt;
    if (state.prompt) {
      document.getElementById("result-prompt-text").textContent = `“${state.prompt}”`;
      fillList("result-prompt-notes", a.prompt_notes?.length ? a.prompt_notes
        : ["Đã ghi nhận yêu cầu, stylist sẽ trao đổi thêm khi bạn đến salon."]);
    }
    document.getElementById("result-care").hidden = !fillList("result-care-tips", a.care_tips);

    // BƯỚC 5: salon thật cho kiểu phù hợp nhất (DY06)
    const top = (a.best || [])[0];
    document.getElementById("result-top-style").textContent = top ? top.name : "phù hợp nhất";
    renderSalonCards(document.getElementById("salon-suggest"), top ? top.salons : [], top ? top.style_id : null);
  }

  function renderSalonCards(el, salons, styleId) {
    el.innerHTML = salons && salons.length
      ? salons.map((salon) => `
          <article class="salon-suggest-card">
            ${salon.image ? `<img src="${escapeHtml(safeUrl(salon.image))}" alt="" loading="lazy">` : ""}
            <div class="salon-suggest-body">
              <h4>${escapeHtml(salon.name)}</h4>
              <p>${escapeHtml(salon.district || salon.address || "")}${salon.rating != null ? ` · ★ ${escapeHtml(salon.rating)} (${Number(salon.reviews_count || 0)} đánh giá)` : ""}</p>
              ${salon.service ? `<p class="salon-suggest-price">${escapeHtml(salon.service.name)}: ${formatVND(salon.service.price)}</p>` : ""}
              <a class="btn btn-yellow" href="${escapeHtml(safeUrl(salon.booking_url) || `product-detail.html?id=${Number(salon.id)}&from=tuvan${styleId ? `&style=${encodeURIComponent(styleId)}` : ""}`)}">Xem salon & đặt lịch</a>
            </div>
          </article>`).join("")
      : '<p class="suggest-empty">Chưa có salon đang hoạt động phù hợp kiểu này. Bạn có thể vào trang Đặt lịch để chọn salon khác.</p>';
  }

  async function runConsultation() {
    if (isConsulting || btnStartConsult.disabled) return;
    if (!authChecked) await loadCurrentUser();
    if (!currentUser) {
      window.alert("Vui lòng đăng nhập tài khoản khách hàng trước khi sử dụng tư vấn AI.");
      window.API?.redirectToLogin();
      return;
    }
    if (currentUser.role !== "customer") {
      showError("Chỉ tài khoản khách hàng mới được phép sử dụng tính năng tư vấn AI.");
      return;
    }
    isConsulting = true;
    clearError();
    closeManualFallback();
    btnStartConsult.disabled = true;
    btnStartConsult.textContent = "AI đang tư vấn…";
    resultSection.setAttribute("aria-busy", "true");

    resultSection.hidden = false;
    outputBox.hidden = true;
    loadingBox.hidden = false;
    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });

    let step = 0;
    const showStep = () => {
      loadingText.textContent = LOADING_STEPS[Math.min(step, LOADING_STEPS.length - 1)];
      loadingFill.style.width = `${Math.min(92, 18 + step * 22)}%`;
      step++;
    };
    showStep();
    const ticker = setInterval(showStep, 4000);

    try {
      const result = await requestAiConsultation();
      loadingFill.style.width = "100%";
      renderResult(result);
      loadingBox.hidden = true;
      outputBox.hidden = false;
      resultSection.focus({ preventScroll: true });
      renderHistory();
    } catch (err) {
      const info = describeError(err);
      console.warn("[SalonBook] Tư vấn AI lỗi:", err && err.status, err && err.data && err.data.code);
      loadingBox.hidden = true;
      outputBox.hidden = true;
      resultSection.hidden = true;
      showError(info.message);
      if (err && err.status === 401) { window.API?.redirectToLogin(); return; }
      if (info.fallback) openManualFallback(info.message);
      else document.getElementById("upload-error").scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      clearInterval(ticker);
      isConsulting = false;
      resultSection.removeAttribute("aria-busy");
      btnStartConsult.textContent = "Bắt đầu tư vấn với AI";
      loadingFill.style.width = "0";
      updateConsultButton();
    }
  }

  btnStartConsult.addEventListener("click", runConsultation);

  document.getElementById("btn-consult-again").addEventListener("click", () => {
    resultSection.hidden = true;
    setMode("upload");
    document.querySelector(".card-left").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // ========================================================================
  // DY07: CHẾ ĐỘ CHỌN DÁNG MẶT THỦ CÔNG (khi AI quá tải / timeout / không nhận diện được mặt)
  // Gợi ý theo bảng quy tắc ở backend + salon thật từ MySQL; ghi rõ KHÔNG phải kết quả AI.
  // ========================================================================
  const manualSection = document.getElementById("manual-fallback");
  const manualReason = document.getElementById("manual-reason");
  const manualShapes = document.getElementById("manual-face-shapes");
  const manualGender = document.querySelectorAll("#manual-gender [data-gender]");
  const manualResult = document.getElementById("manual-result");
  const manualState = { faceShape: null, gender: null };

  function openManualFallback(reason, opts = {}) {
    if (!manualSection) return;
    manualSection.hidden = false;
    manualReason.textContent = reason
      ? `${reason} Bạn vẫn có thể tự chọn dáng mặt để nhận gợi ý kiểu tóc và salon phù hợp.`
      : "Tự chọn dáng mặt để nhận gợi ý kiểu tóc và salon phù hợp.";
    manualState.gender = manualState.gender || (state.selectedStyle ? state.selectedStyle.gender : state.gender);
    syncManualGender();
    if (opts.scroll !== false) manualSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeManualFallback() {
    if (manualSection && !(serverConfig && !serverConfig.ai_available)) manualSection.hidden = true;
  }

  function syncManualGender() {
    manualGender.forEach((b) => {
      const on = b.dataset.gender === manualState.gender;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  async function loadManualSuggestions() {
    if (!manualState.faceShape || !manualState.gender) return;
    manualResult.innerHTML = '<p class="manual-loading" role="status">Đang tải gợi ý…</p>';
    try {
      const data = await window.API.get("/consultation/suggestions", {
        face_shape: manualState.faceShape,
        gender: manualState.gender
      });
      const items = data.suggestions || [];
      manualResult.innerHTML = `
        <p class="manual-note" role="note"><strong>Gợi ý thủ công</strong> cho ${escapeHtml(data.face_shape_label)} — ${escapeHtml(data.note || "không phải kết quả AI.")}</p>
        <div class="tier-cards tier-cards-best">${items.map((it) => {
          const style = styleById(it.style_id);
          return `<article class="tier-card is-best">
            <div class="tier-media">${style ? `<img src="${escapeHtml(style.image)}" alt="Ảnh mẫu kiểu ${escapeHtml(it.name)}" loading="lazy">` : ""}</div>
            <div class="tier-caption"><strong>${escapeHtml(it.name)}</strong><em>${escapeHtml(it.reason)}</em>${salonListHTML(it.salons, it.name)}</div>
          </article>`;
        }).join("")}</div>`;
    } catch (err) {
      manualResult.innerHTML = `<p class="upload-error" role="alert">${escapeHtml(describeError(err).message)}</p>`;
    }
  }

  if (manualSection) {
    const shapes = (serverConfig && serverConfig.face_shapes) || {
      oval: "Mặt trái xoan", round: "Mặt tròn", square: "Mặt vuông", long: "Mặt dài", heart: "Mặt trái tim", diamond: "Mặt kim cương"
    };
    manualShapes.innerHTML = Object.entries(shapes).map(([id, label]) =>
      `<button type="button" class="manual-shape" data-shape="${escapeHtml(id)}" aria-pressed="false">${escapeHtml(label)}</button>`).join("");
    manualShapes.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-shape]");
      if (!btn) return;
      manualState.faceShape = btn.dataset.shape;
      manualShapes.querySelectorAll("[data-shape]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      loadManualSuggestions();
    });
    manualGender.forEach((b) => b.addEventListener("click", () => {
      manualState.gender = b.dataset.gender;
      syncManualGender();
      loadManualSuggestions();
    }));
    document.getElementById("btn-open-manual")?.addEventListener("click", () => openManualFallback(null));
  }

  // ========================================================================
  // DY08: LỊCH SỬ TƯ VẤN LƯU Ở MYSQL (bảng ai_consultations) - đọc qua API, ảnh xem qua route có kiểm tra quyền
  // ========================================================================
  const historySection = document.getElementById("consult-history");
  const historyList = document.getElementById("history-list");

  async function renderHistory() {
    if (!window.API) return;
    let items = [];
    try {
      const res = await window.API.get("/consultation/history");
      items = (res && res.data) || [];
    } catch (err) {
      items = [];
    }
    historySection.hidden = items.length === 0;
    historyList.replaceChildren(...items.map((h) => {
      const top = (h.best && h.best[0]) || {};
      const style = styleById(top.style_id);
      const li = document.createElement("li");
      const time = h.created_at ? new Date(h.created_at).toLocaleString("vi-VN", {
        hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric"
      }) : "";
      li.className = "history-item";
      li.innerHTML = `
        ${(h.result_image_url || h.uploaded_image_url)
          ? `<img src="${escapeHtml(h.result_image_url || h.uploaded_image_url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`
          : (style ? `<img src="${escapeHtml(style.image)}" alt="">` : "<span></span>")}
        <div>
          <strong>${escapeHtml(top.name || h.recommended_style || "Kiểu tóc gợi ý")}</strong>
          <span>${top.score != null ? `Phù hợp ${Number(top.score)}/100 · ` : ""}${h.face_shape_label ? `${escapeHtml(h.face_shape_label)} · ` : ""}${time}${h.processing_time_ms ? ` · ${(h.processing_time_ms / 1000).toFixed(1)}s` : ""}${h.source === "seed" ? " · dữ liệu mẫu" : ""}</span>
        </div>
        <div class="history-actions">
          ${style ? `<button type="button" class="btn btn-outline-forest history-reselect" data-style="${escapeHtml(style.id)}">Chọn lại</button>` : ""}
          <button type="button" class="btn-link-danger" data-delete="${Number(h.id)}">Xóa</button>
        </div>`;
      return li;
    }));
  }

  historyList.addEventListener("click", async (e) => {
    const del = e.target.closest("button[data-delete]");
    if (del) {
      if (!window.confirm("Xóa lượt tư vấn này cùng ảnh đã lưu?")) return;
      try {
        await window.API.delete(`/consultation/${del.dataset.delete}`);
        renderHistory();
      } catch (err) {
        window.alert(describeError(err).message);
      }
      return;
    }
    const btn = e.target.closest("button[data-style]");
    if (!btn) return;
    const style = HAIRSTYLES.find((s) => s.id === btn.dataset.style);
    if (!style) return;
    state.selectedStyle = style;
    revealStyle(style);
    selectedStyleLabel.textContent = style.name;
    selectedStyleLabel.classList.add("is-active");
    renderHairstyles();
    updateConsultButton();
    hairstyleGrid.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.getElementById("btn-clear-history")?.addEventListener("click", async () => {
    const ids = [...historyList.querySelectorAll("button[data-delete]")].map((b) => b.dataset.delete);
    if (!ids.length || !window.confirm("Xóa toàn bộ lịch sử tư vấn đang hiển thị cùng ảnh đã lưu?")) return;
    for (const id of ids) {
      try { await window.API.delete(`/consultation/${id}`); } catch (err) { /* bỏ qua lượt lỗi */ }
    }
    renderHistory();
  });

  window.addEventListener("salonbook:auth-changed", () => { loadCurrentUser(); renderHistory(); });

  // (Sự kiện cũ từ gương AR, giữ để tương thích; gương màu nhuộm không còn phát)
  document.addEventListener("salonbook:tryon-gender", (e) => setGender(e.detail?.gender, false));

  // Gương thử tóc AR (js/hair-tryon.js) gửi kiểu tóc khách vừa thử -> chọn luôn ở bước 02
  document.addEventListener("salonbook:tryon-select-style", (e) => {
    const style = HAIRSTYLES.find((s) => s.id === e.detail?.id);
    if (!style) return;
    state.selectedStyle = style;
    revealStyle(style);
    selectedStyleLabel.textContent = style.name;
    selectedStyleLabel.classList.add("is-active");
    renderHairstyles();
    updateConsultButton();
  });

  // Khởi tạo giao diện ban đầu
  renderHairstyles();
  updateConsultButton();
  loadServerConfig();
  loadCurrentUser();
  renderHistory();
});
