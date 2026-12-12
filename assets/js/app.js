// saixie.me Stage 2 Interactive Runtime
// - 2.5D Sandwich Parallax (scroll + pointer lerp, disabled on touch / reduced-motion)
// - Honors filter (6 certificates: 蓝桥杯 & 马蹄杯) + Spotlight border tracking
// - Immersive Blog Reader Modal with Reading Progress Bar + Code Copy
// - Smooth Photo Lightbox with Keyboard & Touch Swipe navigation
// - Seamless live sync with Cloudflare Functions (/api/whoami, /api/content, /api/private/post)

(function () {
  const DATA = window.SAIXIE_DATA || {};
  let allPosts = [];
  let allAlbums = [];
  let activeBlogTag = "全部";
  let activeHonorFilter = "全部";
  let currentLightboxIdx = -1;
  let touchStartX = 0;

  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  // 1. Floating Navbar scroll state
  const nav = document.querySelector(".nav-bar");
  if (nav && !nav.classList.contains("scrolled")) {
    const onScrollNav = () => nav.classList.toggle("scrolled", window.scrollY > 24);
    window.addEventListener("scroll", onScrollNav, { passive: true });
    onScrollNav();
  }

  // 2. 2.5D Sandwich Parallax (GPU transform only, disabled on touch or reduced-motion)
  function initParallax() {
    const stage = document.querySelector(".hero-stage");
    const zScene = document.querySelector(".z-scene");
    const zTitle = document.querySelector(".z-title");
    const zNear = document.querySelector(".z-near-wrap");
    if (!stage || !zScene || !zTitle || !zNear) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduceMotion) return;

    let targetX = 0, targetY = 0;
    let curX = 0, curY = 0;
    let scrollP = 0;

    if (finePointer) {
      stage.addEventListener("pointermove", (e) => {
        const rect = stage.getBoundingClientRect();
        targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }, { passive: true });

      stage.addEventListener("pointerleave", () => {
        targetX = 0;
        targetY = 0;
      });
    }

    function updateScroll() {
      const h = stage.offsetHeight || window.innerHeight;
      scrollP = Math.max(0, Math.min(1, window.scrollY / h));
    }
    window.addEventListener("scroll", updateScroll, { passive: true });
    updateScroll();

    let rafId = null;
    function tick() {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;

      zScene.style.transform = `translate3d(${(curX * -10).toFixed(2)}px, ${(curY * -8 + scrollP * 32).toFixed(2)}px, 0)`;
      zTitle.style.transform = `translate3d(${(curX * -18).toFixed(2)}px, ${(curY * -12 + scrollP * 95).toFixed(2)}px, 0)`;
      zNear.style.transform = `translate3d(${(curX * 14).toFixed(2)}px, ${(curY * 8 + scrollP * 20).toFixed(2)}px, 0)`;

      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    });
  }

  // 3. Avatar Pose Switcher & Fallback Detection
  function initAvatar() {
    const img = document.getElementById("hero-avatar-img");
    const fallback = document.getElementById("hero-avatar-fallback");
    const switcher = document.getElementById("pose-switcher");
    if (!img || !switcher) return;

    const poses = DATA.avatarPoses || [];
    function loadPose(pose) {
      img.classList.add("switching");
      const probe = new Image();
      probe.onload = () => {
        img.src = pose.src;
        img.classList.remove("hidden");
        fallback?.classList.add("hidden");
        requestAnimationFrame(() => img.classList.remove("switching"));
      };
      probe.onerror = () => {
        img.classList.add("hidden");
        fallback?.classList.remove("hidden");
      };
      probe.src = pose.src;
    }

    switcher.innerHTML = poses.map((p, idx) =>
      `<button type="button" class="pose-btn ${idx === 0 ? "active" : ""}" data-pose="${esc(p.id)}">${esc(p.label)}</button>`
    ).join("");

    switcher.querySelectorAll(".pose-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const poseId = btn.getAttribute("data-pose");
        const pose = poses.find((p) => p.id === poseId);
        if (!pose) return;
        switcher.querySelectorAll(".pose-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        loadPose(pose);
      });
    });

    if (poses[0]) loadPose(poses[0]);
  }

  // 4. Exam Countdown Telemetry
  function initCountdown() {
    const el = document.getElementById("exam-days");
    if (!el || !DATA.profile?.examDate) return;
    const diff = new Date(DATA.profile.examDate).getTime() - Date.now();
    const days = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
    el.textContent = String(days);
  }

  // 5. Render Skills & 6 Honors Certificates (蓝桥杯 & 马蹄杯)
  function initProfileAndHonors() {
    const skillsBox = document.getElementById("skills-box");
    if (skillsBox && DATA.profile?.skills) {
      skillsBox.innerHTML = DATA.profile.skills.map((s) => `
        <div class="skill-group">
          <div class="text-xs text-muted uppercase tracking-wider">${esc(s.group)}</div>
          <div class="skill-tags">
            ${s.items.map((item) => `<span class="tag-chip">${esc(item)}</span>`).join("")}
          </div>
        </div>
      `).join("");
    }

    const honorsGrid = document.getElementById("honors-grid");
    const filterBox = document.getElementById("honor-filters");
    if (!honorsGrid || !DATA.honors) return;

    function renderHonors() {
      const list = activeHonorFilter === "全部"
        ? DATA.honors
        : DATA.honors.filter((h) => h.category === activeHonorFilter);

      honorsGrid.innerHTML = list.map((h) => `
        <article class="honor-card">
          <div class="honor-meta">
            <span class="honor-cat">${esc(h.category)}</span>
            <span class="font-mono">${esc(h.year)} · ${esc(h.level)}</span>
          </div>
          <h4 class="honor-title">${esc(h.title)}</h4>
          <p class="honor-sub">${esc(h.track)} — ${esc(h.note)}</p>
        </article>
      `).join("");
    }

    if (filterBox) {
      const counts = {
        "全部": DATA.honors.length,
        "蓝桥杯": DATA.honors.filter((h) => h.category === "蓝桥杯").length,
        "马蹄杯": DATA.honors.filter((h) => h.category === "马蹄杯").length,
      };
      filterBox.innerHTML = Object.entries(counts).map(([cat, n]) =>
        `<button type="button" class="pill-btn ${cat === activeHonorFilter ? "active" : ""}" data-hcat="${esc(cat)}">${esc(cat)} (${n})</button>`
      ).join("");

      filterBox.querySelectorAll(".pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeHonorFilter = btn.getAttribute("data-hcat") || "全部";
          filterBox.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          renderHonors();
        });
      });
    }
    renderHonors();
  }

  // 6. Spotlight Border Tracking & Subtle 3D Card Tilt (Desktop fine pointer only)
  function bindSpotlights(root = document) {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    root.querySelectorAll(".card-spotlight").forEach((card) => {
      if (card.dataset.spotBound) return;
      card.dataset.spotBound = "1";
      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        card.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }, { passive: true });
    });
  }

  function bindCardTilt(root = document) {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.querySelectorAll(".card-tilt").forEach((card) => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = "1";
      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty("--rx", `${(-py * 4.2).toFixed(2)}deg`);
        card.style.setProperty("--ry", `${(px * 4.2).toFixed(2)}deg`);
      }, { passive: true });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      });
    });
  }

  // 7. Immersive Blog Reader Modal + Reading Progress Bar
  const readerModal = document.getElementById("reader-modal");
  const modalMeta = document.getElementById("modal-meta");
  const modalTitle = document.getElementById("modal-title");
  const modalBody = document.getElementById("modal-body");
  const modalScroll = document.getElementById("modal-scroll");
  const progressBar = document.getElementById("reading-progress-bar");

  if (modalScroll && progressBar) {
    modalScroll.addEventListener("scroll", () => {
      const max = modalScroll.scrollHeight - modalScroll.clientHeight;
      const pct = max > 0 ? Math.min(100, (modalScroll.scrollTop / max) * 100) : 100;
      progressBar.style.width = `${pct.toFixed(1)}%`;
    }, { passive: true });
  }

  function renderProseBlocks(blocks, fallbackSummary) {
    modalBody.innerHTML = "";
    if (!Array.isArray(blocks) || blocks.length === 0) {
      const p = document.createElement("p");
      p.textContent = fallbackSummary || "暂无正文内容。";
      modalBody.appendChild(p);
      return;
    }
    blocks.forEach((b) => {
      if (b.type === "h2") {
        const h2 = document.createElement("h2");
        h2.textContent = b.text;
        modalBody.appendChild(h2);
      } else if (b.type === "callout") {
        const box = document.createElement("div");
        box.className = "prose-callout";
        const t = document.createElement("div");
        t.className = "prose-callout-title";
        t.textContent = b.title || "提示";
        const p = document.createElement("p");
        p.style.margin = "0";
        p.textContent = b.text;
        box.append(t, p);
        modalBody.appendChild(box);
      } else if (b.type === "code") {
        const wrap = document.createElement("div");
        wrap.className = "prose-code-wrap";
        const head = document.createElement("div");
        head.className = "prose-code-head";
        const langSpan = document.createElement("span");
        langSpan.textContent = (b.lang || "code").toUpperCase();
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn-ghost text-xs";
        copyBtn.style.padding = "0.2rem 0.55rem";
        copyBtn.textContent = "复制";
        copyBtn.addEventListener("click", async () => {
          await navigator.clipboard?.writeText(b.text || "");
          copyBtn.textContent = "已复制";
          setTimeout(() => { copyBtn.textContent = "复制"; }, 1400);
        });
        head.append(langSpan, copyBtn);
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = b.text;
        pre.appendChild(code);
        wrap.append(head, pre);
        modalBody.appendChild(wrap);
      } else {
        const p = document.createElement("p");
        p.textContent = typeof b === "string" ? b : b.text;
        modalBody.appendChild(p);
      }
    });
  }

  async function openPost(slug) {
    if (!readerModal) return;
    readerModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (progressBar) progressBar.style.width = "0%";
    if (modalScroll) modalScroll.scrollTop = 0;
    modalTitle.textContent = "正在载入文章...";
    modalMeta.textContent = "";
    modalBody.textContent = "";

    try {
      const res = await fetch("/api/private/post?slug=" + encodeURIComponent(slug));
      const data = await res.json();
      if (!res.ok) {
        modalTitle.textContent = "无法阅读此文章";
        renderProseBlocks([{ type: "p", text: data.error || "您暂无查看权限。" }]);
        return;
      }
      const post = data.post;
      modalMeta.textContent = `${post.tag} · ${post.date}${post.readTime ? " · " + post.readTime : ""}`;
      modalTitle.textContent = post.title;
      renderProseBlocks(post.blocks || post.body, post.summary);
    } catch {
      const fallback = allPosts.find((p) => p.slug === slug);
      modalTitle.textContent = fallback ? fallback.title : "离线预览模式";
      modalMeta.textContent = fallback ? `${fallback.tag} · ${fallback.date}` : "";
      renderProseBlocks([], fallback?.summary || "部署到 Cloudflare Pages 后将由服务端动态拉取完整正文。");
    }
  }

  function closeReader() {
    if (!readerModal) return;
    readerModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  document.getElementById("modal-close")?.addEventListener("click", closeReader);
  readerModal?.addEventListener("click", (e) => { if (e.target === readerModal) closeReader(); });

  // Bind any pre-rendered blog cards (e.g., on /guest)
  document.querySelectorAll("[data-slug]").forEach((el) => {
    const slug = el.getAttribute("data-slug");
    el.addEventListener("click", () => openPost(slug));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPost(slug); }
    });
  });

  // 8. Photo Lightbox (Keyboard Arrow + Touch Swipe)
  const lightbox = document.getElementById("photo-lightbox");
  const lbImg = document.getElementById("lb-img");
  const lbArt = document.getElementById("lb-art");
  const lbTitle = document.getElementById("lb-title");
  const lbMeta = document.getElementById("lb-meta");
  const lbDesc = document.getElementById("lb-desc");
  const lbCounter = document.getElementById("lb-counter");

  function showLightbox(idx) {
    if (!lightbox || !allAlbums.length) return;
    currentLightboxIdx = (idx + allAlbums.length) % allAlbums.length;
    const item = allAlbums[currentLightboxIdx];

    lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    lbTitle.textContent = item.title;
    lbMeta.textContent = `${item.date}${item.location ? " · " + item.location : ""}`;
    lbDesc.textContent = item.description || "";
    lbCounter.textContent = `${currentLightboxIdx + 1} / ${allAlbums.length}`;

    lbArt.className = `photo-art-bg photo-art-${item.fallbackTheme || "dusk"}`;
    lbImg.classList.add("hidden");
    lbArt.classList.remove("hidden");

    if (item.src) {
      const probe = new Image();
      probe.onload = () => {
        lbImg.src = item.src;
        lbImg.alt = item.title;
        lbImg.classList.remove("hidden");
        lbArt.classList.add("hidden");
      };
      probe.src = item.src;
    }
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.add("hidden");
    document.body.style.overflow = "";
    currentLightboxIdx = -1;
  }

  document.getElementById("lb-close")?.addEventListener("click", closeLightbox);
  document.getElementById("lb-prev")?.addEventListener("click", () => showLightbox(currentLightboxIdx - 1));
  document.getElementById("lb-next")?.addEventListener("click", () => showLightbox(currentLightboxIdx + 1));
  lightbox?.addEventListener("click", (e) => { if (e.target === lightbox) closeLightbox(); });
  lightbox?.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].clientX; }, { passive: true });
  lightbox?.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 48) showLightbox(currentLightboxIdx + (dx < 0 ? 1 : -1));
  }, { passive: true });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeReader(); closeLightbox(); }
    if (currentLightboxIdx >= 0) {
      if (e.key === "ArrowLeft") showLightbox(currentLightboxIdx - 1);
      if (e.key === "ArrowRight") showLightbox(currentLightboxIdx + 1);
    }
  });

  // 9. Render Blog Grid & Photo Gallery (Supports featured slice on index vs full on subpages)
  function renderBlog() {
    const grid = document.getElementById("blog-grid");
    if (!grid) return;
    const isFullPage = grid.dataset.mode === "full";
    const filterBar = document.getElementById("blog-filters");

    if (filterBar) {
      const tags = ["全部", ...new Set(allPosts.map((p) => p.tag))];
      filterBar.innerHTML = tags.map((t) =>
        `<button type="button" class="pill-btn ${t === activeBlogTag ? "active" : ""}" data-btag="${esc(t)}">${esc(t)}</button>`
      ).join("");
      filterBar.querySelectorAll(".pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeBlogTag = btn.getAttribute("data-btag") || "全部";
          renderBlog();
        });
      });
    }

    let list = activeBlogTag === "全部" ? allPosts : allPosts.filter((p) => p.tag === activeBlogTag);
    if (!isFullPage) list = list.slice(0, 3);

    grid.innerHTML = list.map((p) => `
      <article class="card card-spotlight card-tilt card-interactive p-6" data-slug="${esc(p.slug)}" tabindex="0" role="button">
        <div class="flex items-center justify-between text-xs text-muted mb-3">
          <span class="font-mono">${esc(p.tag)} · ${esc(p.date)}${p.readTime ? " · " + esc(p.readTime) : ""}</span>
          ${p.visibility === "private" ? '<span class="badge">私密已解锁</span>' : ""}
        </div>
        <h3 class="text-base font-semibold mb-2">${esc(p.title)}</h3>
        <p class="text-sm text-muted">${esc(p.summary)}</p>
      </article>
    `).join("");

    grid.querySelectorAll("[data-slug]").forEach((el) => {
      const slug = el.getAttribute("data-slug");
      el.addEventListener("click", () => openPost(slug));
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPost(slug); }
      });
    });
    bindSpotlights(grid);
    bindCardTilt(grid);
  }

  function renderGallery() {
    const grid = document.getElementById("photo-grid");
    if (!grid) return;
    const isFullPage = grid.dataset.mode === "full";
    const list = isFullPage ? allAlbums : allAlbums.slice(0, 4);

    grid.innerHTML = list.map((a, idx) => `
      <article class="photo-tile" data-aspect="${esc(a.aspect || "square")}" data-pidx="${idx}" tabindex="0" role="button" aria-label="查看照片：${esc(a.title)}">
        <div class="photo-art-bg photo-art-${esc(a.fallbackTheme || "dusk")}"></div>
        ${a.src ? `<img class="photo-media" src="${esc(a.src)}" alt="${esc(a.title)}" loading="lazy" onerror="this.remove()" />` : ""}
        <div class="photo-overlay">
          <div class="flex items-center justify-between gap-2 text-xs text-muted mb-1">
            <span class="font-mono">${esc(a.date)} · ${esc(a.location || "")}</span>
            ${a.visibility === "private" ? '<span class="badge">私密已解锁</span>' : ""}
          </div>
          <h3 class="text-base font-semibold">${esc(a.title)}</h3>
          <p class="text-xs text-muted mt-1">${esc(a.description)}</p>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-pidx]").forEach((el) => {
      const idx = parseInt(el.getAttribute("data-pidx"), 10);
      el.addEventListener("click", () => showLightbox(idx));
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showLightbox(idx); }
      });
    });
  }

  // 10. Hydrate User Role & Dynamic Content from Cloudflare Functions
  async function hydrate() {
    allPosts = DATA.fallbackContent?.posts || [];
    allAlbums = DATA.fallbackContent?.albums || [];

    try {
      const [meRes, contentRes] = await Promise.all([
        fetch("/api/whoami"),
        fetch("/api/content"),
      ]);
      if (meRes.ok && contentRes.ok) {
        const me = await meRes.json();
        const content = await contentRes.json();
        allPosts = content.posts || allPosts;
        allAlbums = content.albums || allAlbums;

        const authEntry = document.getElementById("auth-entry");
        const navLogoutBtn = document.getElementById("nav-logout-btn");
        const roleHint = document.getElementById("role-hint");
        if (authEntry) {
          if (me.role === "owner") {
            authEntry.textContent = "/me 后台";
            authEntry.href = "/me";
          } else if (me.role === "friend") {
            authEntry.textContent = me.permissions?.guestSpace ? "访客空间" : "切换账号";
            authEntry.href = me.permissions?.guestSpace ? "/guest" : "/login?switch=1";
          }
        }
        if (navLogoutBtn && me.authenticated) {
          navLogoutBtn.classList.remove("hidden");
          if (!navLogoutBtn.dataset.bound) {
            navLogoutBtn.dataset.bound = "1";
            navLogoutBtn.addEventListener("click", async () => {
              await fetch("/api/auth", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "logout" }),
              });
              window.location.href = "/";
            });
          }
        }
        if (roleHint) {
          if (me.role === "owner") roleHint.textContent = "当前视角：本人（全部内容已解锁）";
          else if (me.role === "friend") roleHint.textContent = `当前视角：已授权朋友（${me.name}）`;
        }
      }
    } catch {
      // Static local preview fallback
    }

    renderBlog();
    renderGallery();
  }

  // 11. Subtle scroll reveal observer
  function initReveals() {
    const els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("visible"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    els.forEach((el) => io.observe(el));
  }

  initParallax();
  initAvatar();
  initCountdown();
  initProfileAndHonors();
  bindSpotlights();
  bindCardTilt();
  initReveals();
  hydrate();
})();
