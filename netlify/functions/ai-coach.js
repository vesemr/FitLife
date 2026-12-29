'use strict';

const { handleCoachRequest } = require('../../server/ai-coach');

const HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
};

function json(statusCode, body, extraHeaders = {}) {
    return { statusCode, headers: { ...HEADERS, ...extraHeaders }, body: JSON.stringify(body) };
}

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') {
        return json(405, { ok: false, error: 'Yalnızca POST isteği desteklenir.' }, { Allow: 'POST' });
    }

    let payload;
    try {
        const raw = event.isBase64Encoded
            ? Buffer.from(event.body || '', 'base64').toString('utf8')
            : event.body || '';
        if (raw.length > 8 * 1024) {
            return json(413, { ok: false, error: 'İstek boyutu çok büyük.' });
        }
        payload = JSON.parse(raw);
    } catch {
        return json(400, { ok: false, error: 'Geçersiz JSON gövdesi.' });
    }

    const result = await handleCoachRequest(payload);
    return json(result.status, result.body);
};
