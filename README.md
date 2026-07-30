# 003 Butchery — live site

Built static site for **003 Butchery**, served via GitHub Pages.
Source code lives in a separate private repository; this repo contains only the
compiled output of `npm run build`.

Live: https://djsana.github.io/003-butchery-site/

## WhatsApp ordering with Twilio

The order button now opens a checkout sheet, builds a readable order from the
existing cart, and opens WhatsApp with that order addressed to the configured
Twilio WhatsApp sender. Because the customer sends the first message, Twilio can
reply inside WhatsApp's 24-hour customer service window without an outbound
message template.

### 1. Configure the website

Edit `assets/whatsapp-config.js` and set `number` to the approved Twilio
WhatsApp sender in E.164 format:

```js
window.O3_WHATSAPP_CONFIG = Object.freeze({
  number: "+2677XXXXXXX",
  businessName: "003 Butchery",
  currency: "P",
});
```

For development, use Twilio's WhatsApp Sandbox sender, `+14155238886`. Every
test device must first join the Sandbox using the join phrase shown in Twilio
Console. Do not use the Sandbox for public customers.

### 2. Deploy the inbound Twilio Function

1. In Twilio Console, create a Functions service.
2. Create `/whatsapp-order` as a **Protected** Function.
3. Paste in `twilio/functions/whatsapp-order.protected.js` and deploy it.
4. In the WhatsApp Sandbox settings (testing) or WhatsApp Sender settings
   (production), set **When a message comes in** to the deployed Function URL
   and use `POST`.
5. Send a test order. The Function replies with the order reference and tells
   the customer that the counter will confirm it.

The public GitHub Pages site contains no Account SID, Auth Token, API key, or
other Twilio credential. Secrets belong only in Twilio Functions environment
variables.

### 3. Production readiness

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
