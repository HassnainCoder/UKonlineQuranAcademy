// Stripe Checkout API. The browser may create a session for an invoice visible to the signed-in user;
// only a verified, paid Stripe session matching the invoice can mark it paid.
module.exports = async (req, res) => {
  const {
    STRIPE_SECRET_KEY: stripeKey,
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_KEY: serviceKey,
    APP_URL: configuredAppUrl
  } = process.env;

  if (!stripeKey || !supabaseUrl || !anonKey || !serviceKey) {
    return res.status(503).json({ error: "Payment service is not configured" });
  }

  const stripe = async (path, options = {}) => {
    const response = await fetch("https://api.stripe.com/v1/" + path, {
      ...options,
      headers: {
        Authorization: "Bearer " + stripeKey,
        "Content-Type": "application/x-www-form-urlencoded"
      }
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error?.message || "Stripe request failed");
      error.status = response.status;
      throw error;
    }
    return data;
  };

  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json"
  };

  try {
    if (req.method === "GET") {
      const sessionId = String(req.query?.session_id || "");
      if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
        return res.status(400).json({ error: "Invalid checkout session" });
      }

      const session = await stripe("checkout/sessions/" + encodeURIComponent(sessionId));
      if (session.mode !== "payment" || session.payment_status !== "paid" || !session.client_reference_id) {
        return res.status(200).json({ paid: false });
      }

      const invoiceResponse = await fetch(
        `${supabaseUrl}/rest/v1/invoices?select=id,amount,currency,status&id=eq.${encodeURIComponent(session.client_reference_id)}`,
        { headers: serviceHeaders }
      );
      if (!invoiceResponse.ok) {
        return res.status(502).json({ error: "Could not verify invoice" });
      }
      const invoices = await invoiceResponse.json();
      const invoice = invoices[0];
      if (!invoice) return res.status(404).json({ error: "Invoice not found" });

      const expectedAmount = Math.round(Number(invoice.amount) * 100);
      const matches = Number.isSafeInteger(expectedAmount)
        && expectedAmount > 0
        && Number(session.amount_total) === expectedAmount
        && String(session.currency).toLowerCase() === String(invoice.currency).toLowerCase()
        && (!session.metadata?.invoice_id || session.metadata.invoice_id === invoice.id);

      if (!matches) {
        return res.status(409).json({ error: "Payment does not match this invoice" });
      }

      if (invoice.status !== "paid") {
        const updateResponse = await fetch(
          `${supabaseUrl}/rest/v1/invoices?id=eq.${encodeURIComponent(invoice.id)}&status=in.(unpaid,pending)`,
          {
            method: "PATCH",
            headers: { ...serviceHeaders, Prefer: "return=minimal" },
            body: JSON.stringify({
              status: "paid",
              method: "stripe",
              reference: session.id,
              paid_at: new Date().toISOString()
            })
          }
        );
        if (!updateResponse.ok) {
          return res.status(502).json({ error: "Could not update invoice" });
        }
      }

      return res.status(200).json({ paid: true });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed" });
    }

    const authorization = req.headers.authorization || "";
    if (!/^Bearer\s+\S+$/i.test(authorization)) {
      return res.status(401).json({ error: "Login required" });
    }

    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization }
    });
    if (!userResponse.ok) return res.status(401).json({ error: "Login required" });

    const invoiceId = String(req.body?.invoice_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invoiceId)) {
      return res.status(400).json({ error: "Invalid invoice" });
    }

    // Read with the user's JWT so Supabase RLS enforces student/parent access.
    const invoiceResponse = await fetch(
      `${supabaseUrl}/rest/v1/invoices?select=id,amount,currency,period,status&id=eq.${encodeURIComponent(invoiceId)}`,
      { headers: { apikey: anonKey, Authorization: authorization } }
    );
    if (!invoiceResponse.ok) return res.status(502).json({ error: "Could not load invoice" });
    const invoices = await invoiceResponse.json();
    const invoice = invoices[0];
    if (!invoice || !["unpaid", "pending"].includes(invoice.status)) {
      return res.status(404).json({ error: "Unpaid invoice not found" });
    }

    const amount = Math.round(Number(invoice.amount) * 100);
    const currency = String(invoice.currency || "").toLowerCase();
    if (!Number.isSafeInteger(amount) || amount < 50 || !/^[a-z]{3}$/.test(currency)) {
      return res.status(400).json({ error: "Invoice amount or currency is invalid" });
    }

    // Never trust the incoming Origin header to choose the post-payment redirect.
    const appUrl = configuredAppUrl || "https://ukonlinequranacademy.vercel.app";
    let safeAppUrl;
    try {
      safeAppUrl = new URL(appUrl);
      if (safeAppUrl.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      return res.status(503).json({ error: "APP_URL must be a valid HTTPS URL" });
    }

    const form = new URLSearchParams({
      mode: "payment",
      client_reference_id: invoice.id,
      "metadata[invoice_id]": invoice.id,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": currency,
      "line_items[0][price_data][unit_amount]": String(amount),
      "line_items[0][price_data][product_data][name]": `Quran Academy fee ${invoice.period || ""}`,
      success_url: `${safeAppUrl.origin}/?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${safeAppUrl.origin}/#/app`
    });

    const session = await stripe("checkout/sessions", { method: "POST", body: form });
    if (!session.url) return res.status(502).json({ error: "Could not create checkout session" });
    return res.status(200).json({ url: session.url });
  } catch (error) {
    return res.status(502).json({ error: "Payment provider request failed" });
  }
};
