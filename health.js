const store = require('../lib/store');
const { okOptions, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  const players = await store.presenceList();
  send(res, 200, {
    service: 'DryFire Web Bridge',
    online: players.length,
    storage: store.usingRedis() ? 'redis' : 'memory',
  });
};
