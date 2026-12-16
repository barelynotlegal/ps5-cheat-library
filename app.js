const cheatsApiUrl = "https://api.github.com/repos/barelynotlegal/ps5-cheat-library/contents/cheats?ref=main";
const gamesEl = document.getElementById("games");
const searchEl = document.getElementById("search");
const countEl = document.getElementById("game-count");
let catalog = [];

function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function compareVersions(a, b) {
  const left = String(a || "Unknown").split(/[.\\-_]/).map(part => Number(part) || 0);
  const right = String(b || "Unknown").split(/[.\\-_]/).map(part => Number(part) || 0);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (right[i] || 0) - (left[i] || 0);
    if (difference) return difference;
  }
  return String(b).localeCompare(String(a));
}

function groupGames(files) {
  const groups = new Map();
  for (const file of files) {
    const key = file.titleId || file.name.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, {
        name: file.name,
        titleId: file.titleId,
        cover: file.cover,
        versions: []
      });
    }
    const game = groups.get(key);
    game.versions.push(file);
    if (!game.cover && file.cover) game.cover = file.cover;
    if ((!game.name || game.name === game.titleId) && file.name) game.name = file.name;
  }
  return [...groups.values()].map(game => {
    game.versions.sort((a, b) => compareVersions(a.version, b.version));
    return game;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function render(list) {
  countEl.textContent = list.length + (list.length === 1 ? " GAME" : " GAMES");
  if (!list.length) {
    gamesEl.innerHTML = '<div class="empty">No games match your search.</div>';
    return;
  }
  window.ps5RenderedGames = list;
  gamesEl.innerHTML = list.map(game => {
    const localCover = './images/' + encodeURIComponent(game.titleId || "") + '.webp';
    const cover = game.cover || localCover;
    const renderVersionPanel = version => {
      const cheats = Array.isArray(version.cheats) ? version.cheats : [];
      const preview = cheats.slice(0,4).map(c =>
        '<div class="cheat-row"><span>'+escapeHtml(c.name)+'</span></div>'
      ).join("");
      const extra = cheats.length > 4 ? '<div class="cheat-row"><span>+'+(cheats.length-4)+' more cheats</span><span></span></div>' : "";
      return '<details class="version-panel"><summary><span>Version '+escapeHtml(version.version || "Unknown")+'</span><span>'+cheats.length+' cheats</span></summary><div class="version-content"><div class="cheat-list">'+(preview || '<div class="cheat-row"><span>No cheat entries found</span></div>')+extra+'</div><div class="card-actions"><a class="button primary" href="'+escapeHtml(version.file)+'" download>Download JSON ↓</a><button class="button secondary zip-download" type="button" data-file="'+escapeHtml(version.file)+'" data-game="'+escapeHtml(game.name)+'" data-version="'+escapeHtml(version.version || "Unknown")+'">Download ZIP ↓</button><a class="button secondary" href="'+escapeHtml(version.file)+'" target="_blank" rel="noopener">View file</a></div></div></details>';
    };
    const versions = game.versions.length === 1
      ? renderVersionPanel(game.versions[0])
      : '<button class="versions-trigger" type="button" data-game-index="'+list.indexOf(game)+'">View '+game.versions.length+' versions <span>＋</span></button>';
    return '<article class="game-card"><div class="game-head"><div class="game-identity"><img class="game-cover" src="'+escapeHtml(cover)+'" alt="'+escapeHtml(game.name)+' cover art" loading="lazy" onerror="if(this.dataset.fallback){this.onerror=null;this.src=this.dataset.fallback}else{this.hidden=true}" data-fallback="'+escapeHtml(localCover)+'"><div class="game-title"><h2>'+escapeHtml(game.name)+'</h2><div class="game-meta"><span class="game-summary">'+escapeHtml(game.titleId || "Title ID unavailable")+'</span></div></div></div></div><div class="version-list">'+versions+'</div></article>';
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
    file: "./" + file,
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
    catalog = groupGames(results.filter(result => result.status === "fulfilled").map(result => result.value));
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


// Multi-version games open their version list in a separate modal window.
gamesEl.addEventListener("click", event => {
  const trigger = event.target.closest(".versions-trigger");
  if (!trigger) return;
  const game = (window.ps5RenderedGames || [])[Number(trigger.dataset.gameIndex)];
  if (!game) return;
  const dialog = document.createElement("dialog");
  dialog.className = "versions-dialog";
  const panels = game.versions.map(version => {
    const cheats = Array.isArray(version.cheats) ? version.cheats : [];
    const preview = cheats.slice(0,4).map(c =>
      '<div class="cheat-row"><span>'+escapeHtml(c.name)+'</span></div>'
    ).join("");
    const extra = cheats.length > 4 ? '<div class="cheat-row"><span>+'+(cheats.length-4)+' more cheats</span><span></span></div>' : "";
    return '<details class="version-panel"><summary><span>Version '+escapeHtml(version.version || "Unknown")+'</span><span>'+cheats.length+' cheats</span></summary><div class="version-content"><div class="cheat-list">'+(preview || '<div class="cheat-row"><span>No cheat entries found</span></div>')+extra+'</div><div class="card-actions"><a class="button primary" href="'+escapeHtml(version.file)+'" download>Download JSON ↓</a><button class="button secondary zip-download" type="button" data-file="'+escapeHtml(version.file)+'" data-game="'+escapeHtml(game.name)+'" data-version="'+escapeHtml(version.version || "Unknown")+'">Download ZIP ↓</button><a class="button secondary" href="'+escapeHtml(version.file)+'" target="_blank" rel="noopener">View file</a></div></div></details>';
  }).join("");
  dialog.innerHTML = '<div class="dialog-head"><div><h2>'+escapeHtml(game.name)+'</h2><p>'+escapeHtml(game.titleId || "")+' · '+game.versions.length+' versions · '+game.versions.reduce((sum,v)=>sum+(v.cheats||[]).length,0)+' cheats</p></div><button class="dialog-close" type="button" aria-label="Close">×</button></div><div class="dialog-versions">'+panels+'</div>';
  document.body.appendChild(dialog);
  dialog.showModal();
  dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove(), {once:true});
});

document.addEventListener("click", async event => {
  const button = event.target.closest(".zip-download");
  if (!button) return;

  // The PS5 browser may block a download triggered after asynchronous ZIP
  // generation. Prepare on the first tap, then start it on a second real tap.
  if (button._zipBlob) {
    const url = URL.createObjectURL(button._zipBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = button._zipFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    button.textContent = "Download started";
    return;
  }

  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "Preparing ZIP...";
  try {
    if (!window.JSZip) throw new Error("ZIP library did not load. Refresh and try again.");
    const response = await fetch(button.dataset.file);
    if (!response.ok) throw new Error("Could not retrieve the cheat JSON file.");
    const content = await response.blob();
    const zip = new JSZip();
    const filename = button.dataset.file.split("/").pop();
    zip.file(filename, content);
    button._zipBlob = await zip.generateAsync({type:"blob"});
    const safeGame = (button.dataset.game || "PS5-Cheats").replace(/[^a-z0-9_-]+/gi,"_");
    const safeVersion = (button.dataset.version || "Unknown").replace(/[^a-z0-9._-]+/g,"_");
    button._zipFilename = safeGame + "_" + safeVersion + ".zip";
    button.textContent = "Tap to download ZIP";
  } catch (error) {
    alert("ZIP download failed: " + error.message);
    button.textContent = originalText;
  } finally {
    button.disabled = false;
  }
});

searchEl.addEventListener("input", () => {
  const q = searchEl.value.trim().toLowerCase();
  render(catalog.map(g => ({...g, versions: g.versions.filter(v => [v.version,...(v.cheats||[]).map(c=>c.name)].join(" ").toLowerCase().includes(q) || [g.name,g.titleId].join(" ").toLowerCase().includes(q))})).filter(g => g.versions.length));
});
document.addEventListener("keydown", e => {
  if (e.key === "/" && !["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) {
    e.preventDefault(); searchEl.focus();
  }
});
start();
