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

function formatMarketValue(value) {
  return Number.isFinite(value) && value > 0
    ? `${new Intl.NumberFormat("de-DE").format(value)} €`
    : null;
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

function makeArrowIcon() {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "arrow-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("fill", "none");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M4 12 12 4M5 4h7v7");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  return icon;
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
  link.append(makeArrowIcon());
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
  const facts = [
    ["Alter", player.age ? `${player.age} Jahre` : "–"],
    ["Geburtsdatum", player.dateOfBirth ? formatDate(player.dateOfBirth) : "–"],
    ["Nationalität", player.citizenship?.join(", ") || "–"],
    ["Größe", formatHeight(player.height)],
    ["Fuß", player.foot || "–"],
  ];
  return facts;
}

function makePlayerCard(player, config) {
  const card = makeElement("details", "player-card");
  const summary = document.createElement("summary");
  const avatar = makeElement("div", "player-avatar");
  avatar.setAttribute("aria-hidden", "true");
  addPlayerPhoto(avatar, player, config);

  const description = makeElement("div", "player-summary");
  description.append(makeElement("span", "player-name", player.name));
  description.append(makeElement("span", "player-club", player.club?.name || "Verein offen"));
  description.append(makeElement("span", "player-position", player.position?.main || "Position auf Anfrage"));
  const marketValue = formatMarketValue(player.marketValue);
  if (marketValue) {
    description.append(makeElement("span", "player-market-value", `Marktwert: ${marketValue}`));
  }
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
  inner.append(facts);
  const otherPositions = Array.isArray(player.position?.other)
    ? player.position.other.filter(Boolean)
    : [];
  if (otherPositions.length) {
    const positions = makeElement("p", "player-other-positions");
    positions.append(
      makeElement("strong", "", "Andere Positionen: "),
      document.createTextNode(otherPositions.join(", ")),
    );
    inner.append(positions);
  }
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
  Promise.all([readPlayers(), readConfig()])
    .then(([data, config]) => {
      const players = Array.isArray(data.de) ? [...data.de] : [];
      players.sort((left, right) =>
        (Number(right.marketValue) || 0) - (Number(left.marketValue) || 0)
      );
      const render = () => {
        const query = search.value.trim().toLocaleLowerCase("de");
        const filtered = players.filter((player) =>
          [player.name, player.club?.name, player.position?.main, ...(player.citizenship || [])]
            .filter(Boolean)
            .some((value) => value.toLocaleLowerCase("de").includes(query)),
        );
        list.replaceChildren();
        if (!filtered.length) {
          list.append(makeElement("p", "empty-note", "Keine passenden Spieler gefunden."));
          return;
        }
        filtered.forEach((player) => list.append(makePlayerCard(player, config)));
      };
      search.addEventListener("input", render);
      render();
    })
    .catch((error) => {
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

function makeTransferClubLogo(club) {
  const clubId = String(club?.id ?? "");
  const fallback = () => makeElement("span", "transfer-club-fallback", getInitials(club.name));
  if (!/^\d+$/.test(clubId)) return fallback();

  const logo = makeElement("img", "transfer-club-logo");
  logo.src = `https://tmssl.akamaized.net/images/wappen/medium/${clubId}.png`;
  logo.alt = "";
  logo.loading = "lazy";
  logo.addEventListener("error", () => logo.replaceWith(fallback()), { once: true });
  return logo;
}

function makeTransferCard(player, transfer) {
  const card = makeElement("article", "transfer-card");
  card.append(makeTransferClubLogo(transfer.clubTo));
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
        .slice(0, 6);
      container.replaceChildren();
      if (!transfers.length) {
        container.append(makeElement("p", "empty-note", "Aktuell sind keine neuen Transfers hinterlegt."));
        return;
      }
      transfers.forEach(({ player, transfer }) =>
        container.append(makeTransferCard(player, transfer)),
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
