// Online Star — Keira Suniga's blog. Front end.
// Plain ES modules, no build step. Firebase handles accounts and the database.
import { firebaseConfig, ADMIN_EMAILS, SITE_DEFAULTS } from "./firebase-config.js";

const FB = "https://www.gstatic.com/firebasejs/12.18.0";
const CONFIGURED = !String(firebaseConfig.apiKey || "").startsWith("PASTE");
const SKY = "assets/sky.webp";

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "").trim()) ? String(u).trim() : "");
const fmt = (ms) => (ms ? new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
const toMs = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : typeof t === "number" ? t : 0);
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (t.hidden = true), 3200);
}

const CATS = {
  music:      { name: "Music",        tint: "#E8603C", pos: "72% 62%", sub: "Artist — album or song",          blurb: "Albums, songs, live shows, and whatever is on repeat.", rate: true },
  books:      { name: "Books",        tint: "#6F8FE3", pos: "12% 30%", sub: "Title — author",                  blurb: "What I’m reading, what stayed with me, and what I’d hand to a friend.", rate: true },
  interviews: { name: "Interviews",   tint: "#9B2B22", pos: "88% 35%", sub: "Who I talked to, and their role", blurb: "Conversations with people whose stories deserve the space.", rate: false },
  film:       { name: "Film & video", tint: "#34449F", pos: "40% 85%", sub: "Title — director, year",          blurb: "Movies, shows, shorts, and video essays worth talking about.", rate: true },
};
const ORDER = ["home", "music", "books", "interviews", "film", "about"];

/* ---------- state ---------- */
let fb = null;               // Firebase functions + auth + db once loaded
let authUser = null;
let isAdmin = false;
let banned = false;
let posts = [];
let commentSets = { public: [], mine: [], all: [] };
let blocked = [];            // admin only: [{id, name}]
let site = {};
let loaded = false, failed = false, busy = false;
let subs = { posts: null, cPublic: null, cMine: null, cAll: null, banned: null };
let searchQ = "";

const author = () => site.name || SITE_DEFAULTS.author;
const siteName = () => site.siteName || SITE_DEFAULTS.siteName;
const tagline = () => site.tagline || SITE_DEFAULTS.tagline;
const moderationOn = () => site.moderate !== false; // on unless an admin turns it off
const canComment = () => !!(authUser && !authUser.isAnonymous && authUser.emailVerified && !banned);
const displayName = (u) => (u?.displayName || (u?.email || "").split("@")[0] || "Reader").slice(0, 60);
function comments() {
  const map = new Map();
  for (const c of [...commentSets.public, ...commentSets.mine, ...commentSets.all]) map.set(c.id, c);
  return [...map.values()];
}
const byPost = (id) => comments().filter((c) => c.postId === id);
const visibleCount = (id) => byPost(id).filter((c) => c.approved).length;

/* ---------- artwork ---------- */
const sky = (pos = "50% 50%", tint = "") =>
  `<img class="skyimg" src="${SKY}" alt="" style="object-position:${pos}" decoding="async">` +
  (tint ? `<span class="tint" style="background:${tint}"></span>` : "");
function thumb(p) {
  const url = safeUrl(p.cover);
  if (url) return `<img class="thumb" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  const c = CATS[p.cat] || CATS.music;
  return `<span class="thumb sky-thumb" style="background-position:${c.pos};--tint:${c.tint}" aria-hidden="true"></span>`;
}
const portrait = () => {
  const url = safeUrl(site.photo);
  return url
    ? `<img src="${esc(url)}" alt="${esc(author())}" referrerpolicy="no-referrer">`
    : `<svg aria-hidden="true"><rect width="100%" height="100%" fill="url(#aloha)"/></svg><b>${esc((author()[0] || "K").toUpperCase())}</b>`;
};

/* ---------- light markdown ---------- */
function md(src) {
  const inline = (s) =>
    s.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
     .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
     .replace(/\*(.+?)\*/g, "<em>$1</em>");
  return esc(src).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    if (b.startsWith("## ")) return `<h3>${inline(b.slice(3))}</h3>`;
    if (b.startsWith("&gt;")) return `<blockquote>${inline(b.replace(/^&gt;\s?/gm, "")).replace(/\n/g, "<br>")}</blockquote>`;
    return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
  }).join("");
}
const stars = (n) => (n > 0 ? `<span class="stars" aria-label="${n} out of 5">${"★".repeat(n)}${"☆".repeat(5 - n)}</span>` : "");

/* ---------- views ---------- */
function card(p) {
  const n = visibleCount(p.id);
  return `<a class="card" href="#p-${esc(p.id)}">${thumb(p)}<div>
    <span class="kick">${esc(CATS[p.cat]?.name || "")}</span>${p.draft ? '<span class="tag">Draft</span>' : ""}
    <h3>${esc(p.title)}</h3>${p.subject ? `<p class="sub">${esc(p.subject)}</p>` : ""}
    <p class="meta">${fmt(p.created)}${n ? ` · ${n} comment${n > 1 ? "s" : ""}` : ""}</p></div></a>`;
}
function emptyBox(cat) {
  const label = cat ? `No ${CATS[cat].name.toLowerCase()} posts yet` : "Nothing posted yet";
  const msg = !CONFIGURED ? "Connect Firebase to start posting." : !loaded && !failed ? "Loading…" : failed ? "Posts couldn’t be loaded. Refresh to try again." : isAdmin ? "Write the first one — it shows up here right away." : "Check back soon.";
  return `<div class="empty"><h3>${label}</h3><p class="note">${msg}</p>${isAdmin ? `<p style="margin-top:14px"><button class="btn" data-new="${cat || "music"}">Write a post</button></p>` : ""}</div>`;
}

function homeView() {
  const latest = posts.slice(0, 6);
  return `<section class="hero">${sky("50% 55%")}<div class="wrap"><h1>${esc(siteName())}</h1><p class="by">by ${esc(author())}</p><p>${esc(tagline())}</p></div></section>
    <section class="band"><div class="wrap home-grid">
      <div class="col-sections"><div class="head"><h2>Sections</h2></div><div class="tiles">
        ${Object.entries(CATS).map(([k, c]) => {
          const n = posts.filter((p) => p.cat === k).length;
          return `<a class="tile" href="#${k}">${sky(c.pos, c.tint)}<h3>${esc(c.name)}</h3><p>${n} post${n === 1 ? "" : "s"}</p></a>`;
        }).join("")}</div></div>
      <aside class="col-latest" aria-label="Latest posts"><div class="head"><h2>Latest posts</h2></div>
        ${latest.length ? `<div class="latest">${latest.map(card).join("")}</div>` : emptyBox()}</aside>
    </div></section>`;
}

function sectionView(cat) {
  const c = CATS[cat], q = searchQ.toLowerCase();
  const list = posts.filter((p) => p.cat === cat && (!q || `${p.title} ${p.subject || ""} ${p.body || ""}`.toLowerCase().includes(q)));
  return `<section class="hero mini">${sky(c.pos, c.tint)}<div class="wrap"><h1>${esc(c.name)}</h1><p>${esc(c.blurb)}</p></div></section>
    <section class="band"><div class="wrap"><div class="head">
      <input class="search" id="q" type="search" placeholder="Search ${esc(c.name.toLowerCase())}" value="${esc(searchQ)}" aria-label="Search posts">
      ${isAdmin ? `<button class="btn" data-new="${cat}">New ${esc(c.name.toLowerCase())} post</button>` : ""}</div>
      ${list.length ? `<div class="grid">${list.map(card).join("")}</div>` : q ? '<p class="note">No posts match that search.</p>' : emptyBox(cat)}
    </div></section>`;
}

function aboutView() {
  const now = [["Listening to", site.listening], ["Reading", site.reading], ["Watching", site.watching]].filter((x) => x[1]);
  return `<section class="band"><div class="wrap about"><div class="portrait">${portrait()}</div><div>
    <h1 style="font-size:clamp(40px,6vw,64px);margin-bottom:8px">${esc(author())}</h1>
    <p class="sub" style="font-size:19px;margin-bottom:22px">${esc(tagline())}</p>
    <div class="prose">${site.bio ? md(site.bio) : `<p class="note">${isAdmin ? "Your bio is empty. Tell readers who you are and what you write about." : "Bio coming soon."}</p>`}</div>
    ${now.length ? `<div class="now">${now.map(([k, v]) => `<div><span>${k}</span>${esc(v)}</div>`).join("")}</div>` : ""}
    ${isAdmin ? '<p style="margin-top:24px"><button class="btn" data-bio>Edit bio</button></p>' : ""}
  </div></div></section>`;
}

function commentItem(x) {
  const mine = authUser && x.uid === authUser.uid;
  return `<div class="cm${x.approved ? "" : " pending"}"><div class="av${x.author ? " author" : ""}">${esc((x.name || "?")[0].toUpperCase())}</div><div>
    <strong>${esc(x.name)}</strong>${x.author ? '<span class="tag">Author</span>' : ""}${x.approved ? "" : '<span class="tag">Awaiting approval</span>'}
    <small>${fmt(x.created)}</small>
    ${isAdmin && !x.approved ? ` <button class="link" data-approve="${esc(x.id)}">Approve</button>` : ""}
    ${isAdmin || mine ? ` <button class="link" data-delc="${esc(x.id)}">Delete</button>` : ""}
    ${isAdmin && !x.author && !mine ? ` <button class="link" data-block="${esc(x.uid)}" data-bname="${esc(x.name)}">Block user</button>` : ""}
    <p>${esc(x.text)}</p></div></div>`;
}

function commentGate(p) {
  if (!CONFIGURED || p.draft) return "";
  if (!authUser || authUser.isAnonymous)
    return `<div class="gate"><p>Sign in or create a free account to join the conversation.</p><button class="btn" data-auth="signup">Sign in to comment</button></div>`;
  if (!authUser.emailVerified)
    return `<div class="gate"><p>Verify your email to comment. We sent a link to <strong>${esc(authUser.email)}</strong>.</p>
      <span><button class="btn ghost small" data-resend>Resend link</button> <button class="btn small" data-verified>I’ve verified</button></span></div>`;
  if (banned) return `<div class="gate"><p>This account can’t comment here.</p></div>`;
  return `<form class="cform" id="cform" data-post="${esc(p.id)}">
    <label class="note" for="ctext">Commenting as <strong>${esc(isAdmin ? author() : displayName(authUser))}</strong></label>
    <textarea id="ctext" maxlength="2000" required placeholder="What did you think?"></textarea>
    <div class="row"><span class="note">${moderationOn() && !isAdmin ? "Comments appear after they’re approved." : "Be kind."}</span><button class="btn" type="submit">Post comment</button></div>
  </form>`;
}

function postView(id) {
  const p = posts.find((x) => x.id === id);
  if (!p) {
    return `<section class="band"><div class="wrap">${loaded || failed || !CONFIGURED
      ? '<div class="empty"><h3>This post isn’t here</h3><p class="note">It may have been moved or deleted.</p><p style="margin-top:14px"><a class="btn" href="#home">Back home</a></p></div>'
      : '<p class="note">Loading…</p>'}</div></section>`;
  }
  const c = CATS[p.cat] || CATS.music;
  const cs = byPost(p.id).sort((a, b) => a.created - b.created);
  const shown = cs.filter((x) => x.approved).length;
  const cover = safeUrl(p.cover);
  return `<section class="hero slim">${sky(c.pos, c.tint)}</section>
    <section class="band"><article>
      <a class="kick" href="#${esc(p.cat)}">${esc(c.name)}</a>${p.draft ? '<span class="tag">Draft — only admins can see this</span>' : ""}
      <h1>${esc(p.title)}</h1>
      <div class="byline">${p.subject ? `<span>${esc(p.subject)}</span>` : ""}${stars(p.rating)}<span>${fmt(p.created)}</span></div>
      ${isAdmin ? `<div class="tools"><button class="btn ghost small" data-edit="${esc(p.id)}">Edit post</button></div>` : ""}
      ${cover ? `<img class="cover" src="${esc(cover)}" alt="" referrerpolicy="no-referrer">` : ""}
      <div class="prose">${md(p.body || "")}</div>
    </article></section>
    <section class="band" style="padding-top:0"><div class="comments">
      <h2>Comments${shown ? ` (${shown})` : ""}</h2>
      ${cs.length ? cs.map(commentItem).join("") : '<p class="note">No comments yet. Start the conversation.</p>'}
      ${commentGate(p)}
    </div></section>`;
}

function adminView() {
  if (!CONFIGURED) return `<section class="band"><div class="signin"><h1>Admin</h1><p>Connect Firebase first — see README.md.</p></div></section>`;
  if (!isAdmin) {
    const wrong = authUser && !authUser.isAnonymous;
    return `<section class="band"><div class="signin"><h1>Admin sign in</h1>
      <p>${wrong ? `${esc(authUser.email || "This account")} isn’t an admin account.` : "Only the blog’s admins can post. Sign in with your admin account."}</p>
      <p style="margin-top:18px">${wrong ? '<button class="btn ghost" data-signout>Sign out</button>' : '<button class="btn" data-auth="signin">Sign in</button>'}</p></div></section>`;
  }
  const pending = comments().filter((c) => !c.approved).sort((a, b) => a.created - b.created);
  const postTitle = (id) => posts.find((p) => p.id === id)?.title || "a deleted post";
  return `<section class="band"><div class="panelwide">
    <h1 style="font-size:clamp(36px,5vw,52px)">Dashboard</h1>
    <p class="note" style="margin-top:8px">Signed in as ${esc(authUser.email)}</p>
    <p style="margin-top:18px"><button class="btn" data-new="music">Write a post</button> <button class="btn ghost" data-bio>Edit bio</button></p>

    <h2>Comments waiting for approval${pending.length ? ` (${pending.length})` : ""}</h2>
    ${pending.length ? `<div class="queue">${pending.map((c) => `<div class="qitem">
        <strong>${esc(c.name)}</strong> <small class="note">on <a href="#p-${esc(c.postId)}">${esc(postTitle(c.postId))}</a> · ${fmt(c.created)}</small>
        <p>${esc(c.text)}</p>
        <div class="acts"><button class="btn small" data-approve="${esc(c.id)}">Approve</button>
          <button class="btn ghost small" data-delc="${esc(c.id)}">Delete</button>
          <button class="btn ghost small" data-block="${esc(c.uid)}" data-bname="${esc(c.name)}">Block user</button></div></div>`).join("")}</div>`
      : '<p class="note">You’re all caught up.</p>'}

    <h2>Comment settings</h2>
    <label class="switch"><input type="checkbox" id="modToggle"${moderationOn() ? " checked" : ""}>
      <span><strong>Approve comments before they appear</strong><br><span class="note">Readers always need a verified account to comment. With this on, nothing shows publicly until you approve it.</span></span></label>

    <h2>Blocked accounts</h2>
    ${blocked.length ? `<div class="queue">${blocked.map((b) => `<div class="qitem" style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <span>${esc(b.name || "Unknown")} <small class="note">· ${fmt(b.at)}</small></span><button class="btn ghost small" data-unblock="${esc(b.id)}">Unblock</button></div>`).join("")}</div>`
      : '<p class="note">Nobody is blocked.</p>'}
  </div></section>`;
}

/* ---------- render + routing ---------- */
const currentHash = () => decodeURIComponent(location.hash.slice(1)) || "home";
const rank = (h) => {
  if (h.startsWith("p-")) { const p = posts.find((x) => "p-" + x.id === h); return ORDER.indexOf(p?.cat || "home") + 0.5; }
  const i = ORDER.indexOf(h); return i < 0 ? ORDER.length : i;
};

function render() {
  const h = currentHash();
  const keep = {};
  document.querySelectorAll("#view input[id], #view textarea[id]").forEach((e) => { if (e.type !== "checkbox") keep[e.id] = e.value; });
  const focusId = document.activeElement?.id;

  $("#brand").innerHTML = `${esc(siteName())}<span>✦</span>`;
  $("#foot").textContent = `© ${new Date().getFullYear()} ${siteName()} · ${author()}`;
  document.title = siteName();

  const navOn = h === "about" ? "about" : h === "home" ? "home" : "";
  const curCat = CATS[h] ? h : h.startsWith("p-") ? posts.find((p) => "p-" + p.id === h)?.cat || "" : "";
  $("#nav").innerHTML = [["home", "Home"], ["about", "About"]]
    .map(([k, n]) => `<a href="#${k}"${navOn === k ? ' class="on" aria-current="page"' : ""}>${esc(n)}</a>`).join("");

  $("#acct").innerHTML = !CONFIGURED ? "" : authUser && !authUser.isAnonymous
    ? `<span class="who">${esc(displayName(authUser))}</span><button class="link" data-signout>Sign out</button>`
    : `<button class="btn ghost small" data-auth="signin">Sign in</button>`;

  const pendingN = isAdmin ? comments().filter((c) => !c.approved).length : 0;
  $("#adminbar").hidden = !isAdmin;
  document.body.classList.toggle("is-admin", isAdmin);
  if (isAdmin) $("#adminbar").innerHTML = `<span>Admin</span>
    <button class="btn small" data-new="${curCat || "music"}">New post</button>
    <button class="btn ghost small" data-bio>Edit bio</button>
    <a class="btn ghost small" href="#admin">Dashboard${pendingN ? ` · ${pendingN} to approve` : ""}</a>`;

  $("#view").innerHTML = CATS[h] ? sectionView(h) : h === "about" ? aboutView() : h === "admin" ? adminView() : h.startsWith("p-") ? postView(h.slice(2)) : homeView();

  for (const k in keep) { const e = document.getElementById(k); if (e && k !== "q") e.value = keep[k]; }
  if (focusId) { const e = document.getElementById(focusId); if (e && e.type !== "checkbox") { e.focus(); try { e.setSelectionRange(e.value.length, e.value.length); } catch {} } }
}

let lastHash = currentHash();
window.addEventListener("hashchange", () => {
  const h = currentHash();
  const dir = rank(h) >= rank(lastHash) ? "in-r" : "in-l";
  lastHash = h;
  searchQ = "";
  render();
  window.scrollTo(0, 0);
  const v = $("#view");
  v.classList.remove("in-r", "in-l");
  void v.offsetWidth;
  v.classList.add(dir);
});
$("#view").addEventListener("animationend", (e) => { if (e.target.id === "view") e.target.classList.remove("in-r", "in-l"); });

/* ---------- mobile menu ---------- */
function setMenu(open) {
  document.querySelector(".top").classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
  $("#menubtn").setAttribute("aria-expanded", String(open));
  $("#menubtn").setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
$("#menubtn").addEventListener("click", () => setMenu(!document.querySelector(".top").classList.contains("open")));
$("#menu").addEventListener("click", (e) => { if (e.target.closest("a, button")) setMenu(false); });
document.addEventListener("click", (e) => { if (document.body.classList.contains("menu-open") && !e.target.closest(".top")) setMenu(false); });
window.addEventListener("hashchange", () => setMenu(false));
window.matchMedia("(min-width: 761px)").addEventListener("change", (e) => { if (e.matches) setMenu(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

/* ---------- dialogs ---------- */
let lastFocus = null;
const openDlg = () => { lastFocus = document.activeElement; $("#dlg").hidden = false; };
const closeDlg = () => { $("#dlg").hidden = true; lastFocus?.focus?.(); };
$("#dlg").addEventListener("click", (e) => { if (e.target.id === "dlg" || e.target.closest("[data-close]")) closeDlg(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#dlg").hidden) closeDlg(); });

const AUTH_ERRORS = {
  "auth/email-already-in-use": "There’s already an account with that email. Try signing in.",
  "auth/invalid-credential": "That email and password don’t match.",
  "auth/wrong-password": "That email and password don’t match.",
  "auth/user-not-found": "No account with that email yet. Try creating one.",
  "auth/weak-password": "Use at least 8 characters for your password.",
  "auth/invalid-email": "That email address doesn’t look right.",
  "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
  "auth/operation-not-allowed": "This sign-in method isn’t switched on yet.",
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
  "auth/unauthorized-domain": "This website address isn’t allowed to sign in yet. Add it in Firebase → Authentication → Settings → Authorized domains.",
  "auth/configuration-not-found": "Sign-in isn’t set up yet. Turn on Google and Email/Password in Firebase → Authentication → Sign-in method.",
  "auth/invalid-api-key": "The Firebase settings in js/firebase-config.js don’t match your project.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "The Firebase settings in js/firebase-config.js don’t match your project.",
  "auth/network-request-failed": "Couldn’t reach the sign-in service. Check your connection and try again.",
  "auth/user-disabled": "This account has been turned off.",
};
const authErr = (e) => {
  console.error("Sign-in error:", e?.code, e);
  return AUTH_ERRORS[e?.code] || `Something went wrong (${e?.code || "unknown error"}). Try again.`;
};

function openAuth(mode = "signin") {
  const signup = mode === "signup";
  $("#panel").innerHTML = `<h2 id="dlgT">${signup ? "Create an account" : "Sign in"}</h2>
    <div class="authbox">
      <button class="btn google" data-google>Continue with Google</button>
      <div class="or">or use email</div>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="${signup ? "" : "on"}" aria-selected="${!signup}" data-authmode="signin">Sign in</button>
        <button type="button" role="tab" class="${signup ? "on" : ""}" aria-selected="${signup}" data-authmode="signup">Create account</button>
      </div>
      <form id="aform" class="fields" data-mode="${mode}">
        ${signup ? '<label>Name (shown on your comments)<input id="a-name" required maxlength="60" autocomplete="name"></label>' : ""}
        <label>Email<input id="a-email" type="email" required autocomplete="email"></label>
        <label>Password<input id="a-pass" type="password" required minlength="8" autocomplete="${signup ? "new-password" : "current-password"}"></label>
        <p class="err" id="a-err" role="alert"></p>
        <div class="acts" style="margin-top:0">
          ${signup ? "" : '<button type="button" class="link" data-reset style="margin-right:auto">Forgot password?</button>'}
          <button type="button" class="btn ghost" data-close>Cancel</button>
          <button class="btn" type="submit">${signup ? "Create account" : "Sign in"}</button>
        </div>
      </form>
    </div>`;
  if ($("#dlg").hidden) openDlg();
  ($("#a-name") || $("#a-email")).focus();
}

function showVerify(email) {
  $("#panel").innerHTML = `<h2 id="dlgT">Check your email</h2>
    <p>We sent a verification link to <strong>${esc(email)}</strong>. Click it, then come back here.</p>
    <p class="note">Can’t find it? Check your spam folder.</p>
    <div class="acts"><button class="btn ghost" data-resend>Resend link</button><button class="btn" data-verified>I’ve verified</button></div>`;
  if ($("#dlg").hidden) openDlg();
}

function openEditor(p, cat) {
  const k = p?.cat || cat || "music";
  $("#panel").innerHTML = `<h2 id="dlgT">${p ? "Edit post" : "New post"}</h2>
    <form id="pform" class="fields">
      <div class="two">
        <label>Section<select id="f-cat">${Object.entries(CATS).map(([v, c]) => `<option value="${v}"${v === k ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
        <label id="rateL">Rating<select id="f-rate"><option value="0">No rating</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}"${p?.rating === n ? " selected" : ""}>${"★".repeat(n)} (${n}/5)</option>`).join("")}</select></label>
      </div>
      <label>Title<input id="f-title" required maxlength="200" value="${esc(p?.title || "")}"></label>
      <label><span id="subL"></span><input id="f-sub" maxlength="200" value="${esc(p?.subject || "")}"></label>
      <label>Cover image link <span class="hint">optional — paste an https:// image address (album art, book cover, a still)</span><input id="f-cover" type="url" inputmode="url" placeholder="https://…" value="${esc(p?.cover || "")}"></label>
      <label>Post <span class="hint">blank line = new paragraph · ## heading · &gt; quote · **bold** · *italic* · [link](https://…)</span>
        <textarea id="f-body" style="min-height:280px">${esc(p?.body || "")}</textarea></label>
      <label class="check"><input type="checkbox" id="f-draft"${p?.draft ? " checked" : ""}> Save as draft (only admins can see it)</label>
      <div class="acts">
        ${p ? '<button type="button" class="btn danger" id="delP" style="margin-right:auto">Delete post</button>' : ""}
        <button type="button" class="btn ghost" data-close>Cancel</button>
        <button class="btn" type="submit">${p ? "Save changes" : "Publish"}</button>
      </div>
    </form>`;
  const sync = () => { const c = CATS[$("#f-cat").value]; $("#subL").textContent = c.sub; $("#rateL").style.display = c.rate ? "" : "none"; };
  $("#f-cat").onchange = sync; sync();

  $("#pform").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const title = $("#f-title").value.trim();
    const coverRaw = $("#f-cover").value.trim();
    if (!title) return;
    if (coverRaw && !safeUrl(coverRaw)) { toast("Cover link needs to start with https://"); return; }
    busy = true;
    const catV = $("#f-cat").value;
    const draft = $("#f-draft").checked;
    const data = {
      title, cat: catV, draft,
      subject: $("#f-sub").value.trim(),
      rating: CATS[catV].rate ? Number($("#f-rate").value) : 0,
      cover: coverRaw,
      body: $("#f-body").value,
      updated: fb.serverTimestamp(),
    };
    try {
      const ref = p ? fb.doc(fb.db, "posts", p.id) : fb.doc(fb.collection(fb.db, "posts"));
      if (!p) data.created = fb.serverTimestamp();
      await fb.setDoc(ref, data, { merge: true });
      closeDlg();
      location.hash = "p-" + ref.id;
      toast(draft ? "Draft saved" : p ? "Post updated" : "Post published");
    } catch (err) {
      console.error(err);
      toast(err?.code === "permission-denied" ? "This account can’t post." : "Couldn’t save. Try again.");
    } finally { busy = false; }
  };

  if (p) $("#delP").onclick = async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Click again to delete"; return; }
    try {
      await Promise.all(byPost(p.id).map((c) => fb.deleteDoc(fb.doc(fb.db, "comments", c.id))));
      await fb.deleteDoc(fb.doc(fb.db, "posts", p.id));
      closeDlg();
      location.hash = p.cat;
      toast("Post deleted");
    } catch (err) { console.error(err); toast("Couldn’t delete. Try again."); }
  };
  openDlg();
  $("#f-title").focus();
}

function openBio() {
  const f = (id, label, v, area) => `<label>${label}${area ? `<textarea id="${id}" style="min-height:200px">${esc(v || "")}</textarea>` : `<input id="${id}" maxlength="200" value="${esc(v || "")}">`}</label>`;
  $("#panel").innerHTML = `<h2 id="dlgT">Edit bio</h2><form id="bform" class="fields">
    ${f("b-site", "Blog name", siteName())}${f("b-name", "Your name", author())}${f("b-tag", "Tagline", tagline())}
    <label>Photo link <span class="hint">optional — an https:// image address</span><input id="b-photo" type="url" placeholder="https://…" value="${esc(site.photo || "")}"></label>
    ${f("b-bio", "Bio", site.bio, true)}
    <div class="two">${f("b-l", "Listening to", site.listening)}${f("b-r", "Reading", site.reading)}</div>${f("b-w", "Watching", site.watching)}
    <div class="acts"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">Save bio</button></div></form>`;
  $("#bform").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const v = (id) => $("#" + id).value.trim();
    if (v("b-photo") && !safeUrl(v("b-photo"))) { toast("Photo link needs to start with https://"); return; }
    busy = true;
    try {
      await fb.setDoc(fb.doc(fb.db, "site", "config"), {
        siteName: v("b-site"), name: v("b-name"), tagline: v("b-tag"), photo: v("b-photo"), bio: $("#b-bio").value,
        listening: v("b-l"), reading: v("b-r"), watching: v("b-w"), moderate: moderationOn(),
      }, { merge: true });
      closeDlg();
      toast("Bio saved");
    } catch (err) { console.error(err); toast("Couldn’t save. Try again."); }
    finally { busy = false; }
  };
  openDlg();
}

/* ---------- events ---------- */
async function run(fn, okMsg) {
  if (busy || !fb) return;
  busy = true;
  try { await fn(); if (okMsg) toast(okMsg); }
  catch (err) { console.error(err); toast(err?.code?.startsWith?.("auth/") ? authErr(err) : "That didn’t work. Try again."); }
  finally { busy = false; }
}

document.addEventListener("click", async (e) => {
  const t = e.target;
  const n = t.closest("[data-new]");
  if (n && isAdmin) return openEditor(null, n.dataset.new);
  const ed = t.closest("[data-edit]");
  if (ed && isAdmin) return openEditor(posts.find((p) => p.id === ed.dataset.edit));
  if (t.closest("[data-bio]") && isAdmin) return openBio();

  const au = t.closest("[data-auth]");
  if (au) return openAuth(au.dataset.auth);
  const am = t.closest("[data-authmode]");
  if (am) return openAuth(am.dataset.authmode);
  if (t.closest("[data-google]") && fb) {
    try { await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider()); closeDlg(); toast("Signed in"); }
    catch (err) { if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") { const el = $("#a-err"); if (el) el.textContent = authErr(err); else toast(authErr(err)); } }
    return;
  }
  if (t.closest("[data-reset]") && fb) {
    const email = $("#a-email")?.value.trim();
    if (!email) { $("#a-err").textContent = "Type your email above first."; return; }
    return run(() => fb.sendPasswordResetEmail(fb.auth, email), "Password reset email sent");
  }
  if (t.closest("[data-resend]") && fb?.auth.currentUser) return run(() => fb.sendEmailVerification(fb.auth.currentUser), "Verification email sent");
  if (t.closest("[data-verified]") && fb?.auth.currentUser) {
    return run(async () => {
      await fb.auth.currentUser.reload();
      await fb.auth.currentUser.getIdToken(true); // refresh so the database sees "verified"
      authUser = fb.auth.currentUser;
      if (!authUser.emailVerified) { toast("Not verified yet — click the link in your email first."); return; }
      closeDlg(); toast("You’re verified. Welcome!"); onAuth(authUser);
    });
  }
  if (t.closest("[data-signout]") && fb) { await fb.signOut(fb.auth); if (currentHash() === "admin") location.hash = "home"; return; }

  const ap = t.closest("[data-approve]");
  if (ap && isAdmin) return run(() => fb.updateDoc(fb.doc(fb.db, "comments", ap.dataset.approve), { approved: true }), "Comment approved");
  const dc = t.closest("[data-delc]");
  if (dc) return run(() => fb.deleteDoc(fb.doc(fb.db, "comments", dc.dataset.delc)), "Comment deleted");
  const bl = t.closest("[data-block]");
  if (bl && isAdmin) {
    if (!bl.dataset.sure) { bl.dataset.sure = "1"; bl.textContent = "Click again to block"; return; }
    const uid = bl.dataset.block;
    return run(async () => {
      await fb.setDoc(fb.doc(fb.db, "banned", uid), { name: bl.dataset.bname || "", at: fb.serverTimestamp() });
      await Promise.all(comments().filter((c) => c.uid === uid).map((c) => fb.deleteDoc(fb.doc(fb.db, "comments", c.id))));
    }, "User blocked and their comments removed");
  }
  const ub = t.closest("[data-unblock]");
  if (ub && isAdmin) return run(() => fb.deleteDoc(fb.doc(fb.db, "banned", ub.dataset.unblock)), "User unblocked");
});

document.addEventListener("change", (e) => {
  if (e.target.id === "modToggle" && isAdmin) {
    const on = e.target.checked;
    run(() => fb.setDoc(fb.doc(fb.db, "site", "config"), { moderate: on }, { merge: true }), on ? "Comments now need approval" : "Comments now appear right away");
  }
});
document.addEventListener("input", (e) => { if (e.target.id === "q") { searchQ = e.target.value; render(); } });

document.addEventListener("submit", async (e) => {
  if (e.target.id === "aform") {
    e.preventDefault();
    if (busy || !fb) return;
    const signup = e.target.dataset.mode === "signup";
    const email = $("#a-email").value.trim(), pass = $("#a-pass").value;
    const err = $("#a-err");
    err.textContent = "";
    busy = true;
    try {
      if (signup) {
        const nm = $("#a-name").value.trim();
        const cred = await fb.createUserWithEmailAndPassword(fb.auth, email, pass);
        await fb.updateProfile(cred.user, { displayName: nm });
        await fb.sendEmailVerification(cred.user);
        authUser = cred.user;
        render();
        showVerify(email);
      } else {
        const cred = await fb.signInWithEmailAndPassword(fb.auth, email, pass);
        if (!cred.user.emailVerified) showVerify(email);
        else { closeDlg(); toast("Signed in"); }
      }
    } catch (ex) { err.textContent = authErr(ex); }
    finally { busy = false; }
    return;
  }

  if (e.target.id !== "cform") return;
  e.preventDefault();
  if (busy || !fb || !canComment()) return;
  const text = $("#ctext").value.trim();
  if (!text) return;
  busy = true;
  try {
    const approved = isAdmin || !moderationOn();
    const data = { postId: e.target.dataset.post, name: isAdmin ? author() : displayName(authUser), text, uid: authUser.uid, approved, created: fb.serverTimestamp() };
    if (isAdmin) data.author = true;
    await fb.addDoc(fb.collection(fb.db, "comments"), data);
    $("#ctext").value = "";
    toast(approved ? "Comment posted" : "Thanks! Your comment will show once it’s approved.");
  } catch (err) {
    console.error(err);
    toast(err?.code === "permission-denied" ? "Your comment couldn’t be posted from this account." : "Couldn’t post your comment. Try again.");
  } finally { busy = false; }
});

/* ---------- Firebase subscriptions ---------- */
const mapDocs = (snap) => snap.docs.map((d) => { const v = d.data({ serverTimestamps: "estimate" }); return { ...v, id: d.id, created: toMs(v.created), updated: toMs(v.updated), at: toMs(v.at) }; });
const stop = (k) => { if (subs[k]) { subs[k](); subs[k] = null; } };

function subscribeAll() {
  ["posts", "cMine", "cAll", "banned"].forEach(stop);
  commentSets.mine = []; commentSets.all = []; blocked = [];
  const posts$ = fb.collection(fb.db, "posts");
  const comments$ = fb.collection(fb.db, "comments");
  subs.posts = fb.onSnapshot(isAdmin ? posts$ : fb.query(posts$, fb.where("draft", "==", false)), (snap) => {
    posts = mapDocs(snap).sort((a, b) => b.created - a.created);
    loaded = true; failed = false; render();
  }, (err) => { console.error(err); failed = !loaded; render(); });

  if (isAdmin) {
    subs.cAll = fb.onSnapshot(comments$, (s) => { commentSets.all = mapDocs(s); render(); }, console.error);
    subs.banned = fb.onSnapshot(fb.collection(fb.db, "banned"), (s) => { blocked = mapDocs(s).sort((a, b) => b.at - a.at); render(); }, console.error);
  } else if (authUser && !authUser.isAnonymous) {
    // a reader also sees their own comments that are still waiting for approval
    subs.cMine = fb.onSnapshot(fb.query(comments$, fb.where("uid", "==", authUser.uid)), (s) => { commentSets.mine = mapDocs(s); render(); }, console.error);
  }
}

async function onAuth(u) {
  authUser = u;
  const admins = ADMIN_EMAILS.map((e) => e.toLowerCase());
  isAdmin = !!(u && !u.isAnonymous && u.emailVerified && admins.includes((u.email || "").toLowerCase()));
  banned = false;
  if (u && !isAdmin) {
    try { banned = (await fb.getDoc(fb.doc(fb.db, "banned", u.uid))).exists(); } catch { banned = false; }
  }
  subscribeAll();
  render();
}

async function start() {
  render();
  if (!CONFIGURED) { $("#setup").hidden = false; return; }
  try {
    const [{ initializeApp }, authMod, fsMod] = await Promise.all([
      import(`${FB}/firebase-app.js`), import(`${FB}/firebase-auth.js`), import(`${FB}/firebase-firestore.js`),
    ]);
    const app = initializeApp(firebaseConfig);
    fb = { ...authMod, ...fsMod, auth: authMod.getAuth(app), db: fsMod.getFirestore(app) };
  } catch (err) {
    console.error(err); failed = true; render(); return;
  }
  subs.cPublic = fb.onSnapshot(fb.query(fb.collection(fb.db, "comments"), fb.where("approved", "==", true)),
    (s) => { commentSets.public = mapDocs(s); render(); }, console.error);
  fb.onSnapshot(fb.doc(fb.db, "site", "config"), (s) => { site = s.exists() ? s.data() : {}; render(); }, console.error);
  fb.onAuthStateChanged(fb.auth, onAuth);
}
start();
