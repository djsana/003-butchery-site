const crypto = require("crypto");

const SESSION_TTL_SECONDS = 24 * 60 * 60;
const MAP_NAME = "whatsapp-order-sessions";

const PRODUCTS = [
  { id: 1, name: "Kalahari Dry-Aged Ribeye", price: 138, unit: "kg" },
  { id: 2, name: "Grass-Fed Sirloin", price: 92, unit: "kg" },
  { id: 3, name: "Kgalagadi T-Bone", price: 108, unit: "kg" },
  { id: 4, name: "Whole Beef Brisket", price: 74, unit: "kg" },
  { id: 5, name: "Beef Short Ribs", price: 86, unit: "kg" },
  { id: 6, name: "Oak-Smoked Beef Ribs", price: 79, unit: "kg" },
  { id: 7, name: "Seswaa Slow-Cook Chuck", price: 58, unit: "kg" },
  { id: 8, name: "The 003 Braai Board", price: 149, unit: "box" },
];

function freshSession() {
  return { stage: "menu", cart: [], pendingProductId: null };
}

function sessionKey(from) {
  return crypto
    .createHash("sha256")
    .update(String(from || "anonymous"))
    .digest("hex")
    .slice(0, 32);
}

function productMenu() {
  return [
    "*003 BUTCHERY — WHATSAPP ORDERS*",
    "",
    ...PRODUCTS.map(
      (product) =>
        `${product.id}. ${product.name} — P${product.price}/${product.unit}`,
    ),
    "",
    "Reply with an item number (1–8).",
    "You can type *MENU* anytime, or *CANCEL* to clear your order.",
  ].join("\n");
}

function parseQuantity(body, unit) {
  const match = body.replace(",", ".").match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;

  const quantity = Number(match[1]);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (unit === "box" && !Number.isInteger(quantity)) return null;
  if (quantity > (unit === "box" ? 20 : 50)) return null;
  return quantity;
}

function formatQuantity(quantity, unit) {
  return unit === "box"
    ? `${quantity} box${quantity === 1 ? "" : "es"}`
    : `${quantity}kg`;
}

function basketSummary(session) {
  if (!session.cart.length) return "Your basket is empty.";

  const lines = session.cart.map((item) => {
    const product = PRODUCTS.find((entry) => entry.id === item.productId);
    const lineTotal = product.price * item.quantity;
    return `• ${product.name} — ${formatQuantity(item.quantity, product.unit)} — P${lineTotal.toFixed(2)}`;
  });
  const total = session.cart.reduce((sum, item) => {
    const product = PRODUCTS.find((entry) => entry.id === item.productId);
    return sum + product.price * item.quantity;
  }, 0);

  return [
    "*YOUR BASKET*",
    ...lines,
    `*Estimated total: P${total.toFixed(2)}*`,
  ].join("\n");
}

function orderReference() {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const random = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `003-${stamp}-${random}`;
}

function normalizeCollection(body) {
  const value = body.trim().toLowerCase();
  if (value === "1" || value.includes("today")) return "Today";
  if (value === "2" || value.includes("tomorrow")) return "Tomorrow";
  if (value === "3" || value.includes("weekend")) return "This weekend";
  return null;
}

async function getStore(context, from) {
  if (!context.SYNC_SERVICE_SID) {
    throw new Error("SYNC_SERVICE_SID is not configured");
  }

  const client = context.getTwilioClient();
  const map = client.sync.v1
    .services(context.SYNC_SERVICE_SID)
    .syncMaps(MAP_NAME);
  const key = sessionKey(from);

  try {
    const item = await map.syncMapItems(key).fetch();
    return { key, map, session: { ...freshSession(), ...item.data } };
  } catch (error) {
    if (error.status !== 404 && error.code !== 20404) throw error;
    return { key, map, session: freshSession() };
  }
}

async function saveSession(store) {
  const params = {
    data: store.session,
    ttl: SESSION_TTL_SECONDS,
  };

  try {
    await store.map.syncMapItems(store.key).update(params);
  } catch (error) {
    if (error.status !== 404 && error.code !== 20404) throw error;
    await store.map.syncMapItems.create({
      key: store.key,
      ...params,
    });
  }
}

function addToCart(session, productId, quantity) {
  const existing = session.cart.find((item) => item.productId === productId);
  if (existing) {
    existing.quantity += quantity;
  } else {
    session.cart.push({ productId, quantity });
  }
}

async function handleMessage(store, rawBody) {
  const body = rawBody.trim();
  const command = body.toLowerCase();
  const session = store.session;

  if (!body || /^(hi|hello|dumela|start|menu)$/i.test(body)) {
    session.stage = "menu";
    session.pendingProductId = null;
    await saveSession(store);
    return productMenu();
  }

  if (command === "cancel" || command === "clear") {
    store.session = freshSession();
    await saveSession(store);
    return [
      "Your order has been cleared.",
      "",
      productMenu(),
    ].join("\n");
  }

  if (command === "basket" || command === "cart") {
    return [
      basketSummary(session),
      "",
      session.cart.length
        ? "Reply *ADD* for another item or *CHECKOUT* to continue."
        : "Reply *MENU* to choose an item.",
    ].join("\n");
  }

  if (command === "add") {
    session.stage = "menu";
    session.pendingProductId = null;
    await saveSession(store);
    return productMenu();
  }

  if (command === "checkout") {
    if (!session.cart.length) {
      return "Your basket is empty. Reply *MENU* to choose an item.";
    }
    session.stage = "name";
    await saveSession(store);
    return `${basketSummary(session)}\n\nWhat name should we put on the order?`;
  }

  if (session.stage === "menu") {
    const productId = Number(command);
    const product = PRODUCTS.find((entry) => entry.id === productId);
    if (!product) {
      return `I did not recognise that item.\n\n${productMenu()}`;
    }

    session.stage = "quantity";
    session.pendingProductId = product.id;
    await saveSession(store);
    return product.unit === "box"
      ? `How many *${product.name}* boxes would you like? Reply with a whole number, for example *1*.`
      : `How many kilograms of *${product.name}* would you like? Reply, for example, *1kg* or *2.5kg*.`;
  }

  if (session.stage === "quantity") {
    const product = PRODUCTS.find(
      (entry) => entry.id === session.pendingProductId,
    );
    if (!product) {
      session.stage = "menu";
      await saveSession(store);
      return productMenu();
    }

    const quantity = parseQuantity(body, product.unit);
    if (!quantity) {
      return product.unit === "box"
        ? "Please reply with a whole number of boxes, for example *1*."
        : "Please reply with the weight in kilograms, for example *1kg* or *2.5kg*.";
    }

    addToCart(session, product.id, quantity);
    session.stage = "basket";
    session.pendingProductId = null;
    await saveSession(store);
    return `${basketSummary(session)}\n\nReply *ADD* for another item or *CHECKOUT* to continue.`;
  }

  if (session.stage === "basket") {
    return `${basketSummary(session)}\n\nReply *ADD* for another item or *CHECKOUT* to continue.`;
  }

  if (session.stage === "name") {
    if (body.length < 2 || body.length > 80) {
      return "Please send the name for this order (2–80 characters).";
    }
    session.customerName = body;
    session.stage = "collection";
    await saveSession(store);
    return [
      `Thanks, ${body}. When would you like to collect?`,
      "",
      "1. Today",
      "2. Tomorrow",
      "3. This weekend",
    ].join("\n");
  }

  if (session.stage === "collection") {
    const collection = normalizeCollection(body);
    if (!collection) {
      return "Please reply *1* for today, *2* for tomorrow, or *3* for this weekend.";
    }
    session.collection = collection;
    session.stage = "confirm";
    await saveSession(store);
    return [
      basketSummary(session),
      "",
      `Name: ${session.customerName}`,
      `Collection: ${session.collection}`,
      "",
      "Reply *CONFIRM* to send this order to the counter, or *CANCEL*.",
    ].join("\n");
  }

  if (session.stage === "confirm") {
    if (command !== "confirm") {
      return "Reply *CONFIRM* to send the order, or *CANCEL* to clear it.";
    }

    const reference = orderReference();
    const summary = basketSummary(session);
    store.session = freshSession();
    await saveSession(store);
    return [
      `*ORDER RECEIVED — ${reference}*`,
      "",
      summary,
      "",
      `Name: ${session.customerName}`,
      `Collection: ${session.collection}`,
      "",
      "The counter will confirm availability, final weight and collection time here shortly.",
    ].join("\n");
  }

  store.session = freshSession();
  await saveSession(store);
  return productMenu();
}

exports.handler = async function whatsappOrder(context, event, callback) {
  const response = new Twilio.twiml.MessagingResponse();

  try {
    const store = await getStore(context, event.From);
    const reply = await handleMessage(store, String(event.Body || ""));
    response.message(reply);
    return callback(null, response);
  } catch (error) {
    console.error("WhatsApp order handler failed", error);
    response.message(
      "Sorry, we could not update your order just now. Please try again, or send *MENU* to restart.",
    );
    return callback(null, response);
  }
};

exports._test = {
  MAP_NAME,
  PRODUCTS,
  basketSummary,
  handleMessage,
  parseQuantity,
  sessionKey,
};
