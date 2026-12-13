const store = require('../lib/store');
const { okOptions, send } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (okOptions(req, res)) return;
  const players = await store.presenceList();
  const states = await store.stateList();
  send(res, 200, {
    players,
    states: states.map((v) => ({
      name: v.name,
      x: v.x,
      y: v.y,
      z: v.z,
      health: v.health,
      alive: v.alive,
    })),
  });
};
