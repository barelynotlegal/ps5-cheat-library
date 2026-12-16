const cheatsApiUrl = "https://api.github.com/repos/barelynotlegal/ps5-cheat-library/contents/cheats?ref=main";
const gamesEl = document.getElementById("games");
const searchEl = document.getElementById("search");
const countEl = document.getElementById("game-count");
let catalog = [];

function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function render(list) {
  countEl.textContent = list.length + (list.length === 1 ? " GAME" : " GAMES");
  if (!list.length) {
    gamesEl.innerHTML = '<div class="empty">No games match your search.</div>';
    return;
  }
  gamesEl.innerHTML = list.map(game => {
    const cheats = Array.isArray(game.cheats) ? game.cheats : [];
    const preview = cheats.slice(0,4).map(c =>
      '<div class="cheat-row"><span>'+escapeHtml(c.name)+'</span><span>'+escapeHtml(c.patches)+' patches</span></div>'
    ).join("");
    const extra = cheats.length > 4 ? '<div class="cheat-row"><span>+'+(cheats.length-4)+' more cheats</span><span></span></div>' : "";
    const download = '<a class="button primary" href="'+escapeHtml(game.file)+'" download>Download JSON ↓</a>';
    const cover = './images/' + encodeURIComponent(game.titleId) + '.webp';
    return '<article class="game-card"><div class="game-head"><div class="game-identity"><img class="game-cover" src="'+escapeHtml(cover)+'" alt="'+escapeHtml(game.name)+' cover art" loading="lazy" onerror="this.hidden=true"><div class="game-title"><h2>'+escapeHtml(game.name)+'</h2><div class="game-meta"><span class="pill">'+escapeHtml(game.titleId)+'</span><span class="pill">v'+escapeHtml(game.version || "Unknown")+'</span></div></div></div><span class="cheat-count">'+cheats.length+' CHEATS</span></div><div class="cheat-list">'+(preview || '<div class="cheat-row"><span>No cheat entries found</span></div>')+extra+'</div><div class="card-actions">'+download+'<a class="button secondary" href="'+escapeHtml(game.file)+'" target="_blank" rel="noopener">View file</a></div></article>';
  }).join("");
}

async function loadGame(entry) {
  const response = await fetch(entry.download_url);
  if (!response.ok) throw new Error("Could not read " + entry.name);
  const data = await response.json();
  const mods = Array.isArray(data.mods) ? data.mods : [];
  const file = entry.path.split("/").map(encodeURIComponent).join("/");
  return {
    name: data.name || entry.name.replace(/\\.json$/i, ""),
    titleId: data.id || "",
    version: data.version || "Unknown",
    file: "./" + file,
    cheats: mods.map(mod => ({
      name: mod.name || "Unnamed cheat",
      patches: Array.isArray(mod.memory) ? mod.memory.length : 0
    }))
  };
}

async function start() {
  try {
    const response = await fetch(cheatsApiUrl, {headers: {"Accept": "application/vnd.github+json"}});
    if (!response.ok) throw new Error("GitHub couldn't list the cheats folder ("+response.status+").");
    const files = await response.json();
    const jsonFiles = files.filter(file => file.type === "file" && file.name.toLowerCase().endsWith(".json"));
    const results = await Promise.allSettled(jsonFiles.map(loadGame));
    catalog = results.filter(result => result.status === "fulfilled").map(result => result.value);
    const failed = results.length - catalog.length;
    catalog.sort((a,b) => a.name.localeCompare(b.name) || a.titleId.localeCompare(b.titleId));
    render(catalog);
    if (failed) countEl.textContent += " · " + failed + " FILE(S) COULD NOT BE READ";
    if (!jsonFiles.length) gamesEl.innerHTML = '<div class="empty">No JSON cheat files found in the cheats folder yet.</div>';
  } catch (error) {
    countEl.textContent = "LIBRARY ERROR";
    gamesEl.innerHTML = '<div class="error">'+escapeHtml(error.message)+' Check that the cheats folder is public and contains JSON files.</div>';
  }
}

searchEl.addEventListener("input", () => {
  const q = searchEl.value.trim().toLowerCase();
  render(catalog.filter(g => [g.name,g.titleId,g.version,...(g.cheats||[]).map(c=>c.name)].join(" ").toLowerCase().includes(q)));
});
document.addEventListener("keydown", e => {
  if (e.key === "/" && !["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) {
    e.preventDefault(); searchEl.focus();
  }
});
start();
