const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const {
    createBackup,
    listBackups,
    nowIso,
    resolveSafeBackupPath,
    restoreFromBackupFile
} = require('../db');
const { hashPassword, validatePasswordStrength } = require('../security');
const { logAudit, requireAdmin } = require('../middleware');
const {
    HttpError,
    getPagination,
    nextEntityCode,
    optionalText,
    parsePositiveInt,
    requireEmail,
    requireText,
    toBooleanInt,
    toSlug
} = require('../validators');

function normalizeTurkish(value) {
    return String(value ?? '').toLocaleLowerCase('tr-TR').trim();
}

function executePaginatedQuery(db, {
    selectSql,
    fromSql,
    whereClauses = [],
    params = [],
    search = '',
    searchColumns = [],
    orderBy = 'id DESC',
    page = 1,
    limit = 8
}) {
    const baseWhereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const trimmedSearch = normalizeTurkish(search);

    if (trimmedSearch && searchColumns.length > 0) {
        const allRows = db.prepare(`
            ${selectSql}
            ${fromSql}
            ${baseWhereSql}
            ORDER BY ${orderBy}
        `).all(...params);

        const fieldKeys = searchColumns.map((col) => (col.includes('.') ? col.split('.')[1] : col));
        const filtered = allRows.filter((row) =>
            fieldKeys.some((key) => normalizeTurkish(row[key]).includes(trimmedSearch))
        );

        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, totalPages);
        const offset = (safePage - 1) * limit;

        return {
            items: filtered.slice(offset, offset + limit),
            pagination: {
                page: safePage,
                limit,
                total,
                totalPages
            }
        };
    }

    const totalRow = db.prepare(`SELECT COUNT(*) AS total ${fromSql} ${baseWhereSql}`).get(...params);
    const total = Number(totalRow.total);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    const items = db.prepare(`
        ${selectSql}
        ${fromSql}
        ${baseWhereSql}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return {
        items,
        pagination: {
            page: safePage,
            limit,
            total,
            totalPages
        }
    };
}

function ensureCategoryExists(db, categoryId) {
    const cat = db.prepare('SELECT id, name FROM categories WHERE id = ?').get(categoryId);
    if (!cat) {
        throw new HttpError(400, 'Seçilen kategori bulunamadı.');
    }
    return cat;
}

function syncProgramExercises(db, programId, exerciseIds) {
    if (!Array.isArray(exerciseIds)) return;
    const uniqueIds = [...new Set(exerciseIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
    db.prepare('DELETE FROM program_exercises WHERE program_id = ?').run(programId);
    const insertStmt = db.prepare('INSERT OR IGNORE INTO program_exercises (program_id, exercise_id, order_index) VALUES (?, ?, ?)');
    uniqueIds.forEach((exId, idx) => {
        const exists = db.prepare('SELECT id FROM exercises WHERE id = ?').get(exId);
        if (exists) {
            insertStmt.run(programId, exId, idx + 1);
        }
    });
}

function createAdminRouter(db, { backupDir } = {}) {
    const router = express.Router();
    router.use(requireAdmin);

    router.get('/dashboard', (req, res) => {
        const counts = {
            exercises: db.prepare('SELECT COUNT(*) AS c FROM exercises').get().c,
            programs: db.prepare('SELECT COUNT(*) AS c FROM workout_programs').get().c,
            nutrition: db.prepare('SELECT COUNT(*) AS c FROM nutrition_items').get().c,
            categories: db.prepare('SELECT COUNT(*) AS c FROM categories').get().c,
            users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
            unreadMessages: db.prepare('SELECT COUNT(*) AS c FROM contact_messages WHERE is_read = 0').get().c,
            totalMessages: db.prepare('SELECT COUNT(*) AS c FROM contact_messages').get().c,
            contents: db.prepare('SELECT COUNT(*) AS c FROM site_contents').get().c
        };

        const categoryBreakdown = db.prepare(`
            SELECT c.id, c.name, c.slug,
                   (SELECT COUNT(*) FROM workout_programs p WHERE p.category_id = c.id) AS programCount,
                   (SELECT COUNT(*) FROM exercises e WHERE e.category_id = c.id) AS exerciseCount
            FROM categories c
            ORDER BY c.display_order ASC, c.id ASC
        `).all();

        const difficultyBreakdown = db.prepare(`
            SELECT difficulty AS label, COUNT(*) AS count
            FROM exercises
            GROUP BY difficulty
            ORDER BY count DESC
        `).all();

        const recentItems = db.prepare(`
            SELECT 'Program' AS type, id, code, title AS name, created_at FROM workout_programs
            UNION ALL
            SELECT 'Egzersiz' AS type, id, code, name, created_at FROM exercises
            UNION ALL
            SELECT 'Beslenme' AS type, id, code, title AS name, created_at FROM nutrition_items
            ORDER BY created_at DESC, id DESC
            LIMIT 8
        `).all();

        const recentLogs = db.prepare(`
            SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
                   COALESCE(u.username, 'sistem') AS actor
            FROM audit_logs a
            LEFT JOIN users u ON u.id = a.user_id
            ORDER BY a.id DESC
            LIMIT 8
        `).all();

        res.json({
            counts,
            charts: {
                categoryBreakdown,
                difficultyBreakdown
            },
            recentItems,
            recentLogs
        });
    });

    // --- CATEGORIES ---
    router.get('/categories', (req, res) => {
        const { page, limit } = getPagination(req.query, 8);
        const search = optionalText(req.query.search, { max: 100 });
        const whereClauses = [];
        const params = [];

        if (req.query.status === 'active') whereClauses.push('c.is_active = 1');
        else if (req.query.status === 'inactive') whereClauses.push('c.is_active = 0');

        const result = executePaginatedQuery(db, {
            selectSql: `SELECT c.*,
                (SELECT COUNT(*) FROM workout_programs p WHERE p.category_id = c.id) AS program_count,
                (SELECT COUNT(*) FROM exercises e WHERE e.category_id = c.id) AS exercise_count`,
            fromSql: 'FROM categories c',
            whereClauses,
            params,
            search,
            searchColumns: ['c.name', 'c.slug', 'c.description'],
            orderBy: 'c.display_order ASC, c.id ASC',
            page,
            limit
        });

        res.json(result);
    });

    router.get('/categories/all', (req, res) => {
        const items = db.prepare('SELECT id, slug, name, is_active FROM categories ORDER BY display_order ASC, id ASC').all();
        res.json({ items });
    });

    router.post('/categories', (req, res, next) => {
        try {
            const name = requireText(req.body.name, 'Kategori adı', { min: 2, max: 60 });
            const rawSlug = optionalText(req.body.slug, { max: 60 });
            const slug = toSlug(rawSlug || name);
            if (!slug) throw new HttpError(400, 'Geçerli bir kategori slug değeri girin.');
            const description = requireText(req.body.description, 'Açıklama', { min: 3, max: 300 });
            const rawOrder = req.body.display_order === undefined || req.body.display_order === null || req.body.display_order === ''
                ? 0
                : Number(req.body.display_order);
            if (!Number.isInteger(rawOrder) || rawOrder < 0 || rawOrder > 9999) {
                throw new HttpError(400, 'Görüntüleme sırası 0 ile 9999 arasında tam sayı olmalıdır.');
            }
            const displayOrder = rawOrder;
            const isActive = toBooleanInt(req.body.is_active, 1);

            const ts = nowIso();
            const info = db.prepare(`
                INSERT INTO categories (slug, name, description, display_order, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(slug, name, description, displayOrder, isActive, ts, ts);

            const id = Number(info.lastInsertRowid);
            logAudit(db, req.user.id, 'CREATE', 'categories', id, name);
            res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu kategori adı veya slug zaten mevcut.'));
            }
            next(err);
        }
    });

    router.put('/categories/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Kategori ID');
            const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Kategori bulunamadı.');

            const name = requireText(req.body.name, 'Kategori adı', { min: 2, max: 60 });
            const slug = toSlug(optionalText(req.body.slug, { max: 60 }) || name);
            if (!slug) throw new HttpError(400, 'Geçerli bir kategori slug değeri girin.');
            const description = requireText(req.body.description, 'Açıklama', { min: 3, max: 300 });
            const rawOrder = req.body.display_order === undefined || req.body.display_order === null || req.body.display_order === ''
                ? 0
                : Number(req.body.display_order);
            if (!Number.isInteger(rawOrder) || rawOrder < 0 || rawOrder > 9999) {
                throw new HttpError(400, 'Görüntüleme sırası 0 ile 9999 arasında tam sayı olmalıdır.');
            }
            const displayOrder = rawOrder;
            const isActive = toBooleanInt(req.body.is_active, 1);

            db.prepare(`
                UPDATE categories
                SET slug = ?, name = ?, description = ?, display_order = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `).run(slug, name, description, displayOrder, isActive, nowIso(), id);

            logAudit(db, req.user.id, 'UPDATE', 'categories', id, name);
            res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu kategori adı veya slug başka bir kayıtta kullanılıyor.'));
            }
            next(err);
        }
    });

    router.delete('/categories/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Kategori ID');
            const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Kategori bulunamadı.');

            const refPrograms = db.prepare('SELECT COUNT(*) AS c FROM workout_programs WHERE category_id = ?').get(id).c;
            const refExercises = db.prepare('SELECT COUNT(*) AS c FROM exercises WHERE category_id = ?').get(id).c;
            if (refPrograms > 0 || refExercises > 0) {
                throw new HttpError(409, `Bu kategoriye bağlı ${refPrograms} program ve ${refExercises} egzersiz var. Önce onları güncelleyin veya silin.`);
            }

            db.prepare('DELETE FROM categories WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'categories', id, existing.name);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- EXERCISES ---
    router.get('/exercises', (req, res, next) => {
        try {
            const { page, limit } = getPagination(req.query, 8);
            const search = optionalText(req.query.search, { max: 100 });
            const whereClauses = [];
            const params = [];

            if (req.query.categoryId !== undefined && String(req.query.categoryId).trim() !== '') {
                whereClauses.push('e.category_id = ?');
                params.push(parsePositiveInt(req.query.categoryId, 'Kategori ID'));
            }

            const result = executePaginatedQuery(db, {
                selectSql: 'SELECT e.*, c.name AS category_name, c.slug AS category_slug',
                fromSql: 'FROM exercises e JOIN categories c ON c.id = e.category_id',
                whereClauses,
                params,
                search,
                searchColumns: ['e.code', 'e.name', 'e.muscle_group', 'e.equipment', 'e.instructions'],
                orderBy: 'e.id DESC',
                page,
                limit
            });

            res.json(result);
        } catch (err) {
            next(err);
        }
    });

    router.get('/exercises/all', (req, res) => {
        const items = db.prepare('SELECT id, code, name, category_id FROM exercises WHERE is_active = 1 ORDER BY name ASC').all();
        res.json({ items });
    });

    router.post('/exercises', (req, res, next) => {
        try {
            const name = requireText(req.body.name, 'Egzersiz adı', { min: 2, max: 100 });
            const categoryId = parsePositiveInt(req.body.category_id, 'Kategori');
            ensureCategoryExists(db, categoryId);
            const muscleGroup = requireText(req.body.muscle_group, 'Hedef kas grubu', { min: 2, max: 80 });
            const difficulty = requireText(req.body.difficulty, 'Zorluk seviyesi', { min: 2, max: 30 });
            const equipment = requireText(req.body.equipment, 'Ekipman', { min: 2, max: 80 });
            const setsReps = requireText(req.body.sets_reps, 'Set / Tekrar', { min: 2, max: 80 });
            const instructions = requireText(req.body.instructions, 'Uygulama talimatı', { min: 5, max: 600 });
            const isActive = toBooleanInt(req.body.is_active, 1);

            const code = nextEntityCode(db, 'exercises', 'EX');
            const ts = nowIso();
            const info = db.prepare(`
                INSERT INTO exercises (code, name, category_id, muscle_group, difficulty, equipment, sets_reps, instructions, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(code, name, categoryId, muscleGroup, difficulty, equipment, setsReps, instructions, isActive, ts, ts);

            const id = Number(info.lastInsertRowid);
            logAudit(db, req.user.id, 'CREATE', 'exercises', id, `${code} - ${name}`);
            res.status(201).json(db.prepare('SELECT * FROM exercises WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.put('/exercises/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Egzersiz ID');
            const existing = db.prepare('SELECT * FROM exercises WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Egzersiz bulunamadı.');

            const name = requireText(req.body.name, 'Egzersiz adı', { min: 2, max: 100 });
            const categoryId = parsePositiveInt(req.body.category_id, 'Kategori');
            ensureCategoryExists(db, categoryId);
            const muscleGroup = requireText(req.body.muscle_group, 'Hedef kas grubu', { min: 2, max: 80 });
            const difficulty = requireText(req.body.difficulty, 'Zorluk seviyesi', { min: 2, max: 30 });
            const equipment = requireText(req.body.equipment, 'Ekipman', { min: 2, max: 80 });
            const setsReps = requireText(req.body.sets_reps, 'Set / Tekrar', { min: 2, max: 80 });
            const instructions = requireText(req.body.instructions, 'Uygulama talimatı', { min: 5, max: 600 });
            const isActive = toBooleanInt(req.body.is_active, 1);

            db.prepare(`
                UPDATE exercises
                SET name = ?, category_id = ?, muscle_group = ?, difficulty = ?, equipment = ?, sets_reps = ?, instructions = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `).run(name, categoryId, muscleGroup, difficulty, equipment, setsReps, instructions, isActive, nowIso(), id);

            logAudit(db, req.user.id, 'UPDATE', 'exercises', id, name);
            res.json(db.prepare('SELECT * FROM exercises WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.delete('/exercises/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Egzersiz ID');
            const existing = db.prepare('SELECT * FROM exercises WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Egzersiz bulunamadı.');

            db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'exercises', id, existing.name);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- WORKOUT PROGRAMS ---
    router.get('/programs', (req, res, next) => {
        try {
            const { page, limit } = getPagination(req.query, 8);
            const search = optionalText(req.query.search, { max: 100 });
            const whereClauses = [];
            const params = [];

            if (req.query.categoryId !== undefined && String(req.query.categoryId).trim() !== '') {
                whereClauses.push('p.category_id = ?');
                params.push(parsePositiveInt(req.query.categoryId, 'Kategori ID'));
            }

            const result = executePaginatedQuery(db, {
                selectSql: 'SELECT p.*, c.name AS category_name, c.slug AS category_slug',
                fromSql: 'FROM workout_programs p JOIN categories c ON c.id = p.category_id',
                whereClauses,
                params,
                search,
                searchColumns: ['p.code', 'p.title', 'p.description', 'p.detail_text'],
                orderBy: 'p.id DESC',
                page,
                limit
            });

            const linkStmt = db.prepare('SELECT exercise_id FROM program_exercises WHERE program_id = ? ORDER BY order_index ASC');
            result.items = result.items.map((item) => ({
                ...item,
                exercise_ids: linkStmt.all(item.id).map((r) => r.exercise_id)
            }));

            res.json(result);
        } catch (err) {
            next(err);
        }
    });

    router.post('/programs', (req, res, next) => {
        try {
            const title = requireText(req.body.title, 'Program başlığı', { min: 2, max: 100 });
            const description = requireText(req.body.description, 'Program açıklaması', { min: 5, max: 400 });
            const categoryId = parsePositiveInt(req.body.category_id, 'Kategori');
            ensureCategoryExists(db, categoryId);
            const detailText = requireText(req.body.detail_text, 'Set ve detay bilgisi', { min: 5, max: 500 });
            const difficulty = requireText(req.body.difficulty, 'Zorluk seviyesi', { min: 2, max: 30 });
            const durationMinutes = parsePositiveInt(req.body.duration_minutes ?? 45, 'Süre (dk)');
            if (durationMinutes < 5 || durationMinutes > 600) {
                throw new HttpError(400, 'Süre (dk) 5 ile 600 arasında olmalıdır.');
            }
            const isActive = toBooleanInt(req.body.is_active, 1);

            const code = nextEntityCode(db, 'workout_programs', 'PRG');
            const ts = nowIso();
            const info = db.prepare(`
                INSERT INTO workout_programs (code, title, description, category_id, detail_text, difficulty, duration_minutes, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(code, title, description, categoryId, detailText, difficulty, durationMinutes, isActive, ts, ts);

            const id = Number(info.lastInsertRowid);
            syncProgramExercises(db, id, req.body.exercise_ids);
            logAudit(db, req.user.id, 'CREATE', 'workout_programs', id, `${code} - ${title}`);
            res.status(201).json(db.prepare('SELECT * FROM workout_programs WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.put('/programs/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Program ID');
            const existing = db.prepare('SELECT * FROM workout_programs WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Antrenman programı bulunamadı.');

            const title = requireText(req.body.title, 'Program başlığı', { min: 2, max: 100 });
            const description = requireText(req.body.description, 'Program açıklaması', { min: 5, max: 400 });
            const categoryId = parsePositiveInt(req.body.category_id, 'Kategori');
            ensureCategoryExists(db, categoryId);
            const detailText = requireText(req.body.detail_text, 'Set ve detay bilgisi', { min: 5, max: 500 });
            const difficulty = requireText(req.body.difficulty, 'Zorluk seviyesi', { min: 2, max: 30 });
            const durationMinutes = parsePositiveInt(req.body.duration_minutes ?? 45, 'Süre (dk)');
            if (durationMinutes < 5 || durationMinutes > 600) {
                throw new HttpError(400, 'Süre (dk) 5 ile 600 arasında olmalıdır.');
            }
            const isActive = toBooleanInt(req.body.is_active, 1);

            db.prepare(`
                UPDATE workout_programs
                SET title = ?, description = ?, category_id = ?, detail_text = ?, difficulty = ?, duration_minutes = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `).run(title, description, categoryId, detailText, difficulty, durationMinutes, isActive, nowIso(), id);

            if (Array.isArray(req.body.exercise_ids)) {
                syncProgramExercises(db, id, req.body.exercise_ids);
            }

            logAudit(db, req.user.id, 'UPDATE', 'workout_programs', id, title);
            res.json(db.prepare('SELECT * FROM workout_programs WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.delete('/programs/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Program ID');
            const existing = db.prepare('SELECT * FROM workout_programs WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Antrenman programı bulunamadı.');

            db.prepare('DELETE FROM workout_programs WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'workout_programs', id, existing.title);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- NUTRITION ---
    router.get('/nutrition', (req, res) => {
        const { page, limit } = getPagination(req.query, 8);
        const search = optionalText(req.query.search, { max: 100 });
        const whereClauses = [];
        const params = [];

        if (req.query.categoryTag) {
            whereClauses.push('category_tag = ?');
            params.push(String(req.query.categoryTag));
        }

        const result = executePaginatedQuery(db, {
            selectSql: 'SELECT *',
            fromSql: 'FROM nutrition_items',
            whereClauses,
            params,
            search,
            searchColumns: ['code', 'title', 'category_tag', 'summary', 'tips'],
            orderBy: 'id DESC',
            page,
            limit
        });

        res.json(result);
    });

    router.post('/nutrition', (req, res, next) => {
        try {
            const title = requireText(req.body.title, 'Başlık', { min: 2, max: 120 });
            const categoryTag = requireText(req.body.category_tag, 'Beslenme kategorisi', { min: 2, max: 60 });
            const summary = requireText(req.body.summary, 'Özet açıklama', { min: 5, max: 400 });
            const caloriesInfo = requireText(req.body.calories_info, 'Kalori bilgisi', { min: 2, max: 80 });
            const proteinInfo = requireText(req.body.protein_info, 'Makro / Protein bilgisi', { min: 2, max: 80 });
            const tips = requireText(req.body.tips, 'Uygulama önerisi', { min: 5, max: 500 });
            const isActive = toBooleanInt(req.body.is_active, 1);

            const code = nextEntityCode(db, 'nutrition_items', 'NUT');
            const ts = nowIso();
            const info = db.prepare(`
                INSERT INTO nutrition_items (code, title, category_tag, summary, calories_info, protein_info, tips, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(code, title, categoryTag, summary, caloriesInfo, proteinInfo, tips, isActive, ts, ts);

            const id = Number(info.lastInsertRowid);
            logAudit(db, req.user.id, 'CREATE', 'nutrition_items', id, `${code} - ${title}`);
            res.status(201).json(db.prepare('SELECT * FROM nutrition_items WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.put('/nutrition/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Beslenme ID');
            const existing = db.prepare('SELECT * FROM nutrition_items WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Beslenme içeriği bulunamadı.');

            const title = requireText(req.body.title, 'Başlık', { min: 2, max: 120 });
            const categoryTag = requireText(req.body.category_tag, 'Beslenme kategorisi', { min: 2, max: 60 });
            const summary = requireText(req.body.summary, 'Özet açıklama', { min: 5, max: 400 });
            const caloriesInfo = requireText(req.body.calories_info, 'Kalori bilgisi', { min: 2, max: 80 });
            const proteinInfo = requireText(req.body.protein_info, 'Makro / Protein bilgisi', { min: 2, max: 80 });
            const tips = requireText(req.body.tips, 'Uygulama önerisi', { min: 5, max: 500 });
            const isActive = toBooleanInt(req.body.is_active, 1);

            db.prepare(`
                UPDATE nutrition_items
                SET title = ?, category_tag = ?, summary = ?, calories_info = ?, protein_info = ?, tips = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `).run(title, categoryTag, summary, caloriesInfo, proteinInfo, tips, isActive, nowIso(), id);

            logAudit(db, req.user.id, 'UPDATE', 'nutrition_items', id, title);
            res.json(db.prepare('SELECT * FROM nutrition_items WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.delete('/nutrition/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Beslenme ID');
            const existing = db.prepare('SELECT * FROM nutrition_items WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Beslenme içeriği bulunamadı.');

            db.prepare('DELETE FROM nutrition_items WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'nutrition_items', id, existing.title);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- SITE CONTENTS ---
    router.get('/contents', (req, res) => {
        const { page, limit } = getPagination(req.query, 8);
        const search = optionalText(req.query.search, { max: 100 });
        const whereClauses = [];
        const params = [];

        if (req.query.status === 'published' || req.query.status === 'draft') {
            whereClauses.push('status = ?');
            params.push(req.query.status);
        }

        const result = executePaginatedQuery(db, {
            selectSql: 'SELECT *',
            fromSql: 'FROM site_contents',
            whereClauses,
            params,
            search,
            searchColumns: ['content_key', 'section', 'title', 'body'],
            orderBy: 'id ASC',
            page,
            limit
        });

        res.json(result);
    });

    router.post('/contents', (req, res, next) => {
        try {
            const contentKey = toSlug(requireText(req.body.content_key, 'İçerik anahtarı', { min: 2, max: 60 })).replace(/-/g, '_');
            if (!contentKey) throw new HttpError(400, 'Geçerli bir içerik anahtarı girin.');
            const section = requireText(req.body.section, 'Bölüm adı', { min: 2, max: 80 });
            const title = requireText(req.body.title, 'Başlık', { min: 2, max: 150 });
            const body = requireText(req.body.body, 'İçerik metni', { min: 3, max: 1500 });
            const ctaText = optionalText(req.body.cta_text, { max: 80 });
            const status = req.body.status === 'draft' ? 'draft' : 'published';

            const info = db.prepare(`
                INSERT INTO site_contents (content_key, section, title, body, cta_text, status, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(contentKey, section, title, body, ctaText, status, nowIso());

            const id = Number(info.lastInsertRowid);
            logAudit(db, req.user.id, 'CREATE', 'site_contents', id, contentKey);
            res.status(201).json(db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id));
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu içerik anahtarı zaten mevcut.'));
            }
            next(err);
        }
    });

    router.put('/contents/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'İçerik ID');
            const existing = db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'İçerik bulunamadı.');

            const contentKey = toSlug(requireText(req.body.content_key || existing.content_key, 'İçerik anahtarı', { min: 2, max: 60 })).replace(/-/g, '_');
            if (!contentKey) throw new HttpError(400, 'Geçerli bir içerik anahtarı girin.');
            const section = requireText(req.body.section, 'Bölüm adı', { min: 2, max: 80 });
            const title = requireText(req.body.title, 'Başlık', { min: 2, max: 150 });
            const body = requireText(req.body.body, 'İçerik metni', { min: 3, max: 1500 });
            const ctaText = optionalText(req.body.cta_text, { max: 80 });
            const status = req.body.status === 'draft' ? 'draft' : 'published';

            db.prepare(`
                UPDATE site_contents
                SET content_key = ?, section = ?, title = ?, body = ?, cta_text = ?, status = ?, updated_at = ?
                WHERE id = ?
            `).run(contentKey, section, title, body, ctaText, status, nowIso(), id);

            logAudit(db, req.user.id, 'UPDATE', 'site_contents', id, contentKey);
            res.json(db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id));
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu içerik anahtarı başka bir kayıtta kullanılıyor.'));
            }
            next(err);
        }
    });

    router.delete('/contents/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'İçerik ID');
            const existing = db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'İçerik bulunamadı.');

            db.prepare('DELETE FROM site_contents WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'site_contents', id, existing.content_key);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- CONTACT MESSAGES ---
    router.get('/messages', (req, res) => {
        const { page, limit } = getPagination(req.query, 8);
        const search = optionalText(req.query.search, { max: 100 });
        const whereClauses = [];

        if (req.query.status === 'unread') whereClauses.push('is_read = 0');
        else if (req.query.status === 'read') whereClauses.push('is_read = 1');

        const result = executePaginatedQuery(db, {
            selectSql: 'SELECT *',
            fromSql: 'FROM contact_messages',
            whereClauses,
            search,
            searchColumns: ['sender_name', 'sender_email', 'message'],
            orderBy: 'id DESC',
            page,
            limit
        });

        res.json(result);
    });

    router.patch('/messages/:id/read', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Mesaj ID');
            const existing = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Mesaj bulunamadı.');

            const isRead = toBooleanInt(req.body.is_read, existing.is_read ? 0 : 1);
            db.prepare('UPDATE contact_messages SET is_read = ? WHERE id = ?').run(isRead, id);
            res.json(db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id));
        } catch (err) {
            next(err);
        }
    });

    router.delete('/messages/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Mesaj ID');
            const existing = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Mesaj bulunamadı.');

            db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'contact_messages', id, existing.sender_email);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- USERS ---
    router.get('/users', (req, res) => {
        const { page, limit } = getPagination(req.query, 8);
        const search = optionalText(req.query.search, { max: 100 });
        const whereClauses = [];
        const params = [];

        if (req.query.role && ['admin', 'editor', 'member'].includes(req.query.role)) {
            whereClauses.push('role = ?');
            params.push(req.query.role);
        }

        const result = executePaginatedQuery(db, {
            selectSql: 'SELECT id, username, full_name, email, role, is_active, last_login_at, created_at, updated_at',
            fromSql: 'FROM users',
            whereClauses,
            params,
            search,
            searchColumns: ['username', 'full_name', 'email'],
            orderBy: 'id DESC',
            page,
            limit
        });

        res.json(result);
    });

    router.post('/users', (req, res, next) => {
        try {
            const username = requireText(req.body.username, 'Kullanıcı adı', { min: 3, max: 40 }).toLowerCase();
            if (!/^[a-z0-9_.-]+$/.test(username)) {
                throw new HttpError(400, 'Kullanıcı adı yalnızca harf, rakam ve . _ - karakterleri içerebilir.');
            }
            const fullName = requireText(req.body.full_name, 'Ad Soyad', { min: 2, max: 80 });
            const email = requireEmail(req.body.email, 'E-posta');
            const role = ['admin', 'editor', 'member'].includes(req.body.role) ? req.body.role : 'member';
            const password = String(req.body.password || '');
            const pwError = validatePasswordStrength(password);
            if (pwError) throw new HttpError(400, pwError);
            const isActive = toBooleanInt(req.body.is_active, 1);

            const ts = nowIso();
            const info = db.prepare(`
                INSERT INTO users (username, full_name, email, password_hash, role, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(username, fullName, email, hashPassword(password), role, isActive, ts, ts);

            const id = Number(info.lastInsertRowid);
            logAudit(db, req.user.id, 'CREATE', 'users', id, `${username} (${role})`);
            res.status(201).json(
                db.prepare('SELECT id, username, full_name, email, role, is_active, created_at, updated_at FROM users WHERE id = ?').get(id)
            );
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu kullanıcı adı veya e-posta zaten kayıtlı.'));
            }
            next(err);
        }
    });

    router.put('/users/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Kullanıcı ID');
            const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Kullanıcı bulunamadı.');

            const username = requireText(req.body.username, 'Kullanıcı adı', { min: 3, max: 40 }).toLowerCase();
            if (!/^[a-z0-9_.-]+$/.test(username)) {
                throw new HttpError(400, 'Kullanıcı adı yalnızca harf, rakam ve . _ - karakterleri içerebilir.');
            }
            const fullName = requireText(req.body.full_name, 'Ad Soyad', { min: 2, max: 80 });
            const email = requireEmail(req.body.email, 'E-posta');
            const role = ['admin', 'editor', 'member'].includes(req.body.role) ? req.body.role : existing.role;
            const isActive = toBooleanInt(req.body.is_active, 1);

            if (id === req.user.id && (role !== 'admin' || isActive !== 1)) {
                throw new HttpError(400, 'Kendi aktif yönetici yetkinizi kaldıramazsınız.');
            }

            if (existing.role === 'admin' && (role !== 'admin' || isActive !== 1)) {
                const activeAdmins = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?").get(id).c;
                if (activeAdmins === 0) {
                    throw new HttpError(400, 'Sistemde en az bir aktif yönetici kalmalıdır.');
                }
            }

            let nextPasswordHash = existing.password_hash;
            if (typeof req.body.password === 'string' && req.body.password.trim().length > 0) {
                const pwError = validatePasswordStrength(req.body.password);
                if (pwError) throw new HttpError(400, pwError);
                nextPasswordHash = hashPassword(req.body.password);
            }

            db.prepare(`
                UPDATE users
                SET username = ?, full_name = ?, email = ?, password_hash = ?, role = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `).run(username, fullName, email, nextPasswordHash, role, isActive, nowIso(), id);

            if (isActive !== 1 || role !== 'admin') {
                db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
            }

            logAudit(db, req.user.id, 'UPDATE', 'users', id, `${username} (${role})`);
            res.json(
                db.prepare('SELECT id, username, full_name, email, role, is_active, last_login_at, created_at, updated_at FROM users WHERE id = ?').get(id)
            );
        } catch (err) {
            if (err && /UNIQUE/i.test(err.message)) {
                return next(new HttpError(409, 'Bu kullanıcı adı veya e-posta başka bir kullanıcıda kayıtlı.'));
            }
            next(err);
        }
    });

    router.delete('/users/:id', (req, res, next) => {
        try {
            const id = parsePositiveInt(req.params.id, 'Kullanıcı ID');
            if (id === req.user.id) {
                throw new HttpError(400, 'Aktif oturum açtığınız kendi hesabınızı silemezsiniz.');
            }
            const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
            if (!existing) throw new HttpError(404, 'Kullanıcı bulunamadı.');

            if (existing.role === 'admin' && existing.is_active === 1) {
                const otherAdmins = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?").get(id).c;
                if (otherAdmins === 0) {
                    throw new HttpError(400, 'Sistemdeki son aktif yönetici silinemez.');
                }
            }

            db.prepare('DELETE FROM users WHERE id = ?').run(id);
            logAudit(db, req.user.id, 'DELETE', 'users', id, existing.username);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    // --- SETTINGS & BACKUPS ---
    router.get('/settings', (req, res) => {
        const rows = db.prepare('SELECT setting_key, setting_value, updated_at FROM site_settings ORDER BY setting_key ASC').all();
        const settings = {};
        for (const r of rows) {
            settings[r.setting_key] = r.setting_value;
        }
        res.json({
            settings,
            backups: listBackups(backupDir)
        });
    });

    router.put('/settings', (req, res, next) => {
        try {
            const siteTitle = requireText(req.body.site_title, 'Site başlığı', { min: 2, max: 100 });
            const contactEmail = requireEmail(req.body.contact_email, 'İletişim e-postası');
            const maintenanceNotice = optionalText(req.body.maintenance_notice, { max: 300 });
            const allowPublicContact = req.body.allow_public_contact === 'false' || req.body.allow_public_contact === false ? 'false' : 'true';

            const upsert = db.prepare(`
                INSERT INTO site_settings (setting_key, setting_value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at
            `);
            const ts = nowIso();
            upsert.run('site_title', siteTitle, ts);
            upsert.run('contact_email', contactEmail, ts);
            upsert.run('maintenance_notice', maintenanceNotice, ts);
            upsert.run('allow_public_contact', allowPublicContact, ts);

            logAudit(db, req.user.id, 'UPDATE', 'site_settings', 'global', siteTitle);
            res.json({ ok: true, message: 'Ayarlar kaydedildi.' });
        } catch (err) {
            next(err);
        }
    });

    router.post('/settings/backup', (req, res, next) => {
        try {
            const backup = createBackup(db, 'fitlife-backup', backupDir);
            logAudit(db, req.user.id, 'BACKUP', 'database', backup.filename, `${backup.sizeBytes} bytes`);
            res.status(201).json({
                backup,
                backups: listBackups(backupDir)
            });
        } catch (err) {
            next(err);
        }
    });

    router.get('/settings/backup/:filename', (req, res, next) => {
        try {
            const targetPath = resolveSafeBackupPath(req.params.filename, backupDir);
            if (!targetPath || !fs.existsSync(targetPath)) {
                throw new HttpError(404, 'Yedek dosyası bulunamadı.');
            }
            logAudit(db, req.user.id, 'DOWNLOAD_BACKUP', 'database', req.params.filename, 'Yedek indirildi.');
            res.download(targetPath, req.params.filename);
        } catch (err) {
            next(err);
        }
    });

    router.post('/settings/restore/:filename', (req, res, next) => {
        try {
            const targetPath = resolveSafeBackupPath(req.params.filename, backupDir);
            if (!targetPath || !fs.existsSync(targetPath)) {
                throw new HttpError(404, 'Geri yüklenecek yedek dosyası bulunamadı.');
            }

            const { preRestoreBackup } = restoreFromBackupFile(db, targetPath, {
                backupDir,
                currentSessionId: req.sessionId,
                currentUserId: req.user.id
            });
            logAudit(db, req.user.id, 'RESTORE_BACKUP', 'database', req.params.filename, `Otomatik ön yedek: ${preRestoreBackup.filename}`);

            res.json({
                ok: true,
                message: `Veritabanı "${req.params.filename}" yedeğinden geri yüklendi.`,
                preRestoreBackup,
                backups: listBackups(backupDir)
            });
        } catch (err) {
            if (err && !(err instanceof HttpError)) {
                return next(new HttpError(400, err.message || 'Yedek geri yüklenemedi.'));
            }
            next(err);
        }
    });

    router.post(
        '/settings/restore-upload',
        express.raw({ type: 'application/octet-stream', limit: '15mb' }),
        (req, res, next) => {
            const headerName = String(req.headers['x-backup-filename'] || 'uploaded.db');
            let rawName = headerName;
            try {
                rawName = decodeURIComponent(headerName);
            } catch {
                rawName = headerName;
            }
            if (!rawName.toLowerCase().endsWith('.db')) {
                return next(new HttpError(400, 'Yalnızca .db uzantılı SQLite yedek dosyaları yüklenebilir.'));
            }
            if (!Buffer.isBuffer(req.body) || req.body.length < 4096) {
                return next(new HttpError(400, 'Geçerli bir SQLite yedek dosyası yükleyin.'));
            }

            const tempFile = path.join(os.tmpdir(), `fitlife-upload-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
            try {
                fs.writeFileSync(tempFile, req.body);
                const { preRestoreBackup } = restoreFromBackupFile(db, tempFile, {
                    backupDir,
                    currentSessionId: req.sessionId,
                    currentUserId: req.user.id
                });
                logAudit(db, req.user.id, 'RESTORE_UPLOAD', 'database', path.basename(rawName), `Otomatik ön yedek: ${preRestoreBackup.filename}`);

                res.json({
                    ok: true,
                    message: `Yüklenen "${path.basename(rawName)}" dosyası doğrulandı ve geri yüklendi.`,
                    preRestoreBackup,
                    backups: listBackups(backupDir)
                });
            } catch (err) {
                next(err instanceof HttpError ? err : new HttpError(400, err.message || 'Yüklenen yedek dosyası doğrulanamadı.'));
            } finally {
                if (fs.existsSync(tempFile)) {
                    fs.unlinkSync(tempFile);
                }
            }
        }
    );

    return router;
}

module.exports = { createAdminRouter };
