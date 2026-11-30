// Isi URL dasar API satriadeveloperz kamu di sini (atau lewat Env Variable SATRIA_API_URL di Vercel)
const TARGET_API_BASE = (process.env.SATRIA_API_URL || 'URL_API_SATRIADEVELOPERZ_KAMU').replace(/\/+$/, '');

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-kova-key');

  if (req.method === 'OPTIONS') return res.status(200).end();

  // 1. Validasi Kunci Gerbang KovaStore
  const serverKey = (process.env.KOVA_SECRET_KEY || '').trim();
  const clientKey = (req.headers['x-kova-key'] || req.query.key || '').trim();

  if (serverKey && clientKey !== serverKey) {
    return res.status(401).json({ ok: false, error: 'Kunci akses ditolak!' });
  }

  const { action } = req.query;

  // 2. Loloskan rute pembuka gembok dari index.html
  if (!action || action === 'auth' || action === 'check' || action === 'unlock') {
    return res.status(200).json({ ok: true, unlocked: true, message: 'Gerbang terbuka' });
  }

  // 3. Teruskan (Relay) request langsung ke server satriadeveloperz
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const targetUrl = `${TARGET_API_BASE}/${action}`;

    const upstream = await fetch(targetUrl, {
      method: req.method === 'GET' ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      ...(req.method !== 'GET' ? { body: JSON.stringify(body) } : {}),
    });

    const rawText = await upstream.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { ok: upstream.ok, raw: rawText };
    }

    return res.status(upstream.status).json(data);
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'Gagal terhubung ke server upstream',
      detail: err.message,
    });
  }
}
