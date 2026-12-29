const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../app');

describe('FitLife Backend, Security & Admin Integration Tests', () => {
    let server;
    let baseUrl;
    let db;
    let tempDir;
    let backupDir;
    let adminCookie = '';
    const createdBackups = [];

    before(async () => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitlife-test-'));
        const dbPath = path.join(tempDir, 'test.db');
        const created = createApp({ dbPath });
        db = created.db;
        backupDir = created.backupDir;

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

        // Test upload restore with valid downloaded SQLite buffer & encoded Turkish filename
        const uploadRestore = await fetch(`${baseUrl}/api/admin/settings/restore-upload`, {
            method: 'POST',
            headers: {
                Cookie: adminCookie,
                'Content-Type': 'application/octet-stream',
                'X-Requested-With': 'FitLifeAdmin',
                'X-Backup-Filename': encodeURIComponent('yedek dosya şğü.db')
            },
            body: dlBuffer
        });
        assert.equal(uploadRestore.status, 200);
        const uploadData = await uploadRestore.json();
        assert.ok(uploadData.message.includes('yedek dosya şğü.db'));
        createdBackups.push(uploadData.preRestoreBackup.filename);

        // Invalid categoryId filter should return 400 cleanly
        const badCatFilter = await request('/api/admin/exercises?categoryId=invalid', { cookie: adminCookie });
        assert.equal(badCatFilter.status, 400);
        const badPrgFilter = await request('/api/admin/programs?categoryId=-1', { cookie: adminCookie });
        assert.equal(badPrgFilter.status, 400);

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

    it('12. Health check, persistent backup directory alignment, SESSION_SECRET, HTTPS cookie & env admin work for Render', async () => {
        const healthRes = await request('/health');
        assert.equal(healthRes.status, 200);
        assert.equal(healthRes.data.status, 'ok');
        assert.equal(healthRes.data.db, 'connected');
        assert.equal(backupDir, path.join(tempDir, 'backups'));

        const renderDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitlife-render-'));
        const prevEnv = {
            FITLIFE_DB_PATH: process.env.FITLIFE_DB_PATH,
            FITLIFE_BACKUP_DIR: process.env.FITLIFE_BACKUP_DIR,
            SESSION_SECRET: process.env.SESSION_SECRET,
            ALLOW_WEB_SETUP: process.env.ALLOW_WEB_SETUP,
            FITLIFE_ADMIN_USER: process.env.FITLIFE_ADMIN_USER,
            FITLIFE_ADMIN_NAME: process.env.FITLIFE_ADMIN_NAME,
            FITLIFE_ADMIN_EMAIL: process.env.FITLIFE_ADMIN_EMAIL,
            FITLIFE_ADMIN_PASS: process.env.FITLIFE_ADMIN_PASS
        };

        let renderApp;
        let renderServer;
        try {
            process.env.FITLIFE_DB_PATH = path.join(renderDir, 'fitlife.db');
            delete process.env.FITLIFE_BACKUP_DIR;
            process.env.SESSION_SECRET = 'test-render-hmac-secret-value-32chars';
            process.env.ALLOW_WEB_SETUP = 'false';
            process.env.FITLIFE_ADMIN_USER = 'render_admin';
            process.env.FITLIFE_ADMIN_NAME = 'Render Admin';
            process.env.FITLIFE_ADMIN_EMAIL = 'render@fitlife.local';
            process.env.FITLIFE_ADMIN_PASS = 'RenderPass123';

            renderApp = createApp();
            assert.equal(renderApp.dbPath, path.resolve(renderDir, 'fitlife.db'));
            assert.equal(renderApp.backupDir, path.resolve(renderDir, 'backups'));

            let renderUrl;
            await new Promise((resolve) => {
                renderServer = renderApp.app.listen(0, '127.0.0.1', () => {
                    renderUrl = `http://127.0.0.1:${renderServer.address().port}`;
                    resolve();
                });
            });

            const statusRes = await fetch(`${renderUrl}/api/auth/status`).then((r) => r.json());
            assert.equal(statusRes.needsSetup, false);

            const blockedSetup = await fetch(`${renderUrl}/api/auth/setup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: 'x', fullName: 'x', email: 'x@x.com', password: 'Password123' })
            });
            assert.equal(blockedSetup.status, 403);

            const loginRes = await fetch(`${renderUrl}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Forwarded-Proto': 'https'
                },
                body: JSON.stringify({ identifier: 'render_admin', password: 'RenderPass123' })
            });
            assert.equal(loginRes.status, 200);
            const setCookie = loginRes.headers.get('set-cookie') || '';
            assert.ok(setCookie.includes('HttpOnly'));
            assert.ok(setCookie.includes('Secure'));

            const cookie = setCookie.split(';')[0];
            const bkp = await fetch(`${renderUrl}/api/admin/settings/backup`, {
                method: 'POST',
                headers: { Cookie: cookie, 'X-Requested-With': 'FitLifeAdmin' }
            });
            assert.equal(bkp.status, 201);
            const bkpJson = await bkp.json();
            assert.ok(fs.existsSync(path.join(renderApp.backupDir, bkpJson.backup.filename)));
        } finally {
            if (renderServer) await new Promise((resolve) => renderServer.close(resolve));
            if (renderApp?.db) renderApp.db.close();
            for (const [k, v] of Object.entries(prevEnv)) {
                if (v === undefined) delete process.env[k];
                else process.env[k] = v;
            }
            fs.rmSync(renderDir, { recursive: true, force: true });
        }
    });

    it('13. Turkish case-insensitive search (İ/I/ı/i/Ğ/Ş/Ç/Ö/Ü) and workouts_intro/contact_intro body sync work', async () => {
        const loginRes = await request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'admin1', password: 'StrongPass123' }
        });
        assert.equal(loginRes.status, 200);
        const cookie = loginRes.setCookie.split(';')[0];
        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };

        // Category Turkish search: "üst vücut" vs "ÜST VÜCUT", "ışık" / "IŞIK", "ğ", "ç", "ö"
        const trCat = await request('/api/admin/categories', {
            method: 'POST',
            cookie,
            headers: adminHeaders,
            body: { name: 'Işık & Çeviklik', description: 'Şınav, Öğle koşusu ve Üst denge', display_order: 10 }
        });
        assert.equal(trCat.status, 201);

        const catSearch1 = await request(`/api/admin/categories?search=${encodeURIComponent('ÜST VÜCUT')}`, { cookie });
        assert.ok(catSearch1.data.items.some((c) => c.slug === 'ust-vucut'));

        const catSearch2 = await request(`/api/admin/categories?search=${encodeURIComponent('ışık')}`, { cookie });
        assert.ok(catSearch2.data.items.some((c) => c.id === trCat.data.id));

        const catSearch3 = await request(`/api/admin/categories?search=${encodeURIComponent('ŞINAV, ÖĞLE')}`, { cookie });
        assert.ok(catSearch3.data.items.some((c) => c.id === trCat.data.id));

        // Exercise Turkish search: "GÖĞÜS" -> matches "Göğüs"
        const exSearch = await request(`/api/admin/exercises?search=${encodeURIComponent('GÖĞÜS')}`, { cookie });
        assert.ok(exSearch.data.items.some((e) => e.muscle_group.includes('Göğüs')));

        // Program Turkish search: "SIRT" -> matches "Sırt Antrenmanı", "İLERİ" / "ÖN KOL" -> matches "Ön Kol"
        const prgSearchSirt = await request(`/api/admin/programs?search=${encodeURIComponent('sirt')}`, { cookie });
        assert.equal(prgSearchSirt.data.items.length, 0); // 'ı' and 'i' are distinct in Turkish!
        const prgSearchSirtTr = await request(`/api/admin/programs?search=${encodeURIComponent('SIRT')}`, { cookie });
        assert.ok(prgSearchSirtTr.data.items.some((p) => p.title === 'Sırt Antrenmanı'));
        const prgSearchOnKol = await request(`/api/admin/programs?search=${encodeURIComponent('ön kol')}`, { cookie });
        assert.ok(prgSearchOnKol.data.items.some((p) => p.title === 'Ön Kol (Biceps)'));

        // Update workouts_intro & contact_intro in Admin Panel and verify public API reflects both title and body
        const contentsRes = await request('/api/admin/contents', { cookie });
        const workoutsContent = contentsRes.data.items.find((c) => c.content_key === 'workouts_intro');
        const contactContent = contentsRes.data.items.find((c) => c.content_key === 'contact_intro');
        assert.ok(workoutsContent && contactContent);

        const updW = await request(`/api/admin/contents/${workoutsContent.id}`, {
            method: 'PUT',
            cookie,
            headers: adminHeaders,
            body: { ...workoutsContent, title: 'Yeni Antrenmanlar', body: 'Güncel antrenman açıklaması' }
        });
        assert.equal(updW.status, 200);

        const updC = await request(`/api/admin/contents/${contactContent.id}`, {
            method: 'PUT',
            cookie,
            headers: adminHeaders,
            body: { ...contactContent, title: 'İletişim Merkezi', body: 'Güncel iletişim açıklaması', cta_text: 'Mesajı İlet' }
        });
        assert.equal(updC.status, 200);

        const homeRes = await request('/api/public/home');
        assert.equal(homeRes.status, 200);
        assert.equal(homeRes.data.contents.workouts_intro.title, 'Yeni Antrenmanlar');
        assert.equal(homeRes.data.contents.workouts_intro.body, 'Güncel antrenman açıklaması');
        assert.equal(homeRes.data.contents.contact_intro.title, 'İletişim Merkezi');
        assert.equal(homeRes.data.contents.contact_intro.body, 'Güncel iletişim açıklaması');
        assert.equal(homeRes.data.contents.contact_intro.ctaText, 'Mesajı İlet');
    });

    it('14. Main site & admin HTML/CSS/JS preserve CSP, mobile nav wrap, modal scroll, dynamic intro bindings, and FL favicon', async () => {
        const rootDir = path.resolve(__dirname, '../..');
        const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
        const adminHtml = fs.readFileSync(path.join(rootDir, 'admin.html'), 'utf8');
        const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
        const js = fs.readFileSync(path.join(rootDir, 'script.js'), 'utf8');
        const faviconPng = fs.readFileSync(path.join(rootDir, 'favicon.png'));

        assert.ok(html.includes('id="workoutsIntro"'));
        assert.ok(html.includes('id="contactIntro"'));
        assert.ok(html.includes('href="favicon.png"'));
        assert.ok(adminHtml.includes('href="favicon.png"'));
        assert.equal(/\son[a-z]+\s*=|<script(?![^>]*\bsrc=)/i.test(html), false);

        assert.ok(css.includes('body.modal-acik'));
        assert.ok(css.includes('max-height: 90vh'));
        assert.ok(css.includes('max-height: 45vh'));
        assert.ok(css.includes('flex-wrap: wrap'));

        assert.ok(js.includes("getElementById('workoutsIntro')"));
        assert.ok(js.includes("getElementById('contactIntro')"));
        assert.ok(js.includes("classList.add('modal-acik')"));
        assert.ok(js.includes("classList.remove('modal-acik')"));
        assert.equal(js.includes('innerHTML'), false);
        assert.equal(faviconPng.subarray(0, 4).toString('hex'), '89504e47');

        const faviconRes = await fetch(`${baseUrl}/favicon.png`);
        assert.equal(faviconRes.status, 200);
        assert.ok(faviconRes.headers.get('content-type').includes('image/png'));
        const resBytes = Buffer.from(await faviconRes.arrayBuffer());
        assert.equal(resBytes.length, faviconPng.length);
    });

    it('15. Password CSRF guard, range validations, empty content_key guard and 413 payload limit work', async () => {
        const loginRes = await request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'admin1', password: 'StrongPass123' }
        });
        assert.equal(loginRes.status, 200);
        const cookie = loginRes.setCookie.split(';')[0];
        const adminHeaders = { 'X-Requested-With': 'FitLifeAdmin' };

        // PUT /api/auth/password without CSRF header -> 403
        const pwNoCsrf = await request('/api/auth/password', {
            method: 'PUT',
            cookie,
            body: { currentPassword: 'StrongPass123', newPassword: 'NewStrongPass123' }
        });
        assert.equal(pwNoCsrf.status, 403);

        // Category display_order out of range -> 400
        const badOrderCat = await request('/api/admin/categories', {
            method: 'POST',
            cookie,
            headers: adminHeaders,
            body: { name: 'Geçersiz Sıra', description: 'Açıklama metni', display_order: -5 }
        });
        assert.equal(badOrderCat.status, 400);

        // Program duration_minutes out of range -> 400
        const cats = await request('/api/admin/categories/all', { cookie });
        const catId = cats.data.items[0].id;
        const badDurPrg = await request('/api/admin/programs', {
            method: 'POST',
            cookie,
            headers: adminHeaders,
            body: {
                title: 'Aşırı Uzun Program',
                category_id: catId,
                description: 'Test açıklaması uzun.',
                detail_text: 'Detay bilgisi burada.',
                difficulty: 'Orta',
                duration_minutes: 999
            }
        });
        assert.equal(badDurPrg.status, 400);

        // PUT /api/admin/contents/:id with symbol-only content_key -> 400
        const contentsRes = await request('/api/admin/contents', { cookie });
        const firstContent = contentsRes.data.items[0];
        const badKeyContent = await request(`/api/admin/contents/${firstContent.id}`, {
            method: 'PUT',
            cookie,
            headers: adminHeaders,
            body: { ...firstContent, content_key: '---' }
        });
        assert.equal(badKeyContent.status, 400);

        // Oversized JSON payload (> 256kb) -> 413
        const bigPayloadRes = await request('/api/public/contact', {
            method: 'POST',
            body: { isim: 'Test', email: 'test@example.com', mesaj: 'A'.repeat(300 * 1024) }
        });
        assert.equal(bigPayloadRes.status, 413);
    });

    it('16. AI Koç endpoint validates input, is not blocked by CSRF, and returns controlled fallback without API key', async () => {
        const savedKey = process.env.GEMINI_API_KEY;
        delete process.env.GEMINI_API_KEY;
        try {
            const empty = await request('/api/public/ai-coach', { method: 'POST', body: {} });
            assert.equal(empty.status, 400);

            const tooLong = await request('/api/public/ai-coach', { method: 'POST', body: { question: 'a'.repeat(501) } });
            assert.equal(tooLong.status, 400);

            const badGoal = await request('/api/public/ai-coach', {
                method: 'POST',
                body: { goal: 'Hack', level: 'Orta', days: 3 }
            });
            assert.equal(badGoal.status, 400);

            const noKey = await request('/api/public/ai-coach', {
                method: 'POST',
                body: { question: 'Haftada 3 gün nasıl çalışmalıyım?' }
            });
            assert.equal(noKey.status, 503);
            assert.equal(noKey.data.ok, false);
            assert.equal(noKey.data.fallback, true);

            const sameOrigin = await request('/api/public/ai-coach', {
                method: 'POST',
                headers: { Origin: baseUrl },
                body: { goal: 'Kas Kazanımı', level: 'Orta', days: 4 }
            });
            assert.equal(sameOrigin.status, 503);

            const crossOrigin = await request('/api/public/ai-coach', {
                method: 'POST',
                headers: { Origin: 'https://evil.example' },
                body: { question: 'merhaba' }
            });
            assert.equal(crossOrigin.status, 403);
        } finally {
            if (savedKey !== undefined) process.env.GEMINI_API_KEY = savedKey;
        }
    });
});
