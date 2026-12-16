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
    const localCover = './images/' + encodeURIComponent(game.titleId) + '.webp';
    const cover = game.cover || localCover;
    return '<article class="game-card"><div class="game-head"><div class="game-identity"><img class="game-cover" src="'+escapeHtml(cover)+'" alt="'+escapeHtml(game.name)+' cover art" loading="lazy" onerror="if(this.dataset.fallback){this.onerror=null;this.src=this.dataset.fallback}else{this.hidden=true}" data-fallback="'+escapeHtml(localCover)+'"><div class="game-title"><h2>'+escapeHtml(game.name)+'</h2><div class="game-meta"><span class="game-summary">'+cheats.length+' cheats · '+escapeHtml(game.titleId)+' · v'+escapeHtml(game.version || "Unknown")+'</span></div></div></div></div><div class="cheat-list">'+(preview || '<div class="cheat-row"><span>No cheat entries found</span></div>')+extra+'</div><div class="card-actions">'+download+'<a class="button secondary" href="'+escapeHtml(game.file)+'" target="_blank" rel="noopener">View file</a></div></article>';
  }).join("");
}

// Public PS5 title-ID catalogue. If it is unavailable, the library still loads.
const titleDatabaseUrl = "https://raw.githubusercontent.com/1jtp8sobiu/ps5-pkg/master/PS5_TITLE_ID.tsv";
const knownTitleNames = {
  "PPSA10965": "Pacific Drive"
};
let titleNames = {...knownTitleNames};
let titleCovers = {
  // Keep a known fallback so this title still resolves if the external catalogue is unavailable.
  "PPSA10965": "https://image.api.playstation.com/vulcan/ap/rnd/202311/0710/9a4ae9a0fb8d4c549dc109c1be7851ff7b484e7e70af6df3.jpg"
};

async function loadCoverDatabase(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const games = await response.json();
    for (const game of games) {
      if (!game.cover) continue;
      const ids = [game.titleId, ...(Array.isArray(game.allTitleIds) ? game.allTitleIds : [])];
      for (const rawId of ids) {
        const id = String(rawId || "").trim().toUpperCase().replace(/_00$/, "");
        if (/^(PPSA\d{5}|CUSA\d{5})$/.test(id)) {
          // Use the same catalogue to resolve both the game's display name and its cover.
          if (game.name) titleNames[id] ||= game.name;
          if (game.cover) titleCovers[id] ||= game.cover;
        }
      }
    }
  } catch (error) {
    console.warn("Cover database unavailable; using local artwork if present.", error);
  }
}

async function loadArtworkDatabases() {
  await Promise.all([
    loadCoverDatabase("https://raw.githubusercontent.com/sharpemu/sharpemu-site/main/src/data/games.json"),
    loadCoverDatabase("https://raw.githubusercontent.com/sharpemu/sharpemu-site/main/src/data/ps4-games.json")
  ]);
}

function validText(value) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (!text || text === "-" || text.toLowerCase() === "unknown") return "";
  // Cheat files sometimes put the content ID in the name field, occasionally missing the first P.
  if (/^(?:P?PSA|PPSA)\d{5}_00-/i.test(text) || /^(?:PPSA|CUSA)\d{5}(?:_00)?$/i.test(text)) return "";
  return text;
}

function getTitleId(data, filename) {
  const fromData = typeof data.id === "string" ? data.id.trim() : "";
  const fromName = typeof data.name === "string" ? data.name.trim() : "";
  const candidates = [fromData, fromName, filename];
  for (const candidate of candidates) {
    const match = candidate.match(/\b(?:CUSA\d{5}|PPSA\d{5}|PSA\d{5})(?:_00)?\b/i);
    if (match) {
      let id = match[0].replace(/_00$/i, "").toUpperCase();
      if (/^PSA\d{5}$/.test(id)) id = "P" + id;
      return id;
    }
  }
  return "";
}

async function loadTitleDatabase() {
  try {
    const response = await fetch(titleDatabaseUrl);
    if (!response.ok) return;
    const rows = (await response.text()).split(/\r?\n/);
    for (const row of rows.slice(1)) {
      const columns = row.split("\t");
      const id = (columns[1] || "").trim().toUpperCase();
      const name = (columns[3] || "").trim();
      if (/^PPSA\d{5}$/.test(id) && name && name !== "Title Name") {
        titleNames[id] ||= name;
      }
    }
  } catch (error) {
    console.warn("PS5 title-name lookup unavailable; using file metadata.", error);
  }
}

async function loadGame(entry) {
  const response = await fetch(entry.download_url);
  if (!response.ok) throw new Error("Could not read " + entry.name);
  const data = await response.json();
  const mods = Array.isArray(data.mods) ? data.mods : [];
  const file = entry.path.split("/").map(encodeURIComponent).join("/");
  const titleId = getTitleId(data, entry.name);
  const storedName = validText(data.name);
  const name = storedName || titleNames[titleId] || titleId || entry.name.replace(/\.json$/i, "");
  return {
    name,
    titleId,
    version: data.version || "Unknown",
    file: entry.download_url,
    cover: titleCovers[titleId] || "",
    cheats: mods.map(mod => ({
      name: mod.name || "Unnamed cheat",
      patches: Array.isArray(mod.memory) ? mod.memory.length : 0
    }))
  };
}

async function start() {
  try {
    await Promise.all([loadTitleDatabase(), loadArtworkDatabases()]);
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
