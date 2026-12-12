/**
 * SALONBOOK - KHO DỮ LIỆU CỘNG ĐỒNG (kiểu Threads) DÙNG CHUNG
 * DY09 – DY11: Bài viết đọc / ghi THẬT từ MySQL qua API Laravel (js/api.js):
 *   GET  /blogs?page=&per_page=&topic=&tag=      danh sách (Laravel paginator)
 *   GET  /blogs/{id}                             chi tiết (404 nếu không tồn tại)
 *   POST /blogs/submit  (FormData, cần đăng nhập Customer + CSRF)
 *   DELETE /blogs/{id}  (chỉ tác giả)
 * localStorage KHÔNG còn chứa bài viết. Chỉ lượt thích / trả lời (chưa có bảng CSDL trong phạm vi đồ án)
 * vẫn lưu tạm trên trình duyệt và được ghi chú rõ trên giao diện.
 * Phụ trách: Nhật Phi (giao diện) · Duyên (nối API DY09–DY11)
 */
(() => {
  "use strict";

  const THREAD_TOPICS = ["Xu hướng tóc", "Chăm sóc tóc", "Review salon", "Mẹo đặt lịch", "Hỏi đáp"];
  const INTER_KEY = "salonbook_threads_interactions";   // { likes: {}, replies: {} } - chỉ tương tác phụ
  const LEGACY_POSTS_KEY = "salonbook_threads_posts";    // bài lưu localStorage của bản demo cũ -> dọn bỏ
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_IMAGE = /^image\/(jpeg|png|webp)$/;
  const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

  try { localStorage.removeItem(LEGACY_POSTS_KEY); } catch { /* bị chặn: bỏ qua */ }

  // ---------- Tiện ích hiển thị ----------
  function escapeHTML(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function timeAgo(iso) {
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return "";
    const diff = Math.max(0, (Date.now() - t) / 1000);
    if (diff < 60) return "vừa xong";
    if (diff < 3600) return `${Math.floor(diff / 60)} phút`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} giờ`;
    if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} ngày`;
    const d = new Date(t);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }

  function fullDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" });
  }

  // Thoát HTML TRƯỚC, sau đó mới biến #hashtag thành liên kết và @handle thành chữ đậm
  function formatContent(text) {
    return String(text ?? "")
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const safe = escapeHTML(line)
          .replace(/#([\p{L}\p{N}_]+)/gu, (m, tag) => `<a class="th-tag" href="blog.html?tag=${encodeURIComponent(tag.toLowerCase())}">#${tag}</a>`)
          .replace(/(^|\s)@([a-z0-9._]+)/gi, '$1<span class="th-mention">@$2</span>');
        return `<p>${safe}</p>`;
      })
      .join("");
  }

  const AVATAR_COLORS = ["#0c513f", "#2f6f5e", "#7a5a00", "#8a3b2e", "#3b4f8a", "#6b3b8a"];
  function avatarHTML(author, size = "") {
    const cls = `th-avatar${size ? " th-avatar-" + size : ""}`;
    if (author && author.avatar) {
      return `<span class="${cls}"><img src="${escapeHTML(author.avatar)}" alt=""></span>`;
    }
    const name = (author && author.name) || "?";
    const initials = name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join("").toUpperCase();
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `<span class="${cls}" style="background:${AVATAR_COLORS[h % AVATAR_COLORS.length]}">${escapeHTML(initials)}</span>`;
  }

  function badgeHTML(author) {
    if (!author) return "";
    if (author.type === "official") return '<span class="th-badge" title="Tài khoản chính thức">✔</span>';
    if (author.type === "salon") return '<span class="th-badge th-badge-salon">Salon</span>';
    return "";
  }

  // ---------- Tương tác phụ (thích / trả lời) - localStorage ----------
  function readJSON(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v ?? fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  function getInteractions() {
    const data = readJSON(INTER_KEY, {});
    return {
      likes: data && typeof data.likes === "object" && data.likes ? data.likes : {},
      replies: data && typeof data.replies === "object" && data.replies ? data.replies : {}
    };
  }

  // ---------- Người dùng (session Laravel qua js/auth.js) ----------
  function currentUser() {
    return window.SalonBookAuth && typeof window.SalonBookAuth.currentUser === "function"
      ? window.SalonBookAuth.currentUser()
      : null;
  }

  function slugHandle(name) {
    return String(name || "user")
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d")
      .toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") || "user";
  }

  function authorFromUser(user) {
    return { name: user.fullName, handle: slugHandle(user.fullName), type: "user", userId: user.userId };
  }

  function requireLogin() {
    if (currentUser()) return true;
    if (window.SalonBookAuth && window.SalonBookAuth.requireLogin) return window.SalonBookAuth.requireLogin();
    window.location.href = "auth.html?next=" + encodeURIComponent(location.pathname + location.search);
    return false;
  }

  // ---------- Chuyển dữ liệu API -> bài viết hiển thị ----------
  const ts = (iso) => new Date(iso).getTime() || 0;
  const likeKey = (type, id) => `${type}:${id}`;

  function authorFromApi(author, salon) {
    if (!author) return { name: "Thành viên đã rời", handle: "an.danh", type: "user", userId: null };
    const type = author.role === "admin" ? "official" : author.role === "salon_owner" ? "salon" : "user";
    return {
      name: type === "official" ? "SalonBook" : author.full_name,
      handle: type === "official" ? "salonbook" : slugHandle(author.full_name),
      avatar: type === "official" ? "images/salonbook-mark.png" : (type === "salon" && salon && salon.image ? salon.image : ""),
      type,
      userId: author.id
    };
  }

  // Bài ngắn không có tiêu đề: backend tự lấy đoạn đầu nội dung làm title -> không hiện lặp lại
  function displayTitle(blog) {
    const title = String(blog.title || "").trim();
    if (!title) return "";
    const head = title.replace(/…$/, "");
    return String(blog.content || "").replace(/\s+/g, " ").startsWith(head) ? "" : title;
  }

  function fromApi(blog) {
    const salon = blog.salon && blog.salon.status === "active" ? blog.salon : null;
    return {
      id: blog.id,
      author: authorFromApi(blog.author, salon),
      title: displayTitle(blog),
      content: blog.content || "",
      image: blog.image_url || "",
      topic: THREAD_TOPICS.includes(blog.topic) ? blog.topic : "Hỏi đáp",
      createdAt: blog.created_at,
      likes: 0,
      salonId: salon ? salon.id : null,
      salon,
      replies: []
    };
  }

  function decorateReply(reply, inter, user) {
    const key = likeKey("r", reply.id);
    const likedBy = Array.isArray(inter.likes[key]) ? inter.likes[key] : [];
    return {
      ...reply,
      likeCount: (reply.likes || 0) + likedBy.length,
      liked: Boolean(user && likedBy.includes(user.userId)),
      isMine: Boolean(user && reply.author && reply.author.userId === user.userId)
    };
  }

  function decorate(post) {
    const inter = getInteractions();
    const user = currentUser();
    const key = likeKey("p", post.id);
    const likedBy = Array.isArray(inter.likes[key]) ? inter.likes[key] : [];
    const userReplies = Array.isArray(inter.replies[post.id]) ? inter.replies[post.id] : [];
    const replies = [...(post.replies || []), ...userReplies]
      .map((r) => decorateReply(r, inter, user))
      .sort((a, b) => ts(a.createdAt) - ts(b.createdAt));
    return {
      ...post,
      replies,
      replyCount: replies.length,
      likeCount: (post.likes || 0) + likedBy.length,
      liked: Boolean(user && likedBy.includes(user.userId)),
      isMine: Boolean(user && post.author && post.author.userId && post.author.userId === user.userId),
      isUserPost: Boolean(user && post.author && post.author.userId === user.userId),
      tags: (String(post.content).match(/#([\p{L}\p{N}_]+)/gu) || []).map((t) => t.slice(1).toLowerCase())
    };
  }

  // ---------- Gọi API ----------
  function api() {
    if (!window.API) throw Object.assign(new Error("Không tải được js/api.js."), { status: 0 });
    return window.API;
  }

  /** Một trang bài viết từ Laravel paginator */
  async function fetchPage({ page = 1, perPage = 6, topic = "", tag = "" } = {}) {
    const res = await api().get("/blogs", { page, per_page: perPage, topic, tag });
    const info = api().pageInfo(res) || { page: 1, lastPage: 1, total: 0 };
    return {
      posts: api().items(res).map((b) => decorate(fromApi(b))),
      page: info.page,
      lastPage: info.lastPage,
      total: info.total
    };
  }

  /** Chi tiết 1 bài; trả null khi 404 */
  async function fetchPost(id) {
    if (!/^\d+$/.test(String(id || ""))) return null;
    try {
      return decorate(fromApi(await api().get(`/blogs/${id}`)));
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }

  /** Đăng bài: FormData (không tự đặt Content-Type), lỗi 401/403/419/422 ném ra API.Error */
  async function addPost({ title, content, topic, imageFile, salonId }) {
    const form = new FormData();
    if (title && title.trim()) form.append("title", title.trim());
    form.append("content", content.trim());
    form.append("topic", topic);
    if (salonId) form.append("salon_id", salonId);
    if (imageFile) form.append("image", imageFile, imageFile.name);
    const res = await api().upload("/blogs/submit", form);
    return decorate(fromApi(res.blog));
  }

  async function deletePost(id) {
    await api().delete(`/blogs/${id}`);
    const inter = getInteractions();
    delete inter.likes[likeKey("p", id)];
    delete inter.replies[id];
    writeJSON(INTER_KEY, inter);
    return true;
  }

  // ---------- Tương tác phụ ----------
  function toggleLike(type, id) {
    const user = currentUser();
    if (!user) return null;
    const inter = getInteractions();
    const key = likeKey(type, id);
    const list = Array.isArray(inter.likes[key]) ? inter.likes[key] : [];
    const liked = !list.includes(user.userId);
    inter.likes[key] = liked ? [...list, user.userId] : list.filter((u) => u !== user.userId);
    return writeJSON(INTER_KEY, inter) ? liked : null;
  }

  function addReply(postId, content) {
    const user = currentUser();
    if (!user) return null;
    const inter = getInteractions();
    const reply = {
      id: `ur${Date.now()}`,
      author: authorFromUser(user),
      content: content.trim(),
      createdAt: new Date().toISOString(),
      likes: 0
    };
    inter.replies[postId] = [...(inter.replies[postId] || []), reply];
    return writeJSON(INTER_KEY, inter) ? reply : null;
  }

  function deleteReply(postId, replyId) {
    const user = currentUser();
    if (!user) return false;
    const inter = getInteractions();
    const list = inter.replies[postId] || [];
    const next = list.filter((r) => !(r.id === replyId && r.author.userId === user.userId));
    if (next.length === list.length) return false;
    inter.replies[postId] = next;
    delete inter.likes[likeKey("r", replyId)];
    return writeJSON(INTER_KEY, inter);
  }

  // ---------- Ảnh: kiểm tra định dạng + dung lượng, xem trước bằng object URL ----------
  function validateImage(file) {
    if (!file) return "";
    if (!ALLOWED_IMAGE.test(file.type) || !ALLOWED_EXT.test(file.name)) return "Chỉ hỗ trợ ảnh JPG, JPEG, PNG hoặc WEBP.";
    if (file.size > MAX_IMAGE_BYTES) return "Ảnh vượt quá 5MB.";
    return "";
  }

  async function sharePost(post) {
    const url = new URL(`blog-detail.html?id=${encodeURIComponent(post.id)}`, location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title || "Bài viết trên SalonBook", url });
        return "shared";
      }
      await navigator.clipboard.writeText(url);
      return "copied";
    } catch {
      return "failed";
    }
  }

  /** Thông báo lỗi thân thiện theo mã HTTP (dùng chung blog.html / blog-detail.html) */
  function errorMessage(err) {
    if (!err) return "Đã có lỗi xảy ra.";
    switch (err.status) {
      case 0: return "Không kết nối được máy chủ. Hãy kiểm tra mạng hoặc Laravel (php artisan serve).";
      case 401: return "Bạn cần đăng nhập để tiếp tục.";
      case 403: return err.message || "Bạn không có quyền thực hiện thao tác này hoặc tài khoản đang bị khóa.";
      case 404: return "Không tìm thấy bài viết.";
      case 419: return "Phiên làm việc đã hết hạn. Vui lòng tải lại trang.";
      case 422: return err.message || "Dữ liệu chưa hợp lệ.";
      case 429: return "Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.";
      default: return err.status >= 500 ? "Hệ thống đang gặp lỗi. Vui lòng thử lại sau." : (err.message || "Đã có lỗi xảy ra.");
    }
  }

  window.THREAD_TOPICS = THREAD_TOPICS;
  window.BlogStore = {
    escapeHTML, timeAgo, fullDate, formatContent, avatarHTML, badgeHTML,
    currentUser, requireLogin, decorate,
    fetchPage, fetchPost, addPost, deletePost,
    toggleLike, addReply, deleteReply,
    validateImage, sharePost, errorMessage
  };
})();
