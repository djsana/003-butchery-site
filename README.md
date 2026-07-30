# 003 Butchery — live site

Built static site for **003 Butchery**, served via GitHub Pages.
Source code lives in a separate private repository; this repo contains only the
compiled output of `npm run build`.

Live: https://djsana.github.io/003-butchery-site/

## WhatsApp ordering with Twilio

The demo supports two customer journeys:

- Connected customers can build a basket on the website and open a complete,
  prefilled order in WhatsApp.
- Customers with WhatsApp-only bundles can send `Hi` directly in WhatsApp,
  browse a numbered product menu, build a basket, and check out without opening
  the website.

The WhatsApp conversation asks for the product, quantity, customer name and
collection day before returning an order reference. Temporary baskets are kept
in Twilio Sync for 24 hours. The session key is a one-way hash rather than the
customer's phone number.

### 1. Configure the website

Edit `assets/whatsapp-config.js` and set `number` to the approved Twilio
WhatsApp sender in E.164 format:

```js
window.O3_WHATSAPP_CONFIG = Object.freeze({
  number: "+13185018101",
  businessName: "003 Butchery",
  currency: "P",
});
```

This demo is configured to use the account's online WhatsApp sender,
`+13185018101`, so customers do not need to join Twilio's Sandbox. The Sandbox
remains useful for development but should not be advertised to public customers.

### 2. Twilio demo resources

The demo account currently has:

- the online WhatsApp sender `+13185018101`, with its inbound webhook set to
  `POST` to the ordering Function;
- a dedicated Sync service and `whatsapp-order-sessions` map;
- a protected Node.js 22 Function deployed at
  `https://o3-butchery-whatsapp-3045-demo.twil.io/whatsapp-order`.

To deploy the same setup in another Twilio account:

1. Create a Twilio Sync service and a Sync Map with the unique name
   `whatsapp-order-sessions`.
2. Copy `twilio/.env.example` to `twilio/.env` and set `SYNC_SERVICE_SID`.
3. Install the Serverless Toolkit:
   `twilio plugins:install @twilio-labs/plugin-serverless`.
4. Deploy with:
   `twilio serverless:deploy --cwd twilio --env .env --environment demo --runtime node22 --no-assets`.
5. In **Twilio Console → Messaging → Senders → WhatsApp senders**, edit the
   sender and set **Webhook URL for incoming messages** to the deployed
   protected Function URL. Choose `HTTP Post` and save. For Sandbox testing,
   configure the same URL under **Try it out → Send a WhatsApp message →
   Sandbox settings** instead.

The public GitHub Pages site contains no Account SID, Auth Token, API key, or
other Twilio credential. Secrets belong only in Twilio Functions environment
variables.

### 3. Demo script

1. On the demo phone, send `Hi` to `+13185018101`.
2. Reply `1`, then `2kg`.
3. Reply `CHECKOUT`, send a customer name, then reply `2` for tomorrow.
4. Reply `CONFIRM` and check that an `003-...` order reference is returned.

Other useful commands are `MENU`, `BASKET`, `ADD`, and `CANCEL`.

Run the local conversation test with:

```sh
node twilio/test/whatsapp-order.test.js
```

### 4. Production readiness

- Register and approve a production WhatsApp sender through Twilio.
- Give counter staff access to the Twilio inbox/agent workflow used to handle
  inbound messages.
- Create approved WhatsApp templates before sending business-initiated messages
  outside the 24-hour customer service window.
- Update batch dates and product prices in the private source project, rebuild,
  then keep the catalog in `assets/whatsapp-order.js` in sync until this module
  is moved into the React source.

Twilio references:

- [Send and receive WhatsApp messages](https://www.twilio.com/docs/whatsapp/quickstart)
- [WhatsApp inbound webhooks and customer service window](https://www.twilio.com/docs/whatsapp/api)
- [Twilio Functions](https://www.twilio.com/docs/serverless/functions-assets/functions)
