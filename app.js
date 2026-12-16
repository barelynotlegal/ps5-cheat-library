const catalogUrl = "data/games.json";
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
      '<div class="cheat-row"><span>'+escapeHtml(c.name)+'</span><span>'+escapeHtml(c.patches ?? "")+' patches</span></div>'
    ).join("");
    const extra = cheats.length > 4 ? '<div class="cheat-row"><span>+'+(cheats.length-4)+' more cheats</span><span></span></div>' : "";
    const download = game.file ? '<a class="button primary" href="'+escapeHtml(game.file)+'" download>Download JSON ↓</a>' : "";
    return '<article class="game-card"><div class="game-head"><div><h2>'+escapeHtml(game.name)+'</h2><div class="game-meta"><span class="pill">'+escapeHtml(game.titleId)+'</span><span class="pill">v'+escapeHtml(game.version || "Unknown")+'</span></div></div><span class="cheat-count">'+cheats.length+' CHEATS</span></div><div class="cheat-list">'+(preview || '<div class="cheat-row"><span>Cheat details load from the JSON file</span></div>')+extra+'</div><div class="card-actions">'+download+'<a class="button secondary" href="'+escapeHtml(game.file || "#")+'" target="_blank" rel="noopener">View file</a></div></article>';
  }).join("");
}
async function start() {
  try {
    const response = await fetch(catalogUrl);
    if (!response.ok) throw new Error("Could not load data/games.json ("+response.status+").");
    catalog = await response.json();
    render(catalog);
  } catch (error) {
    countEl.textContent = "LIBRARY ERROR";
    gamesEl.innerHTML = '<div class="error">'+escapeHtml(error.message)+' Check that the catalog file exists.</div>';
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