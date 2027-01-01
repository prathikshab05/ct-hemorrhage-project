import "@fontsource-variable/schibsted-grotesk";
import "./styles/base.css";
import "./styles/home.css";
import "./styles/anatomy.css";
import "./styles/pages.css";
import "./styles/scan.css";
import { anatomy } from "./pages/anatomy.js";
import { home } from "./pages/home.js";
import { methodology } from "./pages/methodology.js";
import { results } from "./pages/results.js";
import { upload } from "./pages/upload.js";
import { viewer } from "./pages/viewer.js";
import { openScan, state, warmUp } from "./state.js";
import { button, escape } from "./ui.js";

const pages = {
  "/": { label: "Home", title: "CT Slice Lab", render: home },
  "/upload": { label: "Open a scan", title: "Open a scan", render: upload },
  "/viewer": { label: "Viewer", title: "Scan viewer", render: viewer, needsScan: true },
  "/results": { label: "Results", title: "Model results", render: results, needsScan: true },
  "/anatomy": { label: "Anatomy", title: "Explore the brain", render: anatomy },
  "/methodology": { label: "How it works", title: "How the model works", render: methodology },
};
const moved = { "/workspace": "/upload", "/analysis": "/viewer" };
const root = document.querySelector("#page");
const header = document.querySelector(".top");
const toast = document.querySelector(".toast");
const hint = document.querySelector(".drop-hint");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

function resolvePath() {
  let path = location.pathname.replace(/\/+$/, "") || "/";
  path = moved[path] ?? path;
  if (!pages[path]) path = "/";
  if (pages[path].needsScan && !state.scan) path = "/upload";
  if (path !== location.pathname) history.replaceState(null, "", path + location.hash);
  return path;
}

function draw(path, focus) {
  const page = pages[path];
  document.title = path === "/" ? page.title : `${page.title} · CT Slice Lab`;
  document.body.dataset.page = path.slice(1) || "home";
  document.body.classList.toggle("dark", Boolean(page.needsScan));
  drawHeader(path);
  // A fresh element per visit, so late results from the previous page have nowhere to draw.
  const view = document.createElement("div");
  view.className = "view";
  root.replaceChildren(view);
  page.render(view);
  if (focus) {
    window.scrollTo({ top: 0, behavior: "instant" });
    root.focus({ preventScroll: true });
  }
  if (location.hash) view.querySelector(`#${CSS.escape(location.hash.slice(1))}`)?.scrollIntoView();
}

function drawHeader(path) {
  const link = (to) => `<a href="${to}"${to === path ? ' aria-current="page"' : ""}>${pages[to].label}</a>`;
  const onScan = pages[path].needsScan;
  const shown = onScan ? ["/viewer", "/results", "/anatomy", "/methodology"]
    : ["/upload", ...(state.scan ? ["/viewer", "/results"] : []), "/anatomy", "/methodology"];
  header.innerHTML = `
    <a class="logo" href="/">CT Slice Lab</a>
    ${onScan ? `<span class="file" title="${escape(state.scan.name)}">${escape(state.scan.name)}</span>` : ""}
    <nav aria-label="Main">${shown.map(link).join("")}${onScan ? button("Open another scan", "plain") : ""}</nav>`;
}

// Pages cross-fade where the browser supports it.
function show({ focus = true, animate = true } = {}) {
  const path = resolvePath();
  if (animate && document.startViewTransition && !calm.matches) {
    const { ready, finished } = document.startViewTransition(() => draw(path, focus));
    ready.catch(() => {});
    finished.catch(() => {});
  } else {
    draw(path, focus);
  }
}

function go(path) {
  notify(null);
  history.pushState(null, "", path);
  show();
}

let toastTimer;
function notify(text, { error = false } = {}) {
  clearTimeout(toastTimer);
  toast.hidden = !text;
  toast.textContent = text ?? "";
  toast.classList.toggle("error", error);
  if (error) toastTimer = setTimeout(() => { toast.hidden = true; }, 9000);
}

let opening = false;
async function openFile(file) {
  if (!file || opening) return;
  opening = true;
  warmUp();
  notify(`Opening ${file.name}…`);
  try {
    await openScan(file);
    go("/viewer");
  } catch (error) {
    notify(`Unable to open the scan. ${error.message}`, { error: true });
  } finally {
    opening = false;
  }
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || link.target || (url.pathname === location.pathname && url.hash)) return;
  event.preventDefault();
  if (url.pathname !== location.pathname) go(url.pathname);
});
window.addEventListener("popstate", () => show());

document.addEventListener("change", async (event) => {
  if (!event.target.matches(".open-file")) return;
  const [file] = event.target.files;
  event.target.value = "";
  openFile(file);
});
// Fetch the model as soon as someone reaches for an open button.
for (const type of ["pointerover", "focusin"]) {
  document.addEventListener(type, (event) => { if (event.target.closest?.("[data-warm]")) warmUp(); });
}

// A scan can be dropped anywhere on any page. Mask inputs keep their own drops.
const isFileDrag = (event) => event.dataTransfer?.types.includes("Files") && !event.target.closest?.(".mask-file");
window.addEventListener("dragover", (event) => {
  if (!isFileDrag(event)) {
    hint.hidden = true;
    return;
  }
  event.preventDefault();
  hint.hidden = false;
});
window.addEventListener("dragleave", (event) => { if (!event.relatedTarget) hint.hidden = true; });
window.addEventListener("drop", (event) => {
  hint.hidden = true;
  if (!isFileDrag(event)) return;
  event.preventDefault();
  openFile(event.dataTransfer.files[0]);
});

show({ focus: false, animate: false });
