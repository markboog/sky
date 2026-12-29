// Makes every major section with an <h2> collapsible, saving each section's state locally.
let foldedSections = {};
try { foldedSections = JSON.parse(localStorage.getItem("folded") || "{}") || {}; } catch { foldedSections = {}; }

function saveFolded() {
  try { localStorage.setItem("folded", JSON.stringify(foldedSections)); } catch {}
}

/** Stable storage key that ignores dynamic pills/numbers inside headings (like Market % changes). */
function sectionKey(id, tab, headingText) {
  if (id) return id;
  const clean = String(headingText || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return (tab || "sec") + ":" + clean;
}

function headingLabel(h2) {
  for (const n of h2.childNodes) {
    if (n.nodeType === 3 && n.textContent.trim()) return n.textContent.trim();
  }
  return h2.textContent.trim();
}

function setSectionFolded(sec, key, folded) {
  sec.classList.toggle("folded", folded);
  const h2 = sec.querySelector(":scope > h2");
  if (h2) h2.setAttribute("aria-expanded", String(!folded));
  if (folded) foldedSections[key] = 1;
  else delete foldedSections[key];
  if (!folded && sec.id === "solar" && typeof drawSolar === "function") {
    requestAnimationFrame(drawSolar);
  }
}

function makeFoldable(sec) {
  if (sec.dataset.foldKey || sec.id === "manage" || sec.classList.contains("hero")) return;
  if (sec.closest("dialog") || sec.closest("#reading")) return;
  const h2 = sec.querySelector(":scope > h2");
  if (!h2) return;
  const tab = sec.dataset.tab || sec.closest("[data-tab]")?.dataset.tab || "";
  const key = sectionKey(sec.id, tab, headingLabel(h2));
  sec.dataset.foldKey = key;
  sec.classList.add("foldable");
  h2.setAttribute("role", "button");
  h2.tabIndex = 0;
  const toggle = e => {
    if (e.target.closest("a, input, select, button")) return;
    setSectionFolded(sec, key, !sec.classList.contains("folded"));
    saveFolded();
    updateFoldBar();
  };
  h2.onclick = toggle;
  h2.onkeydown = e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(e);
    }
  };
  setSectionFolded(sec, key, !!foldedSections[key]);
}

function applyCollapsible(root = document) {
  for (const sec of root.querySelectorAll("main section")) makeFoldable(sec);
  updateFoldBar();
}

function activeTabName() {
  return document.querySelector("#tabs [aria-current]")?.dataset.show || "today";
}

function tabFoldables(tab) {
  return [...document.querySelectorAll("section.foldable")].filter(sec => {
    const owner = sec.dataset.tab || sec.closest("[data-tab]")?.dataset.tab;
    return owner === tab && !sec.hidden;
  });
}

function updateFoldBar() {
  const bar = el("fold-bar");
  if (!bar) return;
  const tab = activeTabName();
  const list = tabFoldables(tab);
  if (list.length < 2) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const allFolded = list.every(sec => sec.classList.contains("folded"));
  const btn = bar.querySelector("button");
  if (btn) btn.textContent = allFolded ? "Expand all sections" : "Collapse all sections";
}

function initFoldBar() {
  const bar = el("fold-bar");
  if (!bar) return;
  const btn = bar.querySelector("button");
  if (!btn) return;
  btn.onclick = () => {
    const list = tabFoldables(activeTabName());
    const nextFold = !list.every(sec => sec.classList.contains("folded"));
    for (const sec of list) setSectionFolded(sec, sec.dataset.foldKey, nextFold);
    saveFolded();
    updateFoldBar();
  };
}
