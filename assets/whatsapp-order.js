const STORAGE_KEY = "003-butchery.store.v1";

const PRODUCTS = Object.freeze({
  "kalahari-ribeye": {
    name: "Kalahari Dry-Aged Ribeye",
    price: 138,
    unit: "kg",
  },
  "grass-fed-sirloin": {
    name: "Grass-Fed Sirloin",
    price: 92,
    unit: "kg",
  },
  "kgalagadi-tbone": {
    name: "Kgalagadi T-Bone",
    price: 108,
    unit: "kg",
  },
  "whole-brisket": {
    name: "Whole Beef Brisket",
    price: 74,
    unit: "kg",
  },
  "beef-short-ribs": {
    name: "Beef Short Ribs",
    price: 86,
    unit: "kg",
  },
  "oak-smoked-ribs": {
    name: "Oak-Smoked Beef Ribs",
    price: 79,
    unit: "kg",
  },
  "seswaa-chuck": {
    name: "Seswaa Slow-Cook Chuck",
    price: 58,
    unit: "kg",
  },
  "braai-board": {
    name: "The 003 Braai Board",
    price: 149,
    unit: "box",
  },
});

const config = {
  number: "",
  businessName: "003 Butchery",
  currency: "P",
  ...(window.O3_WHATSAPP_CONFIG || {}),
};

const checkout = {
  root: null,
  opener: null,
  order: null,
  pointerHandled: false,
};

function money(value) {
  return `${config.currency}${value.toFixed(2)}`;
}

function quantity(value, unit) {
  return unit === "box" ? `${value} ×` : `${value}kg`;
}

function readStore() {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      cart: value.cart && typeof value.cart === "object" ? value.cart : {},
      preorders:
        value.preorders && typeof value.preorders === "object"
          ? value.preorders
          : {},
    };
  } catch {
    return { cart: {}, preorders: {} };
  }
}

function makeOrder() {
  const store = readStore();
  const items = Object.entries(store.cart)
    .map(([id, entry]) => {
      const product = PRODUCTS[id];
      const qty = Number(entry?.qty);
      if (!product || !Number.isFinite(qty) || qty <= 0) return null;

      return {
        id,
        ...product,
        qty,
        lineTotal: product.price * qty,
      };
    })
    .filter(Boolean);

  const reservations = Object.entries(store.preorders)
    .map(([id, entry]) => {
      const product = PRODUCTS[id];
      const qty = Number(entry?.qty);
      if (!product || !Number.isFinite(qty) || qty <= 0) return null;

      return {
        id,
        name: product.name,
        unit: product.unit,
        qty,
        batch: entry.batch || "next batch",
        customerName: entry.name || "",
      };
    })
    .filter(Boolean);

  return {
    items,
    reservations,
    total: items.reduce((sum, item) => sum + item.lineTotal, 0),
  };
}

function orderReference() {
  const date = new Date();
  const random = window.crypto
    .getRandomValues(new Uint16Array(1))[0]
    .toString(36)
    .padStart(3, "0")
    .toUpperCase();
  const stamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
    "-",
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
    String(date.getSeconds()).padStart(2, "0"),
  ].join("");

  return `003-${stamp}-${random}`;
}

function whatsappNumber() {
  return String(config.number || "").replace(/\D/g, "");
}

function buildMessage(order, details) {
  const reference = orderReference();
  const lines = [
    `*NEW ORDER — ${config.businessName}*`,
    `Reference: ${reference}`,
    `Name: ${details.name}`,
    `Collection: ${details.collection}`,
    "",
    "*Fresh cuts*",
    ...order.items.map(
      (item) =>
        `• ${item.name} — ${quantity(item.qty, item.unit)} — ${money(item.lineTotal)}`,
    ),
    `*Estimated total: ${money(order.total)}*`,
  ];

  if (order.reservations.length) {
    lines.push(
      "",
      "*Reserved batches*",
      ...order.reservations.map(
        (item) =>
          `• ${item.name} — ${quantity(item.qty, item.unit)} — ${item.batch}`,
      ),
    );
  }

  if (details.notes) {
    lines.push("", `Notes: ${details.notes}`);
  }

  lines.push(
    "",
    "Please confirm availability, final weight and collection time.",
  );

  return { reference, text: lines.join("\n") };
}

function createModal() {
  const root = document.createElement("div");
  root.className = "wa-checkout";
  root.hidden = true;
  root.innerHTML = `
    <button class="wa-checkout__backdrop" type="button" aria-label="Close WhatsApp checkout"></button>
    <section class="wa-checkout__card" role="dialog" aria-modal="true" aria-labelledby="wa-checkout-title">
      <header class="wa-checkout__header">
        <div>
          <span class="wa-checkout__kicker">Order on WhatsApp</span>
          <h2 id="wa-checkout-title">Check the block, then send</h2>
          <p>We’ll confirm final weight, availability and collection time in WhatsApp.</p>
        </div>
        <button class="wa-checkout__close" type="button" aria-label="Close checkout">×</button>
      </header>
      <form class="wa-checkout__form" novalidate>
        <div class="wa-checkout__summary" aria-live="polite"></div>
        <label class="wa-checkout__field">
          <span>Your name</span>
          <input name="name" type="text" autocomplete="name" placeholder="e.g. Naledi M." required minlength="2">
          <small class="wa-checkout__error">Please add your name.</small>
        </label>
        <label class="wa-checkout__field">
          <span>Collection</span>
          <select name="collection" required>
            <option value="">Choose a collection day</option>
            <option value="Today">Today</option>
            <option value="Tomorrow">Tomorrow</option>
            <option value="This weekend">This weekend</option>
            <option value="Please suggest a time">Please suggest a time</option>
          </select>
          <small class="wa-checkout__error">Choose when you would like to collect.</small>
        </label>
        <label class="wa-checkout__field">
          <span>Cutting instructions or notes <em>optional</em></span>
          <textarea name="notes" rows="3" maxlength="300" placeholder="Steak thickness, portion sizes, collection note…"></textarea>
        </label>
        <p class="wa-checkout__setup" hidden>
          Add your approved Twilio WhatsApp sender to <code>assets/whatsapp-config.js</code> before accepting orders.
        </p>
        <button class="wa-checkout__send" type="submit">
          Continue to WhatsApp
          <span aria-hidden="true">↗</span>
        </button>
        <p class="wa-checkout__fineprint">WhatsApp will open with your order ready to send. Nothing is submitted until you tap Send there.</p>
      </form>
    </section>
  `;

  document.body.append(root);
  checkout.root = root;

  root
    .querySelector(".wa-checkout__backdrop")
    .addEventListener("click", closeCheckout);
  root
    .querySelector(".wa-checkout__close")
    .addEventListener("click", closeCheckout);
  root
    .querySelector(".wa-checkout__form")
    .addEventListener("submit", submitCheckout);

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeCheckout();
  });
}

function renderSummary(order) {
  const itemRows = order.items
    .map(
      (item) => `
        <li>
          <span>${escapeHtml(item.name)} · ${quantity(item.qty, item.unit)}</span>
          <strong>${money(item.lineTotal)}</strong>
        </li>`,
    )
    .join("");

  const reservationNote = order.reservations.length
    ? `<p>Plus ${order.reservations.length} batch reservation${order.reservations.length === 1 ? "" : "s"}.</p>`
    : "";

  checkout.root.querySelector(".wa-checkout__summary").innerHTML = `
    <ul>${itemRows}</ul>
    <div><span>Estimated total</span><strong>${money(order.total)}</strong></div>
    ${reservationNote}
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function openCheckout(opener) {
  const order = makeOrder();
  if (!order.items.length) return;

  if (!checkout.root) createModal();
  checkout.order = order;
  checkout.opener = opener;
  renderSummary(order);

  const firstReservation = Object.values(readStore().preorders)[0];
  const nameInput = checkout.root.querySelector('[name="name"]');
  if (!nameInput.value && firstReservation?.name) {
    nameInput.value = firstReservation.name;
  }

  const configured = Boolean(whatsappNumber());
  checkout.root.querySelector(".wa-checkout__setup").hidden = configured;
  checkout.root.querySelector(".wa-checkout__send").disabled = !configured;

  checkout.root.hidden = false;
  document.body.classList.add("wa-checkout-open");
  window.setTimeout(() => nameInput.focus(), 0);
}

function closeCheckout() {
  if (!checkout.root || checkout.root.hidden) return;
  checkout.root.hidden = true;
  document.body.classList.remove("wa-checkout-open");
  checkout.opener?.focus();
}

function submitCheckout(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.name;
  const collection = form.elements.collection;
  const validName = name.value.trim().length >= 2;
  const validCollection = Boolean(collection.value);

  name.closest(".wa-checkout__field").classList.toggle("is-invalid", !validName);
  collection
    .closest(".wa-checkout__field")
    .classList.toggle("is-invalid", !validCollection);

  if (!validName || !validCollection || !whatsappNumber()) {
    (!validName ? name : collection).focus();
    return;
  }

  const message = buildMessage(checkout.order, {
    name: name.value.trim(),
    collection: collection.value,
    notes: form.elements.notes.value.trim(),
  });
  const url = `https://wa.me/${whatsappNumber()}?text=${encodeURIComponent(message.text)}`;

  window.localStorage.setItem(
    "003-butchery.pending-whatsapp-order",
    JSON.stringify({
      reference: message.reference,
      createdAt: new Date().toISOString(),
      order: checkout.order,
    }),
  );

  window.location.assign(url);
}

function orderButtonFromEvent(event) {
  return event
    .composedPath()
    .find(
      (node) =>
        node instanceof HTMLButtonElement &&
        (node.dataset.whatsappOrderWired === "true" ||
          node.textContent.includes("Send order to the counter")),
    );
}

function handleOrderButton(event) {
  if (checkout.pointerHandled && event.type === "click") {
    checkout.pointerHandled = false;
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }

  const button = orderButtonFromEvent(event);
  if (!button) return;

  checkout.pointerHandled = event.type === "pointerdown";
  event.preventDefault();
  event.stopImmediatePropagation();
  openCheckout(button);
}

function wireOrderButtons(root = document) {
  const buttons = root.querySelectorAll?.("button") || [];
  buttons.forEach((button) => {
    if (
      button.dataset.whatsappOrderWired ||
      !button.textContent.includes("Send order to the counter")
    ) {
      return;
    }

    button.dataset.whatsappOrderWired = "true";
  });
}

function createWhatsAppInfo() {
  if (document.querySelector("#whatsapp-ordering")) return;

  const shop = document.querySelector("#shop");
  if (!shop) return;

  const section = document.createElement("section");
  section.id = "whatsapp-ordering";
  section.className = "wa-info";
  section.setAttribute("aria-labelledby", "whatsapp-ordering-title");
  section.innerHTML = `
    <div class="wa-info__inner">
      <header class="wa-info__intro">
        <span class="wa-info__kicker">
          <span class="wa-info__pulse" aria-hidden="true"></span>
          WhatsApp ordering · now live
        </span>
        <h2 id="whatsapp-ordering-title">Build it here.<br>Confirm it in WhatsApp.</h2>
        <p>
          Choose your cuts on the site, then send the whole order to our counter
          in one WhatsApp message. No screenshots, no retyping, no online payment.
        </p>
        <a class="wa-info__cta" href="#shop">
          Shop cuts & start an order
          <span aria-hidden="true">↗</span>
        </a>
      </header>

      <ol class="wa-info__steps" aria-label="How WhatsApp ordering works">
        <li>
          <span class="wa-info__number">01</span>
          <div>
            <h3>Fill your basket</h3>
            <p>Pick the cuts and quantities you want from today’s counter.</p>
          </div>
        </li>
        <li>
          <span class="wa-info__number">02</span>
          <div>
            <h3>Send it in WhatsApp</h3>
            <p>Add your name, collection day and any cutting instructions. We prepare the message for you.</p>
          </div>
        </li>
        <li>
          <span class="wa-info__number">03</span>
          <div>
            <h3>We confirm, you collect</h3>
            <p>The counter confirms availability, final weight, total and collection time before we cut.</p>
          </div>
        </li>
      </ol>

      <footer class="wa-info__assurances" aria-label="WhatsApp ordering details">
        <span>Pay at collection</span>
        <span>Final weight confirmed</span>
        <span>Cut fresh for you</span>
      </footer>
    </div>
  `;

  shop.insertAdjacentElement("afterend", section);
}

document.addEventListener(
  "pointerdown",
  handleOrderButton,
  true,
);
document.addEventListener(
  "click",
  handleOrderButton,
  true,
);

wireOrderButtons();
new MutationObserver(() => {
  wireOrderButtons();
  createWhatsAppInfo();
}).observe(document.body, {
  childList: true,
  subtree: true,
});
createWhatsAppInfo();
document.documentElement.dataset.whatsappOrdering = "ready";
