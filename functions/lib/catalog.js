// Server-side content catalog (Public + Private).
// Private items & full bodies are NEVER placed in static HTML; filtered strictly by role & KV permissions.

export const BLOG_POSTS = [
  {
    slug: "hello-saixie-architecture",
    title: "搭建 saixie.me：零构建暗黑极客空间与精细权限架构",
    date: "2026-12-11",
    readTime: "5 min",
    tag: "工程实践",
    visibility: "public",
    summary: "如何用零构建纯静态 + Cloudflare Pages Functions + KV 实现按人头控权的个人空间、2.5D 夹心视差首屏与防穿透安全防线。",
    blocks: [
      { type: "p", text: "搭建 saixie.me 时，我定下两个底线：第一，公开页面保持纯静态秒开与零月费；第二，私密博客和照片墙绝不能只是前端隐藏，而必须由边缘服务端按人头实时鉴权。" },
      { type: "h2", text: "1. 三层权限模型与防穿透设计" },
      { type: "p", text: "整站通过 Cloudflare Pages Functions 中间件在边缘节点校验身份：支持 Cloudflare Zero Trust Access 的 RS256 JWT（按 kid 匹配轮换公钥），同时兼容 HttpOnly HMAC-SHA256 会话 Cookie。" },
      { type: "callout", title: "核心安全防线", text: "所有动态与受保护路径严格校验 Host 白名单，直接访问 saixie-me.pages.dev 预览域名返回 403；私密内容绝不写入公开静态目录，响应强制 Cache-Control: no-store, private。" },
      { type: "code", lang: "js", text: `if (!isAllowedHost(request, env)) {
  return jsonResponse({ error: 'Forbidden' }, 403);
}
const user = await resolveUser(request, env);
if (!canAccessPost(user, post)) return jsonResponse({ error: 'Forbidden' }, 403);` },
      { type: "h2", text: "2. 轻量 2.5D 夹心视差与克制动效" },
      { type: "p", text: "首屏把个人全身动漫立绘作为 z-near 独立前景层，夹在 z-scene 暗黑空间网格与 z-title 巨幅标题之前。所有动效严控在 300ms 内，统一使用 ease-out 曲线且关闭弹性回弹，触屏与减弱动态环境下自动降级。" }
    ],
  },
  {
    slug: "408-os-scheduling-notes",
    title: "408 操作系统核心笔记：进程调度算法与上下文切换开销",
    date: "2026-12-10",
    readTime: "7 min",
    tag: "408 笔记",
    visibility: "public",
    summary: "梳理 FCFS、SJF、时间片轮转（RR）到多级反馈队列（MLFQ）的常考计算模型，对比 Linux CFS 虚拟运行时间的核心思路。",
    blocks: [
      { type: "p", text: "操作系统处理机调度是 408 统考的高频大题考点。做题时最容易丢分的不是公式本身，而是忽略「到达时间」「抢占时机」以及「就绪队列入队顺序」的边界条件。" },
      { type: "h2", text: "1. 四类核心调度算法对比" },
      { type: "p", text: "FCFS 利于长作业不利于短作业，无饥饿；SJF/SRTN 平均等待时间理论最优，但可能导致长作业饥饿；RR 通过合理设置时间片 q 兼顾交互响应；多级反馈队列（MLFQ）则在不预知作业长度的前提下兼顾短作业优先与公平性。" },
      { type: "code", lang: "text", text: `周转时间 T_i       = 完成时间 - 到达时间
带权周转时间 W_i   = 周转时间 / 运行时间
响应比 R_p (HRRN)  = (等待时间 + 要求服务时间) / 要求服务时间` },
      { type: "callout", title: "复试延伸：Linux CFS", text: "Linux 完全公平调度器（CFS）不再维护固定时间片，而是用红黑树按 vruntime（虚拟运行时间）组织可运行任务，每次 O(1) 选取最左侧 vruntime 最小的进程运行。" }
    ],
  },
  {
    slug: "algorithm-contest-review",
    title: "从蓝桥杯到马蹄杯：6 张竞赛证书背后的刷题复盘与模板沉淀",
    date: "2026-12-06",
    readTime: "6 min",
    tag: "算法竞赛",
    visibility: "public",
    summary: "回顾备战蓝桥杯与马蹄杯期间高频出现的二分答案、状压 DP、最短路与并查集套路，以及考场时间分配经验。",
    blocks: [
      { type: "p", text: "本科阶段先后参加了蓝桥杯和马蹄杯程序设计竞赛，累计拿到 6 张证书。相比单纯刷题数量，真正帮我在考场稳住拿分的是「把经典模型抽象成固定思维清单」。" },
      { type: "h2", text: "1. 考场稳拿基础分的三大策略" },
      { type: "p", text: "第一，前 30 分钟快速扫完所有题面并标记签到题与暴力可骗分题；第二，善用对拍脚本验证贪心与 DP 转移方程；第三，遇到数据范围在 1e5~1e6 且满足单调性的最优化问题，第一时间尝试「二分答案 + O(n) 检验」。" },
      { type: "code", lang: "cpp", text: `// 整数二分答案通用框架（寻找满足 check(mid) 的最小值）
long long l = 0, r = 1e12;
while (l < r) {
  long long mid = l + ((r - l) >> 1);
  if (check(mid)) r = mid;
  else l = mid + 1;
}` }
    ],
  },
  {
    slug: "private-diary-2026-winter",
    title: "【朋友可见】大三上期末与 2028 考研起步心态碎碎念",
    date: "2026-12-11",
    readTime: "3 min",
    tag: "私密随笔",
    visibility: "private",
    summary: "仅对授权朋友或本人可见的私人记录：记录最近的作息、节奏调整，以及把网站做完之后怎么收心专攻 408 和数学。",
    blocks: [
      { type: "p", text: "能看到这篇文字，说明你已经登录了站长为你分配的专属权限账号（或者你就是本人）。" },
      { type: "p", text: "大三这一年其实挺微妙的，一边想把个人主页和手头的小项目打磨得足够好看，一边又清楚 2027 年底的初试容不得分心。所以决定把 saixie.me V1 一次做到自己满意的质感，之后就把精力收回来，稳稳推进高数、线代、408 和英语。" },
      { type: "callout", title: "权限系统实测说明", text: "本篇文章存储在服务端 catalog 中，未登录或未被勾选「私密博客」/本篇权限的账号直接请求 /api/private/post 会收到 401/403 拦截。" }
    ],
  },
];

export const PHOTO_ALBUMS = [
  {
    id: "campus-dusk",
    title: "校园落日与晚风",
    date: "2026-11",
    location: "Campus · Dusk",
    visibility: "public",
    aspect: "tall",
    accent: "#f59e0b",
    description: "下课路上顺手定格的橘色晚霞与教学楼剪影（将你的实拍 WebP 放入 assets/img/photos/ 即可自动替换）。",
    src: "/assets/img/photos/campus-dusk.webp",
    fallbackTheme: "dusk",
  },
  {
    id: "desk-setup",
    title: "深夜写码与 408 桌面",
    date: "2026-11",
    location: "Dorm · Desk",
    visibility: "public",
    aspect: "wide",
    accent: "#38bdf8",
    description: "笔记本、算法笔记与台灯暖光，记录备考与刷题的深夜角落。",
    src: "/assets/img/photos/desk-setup.webp",
    fallbackTheme: "desk",
  },
  {
    id: "city-night",
    title: "城市街角与霓虹夜色",
    date: "2026-10",
    location: "City Walk",
    visibility: "public",
    aspect: "square",
    accent: "#34d399",
    description: "考完试出去散步随手拍下的暗调街头光影。",
    src: "/assets/img/photos/city-night.webp",
    fallbackTheme: "night",
  },
  {
    id: "contest-moment",
    title: "算法竞赛与备赛瞬间",
    date: "2026-05",
    location: "Contest Hall",
    visibility: "public",
    aspect: "wide",
    accent: "#f59e0b",
    description: "蓝桥杯与马蹄杯备赛期间的草稿纸、机房与完赛留念。",
    src: "/assets/img/photos/contest-moment.webp",
    fallbackTheme: "contest",
  },
  {
    id: "friends-hangout",
    title: "【朋友可见】线下聚餐与旅行胶片",
    date: "2026-10",
    location: "Friends Only",
    visibility: "private",
    aspect: "tall",
    accent: "#fb7185",
    description: "仅向在 /me 中勾选了「全部私密照片墙」或本组相册权限的朋友开放。",
    src: null,
    fallbackTheme: "private-hangout",
  },
  {
    id: "daily-fragments",
    title: "【朋友可见】生活碎片与搞怪抓拍",
    date: "2026-12",
    location: "Private Reel",
    visibility: "private",
    aspect: "square",
    accent: "#fbbf24",
    description: "不对外公开的日常随拍，用于验证单组私密相册按人头精准放行。",
    src: null,
    fallbackTheme: "private-daily",
  },
];

export function canAccessPost(user, post) {
  if (!post) return false;
  if (post.visibility === "public") return true;
  if (!user || !user.authenticated) return false;
  if (user.role === "owner") return true;
  if (user.role === "friend") {
    const perms = user.permissions || {};
    return Boolean(perms.privateBlog) || (Array.isArray(perms.allowedPosts) && perms.allowedPosts.includes(post.slug));
  }
  return false;
}

export function canAccessAlbum(user, album) {
  if (!album) return false;
  if (album.visibility === "public") return true;
  if (!user || !user.authenticated) return false;
  if (user.role === "owner") return true;
  if (user.role === "friend") {
    const perms = user.permissions || {};
    return Boolean(perms.privatePhotos) || (Array.isArray(perms.allowedAlbums) && perms.allowedAlbums.includes(album.id));
  }
  return false;
}

export function filterContentForUser(user) {
  const posts = BLOG_POSTS.filter((p) => canAccessPost(user, p)).map(({ blocks, ...meta }) => meta);
  const albums = PHOTO_ALBUMS.filter((a) => canAccessAlbum(user, a));
  return { posts, albums };
}
