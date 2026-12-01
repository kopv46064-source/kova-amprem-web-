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

  const secretKey = (process.env.KOVA_SECRET_KEY || "").trim();
  if (!secretKey) {
    return res.status(503).json({
      ok: false,
      message: "Server terkunci: KOVA_SECRET_KEY belum diatur di Vercel"
    });
  }

  const clientKey = String(req.headers["x-kova-key"] || "").trim();
  if (!clientKey || clientKey !== secretKey) {
    return res.status(401).json({
      ok: false,
      message: "Akses ditolak: Kunci rahasia tidak valid"
    });
  }

  const { action } = req.query;

  if (action === "auth") {
    return res.status(200).json({ ok: true, message: "Akses dibuka" });
  }

  if (!["send-link", "verify-link"].includes(action)) {
    return res.status(400).json({ ok: false, message: "Endpoint tidak valid" });
  }

  const rawList = process.env.UPSTREAM_API_URLS || process.env.UPSTREAM_API_URL || DEFAULT_UPSTREAM;
  const upstreams = rawList
    .split(",")
    .map((u) => u.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const payload = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  let lastStatus = 502;
  let lastData = { ok: false, message: "Semua server inti sedang penuh atau tidak merespons" };

  for (const upstreamBase of upstreams) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    try {
      const upstreamRes = await fetch(`${upstreamBase}/${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json, text/plain, */*",
          "Origin": "https://amprem-generator-vell.netlify.app",
          "Referer": "https://amprem-generator-vell.netlify.app/",
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36"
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

      lastStatus = upstreamRes.status;
      lastData = data;

      const msgStr = JSON.stringify(data);
      const isQuotaOrRateLimited =
        upstreamRes.status === 429 ||
        upstreamRes.status >= 500 ||
        /QUOTA_EXCEEDED|TOO_MANY_ATTEMPTS/i.test(msgStr);

      if (!isQuotaOrRateLimited) {
        return res.status(upstreamRes.status).json(data);
      }
    } catch (err) {
      clearTimeout(timeout);
      const isTimeout = err?.name === "AbortError";
      lastStatus = 502;
      lastData = {
        ok: false,
        message: isTimeout
          ? "Koneksi ke server inti timeout (>9 detik). Coba ulangi beberapa saat lagi."
          : `Gagal terhubung ke server inti: ${err.message}`
      };
    }
  }

  return res.status(lastStatus).json(lastData);
}
