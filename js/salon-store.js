/**
 * SALONBOOK - KHO DỮ LIỆU SALON TỪ LARAVEL (js/salon-store.js)
 * Phụ trách: Phi (PH05–PH08, PH11).
 *
 * Nạp NGAY SAU js/products.js và js/api.js:
 *   <script src="js/products.js"></script>
 *   <script src="js/api.js"></script>
 *   <script src="js/salon-store.js"></script>
 *
 * Việc của file:
 *  1. Lấy salon, dịch vụ, stylist từ MySQL (GET /salons, GET /salons/{id}) rồi chuyển về
 *     ĐÚNG cấu trúc cũ của products.js -> giỏ hàng, đặt lịch, bản đồ... không phải viết lại.
 *  2. Thay nội dung mảng `products` bằng dữ liệu thật, nên mọi file đang đọc `products` tự dùng MySQL.
 *  3. Nếu không có backend (mở bằng GitHub Pages / Live Server) -> giữ dữ liệu tĩnh products.js.
 *
 * ID BÀN GIAO (PH11) khi dữ liệu lấy từ API:
 *   salon.id               = salons.id            (số)
 *   service.id / .dbId     = services.id          ("12" / 12)  -> gửi Booking API: Number(service.id)
 *   stylist.id / .dbId     = stylists.id          ("5"  / 5)
 *   service.value          = services.category    (cat-tao-kieu | nhuom-toc | goi-thu-gian | phuc-hoi-toc)
 * Giỏ hàng cũ còn mã tĩnh "s1_1", "st1_1": dùng SalonStore.resolveServiceId / resolveStylistId để đổi sang ID thật.
 *
 * Sự kiện: window "salonbook:salons-loaded"  detail = { source: 'api' | 'static', salons }
 *   -> trang nào đã vẽ bằng dữ liệu tĩnh thì nghe sự kiện này để vẽ lại.
 */
(function (window) {
  "use strict";

  const CACHE_KEY = "salonbook:catalog:v1";
  const CACHE_TTL_MS = 10 * 60 * 1000;
  const MAIN_DISTRICTS = ["quan-1", "quan-3", "quan-5", "quan-7", "quan-10", "binh-thanh"];
  const hasCatalog = () => typeof products !== "undefined" && Array.isArray(products);

  // Bản sao dữ liệu tĩnh: dùng để quay về khi không có backend và để đổi mã cũ s1_1 -> ID thật
  const STATIC = hasCatalog() ? JSON.parse(JSON.stringify(products)) : [];

  const state = {
    source: "static",   // static | cache | api
    loaded: false,
    error: null
  };

  // ---------- 1. CHUYỂN DỮ LIỆU API -> CẤU TRÚC products.js ----------
  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function districtCode(name) {
    const code = slugify(name);
    return MAIN_DISTRICTS.includes(code) ? code : "khac";
  }

  // "Thứ Hai - Chủ Nhật, 09:00 - 20:00 (nghỉ Thứ Hai)" -> {days, open, close, closedDays}
  function parseOpeningHours(text) {
    const raw = String(text || "").trim();
    const match = raw.match(/^(.*?),\s*(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})(?:\s*\(nghỉ\s*([^)]*)\))?/i);
    if (!match) return { days: raw || "Liên hệ salon", open: "", close: "", closedDays: [], text: raw };
    return {
      days: match[1].trim(),
      open: match[2].padStart(5, "0"),
      close: match[3].padStart(5, "0"),
      closedDays: match[4] ? match[4].split(",").map(s => s.trim()).filter(Boolean) : [],
      text: raw
    };
  }

  const toNumber = (value, fallback = null) => {
    const n = Number(value);
    return value === null || value === undefined || value === "" || !Number.isFinite(n) ? fallback : n;
  };

  function mapService(sv, salonId) {
    return {
      id: String(sv.id),
      dbId: Number(sv.id),
      salonId: Number(salonId),
      name: sv.name,
      duration: toNumber(sv.duration, 0),
      price: toNumber(sv.price, 0),
      value: sv.category,
      description: sv.description || ""
    };
  }

  function mapStylist(st, salonId) {
    return {
      id: String(st.id),
      dbId: Number(st.id),
      salonId: Number(salonId),
      name: st.name,
      experience: st.experience_years ? `${st.experience_years} năm` : "",
      experienceYears: toNumber(st.experience_years),
      avatar: st.avatar || "",
      availableHours: Array.isArray(st.available_hours) ? st.available_hours : []
    };
  }

  function mapReview(r) {
    return {
      id: String(r.id),
      userName: (r.user && r.user.full_name) || "Khách hàng SalonBook",
      rating: toNumber(r.rating, 0),
      comment: r.comment || "",
      date: String(r.created_at || "").slice(0, 10)
    };
  }

  function mapSalon(s, previous) {
    const lat = toNumber(s.latitude);
    const lng = toNumber(s.longitude);
    const avg = toNumber(s.reviews_avg_rating);
    const services = Array.isArray(s.services) ? s.services.map(sv => mapService(sv, s.id)) : (previous && previous.servicesList) || [];
    const stylists = Array.isArray(s.stylists) ? s.stylists.map(st => mapStylist(st, s.id)) : (previous && previous.stylists) || [];
    const reviews = Array.isArray(s.reviews) ? s.reviews.map(mapReview) : (previous && previous.reviewsList) || [];

    return {
      id: Number(s.id),
      slug: s.slug || slugify(s.name),
      name: s.name,
      category: "Salon tóc",
      salonType: s.salon_type || "unisex",
      district: districtCode(s.district),
      districtName: s.district || "",
      image: s.image || "images/salonbook-mark.png",
      address: s.address || "",
      phone: s.phone || "",
      map: lat !== null && lng !== null
        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address || s.name)}`,
      lat,
      lng,
      description: s.description || "",
      rating: avg === null ? null : Math.round(avg * 10) / 10,
      reviewCount: toNumber(s.reviews_count, 0),
      minPrice: toNumber(s.min_price),
      openingHours: parseOpeningHours(s.opening_hours),
      stylists,
      servicesList: services,
      reviewsList: reviews,
      source: "api"
    };
  }

  // ---------- 2. CẬP NHẬT MẢNG products DÙNG CHUNG ----------
  function replaceCatalog(list) {
    if (!hasCatalog()) return;
    products.splice(0, products.length, ...list);
    window.products = products;
  }

  function upsertSalon(salon) {
    if (!hasCatalog()) return;
    const index = products.findIndex(item => Number(item.id) === Number(salon.id));
    if (index >= 0) products[index] = salon;
    else products.push(salon);
  }

  function readCache() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (!cached || !Array.isArray(cached.salons) || Date.now() - cached.savedAt > CACHE_TTL_MS) return null;
      return cached.salons;
    } catch (_) {
      return null;
    }
  }

  function writeCache() {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), salons: products }));
    } catch (_) { /* hết dung lượng hoặc chế độ riêng tư: bỏ qua */ }
  }

  function announce() {
    window.dispatchEvent(new CustomEvent("salonbook:salons-loaded", {
      detail: { source: state.source, salons: hasCatalog() ? [...products] : [] }
    }));
  }

  // Có bộ nhớ đệm trong phiên -> dùng ngay (đồng bộ), để giỏ hàng / đặt lịch vẽ đúng ID thật từ lần đầu
  const cachedSalons = readCache();
  if (cachedSalons && cachedSalons.length) {
    replaceCatalog(cachedSalons);
    state.source = "cache";
  }

  // ---------- 3. TẢI TỪ LARAVEL ----------
  // GitHub Pages chỉ có file tĩnh, không có Laravel -> không gọi API (tránh lỗi 404 trong Console)
  const canUseApi = () => window.API && /^https?:$/.test(window.location.protocol) &&
    !/\.github\.io$/i.test(window.location.hostname);

  /** Tất cả salon đang hoạt động (đọc hết các trang của paginator) */
  async function fetchAll() {
    const all = [];
    let page = 1;
    let lastPage = 1;
    do {
      const result = await window.API.get("/salons", { per_page: 50, page });
      all.push(...window.API.items(result));
      lastPage = (result && result.last_page) || 1;
      page += 1;
    } while (page <= lastPage && page <= 20);
    return all;
  }

  async function load() {
    if (!canUseApi()) {
      state.loaded = true;
      announce();
      return products;
    }
    try {
      const rows = await fetchAll();
      const previous = new Map((hasCatalog() ? products : []).filter(s => s.source === "api").map(s => [Number(s.id), s]));
      replaceCatalog(rows.map(row => mapSalon(row, previous.get(Number(row.id)))));
      const wasStatic = state.source === "static";
      state.source = "api";
      state.error = null;
      writeCache();
      migrateCartIds();
      // Trang giỏ hàng đã vẽ bằng dữ liệu tĩnh trước khi API trả về -> vẽ lại bằng dữ liệu thật
      if (wasStatic && window.SalonCart && typeof window.SalonCart.renderCart === "function") {
        window.SalonCart.renderCart();
      }
    } catch (error) {
      // Không có backend (GitHub Pages) -> dùng dữ liệu tĩnh; có bộ nhớ đệm thì giữ bộ nhớ đệm
      state.error = error;
      if (state.source !== "cache") replaceCatalog(JSON.parse(JSON.stringify(STATIC)));
    }
    state.loaded = true;
    announce();
    return products;
  }

  /** Chi tiết 1 salon (dịch vụ, stylist, đánh giá) -> trả về salon đã chuyển cấu trúc, đồng thời cập nhật products */
  async function fetchSalon(id) {
    if (!canUseApi()) return findSalon(id);
    const previous = findSalon(id);
    const salon = mapSalon(await window.API.get(`/salons/${encodeURIComponent(id)}`), previous && previous.source === "api" ? previous : null);
    upsertSalon(salon);
    writeCache();
    return salon;
  }

  /**
   * Trang chi tiết: lấy salon theo ?salonId= (hoặc ?id=, ?salon=) trước khi nạp các module.
   * - Có backend: cập nhật salon trong products bằng dữ liệu mới nhất (giá, stylist, đánh giá).
   * - Backend báo 404 (không tồn tại / bị Admin khóa): bỏ salon khỏi products để trang báo "không tồn tại".
   * - Không có backend hoặc quá thời gian chờ: giữ dữ liệu đang có.
   */
  async function prepareDetail(id, timeoutMs = 8000) {
    const params = new URLSearchParams(window.location.search);
    const salonId = id || params.get("salonId") || params.get("id") || params.get("salon") || "1";
    if (!canUseApi()) return findSalon(salonId);

    // Cho phép dùng slug: tìm id số trước
    const known = findSalon(salonId);
    const apiId = known ? known.id : salonId;
    try {
      return await Promise.race([
        fetchSalon(apiId),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs))
      ]);
    } catch (error) {
      // Chỉ tin 404 khi chắc chắn đang nói chuyện với Laravel (danh sách salon tải được từ API);
      // máy chủ tĩnh (Live Server, http.server) cũng trả 404 nhưng không có nghĩa là salon không tồn tại
      if (error && error.status === 404 && hasCatalog()) {
        await window.SalonStore.ready.catch(() => null);
        if (state.source === "api") {
          const index = products.findIndex(s => String(s.id) === String(apiId) || s.slug === salonId);
          if (index >= 0) products.splice(index, 1);
        }
      }
      state.error = error;
      return null;
    }
  }

  /** Nạp lần lượt các file JS theo đúng thứ tự (dùng sau khi dữ liệu đã sẵn sàng) */
  function loadScripts(list) {
    return list.reduce((chain, src) => chain.then(() => new Promise(resolve => {
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => { console.error("[SalonBook] Không tải được " + src); resolve(); };
      document.body.appendChild(script);
    })), Promise.resolve());
  }

  /** Một trang danh sách theo bộ lọc của backend -> { salons, page, total, ... } */
  async function search(filters) {
    const result = await window.API.get("/salons", filters);
    const previous = new Map((hasCatalog() ? products : []).filter(s => s.source === "api").map(s => [Number(s.id), s]));
    const salons = window.API.items(result).map(row => mapSalon(row, previous.get(Number(row.id))));
    salons.forEach(upsertSalon);
    return { salons, ...(window.API.pageInfo(result) || { page: 1, lastPage: 1, total: salons.length }) };
  }

  /** Trang chủ: salon nổi bật + blog mới (GET /) */
  async function fetchHome() {
    const data = await window.API.get("/");
    return {
      salons: (data.salons || []).map(row => {
        const previous = findSalon(row.id);
        return mapSalon(row, previous && previous.source === "api" ? previous : null);
      }),
      blogs: data.blogs || []
    };
  }

  // ---------- 4. TRA CỨU & ĐỔI MÃ CŨ SANG ID THẬT ----------
  function findSalon(idOrSlug) {
    if (!hasCatalog()) return null;
    return products.find(s => String(s.id) === String(idOrSlug) || s.slug === idOrSlug) || null;
  }

  function resolveId(salonId, anyId, listKey) {
    const salon = findSalon(salonId);
    if (!salon) return null;
    const list = salon[listKey] || [];
    const direct = list.find(item => String(item.id) === String(anyId));
    if (direct) return direct.dbId || (/^\d+$/.test(String(direct.id)) ? Number(direct.id) : null);
    // Mã tĩnh cũ (s1_1, st1_1): tìm tên trong products.js gốc rồi so tên với dữ liệu thật
    const staticSalon = STATIC.find(s => Number(s.id) === Number(salonId));
    const legacy = staticSalon && (staticSalon[listKey] || []).find(item => String(item.id) === String(anyId));
    const match = legacy && list.find(item => item.name === legacy.name);
    return match ? (match.dbId || Number(match.id)) : null;
  }

  /**
   * Giỏ hàng (localStorage "cart") lưu từ trước khi nối API còn mã tĩnh "s1_1", "st1_1":
   * đổi sang ID thật theo tên dịch vụ / stylist, để cart.js không loại bỏ các món này.
   */
  function migrateCartIds() {
    try {
      const items = JSON.parse(localStorage.getItem("cart") || "[]");
      if (!Array.isArray(items) || !items.length) return;
      let changed = false;
      items.forEach(item => {
        const salon = item && findSalon(item.salonId);
        if (!salon) return;
        if (!salon.servicesList.some(sv => String(sv.id) === String(item.serviceId))) {
          const id = resolveId(item.salonId, item.serviceId, "servicesList");
          if (id) {
            item.serviceId = String(id);
            item.key = `${Number(item.salonId)}:${id}`;
            changed = true;
          }
        }
        if (item.stylistId && !salon.stylists.some(st => String(st.id) === String(item.stylistId))) {
          const id = resolveId(item.salonId, item.stylistId, "stylists");
          if (id) {
            item.stylistId = String(id);
            changed = true;
          }
        }
      });
      if (changed) localStorage.setItem("cart", JSON.stringify(items));
    } catch (_) { /* giỏ hỏng: để cart.js tự xử lý */ }
  }

  window.SalonStore = {
    get source() { return state.source; },
    get isLive() { return state.source === "api"; },
    get error() { return state.error; },
    ready: null,
    load,
    fetchSalon,
    prepareDetail,
    loadScripts,
    search,
    fetchHome,
    findSalon,
    mapSalon,
    districtCode,
    parseOpeningHours,
    staticCatalog: () => JSON.parse(JSON.stringify(STATIC)),
    resolveServiceId: (salonId, id) => resolveId(salonId, id, "servicesList"),
    resolveStylistId: (salonId, id) => resolveId(salonId, id, "stylists"),
    /** Dữ liệu gửi Booking API cho một salon: { salon_id, service_ids[], stylist_id } (ID thật) */
    toBookingIds(salonId, serviceIds, stylistId) {
      return {
        salon_id: Number(salonId),
        service_ids: (serviceIds || []).map(id => resolveId(salonId, id, "servicesList")).filter(Boolean),
        stylist_id: stylistId ? resolveId(salonId, stylistId, "stylists") : null
      };
    }
  };

  window.SalonStore.ready = load();
})(window);
