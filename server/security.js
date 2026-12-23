const crypto = require('node:crypto');

const SESSION_COOKIE_NAME = 'fitlife_sid';

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
    if (typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const [, salt, originalHex] = parts;
    const derivedBuffer = crypto.scryptSync(password, salt, 64);
    const originalBuffer = Buffer.from(originalHex, 'hex');
    if (derivedBuffer.length !== originalBuffer.length) return false;
    return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

function validatePasswordStrength(password) {
    if (typeof password !== 'string' || password.length < 8) {
        return 'Şifre en az 8 karakter olmalıdır.';
    }
    if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(password) || !/[0-9]/.test(password)) {
        return 'Şifre en az 1 harf ve 1 rakam içermelidir.';
    }
    return null;
}

function hashToken(rawToken) {
    const secret = process.env.SESSION_SECRET;
    if (secret && secret.length > 0) {
        return crypto.createHmac('sha256', secret).update(String(rawToken)).digest('hex');
    }
    return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateSessionToken() {
    const rawToken = crypto.randomBytes(32).toString('hex');
    return {
        rawToken,
        tokenHash: hashToken(rawToken),
        sessionId: crypto.randomUUID()
    };
}

function parseCookies(req) {
    const header = req.headers.cookie;
    const cookies = {};
    if (!header) return cookies;

    for (const pair of header.split(';')) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        try {
            cookies[key] = decodeURIComponent(val);
        } catch {
            cookies[key] = val;
        }
    }
    return cookies;
}

function buildSessionCookie(token, maxAgeSeconds, req = null) {
    const parts = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'HttpOnly',
        'SameSite=Lax',
        'Path=/'
    ];
    if (typeof maxAgeSeconds === 'number') {
        parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
    }
    const forwardedProto = req && req.headers ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : '';
    const isHttps = Boolean((req && req.secure) || forwardedProto === 'https');
    if (isHttps || process.env.NODE_ENV === 'production') {
        parts.push('Secure');
    }
    return parts.join('; ');
}

function createRateLimiter({ windowMs, maxRequests, message }) {
    const buckets = new Map();

    return function rateLimitMiddleware(req, res, next) {
        const now = Date.now();
        const ip = req.ip || req.socket?.remoteAddress || 'unknown';
        const recent = (buckets.get(ip) || []).filter((ts) => now - ts < windowMs);

        if (recent.length >= maxRequests) {
            return res.status(429).json({
                error: message || 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.'
            });
        }

        recent.push(now);
        buckets.set(ip, recent);

        if (buckets.size > 1000) {
            for (const [key, list] of buckets.entries()) {
                const active = list.filter((ts) => now - ts < windowMs);
                if (active.length === 0) buckets.delete(key);
                else buckets.set(key, active);
            }
        }
        next();
    };
}

function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
    next();
}

function csrfProtection(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
    }

    const host = (typeof req.get === 'function' ? req.get('host') : null) || req.headers.host;
    const origin = req.headers.origin;
    if (origin && host) {
        try {
            const originHost = new URL(origin).host;
            if (originHost !== host) {
                return res.status(403).json({ error: 'Geçersiz kaynak (Origin doğrulaması başarısız).' });
            }
        } catch {
            return res.status(403).json({ error: 'Geçersiz Origin başlığı.' });
        }
    }

    const fullPath = (req.originalUrl || req.url || '').split('?')[0];
    if (fullPath.startsWith('/api/admin') || fullPath === '/api/auth/logout' || fullPath === '/api/auth/password') {
        if (req.headers['x-requested-with'] !== 'FitLifeAdmin') {
            return res.status(403).json({ error: 'CSRF güvenlik başlığı eksik.' });
        }
    }

    next();
}

module.exports = {
    SESSION_COOKIE_NAME,
    buildSessionCookie,
    createRateLimiter,
    csrfProtection,
    generateSessionToken,
    hashPassword,
    hashToken,
    parseCookies,
    securityHeaders,
    validatePasswordStrength,
    verifyPassword
};
