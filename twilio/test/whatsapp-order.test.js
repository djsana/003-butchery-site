const assert = require("assert");

class MessagingResponse {
  constructor() {
    this.messages = [];
  }

  message(value) {
    this.messages.push(value);
  }
}

global.Twilio = { twiml: { MessagingResponse } };

const { handler, _test } = require("../functions/whatsapp-order.protected");

function createContext() {
  const items = new Map();
  const map = {
    syncMapItems(key) {
      return {
        async fetch() {
          if (!items.has(key)) {
            const error = new Error("not found");
            error.status = 404;
            throw error;
          }
          return { data: items.get(key) };
        },
        async update({ data }) {
          if (!items.has(key)) {
            const error = new Error("not found");
            error.status = 404;
            throw error;
          }
          items.set(key, structuredClone(data));
        },
      };
    },
  };
  map.syncMapItems.create = async ({ key, data }) => {
    items.set(key, structuredClone(data));
  };

  return {
    SYNC_SERVICE_SID: "IS_test",
    getTwilioClient() {
      return {
        sync: {
          v1: {
            services() {
              return {
                syncMaps() {
                  return map;
                },
              };
            },
          },
        },
      };
    },
  };
}

function send(context, body) {
  return new Promise((resolve, reject) => {
    handler(
      context,
      { From: "whatsapp:+26770000000", Body: body },
      (error, response) => {
        if (error) return reject(error);
        return resolve(response.messages[0]);
      },
    );
  });
}

async function run() {
  assert.equal(_test.parseQuantity("2.5kg", "kg"), 2.5);
  assert.equal(_test.parseQuantity("1", "box"), 1);
  assert.equal(_test.parseQuantity("1.5", "box"), null);
  assert.equal(
    _test.sessionKey("whatsapp:+26770000000").includes("26770000000"),
    false,
  );

  const context = createContext();
  assert.match(await send(context, "Hi"), /WHATSAPP ORDERS/);
  assert.match(await send(context, "1"), /How many kilograms/);
  assert.match(await send(context, "2kg"), /Estimated total: P276.00/);
  assert.match(await send(context, "checkout"), /What name/);
  assert.match(await send(context, "Naledi"), /When would you like to collect/);
  assert.match(await send(context, "2"), /Collection: Tomorrow/);
  assert.match(await send(context, "confirm"), /ORDER RECEIVED/);
  assert.match(await send(context, "basket"), /basket is empty/i);

  console.log("WhatsApp ordering tests passed");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
