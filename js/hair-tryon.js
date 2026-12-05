/* ==========================================================================
   SALONBOOK - GƯƠNG THỬ TÓC AR (trang tuvan.html)
   Tham khảo luồng "Gương trải nghiệm AR" của Emoria (thử nhẫn bằng camera):
   - Màn hình thiết lập: cự ly, góc máy, ánh sáng + cam kết bảo mật.
   - Bật camera trước, nhận diện khuôn mặt ngay trên trình duyệt (MediaPipe Face Landmarker),
     tóc mẫu bám theo vị trí / kích thước / độ nghiêng của khuôn mặt.
   - Thước cự ly (Quá gần · Đạt chuẩn · Quá xa), khung ngắm, chụp ảnh gương, tải ảnh về máy.
   - Không tải được mô hình -> tự chuyển sang căn chỉnh thủ công (kéo tóc bằng chuột / ngón tay).
   - Gương chỉ dùng camera trực tiếp; ảnh tải / chụp ở thẻ 01 chỉ dùng để gửi cho AI phân tích.
   Ảnh và khung hình camera chỉ xử lý trên thiết bị, không gửi lên máy chủ.
   ========================================================================== */

(() => {
  "use strict";

  // ---------- 1. CẤU HÌNH ----------
  const MP_VERSION = "0.10.14";
  const MP_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/vision_bundle.mjs`;
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
  const MODEL_TIMEOUT_MS = 15000;

  // Ngưỡng cự ly theo tỉ lệ bề rộng khuôn mặt / bề rộng khung hình (tương đương 50 – 70 cm)
  const TOO_CLOSE = 0.6;
  const TOO_FAR = 0.26;

  // Chỉ số landmark của MediaPipe Face Mesh
  const LM = { top: 10, chin: 152, left: 234, right: 454 };
  const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
    152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

  const STATUS = {
    idle: { text: "SẴN SÀNG", tone: "muted" },
    loading: { text: "ĐANG KHỞI TẠO CẢM BIẾN...", tone: "muted" },
    searching: { text: "ĐANG TÌM KHUÔN MẶT · CĂN ĐẦU & HAI VAI VÀO KHUNG", tone: "warn" },
    "too-close": { text: "QUÁ GẦN · HÃY LÙI RA XA CAMERA", tone: "warn" },
    "too-far": { text: "QUÁ XA · HÃY TIẾN LẠI GẦN HƠN", tone: "warn" },
    tracking: { text: "ĐÃ BÁM KHUÔN MẶT · ĐẠT CHUẨN (50 – 70 CM)", tone: "ok" },
    photo: { text: "ĐÃ NHẬN DIỆN KHUÔN MẶT TRÊN ẢNH", tone: "ok" },
    manual: { text: "CĂN CHỈNH THỦ CÔNG · KÉO TÓC VÀO ĐÚNG VỊ TRÍ", tone: "muted" }
  };

  // ---------- 2. KIỂU TÓC (cùng mã với danh sách kiểu tóc ở bước 02) ----------
  // Toạ độ chuẩn hoá theo khuôn mặt: x = nửa bề rộng mặt (±1 là hai bên má),
  // y < 0 tính theo khoảng tâm mặt -> chân tóc (-1 = chân tóc), y > 0 theo tâm mặt -> cằm (1 = cằm).
  const CAP = [[0, -1.95], [-0.6, -1.88], [-1.02, -1.62], [-1.25, -1.15], [-1.33, -0.6], [-1.34, -0.1]];
  const STYLES = [
    {
      id: "layer-bob", gender: "nu", name: "Layer Bob",
      outer: [[-1.3, 0.4], [-1.26, 0.85], [-1.12, 1.15]],
      tip: [[-0.98, 1.06], [-0.9, 1.12], [-0.8, 0.98]],
      inner: [[-0.9, 0.65], [-0.96, 0.25]], close: 0.2, wave: 0, volume: 1.0
    },
    {
      id: "curtain-bangs", gender: "nu", name: "Curtain Bangs",
      outer: [[-1.38, 0.4], [-1.45, 1.0], [-1.5, 1.7], [-1.45, 2.3]],
      tip: [[-1.25, 2.42], [-1.05, 2.3], [-0.92, 2.4]],
      inner: [[-0.82, 1.7], [-0.86, 1.05], [-0.96, 0.5]], close: 0.4, wave: 0.03, volume: 1.0,
      bangs: "curtain"
    },
    {
      id: "wavy-lob", gender: "nu", name: "Wavy Lob",
      outer: [[-1.42, 0.35], [-1.5, 0.95], [-1.46, 1.55], [-1.32, 1.9]],
      tip: [[-1.15, 1.98], [-1.0, 1.86], [-0.88, 1.95]],
      inner: [[-0.82, 1.35], [-0.9, 0.8], [-0.97, 0.4]], close: 0.35, wave: 0.09, volume: 1.08
    },
    {
      id: "soft-layer", gender: "nu", name: "Soft Layer",
      outer: [[-1.36, 0.4], [-1.42, 1.1], [-1.42, 1.9], [-1.36, 2.55]],
      tip: [[-1.22, 2.45], [-1.12, 2.62], [-0.98, 2.4], [-0.88, 2.5]],
      inner: [[-0.8, 1.8], [-0.84, 1.1], [-0.95, 0.5]], close: 0.4, wave: 0.02, volume: 1.0
    },
    {
      id: "french-bob", gender: "nu", name: "French Bob",
      outer: [[-1.38, 0.3], [-1.36, 0.7], [-1.3, 0.82]],
      tip: [[-1.0, 0.84], [-0.86, 0.8]],
      inner: [[-0.92, 0.55], [-0.98, 0.2]], close: 0.15, wave: 0, volume: 1.05,
      bangs: "blunt"
    },
    {
      id: "beach-waves", gender: "nu", name: "Beach Waves",
      outer: [[-1.48, 0.35], [-1.62, 1.0], [-1.62, 1.8], [-1.52, 2.7]],
      tip: [[-1.3, 2.8], [-1.12, 2.62], [-0.95, 2.75]],
      inner: [[-0.82, 1.9], [-0.86, 1.1], [-0.97, 0.45]], close: 0.4, wave: 0.12, volume: 1.12
    },

    // ----- KIỂU TÓC NAM: tóc ngắn, kết thúc ngang thái dương / tai -----
    // cap: viền đỉnh đầu riêng (cao thấp theo độ dựng của mái), fade: hai bên cạo mờ dần
    {
      id: "side-part", gender: "nam", name: "Side Part",
      cap: [[0, -2.08], [-0.6, -2.04], [-1.05, -1.78], [-1.24, -1.3], [-1.28, -0.75]],
      outer: [[-1.2, -0.42]], tip: [[-1.08, -0.36]], inner: [[-1.0, -0.66]],
      close: -1.0, volume: 1.0, partX: -0.42, fade: 0.35
    },
    {
      id: "two-block", gender: "nam", name: "Two Block",
      cap: [[0, -2.12], [-0.62, -2.06], [-1.08, -1.8], [-1.28, -1.32], [-1.3, -0.8]],
      outer: [[-1.22, -0.42]], tip: [[-1.08, -0.36]], inner: [[-1.0, -0.66]],
      close: -1.0, volume: 1.04, fade: 0.55, bangs: "fringe"
    },
    {
      id: "undercut", gender: "nam", name: "Undercut",
      cap: [[0, -2.22], [-0.5, -2.18], [-0.92, -1.98], [-1.16, -1.6], [-1.2, -1.1], [-1.18, -0.7]],
      outer: [[-1.13, -0.42]], tip: [[-1.02, -0.36]], inner: [[-0.99, -0.66]],
      close: -1.0, volume: 1.0, fade: 0.8, slick: true
    },
    {
      id: "textured-crop", gender: "nam", name: "Textured Crop",
      cap: [[0, -1.98], [-0.6, -1.94], [-1.02, -1.7], [-1.2, -1.28], [-1.22, -0.8]],
      outer: [[-1.16, -0.42]], tip: [[-1.05, -0.36]], inner: [[-1.0, -0.66]],
      close: -1.0, volume: 1.0, fade: 0.7, bangs: "crop"
    },
    {
      id: "quiff", gender: "nam", name: "Quiff",
      cap: [[0, -2.42], [-0.42, -2.4], [-0.82, -2.16], [-1.1, -1.72], [-1.2, -1.2], [-1.18, -0.75]],
      outer: [[-1.13, -0.42]], tip: [[-1.02, -0.36]], inner: [[-0.99, -0.66]],
      close: -1.0, volume: 1.0, fade: 0.65, slick: true
    },
    {
      id: "buzz-cut", gender: "nam", name: "Buzz Cut",
      cap: [[0, -1.66], [-0.6, -1.62], [-1.0, -1.42], [-1.16, -1.05], [-1.19, -0.6]],
      outer: [[-1.16, -0.25]], tip: [[-1.04, -0.2]], inner: [[-1.0, -0.55]],
      close: -1.05, volume: 1.0, buzz: true
    }
  ];

  const COLORS = [
    { id: "den", name: "Đen tự nhiên", hex: "#1d1714" },
    { id: "hat-de", name: "Nâu hạt dẻ", hex: "#4a2c1d" },
    { id: "tra-sua", name: "Nâu trà sữa", hex: "#7a5a43" },
    { id: "nau-lanh", name: "Nâu lạnh", hex: "#4f4540" },
    { id: "caramel", name: "Vàng caramel", hex: "#a8733f" },
    { id: "hong-khoi", name: "Hồng khói", hex: "#8a5a63" }
  ];

  // ---------- 3. HÌNH HỌC ----------
  // Đường cong Catmull-Rom qua các điểm điều khiển -> nhiều điểm mịn
  function smooth(points, steps = 8) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
      for (let t = 0; t < steps; t++) {
        const s = t / steps, s2 = s * s, s3 = s2 * s;
        out.push([0, 1].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * s
          + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s3)));
      }
    }
    out.push(points[points.length - 1]);
    return out;
  }

  function mirror(points) {
    return points.map(([x, y]) => [-x, y]);
  }

  // Viền ngoài của cả mái tóc (nửa trái + nửa phải đối xứng)
  function buildHairShape(style) {
    const outerCtrl = [...(style.cap || CAP), ...style.outer].map(([x, y]) => [x * style.volume, y]);
    let outer = smooth(outerCtrl, 10);
    if (style.wave) {
      outer = outer.map(([x, y]) => (y > 0.1 ? [x + style.wave * Math.sin(y * 7.5), y] : [x, y]));
    }
    const rest = smooth([outer[outer.length - 1], ...style.tip, ...style.inner], 6).slice(1);
    const left = [...outer, ...rest, [0, style.close]];
    return [...left, ...mirror(left).reverse()];
  }

  function buildBangs(kind) {
    if (kind === "blunt") {
      const left = smooth([[0, -1.18], [-0.55, -1.12], [-0.95, -0.95], [-1.02, -0.6], [-0.98, -0.4]], 8);
      const edge = [[-0.75, -0.4], [-0.5, -0.43], [-0.25, -0.4], [0, -0.42]];
      const half = [...left, ...edge];
      return [...half, ...mirror(half).reverse()];
    }
    if (kind === "fringe") {
      // Mái Hàn rủ xuống trán, mép dưới so le
      const left = smooth([[0, -1.3], [-0.6, -1.24], [-1.0, -1.05], [-1.06, -0.78]], 8);
      const edge = [[-0.82, -0.66], [-0.62, -0.74], [-0.42, -0.62], [-0.22, -0.72], [0, -0.64]];
      const half = [...left, ...edge];
      return [...half, ...mirror(half).reverse()];
    }
    if (kind === "crop") {
      // Mái crop ngắn, bằng, ngang 1/3 trán
      const left = smooth([[0, -1.25], [-0.6, -1.2], [-0.98, -1.04], [-1.02, -0.86]], 8);
      const edge = [[-0.7, -0.84], [-0.45, -0.88], [-0.2, -0.84], [0, -0.87]];
      const half = [...left, ...edge];
      return [...half, ...mirror(half).reverse()];
    }
    if (kind === "curtain") {
      const swoop = (sign) => smooth([[0, -1.12], [-0.32, -0.82], [-0.64, -0.38], [-0.86, 0.02], [-1.0, 0.18],
        [-1.08, -0.3], [-0.98, -0.9], [-0.5, -1.22], [-0.04, -1.2]], 8).map(([x, y]) => [x * sign, y]);
      return [swoop(1), swoop(-1)];
    }
    return null;
  }

  // Sinh ngẫu nhiên có hạt giống để sợi tóc giữ cố định giữa các khung hình
  function seeded(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Các sợi tóc: xuất phát gần đường rẽ ngôi, chảy xuống và ra hai bên tới đuôi tóc
  function buildStrands(shape, seedText, style) {
    const rand = seeded([...seedText].reduce((a, c) => a + c.charCodeAt(0) * 31, 7));
    const maxY = Math.max(...shape.map((p) => p[1]));
    const minY = Math.min(...shape.map((p) => p[1]));
    const strands = [];
    if (maxY < 0) {
      // Tóc nam ngắn: sợi ngắn từ đỉnh đầu chảy ra sau / sang hai bên (vuốt ngược thì thẳng hơn)
      const n = style.buzz ? 260 : 170;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const x0 = side * rand() * 0.9;
        const y0 = minY + 0.05 + rand() * 0.35;
        const len = style.buzz ? 0.08 + rand() * 0.1 : 0.35 + rand() * 0.6;
        const dx = style.slick ? side * 0.15 * len : side * (0.25 + rand() * 0.4) * len;
        // Vuốt ngược: sợi bắt đầu ở chân tóc trán, chạy ngược lên đỉnh đầu
        const pts = style.slick
          ? smooth([[x0 * 0.8, -1.02 - rand() * 0.1], [x0 * 0.9 + dx * 0.3, (minY - 1.02) / 2], [x0 + dx, minY + 0.04]], 6)
          : smooth([[x0, y0], [x0 + dx * 0.5, y0 + len * 0.5], [x0 + dx, y0 + len]], 6);
        strands.push({
          pts,
          light: rand() > 0.5,
          width: style.buzz ? 0.5 + rand() * 0.5 : 0.4 + rand() * 0.8,
          alpha: style.slick ? 0.12 + rand() * 0.2 : 0.08 + rand() * 0.16
        });
      }
      return strands;
    }
    for (let i = 0; i < 150; i++) {
      const side = i % 2 ? 1 : -1;
      const startX = side * rand() * 0.2;
      const startY = -1.85 + rand() * 0.35;
      const endX = side * (0.85 + rand() * 0.55);
      const endY = Math.min(maxY, 0.2 + rand() * (maxY - 0.1));
      const bend = side * (0.8 + rand() * 0.5);
      strands.push({
        pts: smooth([[startX, startY], [bend * 0.9, -1.2], [side * (1.15 + rand() * 0.2), -0.2], [endX, endY]], 10),
        light: rand() > 0.55,
        width: 0.4 + rand() * 0.8,
        alpha: 0.07 + rand() * 0.14
      });
    }
    return strands;
  }

  const SHAPES = Object.fromEntries(STYLES.map((s) => {
    const shape = buildHairShape(s);
    const bangs = buildBangs(s.bangs);
    return [s.id, {
      shape,
      strands: buildStrands(shape, s.id, s),
      bangs: bangs ? (Array.isArray(bangs[0][0]) ? bangs : [bangs]) : [],
      parting: !s.bangs && !s.buzz && !s.slick,
      partX: s.partX || 0,
      fade: s.fade || 0,
      buzz: Boolean(s.buzz),
      flat: s.gender === "nam",
      maxY: Math.max(...shape.map((p) => p[1]))
    }];
  }));

  function shade(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * factor))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  // ---------- 4. DOM ----------
  const root = document.getElementById("hair-tryon");
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);

  const introView = $("#tryon-intro");
  const stageView = $("#tryon-stage");
  const canvas = $("#tryon-canvas");
  const ctx = canvas.getContext("2d");
  const video = $("#tryon-video");
  const statusPill = $("#tryon-status");
  const meter = $("#tryon-meter");
  const meterDot = $("#tryon-meter-dot");
  const guideFrame = $("#tryon-guide-frame");
  const errorBox = $("#tryon-error");
  const styleList = $("#tryon-styles");
  const colorList = $("#tryon-colors");
  const sizeInput = $("#tryon-size");
  const offsetInput = $("#tryon-offset");
  const captureBox = $("#tryon-capture");
  const captureImg = $("#tryon-capture-img");
  const downloadLink = $("#tryon-download");
  const btnGuideToggle = $("#tryon-toggle-guide");
  const guideDialog = document.getElementById("tryon-guide-dialog");

  const hairCanvas = document.createElement("canvas");
  const hctx = hairCanvas.getContext("2d");

  const state = {
    mode: null,             // "camera" | "photo"
    gender: "nu",
    styleId: STYLES[0].id,
    colorId: COLORS[1].id,
    size: 1,
    offset: 0,
    status: "idle",
    stream: null,
    raf: 0,
    landmarker: null,
    landmarkerMode: null,
    modelFailed: false,
    pose: null,             // tư thế đã làm mượt
    lastSeen: 0,
    lastVideoTime: -1,
    manualPose: null,
    photo: null,
    showGuide: true,
    captureUrl: null
  };

  // ---------- 5. MÔ HÌNH NHẬN DIỆN KHUÔN MẶT ----------
  let modelPromise = null;
  function loadLandmarker() {
    if (modelPromise) return modelPromise;
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Hết thời gian tải mô hình")), MODEL_TIMEOUT_MS));
    modelPromise = Promise.race([timeout, (async () => {
      const { FilesetResolver, FaceLandmarker } = await import(MP_BUNDLE);
      const files = await FilesetResolver.forVisionTasks(MP_WASM);
      const create = (delegate) => FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MP_MODEL, delegate },
        runningMode: "VIDEO",
        numFaces: 1
      });
      // Ưu tiên GPU, máy không hỗ trợ WebGL thì dùng CPU
      return create("GPU").catch(() => create("CPU"));
    })()]).then((lm) => {
      state.landmarker = lm;
      state.landmarkerMode = "VIDEO";
      return lm;
    }).catch((err) => {
      state.modelFailed = true;
      console.warn("[SalonBook] Không tải được mô hình nhận diện khuôn mặt:", err);
      throw err;
    });
    return modelPromise;
  }

  async function setRunningMode(mode) {
    if (state.landmarker && state.landmarkerMode !== mode) {
      await state.landmarker.setOptions({ runningMode: mode });
      state.landmarkerMode = mode;
    }
  }

  // Landmark chuẩn hoá -> tư thế khuôn mặt trong toạ độ canvas
  function poseFromLandmarks(points, W, H, mirrored) {
    const P = (i) => [(mirrored ? 1 - points[i].x : points[i].x) * W, points[i].y * H];
    let a = P(LM.left), b = P(LM.right);
    if (a[0] > b[0]) [a, b] = [b, a];
    const origin = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const halfW = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const top = P(LM.top), chin = P(LM.chin);
    return {
      origin, halfW, angle,
      hTop: Math.max(halfW * 0.6, Math.hypot(top[0] - origin[0], top[1] - origin[1])),
      hChin: Math.max(halfW * 0.6, Math.hypot(chin[0] - origin[0], chin[1] - origin[1])),
      oval: FACE_OVAL.map(P)
    };
  }

  function defaultPose(W, H) {
    const halfW = W * 0.17;
    const origin = [W / 2, H * 0.47];
    const hTop = halfW * 1.15, hChin = halfW * 1.4;
    const oval = Array.from({ length: 36 }, (_, i) => {
      const t = (i / 36) * Math.PI * 2 - Math.PI / 2;
      const ry = Math.sin(t) < 0 ? hTop : hChin;
      return [origin[0] + Math.cos(t) * halfW * 0.98, origin[1] + Math.sin(t) * ry];
    });
    return { origin, halfW, angle: 0, hTop, hChin, oval };
  }

  // Làm mượt chuyển động để tóc không bị rung theo từng khung hình
  function blend(prev, next, k) {
    if (!prev) return next;
    const lerp = (x, y) => x + (y - x) * k;
    let da = next.angle - prev.angle;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    return {
      origin: [lerp(prev.origin[0], next.origin[0]), lerp(prev.origin[1], next.origin[1])],
      halfW: lerp(prev.halfW, next.halfW),
      hTop: lerp(prev.hTop, next.hTop),
      hChin: lerp(prev.hChin, next.hChin),
      angle: prev.angle + da * k,
      oval: next.oval.map((p, i) => (prev.oval[i] ? [lerp(prev.oval[i][0], p[0]), lerp(prev.oval[i][1], p[1])] : p))
    };
  }

  // ---------- 6. VẼ TÓC ----------
  function mapper(pose, size = state.size, offset = state.offset) {
    const s = size;
    const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
    const shift = offset * pose.halfW;
    return ([x, y]) => {
      const u = x * pose.halfW * s;
      const v = (y < 0 ? y * pose.hTop : y * pose.hChin) * s + shift;
      return [pose.origin[0] + u * cos - v * sin, pose.origin[1] + u * sin + v * cos];
    };
  }

  function tracePath(c, pts) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }

  function paintHair(c, polygons, data, f, color, pose) {
    const top = f([0, -1.8]), bottom = f([0, data.maxY]);
    const grad = c.createLinearGradient(top[0], top[1], bottom[0], bottom[1]);
    grad.addColorStop(0, shade(color.hex, 0.7));
    grad.addColorStop(0.35, color.hex);
    grad.addColorStop(1, shade(color.hex, 1.18));

    polygons.forEach((poly) => {
      c.save();
      tracePath(c, poly.map(f));
      c.fillStyle = grad;
      c.fill();
      c.clip();
      // Sợi tóc sáng / tối tạo chất tóc
      data.strands.forEach((st) => {
        c.beginPath();
        st.pts.map(f).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.strokeStyle = st.light ? shade(color.hex, 1.65) : shade(color.hex, 0.45);
        c.globalAlpha = st.alpha;
        c.lineWidth = Math.max(1, pose.halfW * 0.012 * st.width);
        c.stroke();
      });
      // Vệt bóng sáng trên đỉnh đầu
      const shine = f([-0.45, -1.35]);
      const rg = c.createRadialGradient(shine[0], shine[1], 0, shine[0], shine[1], pose.halfW * 0.7);
      rg.addColorStop(0, "rgba(255,255,255,0.22)");
      rg.addColorStop(1, "rgba(255,255,255,0)");
      c.globalAlpha = 1;
      c.fillStyle = rg;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      c.restore();
    });
  }

  // Vùng mặt cần khoét: viền mặt thu nhẹ vào trong, bo tròn hai góc trán thành chân tóc tự nhiên
  function faceCutout(pose, flat = false) {
    const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
    const [ox, oy] = pose.origin;
    return pose.oval.map(([x, y]) => {
      // sang toạ độ khuôn mặt (u ngang, v dọc) rồi chỉnh, sau đó đổi ngược lại
      let u = (x - ox) * cos + (y - oy) * sin;
      let v = -(x - ox) * sin + (y - oy) * cos;
      u *= 0.96;
      if (v < 0) {
        const up = Math.min(1, -v / pose.hTop);
        u *= 1 - 0.14 * up * up;
        // flat = chân tóc nam: ngang hơn, hạ phần giữa trán xuống
        v += flat
          ? pose.hTop * up * (0.2 * up + 0.04 * Math.min(1, Math.abs(u) / pose.halfW))
          : pose.hTop * up * (0.1 * up + 0.12 * Math.min(1, Math.abs(u) / pose.halfW));
      }
      return [ox + u * cos - v * sin, oy + u * sin + v * cos];
    });
  }

  function drawHair(pose) {
    composeHair(ctx, pose, state.styleId, state.colorId, state.size, state.offset);
  }

  // Vẽ tóc lên một canvas bất kỳ (gương camera, ảnh tải lên, hoặc ảnh minh hoạ kiểu tóc)
  function composeHair(target, pose, styleId, colorId, size = 1, offset = 0) {
    const W = target.canvas.width, H = target.canvas.height;
    if (hairCanvas.width !== W || hairCanvas.height !== H) {
      hairCanvas.width = W;
      hairCanvas.height = H;
    }
    const data = SHAPES[styleId];
    const color = COLORS.find((c) => c.id === colorId);
    const f = mapper(pose, size, offset);
    hctx.clearRect(0, 0, W, H);

    // 1) Khối tóc chính
    paintHair(hctx, [data.shape], data, f, color, pose);

    // 2) Khoét vùng khuôn mặt (viền mờ để chân tóc ôm mặt tự nhiên)
    hctx.save();
    hctx.globalCompositeOperation = "destination-out";
    hctx.filter = `blur(${Math.max(2, pose.halfW * 0.04)}px)`;
    tracePath(hctx, faceCutout(pose, data.flat));
    hctx.fill();
    hctx.restore();

    // 2b) Bóng tối nhẹ ở mép tóc sát mặt + đường rẽ ngôi giữa -> có chiều sâu
    hctx.save();
    hctx.globalCompositeOperation = "source-atop";
    hctx.filter = `blur(${Math.max(3, pose.halfW * 0.06)}px)`;
    hctx.strokeStyle = "rgba(0,0,0,0.35)";
    hctx.lineWidth = pose.halfW * 0.16;
    tracePath(hctx, faceCutout(pose, data.flat));
    hctx.stroke();
    if (data.parting) {
      const px = data.partX;
      const a = f([px, Math.min(...data.shape.map((p) => p[1])) + 0.08]), b = f([px * 1.1, -1.02]);
      hctx.filter = `blur(${Math.max(1, pose.halfW * 0.015)}px)`;
      hctx.strokeStyle = "rgba(0,0,0,0.45)";
      hctx.lineWidth = Math.max(1.5, pose.halfW * 0.03);
      hctx.beginPath();
      hctx.moveTo(a[0], a[1]);
      hctx.lineTo(b[0], b[1]);
      hctx.stroke();
    }
    hctx.restore();

    // 2c) Kiểu fade: hai bên đầu cạo mờ dần từ thái dương xuống tai
    if (data.fade) {
      hctx.save();
      hctx.globalCompositeOperation = "destination-out";
      const g0 = f([0, -1.4]), g1 = f([0, -0.45]);
      const grad = hctx.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(0,0,0,${data.fade})`);
      hctx.fillStyle = grad;
      [-1, 1].forEach((side) => {
        tracePath(hctx, [[side * 0.92, -1.45], [side * 2, -1.45], [side * 2, 0.4], [side * 0.92, 0.4]].map(f));
        hctx.fill();
      });
      hctx.restore();
    }

    // 3) Mái (nếu kiểu tóc có mái) vẽ đè lên trán
    if (data.bangs.length) paintHair(hctx, data.bangs, data, f, color, pose);

    // 4) Ghép lên khung hình, đổ bóng nhẹ cho có chiều sâu
    target.save();
    target.shadowColor = "rgba(0,0,0,0.35)";
    target.shadowBlur = pose.halfW * (data.buzz ? 0.03 : 0.08);
    target.shadowOffsetY = pose.halfW * 0.03;
    target.globalAlpha = data.buzz ? 0.82 : 0.96;   // tóc cạo sát để lộ chút da đầu
    target.filter = "blur(0.6px)";   // làm mềm viền tóc
    target.drawImage(hairCanvas, 0, 0);
    target.restore();
  }

  function drawFace(c, ox, oy, hw, gender) {
    // Lông mày, mắt, mũi, miệng
    c.strokeStyle = "#5b4232";
    c.lineCap = "round";
    c.lineWidth = hw * (gender === "nam" ? 0.08 : 0.055);
    [-1, 1].forEach((sd) => {
      c.beginPath();
      c.moveTo(ox + sd * hw * 0.22, oy - hw * 0.42);
      c.quadraticCurveTo(ox + sd * hw * 0.42, oy - hw * 0.5, ox + sd * hw * 0.62, oy - hw * 0.4);
      c.stroke();
      c.fillStyle = "#3a2a22";
      c.beginPath(); c.ellipse(ox + sd * hw * 0.42, oy - hw * 0.18, hw * 0.075, hw * 0.06, 0, 0, Math.PI * 2); c.fill();
    });
    c.lineWidth = hw * 0.035;
    c.strokeStyle = "#c98f6c";
    c.beginPath(); c.moveTo(ox, oy - hw * 0.05); c.quadraticCurveTo(ox - hw * 0.08, oy + hw * 0.28, ox + hw * 0.04, oy + hw * 0.32); c.stroke();
    c.strokeStyle = gender === "nam" ? "#a8644c" : "#c4605a";
    c.lineWidth = hw * 0.05;
    c.beginPath(); c.moveTo(ox - hw * 0.22, oy + hw * 0.62); c.quadraticCurveTo(ox, oy + hw * 0.72, ox + hw * 0.22, oy + hw * 0.62); c.stroke();

  }

  // Ảnh minh hoạ kiểu tóc (dùng cho thẻ kiểu tóc ở bước 02): chân dung vẽ phẳng + tóc thật của gương
  function renderIllustration(target, styleId, colorId, gender) {
    const c = target.getContext("2d");
    const W = target.width, H = target.height;
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#eef3ee");
    bg.addColorStop(1, "#dfe8e1");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    const pose = defaultPose(W, H);
    pose.halfW = W * 0.18;
    pose.origin = [W / 2, H * 0.56];
    pose.hTop = pose.halfW * 1.12;
    pose.hChin = pose.halfW * (gender === "nam" ? 1.32 : 1.38);
    const jaw = gender === "nam" ? 0.9 : 0.8;
    pose.oval = Array.from({ length: 36 }, (_, i) => {
      const t = (i / 36) * Math.PI * 2 - Math.PI / 2;
      const down = Math.sin(t) > 0;
      const rx = pose.halfW * (down ? 0.96 - (1 - jaw) * Math.sin(t) ** 2 : 0.98);
      return [pose.origin[0] + Math.cos(t) * rx, pose.origin[1] + Math.sin(t) * (down ? pose.hChin : pose.hTop)];
    });
    const [ox, oy] = pose.origin, hw = pose.halfW;
    const skin = "#f1c9a8", skinShade = "#e2b08c";

    // Vai áo + cổ
    c.fillStyle = gender === "nam" ? "#1f4f45" : "#2f3b46";
    c.beginPath();
    c.moveTo(ox - hw * 2.6, H);
    c.bezierCurveTo(ox - hw * 2.4, oy + hw * 2.0, ox - hw * 1.2, oy + hw * 1.75, ox, oy + hw * 1.75);
    c.bezierCurveTo(ox + hw * 1.2, oy + hw * 1.75, ox + hw * 2.4, oy + hw * 2.0, ox + hw * 2.6, H);
    c.fill();
    c.fillStyle = skinShade;
    c.fillRect(ox - hw * 0.42, oy + hw * 0.9, hw * 0.84, hw * 0.95);
    c.fillStyle = skin;
    c.beginPath();
    c.ellipse(ox, oy + hw * 1.78, hw * 0.48, hw * 0.16, 0, 0, Math.PI * 2);
    c.fill();

    // Tai + khuôn mặt
    c.fillStyle = skinShade;
    [-1, 1].forEach((sd) => { c.beginPath(); c.ellipse(ox + sd * hw * 0.98, oy - hw * 0.05, hw * 0.16, hw * 0.26, 0, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = skin;
    tracePath(c, pose.oval);
    c.fill();

    // Da đầu phía sau tóc: phần cạo fade hai bên sẽ lộ da như thật
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(ox, oy - hw * 0.62, hw * 1.12, hw * 1.25, 0, Math.PI, Math.PI * 2);
    c.lineTo(ox + hw * 1.12, oy - hw * 0.1);
    c.lineTo(ox - hw * 1.12, oy - hw * 0.1);
    c.fill();
    tracePath(c, pose.oval);
    c.fillStyle = skin;
    c.fill();
    // vẽ lại mắt mày sau khi phủ da đầu
    drawFace(c, ox, oy, hw, gender);

    composeHair(c, pose, styleId, colorId, 1, 0);
  }

  function drawSource() {
    const W = canvas.width, H = canvas.height;
    ctx.save();
    if (state.mode === "camera") {
      // Hiển thị dạng gương (lật ngang) giống camera trước của điện thoại
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, W, H);
    } else if (state.photo) {
      ctx.drawImage(state.photo, 0, 0, W, H);
    }
    ctx.restore();
  }

  // ---------- 7. VÒNG LẶP CAMERA ----------
  function renderFrame() {
    state.raf = requestAnimationFrame(renderFrame);
    if (state.mode !== "camera" || video.readyState < 2) return;
    const W = canvas.width, H = canvas.height;
    drawSource();

    const now = performance.now();
    if (state.landmarker && !state.manualPose && video.currentTime !== state.lastVideoTime) {
      state.lastVideoTime = video.currentTime;
      try {
        const res = state.landmarker.detectForVideo(video, now);
        const face = res.faceLandmarks && res.faceLandmarks[0];
        if (face) {
          state.pose = blend(state.pose, poseFromLandmarks(face, W, H, true), 0.45);
          state.lastSeen = now;
        }
      } catch (err) {
        console.warn("[SalonBook] Lỗi nhận diện khung hình:", err);
      }
    }

    if (state.manualPose) {
      drawHair(state.manualPose);
      setStatus("manual");
      return;
    }
    if (!state.landmarker) {
      setStatus("loading");
      return;
    }
    if (!state.pose || now - state.lastSeen > 600) {
      state.pose = null;
      setStatus("searching");
      updateMeter(null);
      return;
    }
    const ratio = (state.pose.halfW * 2) / W;
    setStatus(ratio > TOO_CLOSE ? "too-close" : ratio < TOO_FAR ? "too-far" : "tracking");
    updateMeter(ratio);
    drawHair(state.pose);
  }

  function renderPhoto() {
    if (state.mode !== "photo") return;
    drawSource();
    const pose = state.manualPose || state.pose;
    if (pose) drawHair(pose);
  }

  function rerender() {
    if (state.mode === "photo") renderPhoto();
  }

  // ---------- 8. TRẠNG THÁI GIAO DIỆN ----------
  function setStatus(key) {
    if (state.status === key) return;
    state.status = key;
    const s = STATUS[key];
    statusPill.textContent = s.text;
    statusPill.dataset.tone = s.tone;
    guideFrame.classList.toggle("is-ok", key === "tracking" || key === "photo");
  }

  function updateMeter(ratio) {
    if (ratio == null) {
      meterDot.style.left = "50%";
      meterDot.dataset.state = "idle";
      return;
    }
    // Trái = quá xa, giữa = đạt chuẩn, phải = quá gần
    const pos = Math.max(5, Math.min(95, ((ratio - 0.1) / (0.75 - 0.1)) * 100));
    meterDot.style.left = `${pos}%`;
    meterDot.dataset.state = ratio > TOO_CLOSE ? "near" : ratio < TOO_FAR ? "far" : "ok";
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = !msg;
  }

  function enterManual(note) {
    const W = canvas.width || 720, H = canvas.height || 960;
    state.manualPose = defaultPose(W, H);
    meter.hidden = true;
    showError(note);
    setStatus("manual");
    rerender();
  }

  function openStage(mode) {
    state.mode = mode;
    state.pose = null;
    state.manualPose = null;
    state.lastSeen = 0;
    state.status = null;
    introView.hidden = true;
    stageView.hidden = false;
    meter.hidden = mode !== "camera";
    clearCapture();
    showError("");
    stageView.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- 9. BẬT CAMERA ----------
  async function startCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showIntroError("Trình duyệt chỉ cho mở camera trên trang https hoặc localhost. Hãy mở trang bằng Live Server / localhost, hoặc dùng \"Thử trên ảnh đã tải\".");
      return;
    }
    openStage("camera");
    setStatus("loading");
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 }, frameRate: { ideal: 30, max: 30 } }
      });
    } catch (err) {
      closeStage();
      showIntroError(err && err.name === "NotAllowedError"
        ? "Bạn chưa cho phép SalonBook dùng camera. Hãy bấm biểu tượng camera trên thanh địa chỉ để cấp quyền, hoặc dùng \"Thử trên ảnh đã tải\"."
        : "Không mở được camera trên thiết bị này. Bạn có thể dùng \"Thử trên ảnh đã tải\".");
      return;
    }
    video.srcObject = state.stream;
    await video.play().catch(() => {});
    await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener("loadeddata", r, { once: true })));
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 960;
    cancelAnimationFrame(state.raf);
    renderFrame();

    loadLandmarker()
      .then(() => setRunningMode("VIDEO"))
      .catch(() => {
        if (state.mode === "camera") {
          enterManual("Không tải được mô hình nhận diện khuôn mặt (cần kết nối Internet). Đã chuyển sang căn chỉnh thủ công: kéo tóc vào đúng vị trí và chỉnh cỡ bằng thanh trượt.");
        }
      });
  }

  function showIntroError(msg) {
    const el = $("#tryon-intro-error");
    el.textContent = msg;
    el.hidden = !msg;
  }

  // ---------- 11. ĐÓNG GƯƠNG (luôn tắt camera) ----------
  function stopCamera() {
    if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
    video.srcObject = null;
    cancelAnimationFrame(state.raf);
  }

  function closeStage() {
    stopCamera();
    state.mode = null;
    state.photo = null;
    clearCapture();
    stageView.hidden = true;
    introView.hidden = false;
  }

  // ---------- 12. CHỤP ẢNH GƯƠNG ----------
  function clearCapture() {
    if (state.captureUrl) URL.revokeObjectURL(state.captureUrl);
    state.captureUrl = null;
    captureBox.hidden = true;
  }

  function capture() {
    if (state.mode === "camera" && !state.pose && !state.manualPose) {
      showError("Chưa nhận diện được khuôn mặt — hãy căn đầu và hai vai vào khung rồi chụp lại.");
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) return;
      clearCapture();
      state.captureUrl = URL.createObjectURL(blob);
      captureImg.src = state.captureUrl;
      const style = STYLES.find((s) => s.id === state.styleId);
      downloadLink.href = state.captureUrl;
      downloadLink.download = `salonbook-thu-toc-${style.id}.png`;
      captureBox.hidden = false;
      showError("");
    }, "image/png");
  }

  // ---------- 13. ĐIỀU KHIỂN ----------
  function renderControls() {
    root.querySelectorAll("[data-tryon-gender]").forEach((b) => {
      const on = b.dataset.tryonGender === state.gender;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });
    styleList.innerHTML = STYLES.filter((s) => s.gender === state.gender).map((s) => `
      <button type="button" class="tryon-chip${s.id === state.styleId ? " is-active" : ""}" role="radio"
        aria-checked="${s.id === state.styleId}" data-style="${s.id}">${s.name}</button>`).join("");
    colorList.innerHTML = COLORS.map((c) => `
      <button type="button" class="tryon-swatch${c.id === state.colorId ? " is-active" : ""}" role="radio"
        aria-checked="${c.id === state.colorId}" data-color="${c.id}" title="${c.name}" aria-label="${c.name}"
        style="--swatch:${c.hex}"></button>`).join("");
    $("#tryon-color-name").textContent = COLORS.find((c) => c.id === state.colorId).name;
  }

  // Đổi nhóm kiểu tóc Nữ / Nam; notify = báo cho lưới kiểu tóc ở bước 02 đổi theo
  function setGender(gender, notify) {
    if (!gender || state.gender === gender) return;
    state.gender = gender;
    const cur = STYLES.find((s) => s.id === state.styleId);
    if (cur.gender !== gender) state.styleId = STYLES.find((s) => s.gender === gender).id;
    // Tóc nam mặc định màu đen, tóc nữ nâu hạt dẻ
    state.colorId = gender === "nam" ? "den" : "hat-de";
    renderControls();
    rerender();
    if (notify) document.dispatchEvent(new CustomEvent("salonbook:tryon-gender", { detail: { gender } }));
  }

  root.querySelectorAll("[data-tryon-gender]").forEach((b) =>
    b.addEventListener("click", () => setGender(b.dataset.tryonGender, true)));
  document.addEventListener("salonbook:gender-change", (e) => setGender(e.detail?.gender, false));

  styleList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-style]");
    if (!btn) return;
    state.styleId = btn.dataset.style;
    renderControls();
    rerender();
    document.dispatchEvent(new CustomEvent("salonbook:tryon-select-style", { detail: { id: state.styleId } }));
  });

  // Chọn kiểu ở bước 02 -> gương đổi theo ngay
  document.addEventListener("salonbook:style-selected", (e) => {
    const style = STYLES.find((s) => s.id === e.detail?.id);
    if (!style) return;
    if (style.gender !== state.gender) {
      state.gender = style.gender;
      state.colorId = style.gender === "nam" ? "den" : "hat-de";
    }
    state.styleId = style.id;
    renderControls();
    rerender();
  });

  colorList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-color]");
    if (!btn) return;
    state.colorId = btn.dataset.color;
    renderControls();
    rerender();
  });

  sizeInput.addEventListener("input", () => { state.size = Number(sizeInput.value) / 100; rerender(); });
  offsetInput.addEventListener("input", () => { state.offset = Number(offsetInput.value) / 100; rerender(); });

  $("#tryon-reset").addEventListener("click", () => {
    sizeInput.value = 100;
    offsetInput.value = 0;
    state.size = 1;
    state.offset = 0;
    if (state.manualPose) state.manualPose = defaultPose(canvas.width, canvas.height);
    rerender();
  });

  btnGuideToggle.addEventListener("click", () => {
    state.showGuide = !state.showGuide;
    guideFrame.hidden = !state.showGuide;
    btnGuideToggle.textContent = state.showGuide ? "Ẩn khung ngắm" : "Hiện khung ngắm";
    btnGuideToggle.setAttribute("aria-pressed", String(!state.showGuide));
  });

  // Kéo tóc khi đang căn chỉnh thủ công
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!state.manualPose) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || !state.manualPose) return;
    const k = canvas.width / canvas.getBoundingClientRect().width;
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    drag = { x: e.clientX, y: e.clientY };
    const p = state.manualPose;
    p.origin = [p.origin[0] + dx, p.origin[1] + dy];
    p.oval = p.oval.map(([x, y]) => [x + dx, y + dy]);
    rerender();
  });
  ["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => { drag = null; }));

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

  // Phục vụ kiểm thử tự động
  window.SalonBookHairTryOn = {
    state, STYLES, COLORS, renderIllustration,
    startCamera: () => { showIntroError(""); startCamera(); },
    close: () => { if (state.mode) closeStage(); }
  };
})();
