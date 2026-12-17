class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function parsePositiveInt(value, fieldName) {
    const num = Number(value);
    if (!Number.isInteger(num) || num <= 0) {
        throw new HttpError(400, `${fieldName} geçerli bir pozitif tam sayı olmalıdır.`);
    }
    return num;
}

function requireText(value, fieldName, { min = 1, max = 500 } = {}) {
    if (typeof value !== 'string') {
        throw new HttpError(400, `${fieldName} zorunludur.`);
    }
    const trimmed = value.trim();
    if (trimmed.length < min) {
        throw new HttpError(400, `${fieldName} en az ${min} karakter olmalıdır.`);
    }
    if (trimmed.length > max) {
        throw new HttpError(400, `${fieldName} en fazla ${max} karakter olabilir.`);
    }
    return trimmed;
}

function optionalText(value, { max = 1000, defaultValue = '' } = {}) {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value !== 'string') return defaultValue;
    const trimmed = value.trim();
    if (trimmed.length > max) {
        throw new HttpError(400, `Metin alanı en fazla ${max} karakter olabilir.`);
    }
    return trimmed;
}

function requireEmail(value, fieldName = 'E-posta') {
    const email = requireText(value, fieldName, { min: 5, max: 180 }).toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email)) {
        throw new HttpError(400, `${fieldName} formatı geçersiz.`);
    }
    return email;
}

function toBooleanInt(value, defaultValue = 1) {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value === 1 || value === '1' || value === 'true') return 1;
    if (value === 0 || value === '0' || value === 'false') return 0;
    return defaultValue;
}

function toSlug(value) {
    const map = {
        ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u',
        Ç: 'c', Ğ: 'g', İ: 'i', I: 'i', Ö: 'o', Ş: 's', Ü: 'u'
    };
    const normalized = String(value || '')
        .replace(/[çğıöşüÇĞIİÖŞÜ]/g, (ch) => map[ch] || ch)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return normalized;
}

function getPagination(query, defaultLimit = 8) {
    const rawPage = Number(query.page);
    const rawLimit = Number(query.limit);
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 50 ? rawLimit : defaultLimit;
    const offset = (page - 1) * limit;
    return { page, limit, offset };
}

function nextEntityCode(db, tableName, prefix) {
    const allowedTables = new Set(['exercises', 'workout_programs', 'nutrition_items']);
    if (!allowedTables.has(tableName)) {
        throw new Error('Unsupported table for code generation');
    }
    const row = db.prepare(`SELECT COALESCE(MAX(id), 0) AS maxId FROM ${tableName}`).get();
    const nextNum = Number(row.maxId) + 1;
    return `${prefix}-${String(nextNum).padStart(3, '0')}`;
}

module.exports = {
    HttpError,
    getPagination,
    nextEntityCode,
    optionalText,
    parsePositiveInt,
    requireEmail,
    requireText,
    toBooleanInt,
    toSlug
};
