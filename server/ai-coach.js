'use strict';

// FitLife AI Koç - paylaşılan çekirdek (Netlify Function + yerel Express rotası).
// Bilinçli olarak express / node:sqlite bağımlılığı YOKTUR (Netlify bundler uyumu).

const GOALS = ['Kas Kazanımı', 'Yağ Yakımı', 'Form Koruma'];
const LEVELS = ['Başlangıç', 'Orta', 'İleri'];
const DAYS = [3, 4, 5];
const MAX_QUESTION_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 15000;
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = [
    'Sen "FitLife AI Koç" adlı bir fitness ve beslenme rehberisin.',
    'Yalnızca Türkçe yanıt ver.',
    'Yalnızca antrenman, egzersiz, uyku/toparlanma ve genel sağlıklı beslenme konularında yardım et; konu dışı isteklere nazikçe bu alanlara yönlendir.',
    'Yanıtların kısa, net ve maddeli (madde işaretli) olsun; en fazla yaklaşık 250 kelime kullan.',
    'Tıbbi teşhis koyma, ilaç veya tedavi önerme; sakatlık, ağrı veya hastalık durumlarında bir doktora/uzmana danışmayı hatırlat.',
    'Güvenli, ölçülü ve uygulanabilir öneriler ver; aşırı diyet ve tehlikeli uygulamaları önerme.',
    'Son satırda kısa bir güvenlik hatırlatması ekle.'
].join(' ');

function fail(status, error, extra = {}) {
    return { status, body: { ok: false, error, ...extra } };
}

/**
 * Gelen gövdeyi doğrular. Başarılıysa { value }, değilse { error } döner.
 */
function validateInput(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { error: 'Geçersiz istek gövdesi.' };
    }

    const question = typeof raw.question === 'string' ? raw.question.trim() : '';
    if (raw.question !== undefined && raw.question !== null && typeof raw.question !== 'string') {
        return { error: 'Soru metin olmalıdır.' };
    }
    if (question.length > MAX_QUESTION_LENGTH) {
        return { error: `Soru en fazla ${MAX_QUESTION_LENGTH} karakter olabilir.` };
    }

    const profile = {};
    if (raw.goal !== undefined && raw.goal !== null && raw.goal !== '') {
        if (!GOALS.includes(raw.goal)) return { error: 'Geçersiz hedef seçimi.' };
        profile.goal = raw.goal;
    }
    if (raw.level !== undefined && raw.level !== null && raw.level !== '') {
        if (!LEVELS.includes(raw.level)) return { error: 'Geçersiz seviye seçimi.' };
        profile.level = raw.level;
    }
    if (raw.days !== undefined && raw.days !== null && raw.days !== '') {
        const days = Number(raw.days);
        if (!DAYS.includes(days)) return { error: 'Geçersiz haftalık gün seçimi.' };
        profile.days = days;
    }

    const hasProfile = Boolean(profile.goal && profile.level && profile.days);
    if (!question && !hasProfile) {
        return { error: 'Lütfen bir soru yazın veya hedef, seviye ve haftalık gün seçin.' };
    }

    return { value: { question, profile, hasProfile } };
}

function buildPrompt({ question, profile, hasProfile }) {
    const parts = [];
    if (hasProfile) {
        parts.push(
            `Kullanıcı profili: Hedef: ${profile.goal}; Seviye: ${profile.level}; Haftalık antrenman günü: ${profile.days}.`
        );
        if (!question) {
            parts.push(
                'Bu profile uygun kısa bir haftalık antrenman planı (gün gün özet) ve temel beslenme ipuçları öner.'
            );
        }
    }
    if (question) {
        parts.push(`Kullanıcı sorusu: ${question}`);
    }
    return parts.join('\n');
}

function extractText(data) {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
}

/**
 * Doğrulama + Gemini çağrısı. Her zaman { status, body } döner, asla throw etmez.
 * Anahtar hiçbir zaman log'a veya yanıta yazılmaz.
 */
async function handleCoachRequest(rawBody, { fetchImpl = fetch } = {}) {
    const checked = validateInput(rawBody);
    if (checked.error) return fail(400, checked.error);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return fail(503, 'AI Koç şu anda yapılandırılmamış.', { fallback: true });
    }

    const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetchImpl(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
                contents: [{ role: 'user', parts: [{ text: buildPrompt(checked.value) }] }],
                generationConfig: { temperature: 0.7, maxOutputTokens: 1024 }
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            console.error(`[ai-coach] Gemini API hatası: HTTP ${response.status}`);
            return fail(502, 'AI servisi şu anda yanıt veremiyor.', { fallback: true });
        }

        const data = await response.json();
        const answer = extractText(data);
        if (!answer) {
            console.error('[ai-coach] Gemini boş yanıt döndürdü.');
            return fail(502, 'AI servisinden geçerli bir yanıt alınamadı.', { fallback: true });
        }

        return { status: 200, body: { ok: true, answer, model } };
    } catch (err) {
        const timedOut = err && err.name === 'AbortError';
        console.error(`[ai-coach] ${timedOut ? 'Zaman aşımı (15 sn)' : 'İstek hatası'}`);
        return fail(
            timedOut ? 504 : 502,
            timedOut ? 'AI servisi zaman aşımına uğradı.' : 'AI servisine ulaşılamadı.',
            { fallback: true }
        );
    } finally {
        clearTimeout(timer);
    }
}

module.exports = {
    GOALS,
    LEVELS,
    DAYS,
    MAX_QUESTION_LENGTH,
    REQUEST_TIMEOUT_MS,
    SYSTEM_INSTRUCTION,
    validateInput,
    handleCoachRequest
};