/**
 * Twilio WhatsApp inbound webhook.
 *
 * Deploy this as a protected Twilio Function and set it as the incoming
 * message webhook for the WhatsApp Sandbox or production sender.
 */
exports.handler = async function whatsappOrder(context, event, callback) {
  const response = new Twilio.twiml.MessagingResponse();
  const body = String(event.Body || "").trim();
  const orderMatch = body.match(/Reference:\s*(003-[A-Z0-9-]+)/i);

  if (!body) {
    response.message(
      "We received an empty message. Please return to the 003 Butchery site and send your order again.",
    );
    return callback(null, response);
  }

  if (body.includes("NEW ORDER") && orderMatch) {
    response.message(
      `Thanks — we received order ${orderMatch[1].toUpperCase()}. The counter will confirm availability, final weight and collection time here shortly.`,
    );
    return callback(null, response);
  }

  response.message(
    "Dumela! To place an order, build your basket on the 003 Butchery website and choose “Send order to the counter”.",
  );
  return callback(null, response);
};
