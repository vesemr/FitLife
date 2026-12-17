const readline = require('node:readline');
const { createDatabase, nowIso } = require('../db');
const { hashPassword, validatePasswordStrength } = require('../security');

function ask(rl, promptText, hidden = false) {
    return new Promise((resolve) => {
        if (!hidden || !process.stdin.isTTY) {
            rl.question(promptText, (answer) => resolve(answer.trim()));
            return;
        }
        process.stdout.write(promptText);
        const stdin = process.stdin;
        stdin.setRawMode(true);
        stdin.resume();
        let value = '';
        const onData = (char) => {
            const code = char.toString('utf8');
            if (code === '\r' || code === '\n') {
                stdin.setRawMode(false);
                stdin.pause();
                stdin.removeListener('data', onData);
                process.stdout.write('\n');
                resolve(value);
            } else if (code === '\u0003') {
                process.exit(1);
            } else if (code === '\u007f' || code === '\b') {
                value = value.slice(0, -1);
            } else {
                value += code;
            }
        };
        stdin.on('data', onData);
    });
}

async function main() {
    const { db } = createDatabase();
    let username = process.env.FITLIFE_ADMIN_USER || '';
    let fullName = process.env.FITLIFE_ADMIN_NAME || '';
    let email = process.env.FITLIFE_ADMIN_EMAIL || '';
    let password = process.env.FITLIFE_ADMIN_PASS || '';

    if (!username || !email || !password) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        try {
            if (!username) username = await ask(rl, 'Yönetici kullanıcı adı: ');
            if (!fullName) fullName = await ask(rl, 'Ad Soyad: ');
            if (!email) email = await ask(rl, 'E-posta: ');
            if (!password) password = await ask(rl, 'Şifre (min 8 karakter, harf+rakam): ', true);
        } finally {
            rl.close();
        }
    }

    username = username.toLowerCase().trim();
    fullName = (fullName || username).trim();
    email = email.toLowerCase().trim();

    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
        console.error('Hata: Geçersiz kullanıcı adı (3-40 karakter, harf/rakam/._-).');
        process.exit(1);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        console.error('Hata: Geçersiz e-posta adresi.');
        process.exit(1);
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
        console.error(`Hata: ${pwErr}`);
        process.exit(1);
    }

    const ts = nowIso();
    const passwordHash = hashPassword(password);

    try {
        db.prepare(`
            INSERT INTO users (username, full_name, email, password_hash, role, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
        `).run(username, fullName, email, passwordHash, ts, ts);
        console.log(`Yönetici hesabı başarıyla oluşturuldu: ${username}`);
    } catch (err) {
        console.error('Kullanıcı oluşturulamadı:', err.message);
        process.exit(1);
    } finally {
        db.close();
    }
}

main();
