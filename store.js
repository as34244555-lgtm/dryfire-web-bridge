/**
 * Paylaşılan köprü deposu.
 * Prod: Upstash Redis (Vercel KV) — tüm oyuncular aynı veriyi görür.
 * Dev (env yok): process belleği (tek lokal instance).
 */
const TTL_SEC = 25;
const INVITE_TTL_SEC = 60;

let memory = {
  presence: new Map(),
  invites: new Map(),
  matches: new Map(),
  states: new Map(),
};

function key(name) {
  return String(name || '')
    .trim()
    .toLowerCase();
}

function getRedis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  // Lazy require so local browse without deps still loads helpers
  const { Redis } = require('@upstash/redis');
  return new Redis({ url, token });
}

async function presenceSet(name) {
  const k = key(name);
  if (!k) return;
  const redis = getRedis();
  const payload = { name, ts: Date.now() };
  if (redis) {
    await redis.set(`df:pres:${k}`, payload, { ex: TTL_SEC });
    await redis.sadd('df:pres:index', k);
    await redis.expire('df:pres:index', TTL_SEC * 2);
  } else {
    memory.presence.set(k, payload);
  }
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
  for (const [k, v] of memory.presence) {
    if (now - v.ts > TTL_SEC * 1000) memory.presence.delete(k);
  }
  return [...memory.presence.values()].map((v) => ({ name: v.name }));
}

async function inviteSet(from, to, mode) {
  const toK = key(to);
  const redis = getRedis();
  const payload = { from, to, mode: mode || 'elimination', ts: Date.now() };
  if (redis) {
    await redis.set(`df:inv:${toK}`, payload, { ex: INVITE_TTL_SEC });
  } else {
    memory.invites.set(toK, payload);
  }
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
  const aK = key(a);
  const bK = key(b);
  const redis = getRedis();
  const forA = { peer: b, mode, ts: Date.now() };
  const forB = { peer: a, mode, ts: Date.now() };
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
  } else {
    memory.states.set(k, payload);
  }
  return true;
}

async function stateGet(name) {
  const k = key(name);
  const redis = getRedis();
  if (redis) return (await redis.get(`df:state:${k}`)) || null;
  const v = memory.states.get(k);
  if (!v) return null;
  if (Date.now() - v.ts > TTL_SEC * 1000) {
    memory.states.delete(k);
    return null;
  }
  return v;
}

async function stateList() {
  const redis = getRedis();
  if (redis) {
    const keys = (await redis.smembers('df:state:index')) || [];
    const out = [];
    for (const k of keys) {
      const v = await redis.get(`df:state:${k}`);
      if (v) out.push(v);
      else await redis.srem('df:state:index', k);
    }
    return out;
  }
  return [...memory.states.values()];
}

function usingRedis() {
  return !!(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);
}

module.exports = {
  key,
  presenceSet,
  presenceList,
  inviteSet,
  inviteGet,
  inviteClear,
  matchSet,
  matchTake,
  stateSet,
  stateGet,
  stateList,
  usingRedis,
};
