const express = require('express');
const {
    buildSessionCookie,
    createRateLimiter,
    generateSessionToken,
    hashPassword,
    validatePasswordStrength,
    verifyPassword
} = require('../security');
const { nowIso } = require('../db');
const { HttpError, requireEmail, requireText } = require('../validators');
const { logAudit, requireAuth } = require('../middleware');

const SESSION_TTL_HOURS = 12;

function createSessionForUser(db, userId, req, res) {
    const { rawToken, tokenHash, sessionId } = generateSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString();
    const ip = String(req.ip || req.socket?.remoteAddress || '');
    const ua = String(req.headers['user-agent'] || '').slice(0, 250);

    db.prepare(`
        INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(sessionId, userId, tokenHash, ip, ua, expiresAt, nowIso());

    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
        .run(nowIso(), nowIso(), userId);

    res.setHeader('Set-Cookie', buildSessionCookie(rawToken, SESSION_TTL_HOURS * 3600, req));
}

function createAuthRouter(db) {
    const router = express.Router();

    const authRateLimiter = createRateLimiter({
        windowMs: 10 * 60 * 1000,
        maxRequests: 20,
        message: 'Çok fazla giriş denemesi yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.'
    });

    router.get('/status', (req, res) => {
        const adminCount = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
        const webSetupAllowed = process.env.ALLOW_WEB_SETUP !== 'false';
        res.json({
            needsSetup: adminCount === 0 && webSetupAllowed,
            authenticated: Boolean(req.user),
            user: req.user || null
        });
    });

    router.post('/setup', authRateLimiter, (req, res, next) => {
        try {
            if (process.env.ALLOW_WEB_SETUP === 'false') {
                throw new HttpError(403, 'Web üzerinden kurulum devre dışı. Yönetici hesabını ortam değişkenleri veya CLI ile oluşturun.');
            }
            const adminCount = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
            if (adminCount > 0) {
                throw new HttpError(403, 'İlk yönetici kurulumu zaten tamamlanmış.');
            }

            const username = requireText(req.body.username, 'Kullanıcı adı', { min: 3, max: 40 }).toLowerCase();
            if (!/^[a-z0-9_.-]+$/.test(username)) {
                throw new HttpError(400, 'Kullanıcı adı yalnızca harf, rakam ve . _ - karakterleri içerebilir.');
            }
            const fullName = requireText(req.body.fullName, 'Ad Soyad', { min: 2, max: 80 });
            const email = requireEmail(req.body.email, 'E-posta');
            const password = String(req.body.password || '');
            const pwError = validatePasswordStrength(password);
            if (pwError) {
                throw new HttpError(400, pwError);
            }

            const ts = nowIso();
            const passwordHash = hashPassword(password);
            const result = db.prepare(`
                INSERT INTO users (username, full_name, email, password_hash, role, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
            `).run(username, fullName, email, passwordHash, ts, ts);

            const userId = Number(result.lastInsertRowid);
            createSessionForUser(db, userId, req, res);
            logAudit(db, userId, 'SETUP_ADMIN', 'users', userId, `İlk yönetici oluşturuldu: ${username}`);

            res.status(201).json({
                user: { id: userId, username, fullName, email, role: 'admin' }
            });
        } catch (err) {
            if (err && /UNIQUE constraint failed/i.test(err.message)) {
                return next(new HttpError(409, 'Bu kullanıcı adı veya e-posta zaten kayıtlı.'));
            }
            next(err);
        }
    });

    router.post('/login', authRateLimiter, (req, res, next) => {
        try {
            const identifier = requireText(req.body.identifier, 'Kullanıcı adı veya e-posta', { min: 2, max: 180 }).toLowerCase();
            const password = requireText(req.body.password, 'Şifre', { min: 1, max: 200 });

            const user = db.prepare(`
                SELECT id, username, full_name, email, password_hash, role, is_active
                FROM users
                WHERE lower(username) = ? OR lower(email) = ?
            `).get(identifier, identifier);

            if (!user || !verifyPassword(password, user.password_hash)) {
                throw new HttpError(401, 'Kullanıcı adı/e-posta veya şifre hatalı.');
            }
            if (user.is_active !== 1) {
                throw new HttpError(403, 'Hesabınız pasif durumdadır.');
            }
            if (user.role !== 'admin') {
                throw new HttpError(403, 'Yönetim paneline yalnızca yönetici yetkisine sahip hesaplar girebilir.');
            }

            db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
            createSessionForUser(db, user.id, req, res);
            logAudit(db, user.id, 'LOGIN', 'sessions', user.id, `Yönetici giriş yaptı: ${user.username}`);

            res.json({
                user: {
                    id: user.id,
                    username: user.username,
                    fullName: user.full_name,
                    email: user.email,
                    role: user.role
                }
            });
        } catch (err) {
            next(err);
        }
    });

    router.post('/logout', (req, res) => {
        if (req.sessionId) {
            db.prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
            logAudit(db, req.user?.id, 'LOGOUT', 'sessions', req.user?.id || '', 'Oturum kapatıldı.');
        }
        res.setHeader('Set-Cookie', buildSessionCookie('', 0, req));
        res.json({ ok: true });
    });

    router.get('/me', requireAuth, (req, res) => {
        res.json({ user: req.user });
    });

    router.put('/password', requireAuth, authRateLimiter, (req, res, next) => {
        try {
            const currentPassword = requireText(req.body.currentPassword, 'Mevcut şifre', { min: 1, max: 200 });
            const newPassword = String(req.body.newPassword || '');

            const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id);
            if (!user || !verifyPassword(currentPassword, user.password_hash)) {
                throw new HttpError(400, 'Mevcut şifreniz hatalı.');
            }

            const pwError = validatePasswordStrength(newPassword);
            if (pwError) {
                throw new HttpError(400, pwError);
            }

            const nextHash = hashPassword(newPassword);
            db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
                .run(nextHash, nowIso(), req.user.id);

            db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user.id, req.sessionId);
            logAudit(db, req.user.id, 'CHANGE_PASSWORD', 'users', req.user.id, 'Şifre güncellendi.');

            res.json({ ok: true, message: 'Şifreniz başarıyla güncellendi.' });
        } catch (err) {
            next(err);
        }
    });

    return router;
}

module.exports = { createAuthRouter };
