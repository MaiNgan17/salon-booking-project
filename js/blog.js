/**
 * SALONBOOK - BẢNG TIN CỘNG ĐỒNG kiểu Threads (blog.html)
 * DY09: tải bài viết THẬT từ MySQL qua GET /blogs (Laravel paginator: data, current_page, last_page, total)
 *       - lọc theo chủ đề / #hashtag ở backend, "Xem thêm" tải trang kế tiếp
 *       - "Dành cho bạn" sắp xếp lại các bài đã tải theo tương tác + độ mới, "Mới nhất" giữ thứ tự backend
 * DY11: đăng bài qua POST /blogs/submit (FormData + CSRF), lỗi 401 / 403 / 419 / 422 / 429 / 500 hiển thị rõ
 * Phụ trách: Nhật Phi (giao diện) · Duyên (nối API)
 */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const S = window.BlogStore;
  const UI = window.ThreadUI;
  const esc = S.escapeHTML;
  const PAGE_SIZE = 6;

  const params = new URLSearchParams(location.search);
  const state = {
    sort: params.get("sort") === "latest" ? "latest" : "for-you",
    topic: window.THREAD_TOPICS.includes(params.get("topic")) ? params.get("topic") : "",
    tag: (params.get("tag") || "").toLowerCase().replace(/^#/, ""),
    posts: [],
    page: 0,
    lastPage: 1,
    total: 0,
    loading: false,
    error: null,
    requestId: 0
  };

  const feedEl = document.getElementById("feed");
  const emptyEl = document.getElementById("feed-empty");
  const moreBtn = document.getElementById("load-more");
  const chipsEl = document.getElementById("topic-chips");
  const filterEl = document.getElementById("active-filter");
  const statusEl = document.getElementById("feed-status");

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.sort === "latest") q.set("sort", "latest");
    if (state.topic) q.set("topic", state.topic);
    if (state.tag) q.set("tag", state.tag);
    history.replaceState(null, "", q.toString() ? `?${q}` : location.pathname);
  }

  function score(p) {
    if (p.isMine && Date.now() - new Date(p.createdAt).getTime() < 864e5) return Infinity;
    const hours = (Date.now() - new Date(p.createdAt).getTime()) / 3.6e6;
    return (p.likeCount + p.replyCount * 3 + 1) / Math.pow(hours + 2, 0.8);
  }

  function visiblePosts() {
    const list = state.posts.map((p) => S.decorate(p));
    return state.sort === "for-you" ? [...list].sort((a, b) => score(b) - score(a)) : list;
  }

  // ---------- Tải dữ liệu ----------
  async function loadPage(page) {
    const requestId = ++state.requestId;
    state.loading = true;
    state.error = null;
    renderStatus();
    try {
      const res = await S.fetchPage({ page, perPage: PAGE_SIZE, topic: state.topic, tag: state.tag });
      if (requestId !== state.requestId) return;      // bộ lọc đã đổi trong lúc chờ
      state.posts = page === 1 ? res.posts : [...state.posts, ...res.posts.filter((p) => !state.posts.some((x) => x.id === p.id))];
      state.page = res.page;
      state.lastPage = res.lastPage;
      state.total = res.total;
    } catch (err) {
      if (requestId !== state.requestId) return;
      state.error = err;
    } finally {
      if (requestId === state.requestId) {
        state.loading = false;
        renderFeed();
        renderSide();
        renderStatus();
      }
    }
  }

  // ---------- Render ----------
  function renderChips() {
    chipsEl.innerHTML = ["", ...window.THREAD_TOPICS]
      .map((t) => `<button type="button" data-topic="${esc(t)}" aria-pressed="${state.topic === t}" class="${state.topic === t ? "is-active" : ""}">${t ? esc(t) : "Tất cả"}</button>`)
      .join("");
    document.querySelectorAll(".th-feed-tabs [data-sort]").forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.sort === state.sort)));
    filterEl.hidden = !state.tag;
    filterEl.innerHTML = state.tag
      ? `Đang lọc <strong>#${esc(state.tag)}</strong> <button type="button" id="clear-tag" aria-label="Bỏ lọc hashtag">✕</button>`
      : "";
  }

  function renderStatus() {
    if (!statusEl) return;
    if (state.loading && state.page === 0) {
      statusEl.hidden = false;
      statusEl.className = "th-feed-status";
      statusEl.innerHTML = "Đang tải bài viết…";
    } else if (state.error) {
      statusEl.hidden = false;
      statusEl.className = "th-feed-status is-error";
      statusEl.innerHTML = `${esc(S.errorMessage(state.error))} <button type="button" class="btn btn-outline-forest" id="feed-retry">Thử lại</button>`;
    } else {
      statusEl.hidden = true;
      statusEl.innerHTML = "";
    }
    moreBtn.disabled = state.loading;
  }

  function renderFeed() {
    const list = visiblePosts();
    feedEl.innerHTML = list.map((p) => UI.postCardHTML(p)).join("");
    emptyEl.hidden = state.loading || Boolean(state.error) || list.length > 0;
    const remaining = Math.max(0, state.total - state.posts.length);
    moreBtn.hidden = state.page >= state.lastPage || remaining === 0;
    moreBtn.textContent = state.loading ? "Đang tải…" : `Xem thêm bài viết (${remaining})`;
  }

  function renderSide() {
    const all = state.posts.map((p) => S.decorate(p));
    const counts = {};
    all.forEach((p) => p.tags.forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
    document.getElementById("trending-tags").innerHTML = Object.entries(counts)
      .sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([t, n]) => `<li><a href="?tag=${encodeURIComponent(t)}" data-tag="${esc(t)}">#${esc(t)}</a><span>${n} bài</span></li>`)
      .join("") || '<li class="th-side-empty">Chưa có hashtag.</li>';
    const salons = [...new Map(all.filter((p) => p.salon).map((p) => [p.salon.id, p.salon])).values()].slice(0, 4);
    document.getElementById("active-salons").innerHTML = salons
      .map((s) => `<li><a href="product-detail.html?id=${Number(s.id)}">${S.avatarHTML({ name: s.name, avatar: s.image }, "sm")}<span><strong>${esc(s.name)}</strong><small>${esc(s.district || "")}</small></span></a></li>`)
      .join("") || '<li class="th-side-empty">Chưa có salon được gắn trong các bài đã tải.</li>';
  }

  function update(changes) {
    const needReload = ("topic" in changes && changes.topic !== state.topic) || ("tag" in changes && changes.tag !== state.tag);
    Object.assign(state, changes);
    syncUrl();
    renderChips();
    if (needReload || state.page === 0) {
      state.posts = [];
      state.page = 0;
      renderFeed();
      loadPage(1);
    } else {
      renderFeed();
    }
  }

  // ---------- Bộ lọc ----------
  chipsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-topic]");
    if (b) update({ topic: b.dataset.topic });
  });
  document.querySelector(".th-feed-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sort]");
    if (b) update({ sort: b.dataset.sort });
  });
  filterEl.addEventListener("click", (e) => {
    if (e.target.id === "clear-tag") update({ tag: "" });
  });
  document.getElementById("trending-tags").addEventListener("click", (e) => {
    const a = e.target.closest("[data-tag]");
    if (!a) return;
    e.preventDefault();
    update({ tag: a.dataset.tag, topic: "" });
    feedEl.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  feedEl.addEventListener("click", (e) => {
    const a = e.target.closest("a.th-tag, a.th-topic");
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const q = new URL(a.href).searchParams;
    if (q.get("tag")) update({ tag: q.get("tag"), topic: "" });
    else update({ topic: q.get("topic") || "", tag: "" });
    window.scrollTo({ top: chipsEl.offsetTop - 90, behavior: "smooth" });
  }, true);
  document.getElementById("feed-reset").addEventListener("click", () => update({ topic: "", tag: "" }));
  moreBtn.addEventListener("click", () => {
    if (!state.loading && state.page < state.lastPage) loadPage(state.page + 1);
  });
  statusEl?.addEventListener("click", (e) => {
    if (e.target.id === "feed-retry") loadPage(state.page + 1 || 1);
  });

  UI.bindActions(feedEl, (action, id) => {
    if (action === "delete-post") {
      state.posts = state.posts.filter((p) => String(p.id) !== String(id));
      state.total = Math.max(0, state.total - 1);
    }
    renderFeed();
    renderSide();
  });

  // =====================================================================
  // ĐĂNG BÀI (DY11) - chỉ tài khoản Khách hàng đã đăng nhập
  // =====================================================================
  const form = document.getElementById("composer-form");
  const trigger = document.getElementById("composer-trigger");
  const fTitle = document.getElementById("post-title");
  const fContent = document.getElementById("post-content");
  const fTopic = document.getElementById("post-topic");
  const fSalon = document.getElementById("post-salon");
  const fImage = document.getElementById("post-image");
  const countEl = document.getElementById("post-count");
  const previewBox = document.getElementById("image-preview");
  const previewImg = document.getElementById("image-preview-img");
  const submitBtn = document.getElementById("composer-submit");
  const formError = document.getElementById("composer-error");
  let imageFile = null;
  let previewUrl = "";
  let submitting = false;

  fTopic.innerHTML = '<option value="">Chọn chủ đề *</option>' +
    window.THREAD_TOPICS.map((t) => `<option>${esc(t)}</option>`).join("");

  // Danh sách salon đang hoạt động lấy từ MySQL (GET /salons)
  async function loadSalonOptions() {
    fSalon.innerHTML = '<option value="">Gắn salon (tuỳ chọn)</option>';
    try {
      const res = await window.API.get("/salons", { per_page: 50, sort: "name" });
      fSalon.innerHTML += window.API.items(res).map((s) => `<option value="${Number(s.id)}">${esc(s.name)}</option>`).join("");
    } catch (err) {
      /* không tải được danh sách salon: vẫn đăng bài được, chỉ không gắn salon */
    }
  }

  function isCustomer(user) {
    return user && user.role === "customer";
  }

  function renderComposerAvatar() {
    const user = S.currentUser();
    document.getElementById("composer-avatar").innerHTML =
      S.avatarHTML(user ? { name: user.fullName } : { name: "?" });
    trigger.textContent = !user
      ? "Đăng nhập để chia sẻ với cộng đồng…"
      : isCustomer(user)
        ? `${user.fullName} ơi, có gì mới về mái tóc của bạn?`
        : "Chỉ tài khoản Khách hàng mới đăng bài lên bảng tin.";
  }

  function openComposer(open) {
    const user = S.currentUser();
    if (open && !user) {
      UI.toast("Bạn cần đăng nhập để đăng bài.");
      setTimeout(S.requireLogin, 900);
      return;
    }
    if (open && !isCustomer(user)) {
      UI.toast("Chỉ tài khoản Khách hàng mới đăng bài lên bảng tin.", true);
      return;
    }
    form.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    document.getElementById("composer-open").hidden = open;
    if (open) fContent.focus();
  }

  function clearErrors() {
    ["err-content", "err-topic", "err-title", "err-image", "err-salon"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "";
    });
    [fContent, fTopic, fTitle, fImage, fSalon].forEach((f) => f.removeAttribute("aria-invalid"));
    if (formError) { formError.hidden = true; formError.textContent = ""; }
  }

  function resetComposer() {
    form.reset();
    imageFile = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    previewBox.hidden = true;
    previewImg.removeAttribute("src");
    countEl.textContent = `0/${fContent.maxLength}`;
    clearErrors();
  }

  trigger.addEventListener("click", () => openComposer(true));
  document.getElementById("composer-open").addEventListener("click", () => openComposer(true));
  document.getElementById("composer-cancel").addEventListener("click", () => {
    resetComposer();
    openComposer(false);
  });
  fContent.addEventListener("input", () => (countEl.textContent = `${fContent.value.length}/${fContent.maxLength}`));

  fImage.addEventListener("change", () => {
    const file = fImage.files[0];
    document.getElementById("err-image").textContent = "";
    if (!file) return;
    const problem = S.validateImage(file);
    if (problem) {
      document.getElementById("err-image").textContent = problem;
      fImage.value = "";
      return;
    }
    imageFile = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    previewImg.src = previewUrl;
    previewBox.hidden = false;
  });
  document.getElementById("image-remove").addEventListener("click", () => {
    imageFile = null;
    fImage.value = "";
    previewBox.hidden = true;
  });

  function setFieldError(field, message) {
    const map = { content: [fContent, "err-content"], topic: [fTopic, "err-topic"], title: [fTitle, "err-title"], image: [fImage, "err-image"], salon_id: [fSalon, "err-salon"] };
    const [input, errId] = map[field] || [];
    if (!input) return false;
    document.getElementById(errId).textContent = message;
    input.setAttribute("aria-invalid", "true");
    return true;
  }

  function validate() {
    clearErrors();
    const content = fContent.value.trim();
    let first = null;
    if (content.length < 10) { setFieldError("content", "Nội dung cần ít nhất 10 ký tự."); first = first || fContent; }
    if (!window.THREAD_TOPICS.includes(fTopic.value)) { setFieldError("topic", "Vui lòng chọn chủ đề."); first = first || fTopic; }
    if (fTitle.value.trim().length > 100) { setFieldError("title", "Tiêu đề tối đa 100 ký tự."); first = first || fTitle; }
    if (first) first.focus();
    return !first;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!S.currentUser()) return openComposer(true);
    if (!validate()) return;

    submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Đang đăng…";
    try {
      const post = await S.addPost({
        title: fTitle.value,
        content: fContent.value,
        topic: fTopic.value,
        imageFile,
        salonId: fSalon.value
      });
      resetComposer();
      openComposer(false);
      UI.toast("Đã đăng bài!");
      // Hiện bài mới ngay đầu bảng tin và tải lại theo đúng bộ lọc
      state.sort = "latest";
      state.topic = "";
      state.tag = "";
      syncUrl();
      renderChips();
      state.posts = [post];
      state.page = 0;
      await loadPage(1);
      feedEl.querySelector(".th-post")?.classList.add("is-new");
    } catch (err) {
      if (err.status === 422 && err.errors && Object.keys(err.errors).length) {
        let handled = false;
        Object.entries(err.errors).forEach(([field, messages]) => {
          handled = setFieldError(field, messages[0]) || handled;
        });
        if (!handled && formError) { formError.hidden = false; formError.textContent = S.errorMessage(err); }
      } else {
        if (formError) { formError.hidden = false; formError.textContent = S.errorMessage(err); }
        if (err.status === 401) setTimeout(S.requireLogin, 1200);
      }
    } finally {
      submitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = "Đăng bài";
    }
  });

  window.addEventListener("salonbook:auth-changed", () => {
    renderComposerAvatar();
    if (!isCustomer(S.currentUser())) openComposer(false);
    renderFeed();
  });

  renderComposerAvatar();
  renderChips();
  loadSalonOptions();
  loadPage(1);
});
