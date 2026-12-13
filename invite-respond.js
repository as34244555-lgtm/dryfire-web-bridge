const store = require('../lib/store');
const { okOptions, readJson, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const body = await readJson(req);
    const mode = body.mode || 'elimination';
    await store.inviteClear(body.to);
    if (body.accept) {
      await store.matchSet(body.from, body.to, mode);
    }
    send(res, 200, { ok: true, accept: !!body.accept });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
};
