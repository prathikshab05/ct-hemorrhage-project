import "./styles/base.css";
import "./styles/home.css";
import "./styles/anatomy.css";
import { anatomy } from "./pages/anatomy.js";
import { home } from "./pages/home.js";
import { methodology } from "./pages/methodology.js";
import { results } from "./pages/results.js";
import { upload } from "./pages/upload.js";
import { viewer } from "./pages/viewer.js";
import { state } from "./state.js";

const pages = {
  "/": { label: "Home", title: "CT Slice Lab", render: home },
  "/upload": { label: "Upload", title: "Upload a scan", render: upload },
  "/viewer": { label: "Scan Viewer", title: "Scan viewer", render: viewer, needsScan: true },
  "/results": { label: "Model Results", title: "Model results", render: results, needsScan: true },
  "/anatomy": { label: "Anatomy", title: "Interactive anatomy", render: anatomy },
  "/methodology": { label: "Methodology", title: "Methodology", render: methodology },
};
const moved = { "/workspace": "/upload", "/analysis": "/viewer" };
const root = document.querySelector("#page");
const nav = document.querySelector(".site-nav");

function show({ focus = true } = {}) {
  let path = location.pathname.replace(/\/+$/, "") || "/";
  path = moved[path] ?? path;
  if (!pages[path]) path = "/";
  if (pages[path].needsScan && !state.scan) path = "/upload";
  if (path !== location.pathname) history.replaceState(null, "", path + location.hash);

  const page = pages[path];
  document.title = path === "/" ? page.title : `${page.title} · CT Slice Lab`;
  document.body.dataset.page = path.slice(1) || "home";
  drawNav();
  // A fresh element per visit, so late results from the previous page have nowhere to draw.
  const view = document.createElement("div");
  view.className = "view";
  root.replaceChildren(view);
  page.render(view, go);
  if (focus) {
    window.scrollTo(0, 0);
    root.focus({ preventScroll: true });
  }
  if (location.hash) view.querySelector(`#${CSS.escape(location.hash.slice(1))}`)?.scrollIntoView();
}

function drawNav() {
  const current = `/${document.body.dataset.page.replace("home", "")}`;
  nav.innerHTML = Object.entries(pages)
    .filter(([, page]) => !page.needsScan || state.scan)
    .map(([path, page]) => `<a href="${path}"${path === current ? ' aria-current="page"' : ""}>${page.label}</a>`)
    .join("");
}

export function go(path) {
  history.pushState(null, "", path);
  show();
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || link.target || (url.pathname === location.pathname && url.hash)) return;
  event.preventDefault();
  go(url.pathname);
});
window.addEventListener("popstate", () => show());
// A dropped file outside a drop zone would otherwise replace the page.
for (const type of ["dragover", "drop"]) window.addEventListener(type, (event) => event.preventDefault());

show({ focus: false });
