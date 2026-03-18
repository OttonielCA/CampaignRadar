// ── Types ────────────────────────────────────────────────────────────────────

interface Campaign {
  id: string;
  title: string | null;
  brand: string | null;
  category: string | null;
  sub_niche: string | null;
  social_platforms: string[] | null;
  price_per_1k_views: number | null;
  total_budget: number | null;
  budget_spent: number | null;
  progress_pct: number | null;
  description: string | null;
  resource_links: string[] | null;
  thumbnail_url: string | null;
  internal_status: string | null;
  assigned_account_id: string | null;
  scraped_at: string | null;
}

interface AnalyticsItem {
  category: string;
  campaign_count: number;
  total_budget: number;
}

interface Account {
  id: string;
  niche_name: string;
  platform: string;
}

interface FilterState {
  search: string;
  categories: Set<string>;
  statuses: Set<string>;
  platforms: Set<string>;
  priceMin: number;
  priceMax: number;
  budgetMin: number;
  budgetMax: number;
  accountId: string;
}

// ── State ─────────────────────────────────────────────────────────────────────

let accounts: Account[] = [];
let allCampaigns: Campaign[] = [];
let lastScrapeTime: Date | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
const POLL_INTERVAL_MS = 60_000;
let scrapeTimer: ReturnType<typeof setInterval> | null = null;
const FULL_SCRAPE_INTERVAL_MS = 15 * 60_000; // 15 minutes
let isScraping = false;
const filters: FilterState = {
  search: "",
  categories: new Set(),
  statuses: new Set(),
  platforms: new Set(),
  priceMin: 0,
  priceMax: Infinity,
  budgetMin: 0,
  budgetMax: Infinity,
  accountId: "",
};

// ── DOM refs ──────────────────────────────────────────────────────────────────

const btnScrape = document.getElementById("btn-scrape") as HTMLButtonElement;
const scrapeLog = document.getElementById("scrape-log") as HTMLDivElement;
const analyticsCards = document.getElementById("analytics-cards") as HTMLDivElement;
const tableStatus = document.getElementById("table-status") as HTMLDivElement;
const campaignsTable = document.getElementById("campaigns-table") as HTMLTableElement;
const tbody = document.getElementById("campaigns-tbody") as HTMLTableSectionElement;
const statusText = document.getElementById("status-text") as HTMLSpanElement;
const inputNiche = document.getElementById("input-niche") as HTMLInputElement;
const selectPlatform = document.getElementById("select-platform") as HTMLSelectElement;
const btnAddAccount = document.getElementById("btn-add-account") as HTMLButtonElement;
const accountMsg = document.getElementById("account-msg") as HTMLSpanElement;
const headerClock = document.getElementById("header-clock") as HTMLSpanElement;
const lastSync = document.getElementById("last-sync") as HTMLSpanElement;
const footerClock = document.getElementById("footer-clock") as HTMLSpanElement;
const toastContainer = document.getElementById("toast-container") as HTMLDivElement;

// Filter DOM refs
const searchInput = document.getElementById("filter-search") as HTMLInputElement;
const btnToggleFilters = document.getElementById("btn-toggle-filters") as HTMLButtonElement;
const btnClearFilters = document.getElementById("btn-clear-filters") as HTMLButtonElement;
const filterPanel = document.getElementById("filter-panel") as HTMLDivElement;
const filterChevron = document.getElementById("filter-chevron") as HTMLSpanElement;
const filterCount = document.getElementById("filter-count") as HTMLSpanElement;
const filterCategories = document.getElementById("filter-categories") as HTMLDivElement;
const filterStatuses = document.getElementById("filter-statuses") as HTMLDivElement;
const filterPlatforms = document.getElementById("filter-platforms") as HTMLDivElement;
const filterPriceMin = document.getElementById("filter-price-min") as HTMLInputElement;
const filterPriceMax = document.getElementById("filter-price-max") as HTMLInputElement;
const priceRangeLabel = document.getElementById("price-range-label") as HTMLSpanElement;
const filterBudgetMin = document.getElementById("filter-budget-min") as HTMLInputElement;
const filterBudgetMax = document.getElementById("filter-budget-max") as HTMLInputElement;
const budgetRangeLabel = document.getElementById("budget-range-label") as HTMLSpanElement;
const filterAccount = document.getElementById("filter-account") as HTMLSelectElement;

// ── Theme toggle ─────────────────────────────────────────────────────────────

const btnTheme = document.getElementById("btn-theme") as HTMLButtonElement;
const themeIcon = document.getElementById("theme-icon") as HTMLSpanElement;

function applyTheme(dark: boolean): void {
  document.body.classList.toggle("light-mode", !dark);
  themeIcon.textContent = dark ? "☀" : "☾";
  localStorage.setItem("theme", dark ? "dark" : "light");
}

// Init from stored preference
applyTheme(localStorage.getItem("theme") !== "light");

btnTheme.addEventListener("click", () => {
  applyTheme(document.body.classList.contains("light-mode"));
});

// ── Toast system ─────────────────────────────────────────────────────────────

function showToast(message: string, type: "success" | "error" | "info" = "info"): void {
  const colors: Record<string, string> = {
    success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    error: "border-red-500/40 bg-red-500/10 text-red-400",
    info: "border-sky-500/40 bg-sky-500/10 text-sky-400",
  };
  const el = document.createElement("div");
  el.className = `px-4 py-2 rounded border text-xs font-mono toast-enter ${colors[type]}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.remove("toast-enter");
    el.classList.add("toast-exit");
    el.addEventListener("animationend", () => el.remove());
  }, 3000);
}

// ── Clock ────────────────────────────────────────────────────────────────────

function updateClock(): void {
  const now = new Date().toLocaleTimeString("en-US", { hour12: false });
  headerClock.textContent = now;
  footerClock.textContent = now;
}
updateClock();
setInterval(updateClock, 1000);

// ── Fetch helpers ─────────────────────────────────────────────────────────────

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

// ── Analytics ─────────────────────────────────────────────────────────────────

async function fetchAnalytics(): Promise<void> {
  try {
    const data = await apiFetch<AnalyticsItem[]>("/api/analytics");
    renderAnalytics(data);
  } catch (e) {
    analyticsCards.innerHTML = `<span class="text-red-400 col-span-5">Analytics error: ${e}</span>`;
  }
}

function renderAnalytics(items: AnalyticsItem[]): void {
  analyticsCards.innerHTML = items.map((item, i) => {
    const budget = formatCurrency(item.total_budget);
    return `
      <div class="animate-fade-up rounded bg-terminal-surface border border-terminal-border p-4 hover:border-terminal-accent/30 transition-colors"
           style="animation-delay: ${i * 80}ms">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-terminal-amber mb-1.5">${escHtml(item.category)}</div>
        <div class="font-mono text-xl font-bold text-terminal-accent tabular-nums">${budget}</div>
        <div class="text-[11px] text-terminal-muted mt-1">${item.campaign_count} campaign${item.campaign_count !== 1 ? "s" : ""}</div>
      </div>`;
  }).join("");
}

// ── Accounts ──────────────────────────────────────────────────────────────────

async function fetchAccounts(): Promise<void> {
  try {
    accounts = await apiFetch<Account[]>("/api/accounts");
    refreshAccountDropdowns();
  } catch (e) {
    console.error("Failed to load accounts:", e);
  }
}

function refreshAccountDropdowns(): void {
  const selects = document.querySelectorAll<HTMLSelectElement>(".account-select");
  selects.forEach(sel => {
    const current = sel.value;
    const options = buildAccountOptions(current);
    sel.innerHTML = options;
  });
}

function buildAccountOptions(selectedId: string | null): string {
  const none = `<option value="">— none —</option>`;
  const opts = accounts.map(a =>
    `<option value="${escAttr(a.id)}" ${a.id === selectedId ? "selected" : ""}>${escHtml(a.niche_name)} (${escHtml(a.platform)})</option>`
  ).join("");
  return none + opts;
}

async function addAccount(): Promise<void> {
  const niche = inputNiche.value.trim();
  const platform = selectPlatform.value;
  if (!niche || !platform) {
    accountMsg.textContent = "Fill in both fields.";
    accountMsg.className = "text-xs ml-1 text-red-400";
    return;
  }
  btnAddAccount.disabled = true;
  try {
    const created = await apiFetch<Account>("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ niche_name: niche, platform }),
    });
    accounts.push(created);
    refreshAccountDropdowns();
    inputNiche.value = "";
    selectPlatform.value = "";
    accountMsg.textContent = `Added: ${created.niche_name}`;
    accountMsg.className = "text-xs ml-1 text-emerald-400";
    showToast(`Account created: ${created.niche_name}`, "success");
    setTimeout(() => { accountMsg.textContent = ""; }, 3000);
  } catch (e) {
    accountMsg.textContent = `Error: ${e}`;
    accountMsg.className = "text-xs ml-1 text-red-400";
    showToast(`Account error: ${e}`, "error");
  } finally {
    btnAddAccount.disabled = false;
  }
}

// ── Campaigns ─────────────────────────────────────────────────────────────────

async function fetchCampaigns(): Promise<void> {
  tableStatus.textContent = "Loading campaigns…";
  campaignsTable.classList.add("hidden");
  try {
    const data = await apiFetch<Campaign[]>("/api/campaigns");
    allCampaigns = data;
    populateFilterOptions();
    applyFilters();
  } catch (e) {
    tableStatus.textContent = `Error loading campaigns: ${e}`;
  }
}

function makeCheckbox(value: string, container: HTMLDivElement, group: Set<string>): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "flex items-center gap-1 text-[11px] text-gray-300 cursor-pointer select-none";
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.value = value;
  cb.checked = group.has(value);
  cb.className = "accent-terminal-accent";
  label.appendChild(cb);
  label.appendChild(document.createTextNode(value));
  return label;
}

function populateFilterOptions(): void {
  // Categories
  const cats = [...new Set(allCampaigns.map(c => c.category).filter(Boolean) as string[])].sort();
  filterCategories.innerHTML = "";
  cats.forEach(cat => filterCategories.appendChild(makeCheckbox(cat, filterCategories, filters.categories)));

  // Statuses (static)
  filterStatuses.innerHTML = "";
  ["new", "in_progress", "completed", "rejected"].forEach(s =>
    filterStatuses.appendChild(makeCheckbox(s, filterStatuses, filters.statuses))
  );

  // Platforms
  const plats = [...new Set(allCampaigns.flatMap(c => c.social_platforms ?? []))].sort();
  filterPlatforms.innerHTML = "";
  plats.forEach(p => filterPlatforms.appendChild(makeCheckbox(p, filterPlatforms, filters.platforms)));

  // Price range
  const maxPrice = Math.ceil(Math.max(0, ...allCampaigns.map(c => c.price_per_1k_views ?? 0)));
  filterPriceMin.max = String(maxPrice);
  filterPriceMax.max = String(maxPrice);
  filterPriceMin.value = String(filters.priceMin);
  filterPriceMax.value = String(filters.priceMax === Infinity ? maxPrice : filters.priceMax);
  if (filters.priceMax === Infinity) filters.priceMax = maxPrice;

  // Budget range
  const maxBudget = Math.ceil(Math.max(0, ...allCampaigns.map(c => c.total_budget ?? 0)));
  filterBudgetMin.max = String(maxBudget);
  filterBudgetMax.max = String(maxBudget);
  filterBudgetMin.value = String(filters.budgetMin);
  filterBudgetMax.value = String(filters.budgetMax === Infinity ? maxBudget : filters.budgetMax);
  if (filters.budgetMax === Infinity) filters.budgetMax = maxBudget;

  updateRangeLabels();

  // Account dropdown
  filterAccount.innerHTML = `<option value="">All accounts</option>` +
    accounts.map(a => `<option value="${escAttr(a.id)}">${escHtml(a.niche_name)} (${escHtml(a.platform)})</option>`).join("");
  filterAccount.value = filters.accountId;
}

function updateRangeLabels(): void {
  priceRangeLabel.textContent = `$${Number(filterPriceMin.value).toFixed(1)} – $${Number(filterPriceMax.value).toFixed(1)}`;
  const bMin = Number(filterBudgetMin.value);
  const bMax = Number(filterBudgetMax.value);
  budgetRangeLabel.textContent = `${formatCurrency(bMin)} – ${formatCurrency(bMax)}`;
}

function applyFilters(): void {
  const search = filters.search.toLowerCase();
  const filtered = allCampaigns.filter(c => {
    if (search && !(c.title ?? "").toLowerCase().includes(search) && !(c.brand ?? "").toLowerCase().includes(search)) return false;
    if (filters.categories.size && !filters.categories.has(c.category ?? "")) return false;
    if (filters.statuses.size && !filters.statuses.has(c.internal_status ?? "")) return false;
    if (filters.platforms.size) {
      const cp = c.social_platforms ?? [];
      if (!cp.some(p => filters.platforms.has(p))) return false;
    }
    if ((c.price_per_1k_views ?? 0) < filters.priceMin || (c.price_per_1k_views ?? 0) > filters.priceMax) return false;
    if ((c.total_budget ?? 0) < filters.budgetMin || (c.total_budget ?? 0) > filters.budgetMax) return false;
    if (filters.accountId && c.assigned_account_id !== filters.accountId) return false;
    return true;
  });
  renderCampaigns(filtered);
  statusText.textContent = filtered.length === allCampaigns.length
    ? `${allCampaigns.length} campaigns`
    : `${filtered.length} / ${allCampaigns.length} campaigns`;
  updateFilterCount();
}

function updateFilterCount(): void {
  let count = 0;
  if (filters.search) count++;
  if (filters.categories.size) count++;
  if (filters.statuses.size) count++;
  if (filters.platforms.size) count++;
  if (filters.priceMin > 0 || filters.priceMax < Number(filterPriceMax.max)) count++;
  if (filters.budgetMin > 0 || filters.budgetMax < Number(filterBudgetMax.max)) count++;
  if (filters.accountId) count++;

  if (count > 0) {
    filterCount.textContent = `${count} active`;
    filterCount.classList.remove("hidden");
    btnClearFilters.classList.remove("hidden");
  } else {
    filterCount.classList.add("hidden");
    btnClearFilters.classList.add("hidden");
  }
}

function clearAllFilters(): void {
  filters.search = "";
  filters.categories.clear();
  filters.statuses.clear();
  filters.platforms.clear();
  filters.priceMin = 0;
  filters.priceMax = Number(filterPriceMax.max);
  filters.budgetMin = 0;
  filters.budgetMax = Number(filterBudgetMax.max);
  filters.accountId = "";

  searchInput.value = "";
  filterPanel.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach(cb => cb.checked = false);
  filterPriceMin.value = "0";
  filterPriceMax.value = filterPriceMax.max;
  filterBudgetMin.value = "0";
  filterBudgetMax.value = filterBudgetMax.max;
  filterAccount.value = "";
  updateRangeLabels();
  applyFilters();
}

function renderCampaigns(campaigns: Campaign[]): void {
  tbody.innerHTML = campaigns.map(c => buildRow(c)).join("");
  tableStatus.textContent = "";
  campaignsTable.classList.remove("hidden");
}

function buildRow(c: Campaign): string {
  const crUrl = `https://contentrewards.com/discover/${encodeURIComponent(c.id)}`;
  const thumbContent = c.thumbnail_url
    ? `<img class="w-9 h-9 object-cover rounded block" src="${escAttr(c.thumbnail_url)}" alt="" loading="lazy" />`
    : `<div class="w-9 h-9 rounded bg-terminal-surface2 flex items-center justify-center text-terminal-muted text-sm">🎬</div>`;
  const thumb = `<a href="${escAttr(crUrl)}" target="_blank" rel="noopener">${thumbContent}</a>`;

  const titleBrand = `
    <div class="max-w-[200px]">
      <a href="${escAttr(crUrl)}" target="_blank" rel="noopener" class="font-medium text-gray-200 whitespace-nowrap overflow-hidden text-ellipsis block hover:text-terminal-accent transition-colors" title="${escAttr(c.title ?? "")}">${escHtml(c.title ?? "—")}</a>
      <div class="text-terminal-muted text-[11px]">${escHtml(c.brand ?? "")}</div>
    </div>`;

  const catNiche = `
    <div>
      <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-terminal-surface2 text-terminal-amber border border-terminal-border">${escHtml(c.category ?? "—")}</span>
      <div class="text-[10px] text-terminal-muted mt-0.5">${escHtml(c.sub_niche ?? "")}</div>
    </div>`;

  const price = c.price_per_1k_views != null
    ? `<span class="font-mono font-bold text-terminal-accent tabular-nums">$${c.price_per_1k_views.toFixed(2)}</span>`
    : `<span class="font-mono text-terminal-muted">—</span>`;

  const pct = c.progress_pct ?? (c.total_budget && c.budget_spent != null
    ? Math.round((c.budget_spent / c.total_budget) * 100)
    : 0);
  const barColor = pct > 80 ? "bg-red-500" : pct > 50 ? "bg-amber-500" : "bg-emerald-500";
  const budget = `
    <div class="min-w-[100px]">
      <div class="bg-terminal-surface2 rounded-full h-1.5 overflow-hidden mb-1">
        <div class="h-full rounded-full progress-animate ${barColor}" style="width:${pct}%"></div>
      </div>
      <div class="font-mono text-[10px] text-terminal-muted tabular-nums">${formatCurrency(c.budget_spent ?? 0)} / ${formatCurrency(c.total_budget ?? 0)} (${pct}%)</div>
    </div>`;

  const platforms = `
    <div class="flex gap-1 flex-nowrap">
      ${(c.social_platforms ?? []).map(p =>
        `<span class="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-terminal-surface2 text-terminal-muted border border-terminal-border whitespace-nowrap">${escHtml(p)}</span>`
      ).join("")}
    </div>`;

  const resources = `
    <div class="flex gap-1 flex-wrap max-w-[200px]">
      ${(c.resource_links ?? []).map((url, i) =>
        `<a href="${escAttr(url)}" target="_blank" rel="noopener" class="text-[10px] px-1.5 py-0.5 rounded border border-terminal-border text-terminal-muted hover:text-gray-200 hover:border-terminal-muted transition-colors">Link ${i + 1}</a>`
      ).join("")}
    </div>`;

  const statusOpts = ["new", "in_progress", "completed", "rejected"].map(s =>
    `<option value="${s}" ${c.internal_status === s ? "selected" : ""}>${s}</option>`
  ).join("");
  const statusSel = `
    <select class="status-select bg-terminal-surface2 border border-terminal-border rounded px-2 py-1 text-[11px] text-gray-200 cursor-pointer focus:outline-none focus:border-terminal-accent/50 min-w-[100px]" data-id="${escAttr(c.id)}">
      <option value="" ${!c.internal_status ? "selected" : ""}>—</option>
      ${statusOpts}
    </select>`;

  const accountSel = `
    <select class="account-select bg-terminal-surface2 border border-terminal-border rounded px-2 py-1 text-[11px] text-gray-200 cursor-pointer focus:outline-none focus:border-terminal-accent/50 min-w-[100px]" data-id="${escAttr(c.id)}">
      ${buildAccountOptions(c.assigned_account_id)}
    </select>`;

  return `<tr class="border-b border-terminal-border hover:bg-terminal-surface2/50 transition-colors" data-row-id="${escAttr(c.id)}">
    <td class="px-3 py-2 align-middle">${thumb}</td>
    <td class="px-3 py-2 align-middle">${titleBrand}</td>
    <td class="px-3 py-2 align-middle">${catNiche}</td>
    <td class="px-3 py-2 align-middle text-right">${price}</td>
    <td class="px-3 py-2 align-middle">${budget}</td>
    <td class="px-3 py-2 align-middle">${platforms}</td>
    <td class="px-3 py-2 align-middle">${resources}</td>
    <td class="px-3 py-2 align-middle">${statusSel}</td>
    <td class="px-3 py-2 align-middle">${accountSel}</td>
  </tr>`;
}

// ── PATCH helpers ─────────────────────────────────────────────────────────────

async function updateStatus(id: string, status: string): Promise<void> {
  await apiFetch(`/api/campaigns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ internal_status: status || null }),
  });
}

async function updateAccount(id: string, accountId: string): Promise<void> {
  await apiFetch(`/api/campaigns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assigned_account_id: accountId || null }),
  });
}

// ── Poll loop ─────────────────────────────────────────────────────────────────

function startPolling(): void {
  if (pollTimer !== null) clearInterval(pollTimer);
  pollForUpdates();                                    // fire immediately on start
  pollTimer = setInterval(pollForUpdates, POLL_INTERVAL_MS);
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPeriodicScrape(): void {
  if (scrapeTimer !== null) clearInterval(scrapeTimer);
  const nextAt = new Date(Date.now() + FULL_SCRAPE_INTERVAL_MS).toLocaleTimeString("en-US", { hour12: false });
  console.log(`[PeriodicScrape] Scheduled next full scrape at ${nextAt} (in ${FULL_SCRAPE_INTERVAL_MS / 1000}s)`);
  scrapeTimer = setInterval(() => {
    console.log("[PeriodicScrape] Firing automatic full scrape");
    runScrape(true);
  }, FULL_SCRAPE_INTERVAL_MS);
}

function stopPeriodicScrape(): void {
  if (scrapeTimer !== null) {
    clearInterval(scrapeTimer);
    scrapeTimer = null;
  }
}

function updateSyncLabel(): void {
  if (!lastScrapeTime) return;
  const t = lastScrapeTime.toLocaleTimeString("en-US", { hour12: false });
  const next = new Date(lastScrapeTime.getTime() + FULL_SCRAPE_INTERVAL_MS);
  const nt = next.toLocaleTimeString("en-US", { hour12: false });
  lastSync.textContent = `SYNCED ${t} · NEXT ${nt}`;
  lastSync.classList.remove("hidden");
}

async function pollForUpdates(): Promise<void> {
  if (isScraping) return;
  try {
    const result = await apiFetch<{ has_new: boolean; new_count: number }>("/api/poll");
    console.log(`[Poll] has_new=${result.has_new}, new_count=${result.new_count}`);
    if (result.has_new) {
      console.log(`[Poll] Triggering auto-scrape for ${result.new_count} new campaign(s)`);
      await runScrape(true);
    }
  } catch (err) {
    console.error("[Poll] Failed:", err);
    // silent — poll errors don't interrupt the user
  }
}

// ── Scrape ────────────────────────────────────────────────────────────────────

async function runScrape(auto = false): Promise<void> {
  if (isScraping) return;
  isScraping = true;
  stopPolling();

  if (!auto) {
    btnScrape.disabled = true;
    btnScrape.textContent = "⏳ SCRAPING…";
    btnScrape.classList.add("scrape-active");
    scrapeLog.classList.remove("hidden");
    scrapeLog.textContent = "Starting scrape…\n";
  }

  try {
    const result = await apiFetch<{ scraped: number; new: number; updated: number; archived: number }>("/api/scrape", { method: "POST" });
    if (!auto) {
      scrapeLog.textContent += `Done! scraped=${result.scraped}  new=${result.new}  updated=${result.updated}  archived=${result.archived}\n`;
    }
    const archivedMsg = result.archived > 0 ? `, ${result.archived} archived` : "";
    if (!auto) showToast(`Sync complete: ${result.scraped} campaigns (${result.new} new${archivedMsg})`, "success");
    await fetchCampaigns();
    await fetchAnalytics();
    lastScrapeTime = new Date();
    updateSyncLabel();
  } catch (e) {
    if (!auto) scrapeLog.textContent += `Error: ${e}\n`;
    if (!auto) showToast(`Scrape failed: ${e}`, "error");
  } finally {
    isScraping = false;
    if (!auto) {
      btnScrape.disabled = false;
      btnScrape.textContent = "▶ RUN SCRAPE";
      btnScrape.classList.remove("scrape-active");
      setTimeout(() => scrapeLog.classList.add("hidden"), 8000);
    }
    startPolling();
    startPeriodicScrape();
  }
}

// ── Event delegation ──────────────────────────────────────────────────────────

function flashRow(id: string): void {
  const row = document.querySelector(`tr[data-row-id="${id}"]`);
  if (row) {
    row.classList.remove("flash-success");
    void (row as HTMLElement).offsetWidth; // force reflow
    row.classList.add("flash-success");
  }
}

document.addEventListener("change", async (e: Event) => {
  const target = e.target as HTMLElement;
  const id = target.dataset["id"];
  if (!id) return;

  if (target.classList.contains("status-select")) {
    const sel = target as HTMLSelectElement;
    try {
      await updateStatus(id, sel.value);
      flashRow(id);
      showToast(`Status → ${sel.value || "cleared"}`, "success");
    } catch (err) {
      showToast(`Status update failed: ${err}`, "error");
    }
  }

  if (target.classList.contains("account-select")) {
    const sel = target as HTMLSelectElement;
    try {
      await updateAccount(id, sel.value);
      flashRow(id);
      showToast(`Account → ${sel.value ? "assigned" : "cleared"}`, "success");
    } catch (err) {
      showToast(`Account update failed: ${err}`, "error");
    }
  }
});

btnScrape.addEventListener("click", () => runScrape());
btnAddAccount.addEventListener("click", addAccount);

// ── Filter event wiring ──────────────────────────────────────────────────────

btnToggleFilters.addEventListener("click", () => {
  filterPanel.classList.toggle("hidden");
  filterChevron.classList.toggle("open");
});

btnClearFilters.addEventListener("click", clearAllFilters);

let searchTimer: ReturnType<typeof setTimeout>;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    filters.search = searchInput.value.trim();
    applyFilters();
  }, 200);
});

function handleCheckboxGroup(container: HTMLDivElement, group: Set<string>): void {
  container.addEventListener("change", (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.type !== "checkbox") return;
    if (target.checked) group.add(target.value);
    else group.delete(target.value);
    applyFilters();
  });
}
handleCheckboxGroup(filterCategories, filters.categories);
handleCheckboxGroup(filterStatuses, filters.statuses);
handleCheckboxGroup(filterPlatforms, filters.platforms);

filterPriceMin.addEventListener("input", () => {
  if (Number(filterPriceMin.value) > Number(filterPriceMax.value)) filterPriceMin.value = filterPriceMax.value;
  filters.priceMin = Number(filterPriceMin.value);
  updateRangeLabels();
  applyFilters();
});
filterPriceMax.addEventListener("input", () => {
  if (Number(filterPriceMax.value) < Number(filterPriceMin.value)) filterPriceMax.value = filterPriceMin.value;
  filters.priceMax = Number(filterPriceMax.value);
  updateRangeLabels();
  applyFilters();
});
filterBudgetMin.addEventListener("input", () => {
  if (Number(filterBudgetMin.value) > Number(filterBudgetMax.value)) filterBudgetMin.value = filterBudgetMax.value;
  filters.budgetMin = Number(filterBudgetMin.value);
  updateRangeLabels();
  applyFilters();
});
filterBudgetMax.addEventListener("input", () => {
  if (Number(filterBudgetMax.value) < Number(filterBudgetMin.value)) filterBudgetMax.value = filterBudgetMin.value;
  filters.budgetMax = Number(filterBudgetMax.value);
  updateRangeLabels();
  applyFilters();
});

filterAccount.addEventListener("change", () => {
  filters.accountId = filterAccount.value;
  applyFilters();
});

// ── Formatting utils ──────────────────────────────────────────────────────────

function formatCurrency(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escAttr(s: string): string {
  return s.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ── Init ──────────────────────────────────────────────────────────────────────

Promise.all([fetchAnalytics(), fetchAccounts(), fetchCampaigns()]);
startPolling();
startPeriodicScrape();
