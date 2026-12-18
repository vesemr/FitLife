const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword, validatePasswordStrength } = require('./security');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_DB_PATH = path.join(ROOT_DIR, 'data', 'fitlife.db');

function resolveDbPath(customPath) {
    return path.resolve(customPath || process.env.FITLIFE_DB_PATH || process.env.DATABASE_PATH || DEFAULT_DB_PATH);
}

function resolveBackupDir(dbPath = resolveDbPath(), customBackupDir) {
    if (customBackupDir) return path.resolve(customBackupDir);
    if (process.env.FITLIFE_BACKUP_DIR) return path.resolve(process.env.FITLIFE_BACKUP_DIR);
    return path.join(path.dirname(path.resolve(dbPath)), 'backups');
}

const BACKUP_DIR = resolveBackupDir();

function nowIso() {
    return new Date().toISOString();
}

function ensureDirectories(dbPath, backupDir) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.mkdirSync(backupDir, { recursive: true });
}

function initializeSchema(db) {
    db.exec(`
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL UNIQUE,
            description TEXT NOT NULL DEFAULT '',
            display_order INTEGER NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS exercises (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category_id INTEGER NOT NULL,
            muscle_group TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            equipment TEXT NOT NULL,
            sets_reps TEXT NOT NULL,
            instructions TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS workout_programs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category_id INTEGER NOT NULL,
            detail_text TEXT NOT NULL,
            difficulty TEXT NOT NULL DEFAULT 'Orta',
            duration_minutes INTEGER NOT NULL DEFAULT 45,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS program_exercises (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            program_id INTEGER NOT NULL,
            exercise_id INTEGER NOT NULL,
            order_index INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (program_id) REFERENCES workout_programs(id) ON DELETE CASCADE,
            FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
            UNIQUE (program_id, exercise_id)
        );

        CREATE TABLE IF NOT EXISTS nutrition_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            category_tag TEXT NOT NULL,
            summary TEXT NOT NULL,
            calories_info TEXT NOT NULL,
            protein_info TEXT NOT NULL,
            tips TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS site_contents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            content_key TEXT NOT NULL UNIQUE,
            section TEXT NOT NULL,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            cta_text TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published', 'draft')),
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS contact_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_name TEXT NOT NULL,
            sender_email TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin', 'editor', 'member')),
            is_active INTEGER NOT NULL DEFAULT 1,
            last_login_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            ip_address TEXT NOT NULL DEFAULT '',
            user_agent TEXT NOT NULL DEFAULT '',
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS site_settings (
            setting_key TEXT PRIMARY KEY,
            setting_value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            action TEXT NOT NULL,
            entity_type TEXT NOT NULL,
            entity_id TEXT NOT NULL DEFAULT '',
            details TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        );
    `);
}

function seedInitialData(db) {
    const existingCategoryCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
    if (existingCategoryCount > 0) {
        return;
    }

    const ts = nowIso();

    const insertCategory = db.prepare(`
        INSERT INTO categories (slug, name, description, display_order, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)
    `);

    const catUst = insertCategory.run('ust-vucut', 'Üst Vücut', 'Göğüs, sırt ve omuz kas gruplarına yönelik programlar.', 1, ts, ts).lastInsertRowid;
    const catKol = insertCategory.run('kol', 'Kol', 'Biceps ve triceps gelişimi odaklı antrenmanlar.', 2, ts, ts).lastInsertRowid;
    const catAlt = insertCategory.run('alt-vucut', 'Alt Vücut', 'Bacak ve kalça kuvvetini artıran temel hareketler.', 3, ts, ts).lastInsertRowid;

    const insertProgram = db.prepare(`
        INSERT INTO workout_programs (code, title, description, category_id, detail_text, difficulty, duration_minutes, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const programs = [
        ['PRG-001', 'Göğüs Antrenmanı', 'Barbell Bench Press, Şınav ve Incline Dumbbell Press egzersizleri.', catUst, '4 Set x 8-10 Tekrar | Set arası 90 sn dinlenme. Ağırlığı kontrollü indir.', 'Orta', 45],
        ['PRG-002', 'Sırt Antrenmanı', 'Barbell Row, Lat Pulldown ve Seated Cable Row hareketleri.', catUst, '4 Set x 10-12 Tekrar | Kürek kemiklerini sıkarak çekiş yap.', 'Orta', 50],
        ['PRG-003', 'Omuz Antrenmanı', 'Overhead Press, Lateral Raise ve Face Pull egzersizleri.', catUst, '3 Set x 12-15 Tekrar | Omuz başlarını yakmak için düşük ağırlık yüksek form.', 'Başlangıç', 40],
        ['PRG-004', 'Ön Kol (Biceps)', 'Barbell Curl, Hammer Curl ve Concentration Curl hareketleri.', catKol, '3 Set x 10-12 Tekrar | Dirsekleri sabit tutarak sadece ön kolu çalıştır.', 'Başlangıç', 30],
        ['PRG-005', 'Arka Kol (Triceps)', 'Triceps Pushdown, Skullcrusher ve Dips egzersizleri.', catKol, '3 Set x 12 Tekrar | Tepe noktada kası 1 saniye sık.', 'Orta', 30],
        ['PRG-006', 'Bacak Antrenmanı', 'Squat, Leg Press, Romanian Deadlift ve Lunge hareketleri.', catAlt, '4 Set x 8-10 Tekrar | Set arası 2 dakika dinlenme. Derinlik ve form öncelikli.', 'İleri', 60]
    ];

    const programIds = [];
    for (const p of programs) {
        const res = insertProgram.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], ts, ts);
        programIds.push(Number(res.lastInsertRowid));
    }

    const insertExercise = db.prepare(`
        INSERT INTO exercises (code, name, category_id, muscle_group, difficulty, equipment, sets_reps, instructions, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const exercises = [
        ['EX-001', 'Barbell Bench Press', catUst, 'Göğüs', 'Orta', 'Barbell & Bench', '4 Set x 8-10 Tekrar', 'Omuzları sehpaya sabitle, barı göğüs ortasına kontrollü indirip it.', 0],
        ['EX-002', 'Incline Dumbbell Press', catUst, 'Üst Göğüs', 'Orta', 'Dumbbell & Eğik Sehpa', '3 Set x 10-12 Tekrar', '30 derece eğimli sehpada üst göğüs odaklı kontrollü itiş yap.', 0],
        ['EX-003', 'Barbell Row', catUst, 'Sırt', 'Orta', 'Barbell', '4 Set x 10 Tekrar', 'Gövdeyi 45 derece öne eğip bel düzlüğünü bozmadan barı karın hizasına çek.', 1],
        ['EX-004', 'Lat Pulldown', catUst, 'Kanat / Sırt', 'Başlangıç', 'Kablo İstasyonu', '4 Set x 10-12 Tekrar', 'Geniş tutuşla kürek kemiklerini aşağı ve birbirine doğru sıkıştır.', 1],
        ['EX-005', 'Overhead Press', catUst, 'Ön & Yan Omuz', 'Orta', 'Barbell / Dumbbell', '3 Set x 10 Tekrar', 'Core bölgesini sıkı tutarak ağırlığı baş üstüne düz eksende kaldır.', 2],
        ['EX-006', 'Lateral Raise', catUst, 'Yan Omuz', 'Başlangıç', 'Dumbbell', '3 Set x 12-15 Tekrar', 'Dirsekleri hafif bükülü tutup kolları omuz hizasına kadar kontrollü aç.', 2],
        ['EX-007', 'Barbell Curl', catKol, 'Biceps', 'Başlangıç', 'Barbell', '3 Set x 10-12 Tekrar', 'Dirsekleri gövde yanında sabit tutup belden ivme almadan bük.', 3],
        ['EX-008', 'Hammer Curl', catKol, 'Biceps & Ön Kol', 'Başlangıç', 'Dumbbell', '3 Set x 12 Tekrar', 'Nötr tutuşla bileği düz tutarak kontrollü kaldırıp indir.', 3],
        ['EX-009', 'Triceps Pushdown', catKol, 'Triceps', 'Başlangıç', 'Kablo & Halat', '3 Set x 12 Tekrar', 'Üst kolları sabitleyip alt noktada halatı hafifçe yana açarak sık.', 4],
        ['EX-010', 'Dips', catKol, 'Triceps & Alt Göğüs', 'Orta', 'Paralel Bar', '3 Set x 10-12 Tekrar', 'Gövdeyi dik tutup dirsekleri arkaya kırarak arka kolu hedefle.', 4],
        ['EX-011', 'Barbell Back Squat', catAlt, 'Quadriceps & Kalça', 'İleri', 'Barbell & Rack', '4 Set x 8-10 Tekrar', 'Topuklar yerde sabit, dizler ayak ucu yönünde paralel derinliğe in.', 5],
        ['EX-012', 'Romanian Deadlift', catAlt, 'Arka Bacak & Kalça', 'Orta', 'Barbell / Dumbbell', '4 Set x 10 Tekrar', 'Kalçayı geriye iterek hamstring esnemesini hissedip patlayıcı kalk.', 5]
    ];

    const insertLink = db.prepare(`
        INSERT OR IGNORE INTO program_exercises (program_id, exercise_id, order_index)
        VALUES (?, ?, ?)
    `);

    exercises.forEach((ex, index) => {
        const res = insertExercise.run(ex[0], ex[1], ex[2], ex[3], ex[4], ex[5], ex[6], ex[7], ts, ts);
        const exId = Number(res.lastInsertRowid);
        const prgId = programIds[ex[8]];
        if (prgId) {
            insertLink.run(prgId, exId, index + 1);
        }
    });

    const insertNutrition = db.prepare(`
        INSERT INTO nutrition_items (code, title, category_tag, summary, calories_info, protein_info, tips, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const nutritionSeeds = [
        ['NUT-001', 'Yüksek Proteinli Öğün Dengesi', 'Protein & Kas Onarımı', 'Kas gelişimi için her ana öğünde kaliteli protein ve kompleks karbonhidrat dengesi kur.', '450-550 kcal / öğün', '35-45 g protein', 'Tavuk göğsü, yumurta, lor peyniri veya baklagilleri sebzelerle birleştir.', ts, ts],
        ['NUT-002', 'Antrenman Öncesi ve Sonrası Yakıt', 'Performans', 'Antrenmandan 60-90 dk önce kompleks karbonhidrat, sonrasında hızlı sindirilen protein al.', '300-400 kcal', '25-35 g protein', 'Yulaf + muz ikilisi enerji sağlar; antrenman sonrası yeterli su ile destekle.', ts, ts],
        ['NUT-003', 'Hidrasyon ve Mikro Besinler', 'Toparlanma', 'Günlük en az 2.5-3 litre su tüketimi ve lifli yeşil sebzelerle metabolizmayı destekle.', 'Düşük Kalori', 'Vitamin & Mineral', 'Antrenman günlerinde her 30 dakikalık efor için ekstra 400-500 ml su ekle.', ts, ts]
    ];

    for (const n of nutritionSeeds) {
        insertNutrition.run(...n);
    }

    const insertContent = db.prepare(`
        INSERT INTO site_contents (content_key, section, title, body, cta_text, status, updated_at)
        VALUES (?, ?, ?, ?, ?, 'published', ?)
    `);

    const contentSeeds = [
        ['hero', 'Ana Sayfa (Hero)', 'Güçlü Bir Vücut, Sağlıklı Bir Yaşam!', 'Fitness yolculuğuna bugün başla.', 'Antrenmanları Keşfet', ts],
        ['workouts_intro', 'Antrenmanlar Bölümü', 'Antrenman Programları', 'Hedeflediğin kas grubuna göre programını seç ve detayları incele.', '', ts],
        ['nutrition_intro', 'Beslenme Bölümü', 'Sağlıklı Beslenme', 'Kas gelişimi ve sağlıklı yaşam için dengeli beslen, yeterli protein al ve su tüketimini ihmal etme.', '', ts],
        ['contact_intro', 'İletişim Bölümü', 'Bize Ulaşın', 'Soruların veya program önerilerin için bize mesaj gönderebilirsin.', 'Gönder', ts],
        ['footer', 'Alt Bilgi (Footer)', 'FitLife', '© 2026 FitLife | Tüm Hakları Saklıdır.', '', ts]
    ];

    for (const c of contentSeeds) {
        insertContent.run(...c);
    }

    const insertSetting = db.prepare(`
        INSERT INTO site_settings (setting_key, setting_value, updated_at)
        VALUES (?, ?, ?)
    `);

    const settingSeeds = [
        ['site_title', 'FitLife - Fitness Rehberi', ts],
        ['contact_email', 'iletisim@fitlife.local', ts],
        ['maintenance_notice', '', ts],
        ['allow_public_contact', 'true', ts]
    ];

    for (const s of settingSeeds) {
        insertSetting.run(...s);
    }
}

function seedInitialAdminFromEnv(db) {
    const adminCount = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
    if (adminCount > 0) return;

    const rawUser = process.env.FITLIFE_ADMIN_USER;
    const rawEmail = process.env.FITLIFE_ADMIN_EMAIL;
    const rawPass = process.env.FITLIFE_ADMIN_PASS;
    if (!rawUser || !rawEmail || !rawPass) return;

    const username = rawUser.toLowerCase().trim();
    const fullName = (process.env.FITLIFE_ADMIN_NAME || username).trim();
    const email = rawEmail.toLowerCase().trim();

    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
        throw new Error('FITLIFE_ADMIN_USER geçersiz (3-40 karakter, harf/rakam/._-).');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        throw new Error('FITLIFE_ADMIN_EMAIL geçersiz e-posta formatı.');
    }
    const pwError = validatePasswordStrength(rawPass);
    if (pwError) {
        throw new Error(`FITLIFE_ADMIN_PASS zayıf: ${pwError}`);
    }

    const ts = nowIso();
    const info = db.prepare(`
        INSERT INTO users (username, full_name, email, password_hash, role, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
    `).run(username, fullName, email, hashPassword(rawPass), ts, ts);

    db.prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
        VALUES (?, 'SETUP_ADMIN_ENV', 'users', ?, ?, ?)
    `).run(Number(info.lastInsertRowid), String(info.lastInsertRowid), `Ortam değişkeni ile ilk yönetici oluşturuldu: ${username}`, ts);
}

function createDatabase(customDbPath, options = {}) {
    const dbPath = resolveDbPath(customDbPath);
    const backupDir = resolveBackupDir(dbPath, options.backupDir);
    ensureDirectories(dbPath, backupDir);
    const db = new DatabaseSync(dbPath);
    initializeSchema(db);
    seedInitialData(db);
    seedInitialAdminFromEnv(db);
    return { db, dbPath, backupDir };
}

const REQUIRED_TABLES = [
    'categories',
    'exercises',
    'workout_programs',
    'program_exercises',
    'nutrition_items',
    'site_contents',
    'contact_messages',
    'users',
    'sessions',
    'site_settings',
    'audit_logs'
];

function createBackup(db, prefix = 'fitlife-backup', backupDir = resolveBackupDir()) {
    fs.mkdirSync(backupDir, { recursive: true });
    const safePrefix = prefix === 'fitlife-pre-restore' ? 'fitlife-pre-restore' : 'fitlife-backup';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${safePrefix}-${stamp}.db`;
    const targetPath = path.join(backupDir, filename);
    const escapedPath = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedPath}'`);
    const stat = fs.statSync(targetPath);
    return {
        filename,
        sizeBytes: stat.size,
        createdAt: new Date().toISOString()
    };
}

function resolveSafeBackupPath(filename, backupDir = resolveBackupDir()) {
    if (typeof filename !== 'string') return null;
    if (path.basename(filename) !== filename) return null;
    if (!/^fitlife-(?:backup|pre-restore)-[A-Za-z0-9._-]+\.db$/.test(filename)) return null;
    const baseDir = path.resolve(backupDir);
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) return null;
    return resolved;
}

function validateSqliteBackupFile(filePath) {
    if (!filePath || !fs.existsSync(filePath)) {
        throw new Error('Yedek dosyası bulunamadı.');
    }
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 4096 || stat.size > 15 * 1024 * 1024) {
        throw new Error('Geçersiz yedek dosyası boyutu.');
    }

    const header = Buffer.alloc(16);
    const fd = fs.openSync(filePath, 'r');
    try {
        const bytesRead = fs.readSync(fd, header, 0, 16, 0);
        if (bytesRead < 16 || header.toString('utf8') !== 'SQLite format 3\0') {
            throw new Error('Dosya geçerli bir SQLite veritabanı değil.');
        }
    } finally {
        fs.closeSync(fd);
    }

    let checkDb;
    try {
        checkDb = new DatabaseSync(filePath, { readOnly: true });
        const integrity = checkDb.prepare('PRAGMA integrity_check').get();
        if (!integrity || integrity.integrity_check !== 'ok') {
            throw new Error('Yedek veritabanı bütünlük kontrolünden geçemedi.');
        }

        const existingTables = new Set(
            checkDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
        );
        const missing = REQUIRED_TABLES.filter((t) => !existingTables.has(t));
        if (missing.length > 0) {
            throw new Error(`Yedek dosyası FitLife şemasıyla uyumlu değil (eksik tablolar: ${missing.join(', ')}).`);
        }
    } finally {
        if (checkDb) checkDb.close();
    }
}

function restoreFromBackupFile(db, sourceFilePath, { currentSessionId = null, currentUserId = null, backupDir = resolveBackupDir() } = {}) {
    validateSqliteBackupFile(sourceFilePath);

    const preRestoreBackup = createBackup(db, 'fitlife-pre-restore', backupDir);
    const savedSession = currentSessionId
        ? db.prepare('SELECT * FROM sessions WHERE id = ?').get(currentSessionId)
        : null;

    const escapedPath = sourceFilePath.replace(/'/g, "''");
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`ATTACH DATABASE '${escapedPath}' AS restore_src;`);

    try {
        db.exec('BEGIN IMMEDIATE;');
        try {
            for (const table of REQUIRED_TABLES) {
                db.exec(`DELETE FROM main."${table}";`);
                db.exec(`INSERT INTO main."${table}" SELECT * FROM restore_src."${table}";`);
            }

            const hasSeq = db.prepare("SELECT 1 FROM restore_src.sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'").get();
            if (hasSeq) {
                db.exec('DELETE FROM main.sqlite_sequence;');
                db.exec('INSERT INTO main.sqlite_sequence SELECT * FROM restore_src.sqlite_sequence;');
            }

            if (savedSession && currentUserId) {
                const adminExists = db.prepare("SELECT id FROM main.users WHERE id = ? AND is_active = 1 AND role = 'admin'").get(currentUserId);
                if (adminExists) {
                    db.prepare(`
                        INSERT OR IGNORE INTO main.sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                    `).run(
                        savedSession.id,
                        savedSession.user_id,
                        savedSession.token_hash,
                        savedSession.ip_address,
                        savedSession.user_agent,
                        savedSession.expires_at,
                        savedSession.created_at
                    );
                }
            }

            db.exec('COMMIT;');
        } catch (innerErr) {
            db.exec('ROLLBACK;');
            throw innerErr;
        }
    } finally {
        try {
            db.exec('DETACH DATABASE restore_src;');
        } catch {
            // Ignore detach error if attach failed
        }
        db.exec('PRAGMA foreign_keys = ON;');
    }

    return { preRestoreBackup };
}

function listBackups(backupDir = resolveBackupDir()) {
    fs.mkdirSync(backupDir, { recursive: true });
    return fs.readdirSync(backupDir)
        .filter((f) => f.endsWith('.db') && resolveSafeBackupPath(f, backupDir) !== null)
        .map((filename) => {
            const stat = fs.statSync(path.join(backupDir, filename));
            return {
                filename,
                sizeBytes: stat.size,
                createdAt: stat.mtime.toISOString()
            };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

module.exports = {
    BACKUP_DIR,
    DEFAULT_DB_PATH,
    createBackup,
    createDatabase,
    listBackups,
    nowIso,
    resolveBackupDir,
    resolveDbPath,
    resolveSafeBackupPath,
    restoreFromBackupFile,
    validateSqliteBackupFile
};
