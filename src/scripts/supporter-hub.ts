import { EngridLogger } from "@4site/engrid-scripts";

declare const dynamicMonthlyAskString: string | undefined;

// Shown in the console with ?debug=true
const logger = new EngridLogger("SupporterHub", "black", "pink", "🛖");

// The heading is rendered as "Manage your $5 USD recurring gift". Drop
// the currency code right before "recurring" (e.g. "USD", "EUR")
const stripGiftCurrency = (overlay: Element) => {
  const heading = overlay.querySelector<HTMLElement>(
    ".en__hubPledge__panel--copy h2"
  );
  if (!heading || !heading.textContent) return;
  const text = heading.textContent;
  // Keep the amount ("$5"), drop only the currency code ("USD") that
  // sits right before "recurring"
  const match = text.match(/^(.*\byour\s+\S+)\s+\S+(\s+recurring\b.*)$/i);
  if (!match) return;
  const updated = `${match[1]}${match[2]}`;
  if (updated !== text) heading.textContent = updated;
};

// Prefix a "$" on the "Other" amount field. A separate element is used
// so the input value stays numeric
const addOtherCurrencySymbol = (overlay: Element) => {
  const otherItem = overlay.querySelector<HTMLElement>(
    ".en__field--donationAmt .en__field__item--other"
  );
  const input = otherItem?.querySelector<HTMLElement>("input");
  if (!otherItem || !input) return;
  let symbol = otherItem.querySelector<HTMLElement>(
    ".engrid-hub-currency-symbol"
  );
  if (!symbol) {
    symbol = document.createElement("span");
    symbol.className = "engrid-hub-currency-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = "$";
    otherItem.insertBefore(symbol, otherItem.firstChild);
  }
  const top = `${input.offsetTop}px`;
  const height = `${input.offsetHeight}px`;
  if (symbol.style.top !== top) symbol.style.top = top;
  if (symbol.style.height !== height) symbol.style.height = height;
};

// The amount selected in the donation amount field: the "Other" input when
// it is the active one (EN puts the donor's current amount there when it is
// not in the default list), otherwise the checked radio
const getSelectedAmount = (field: Element): number | null => {
  const otherInput = field.querySelector<HTMLInputElement>(
    "input.en__field__input--other"
  );
  const checked = field.querySelector<HTMLInputElement>(
    "input[type='radio']:checked"
  );
  const otherAmount = otherInput
    ? parseFloat(otherInput.value.replace(/[^\d.]/g, ""))
    : NaN;
  if (
    (field.classList.contains("en__field--withOther--active") ||
      checked?.value === "other") &&
    !isNaN(otherAmount)
  ) {
    return otherAmount;
  }
  const checkedAmount = checked ? parseFloat(checked.value) : NaN;
  return isNaN(checkedAmount) ? null : checkedAmount;
};

// Replace the fixed amount buttons with the donor's Sustainer Upgrade Ask String,
// defined by the page's code block (const dynamicMonthlyAskString = "{user_data~Sustainer Upgrade Ask String}")
const applyDynamicMonthlyAskString = (overlay: Element) => {
  if (typeof dynamicMonthlyAskString !== "string") return;
  const amounts = dynamicMonthlyAskString
    .split(",")
    .map((amount) => parseFloat(amount.trim()))
    .filter((amount) => !isNaN(amount) && amount > 0);
  if (!amounts.length) return;
  const container = overlay.querySelector<HTMLElement>(
    ".en__field--donationAmt .en__field__element--radio"
  );
  if (!container || container.hasAttribute("data-engrid-ask-applied")) return;
  const items = Array.from(
    container.querySelectorAll<HTMLElement>(
      ".en__field__item:not(.en__field__item--other)"
    )
  );
  if (!items.length) return;
  container.setAttribute("data-engrid-ask-applied", "true");
  const field = container.closest<HTMLElement>(".en__field--donationAmt");
  const otherInput = container.querySelector<HTMLInputElement>(
    "input.en__field__input--other"
  );
  const currentAmount = field ? getSelectedAmount(field) : null;
  const symbol =
    (items[0].querySelector("label")?.textContent || "").replace(
      /[\d.,\s]/g,
      ""
    ) || "$";
  const template = items[0];
  // Reuse the existing items, cloning the first one if more are needed
  // and removing the extra ones
  amounts.forEach((amount, index) => {
    let item = items[index];
    if (!item) {
      item = template.cloneNode(true) as HTMLElement;
      items[items.length - 1].after(item);
      items.push(item);
    }
    const input = item.querySelector<HTMLInputElement>("input");
    const label = item.querySelector<HTMLLabelElement>("label");
    if (!input || !label) return;
    const id = `en__hubPledge__field--donationAmt--${amount}`;
    input.value = String(amount);
    input.id = id;
    input.checked = amount === currentAmount;
    label.htmlFor = id;
    label.textContent = `${symbol}${amount.toLocaleString("en-US")}`;
  });
  items.slice(amounts.length).forEach((item) => item.remove());
  // EN and ENgrid expect the item right before the "Other" text input
  // to be a (hidden) "Other" radio. Without it, the last real amount
  // gets treated as "Other" (and hidden/activating the input)
  const otherRadio = items[amounts.length - 1].cloneNode(true) as HTMLElement;
  const otherRadioInput = otherRadio.querySelector<HTMLInputElement>("input");
  const otherRadioLabel = otherRadio.querySelector<HTMLLabelElement>("label");
  if (otherRadioInput && otherRadioLabel) {
    otherRadioInput.value = "other";
    otherRadioInput.id = "en__hubPledge__field--donationAmt--other";
    otherRadioInput.checked = false;
    otherRadioLabel.htmlFor = otherRadioInput.id;
    otherRadioLabel.textContent = "Other";
    items[amounts.length - 1].after(otherRadio);
  }
  // The current amount is in the new list: it must be a selected button,
  // not the "Other" input
  const selected = container.querySelector<HTMLInputElement>(
    "input[type='radio']:checked"
  );
  if (selected && selected.value !== "other" && otherInput) {
    otherInput.value = "";
    field?.classList.remove("en__field--withOther--active");
    selected.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (
    otherInput &&
    currentAmount !== null &&
    currentAmount > 0 &&
    amounts.indexOf(currentAmount) === -1
  ) {
    // The current amount was a default button but is not in the new list, so
    // it has no button anymore: show it in the "Other" input, as EN does for
    // amounts that are not in the default list
    otherInput.value = Number.isInteger(currentAmount)
      ? String(currentAmount)
      : currentAmount.toFixed(2);
    field?.classList.add("en__field--withOther--active");
  }
};

// The pencil icon that reveals the card fields becomes a text link. The
// element and its class are kept, since EN binds the click to it
const setUpdateCardLink = (overlay: Element) => {
  const toggle = overlay.querySelector<HTMLElement>(".en__hubUpdateCC__toggle");
  if (!toggle) return;
  const text = "Update your credit card information";
  if (toggle.textContent !== text) toggle.textContent = text;
  if (toggle.hasAttribute("data-engrid-link")) return;
  toggle.setAttribute("data-engrid-link", "true");
  toggle.setAttribute("role", "button");
  toggle.setAttribute("tabindex", "0");
  toggle.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle.click();
    }
  });
};

// Upgrade Hub (window.EngridSupporterHubAutoOpen, see
// supporter-hub-auto-open.ts): make it clear that the amounts are the new
// gift amount, not an increase on top of the current one
const isAutoOpenHub = () =>
  typeof window.EngridSupporterHubAutoOpen === "string" &&
  window.EngridSupporterHubAutoOpen.trim() !== "";

// Suffix for the button ("Give $20/month") and the summary ("$20 a month"),
// by gift frequency
const giftFrequencyUnits: Record<string, { short: string; long: string }> = {
  monthly: { short: "/month", long: " a month" },
  quarterly: { short: "/quarter", long: " a quarter" },
  "semi-annual": { short: " every 6 months", long: " every 6 months" },
  annual: { short: "/year", long: " a year" },
};

const formatAmount = (amount: number) =>
  `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

// On the edit screen (the heading above already shows the current amount):
// - the "Donation Amount" label becomes "Choose your new monthly gift amount"
// - once a different amount is selected, "Update and save" becomes
//   "Give $50/month", with "Your current monthly gift of $20 will be changed
//   to $50 a month." right above it. With the current amount selected,
//   nothing would change, so the button keeps EN's text and the summary hides
// The frequency is the gift's own one when known (see giftFrequencies)
const clarifyNewAmount = (overlay: Element) => {
  const state = overlay.querySelector<HTMLElement>(
    ".en__hubPledge__state--activeRecurring"
  );
  const field = state?.querySelector<HTMLElement>(".en__field--donationAmt");
  if (!state || !field) return;

  // EN prefills the field with the gift's current amount when it renders the
  // edit screen. Read it once, before the donor (or the ask string) changes it
  if (state.dataset.engridCurrentAmount === undefined) {
    const amount = getSelectedAmount(field);
    state.dataset.engridCurrentAmount = amount === null ? "" : String(amount);
  }
  const currentAmount = parseFloat(state.dataset.engridCurrentAmount);
  const frequency =
    (selectedGiftId && giftFrequencies[selectedGiftId]) || giftFrequency;
  const unit = (frequency && giftFrequencyUnits[frequency]) || {
    short: "",
    long: "",
  };

  const label = field.querySelector<HTMLElement>(":scope > .en__field__label");
  const labelText = frequency
    ? `Choose your new ${frequency} gift amount`
    : "Choose your new gift amount";
  if (label && label.textContent !== labelText) label.textContent = labelText;

  const button = state.querySelector<HTMLElement>(
    ".en__hubPledge__panel--buttons button"
  );
  if (!button) return;
  // Keep EN's text once it has one ("Update and save"), to go back to it
  if (!button.dataset.engridLabel) {
    if (!button.textContent?.trim()) return;
    button.dataset.engridLabel = button.textContent.trim();
  }
  const selectedAmount = getSelectedAmount(field);
  const isChanging =
    selectedAmount !== null &&
    selectedAmount > 0 &&
    selectedAmount !== currentAmount;
  const buttonText = isChanging
    ? `Give ${formatAmount(selectedAmount as number)}${unit.short}`
    : button.dataset.engridLabel;
  if (button.textContent !== buttonText) button.textContent = buttonText;

  // Summary above the button. A live region, so screen readers hear the new
  // amount when the selection changes
  const buttonsPanel = button.closest<HTMLElement>(
    ".en__hubPledge__panel--buttons"
  );
  if (!buttonsPanel) return;
  let summary = state.querySelector<HTMLElement>(".engrid-hub-amount-change");
  if (!summary) {
    summary = document.createElement("p");
    summary.className = "engrid-hub-amount-change";
    summary.setAttribute("aria-live", "polite");
    buttonsPanel.insertAdjacentElement("beforebegin", summary);
  }
  const summaryText =
    isChanging && !isNaN(currentAmount)
      ? `Your current ${frequency ? `${frequency} ` : ""}gift of ${formatAmount(
          currentAmount
        )} will be changed to ${formatAmount(selectedAmount as number)}${
          unit.long
        }.`
      : "";
  if (summary.textContent !== summaryText) summary.textContent = summaryText;
  summary.hidden = !summaryText;
};

// The button text follows the selected amount
const onAmountChange = (event: Event) => {
  const target = event.target as Element | null;
  if (!target?.closest?.(".en__hubPledge__state .en__field--donationAmt")) {
    return;
  }
  const overlay = document.querySelector(
    ".en__hubOverlay--pledge .en__hubOverlay__popup"
  );
  if (overlay) clarifyNewAmount(overlay);
};

// EN's confirmation copy only knows [~amount], and on this screen that is the
// gift's amount *before* the update (EN reuses the data it loaded with the
// list and ignores the save response). So the copy can use [~new amount],
// EN's own token on other hub states, and it's filled here with the amount
// the donor saved: "Your next gift of [~new amount] will process..." becomes
// "Your next gift of $60 will process...". A "$" right before the token is
// dropped, since the amount already has one
const NEW_AMOUNT_TOKEN = /\$?\[~new amount\]/g;
let savedAmount: number | null = null;

// The amount field is gone on the confirmation screen, so read it when
// "Update and save" is clicked
const onUpdateClick = (event: Event) => {
  const button = (event.target as Element | null)?.closest?.(
    ".en__hubPledge__state .en__hubPledge__panel--buttons button"
  );
  const field = button
    ?.closest(".en__hubPledge__state")
    ?.querySelector(".en__field--donationAmt");
  if (field) savedAmount = getSelectedAmount(field);
};

const fillNewAmount = (overlay: Element) => {
  const state = overlay.querySelector<HTMLElement>(".en__hubPledge__state");
  // Only after the save: the edit screen still has the amount field
  if (!state || state.querySelector(".en__field--donationAmt")) return;
  const currentAmount = parseFloat(state.dataset.engridCurrentAmount ?? "");
  const amount = savedAmount ?? (isNaN(currentAmount) ? null : currentAmount);
  // The summary above the button ("...will be changed to...") stays on the
  // confirmation screen: it now says the change is done. Without a change
  // (same amount, or unknown), it goes away
  const summary = state.querySelector<HTMLElement>(".engrid-hub-amount-change");
  if (summary) {
    const frequency =
      (selectedGiftId && giftFrequencies[selectedGiftId]) || giftFrequency;
    const unit = (frequency && giftFrequencyUnits[frequency]) || {
      short: "",
      long: "",
    };
    const summaryText =
      amount !== null && !isNaN(currentAmount) && amount !== currentAmount
        ? `Your ${frequency ? `${frequency} ` : ""}gift of ${formatAmount(
            currentAmount
          )} has been changed to ${formatAmount(amount)}${unit.long}.`
        : "";
    if (summary.textContent !== summaryText) summary.textContent = summaryText;
    summary.hidden = !summaryText;
  }
  if (amount === null) return;
  const walker = document.createTreeWalker(state, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.includes("[~new amount]")) nodes.push(node);
  }
  nodes.forEach((node) => {
    node.data = node.data.replace(NEW_AMOUNT_TOKEN, formatAmount(amount));
  });
  if (nodes.length) logger.log(`Filled [~new amount] with ${amount}`);
};

// EN's recurring gift data has no frequency, but the giving history does
// (recurringFrequency on each transaction). When every active recurring
// gift has the same frequency, "recurring gift" becomes "monthly gift"
// (or quarterly, semi-annual, annual) in the gadget label, the list header
// and the edit screen heading. Mixed frequencies, or a gift we can't find
// in the history, keep "recurring" there. The edit screen is for a single
// gift, so its heading uses that gift's own frequency even when they're
// mixed
const giftFrequencyLabels: Record<string, string> = {
  MONTHLY: "monthly",
  QUARTERLY: "quarterly",
  SEMI_ANNUAL: "semi-annual",
  ANNUAL: "annual",
};

// Months between two payments, to tell apart gifts charged on the same day
const giftFrequencyMonths: Record<string, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMI_ANNUAL: 6,
  ANNUAL: 12,
};

// Frequency shared by all active gifts (null when mixed or unknown)
let giftFrequency: string | null = null;
// Frequency of each gift we could identify, by gift id
let giftFrequencies: Record<string, string> = {};
// Gift ids the frequencies above were computed for, and the last list of
// ids we refreshed for (see refreshGiftFrequency)
let loadedGiftIds = "";
let refreshedGiftIds = "";
let isLoadingGiftFrequency = false;
// Gift opened in the edit screen (data-recurringtxnid of the clicked item)
let selectedGiftId: string | null = null;

const replaceRecurringGift = (
  element: Element | null,
  label: string | null = giftFrequency
) => {
  if (!element || !label) return;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = node.nodeValue || "";
    if (text.includes("recurring gift")) {
      node.nodeValue = text.replace(/recurring gift/g, `${label} gift`);
    }
  }
};

// EN copies the gadget label into the overlay title when it opens, so the
// title changes too (and ENgrid's overlay id, built from it)
const applyGiftFrequency = () => {
  replaceRecurringGift(
    document.querySelector(
      '.en__component--hubgadget[data-componenttype="PLEDGE"] span'
    )
  );
  // The overlay may already be open when the frequency arrives
  updateOverlay();
};

const fetchJson = async (url: string) => {
  const response = await fetch(url, { credentials: "same-origin" });
  return response.json();
};

// The donor's active recurring gifts, the same request EN makes when the
// "Manage my recurring gift" gadget opens
const fetchActiveGifts = async (baseUrl: string) => {
  const json = await fetchJson(`${baseUrl}/pledge`);
  const gifts: any[] = json?.data?.recurringTxns ?? [];
  return gifts.filter((gift) => gift.status === "ACTIVE");
};

// The donor's giving history, the same request EN makes for the "My giving
// summary" gadget. Only the last 13 months are needed: every active gift
// (annual at most) was charged in that window, unless it's brand new. EN
// returns at most 10 rows per request (more is a 400), so after the first
// one we fetch the rest 5 at a time, up to 50 requests (500 transactions).
// A failed page is skipped instead of failing the whole history
const fetchTransactions = async (baseUrl: string) => {
  const since = new Date();
  since.setMonth(since.getMonth() - 13);
  const startDate = `${since.getFullYear()}${String(
    since.getMonth() + 1
  ).padStart(2, "0")}${String(since.getDate()).padStart(2, "0")}`;
  const pageUrl = (start: number) =>
    `${baseUrl}/txngiving/transaction?rows=10&start=${start}&startDate=${startDate}&inmem=true&nd=true&ev=true&p2p=true`;
  const first = await fetchJson(pageUrl(0));
  const total = Math.min(first?.pagination?.total ?? 0, 500);
  const pages = [first];
  for (let start = 10; start < total; start += 50) {
    const batch: number[] = [];
    for (let i = start; i < Math.min(start + 50, total); i += 10) batch.push(i);
    const results = await Promise.all(
      batch.map((i) => fetchJson(pageUrl(i)).catch(() => null))
    );
    pages.push(...results);
  }
  const transactions = pages.flatMap((json) => json?.data ?? []) as any[];
  logger.log(
    `Giving history: ${transactions.length} of ${first?.pagination?.total} transactions since ${startDate}`
  );
  return transactions;
};

// Months since year 0, to compare dates by month (UTC, like EN's dates)
const monthIndex = (time: number) => {
  const date = new Date(time);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

// The frequencies charged on the gift's day of the month. When there's more
// than one (e.g. a monthly and an annual gift both charged on the 3rd), keep
// the one whose last payment plus its interval falls in the month of the
// gift's next payment. If that still leaves more than one, keep the one
// whose last payment has the gift's amount.
// Note: EN keeps recurringStatus "ACTIVE" on the history of canceled gifts,
// so canceled gifts on the same day also show up here
const findGiftFrequencies = (gift: any, transactions: any[]) => {
  const sameDay = transactions.filter(
    (txn) =>
      txn.recurringPayment === "Y" &&
      txn.recurringStatus === "ACTIVE" &&
      Number(txn.recurringDay) === Number(gift.frequencyDay) &&
      txn.recurringFrequency
  );
  const frequencies = new Set<string>(
    sameDay.map((txn) => txn.recurringFrequency)
  );
  if (frequencies.size <= 1 || !gift.nextPaymentDate) return frequencies;

  const nextMonth = monthIndex(gift.nextPaymentDate);
  const byInterval = new Set<string>(
    [...frequencies].filter((frequency) =>
      sameDay.some(
        (txn) =>
          txn.recurringFrequency === frequency &&
          monthIndex(txn.createdOn) + (giftFrequencyMonths[frequency] ?? 0) ===
            nextMonth
      )
    )
  );
  if (byInterval.size <= 1) return byInterval;

  const lastPayment = (frequency: string) =>
    sameDay
      .filter((txn) => txn.recurringFrequency === frequency)
      .sort((a, b) => b.createdOn - a.createdOn)[0];
  return new Set<string>(
    [...byInterval].filter(
      (frequency) =>
        parseFloat(lastPayment(frequency)?.amount) === parseFloat(gift.amount)
    )
  );
};

const loadGiftFrequency = async () => {
  isLoadingGiftFrequency = true;
  try {
    await computeGiftFrequency();
  } finally {
    isLoadingGiftFrequency = false;
  }
};

const computeGiftFrequency = async () => {
  const gadget = document.querySelector<HTMLElement>(
    '.en__component--hubgadget[data-componenttype="PLEDGE"]'
  );
  const componentId = gadget?.dataset.componentid;
  const pageId = window.location.pathname.match(/\/page\/(\d+)/)?.[1];
  if (!componentId || !pageId) return;
  const baseUrl = `/page/${pageId}/hubgadget/${componentId}`;

  let gifts: any[];
  let transactions: any[];
  try {
    [gifts, transactions] = await Promise.all([
      fetchActiveGifts(baseUrl),
      fetchTransactions(baseUrl),
    ]);
  } catch (error) {
    return;
  }
  if (!gifts.length) return;

  giftFrequency = null;
  giftFrequencies = {};
  loadedGiftIds = gifts
    .map((gift) => String(gift.id))
    .sort()
    .join(",");

  // Gifts and transactions share no ID, so each gift is matched to the
  // active recurring transactions charged on the same day of the month
  const labels = new Set<string>();
  let hasUnknownGift = false;
  for (const gift of gifts) {
    const frequencies = findGiftFrequencies(gift, transactions);
    // Not in the history yet (new gift, or set up outside EN), or same-day
    // gifts we couldn't tell apart: unknown
    const label =
      frequencies.size === 1 ? giftFrequencyLabels[[...frequencies][0]] : null;
    logger.log(
      `Gift ${gift.id} ($${gift.amount}, day ${gift.frequencyDay}, next ${
        gift.nextPaymentDate
          ? new Date(gift.nextPaymentDate).toISOString().slice(0, 10)
          : "-"
      }): ${frequencies.size ? [...frequencies].join("/") : "no match"} -> ${
        label ?? "recurring"
      }`
    );
    if (!label) {
      hasUnknownGift = true;
      continue;
    }
    giftFrequencies[String(gift.id)] = label;
    labels.add(label);
  }

  if (!hasUnknownGift && labels.size === 1) giftFrequency = [...labels][0];
  applyGiftFrequency();
};

// The frequencies are computed when the page loads. If the list of gifts
// changes after that (e.g. the donor cancels one), compute them again, so
// "recurring" can become "monthly" once the annual gift is gone. Each new
// list is refreshed only once, so a mismatch can't cause a request loop
const refreshGiftFrequency = (overlay: Element) => {
  const listedGiftIds = Array.from(
    overlay.querySelectorAll<HTMLElement>(
      ".en__hubPledge__list__item[data-recurringtxnid]"
    )
  )
    .map((item) => item.dataset.recurringtxnid as string)
    .sort()
    .join(",");
  if (
    !listedGiftIds ||
    !loadedGiftIds ||
    isLoadingGiftFrequency ||
    listedGiftIds === loadedGiftIds ||
    listedGiftIds === refreshedGiftIds
  ) {
    return;
  }
  refreshedGiftIds = listedGiftIds;
  loadGiftFrequency();
};

// The overlay title ("Manage my recurring gift") comes from the gadget label.
// On the edit screen it shows the frequency of the gift being edited, and on
// the list it goes back to the label for all gifts
const updateOverlayTitle = (overlay: Element) => {
  const title = overlay.querySelector<HTMLElement>(".en__hubOverlay__header h2");
  if (!title) return;
  // EN adds the h2 empty and fills it right after. Only keep the original
  // title once it has text, or the empty one would be written back for good
  if (!title.dataset.engridTitle) {
    if (!title.textContent) return;
    title.dataset.engridTitle = title.textContent;
  }
  const isEditing = !!overlay.querySelector(".en__hubPledge__state");
  const label =
    (isEditing && selectedGiftId && giftFrequencies[selectedGiftId]) ||
    giftFrequency;
  const original = title.dataset.engridTitle;
  const text = label
    ? original.replace(/recurring gift/g, `${label} gift`)
    : original;
  if (title.textContent !== text) title.textContent = text;
};

const updateOverlay = () => {
  // Not the "#huboverlay-manage-my-recurring-gift" id: ENgrid builds it from
  // the title, which changes to "monthly" (see applyGiftFrequency)
  const overlay = document.querySelector(
    ".en__hubOverlay--pledge .en__hubOverlay__popup"
  );
  if (!overlay) return;
  // Before the ask string, which can change the prefilled current amount
  if (isAutoOpenHub()) clarifyNewAmount(overlay);
  fillNewAmount(overlay);
  stripGiftCurrency(overlay);
  applyDynamicMonthlyAskString(overlay);
  addOtherCurrencySymbol(overlay);
  setUpdateCardLink(overlay);
  refreshGiftFrequency(overlay);
  updateOverlayTitle(overlay);
  replaceRecurringGift(overlay.querySelector(".en__hubPledge__list__header"));
  // "Manage your $50 recurring gift", for the gift being edited. Runs after
  // stripGiftCurrency, which looks for "recurring" to find the currency code
  replaceRecurringGift(
    overlay.querySelector(".en__hubPledge__panel--copy h2"),
    (selectedGiftId && giftFrequencies[selectedGiftId]) || giftFrequency
  );
};

export const supporterHubImprovements = () => {
  if (isAutoOpenHub()) {
    document.addEventListener("change", onAmountChange);
    document.addEventListener("input", onAmountChange);
  }
  // Remember the saved amount for [~new amount] on the confirmation screen
  document.addEventListener("click", onUpdateClick, true);
  // Remember which gift opens in the edit screen. Capture phase, so it runs
  // before EN swaps the list for the edit screen
  document.addEventListener(
    "click",
    (event) => {
      const item = (event.target as Element | null)?.closest<HTMLElement>(
        ".en__hubPledge__list__item"
      );
      if (item?.dataset.recurringtxnid) {
        selectedGiftId = item.dataset.recurringtxnid;
      }
    },
    true
  );
  // The overlay is injected/re-rendered by EN after load, so watch for it
  new MutationObserver(updateOverlay).observe(document.body, {
    childList: true,
    subtree: true,
  });
  updateOverlay();
  loadGiftFrequency();
};
