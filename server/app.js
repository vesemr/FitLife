const path = require('node:path');
const express = require('express');
const { createDatabase } = require('./db');
const { attachSession } = require('./middleware');
const { csrfProtection, securityHeaders } = require('./security');
const { createAuthRouter } = require('./routes/auth');
const { createPublicRouter } = require('./routes/public');
const { createAdminRouter } = require('./routes/admin');
const { HttpError } = require('./validators');

const ROOT_DIR = path.resolve(__dirname, '..');

const PUBLIC_FILES = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/style.css', 'style.css'],
    ['/script.js', 'script.js'],
    ['/admin', 'admin.html'],
    ['/admin.html', 'admin.html'],
    ['/admin.css', 'admin.css'],
    ['/admin.js', 'admin.js'],
    ['/favicon.png', 'favicon.png'],
    ['/favicon.ico', 'favicon.png']
]);

function createApp(options = {}) {
    const { db, dbPath, backupDir } = createDatabase(options.dbPath, {
        backupDir: options.backupDir
    });
    const app = express();

    app.set('trust proxy', 1);
    app.disable('x-powered-by');
    app.use(securityHeaders);
    app.use(express.json({ limit: '256kb' }));

    app.get('/health', (req, res) => {
        try {
            db.prepare('SELECT 1 AS ok').get();
            res.json({
                status: 'ok',
                service: 'fitlife',
                db: 'connected',
                timestamp: new Date().toISOString()
            });
        } catch {
            res.status(503).json({ status: 'error', db: 'disconnected' });
        }
    });

    app.use(attachSession(db));
    app.use('/api', csrfProtection);

    app.use('/api/auth', createAuthRouter(db));
    app.use('/api/public', createPublicRouter(db));
    app.use('/api/admin', createAdminRouter(db, { backupDir }));

    app.use('/api', (req, res) => {
        res.status(404).json({ error: 'API uç noktası bulunamadı.' });
    });

    for (const [routePath, fileName] of PUBLIC_FILES.entries()) {
        app.get(routePath, (req, res) => {
            res.sendFile(path.join(ROOT_DIR, fileName));
        });
    }

    app.use((req, res) => {
        res.status(404).send('Sayfa bulunamadı.');
    });

    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
        if (err instanceof HttpError) {
            return res.status(err.status).json({ error: err.message });
        }
        if (err && err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Geçersiz JSON gövdesi.' });
        }
        if (err && err.type === 'entity.too.large') {
            return res.status(413).json({ error: 'Gönderilen veri boyutu izin verilen sınırı aşıyor.' });
        }
        console.error('[FitLife Server Error]', err);
        return res.status(500).json({ error: 'Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.' });
    });

    return { app, db, dbPath, backupDir };
}

if (require.main === module) {
    const port = Number(process.env.PORT) || 3000;
    const { app } = createApp();
    app.listen(port, '0.0.0.0', () => {
        console.log(`FitLife sunucusu http://0.0.0.0:${port} adresinde çalışıyor.`);
        console.log(`Admin Paneli: http://localhost:${port}/admin.html`);
    });
}

module.exports = { createApp };
