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
  const ALLOWED_TYPES = ["image/jpeg", "image/png"];
  const ALLOWED_EXT_REGEX = /\.(jpe?g|png)$/i;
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

    // 1. Kiểm tra định dạng JPG / PNG (cả MIME type lẫn đuôi file)
    const isValidType =
      ALLOWED_TYPES.includes(file.type) || ALLOWED_EXT_REGEX.test(file.name);
    if (!isValidType) {
      showError("Định dạng không hợp lệ. Chỉ chấp nhận ảnh JPG hoặc PNG.");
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

  // Đọc yêu cầu bằng từ khoá (mô phỏng): điều chỉnh điểm, ghi chú và gợi ý thêm kiểu tóc
  const PROMPT_RULES = [
    { re: /ngắn|gọn/, fit: ["layer-bob", "french-bob", "side-part", "two-block", "undercut", "textured-crop", "quiff", "buzz-cut"],
      note: "Bạn muốn tóc ngắn, gọn gàng" },
    { re: /dài|giữ độ dài|giữ tóc/, fit: ["soft-layer", "beach-waves", "curtain-bangs", "wavy-lob"],
      note: "Bạn muốn giữ độ dài tóc" },
    { re: /đi làm|công sở|lịch sự|văn phòng/, fit: ["side-part", "layer-bob", "soft-layer", "two-block"],
      note: "Ưu tiên kiểu lịch sự cho môi trường công sở" },
    { re: /dễ chăm|ít chăm|lười|nhanh|đơn giản/, fit: ["buzz-cut", "textured-crop", "soft-layer", "layer-bob"],
      note: "Ưu tiên kiểu dễ chăm sóc, ít tốn thời gian tạo kiểu" },
    { re: /cá tính|nổi bật|phá cách|ấn tượng/, fit: ["french-bob", "quiff", "undercut", "beach-waves"],
      note: "Bạn thích phong cách cá tính, nổi bật" },
    { re: /mặt tròn|má bầu/, fit: ["quiff", "side-part", "soft-layer", "curtain-bangs", "wavy-lob"],
      note: "Mặt tròn: nên chọn kiểu tạo chiều cao ở đỉnh đầu hoặc tóc ôm hai bên má" },
    { re: /mặt dài|trán cao/, fit: ["two-block", "textured-crop", "curtain-bangs", "french-bob"],
      note: "Mặt dài / trán cao: kiểu có mái giúp cân đối gương mặt" },
    { re: /mỏng|thưa|xẹp/, fit: ["layer-bob", "wavy-lob", "beach-waves", "textured-crop", "quiff"],
      note: "Tóc mỏng: kiểu tỉa tầng hoặc tạo sóng giúp tóc trông dày hơn" },
    { re: /dày|cứng|xù/, fit: ["soft-layer", "two-block", "undercut", "buzz-cut"],
      note: "Tóc dày: kiểu tỉa mỏng hoặc cạo hai bên giúp tóc nhẹ đầu" }
  ];

  function analyzePrompt(text, style) {
    const t = text.toLowerCase();
    const matched = PROMPT_RULES.filter((rule) => rule.re.test(t));
    const sameGender = HAIRSTYLES.filter((s) => s.gender === style.gender);
    let bonus = 0;
    const notes = matched.map((rule) => {
      const ok = rule.fit.includes(style.id);
      bonus += ok ? 3 : -4;
      return `${rule.note} → ${style.name} ${ok ? "đáp ứng tốt yêu cầu này." : "chưa thật sự phù hợp yêu cầu này."}`;
    });
    // Kiểu tóc cùng nhóm khớp nhiều yêu cầu nhất (khác kiểu đang chọn)
    const alternatives = sameGender
      .filter((s) => s.id !== style.id)
      .map((s) => ({ s, hits: matched.filter((rule) => rule.fit.includes(s.id)).length }))
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 2)
      .map((x) => x.s);
    return { notes, bonus, alternatives, matched: matched.length };
  }

  consentCheckbox.addEventListener("change", () => {
    state.consentChecked = consentCheckbox.checked;
    updateConsultButton();
  });

  // Bật nút "Bắt đầu tư vấn với AI" khi đã có ảnh + đồng ý gửi ảnh (chọn kiểu tóc là tuỳ chọn)
  function updateConsultButton() {
    const canSubmit = Boolean(state.imageDataUrl) && state.consentChecked;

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
  // BƯỚC 4: GỬI ẢNH CHO AI (Back-end Laravel gọi OpenAI) → PHÂN TÍCH KIỂU TÓC CÁ NHÂN
  // Không kết nối được Back-end thì dùng kết quả MÔ PHỎNG và ghi rõ cho người dùng.
  // ========================================================================
  const resultSection = document.getElementById("consult-result");
  const loadingBox = document.getElementById("consult-loading");
  const loadingText = document.getElementById("loading-text");
  const loadingFill = document.getElementById("loading-bar-fill");
  const outputBox = document.getElementById("consult-output");
  const requirementsList = document.getElementById("consult-requirements");

  const API_BASE = (document.querySelector('meta[name="salonbook-api"]')?.content || "").replace(/\/$/, "");
  const API_TIMEOUT_MS = 150000; // tạo ảnh minh hoạ có thể mất 30–90 giây
  const LOADING_STEPS = [
    "Đang gửi ảnh chân dung tới AI…",
    "AI đang phân tích khuôn mặt và yêu cầu của bạn…",
    "AI đang chọn kiểu tóc phù hợp / không phù hợp…",
    "Đang tạo ảnh minh hoạ các kiểu tóc trên khuôn mặt bạn (30–60 giây)…"
  ];
  let isConsulting = false;

  const styleById = (id) => HAIRSTYLES.find((s) => s.id === id) || null;
  const escapeHtml = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Mã băm ổn định: cùng ảnh luôn ra cùng kết quả mô phỏng
  function hashText(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash;
  }

  // Salon có dịch vụ phù hợp, ưu tiên điểm đánh giá cao rồi giá thấp
  function suggestSalons(serviceValue, limit = 3, gender = null) {
    if (typeof products === "undefined" || !Array.isArray(products)) return [];
    // Kiểu tóc nam không gợi ý salon chỉ phục vụ nữ và ngược lại
    const excluded = gender === "nam" ? "nu" : gender === "nu" ? "nam" : null;
    return products
      .filter((salon) => salon.salonType !== excluded)
      .map((salon) => {
        const service = (salon.servicesList || []).find((sv) => sv.value === serviceValue);
        return service ? { salon, service } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.salon.rating - a.salon.rating || a.service.price - b.service.price)
      .slice(0, limit);
  }

  const formatVND = (n) => n.toLocaleString("vi-VN") + " ₫";

  function dataUrlToBlob(dataUrl) {
    const [head, body] = dataUrl.split(",");
    const mime = head.match(/data:(.*?);/)[1];
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  // Gọi API Back-end: POST /api/consultation/ai (multipart: image, prompt, gender, selected_style, consent)
  async function requestAiConsultation() {
    if (!API_BASE) throw Object.assign(new Error("Chưa cấu hình địa chỉ Back-end"), { kind: "offline" });
    const form = new FormData();
    const blob = dataUrlToBlob(state.imageDataUrl);
    form.append("image", blob, blob.type === "image/png" ? "portrait.png" : "portrait.jpg");
    form.append("consent", "1");
    form.append("gender", state.selectedStyle ? state.selectedStyle.gender : state.gender);
    if (state.selectedStyle) form.append("selected_style", state.selectedStyle.id);
    if (state.prompt) form.append("prompt", state.prompt);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), API_TIMEOUT_MS);
    let res;
    try {
      res = await fetch(`${API_BASE}/api/consultation/ai`, {
        method: "POST",
        body: form,
        headers: { Accept: "application/json" },
        signal: ctrl.signal
      });
    } catch (err) {
      throw Object.assign(new Error("Không kết nối được máy chủ AI"), { kind: "offline" });
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const kind = res.status === 422 ? "invalid" : res.status === 429 ? "limit" : res.status === 503 ? "offline" : "server";
      throw Object.assign(new Error(data.message || `Lỗi máy chủ (${res.status})`), { kind });
    }
    return { source: "ai", analysis: data.analysis, illustrations: data.illustrations || {} };
  }

  // Kết quả MÔ PHỎNG khi chưa kết nối AI: xếp 6 kiểu cùng nhóm theo yêu cầu khách + mã băm ảnh
  function simulateConsultation() {
    const gender = state.selectedStyle ? state.selectedStyle.gender : state.gender;
    const seed = hashText(`${state.fileName}|${state.fileSize}|${state.imageDataUrl.length}`);
    const shapes = [
      ["oval", "Trái xoan (Oval)"], ["round", "Mặt tròn"], ["square", "Mặt vuông"], ["heart", "Trái tim"], ["long", "Mặt dài"]
    ];
    const [, shapeLabel] = shapes[seed % shapes.length];
    const ranked = HAIRSTYLES.filter((s) => s.gender === gender)
      .map((s) => {
        const info = state.prompt ? analyzePrompt(state.prompt, s) : { bonus: 0 };
        return { s, score: 62 + (hashText(s.id + seed) % 30) + info.bonus * 2 };
      })
      .sort((a, b) => b.score - a.score);
    const toItem = ({ s, score }, reason) => ({
      style_id: s.id, name: s.name, short_desc: s.description.split(",")[0].toLowerCase(),
      reason, score: Math.max(30, Math.min(97, score))
    });
    const analysis = {
      face_detected: true,
      face_shape_label: `${shapeLabel} (mô phỏng)`,
      features: ["Kết quả mô phỏng — chưa phân tích ảnh thật", "Kết nối Back-end AI để nhận phân tích chi tiết khuôn mặt"],
      overall_tips: ["Ưu tiên kiểu tóc cân đối với gò má và trán", "Trao đổi thêm với stylist tại salon trước khi cắt"],
      best: ranked.slice(0, 2).map((x) => toItem(x, x.s.tips[0])),
      good: ranked.slice(2, 4).map((x) => toItem(x, x.s.tips[0])),
      unsuitable: ranked.slice(4, 6).map((x) => toItem(x, "Ít phù hợp hơn so với các kiểu còn lại (mô phỏng).")),
      selected_style_review: state.selectedStyle ? {
        style_id: state.selectedStyle.id,
        verdict: ranked.findIndex((x) => x.s.id === state.selectedStyle.id) < 2 ? "phu_hop" : "can_nhac",
        comment: state.selectedStyle.description
      } : null,
      prompt_notes: state.prompt && state.selectedStyle ? analyzePrompt(state.prompt, state.selectedStyle).notes : [],
      care_tips: []
    };
    return { source: "simulated", analysis, illustrations: {} };
  }

  // Một tầng kiểu tóc: có ảnh AI thì hiện dải 4 ảnh + chú thích, không thì hiện thẻ ảnh mẫu SalonBook
  function renderTier(el, items, stripUrl, tierClass) {
    items = (items || []).slice(0, 4);
    if (!items.length) {
      el.innerHTML = '<p class="tier-empty">Không có kiểu nào trong nhóm này.</p>';
      return;
    }
    const captions = items.map((it) => `
      <figcaption class="tier-caption">
        <strong>${escapeHtml(it.name)}</strong>
        <span>(${escapeHtml(it.short_desc)})</span>
        <em>${escapeHtml(it.reason)}</em>
      </figcaption>`).join("");

    if (stripUrl) {
      el.innerHTML = `
        <figure class="tier-strip" style="--cols:${items.length}">
          <img src="${stripUrl}" alt="Ảnh minh hoạ AI: ${escapeHtml(items.map((i) => i.name).join(", "))}">
          <div class="tier-captions">${captions}</div>
        </figure>`;
      return;
    }
    el.innerHTML = `<div class="tier-cards">${items.map((it) => {
      const style = styleById(it.style_id);
      const media = style
        ? `<img src="${style.image}" alt="" loading="lazy">`
        : `<span class="tier-placeholder" aria-hidden="true">${escapeHtml(it.name.charAt(0))}</span>`;
      return `
        <figure class="tier-card ${tierClass}">
          <div class="tier-media">${media}${it.score != null ? `<span class="tier-score">${it.score}%</span>` : ""}</div>
          <figcaption class="tier-caption">
            <strong>${escapeHtml(it.name)}</strong>
            <span>(${escapeHtml(it.short_desc)})</span>
            <em>${escapeHtml(it.reason)}</em>
          </figcaption>
        </figure>`;
    }).join("")}</div>`;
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
    const a = result.analysis;
    const isAi = result.source === "ai";
    document.getElementById("result-source-badge").textContent = isAi ? "KẾT QUẢ TỪ AI" : "KẾT QUẢ MÔ PHỎNG";
    document.getElementById("result-source-badge").classList.toggle("is-ai", isAi);
    document.getElementById("result-source-note").innerHTML = isAi
      ? "Phân tích do <strong>AI</strong> tạo ra từ ảnh của bạn, mang tính tham khảo. Ảnh minh hoạ là ảnh AI tạo, kết quả cắt thực tế phụ thuộc chất tóc và tay nghề stylist."
      : `Chưa kết nối được máy chủ AI${result.reason ? ` (${escapeHtml(result.reason)})` : ""}, đây là <strong>kết quả mô phỏng</strong> cho bản demo. Ảnh của bạn chưa được gửi đi.`;

    document.getElementById("result-user-photo").src = state.imageDataUrl;
    document.getElementById("result-face-shape").textContent = a.face_shape_label || "—";
    fillList("result-features", a.features);
    fillList("result-overall", a.overall_tips);

    const ill = result.illustrations || {};
    renderTier(document.getElementById("tier-best"), a.best, ill.best, "is-best");
    renderTier(document.getElementById("tier-good"), a.good, ill.good, "is-good");
    renderTier(document.getElementById("tier-unsuitable"), a.unsuitable, ill.unsuitable, "is-bad");

    // Nhận xét kiểu khách đang quan tâm
    const sel = a.selected_style_review;
    document.getElementById("result-selected").hidden = !sel;
    if (sel) {
      const verdict = { phu_hop: "✓ Phù hợp", can_nhac: "★ Cân nhắc", khong_phu_hop: "✕ Không phù hợp" }[sel.verdict] || "";
      const name = styleById(sel.style_id)?.name || "";
      document.getElementById("result-selected-text").textContent = `${name} — ${verdict}. ${sel.comment}`;
    }

    // Theo yêu cầu của bạn
    const promptBox = document.getElementById("result-prompt");
    promptBox.hidden = !state.prompt;
    if (state.prompt) {
      document.getElementById("result-prompt-text").textContent = `“${state.prompt}”`;
      fillList("result-prompt-notes", a.prompt_notes?.length ? a.prompt_notes
        : ["Đã ghi nhận yêu cầu, stylist sẽ trao đổi thêm khi bạn đến salon."]);
    }
    document.getElementById("result-care").hidden = !fillList("result-care-tips", a.care_tips);

    // BƯỚC 5: salon gợi ý cho kiểu phù hợp nhất → chuyển sang Booking
    const top = (a.best || [])[0];
    const topStyle = top ? styleById(top.style_id) : null;
    document.getElementById("result-top-style").textContent = top ? top.name : "phù hợp nhất";
    const gender = topStyle ? topStyle.gender : state.selectedStyle ? state.selectedStyle.gender : state.gender;
    const salons = suggestSalons(topStyle ? topStyle.serviceValue : "cat-tao-kieu", 3, gender);
    const suggestEl = document.getElementById("salon-suggest");
    suggestEl.innerHTML = salons.length
      ? salons.map(({ salon, service }) => `
          <article class="salon-suggest-card">
            <img src="${salon.image}" alt="" loading="lazy">
            <div class="salon-suggest-body">
              <h4>${escapeHtml(salon.name)}</h4>
              <p>${escapeHtml(salon.districtName)} · ★ ${salon.rating}</p>
              <p class="salon-suggest-price">${escapeHtml(service.name)}: ${formatVND(service.price)}</p>
              <a class="btn btn-yellow" href="product-detail.html?id=${salon.id}&from=tuvan${topStyle ? `&style=${encodeURIComponent(topStyle.id)}` : ""}">Đặt lịch tại đây</a>
            </div>
          </article>`).join("")
      : '<p class="suggest-empty">Chưa tải được danh sách salon. Bạn có thể vào trang Đặt lịch để chọn salon.</p>';
  }

  async function runConsultation() {
    if (isConsulting || btnStartConsult.disabled) return;
    isConsulting = true;
    clearError();
    btnStartConsult.disabled = true;
    btnStartConsult.textContent = "AI đang tư vấn…";
    resultSection.setAttribute("aria-busy", "true");

    resultSection.hidden = false;
    outputBox.hidden = true;
    loadingBox.hidden = false;
    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });

    // Thanh tiến trình chạy dần trong lúc chờ AI
    let step = 0;
    const showStep = () => {
      loadingText.textContent = LOADING_STEPS[Math.min(step, LOADING_STEPS.length - 1)];
      loadingFill.style.width = `${Math.min(92, 18 + step * 22)}%`;
      step++;
    };
    showStep();
    const ticker = setInterval(showStep, 4000);

    try {
      let result;
      try {
        result = await requestAiConsultation();
      } catch (err) {
        if (err.kind === "invalid" || err.kind === "limit") throw err;   // lỗi ảnh / quá lượt: báo cho khách
        console.warn("[SalonBook] Dùng kết quả mô phỏng:", err.message);
        await new Promise((r) => setTimeout(r, 1200));
        // Chỉ ghi lý do khi máy chủ có trả lỗi; mất kết nối thì câu thông báo mặc định đã đủ
        result = { ...simulateConsultation(), reason: err.kind === "server" ? err.message : "" };
      }

      loadingFill.style.width = "100%";
      renderResult(result);
      loadingBox.hidden = true;
      outputBox.hidden = false;
      resultSection.focus({ preventScroll: true });

      saveHistory(result);
      renderHistory();
    } catch (err) {
      console.error("Lỗi khi tư vấn:", err);
      loadingBox.hidden = true;
      outputBox.hidden = true;
      resultSection.hidden = true;
      showError(err.message || "Không tạo được kết quả tư vấn. Vui lòng thử lại.");
      document.getElementById("upload-error").scrollIntoView({ behavior: "smooth", block: "center" });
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
  // BƯỚC 5: LƯU LỊCH SỬ TƯ VẤN MÔ PHỎNG (localStorage, KHÔNG lưu ảnh)
  // ========================================================================
  const HISTORY_KEY = "salonbook_consult_history";
  const HISTORY_LIMIT = 5;
  const historySection = document.getElementById("consult-history");
  const historyList = document.getElementById("history-list");

  // Lịch sử gắn theo tài khoản đang đăng nhập; chưa đăng nhập thì là "guest"
  function ownerId() {
    const user = window.SalonBookAuth && window.SalonBookAuth.currentUser
      ? window.SalonBookAuth.currentUser()
      : null;
    return user ? user.userId : "guest";
  }

  function readHistory() {
    try {
      const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(list) ? list.filter((h) => h && h.styleId && h.createdAt) : [];
    } catch {
      return []; // dữ liệu hỏng -> coi như chưa có lịch sử
    }
  }

  function writeHistory(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
      /* localStorage bị chặn: bỏ qua, không ảnh hưởng kết quả đang hiển thị */
    }
  }

  function saveHistory(result) {
    const owner = ownerId();
    const all = readHistory();
    const mine = all.filter((h) => h.owner === owner);
    const others = all.filter((h) => h.owner !== owner);
    const top = (result.analysis.best || [])[0];
    if (!top) return;
    mine.unshift({
      owner,
      styleId: styleById(top.style_id) ? top.style_id : null,
      styleName: top.name,
      score: top.score,
      faceShape: result.analysis.face_shape_label || "",
      source: result.source,
      prompt: (state.prompt || "").slice(0, 120),
      createdAt: new Date().toISOString()
    });
    writeHistory([...mine.slice(0, HISTORY_LIMIT), ...others]);
  }

  function renderHistory() {
    const mine = readHistory().filter((h) => h.owner === ownerId());
    historySection.hidden = mine.length === 0;
    historyList.replaceChildren(
      ...mine.map((h) => {
        const style = HAIRSTYLES.find((s) => s.id === h.styleId);
        const li = document.createElement("li");
        const time = new Date(h.createdAt).toLocaleString("vi-VN", {
          hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric"
        });
        li.className = "history-item";
        li.innerHTML = `
          ${style ? `<img src="${style.image}" alt="">` : ""}
          <div>
            <strong>${escapeHtml(style ? style.name : h.styleName)}</strong>
            <span>Phù hợp ${h.score ?? "—"}%${h.source === "ai" ? "" : " (mô phỏng)"}${h.faceShape ? ` · ${escapeHtml(h.faceShape)}` : ""} · ${time}</span>
          </div>
          ${style ? `<button type="button" class="btn btn-outline-forest history-reselect" data-style="${h.styleId}">Chọn lại</button>` : ""}`;
        return li;
      })
    );
  }

  historyList.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-style]");
    if (!btn) return;
    const style = HAIRSTYLES.find((s) => s.id === btn.dataset.style);
    if (!style) return;
    state.selectedStyle = style;
    // Nếu kiểu nằm ngoài 3 kiểu đầu thì mở rộng danh sách để thấy được highlight
    revealStyle(style);
    selectedStyleLabel.textContent = style.name;
    selectedStyleLabel.classList.add("is-active");
    renderHairstyles();
    updateConsultButton();
    hairstyleGrid.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.getElementById("btn-clear-history").addEventListener("click", () => {
    if (!window.confirm("Xóa toàn bộ lịch sử tư vấn trên trình duyệt này?")) return;
    const owner = ownerId();
    writeHistory(readHistory().filter((h) => h.owner !== owner));
    renderHistory();
  });

  document.addEventListener("salonbook:auth-changed", renderHistory);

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
  renderHistory();
});