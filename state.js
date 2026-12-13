const store = require('../lib/store');
const { okOptions, readJson, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  try {
    if (req.method === 'POST') {
      const body = await readJson(req);
      if (!body.name) return send(res, 400, { error: 'name required' });
      await store.stateSet(body);
      return send(res, 200, { ok: true });
    }
    if (req.method === 'GET') {
      const name = (req.query && req.query.name) || '';
      const st = await store.stateGet(name);
      if (!st) return send(res, 404, { error: 'not found' });
      return send(res, 200, st);
    }
    send(res, 405, { error: 'GET or POST' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
};
