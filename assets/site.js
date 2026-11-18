const IMAGE_ROOT = "./assets/player-photos/";

function setupNavigation() {
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.querySelector(".mobile-menu");
  const close = document.querySelector(".menu-close");
  if (!toggle || !menu || !close) return;

  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
    menu.hidden = !open;
    document.body.classList.toggle("menu-open", open);
    if (open) close.focus();
    else toggle.focus();
  };

  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  close.addEventListener("click", () => setOpen(false));
  menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusable = [...menu.querySelectorAll("a, button")];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") setOpen(false);
  });
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.valueOf())
    ? ""
    : new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function formatHeight(value) {
  return Number.isFinite(value) ? `${value} cm` : "–";
}

function getInitials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function approvedPhotoPath(playerId, config) {
  const path = config?.approvedPlayerImages?.[playerId];
  return typeof path === "string" && path.startsWith(IMAGE_ROOT) && !path.includes("..") ? path : "";
}

function playerPhotoUrl(player, config) {
  const localPath = approvedPhotoPath(player.id, config);
  if (localPath) return localPath;

  try {
    const url = new URL(player.imageUrl);
    return url.protocol === "https:" && url.hostname === "img.a.transfermarkt.technology"
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function addPlayerPhoto(avatar, player, config) {
  const src = playerPhotoUrl(player, config);
  if (!src) {
    avatar.append(makeElement("span", "", getInitials(player.name)));
    return;
  }

  const image = document.createElement("img");
  image.src = src;
  image.alt = "";
  image.loading = "lazy";
  image.addEventListener(
    "error",
    () => avatar.replaceChildren(makeElement("span", "", getInitials(player.name))),
    { once: true },
  );
  avatar.append(image);
}

function makeProfileLink(player) {
  const link = makeElement("a", "text-link", "Transfermarkt");
  link.href = player.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.append(document.createTextNode(" ↗"));
  return link;
}

function makeContactAction(player, config) {
  if (!config?.contactEmail) {
    const unavailable = makeElement("span", "button button-disabled", "Videomaterial anfragen");
    unavailable.setAttribute("aria-disabled", "true");
    return unavailable;
  }

  const link = makeElement("a", "button button-dark", "Videomaterial anfragen");
  const subject = encodeURIComponent(`Videomaterial ${player.name}`);
  link.href = `mailto:${config.contactEmail}?subject=${subject}`;
  return link;
}

function playerFacts(player) {
  const birthYear = player.dateOfBirth ? player.dateOfBirth.slice(0, 4) : null;
  const facts = [
    ["Alter", player.age ? `${player.age} Jahre` : "–"],
    ["Geburtsjahr", birthYear || "–"],
    ["Nationalität", player.citizenship?.join(", ") || "–"],
    ["Größe", formatHeight(player.height)],
    ["Fuß", player.foot || "–"],
  ];
  return facts;
}

function makePlayerCard(player, index, config) {
  const card = makeElement("details", "player-card");
  const summary = document.createElement("summary");
  const avatar = makeElement("div", "player-avatar");
  avatar.setAttribute("aria-hidden", "true");
  addPlayerPhoto(avatar, player, config);

  const description = makeElement("div", "player-summary");
  description.append(makeElement("span", "player-index", `mlo · ${String(index + 1).padStart(2, "0")}`));
  description.append(makeElement("span", "player-name", player.name));
  description.append(makeElement("span", "player-club", player.club?.name || "Verein offen"));
  description.append(makeElement("span", "player-position", player.position?.main || "Position auf Anfrage"));
  summary.append(avatar, description);
  card.append(summary);

  const details = makeElement("div", "player-details");
  const inner = makeElement("div", "player-details-inner");
  const facts = makeElement("dl", "player-facts");
  playerFacts(player).forEach(([label, value]) => {
    const group = document.createElement("div");
    group.append(makeElement("dt", "", label), makeElement("dd", "", value));
    facts.append(group);
  });
  const playingStyle = config?.playerPlayingStyles?.[player.id];
  const hasPlayingStyle = typeof playingStyle === "string" && playingStyle.trim();
  inner.append(facts);
  const style = makeElement("p", "player-playing-style");
  style.append(
    makeElement("strong", "", "Spielstil / Stärken: "),
    document.createTextNode(
      hasPlayingStyle ? playingStyle.trim() : "Noch nicht hinterlegt.",
    ),
  );
  if (!hasPlayingStyle) style.classList.add("player-playing-style-empty");
  inner.append(style);
  const actions = makeElement("div", "player-actions");
  actions.append(makeContactAction(player, config), makeProfileLink(player));
  inner.append(actions);
  details.append(inner);
  card.append(details);
  return card;
}

function readConfig() {
  return fetch("./data/site-config.json").then((response) => {
    if (!response.ok) throw new Error("Die Seiteneinstellungen konnten nicht geladen werden.");
    return response.json();
  });
}

function readPlayers() {
  return fetch("./data/players.json").then((response) => {
    if (!response.ok) throw new Error(`Spielerdaten konnten nicht geladen werden (${response.status}).`);
    return response.json();
  });
}

function showPlayersError(container, error) {
  container.replaceChildren(makeElement("p", "empty-note", error.message || "Spielerdaten konnten nicht geladen werden."));
}

function renderPlayerPage() {
  const list = document.querySelector("#player-list");
  if (!list) return;
  const search = document.querySelector("#player-search");
  const count = document.querySelector("#player-count");
  Promise.all([readPlayers(), readConfig()])
    .then(([data, config]) => {
      const players = Array.isArray(data.de) ? [...data.de] : [];
      for (let index = players.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [players[index], players[randomIndex]] = [players[randomIndex], players[index]];
      }
      const render = () => {
        const query = search.value.trim().toLocaleLowerCase("de");
        const filtered = players.filter((player) =>
          [player.name, player.club?.name, player.position?.main, ...(player.citizenship || [])]
            .filter(Boolean)
            .some((value) => value.toLocaleLowerCase("de").includes(query)),
        );
        count.textContent = `${filtered.length} ${filtered.length === 1 ? "Spieler" : "Spieler"} im Kader`;
        list.replaceChildren();
        if (!filtered.length) {
          list.append(makeElement("p", "empty-note", "Keine passenden Spieler gefunden."));
          return;
        }
        filtered.forEach((player, index) => list.append(makePlayerCard(player, index, config)));
      };
      search.addEventListener("input", render);
      render();
    })
    .catch((error) => {
      count.textContent = "";
      showPlayersError(list, error);
    });
}

function latestRecentTransfer(player) {
  const transfers = player.transferHistory?.transfers;
  if (!Array.isArray(transfers)) return null;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  return transfers.find((transfer) => {
    if (transfer.upcoming || !transfer.date || !transfer.clubFrom?.name || !transfer.clubTo?.name) return false;
    const date = new Date(`${transfer.date}T00:00:00`);
    return !Number.isNaN(date.valueOf()) && date >= cutoff;
  }) || null;
}

function makeTransferCard(player, transfer, index) {
  const card = makeElement("article", "transfer-card");
  card.append(makeElement("span", "transfer-number", String(index + 1).padStart(2, "0")));
  const info = document.createElement("div");
  info.append(
    makeElement("h3", "", player.name),
    makeElement("p", "", `${transfer.clubFrom.name} → ${transfer.clubTo.name}`),
  );
  card.append(info, makeElement("time", "transfer-date", formatDate(transfer.date)));
  return card;
}

function renderRecentTransfers() {
  const container = document.querySelector("#home-transfers");
  if (!container) return;
  readPlayers()
    .then((data) => {
      const players = Array.isArray(data.de) ? data.de : [];
      const transfers = players
        .map((player) => ({ player, transfer: latestRecentTransfer(player) }))
        .filter((entry) => entry.transfer)
        .sort((left, right) => right.transfer.date.localeCompare(left.transfer.date))
        .slice(0, 4);
      container.replaceChildren();
      if (!transfers.length) {
        container.append(makeElement("p", "empty-note", "Aktuell sind keine neuen Transfers hinterlegt."));
        return;
      }
      transfers.forEach(({ player, transfer }, index) =>
        container.append(makeTransferCard(player, transfer, index)),
      );
    })
    .catch((error) => showPlayersError(container, error));
}

function init() {
  setupNavigation();
  document.querySelectorAll("[data-current-year]").forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });
  renderPlayerPage();
  renderRecentTransfers();
}

init();
