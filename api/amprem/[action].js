const FIREBASE_API_KEY = 'AIzaSyDrZ9jr_Y16ltSBqsQR5IH6I04FRga6Ki0';
const ANDROID_PACKAGE = 'com.alightcreative.motion';
const IDENTITY_TOOLKIT_BASE = 'https://identitytoolkit.googleapis.com/v1';

function extractOobCode(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('http')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.searchParams.get('oobCode') || trimmed;
  } catch {
    const match = trimmed.match(/[?&]oobCode=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : trimmed;
  }
}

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
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

  // 2. Loloskan rute pengecek gembok dari index.html
  if (!action || action === 'auth' || action === 'check' || action === 'unlock') {
    return res.status(200).json({ ok: true, unlocked: true, message: 'Gerbang terbuka' });
  }

  try {
    // 3. TAB 1: Kirim Magic Link ke Email
    if (action === 'send-link' || action === 'generate') {
      const email = (body.email || req.query.email || '').trim();
      if (!email) {
        return res.status(400).json({ ok: false, error: 'Alamat email wajib diisi!' });
      }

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
        message: `Magic link berhasil dikirim ke ${fbData.email || email}!`,
      });
    }

    // 4. TAB 2: Verifikasi Link / oobCode
    if (action === 'verify') {
      const email = (body.email || req.query.email || '').trim();
      const cleanCode = extractOobCode(body.oobCode || body.link || req.query.oobCode || req.query.link);

      if (!email || !cleanCode) {
        return res.status(400).json({
          ok: false,
          error: 'Email dan link verifikasi wajib diisi!',
        });
      }

      const fbRes = await fetch(`${IDENTITY_TOOLKIT_BASE}/accounts:signInWithEmailLink?key=${FIREBASE_API_KEY}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Android-Package': ANDROID_PACKAGE,
        },
        body: JSON.stringify({
          email,
          oobCode: cleanCode,
        }),
      });

      const fbData = await fbRes.json();
      if (!fbRes.ok) {
        return res.status(fbRes.status).json({
          ok: false,
          error: fbData?.error?.message || 'Link kadaluarsa atau tidak valid',
        });
      }

      return res.status(200).json({
        ok: true,
        email: fbData.email,
        localId: fbData.localId,
        idToken: fbData.idToken,
        refreshToken: fbData.refreshToken,
        message: 'Verifikasi magic link berhasil!',
      });
    }

    return res.status(404).json({ ok: false, error: `Action '${action}' tidak dikenal` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Internal Server Error' });
  }
}
