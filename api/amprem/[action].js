const DEFAULT_UPSTREAM = "https://satriam.satriadeveloperz.workers.dev/api/satriam";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-kova-key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Gunakan metode POST" });
  }

  const secretKey = process.env.KOVA_SECRET_KEY;
  if (secretKey && req.headers["x-kova-key"] !== secretKey) {
    return res.status(401).json({ ok: false, message: "Akses ditolak: API Key tidak valid" });
  }

  const { action } = req.query;
  if (!["send-link", "verify-link"].includes(action)) {
    return res.status(400).json({ ok: false, message: "Endpoint tidak valid" });
  }

  const upstreamBase = (process.env.UPSTREAM_API_URL || DEFAULT_UPSTREAM).replace(/\/+$/, "");
  const payload = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const upstreamRes = await fetch(`${upstreamBase}/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://amprem-generator-vell.netlify.app",
        "Referer": "https://amprem-generator-vell.netlify.app/",
        "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
      },
      body: payload,
      signal: controller.signal
    });

    clearTimeout(timeout);

    const rawText = await upstreamRes.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = {
        ok: upstreamRes.ok,
        message: rawText || `Server inti merespons status ${upstreamRes.status}`
      };
    }

    return res.status(upstreamRes.status).json(data);
  } catch (err) {
    const isTimeout = err.name === "AbortError";
    return res.status(502).json({
      ok: false,
      message: isTimeout
        ? "Koneksi ke server inti timeout (lebih dari 20 detik)"
        : `Gagal terhubung ke server inti: ${err.message}`
    });
  }
}
