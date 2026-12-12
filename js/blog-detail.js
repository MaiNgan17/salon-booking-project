/**
 * SALONBOOK - XEM 1 BÀI VIẾT (blog-detail.html?id=...) - DY10
 * Đọc id từ URL → GET /blogs/{id} (MySQL): tiêu đề, nội dung, ảnh, tác giả, thời gian đăng.
 * 404 / id sai → giao diện "Không tìm thấy bài viết"; lỗi mạng / 500 → thông báo + nút thử lại.
 * Trả lời & lượt thích: tương tác phụ lưu trên trình duyệt (xem js/blog-store.js).
 * Phụ trách: Nhật Phi (giao diện) · Duyên (nối API)
 */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const S = window.BlogStore;
  const UI = window.ThreadUI;
  const esc = S.escapeHTML;

  const id = new URLSearchParams(location.search).get("id");
  const rootEl = document.getElementById("thread-root");
  const replyBox = document.getElementById("reply");
  const repliesSection = document.getElementById("replies-section");
  const replyList = document.getElementById("reply-list");
  const form = document.getElementById("reply-form");
  const input = document.getElementById("reply-content");
  const errEl = document.getElementById("err-reply");
  let current = null;

  function renderNotFound() {
    document.title = "Không tìm thấy bài viết | SalonBook";
    rootEl.innerHTML = `
      <div class="post-notfound">
        <h1>Không tìm thấy bài viết</h1>
        <p>${id ? `Bài viết có mã <strong>${esc(id)}</strong> không tồn tại hoặc đã bị xóa.` : "Đường dẫn thiếu mã bài viết."}</p>
        <a class="btn btn-yellow" href="blog.html">← Quay lại bảng tin</a>
      </div>`;
    replyBox.hidden = true;
    repliesSection.hidden = true;
  }

  function renderError(err) {
    rootEl.innerHTML = `
      <div class="post-notfound">
        <h1>Chưa tải được bài viết</h1>
        <p>${esc(S.errorMessage(err))}</p>
        <button type="button" class="btn btn-yellow" id="detail-retry">Thử lại</button>
      </div>`;
    replyBox.hidden = true;
    repliesSection.hidden = true;
  }

  function render() {
    if (!current) return;
    const post = S.decorate(current);
    document.title = `${post.title || post.author.name + ": " + post.content.slice(0, 40)} | SalonBook`;
    rootEl.innerHTML = UI.postCardHTML(post, { detail: true });

    const user = S.currentUser();
    replyBox.hidden = false;
    form.hidden = !user;
    document.getElementById("reply-guest").hidden = Boolean(user);
    document.getElementById("reply-login").href = "auth.html?next=" + encodeURIComponent(`/blog-detail.html?id=${post.id}`);
    document.getElementById("reply-avatar").innerHTML = user ? S.avatarHTML({ name: user.fullName }, "sm") : "";

    repliesSection.hidden = false;
    document.getElementById("reply-count").textContent = `(${post.replyCount})`;
    replyList.innerHTML = post.replies.length
      ? post.replies.map((r) => UI.replyHTML(r, post.id)).join("")
      : '<p class="th-no-reply">Chưa có trả lời nào. Hãy là người đầu tiên!</p>';
  }

  async function renderRelated(post) {
    const list = document.getElementById("related-list");
    try {
      const same = post ? await S.fetchPage({ perPage: 5, topic: post.topic }) : { posts: [] };
      let items = same.posts.filter((p) => !post || String(p.id) !== String(post.id));
      if (items.length < 4) {
        const latest = await S.fetchPage({ perPage: 6 });
        items = [...items, ...latest.posts.filter((p) => (!post || String(p.id) !== String(post.id)) && !items.some((x) => x.id === p.id))];
      }
      list.innerHTML = items.slice(0, 4)
        .map((p) => `<li><a class="side-post th-side-post" href="${UI.detailUrl(p.id)}">
          ${S.avatarHTML(p.author, "sm")}
          <span><strong>${esc(p.title || p.content.slice(0, 70) + (p.content.length > 70 ? "…" : ""))}</strong>
          <small>@${esc(p.author.handle)} · ${esc(S.timeAgo(p.createdAt))}</small></span></a></li>`)
        .join("") || '<li class="th-side-empty">Chưa có bài viết khác.</li>';
    } catch (err) {
      list.innerHTML = '<li class="th-side-empty">Không tải được bài viết liên quan.</li>';
    }
  }

  async function load() {
    rootEl.innerHTML = '<p class="post-loading">Đang tải bài viết…</p>';
    try {
      current = await S.fetchPost(id);
    } catch (err) {
      renderError(err);
      renderRelated(null);
      return;
    }
    if (!current) {
      renderNotFound();
      renderRelated(null);
      return;
    }
    render();
    renderRelated(current);
    if (location.hash === "#reply" && S.currentUser()) setTimeout(() => input.focus(), 200);
  }

  rootEl.addEventListener("click", (e) => {
    if (e.target.id === "detail-retry") load();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!S.currentUser()) return S.requireLogin();
    const text = input.value.trim();
    if (text.length < 2) {
      errEl.textContent = "Trả lời cần ít nhất 2 ký tự.";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    const reply = S.addReply(id, text);
    if (!reply) return UI.toast("Không gửi được trả lời.", true);
    input.value = "";
    errEl.textContent = "";
    input.removeAttribute("aria-invalid");
    render();
    document.getElementById(`reply-${reply.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    UI.toast("Đã gửi trả lời.");
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.requestSubmit();
  });

  UI.bindActions(document.querySelector(".th-feed-col"), (action) => {
    if (action === "delete-post") location.href = "blog.html";
    else render();
  });
  window.addEventListener("salonbook:auth-changed", render);

  load();
});
