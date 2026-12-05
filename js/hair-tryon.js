/* ==========================================================================
   SALONBOOK - GƯƠNG THỬ MÀU NHUỘM AR (trang tuvan.html)
   - Bật camera trước, mô hình MediaPipe Hair Segmenter tách vùng tóc thật
     ngay trên trình duyệt (không gửi khung hình lên máy chủ).
   - Chỉ nhuộm lại các điểm ảnh thuộc vùng tóc: giữ nguyên vân tóc, độ bóng,
     vùng sáng tối gốc, chỉ đổi sắc độ màu -> trông như tóc thật đã nhuộm.
   - Có màu một tông, highlight (sợi sáng) và ombre (chân tối, ngọn sáng),
     thanh "Độ đậm màu", nút giữ để xem tóc gốc, chụp ảnh và tải về máy.
   - Thước cự ly (Quá xa · Đạt chuẩn · Quá gần) tính theo bề rộng vùng tóc.
   - Gương chỉ dùng camera trực tiếp; ảnh tải / chụp ở thẻ 01 chỉ để gửi cho AI.
   Thử KIỂU tóc do phần Tư vấn AI đảm nhận (ảnh minh hoạ do AI tạo).
   ========================================================================== */

(() => {
  "use strict";

  // ---------- 1. CẤU HÌNH ----------
  const MP_VERSION = "0.10.14";
  const MP_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/vision_bundle.mjs`;
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
  // Mô hình tách tóc chính thức của Google MediaPipe (~0,8 MB)
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite";
  const MODEL_TIMEOUT_MS = 20000;

  // Cự ly theo tỉ lệ bề rộng vùng tóc / bề rộng khung hình (tương đương 50 – 70 cm)
  const TOO_CLOSE = 0.72;
  const TOO_FAR = 0.24;
  const MIN_HAIR_SHARE = 0.006;   // dưới 0,6% khung hình coi như chưa thấy tóc
  const SEG_INTERVAL_MS = 45;      // tách tóc tối đa ~22 lần/giây, nhuộm vẫn chạy mỗi khung hình
  const MAX_SIDE = 800;            // giới hạn độ phân giải xử lý để máy yếu vẫn mượt

  const STATUS = {
    idle: { text: "SẴN SÀNG", tone: "muted" },
    loading: { text: "ĐANG TẢI MÔ HÌNH NHẬN DIỆN TÓC...", tone: "muted" },
    searching: { text: "CHƯA THẤY TÓC · ĐƯA ĐẦU VÀO GIỮA KHUNG", tone: "warn" },
    "too-close": { text: "QUÁ GẦN · HÃY LÙI RA XA CAMERA", tone: "warn" },
    "too-far": { text: "QUÁ XA · HÃY TIẾN LẠI GẦN HƠN", tone: "warn" },
    tracking: { text: "ĐÃ NHẬN DIỆN TÓC · ĐANG NHUỘM THỬ", tone: "ok" },
    original: { text: "ĐANG XEM TÓC GỐC", tone: "muted" },
    failed: { text: "CHƯA TẢI ĐƯỢC MÔ HÌNH · CHỈ HIỂN THỊ CAMERA", tone: "warn" }
  };

  // ---------- 2. BẢNG MÀU NHUỘM ----------
  // mode: solid = một tông; highlight = sợi sáng xen kẽ; ombre = chân tóc giữ màu gốc, ngọn chuyển màu
  const COLORS = [
    { id: "den-tu-nhien", name: "Đen tự nhiên", hex: "#1f1a17" },
    { id: "nau-lanh", name: "Nâu lạnh", hex: "#5b4a3f" },
    { id: "nau-tra-sua", name: "Nâu trà sữa", hex: "#8c6a52" },
    { id: "nau-tay", name: "Nâu tây", hex: "#6e3f25" },
    { id: "vang-caramel", name: "Vàng caramel", hex: "#b47a3a" },
    { id: "do-ruou-vang", name: "Đỏ rượu vang", hex: "#6f1d2e" },
    { id: "hong-khoi", name: "Hồng khói", hex: "#a8737f" },
    { id: "tim-khoi", name: "Tím khói", hex: "#5c4870" },
    { id: "xanh-den", name: "Xanh đen", hex: "#24324a" },
    { id: "xam-khoi", name: "Xám khói", hex: "#85868b" },
    { id: "highlight-caramel", name: "Highlight caramel", hex: "#c08a4a", mode: "highlight", base: "#3a2a20" },
    { id: "ombre-xam-khoi", name: "Ombre xám khói", hex: "#9a9aa0", mode: "ombre", base: "#2a2420" }
  ];

  const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const luma = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  // ---------- 3. DOM ----------
  const root = document.getElementById("hair-tryon");
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);

  const introView = $("#tryon-intro");
  const stageView = $("#tryon-stage");
  const canvas = $("#tryon-canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const video = $("#tryon-video");
  const statusPill = $("#tryon-status");
  const meter = $("#tryon-meter");
  const meterDot = $("#tryon-meter-dot");
  const guideFrame = $("#tryon-guide-frame");
  const errorBox = $("#tryon-error");
  const colorList = $("#tryon-colors");
  const intensityInput = $("#tryon-intensity");
  const intensityValue = $("#tryon-intensity-value");
  const compareBtn = $("#tryon-compare");
  const captureBox = $("#tryon-capture");
  const captureImg = $("#tryon-capture-img");
  const downloadLink = $("#tryon-download");
  const btnGuideToggle = $("#tryon-toggle-guide");
  const guideDialog = document.getElementById("tryon-guide-dialog");

  const state = {
    mode: null,             // "camera" khi gương đang mở
    colorId: COLORS[2].id,
    intensity: 0.75,
    showOriginal: false,
    status: "idle",
    stream: null,
    raf: 0,
    segmenter: null,
    modelFailed: false,
    lastVideoTime: -1,
    lastSegAt: 0,
    mask: null,             // Float32Array độ tin cậy "là tóc" (đã lật gương, đã làm mượt theo thời gian)
    maskW: 0,
    maskH: 0,
    hairBox: null,          // khung bao vùng tóc {x0, y0, x1, y1, share}
    hairLuma: 0.15,         // độ sáng trung bình của tóc gốc (làm mượt)
    lastHairSeen: 0,
    showGuide: true,
    captureUrl: null
  };

  // ---------- 4. MÔ HÌNH TÁCH TÓC ----------
  let modelPromise = null;
  function loadSegmenter() {
    if (modelPromise) return modelPromise;
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Hết thời gian tải mô hình")), MODEL_TIMEOUT_MS));
    modelPromise = Promise.race([timeout, (async () => {
      const { FilesetResolver, ImageSegmenter } = await import(MP_BUNDLE);
      const files = await FilesetResolver.forVisionTasks(MP_WASM);
      const create = (delegate) => ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: MP_MODEL, delegate },
        runningMode: "VIDEO",
        outputConfidenceMasks: true,
        outputCategoryMask: false
      });
      // Ưu tiên GPU, máy không hỗ trợ WebGL thì dùng CPU
      return create("GPU").catch(() => create("CPU"));
    })()]).then((seg) => {
      state.segmenter = seg;
      return seg;
    }).catch((err) => {
      state.modelFailed = true;
      modelPromise = null;          // cho phép thử lại ở lần mở gương sau
      console.warn("[SalonBook] Không tải được mô hình tách tóc:", err);
      throw err;
    });
    return modelPromise;
  }

  // Nhận mask từ MediaPipe -> lật gương, làm mượt theo thời gian, tính khung bao vùng tóc
  function ingestMask(result) {
    const masks = result.confidenceMasks;
    if (!masks || !masks.length) return;
    const m = masks[masks.length > 1 ? 1 : 0];   // lớp 1 = tóc
    const w = m.width, h = m.height;
    const src = m.getAsFloat32Array();
    if (!state.mask || state.maskW !== w || state.maskH !== h) {
      state.mask = new Float32Array(w * h);
      state.maskW = w;
      state.maskH = h;
    }
    const dst = state.mask;
    const k = 0.55;                              // tỉ trọng khung mới, giảm nhấp nháy viền tóc
    let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const v = src[row + (w - 1 - x)];        // lật ngang cho khớp hình gương
        const i = row + x;
        const s = dst[i] + (v - dst[i]) * k;
        dst[i] = s;
        if (s > 0.5) {
          count++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    const share = count / (w * h);
    state.hairBox = share >= MIN_HAIR_SHARE ? { x0, y0, x1, y1, share } : null;
    if (state.hairBox) state.lastHairSeen = performance.now();
  }

  // ---------- 5. NHUỘM MÀU TRÊN TÓC THẬT ----------
  // Ý tưởng: giữ "vân" độ sáng của từng sợi tóc (L - L trung bình), dời độ sáng chung
  // về độ sáng của màu nhuộm, rồi phủ sắc màu nhuộm theo đúng độ sáng mới.
  function recolor(W, H) {
    const box = state.hairBox;
    if (!box || !state.mask) return;
    const color = COLORS.find((c) => c.id === state.colorId);
    const target = hexToRgb(color.hex);
    const base = color.base ? hexToRgb(color.base) : target;
    const mw = state.maskW, mh = state.maskH, mask = state.mask;
    const sx = mw / W, sy = mh / H;

    // Chỉ xử lý trong khung bao vùng tóc (nới thêm một chút cho viền mềm)
    const pad = 6;
    const X0 = Math.max(0, Math.floor(box.x0 / sx) - pad);
    const X1 = Math.min(W - 1, Math.ceil(box.x1 / sx) + pad);
    const Y0 = Math.max(0, Math.floor(box.y0 / sy) - pad);
    const Y1 = Math.min(H - 1, Math.ceil(box.y1 / sy) + pad);
    const bw = X1 - X0 + 1, bh = Y1 - Y0 + 1;
    if (bw <= 0 || bh <= 0) return;

    const img = ctx.getImageData(X0, Y0, bw, bh);
    const d = img.data;
    const strength = state.intensity;
    const tL = Math.max(0.06, luma(...target));
    const bL = Math.max(0.06, luma(...base));
    const hairL = Math.max(0.04, state.hairLuma);
    // Tóc gốc càng tối mà nhuộm màu càng sáng thì càng cần kéo giãn vân tóc để không bị bệt
    const contrastFor = (L) => 1.1 * Math.sqrt(Math.min(4, Math.max(1, L / hairL)));
    const cT = contrastFor(tL), cB = contrastFor(bL);
    const hairHeight = Math.max(1, (box.y1 - box.y0) / sy);
    const hairTop = box.y0 / sy;

    let sumL = 0, sumW = 0;
    for (let y = 0; y < bh; y++) {
      const py = Y0 + y;
      const my = Math.min(mh - 1, Math.floor(py * sy));
      // Ombre: 0 ở chân tóc -> 1 ở ngọn
      const along = Math.min(1, Math.max(0, (py - hairTop) / hairHeight));
      const ombre = Math.min(1, Math.max(0, (along - 0.3) / 0.45));
      for (let x = 0; x < bw; x++) {
        const px = X0 + x;
        const conf = mask[my * mw + Math.min(mw - 1, Math.floor(px * sx))];
        if (conf < 0.3) continue;
        // Viền mềm: 0,3 -> 0,85 chuyển dần
        let a = Math.min(1, (conf - 0.3) / 0.55);
        a = a * a * (3 - 2 * a);
        const i = (y * bw + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const L = luma(r, g, b);
        // Ở viền (mô hình chưa chắc chắn), điểm ảnh sáng/tối lệch hẳn so với tóc thường là nền -> bỏ qua dần
        if (conf < 0.9) {
          const diff = Math.abs(L - hairL);
          const gate = diff < 0.12 ? 1 : diff > 0.3 ? 0 : 1 - (diff - 0.12) / 0.18;
          a *= gate + (1 - gate) * Math.max(0, (conf - 0.6) / 0.3);
          if (a <= 0.01) continue;
        }
        if (conf > 0.6) { sumL += L; sumW++; }

        // Trộn giữa màu nền (base) và màu nhấn (target) theo kiểu nhuộm
        let mix = 1;
        if (color.mode === "highlight") {
          // sợi sáng dọc theo chiều tóc, rộng hẹp không đều cho tự nhiên
          // sợi sáng mảnh, không đều, dày dần về phía ngọn (kiểu balayage) và ưu tiên sợi vốn đã sáng
          const wob = Math.sin(py * 0.011 + px * 0.004) * 3.1;
          const t = 0.6 * Math.sin(px * 0.31 + wob) + 0.4 * Math.sin(px * 0.093 + wob * 0.6 + 2.1)
            + 0.25 * Math.sin(px * 0.73 + wob * 1.7);
          const streak = Math.min(1, Math.max(0, (t - 0.35) / 0.4));
          const ends = 0.25 + 0.75 * Math.min(1, along / 0.7);
          mix = streak * ends * (0.75 + Math.min(0.25, Math.max(0, (L - hairL) * 2)));
        } else if (color.mode === "ombre") {
          mix = ombre;
        }
        const cr = base[0] + (target[0] - base[0]) * mix;
        const cg = base[1] + (target[1] - base[1]) * mix;
        const cb = base[2] + (target[2] - base[2]) * mix;
        const cL = bL + (tL - bL) * mix;
        const con = cB + (cT - cB) * mix;

        // Độ sáng mới = độ sáng màu nhuộm + vân tóc gốc (đã kéo giãn)
        // Viền tóc lẫn nền sáng: giới hạn độ lệch để không tạo quầng sáng quanh tóc
        const dev = Math.max(-0.3, Math.min(conf > 0.7 ? 0.35 : 0.12, L - hairL));
        const newL = Math.min(1.25, Math.max(0.01, cL + dev * con));
        const ratio = newL / cL;
        let nr = cr * ratio, ng = cg * ratio, nb = cb * ratio;
        // Vùng bóng sáng vượt ngưỡng thì ngả trắng như ánh đèn trên tóc thật
        if (ratio > 1 && conf > 0.7) {
          const lift = Math.min(0.85, (ratio - 1) * 0.6);
          nr += (255 - nr) * lift; ng += (255 - ng) * lift; nb += (255 - nb) * lift;
        }
        // Ombre giữ một phần màu gốc ở chân tóc
        const k = a * strength * (color.mode === "ombre" ? 0.35 + 0.65 * mix : 1);
        d[i] = r + (Math.min(255, nr) - r) * k;
        d[i + 1] = g + (Math.min(255, ng) - g) * k;
        d[i + 2] = b + (Math.min(255, nb) - b) * k;
      }
    }
    ctx.putImageData(img, X0, Y0);
    // Cập nhật độ sáng trung bình tóc gốc (đo trước khi nhuộm, làm mượt)
    if (sumW > 50) state.hairLuma += (sumL / sumW - state.hairLuma) * 0.2;
  }

  function drawSource() {
    const W = canvas.width, H = canvas.height;
    ctx.save();
    // Hiển thị dạng gương (lật ngang) giống camera trước của điện thoại
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, W, H);
    ctx.restore();
  }

  // ---------- 6. VÒNG LẶP CAMERA ----------
  function renderFrame() {
    state.raf = requestAnimationFrame(renderFrame);
    if (state.mode !== "camera" || video.readyState < 2) return;
    const W = canvas.width, H = canvas.height;
    drawSource();

    if (state.modelFailed) { setStatus("failed"); updateMeter(null); return; }
    if (!state.segmenter) { setStatus("loading"); return; }

    const now = performance.now();
    if (video.currentTime !== state.lastVideoTime && now - state.lastSegAt >= SEG_INTERVAL_MS) {
      state.lastVideoTime = video.currentTime;
      state.lastSegAt = now;
      try {
        state.segmenter.segmentForVideo(video, now, ingestMask);
      } catch (err) {
        console.warn("[SalonBook] Lỗi tách tóc trên khung hình:", err);
      }
    }

    if (!state.hairBox || now - state.lastHairSeen > 700) {
      setStatus("searching");
      updateMeter(null);
      return;
    }
    const ratio = (state.hairBox.x1 - state.hairBox.x0) / state.maskW;
    updateMeter(ratio);
    if (state.showOriginal) { setStatus("original"); return; }
    setStatus(ratio > TOO_CLOSE ? "too-close" : ratio < TOO_FAR ? "too-far" : "tracking");
    recolor(W, H);
  }

  // ---------- 7. TRẠNG THÁI GIAO DIỆN ----------
  function setStatus(key) {
    if (state.status === key) return;
    state.status = key;
    const s = STATUS[key];
    statusPill.textContent = s.text;
    statusPill.dataset.tone = s.tone;
    guideFrame.classList.toggle("is-ok", key === "tracking");
  }

  function updateMeter(ratio) {
    if (ratio == null) {
      meterDot.style.left = "50%";
      meterDot.dataset.state = "idle";
      return;
    }
    // Trái = quá xa, giữa = đạt chuẩn, phải = quá gần
    const pos = Math.max(5, Math.min(95, ((ratio - 0.08) / (0.88 - 0.08)) * 100));
    meterDot.style.left = `${pos}%`;
    meterDot.dataset.state = ratio > TOO_CLOSE ? "near" : ratio < TOO_FAR ? "far" : "ok";
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = !msg;
  }

  function showIntroError(msg) {
    const el = $("#tryon-intro-error");
    el.textContent = msg;
    el.hidden = !msg;
  }

  function openStage() {
    state.mode = "camera";
    state.mask = null;
    state.hairBox = null;
    state.lastHairSeen = 0;
    state.status = null;
    introView.hidden = true;
    stageView.hidden = false;
    meter.hidden = false;
    clearCapture();
    showError("");
    stageView.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- 8. BẬT CAMERA ----------
  async function startCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showIntroError("Trình duyệt chỉ cho mở camera trên trang https hoặc localhost. Hãy mở trang bằng GitHub Pages, Live Server hoặc localhost.");
      return;
    }
    openStage();
    setStatus("loading");
    // Tải mô hình song song với lúc xin quyền camera
    state.modelFailed = false;
    const modelReady = loadSegmenter();
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 }, frameRate: { ideal: 30, max: 30 } }
      });
    } catch (err) {
      closeStage();
      showIntroError(err && err.name === "NotAllowedError"
        ? "Bạn chưa cho phép SalonBook dùng camera. Hãy bấm biểu tượng camera trên thanh địa chỉ để cấp quyền rồi thử lại."
        : "Không mở được camera trên thiết bị này. Hãy kiểm tra camera có đang bị ứng dụng khác sử dụng không.");
      return;
    }
    video.srcObject = state.stream;
    await video.play().catch(() => {});
    await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener("loadeddata", r, { once: true })));
    const vw = video.videoWidth || 720, vh = video.videoHeight || 960;
    const scale = Math.min(1, MAX_SIDE / Math.max(vw, vh));
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    cancelAnimationFrame(state.raf);
    renderFrame();

    modelReady.catch(() => {
      if (state.mode === "camera") {
        showError("Không tải được mô hình nhận diện tóc (cần kết nối Internet ổn định). Gương vẫn hiển thị camera, hãy đóng gương và mở lại để thử tải lại.");
      }
    });
  }

  // ---------- 9. ĐÓNG GƯƠNG (luôn tắt camera) ----------
  function stopCamera() {
    if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
    video.srcObject = null;
    cancelAnimationFrame(state.raf);
  }

  function closeStage() {
    stopCamera();
    state.mode = null;
    clearCapture();
    stageView.hidden = true;
    introView.hidden = false;
  }

  // ---------- 10. CHỤP ẢNH GƯƠNG ----------
  function clearCapture() {
    if (state.captureUrl) URL.revokeObjectURL(state.captureUrl);
    state.captureUrl = null;
    captureBox.hidden = true;
  }

  function capture() {
    if (!state.hairBox) {
      showError("Chưa nhận diện được tóc — hãy đưa đầu vào giữa khung, đủ sáng rồi chụp lại.");
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) return;
      clearCapture();
      state.captureUrl = URL.createObjectURL(blob);
      captureImg.src = state.captureUrl;
      downloadLink.href = state.captureUrl;
      downloadLink.download = `salonbook-thu-mau-${state.colorId}.png`;
      captureBox.hidden = false;
      showError("");
    }, "image/png");
  }

  // ---------- 11. ĐIỀU KHIỂN ----------
  function swatchBg(c) {
    if (c.mode === "highlight") return `repeating-linear-gradient(100deg, ${c.base} 0 5px, ${c.hex} 5px 9px)`;
    if (c.mode === "ombre") return `linear-gradient(180deg, ${c.base} 20%, ${c.hex} 85%)`;
    return c.hex;
  }

  function renderControls() {
    colorList.innerHTML = COLORS.map((c) => `
      <button type="button" class="tryon-swatch${c.id === state.colorId ? " is-active" : ""}" role="radio"
        aria-checked="${c.id === state.colorId}" data-color="${c.id}" title="${c.name}" aria-label="${c.name}"
        style="--swatch:${swatchBg(c)}"></button>`).join("");
    $("#tryon-color-name").textContent = COLORS.find((c) => c.id === state.colorId).name;
    intensityValue.textContent = `${Math.round(state.intensity * 100)}%`;
  }

  colorList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-color]");
    if (!btn) return;
    state.colorId = btn.dataset.color;
    renderControls();
  });

  intensityInput.addEventListener("input", () => {
    state.intensity = Number(intensityInput.value) / 100;
    renderControls();
  });

  // Giữ nút để xem tóc gốc, thả ra quay lại màu nhuộm
  const holdOn = (e) => { e.preventDefault(); state.showOriginal = true; compareBtn.classList.add("is-active"); };
  const holdOff = () => { state.showOriginal = false; compareBtn.classList.remove("is-active"); };
  compareBtn.addEventListener("pointerdown", holdOn);
  ["pointerup", "pointerleave", "pointercancel"].forEach((t) => compareBtn.addEventListener(t, holdOff));
  compareBtn.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") holdOn(e); });
  compareBtn.addEventListener("keyup", holdOff);

  btnGuideToggle.addEventListener("click", () => {
    state.showGuide = !state.showGuide;
    guideFrame.hidden = !state.showGuide;
    btnGuideToggle.textContent = state.showGuide ? "Ẩn khung ngắm" : "Hiện khung ngắm";
    btnGuideToggle.setAttribute("aria-pressed", String(!state.showGuide));
  });

  $("#tryon-start-camera").addEventListener("click", () => { showIntroError(""); startCamera(); });
  $("#tryon-close").addEventListener("click", closeStage);
  $("#tryon-capture-btn").addEventListener("click", capture);
  $("#tryon-discard").addEventListener("click", clearCapture);
  // Cẩm nang đặt camera
  root.querySelectorAll("[data-open-guide]").forEach((b) => b.addEventListener("click", () => guideDialog?.showModal()));
  guideDialog?.querySelector("[data-close-guide]")?.addEventListener("click", () => guideDialog.close());
  guideDialog?.addEventListener("click", (e) => { if (e.target === guideDialog) guideDialog.close(); });

  // Rời trang / chuyển tab thì tắt camera
  document.addEventListener("visibilitychange", () => { if (document.hidden && state.mode === "camera") closeStage(); });
  window.addEventListener("pagehide", stopCamera);

  renderControls();

  // Dùng bởi js/tuvan.js (đóng gương khi đổi tab) và kiểm thử tự động
  window.SalonBookHairTryOn = {
    state, COLORS,
    startCamera: () => { showIntroError(""); startCamera(); },
    close: () => { if (state.mode) closeStage(); }
  };
})();
