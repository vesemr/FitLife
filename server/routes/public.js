const express = require('express');
const { nowIso } = require('../db');
const { createRateLimiter } = require('../security');
const { HttpError, requireEmail, requireText } = require('../validators');
const { handleCoachRequest } = require('../ai-coach');

function createPublicRouter(db) {
    const router = express.Router();

    const contactLimiter = createRateLimiter({
        windowMs: 10 * 60 * 1000,
        maxRequests: 15,
        message: 'Çok fazla mesaj gönderildi. Lütfen birkaç dakika bekleyin.'
    });

    const aiCoachLimiter = createRateLimiter({
        windowMs: 10 * 60 * 1000,
        maxRequests: 10,
        message: 'Çok fazla AI Koç isteği gönderildi. Lütfen birkaç dakika bekleyin.'
    });

    router.post('/ai-coach', aiCoachLimiter, async (req, res, next) => {
        try {
            const result = await handleCoachRequest(req.body);
            res.status(result.status).json(result.body);
        } catch (err) {
            next(err);
        }
    });

    router.get('/home', (req, res) => {
        const categories = db.prepare(`
            SELECT id, slug, name, description, display_order
            FROM categories
            WHERE is_active = 1
            ORDER BY display_order ASC, id ASC
        `).all();

        const programs = db.prepare(`
            SELECT p.id, p.code, p.title, p.description, p.detail_text,
                   p.difficulty, p.duration_minutes, p.category_id,
                   c.slug AS category_slug, c.name AS category_name
            FROM workout_programs p
            JOIN categories c ON c.id = p.category_id
            WHERE p.is_active = 1 AND c.is_active = 1
            ORDER BY c.display_order ASC, p.id ASC
        `).all();

        const exercisesByProgram = new Map();
        const links = db.prepare(`
            SELECT pe.program_id, e.id, e.code, e.name, e.muscle_group, e.difficulty, e.equipment, e.sets_reps, e.instructions
            FROM program_exercises pe
            JOIN exercises e ON e.id = pe.exercise_id
            WHERE e.is_active = 1
            ORDER BY pe.order_index ASC, e.id ASC
        `).all();

        for (const row of links) {
            if (!exercisesByProgram.has(row.program_id)) {
                exercisesByProgram.set(row.program_id, []);
            }
            exercisesByProgram.get(row.program_id).push({
                id: row.id,
                code: row.code,
                name: row.name,
                muscleGroup: row.muscle_group,
                difficulty: row.difficulty,
                equipment: row.equipment,
                setsReps: row.sets_reps,
                instructions: row.instructions
            });
        }

        const enrichedPrograms = programs.map((p) => ({
            ...p,
            exercises: exercisesByProgram.get(p.id) || []
        }));

        const exercises = db.prepare(`
            SELECT e.id, e.code, e.name, e.muscle_group, e.difficulty, e.equipment, e.sets_reps, e.instructions,
                   c.slug AS category_slug, c.name AS category_name
            FROM exercises e
            JOIN categories c ON c.id = e.category_id
            WHERE e.is_active = 1 AND c.is_active = 1
            ORDER BY e.id ASC
        `).all();

        const nutrition = db.prepare(`
            SELECT id, code, title, category_tag, summary, calories_info, protein_info, tips
            FROM nutrition_items
            WHERE is_active = 1
            ORDER BY id ASC
        `).all();

        const contentRows = db.prepare(`
            SELECT content_key, section, title, body, cta_text
            FROM site_contents
            WHERE status = 'published'
        `).all();

        const contents = {};
        for (const c of contentRows) {
            contents[c.content_key] = {
                section: c.section,
                title: c.title,
                body: c.body,
                ctaText: c.cta_text
            };
        }

        const settingRows = db.prepare(`
            SELECT setting_key, setting_value
            FROM site_settings
            WHERE setting_key IN ('site_title', 'maintenance_notice', 'allow_public_contact')
        `).all();

        const settings = {};
        for (const s of settingRows) {
            settings[s.setting_key] = s.setting_value;
        }

        res.json({
            categories,
            programs: enrichedPrograms,
            exercises,
            nutrition,
            contents,
            settings
        });
    });

    router.post('/contact', contactLimiter, (req, res, next) => {
        try {
            const allowSetting = db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'allow_public_contact'").get();
            if (allowSetting && allowSetting.setting_value === 'false') {
                throw new HttpError(403, 'İletişim formu geçici olarak kapatılmıştır.');
            }

            const senderName = requireText(req.body.isim ?? req.body.senderName, 'Adınız', { min: 2, max: 100 });
            const senderEmail = requireEmail(req.body.email ?? req.body.senderEmail, 'E-posta');
            const message = requireText(req.body.mesaj ?? req.body.message, 'Mesajınız', { min: 5, max: 2000 });

            const result = db.prepare(`
                INSERT INTO contact_messages (sender_name, sender_email, message, is_read, created_at)
                VALUES (?, ?, ?, 0, ?)
            `).run(senderName, senderEmail, message, nowIso());

            res.status(201).json({
                id: Number(result.lastInsertRowid),
                message: `Teşekkürler ${senderName}! Mesajınız başarıyla kaydedildi.`
            });
        } catch (err) {
            next(err);
        }
    });

    return router;
}

module.exports = { createPublicRouter };
