const FIREBASE_API_KEY = 'AIzaSyDrZ9jr_Y16ltSBqsQR5IH6I04FRga6Ki0';
const ANDROID_PACKAGE = 'com.alightcreative.motion';
const IDENTITY_TOOLKIT_BASE = 'https://identitytoolkit.googleapis.com/v1';
const DEFAULT_EMAIL = 'Ukidasuki495@gmail.com';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-kova-key');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const serverKey = (process.env.KOVA_SECRET_KEY || '').trim();
  const clientKey = (req.headers['x-kova-key'] || req.query.key || '').trim();

  if (serverKey && clientKey !== serverKey) {
    return res.status(401).json({ ok: false, error: 'Kunci akses ditolak!' });
  }

  const { action } = req.query;
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const email = (body.email || req.query.email || DEFAULT_EMAIL).trim();

  // Loloskan semua rute pengecek gembok dari index.html (auth / check / verify / unlock)
  if (action !== 'send-link' && action !== 'generate') {
    return res.status(200).json({
      ok: true,
      unlocked: true,
      email: DEFAULT_EMAIL,
      message: 'Gerbang KovaStore terbuka',
    });
  }

  try {
    const fbRes = await fetch(`${IDENTITY_TOOLKIT_BASE}/accounts:sendOobCode?key=${FIREBASE_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Android-Package': ANDROID_PACKAGE,
      },
      body: JSON.stringify({
        requestType: 'EMAIL_SIGNIN',
        email,
        continueUrl: 'https://alightcreative.com/login',
        canHandleCodeInApp: true,
        androidPackageName: ANDROID_PACKAGE,
        androidInstallApp: true,
      }),
    });

    const fbData = await fbRes.json();
    if (!fbRes.ok) {
      return res.status(fbRes.status).json({
        ok: false,
        error: fbData?.error?.message || 'Gagal mengirim magic link',
      });
    }

    return res.status(200).json({
      ok: true,
      email: fbData.email || email,
      message: `Magic link terkirim ke ${fbData.email || email}, cek Gmail!`,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
