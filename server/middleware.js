const { SESSION_COOKIE_NAME, hashToken, parseCookies } = require('./security');
const { nowIso } = require('./db');

function attachSession(db) {
    const findSessionStmt = db.prepare(`
        SELECT s.id AS session_id, s.expires_at,
               u.id, u.username, u.full_name, u.email, u.role, u.is_active
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
    `);
    const deleteSessionStmt = db.prepare('DELETE FROM sessions WHERE id = ?');

    return function sessionMiddleware(req, res, next) {
        req.user = null;
        req.sessionId = null;

        const cookies = parseCookies(req);
        const rawToken = cookies[SESSION_COOKIE_NAME];
        if (!rawToken) return next();

        const tokenHash = hashToken(rawToken);
        const row = findSessionStmt.get(tokenHash);
        if (!row) return next();

        if (new Date(row.expires_at).getTime() <= Date.now() || row.is_active !== 1) {
            deleteSessionStmt.run(row.session_id);
            return next();
        }

        req.sessionId = row.session_id;
        req.user = {
            id: row.id,
            username: row.username,
            fullName: row.full_name,
            email: row.email,
            role: row.role
        };
        next();
    };
}

function requireAuth(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    }
    next();
}

function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    }
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gereklidir.' });
    }
    next();
}

function logAudit(db, userId, action, entityType, entityId = '', details = '') {
    db.prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId ?? null, action, entityType, String(entityId), details, nowIso());
}

module.exports = {
    attachSession,
    logAudit,
    requireAdmin,
    requireAuth
};
