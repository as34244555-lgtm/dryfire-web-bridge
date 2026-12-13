const store = require('../lib/store');
const { okOptions, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  try {
    const name = (req.query && req.query.name) || '';
    const out = {};
    const inv = await store.inviteGet(name);
    if (inv) {
      out.inviteFrom = inv.from;
      out.mode = inv.mode;
    }
    const m = await store.matchTake(name);
    if (m) {
      out.matchPeer = m.peer;
      out.mode = m.mode;
    }
    send(res, 200, out);
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
};
