(() => {
    const state = {
        user: null,
        section: 'dashboard',
        page: 1,
        limit: 8,
        search: '',
        filter: '',
        categoriesCache: [],
        exercisesCache: [],
        editingId: null,
        pendingAction: null
    };

    const el = {
        toastContainer: document.getElementById('toastContainer'),
        authScreen: document.getElementById('authScreen'),
        setupForm: document.getElementById('setupForm'),
        setupError: document.getElementById('setupError'),
        loginForm: document.getElementById('loginForm'),
        loginError: document.getElementById('loginError'),
        adminApp: document.getElementById('adminApp'),
        sidebar: document.getElementById('sidebar'),
        sidebarBackdrop: document.getElementById('sidebarBackdrop'),
        mobileMenuBtn: document.getElementById('mobileMenuBtn'),
        closeSidebarBtn: document.getElementById('closeSidebarBtn'),
        pageTitle: document.getElementById('pageTitle'),
        adminUserBadge: document.getElementById('adminUserBadge'),
        unreadBadge: document.getElementById('unreadBadge'),
        logoutBtn: document.getElementById('logoutBtn'),
        dashboardView: document.getElementById('dashboardView'),
        crudView: document.getElementById('crudView'),
        settingsView: document.getElementById('settingsView'),
        statCardsGrid: document.getElementById('statCardsGrid'),
        categoryChartContainer: document.getElementById('categoryChartContainer'),
        difficultyChartContainer: document.getElementById('difficultyChartContainer'),
        recentItemsBody: document.getElementById('recentItemsBody'),
        recentLogsBody: document.getElementById('recentLogsBody'),
        crudSearch: document.getElementById('crudSearch'),
        crudFilter: document.getElementById('crudFilter'),
        crudCreateBtn: document.getElementById('crudCreateBtn'),
        crudTableHead: document.getElementById('crudTableHead'),
        crudTableBody: document.getElementById('crudTableBody'),
        crudEmptyState: document.getElementById('crudEmptyState'),
        paginationInfo: document.getElementById('paginationInfo'),
        pageIndicator: document.getElementById('pageIndicator'),
        prevPageBtn: document.getElementById('prevPageBtn'),
        nextPageBtn: document.getElementById('nextPageBtn'),
        crudModal: document.getElementById('crudModal'),
        crudModalTitle: document.getElementById('crudModalTitle'),
        crudModalClose: document.getElementById('crudModalClose'),
        crudCancelBtn: document.getElementById('crudCancelBtn'),
        crudForm: document.getElementById('crudForm'),
        crudFormError: document.getElementById('crudFormError'),
        crudFormFields: document.getElementById('crudFormFields'),
        confirmModal: document.getElementById('confirmModal'),
        confirmModalTitle: document.getElementById('confirmModalTitle'),
        confirmMessage: document.getElementById('confirmMessage'),
        confirmCloseBtn: document.getElementById('confirmCloseBtn'),
        confirmCancelBtn: document.getElementById('confirmCancelBtn'),
        confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
        settingsForm: document.getElementById('settingsForm'),
        passwordForm: document.getElementById('passwordForm'),
        createBackupBtn: document.getElementById('createBackupBtn'),
        restoreFileInput: document.getElementById('restoreFileInput'),
        restoreUploadBtn: document.getElementById('restoreUploadBtn'),
        backupsTableBody: document.getElementById('backupsTableBody')
    };

    const SECTION_TITLES = {
        dashboard: 'Genel Bakış',
        exercises: 'Egzersiz Yönetimi',
        programs: 'Antrenman Programları',
        nutrition: 'Beslenme Yönetimi',
        categories: 'Kategori Yönetimi',
        contents: 'İçerik Yönetimi',
        messages: 'Gelen Mesajlar',
        users: 'Kullanıcı Yönetimi',
        settings: 'Admin Ayarları'
    };

    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type === 'error' ? 'error' : ''}`;
        toast.textContent = message;
        el.toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 3600);
    }

    function showInlineError(box, message) {
        if (!message) {
            box.classList.add('gizli');
            box.textContent = '';
            return;
        }
        box.textContent = message;
        box.classList.remove('gizli');
    }

    function syncBodyModalLock() {
        const anyOpen = !el.crudModal.classList.contains('gizli') || !el.confirmModal.classList.contains('gizli');
        document.body.classList.toggle('modal-acik', anyOpen);
    }

    async function withBusyButton(button, task, busyText) {
        if (!button) return task();
        if (button.disabled) return undefined;
        const originalText = button.textContent;
        button.disabled = true;
        if (busyText) button.textContent = busyText;
        try {
            return await task();
        } finally {
            button.disabled = false;
            if (busyText) button.textContent = originalText;
        }
    }

    async function apiFetch(url, options = {}) {
        const headers = {
            'X-Requested-With': 'FitLifeAdmin',
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...(options.headers || {})
        };

        const response = await fetch(url, {
            ...options,
            credentials: 'same-origin',
            headers
        });

        let data = {};
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            data = await response.json();
        }

        if (!response.ok) {
            if (response.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/status')) {
                handleUnauthorized();
            }
            throw new Error(data.error || `İstek başarısız (${response.status})`);
        }

        return data;
    }

    function handleUnauthorized() {
        state.user = null;
        el.adminApp.classList.add('gizli');
        el.authScreen.classList.remove('gizli');
        el.setupForm.classList.add('gizli');
        el.loginForm.classList.remove('gizli');
    }

    function formatDate(isoStr) {
        if (!isoStr) return '-';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return isoStr;
        return d.toLocaleString('tr-TR', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function formatBytes(bytes) {
        if (!bytes) return '0 B';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    function createStatusPill(label, variant) {
        const span = document.createElement('span');
        span.className = `status-pill status-${variant}`;
        span.textContent = label;
        return span;
    }

    function createCell(content) {
        const td = document.createElement('td');
        if (content instanceof Node) {
            td.appendChild(content);
        } else {
            td.textContent = content ?? '-';
        }
        return td;
    }

    function toggleSidebar(open) {
        el.sidebar.classList.toggle('open', open);
        el.sidebarBackdrop.classList.toggle('gizli', !open);
    }

    // --- AUTH & SETUP ---
    async function initAuth() {
        try {
            const status = await apiFetch('/api/auth/status');
            if (status.needsSetup) {
                el.authScreen.classList.remove('gizli');
                el.setupForm.classList.remove('gizli');
                el.loginForm.classList.add('gizli');
                el.adminApp.classList.add('gizli');
                return;
            }
            if (status.authenticated && status.user?.role === 'admin') {
                enterAdminApp(status.user);
                return;
            }
            el.authScreen.classList.remove('gizli');
            el.setupForm.classList.add('gizli');
            el.loginForm.classList.remove('gizli');
            el.adminApp.classList.add('gizli');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    async function enterAdminApp(user) {
        state.user = user;
        el.adminUserBadge.textContent = `${user.fullName || user.username} (${user.role})`;
        el.authScreen.classList.add('gizli');
        el.adminApp.classList.remove('gizli');
        await refreshLookups();
        await navigateTo('dashboard');
    }

    async function refreshLookups() {
        try {
            const [catsRes, exRes] = await Promise.all([
                apiFetch('/api/admin/categories/all'),
                apiFetch('/api/admin/exercises/all')
            ]);
            state.categoriesCache = catsRes.items || [];
            state.exercisesCache = exRes.items || [];
        } catch {
            // Ignored if logged out
        }
    }

    el.setupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showInlineError(el.setupError, '');
        const submitBtn = el.setupForm.querySelector('button[type="submit"]');
        const username = document.getElementById('setupUsername').value.trim();
        const fullName = document.getElementById('setupFullName').value.trim();
        const email = document.getElementById('setupEmail').value.trim();
        const password = document.getElementById('setupPassword').value;

        await withBusyButton(submitBtn, async () => {
            try {
                const res = await apiFetch('/api/auth/setup', {
                    method: 'POST',
                    body: JSON.stringify({ username, fullName, email, password })
                });
                showToast('Yönetici hesabı oluşturuldu!');
                el.setupForm.reset();
                await enterAdminApp(res.user);
            } catch (err) {
                showInlineError(el.setupError, err.message);
            }
        }, 'Oluşturuluyor...');
    });

    el.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showInlineError(el.loginError, '');
        const submitBtn = el.loginForm.querySelector('button[type="submit"]');
        const identifier = document.getElementById('loginIdentifier').value.trim();
        const password = document.getElementById('loginPassword').value;

        await withBusyButton(submitBtn, async () => {
            try {
                const res = await apiFetch('/api/auth/login', {
                    method: 'POST',
                    body: JSON.stringify({ identifier, password })
                });
                showToast('Başarıyla giriş yapıldı.');
                el.loginForm.reset();
                await enterAdminApp(res.user);
            } catch (err) {
                showInlineError(el.loginError, err.message);
            }
        }, 'Giriş yapılıyor...');
    });

    el.logoutBtn.addEventListener('click', async () => {
        try {
            await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch {
            // Proceed to clear UI
        }
        handleUnauthorized();
        showToast('Oturum kapatıldı.');
    });

    // --- NAVIGATION ---
    async function navigateTo(section) {
        state.section = section;
        state.page = 1;
        state.search = '';
        state.filter = '';
        el.crudSearch.value = '';
        el.pageTitle.textContent = SECTION_TITLES[section] || 'Yönetim Paneli';

        document.querySelectorAll('.nav-item').forEach((btn) => {
            btn.classList.toggle('aktif', btn.dataset.section === section);
        });

        toggleSidebar(false);

        el.dashboardView.classList.toggle('gizli', section !== 'dashboard');
        el.settingsView.classList.toggle('gizli', section !== 'settings');
        el.crudView.classList.toggle('gizli', section === 'dashboard' || section === 'settings');

        if (section === 'dashboard') {
            await loadDashboard();
        } else if (section === 'settings') {
            await loadSettings();
        } else {
            configureCrudToolbar(section);
            await loadCrudTable();
        }
    }

    document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.addEventListener('click', () => navigateTo(btn.dataset.section));
    });

    el.mobileMenuBtn.addEventListener('click', () => toggleSidebar(true));
    el.closeSidebarBtn.addEventListener('click', () => toggleSidebar(false));
    el.sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));

    // --- DASHBOARD & SVG CHARTS ---
    function createSvgEl(tag, attrs = {}) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k, v] of Object.entries(attrs)) {
            node.setAttribute(k, String(v));
        }
        return node;
    }

    function renderCategoryBarChart(data) {
        el.categoryChartContainer.textContent = '';
        if (!data || data.length === 0) {
            const p = document.createElement('p');
            p.className = 'empty-state';
            p.textContent = 'Grafik için kategori verisi yok.';
            el.categoryChartContainer.appendChild(p);
            return;
        }

        const width = 460;
        const rowGap = 46;
        const height = data.length * rowGap + 20;
        const maxVal = Math.max(1, ...data.map((d) => Math.max(d.programCount, d.exerciseCount)));

        const svg = createSvgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart-svg' });

        data.forEach((item, idx) => {
            const yBase = 16 + idx * rowGap;
            const label = createSvgEl('text', { x: 0, y: yBase, fill: '#ddd', 'font-size': '12', 'font-weight': 'bold' });
            const titleEl = createSvgEl('title');
            titleEl.textContent = item.name;
            const shortName = item.name.length > 14 ? `${item.name.slice(0, 13)}…` : item.name;
            label.append(titleEl, document.createTextNode(shortName));
            svg.appendChild(label);

            const maxBarW = 280;
            const prgW = Math.max(4, Math.round((item.programCount / maxVal) * maxBarW));
            const exW = Math.max(4, Math.round((item.exerciseCount / maxVal) * maxBarW));

            svg.appendChild(createSvgEl('rect', { x: 120, y: yBase - 12, width: prgW, height: 10, rx: 3, fill: '#39d353' }));
            const prgText = createSvgEl('text', { x: 126 + prgW, y: yBase - 3, fill: '#39d353', 'font-size': '11' });
            prgText.textContent = `${item.programCount} Prog.`;
            svg.appendChild(prgText);

            svg.appendChild(createSvgEl('rect', { x: 120, y: yBase + 3, width: exW, height: 10, rx: 3, fill: '#4da3ff' }));
            const exText = createSvgEl('text', { x: 126 + exW, y: yBase + 12, fill: '#7eb6ff', 'font-size': '11' });
            exText.textContent = `${item.exerciseCount} Egz.`;
            svg.appendChild(exText);
        });

        const legend = document.createElement('div');
        legend.className = 'chart-legend';
        [
            { color: '#39d353', text: 'Antrenman Programı' },
            { color: '#4da3ff', text: 'Egzersiz' }
        ].forEach((entry) => {
            const item = document.createElement('span');
            item.className = 'legend-item';
            const dot = createSvgEl('svg', { width: 10, height: 10 });
            dot.appendChild(createSvgEl('rect', { width: 10, height: 10, rx: 2, fill: entry.color }));
            item.appendChild(dot);
            item.appendChild(document.createTextNode(entry.text));
            legend.appendChild(item);
        });

        el.categoryChartContainer.appendChild(svg);
        el.categoryChartContainer.appendChild(legend);
    }

    function renderDifficultyChart(data) {
        el.difficultyChartContainer.textContent = '';
        if (!data || data.length === 0) {
            const p = document.createElement('p');
            p.className = 'empty-state';
            p.textContent = 'Grafik için egzersiz verisi yok.';
            el.difficultyChartContainer.appendChild(p);
            return;
        }

        const total = data.reduce((sum, item) => sum + item.count, 0) || 1;
        const palette = ['#39d353', '#f0b429', '#ff6b6b', '#4da3ff'];
        const svg = createSvgEl('svg', { viewBox: '0 0 360 180', class: 'chart-svg' });

        const cx = 95;
        const cy = 90;
        const r = 62;
        const circumference = 2 * Math.PI * r;
        let offset = 0;

        data.forEach((item, idx) => {
            const sliceLen = (item.count / total) * circumference;
            const color = palette[idx % palette.length];
            const circle = createSvgEl('circle', {
                cx,
                cy,
                r,
                fill: 'transparent',
                stroke: color,
                'stroke-width': 22,
                'stroke-dasharray': `${sliceLen} ${circumference}`,
                'stroke-dashoffset': -offset,
                transform: `rotate(-90 ${cx} ${cy})`
            });
            svg.appendChild(circle);
            offset += sliceLen;

            const ly = 52 + idx * 30;
            svg.appendChild(createSvgEl('rect', { x: 195, y: ly - 10, width: 12, height: 12, rx: 3, fill: color }));
            const txt = createSvgEl('text', { x: 215, y: ly, fill: '#ddd', 'font-size': '13' });
            const pct = Math.round((item.count / total) * 100);
            txt.textContent = `${item.label}: ${item.count} (%${pct})`;
            svg.appendChild(txt);
        });

        const centerTotal = createSvgEl('text', { x: cx, y: cy + 5, 'text-anchor': 'middle', fill: '#fff', 'font-size': '20', 'font-weight': 'bold' });
        centerTotal.textContent = String(total);
        svg.appendChild(centerTotal);

        el.difficultyChartContainer.appendChild(svg);
    }

    async function loadDashboard() {
        try {
            const data = await apiFetch('/api/admin/dashboard');
            const c = data.counts;

            updateUnreadBadge(c.unreadMessages);

            const cards = [
                { label: 'Toplam Egzersiz', value: c.exercises, sub: 'Kayıtlı egzersiz hareketi' },
                { label: 'Antrenman Programı', value: c.programs, sub: 'Ana sitede listelenen programlar' },
                { label: 'Beslenme İçeriği', value: c.nutrition, sub: 'Beslenme rehberi kartları' },
                { label: 'Toplam Kategori', value: c.categories, sub: 'Aktif/pasif kas grupları' },
                { label: 'Toplam Kullanıcı', value: c.users, sub: 'Yönetici, editör ve üyeler' },
                { label: 'Okunmamış Mesaj', value: c.unreadMessages, sub: `Toplam ${c.totalMessages} iletişim mesajı` }
            ];

            el.statCardsGrid.textContent = '';
            cards.forEach((card) => {
                const box = document.createElement('div');
                box.className = 'stat-card';
                const lbl = document.createElement('span');
                lbl.className = 'stat-label';
                lbl.textContent = card.label;
                const val = document.createElement('strong');
                val.className = 'stat-value';
                val.textContent = String(card.value);
                const sub = document.createElement('span');
                sub.className = 'stat-sub';
                sub.textContent = card.sub;
                box.append(lbl, val, sub);
                el.statCardsGrid.appendChild(box);
            });

            renderCategoryBarChart(data.charts.categoryBreakdown);
            renderDifficultyChart(data.charts.difficultyBreakdown);

            el.recentItemsBody.textContent = '';
            if (!data.recentItems || data.recentItems.length === 0) {
                const tr = document.createElement('tr');
                const td = document.createElement('td');
                td.colSpan = 4;
                td.className = 'empty-state';
                td.textContent = 'Henüz eklenen içerik bulunmuyor.';
                tr.appendChild(td);
                el.recentItemsBody.appendChild(tr);
            } else {
                data.recentItems.forEach((item) => {
                    const tr = document.createElement('tr');
                    tr.append(
                        createCell(createStatusPill(item.type, 'info')),
                        createCell(item.code),
                        createCell(item.name),
                        createCell(formatDate(item.created_at))
                    );
                    el.recentItemsBody.appendChild(tr);
                });
            }

            el.recentLogsBody.textContent = '';
            if (!data.recentLogs || data.recentLogs.length === 0) {
                const tr = document.createElement('tr');
                const td = document.createElement('td');
                td.colSpan = 4;
                td.className = 'empty-state';
                td.textContent = 'Henüz sistem işlem kaydı bulunmuyor.';
                tr.appendChild(td);
                el.recentLogsBody.appendChild(tr);
            } else {
                data.recentLogs.forEach((log) => {
                    const tr = document.createElement('tr');
                    tr.append(
                        createCell(log.action),
                        createCell(log.entity_type),
                        createCell(log.actor),
                        createCell(log.details || '-')
                    );
                    el.recentLogsBody.appendChild(tr);
                });
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    // --- CRUD CONFIGS ---
    const MODULE_SCHEMAS = {
        exercises: {
            endpoint: '/api/admin/exercises',
            createLabel: '+ Yeni Egzersiz Ekle',
            searchPlaceholder: 'Kod, egzersiz adı, kas grubu veya ekipman ara...',
            filterParam: 'categoryId',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Kategoriler' },
                ...state.categoriesCache.map((c) => ({ value: String(c.id), label: c.name }))
            ],
            columns: ['Kod', 'Egzersiz Adı', 'Kategori', 'Kas Grubu', 'Zorluk', 'Set/Tekrar', 'Durum', 'İşlemler'],
            renderRow: (item) => [
                item.code,
                item.name,
                item.category_name,
                item.muscle_group,
                item.difficulty,
                item.sets_reps,
                createStatusPill(item.is_active ? 'Aktif' : 'Pasif', item.is_active ? 'active' : 'inactive')
            ],
            fields: () => [
                { name: 'name', label: 'Egzersiz Adı *', type: 'text', required: true },
                {
                    name: 'category_id',
                    label: 'Kategori *',
                    type: 'select',
                    required: true,
                    options: state.categoriesCache.map((c) => ({ value: String(c.id), label: c.name }))
                },
                { name: 'muscle_group', label: 'Hedef Kas Grubu *', type: 'text', required: true, placeholder: 'Örn: Göğüs' },
                {
                    name: 'difficulty',
                    label: 'Zorluk Seviyesi *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: 'Başlangıç', label: 'Başlangıç' },
                        { value: 'Orta', label: 'Orta' },
                        { value: 'İleri', label: 'İleri' }
                    ]
                },
                { name: 'equipment', label: 'Ekipman *', type: 'text', required: true, placeholder: 'Örn: Barbell & Bench' },
                { name: 'sets_reps', label: 'Set / Tekrar *', type: 'text', required: true, placeholder: 'Örn: 4 Set x 8-10 Tekrar' },
                {
                    name: 'is_active',
                    label: 'Yayın Durumu *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: '1', label: 'Aktif' },
                        { value: '0', label: 'Pasif' }
                    ]
                },
                { name: 'instructions', label: 'Uygulama Talimatı *', type: 'textarea', required: true, fullSpan: true }
            ]
        },
        programs: {
            endpoint: '/api/admin/programs',
            createLabel: '+ Yeni Program Ekle',
            searchPlaceholder: 'Kod, başlık veya açıklama ara...',
            filterParam: 'categoryId',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Kategoriler' },
                ...state.categoriesCache.map((c) => ({ value: String(c.id), label: c.name }))
            ],
            columns: ['Kod', 'Program Başlığı', 'Kategori', 'Zorluk', 'Süre', 'Durum', 'İşlemler'],
            renderRow: (item) => [
                item.code,
                item.title,
                item.category_name,
                item.difficulty,
                `${item.duration_minutes} dk`,
                createStatusPill(item.is_active ? 'Aktif' : 'Pasif', item.is_active ? 'active' : 'inactive')
            ],
            fields: () => [
                { name: 'title', label: 'Program Başlığı *', type: 'text', required: true },
                {
                    name: 'category_id',
                    label: 'Kategori *',
                    type: 'select',
                    required: true,
                    options: state.categoriesCache.map((c) => ({ value: String(c.id), label: c.name }))
                },
                {
                    name: 'difficulty',
                    label: 'Zorluk Seviyesi *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: 'Başlangıç', label: 'Başlangıç' },
                        { value: 'Orta', label: 'Orta' },
                        { value: 'İleri', label: 'İleri' }
                    ]
                },
                { name: 'duration_minutes', label: 'Süre (Dakika) *', type: 'number', required: true, min: 5, max: 240, defaultValue: 45 },
                {
                    name: 'is_active',
                    label: 'Ana Sitede Yayınla *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: '1', label: 'Aktif' },
                        { value: '0', label: 'Pasif' }
                    ]
                },
                { name: 'description', label: 'Kart Açıklaması *', type: 'textarea', required: true, fullSpan: true },
                { name: 'detail_text', label: 'Detay Penceresi Metni (Set / Dinlenme) *', type: 'textarea', required: true, fullSpan: true },
                {
                    name: 'exercise_ids',
                    label: 'Bağlı Egzersizler',
                    type: 'multicheck',
                    fullSpan: true,
                    options: state.exercisesCache.map((ex) => ({ value: String(ex.id), label: `${ex.code} - ${ex.name}` }))
                }
            ]
        },
        nutrition: {
            endpoint: '/api/admin/nutrition',
            createLabel: '+ Yeni Beslenme İçeriği',
            searchPlaceholder: 'Kod, başlık, etiket veya öneri ara...',
            filterParam: '',
            getFilterOptions: () => [],
            columns: ['Kod', 'Başlık', 'Etiket', 'Kalori', 'Protein/Makro', 'Durum', 'İşlemler'],
            renderRow: (item) => [
                item.code,
                item.title,
                item.category_tag,
                item.calories_info,
                item.protein_info,
                createStatusPill(item.is_active ? 'Aktif' : 'Pasif', item.is_active ? 'active' : 'inactive')
            ],
            fields: () => [
                { name: 'title', label: 'Başlık *', type: 'text', required: true },
                { name: 'category_tag', label: 'Kategori Etiketi *', type: 'text', required: true, placeholder: 'Örn: Protein & Kas Onarımı' },
                { name: 'calories_info', label: 'Kalori Bilgisi *', type: 'text', required: true, placeholder: 'Örn: 450-550 kcal' },
                { name: 'protein_info', label: 'Makro / Protein Bilgisi *', type: 'text', required: true, placeholder: 'Örn: 35-45 g protein' },
                {
                    name: 'is_active',
                    label: 'Yayın Durumu *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: '1', label: 'Aktif' },
                        { value: '0', label: 'Pasif' }
                    ]
                },
                { name: 'summary', label: 'Özet Açıklama *', type: 'textarea', required: true, fullSpan: true },
                { name: 'tips', label: 'Uygulama Önerisi *', type: 'textarea', required: true, fullSpan: true }
            ]
        },
        categories: {
            endpoint: '/api/admin/categories',
            createLabel: '+ Yeni Kategori Ekle',
            searchPlaceholder: 'Kategori adı, slug veya açıklama ara...',
            filterParam: 'status',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Durumlar' },
                { value: 'active', label: 'Aktif' },
                { value: 'inactive', label: 'Pasif' }
            ],
            columns: ['ID', 'Kategori Adı', 'Slug', 'Sıra', 'Program / Egzersiz', 'Durum', 'İşlemler'],
            renderRow: (item) => [
                `#${item.id}`,
                item.name,
                item.slug,
                String(item.display_order),
                `${item.program_count} Prog. / ${item.exercise_count} Egz.`,
                createStatusPill(item.is_active ? 'Aktif' : 'Pasif', item.is_active ? 'active' : 'inactive')
            ],
            fields: () => [
                { name: 'name', label: 'Kategori Adı *', type: 'text', required: true },
                { name: 'slug', label: 'Slug (Boş bırakılırsa otomatik üretilir)', type: 'text', required: false },
                { name: 'display_order', label: 'Görüntüleme Sırası *', type: 'number', required: true, min: 0, max: 999, defaultValue: 1 },
                {
                    name: 'is_active',
                    label: 'Durum *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: '1', label: 'Aktif' },
                        { value: '0', label: 'Pasif' }
                    ]
                },
                { name: 'description', label: 'Kategori Açıklaması *', type: 'textarea', required: true, fullSpan: true }
            ]
        },
        contents: {
            endpoint: '/api/admin/contents',
            createLabel: '+ Yeni İçerik Bloğu',
            searchPlaceholder: 'Anahtar, bölüm veya başlık ara...',
            filterParam: 'status',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Durumlar' },
                { value: 'published', label: 'Yayında' },
                { value: 'draft', label: 'Taslak' }
            ],
            columns: ['ID', 'Anahtar', 'Bölüm', 'Başlık', 'Durum', 'Güncelleme', 'İşlemler'],
            renderRow: (item) => [
                `#${item.id}`,
                item.content_key,
                item.section,
                item.title,
                createStatusPill(item.status === 'published' ? 'Yayında' : 'Taslak', item.status === 'published' ? 'active' : 'inactive'),
                formatDate(item.updated_at)
            ],
            fields: () => [
                { name: 'content_key', label: 'İçerik Anahtarı *', type: 'text', required: true, placeholder: 'Örn: hero' },
                { name: 'section', label: 'Bölüm Adı *', type: 'text', required: true, placeholder: 'Örn: Ana Sayfa (Hero)' },
                { name: 'title', label: 'Başlık *', type: 'text', required: true },
                { name: 'cta_text', label: 'Buton Metni (Opsiyonel)', type: 'text', required: false },
                {
                    name: 'status',
                    label: 'Yayın Durumu *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: 'published', label: 'Yayında' },
                        { value: 'draft', label: 'Taslak' }
                    ]
                },
                { name: 'body', label: 'İçerik Metni *', type: 'textarea', required: true, fullSpan: true }
            ]
        },
        messages: {
            endpoint: '/api/admin/messages',
            createLabel: null,
            searchPlaceholder: 'Gönderen adı, e-posta veya mesaj ara...',
            filterParam: 'status',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Mesajlar' },
                { value: 'unread', label: 'Okunmamış' },
                { value: 'read', label: 'Okundu' }
            ],
            columns: ['ID', 'Gönderen', 'E-posta', 'Mesaj Özeti', 'Durum', 'Tarih', 'İşlemler'],
            renderRow: (item) => [
                `#${item.id}`,
                item.sender_name,
                item.sender_email,
                item.message.length > 60 ? `${item.message.slice(0, 60)}...` : item.message,
                createStatusPill(item.is_read ? 'Okundu' : 'Yeni', item.is_read ? 'info' : 'active'),
                formatDate(item.created_at)
            ]
        },
        users: {
            endpoint: '/api/admin/users',
            createLabel: '+ Yeni Kullanıcı Ekle',
            searchPlaceholder: 'Kullanıcı adı, ad soyad veya e-posta ara...',
            filterParam: 'role',
            getFilterOptions: () => [
                { value: '', label: 'Tüm Roller' },
                { value: 'admin', label: 'Admin' },
                { value: 'editor', label: 'Editör' },
                { value: 'member', label: 'Üye' }
            ],
            columns: ['ID', 'Kullanıcı Adı', 'Ad Soyad', 'E-posta', 'Rol', 'Durum', 'İşlemler'],
            renderRow: (item) => [
                `#${item.id}`,
                item.username,
                item.full_name,
                item.email,
                createStatusPill(item.role.toUpperCase(), item.role === 'admin' ? 'active' : 'info'),
                createStatusPill(item.is_active ? 'Aktif' : 'Pasif', item.is_active ? 'active' : 'inactive')
            ],
            fields: (isEdit) => [
                { name: 'username', label: 'Kullanıcı Adı *', type: 'text', required: true },
                { name: 'full_name', label: 'Ad Soyad *', type: 'text', required: true },
                { name: 'email', label: 'E-posta *', type: 'email', required: true },
                {
                    name: 'role',
                    label: 'Rol *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: 'member', label: 'Üye' },
                        { value: 'editor', label: 'Editör' },
                        { value: 'admin', label: 'Admin' }
                    ]
                },
                {
                    name: 'password',
                    label: isEdit ? 'Yeni Şifre (Değişmeyecekse boş bırakın)' : 'Şifre (En az 8 karakter, harf+rakam) *',
                    type: 'password',
                    required: !isEdit
                },
                {
                    name: 'is_active',
                    label: 'Hesap Durumu *',
                    type: 'select',
                    required: true,
                    options: [
                        { value: '1', label: 'Aktif' },
                        { value: '0', label: 'Pasif' }
                    ]
                }
            ]
        }
    };

    function configureCrudToolbar(section) {
        const schema = MODULE_SCHEMAS[section];
        el.crudSearch.placeholder = schema.searchPlaceholder;
        if (schema.createLabel) {
            el.crudCreateBtn.textContent = schema.createLabel;
            el.crudCreateBtn.classList.remove('gizli');
        } else {
            el.crudCreateBtn.classList.add('gizli');
        }

        const filterOpts = schema.getFilterOptions();
        el.crudFilter.textContent = '';
        if (filterOpts.length > 0) {
            filterOpts.forEach((opt) => {
                const option = document.createElement('option');
                option.value = opt.value;
                option.textContent = opt.label;
                el.crudFilter.appendChild(option);
            });
            el.crudFilter.classList.remove('gizli');
        } else {
            el.crudFilter.classList.add('gizli');
        }
    }

    async function loadCrudTable() {
        const schema = MODULE_SCHEMAS[state.section];
        if (!schema) return;

        const params = new URLSearchParams({
            page: String(state.page),
            limit: String(state.limit)
        });
        if (state.search) params.set('search', state.search);
        if (state.filter && schema.filterParam) params.set(schema.filterParam, state.filter);

        try {
            const data = await apiFetch(`${schema.endpoint}?${params.toString()}`);
            renderCrudTable(schema, data.items || [], data.pagination);
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    function renderCrudTable(schema, items, pagination) {
        el.crudTableHead.textContent = '';
        const headRow = document.createElement('tr');
        schema.columns.forEach((col) => {
            const th = document.createElement('th');
            th.textContent = col;
            headRow.appendChild(th);
        });
        el.crudTableHead.appendChild(headRow);

        el.crudTableBody.textContent = '';
        el.crudEmptyState.classList.toggle('gizli', items.length > 0);

        items.forEach((item) => {
            const tr = document.createElement('tr');
            schema.renderRow(item).forEach((val) => {
                tr.appendChild(createCell(val));
            });

            const actionTd = document.createElement('td');
            const actionsWrap = document.createElement('div');
            actionsWrap.className = 'table-actions';

            if (state.section === 'messages') {
                const readBtn = document.createElement('button');
                readBtn.type = 'button';
                readBtn.className = 'btn-outline-sm';
                readBtn.textContent = 'Oku';
                readBtn.addEventListener('click', () => openMessageDetail(item));
                actionsWrap.appendChild(readBtn);

                const toggleBtn = document.createElement('button');
                toggleBtn.type = 'button';
                toggleBtn.className = 'btn-outline-sm';
                toggleBtn.textContent = item.is_read ? 'Okunmadı Yap' : 'Okundu İşaretle';
                toggleBtn.addEventListener('click', () => toggleMessageRead(item));
                actionsWrap.appendChild(toggleBtn);
            } else {
                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'btn-outline-sm';
                editBtn.textContent = 'Düzenle';
                editBtn.addEventListener('click', () => openCrudModal(item));
                actionsWrap.appendChild(editBtn);
            }

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn-danger-sm';
            delBtn.textContent = 'Sil';
            delBtn.addEventListener('click', () => openDeleteConfirm(item));
            actionsWrap.appendChild(delBtn);

            actionTd.appendChild(actionsWrap);
            tr.appendChild(actionTd);
            el.crudTableBody.appendChild(tr);
        });

        state.page = pagination.page;
        el.paginationInfo.textContent = `Toplam ${pagination.total} kayıt`;
        el.pageIndicator.textContent = `${pagination.page} / ${pagination.totalPages}`;
        el.prevPageBtn.disabled = pagination.page <= 1;
        el.nextPageBtn.disabled = pagination.page >= pagination.totalPages;
    }

    function updateUnreadBadge(count) {
        const unread = Number(count) || 0;
        el.unreadBadge.textContent = String(unread);
        el.unreadBadge.classList.toggle('gizli', unread === 0);
    }

    async function refreshUnreadBadge() {
        try {
            const dash = await apiFetch('/api/admin/dashboard');
            updateUnreadBadge(dash.counts.unreadMessages);
        } catch {
            // Ignored if logged out
        }
    }

    async function toggleMessageRead(item) {
        try {
            await apiFetch(`/api/admin/messages/${item.id}/read`, {
                method: 'PATCH',
                body: JSON.stringify({ is_read: item.is_read ? 0 : 1 })
            });
            showToast('Mesaj durumu güncellendi.');
            await loadCrudTable();
            await refreshUnreadBadge();
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    let searchTimer = null;
    el.crudSearch.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            state.search = el.crudSearch.value.trim();
            state.page = 1;
            loadCrudTable();
        }, 250);
    });

    el.crudFilter.addEventListener('change', () => {
        state.filter = el.crudFilter.value;
        state.page = 1;
        loadCrudTable();
    });

    el.prevPageBtn.addEventListener('click', () => {
        if (state.page > 1) {
            state.page--;
            loadCrudTable();
        }
    });

    el.nextPageBtn.addEventListener('click', () => {
        state.page++;
        loadCrudTable();
    });

    // --- CREATE / UPDATE MODAL ---
    el.crudCreateBtn.addEventListener('click', () => openCrudModal(null));
    el.crudModalClose.addEventListener('click', closeCrudModal);
    el.crudCancelBtn.addEventListener('click', closeCrudModal);
    el.crudModal.addEventListener('click', (e) => {
        if (e.target === el.crudModal) closeCrudModal();
    });

    function openCrudModal(item) {
        const schema = MODULE_SCHEMAS[state.section];
        if (!schema || !schema.fields) return;

        state.editingId = item ? item.id : null;
        el.crudModalTitle.textContent = item ? `${SECTION_TITLES[state.section]} - Düzenle` : `${SECTION_TITLES[state.section]} - Yeni Kayıt`;
        showInlineError(el.crudFormError, '');
        el.crudFormFields.textContent = '';

        const fields = schema.fields(Boolean(item));
        fields.forEach((field) => {
            const group = document.createElement('div');
            group.className = `field-group ${field.fullSpan ? 'full-span' : ''}`;

            const label = document.createElement('label');
            label.textContent = field.label;
            const inputId = `field_${field.name}`;
            label.setAttribute('for', inputId);
            group.appendChild(label);

            let control;
            if (field.type === 'select') {
                control = document.createElement('select');
                control.id = inputId;
                control.name = field.name;
                control.required = Boolean(field.required);
                (field.options || []).forEach((opt) => {
                    const o = document.createElement('option');
                    o.value = opt.value;
                    o.textContent = opt.label;
                    control.appendChild(o);
                });
                if (item && item[field.name] !== undefined && item[field.name] !== null) {
                    control.value = String(item[field.name]);
                }
            } else if (field.type === 'textarea') {
                control = document.createElement('textarea');
                control.id = inputId;
                control.name = field.name;
                control.rows = 3;
                control.required = Boolean(field.required);
                control.value = item ? String(item[field.name] || '') : '';
            } else if (field.type === 'multicheck') {
                control = document.createElement('div');
                control.className = 'checkbox-list';
                const selectedSet = new Set((item?.exercise_ids || []).map(String));
                (field.options || []).forEach((opt) => {
                    const lbl = document.createElement('label');
                    lbl.className = 'checkbox-item';
                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.name = field.name;
                    cb.value = opt.value;
                    cb.checked = selectedSet.has(opt.value);
                    lbl.append(cb, document.createTextNode(opt.label));
                    control.appendChild(lbl);
                });
            } else {
                control = document.createElement('input');
                control.type = field.type || 'text';
                control.id = inputId;
                control.name = field.name;
                control.required = Boolean(field.required);
                if (field.placeholder) control.placeholder = field.placeholder;
                if (field.min !== undefined) control.min = String(field.min);
                if (field.max !== undefined) control.max = String(field.max);
                if (item && item[field.name] !== undefined && item[field.name] !== null && field.type !== 'password') {
                    control.value = String(item[field.name]);
                } else if (!item && field.defaultValue !== undefined) {
                    control.value = String(field.defaultValue);
                }
            }

            group.appendChild(control);
            el.crudFormFields.appendChild(group);
        });

        el.crudModal.classList.remove('gizli');
        syncBodyModalLock();
    }

    function closeCrudModal() {
        el.crudModal.classList.add('gizli');
        state.editingId = null;
        syncBodyModalLock();
    }

    el.crudForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showInlineError(el.crudFormError, '');

        const schema = MODULE_SCHEMAS[state.section];
        const fields = schema.fields(Boolean(state.editingId));
        const payload = {};

        for (const field of fields) {
            if (field.type === 'multicheck') {
                const checked = Array.from(el.crudFormFields.querySelectorAll(`input[name="${field.name}"]:checked`))
                    .map((cb) => Number(cb.value));
                payload[field.name] = checked;
                continue;
            }

            const input = el.crudFormFields.querySelector(`[name="${field.name}"]`);
            const rawVal = input ? input.value.trim() : '';

            if (field.required && !rawVal) {
                showInlineError(el.crudFormError, `"${field.label.replace(' *', '')}" alanı zorunludur.`);
                input?.focus();
                return;
            }

            if (field.type === 'number') {
                payload[field.name] = Number(rawVal);
            } else {
                payload[field.name] = rawVal;
            }
        }

        const submitBtn = document.getElementById('crudSubmitBtn');
        await withBusyButton(submitBtn, async () => {
            try {
                const isEdit = Boolean(state.editingId);
                const url = isEdit ? `${schema.endpoint}/${state.editingId}` : schema.endpoint;
                await apiFetch(url, {
                    method: isEdit ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                });

                closeCrudModal();
                showToast(isEdit ? 'Kayıt başarıyla güncellendi.' : 'Yeni kayıt başarıyla eklendi.');
                if (state.section === 'categories' || state.section === 'exercises') {
                    await refreshLookups();
                }
                await loadCrudTable();
            } catch (err) {
                showInlineError(el.crudFormError, err.message);
            }
        }, 'Kaydediliyor...');
    });

    // --- CONFIRMATION & MESSAGE DETAIL MODAL ---
    function openConfirmModal({ title, message, confirmText, confirmClass = 'btn-danger', cancelText = 'Vazgeç', hideConfirm = false, action = null }) {
        state.pendingAction = action;
        el.confirmModalTitle.textContent = title;
        el.confirmMessage.textContent = message;
        el.confirmCancelBtn.textContent = cancelText;
        if (hideConfirm) {
            el.confirmDeleteBtn.classList.add('gizli');
        } else {
            el.confirmDeleteBtn.textContent = confirmText;
            el.confirmDeleteBtn.className = confirmClass;
        }
        el.confirmModal.classList.remove('gizli');
        syncBodyModalLock();
    }

    function openMessageDetail(item) {
        const detailText = [
            `Gönderen: ${item.sender_name}`,
            `E-posta: ${item.sender_email}`,
            `Tarih: ${formatDate(item.created_at)}`,
            '',
            item.message
        ].join('\n');

        openConfirmModal({
            title: `Mesaj Detayı (#${item.id})`,
            message: detailText,
            confirmText: 'Okundu İşaretle',
            confirmClass: 'btn-primary',
            cancelText: 'Kapat',
            hideConfirm: Boolean(item.is_read),
            action: item.is_read ? null : { type: 'mark-read', item }
        });
    }

    function openDeleteConfirm(item) {
        const label = item.title || item.name || item.username || item.sender_name || item.content_key || `#${item.id}`;
        openConfirmModal({
            title: 'Silme Onayı',
            message: `"${label}" kaydını kalıcı olarak silmek istediğinizden emin misiniz?`,
            confirmText: 'Evet, Sil',
            confirmClass: 'btn-danger',
            action: { type: 'delete', item }
        });
    }

    function closeConfirmModal() {
        el.confirmModal.classList.add('gizli');
        state.pendingAction = null;
        syncBodyModalLock();
    }

    el.confirmCloseBtn.addEventListener('click', closeConfirmModal);
    el.confirmCancelBtn.addEventListener('click', closeConfirmModal);
    el.confirmModal.addEventListener('click', (e) => {
        if (e.target === el.confirmModal) closeConfirmModal();
    });

    el.confirmDeleteBtn.addEventListener('click', async () => {
        if (!state.pendingAction) return;
        const action = state.pendingAction;

        await withBusyButton(el.confirmDeleteBtn, async () => {
            if (action.type === 'mark-read') {
                await toggleMessageRead(action.item);
                closeConfirmModal();
                return;
            }

            if (action.type === 'delete') {
                const schema = MODULE_SCHEMAS[state.section];
                try {
                    await apiFetch(`${schema.endpoint}/${action.item.id}`, { method: 'DELETE' });
                    closeConfirmModal();
                    showToast('Kayıt veritabanından silindi.');
                    if (state.section === 'categories' || state.section === 'exercises') {
                        await refreshLookups();
                    }
                    if (state.section === 'messages') {
                        await refreshUnreadBadge();
                    }
                    await loadCrudTable();
                } catch (err) {
                    closeConfirmModal();
                    showToast(err.message, 'error');
                }
                return;
            }

            if (action.type === 'restore-server') {
                try {
                    const res = await apiFetch(`/api/admin/settings/restore/${encodeURIComponent(action.filename)}`, {
                        method: 'POST'
                    });
                    closeConfirmModal();
                    renderBackupsTable(res.backups);
                    await refreshLookups();
                    showToast(`${res.message} (Ön yedek: ${res.preRestoreBackup.filename})`);
                } catch (err) {
                    closeConfirmModal();
                    showToast(err.message, 'error');
                }
                return;
            }

            if (action.type === 'restore-upload') {
                try {
                    const file = action.file;
                    const buffer = await file.arrayBuffer();
                    const response = await fetch('/api/admin/settings/restore-upload', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-Requested-With': 'FitLifeAdmin',
                            'X-Backup-Filename': encodeURIComponent(file.name)
                        },
                        body: buffer
                    });
                    const contentType = response.headers.get('content-type') || '';
                    const res = contentType.includes('application/json') ? await response.json() : {};
                    if (!response.ok) {
                        if (response.status === 401) handleUnauthorized();
                        throw new Error(res.error || `Yedek geri yüklenemedi (${response.status}).`);
                    }
                    closeConfirmModal();
                    el.restoreFileInput.value = '';
                    renderBackupsTable(res.backups);
                    await refreshLookups();
                    showToast(`${res.message} (Ön yedek: ${res.preRestoreBackup.filename})`);
                } catch (err) {
                    closeConfirmModal();
                    showToast(err.message, 'error');
                }
            }
        }, 'İşleniyor...');
    });

    // --- SETTINGS & BACKUPS ---
    function renderBackupsTable(backups) {
        el.backupsTableBody.textContent = '';
        if (!backups || backups.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 4;
            td.textContent = 'Henüz oluşturulmuş veritabanı yedeği yok.';
            tr.appendChild(td);
            el.backupsTableBody.appendChild(tr);
            return;
        }
        backups.forEach((b) => {
            const tr = document.createElement('tr');

            const actionsWrap = document.createElement('div');
            actionsWrap.className = 'table-actions';

            const downloadLink = document.createElement('a');
            downloadLink.className = 'btn-outline-sm';
            downloadLink.href = `/api/admin/settings/backup/${encodeURIComponent(b.filename)}`;
            downloadLink.setAttribute('download', b.filename);
            downloadLink.textContent = 'İndir';

            const restoreBtn = document.createElement('button');
            restoreBtn.type = 'button';
            restoreBtn.className = 'btn-outline-sm';
            restoreBtn.textContent = 'Geri Yükle';
            restoreBtn.addEventListener('click', () => {
                openConfirmModal({
                    title: 'Yedekten Geri Yükleme Onayı',
                    message: `"${b.filename}" yedeğini geri yüklemek üzeresiniz. İşlem öncesi mevcut veritabanının otomatik yedeği alınacak ve mevcut veriler bu yedekle değiştirilecektir. Onaylıyor musunuz?`,
                    confirmText: 'Evet, Geri Yükle',
                    confirmClass: 'btn-primary',
                    action: { type: 'restore-server', filename: b.filename }
                });
            });

            actionsWrap.append(downloadLink, restoreBtn);

            tr.append(
                createCell(b.filename),
                createCell(formatBytes(b.sizeBytes)),
                createCell(formatDate(b.createdAt)),
                createCell(actionsWrap)
            );
            el.backupsTableBody.appendChild(tr);
        });
    }

    async function loadSettings() {
        try {
            const data = await apiFetch('/api/admin/settings');
            document.getElementById('settingSiteTitle').value = data.settings.site_title || '';
            document.getElementById('settingContactEmail').value = data.settings.contact_email || '';
            document.getElementById('settingMaintenanceNotice').value = data.settings.maintenance_notice || '';
            document.getElementById('settingAllowContact').value = data.settings.allow_public_contact === 'false' ? 'false' : 'true';
            renderBackupsTable(data.backups);
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    el.settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = el.settingsForm.querySelector('button[type="submit"]');
        await withBusyButton(submitBtn, async () => {
            try {
                await apiFetch('/api/admin/settings', {
                    method: 'PUT',
                    body: JSON.stringify({
                        site_title: document.getElementById('settingSiteTitle').value.trim(),
                        contact_email: document.getElementById('settingContactEmail').value.trim(),
                        maintenance_notice: document.getElementById('settingMaintenanceNotice').value.trim(),
                        allow_public_contact: document.getElementById('settingAllowContact').value
                    })
                });
                showToast('Site ayarları kaydedildi.');
            } catch (err) {
                showToast(err.message, 'error');
            }
        }, 'Kaydediliyor...');
    });

    el.passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const currentPassword = document.getElementById('currentPassword').value;
        const newPassword = document.getElementById('newPassword').value;
        const confirmNewPassword = document.getElementById('confirmNewPassword').value;

        if (newPassword !== confirmNewPassword) {
            showToast('Yeni şifreler birbiriyle eşleşmiyor.', 'error');
            return;
        }

        const submitBtn = el.passwordForm.querySelector('button[type="submit"]');
        await withBusyButton(submitBtn, async () => {
            try {
                const res = await apiFetch('/api/auth/password', {
                    method: 'PUT',
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                el.passwordForm.reset();
                showToast(res.message || 'Şifreniz güncellendi.');
            } catch (err) {
                showToast(err.message, 'error');
            }
        }, 'Güncelleniyor...');
    });

    el.createBackupBtn.addEventListener('click', async () => {
        await withBusyButton(el.createBackupBtn, async () => {
            try {
                const res = await apiFetch('/api/admin/settings/backup', { method: 'POST' });
                renderBackupsTable(res.backups);
                showToast(`Yedek oluşturuldu: ${res.backup.filename}`);
            } catch (err) {
                showToast(err.message, 'error');
            }
        }, 'Yedekleniyor...');
    });

    el.restoreUploadBtn.addEventListener('click', () => {
        const file = el.restoreFileInput.files && el.restoreFileInput.files[0];
        if (!file) {
            showToast('Lütfen önce bir .db yedek dosyası seçin.', 'error');
            return;
        }
        if (!file.name.toLowerCase().endsWith('.db')) {
            showToast('Yalnızca .db uzantılı SQLite yedek dosyaları kabul edilir.', 'error');
            return;
        }
        if (file.size < 4096 || file.size > 15 * 1024 * 1024) {
            showToast('Seçilen dosya boyutu geçerli bir FitLife yedeği için uygun değil.', 'error');
            return;
        }

        openConfirmModal({
            title: 'Dosyadan Geri Yükleme Onayı',
            message: `"${file.name}" dosyasını doğrulayıp veritabanını geri yüklemek üzeresiniz. İşlem öncesi mevcut veritabanının otomatik yedeği alınacaktır. Devam etmek istiyor musunuz?`,
            confirmText: 'Evet, Doğrula ve Yükle',
            confirmClass: 'btn-primary',
            action: { type: 'restore-upload', file }
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeCrudModal();
            closeConfirmModal();
            if (el.sidebar.classList.contains('open')) {
                toggleSidebar(false);
            }
        }
    });

    initAuth();
})();
