/**
 * Dry Fire Web Köprüsü — tek API (Vercel)
 */
const { Redis } = require('@upstash/redis');

const TTL_SEC = 25;
const INVITE_TTL_SEC = 60;
const memory = {
  presence: new Map(),
  invites: new Map(),
  matches: new Map(),
  states: new Map(),
};

function key(name) {
  return String(name || '').trim().toLowerCase();
}
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}
function send(res, code, obj) {
  cors(res);
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e6) reject(new Error('too large'));
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}
function getRedis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}
function usingRedis() {
  return !!(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);
}

async function presenceSet(name) {
  const k = key(name);
  if (!k) return;
  const payload = { name, ts: Date.now() };
  const redis = getRedis();
  if (redis) {
    await redis.set(`df:pres:${k}`, payload, { ex: TTL_SEC });
    await redis.sadd('df:pres:index', k);
    await redis.expire('df:pres:index', TTL_SEC * 2);
  } else memory.presence.set(k, payload);
}
async function presenceList() {
  const redis = getRedis();
  if (redis) {
    const keys = (await redis.smembers('df:pres:index')) || [];
    const out = [];
    for (const k of keys) {
      const v = await redis.get(`df:pres:${k}`);
      if (v && v.name) out.push({ name: v.name });
      else await redis.srem('df:pres:index', k);
    }
    return out;
  }
  const now = Date.now();
  for (const [k, v] of memory.presence) if (now - v.ts > TTL_SEC * 1000) memory.presence.delete(k);
  return [...memory.presence.values()].map((v) => ({ name: v.name }));
}
async function inviteSet(from, to, mode) {
  const toK = key(to);
  const payload = { from, to, mode: mode || 'elimination', ts: Date.now() };
  const redis = getRedis();
  if (redis) await redis.set(`df:inv:${toK}`, payload, { ex: INVITE_TTL_SEC });
  else memory.invites.set(toK, payload);
}
async function inviteGet(toName) {
  const toK = key(toName);
  const redis = getRedis();
  if (redis) return (await redis.get(`df:inv:${toK}`)) || null;
  return memory.invites.get(toK) || null;
}
async function inviteClear(toName) {
  const toK = key(toName);
  const redis = getRedis();
  if (redis) await redis.del(`df:inv:${toK}`);
  else memory.invites.delete(toK);
}
async function matchSet(a, b, mode) {
  const aK = key(a); const bK = key(b);
  const forA = { peer: b, mode, ts: Date.now() };
  const forB = { peer: a, mode, ts: Date.now() };
  const redis = getRedis();
  if (redis) {
    await redis.set(`df:match:${aK}`, forA, { ex: INVITE_TTL_SEC });
    await redis.set(`df:match:${bK}`, forB, { ex: INVITE_TTL_SEC });
  } else {
    memory.matches.set(aK, forA);
    memory.matches.set(bK, forB);
  }
}
async function matchTake(name) {
  const k = key(name);
  const redis = getRedis();
  if (redis) {
    const v = await redis.get(`df:match:${k}`);
    if (v) await redis.del(`df:match:${k}`);
    return v || null;
  }
  const v = memory.matches.get(k) || null;
  if (v) memory.matches.delete(k);
  return v;
}
async function stateSet(body) {
  const k = key(body.name);
  if (!k) return false;
  const payload = { ...body, ts: Date.now() };
  const redis = getRedis();
  if (redis) {
    await redis.set(`df:state:${k}`, payload, { ex: TTL_SEC });
    await redis.sadd('df:state:index', k);
    await redis.expire('df:state:index', TTL_SEC * 2);
  } else memory.states.set(k, payload);
  return true;
}
async function stateGet(name) {
  const k = key(name);
  const redis = getRedis();
  if (redis) return (await redis.get(`df:state:${k}`)) || null;
  const v = memory.states.get(k);
  if (!v) return null;
  if (Date.now() - v.ts > TTL_SEC * 1000) { memory.states.delete(k); return null; }
  return v;
}
async function stateList() {
  const redis = getRedis();
  if (redis) {
    const keys = (await redis.smembers('df:state:index')) || [];
    const out = [];
    for (const k of keys) {
      const v = await redis.get(`df:state:${k}`);
      if (v) out.push(v); else await redis.srem('df:state:index', k);
    }
    return out;
  }
  return [...memory.states.values()];
}

function routeName(req) {
  if (req.query && req.query.r) return String(req.query.r);
  try {
    const u = new URL(req.url, 'http://x');
    const last = u.pathname.split('/').filter(Boolean).pop();
    return last || 'health';
  } catch {
    return 'health';
  }
}

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const r = routeName(req);
  try {
    if (req.method === 'GET' && r === 'health') {
      const players = await presenceList();
      return send(res, 200, { service: 'DryFire Web Bridge', online: players.length, storage: usingRedis() ? 'redis' : 'memory' });
    }
    if (req.method === 'GET' && r === 'live') {
      const players = await presenceList();
      const states = await stateList();
      return send(res, 200, {
        players,
        states: states.map((v) => ({ name: v.name, x: v.x, y: v.y, z: v.z, health: v.health, alive: v.alive })),
      });
    }
    if (req.method === 'POST' && r === 'presence') {
      const body = await readJson(req);
      if (!body.name) return send(res, 400, { error: 'name required' });
      await presenceSet(body.name);
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && r === 'invite') {
      const body = await readJson(req);
      if (!body.from || !body.to) return send(res, 400, { error: 'from/to required' });
      await inviteSet(body.from, body.to, body.mode || 'elimination');
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && (r === 'invite-respond' || r === 'respond')) {
      const body = await readJson(req);
      const mode = body.mode || 'elimination';
      await inviteClear(body.to);
      if (body.accept) await matchSet(body.from, body.to, mode);
      return send(res, 200, { ok: true, accept: !!body.accept });
    }
    if (req.method === 'GET' && r === 'lobby') {
      const name = (req.query && req.query.name) || '';
      const out = {};
      const inv = await inviteGet(name);
      if (inv) { out.inviteFrom = inv.from; out.mode = inv.mode; }
      const m = await matchTake(name);
      if (m) { out.matchPeer = m.peer; out.mode = m.mode; }
      return send(res, 200, out);
    }
    if (r === 'state') {
      if (req.method === 'POST') {
        const body = await readJson(req);
        if (!body.name) return send(res, 400, { error: 'name required' });
        await stateSet(body);
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET') {
        const name = (req.query && req.query.name) || '';
        const st = await stateGet(name);
        if (!st) return send(res, 404, { error: 'not found' });
        return send(res, 200, st);
      }
    }
    return send(res, 404, { error: 'not found', r });
  } catch (e) {
    return send(res, 500, { error: String(e.message || e) });
  }
};
