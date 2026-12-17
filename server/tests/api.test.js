const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../app');
const { BACKUP_DIR } = require('../db');

describe('FitLife Backend, Security & Admin Integration Tests', () => {
    let server;
    let baseUrl;
    let db;
    let tempDir;
    let adminCookie = '';
    const createdBackups = [];

    before(async () => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitlife-test-'));
        const dbPath = path.join(tempDir, 'test.db');
        const created = createApp({ dbPath });
        db = created.db;

        await new Promise((resolve) => {
            server = created.app.listen(0, '127.0.0.1', () => {
                const addr = server.address();
                baseUrl = `http://127.0.0.1:${addr.port}`;
                resolve();
            });
        });
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        if (db) db.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
        for (const filename of createdBackups) {
            const p = path.join(BACKUP_DIR, filename);
            if (fs.existsSync(p)) fs.unlinkSync(p);
        }
    });

    async function request(urlPath, { method = 'GET', body, cookie, headers = {} } = {}) {
        const reqHeaders = { ...headers };
        if (cookie) reqHeaders.Cookie = cookie;
        if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';

        const res = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: reqHeaders,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });

        const setCookie = res.headers.get('set-cookie');
        const ct = res.headers.get('content-type') || '';
        const data = ct.includes('application/json') ? await res.json() : await res.text();
        return { status: res.status, data, setCookie, headers: res.headers };
    }

    it('1. Public home endpoint returns seeded categories, programs, nutrition & contents', async () => {
        const res = await request('/api/public/home');
        assert.equal(res.status, 200);
        assert.equal(res.data.categories.length, 3);
        assert.equal(res.data.programs.length, 6);
        assert.equal(res.data.nutrition.length, 3);
        assert.ok(res.data.contents.hero);
    });

    it('2. Sensitive server/git/db files are never exposed over HTTP', async () => {
        for (const forbiddenPath of ['/server/db.js', '/package.json', '/.git/HEAD', '/data/fitlife.db']) {
            const res = await request(forbiddenPath);
            assert.equal(res.status, 404, `${forbiddenPath} should return 404`);
        }
    });

    it('3. Unauthenticated admin access is rejected with 401', async () => {
        const res = await request('/api/admin/dashboard');
        assert.equal(res.status, 401);
    });

    it('4. Initial setup creates admin securely, sets HttpOnly cookie, and locks subsequent setup', async () => {
        const statusBefore = await request('/api/auth/status');
        assert.equal(statusBefore.data.needsSetup, true);

        const weakRes = await request('/api/auth/setup', {
            method: 'POST',
            body: { username: 'admin1', fullName: 'Test Admin', email: 'admin@fitlife.local', password: 'weak' }
        });
        assert.equal(weakRes.status, 400);

        const setupRes = await request('/api/auth/setup', {
            method: 'POST',
            body: { username: 'admin1', fullName: 'Test Admin', email: 'admin@fitlife.local', password: 'StrongPass123' }
        });
        assert.equal(setupRes.status, 201);
        assert.ok(setupRes.setCookie && setupRes.setCookie.includes('HttpOnly'));
        adminCookie = setupRes.setCookie.split(';')[0];

        const secondSetup = await request('/api/auth/setup', {
            method: 'POST',
            body: { username: 'admin2', fullName: 'Hacker', email: 'h@fitlife.local', password: 'StrongPass123' }
        });
        assert.equal(secondSetup.status, 403);
    });

    it('5. CSRF header check blocks admin mutations without X-Requested-With', async () => {
        const noHeader = await request('/api/admin/categories', {
            method: 'POST',
            cookie: adminCookie,
            body: { name: 'Karın', description: 'Core bölgesi', display_order: 4 }
        });
        assert.equal(noHeader.status, 403);
    });

    it('6. Full CRUD lifecycle across Category, Exercise, Program, Nutrition, Content & Site Integration', async () => {
        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };

        // CREATE category
        const catRes = await request('/api/admin/categories', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders,
            body: { name: 'Karın & Core', description: 'Merkez bölge kuvvetlendirme.', display_order: 4, is_active: 1 }
        });
        assert.equal(catRes.status, 201);
        const catId = catRes.data.id;

        // CREATE exercise
        const exRes = await request('/api/admin/exercises', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders,
            body: {
                name: 'Plank',
                category_id: catId,
                muscle_group: 'Core',
                difficulty: 'Başlangıç',
                equipment: 'Vücut Ağırlığı',
                sets_reps: '3 Set x 45 sn',
                instructions: 'Kalçayı düşürmeden düz hat koru.',
                is_active: 1
            }
        });
        assert.equal(exRes.status, 201);
        const exId = exRes.data.id;

        // CREATE workout program linked to exercise
        const prgRes = await request('/api/admin/programs', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders,
            body: {
                title: 'Core Stabilizasyon',
                category_id: catId,
                description: 'Plank ve Hollow Hold ile merkez bölge güçlendirme.',
                detail_text: '3 Tur | Hareket arası 45 sn dinlenme.',
                difficulty: 'Başlangıç',
                duration_minutes: 25,
                is_active: 1,
                exercise_ids: [exId]
            }
        });
        assert.equal(prgRes.status, 201);
        const prgId = prgRes.data.id;

        // Verify visible on main site public API
        const publicAfterCreate = await request('/api/public/home');
        assert.ok(publicAfterCreate.data.categories.some((c) => c.slug === 'karin-core'));
        const createdPublicPrg = publicAfterCreate.data.programs.find((p) => p.id === prgId);
        assert.ok(createdPublicPrg);
        assert.equal(createdPublicPrg.exercises.length, 1);

        // UPDATE program
        const updPrg = await request(`/api/admin/programs/${prgId}`, {
            method: 'PUT',
            cookie: adminCookie,
            headers: adminHeaders,
            body: {
                title: 'Core Stabilizasyon Pro',
                category_id: catId,
                description: 'Güncellenmiş core antrenmanı.',
                detail_text: '4 Tur | 30 sn dinlenme.',
                difficulty: 'Orta',
                duration_minutes: 30,
                is_active: 1
            }
        });
        assert.equal(updPrg.status, 200);
        assert.equal(updPrg.data.title, 'Core Stabilizasyon Pro');

        // UPDATE nutrition
        const nutList = await request('/api/admin/nutrition', { cookie: adminCookie });
        const firstNut = nutList.data.items[0];
        const updNut = await request(`/api/admin/nutrition/${firstNut.id}`, {
            method: 'PUT',
            cookie: adminCookie,
            headers: adminHeaders,
            body: {
                ...firstNut,
                title: 'Güncel Protein Rehberi'
            }
        });
        assert.equal(updNut.status, 200);

        const publicAfterUpdate = await request('/api/public/home');
        assert.ok(publicAfterUpdate.data.nutrition.some((n) => n.title === 'Güncel Protein Rehberi'));

        // DELETE program -> removed from public home
        const delPrg = await request(`/api/admin/programs/${prgId}`, {
            method: 'DELETE',
            cookie: adminCookie,
            headers: adminHeaders
        });
        assert.equal(delPrg.status, 200);

        const publicAfterDelete = await request('/api/public/home');
        assert.ok(!publicAfterDelete.data.programs.some((p) => p.id === prgId));
    });

    it('7. SQL injection payload in search is safely parameterized', async () => {
        const res = await request(`/api/admin/exercises?search=${encodeURIComponent("' OR 1=1 --")}`, {
            cookie: adminCookie
        });
        assert.equal(res.status, 200);
        assert.equal(res.data.items.length, 0);
    });

    it('8. Public contact message saves to DB and appears in admin inbox', async () => {
        const contactRes = await request('/api/public/contact', {
            method: 'POST',
            body: { isim: 'Ahmet Yılmaz', email: 'ahmet@example.com', mesaj: 'Yeni bacak programı harika!' }
        });
        assert.equal(contactRes.status, 201);

        const inboxRes = await request('/api/admin/messages', { cookie: adminCookie });
        assert.equal(inboxRes.status, 200);
        assert.ok(inboxRes.data.items.some((m) => m.sender_email === 'ahmet@example.com'));
    });

    it('9. Non-admin role cannot log in to admin panel', async () => {
        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };
        const userRes = await request('/api/admin/users', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders,
            body: {
                username: 'member_user',
                full_name: 'Normal Üye',
                email: 'member@fitlife.local',
                role: 'member',
                password: 'MemberPass123',
                is_active: 1
            }
        });
        assert.equal(userRes.status, 201);

        const loginAttempt = await request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'member_user', password: 'MemberPass123' }
        });
        assert.equal(loginAttempt.status, 403);
    });

    it('10. Dashboard counts, SQLite backup download & validated restore work safely', async () => {
        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };
        const dash = await request('/api/admin/dashboard', { cookie: adminCookie });
        assert.equal(dash.status, 200);
        assert.ok(dash.data.counts.exercises >= 13);
        assert.ok(dash.data.counts.categories >= 4);

        const backupRes = await request('/api/admin/settings/backup', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders
        });
        assert.equal(backupRes.status, 201);
        const backupFilename = backupRes.data.backup.filename;
        assert.ok(backupFilename.endsWith('.db'));
        createdBackups.push(backupFilename);

        // Download backup & verify SQLite magic header
        const dlRes = await fetch(`${baseUrl}/api/admin/settings/backup/${encodeURIComponent(backupFilename)}`, {
            headers: { Cookie: adminCookie }
        });
        assert.equal(dlRes.status, 200);
        const dlBuffer = Buffer.from(await dlRes.arrayBuffer());
        assert.equal(dlBuffer.subarray(0, 16).toString('utf8'), 'SQLite format 3\0');

        // Path traversal attempt is blocked
        const travRes = await request(`/api/admin/settings/backup/${encodeURIComponent('../../package.json')}`, {
            cookie: adminCookie
        });
        assert.equal(travRes.status, 404);

        // Reject invalid non-SQLite upload
        const badUpload = await fetch(`${baseUrl}/api/admin/settings/restore-upload`, {
            method: 'POST',
            headers: {
                Cookie: adminCookie,
                'Content-Type': 'application/octet-stream',
                'X-Requested-With': 'FitLifeAdmin',
                'X-Backup-Filename': 'fake.db'
            },
            body: Buffer.alloc(5000, 65)
        });
        assert.equal(badUpload.status, 400);

        // Create a temporary category after backup, then restore backup and confirm it's reverted
        const tempCat = await request('/api/admin/categories', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders,
            body: { name: 'Geçici Kategori', description: 'Geri yükleme ile silinmeli', display_order: 99 }
        });
        assert.equal(tempCat.status, 201);

        const restoreRes = await request(`/api/admin/settings/restore/${encodeURIComponent(backupFilename)}`, {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders
        });
        assert.equal(restoreRes.status, 200);
        assert.ok(restoreRes.data.preRestoreBackup.filename.startsWith('fitlife-pre-restore-'));
        createdBackups.push(restoreRes.data.preRestoreBackup.filename);

        const homeAfterRestore = await request('/api/public/home');
        assert.ok(!homeAfterRestore.data.categories.some((c) => c.name === 'Geçici Kategori'));

        // Test upload restore with valid downloaded SQLite buffer
        const uploadRestore = await fetch(`${baseUrl}/api/admin/settings/restore-upload`, {
            method: 'POST',
            headers: {
                Cookie: adminCookie,
                'Content-Type': 'application/octet-stream',
                'X-Requested-With': 'FitLifeAdmin',
                'X-Backup-Filename': backupFilename
            },
            body: dlBuffer
        });
        assert.equal(uploadRestore.status, 200);
        const uploadData = await uploadRestore.json();
        createdBackups.push(uploadData.preRestoreBackup.filename);

        // Session must remain active after restore
        const dashAfterRestore = await request('/api/admin/dashboard', { cookie: adminCookie });
        assert.equal(dashAfterRestore.status, 200);
    });

    it('11. Unauthorized restore is blocked and logout invalidates session', async () => {
        const unauthRestore = await request('/api/admin/settings/restore/fitlife-backup-x.db', {
            method: 'POST',
            headers: { 'X-Requested-With': 'FitLifeAdmin' }
        });
        assert.equal(unauthRestore.status, 401);

        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };
        const logoutRes = await request('/api/auth/logout', {
            method: 'POST',
            cookie: adminCookie,
            headers: adminHeaders
        });
        assert.equal(logoutRes.status, 200);

        const afterLogout = await request('/api/admin/dashboard', { cookie: adminCookie });
        assert.equal(afterLogout.status, 401);
    });
});
