const store = require('../lib/store');
const { okOptions, readJson, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const body = await readJson(req);
    if (!body.name) return send(res, 400, { error: 'name required' });
    await store.presenceSet(body.name);
    send(res, 200, { ok: true });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
};
