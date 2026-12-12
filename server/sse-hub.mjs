/**
 * Zero-dependency in-memory Server-Sent Events (SSE) broker.
 * Scoped per SQLite database instance via WeakMap so tests stay cleanly isolated.
 */

const MAX_CONNS_PER_IP = 8;
const MAX_CONNS_PER_USER = 6;
const HEARTBEAT_INTERVAL_MS = 25_000;

const hubsByDb = new WeakMap();

function formatSseFrame(eventName, data) {
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  const lines = payload.split(/\r?\n/);
  const dataPart = lines.map((line) => `data: ${line}`).join('\n');
  return `event: ${eventName}\n${dataPart}\n\n`;
}

class SseHub {
  constructor() {
    /** @type {Set<object>} */
    this.clients = new Set();
    /** @type {Map<string, Set<object>>} */
    this.byUser = new Map();
    /** @type {Map<string, Set<object>>} */
    this.byThread = new Map();
    /** @type {Map<string, Set<object>>} */
    this.byIp = new Map();
    this.heartbeatTimer = null;
  }

  _ensureHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      if (this.clients.size === 0) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
        return;
      }
      for (const client of this.clients) {
        try {
          if (!client.res.writableEnded) {
            client.res.write(': heartbeat\n\n');
          } else {
            this._removeClient(client);
          }
        } catch {
          this._removeClient(client);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  _addToMap(map, key, client) {
    if (!key) return;
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(client);
  }

  _removeFromMap(map, key, client) {
    if (!key) return;
    const set = map.get(key);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) map.delete(key);
  }

  _evictOldest(map, key, maxCount) {
    if (!key) return;
    const set = map.get(key);
    if (!set || set.size < maxCount) return;
    const oldest = set.values().next().value;
    if (oldest) {
      try {
        oldest.res.end();
      } catch {
        /* ignore */
      }
      this._removeClient(oldest);
    }
  }

  _removeClient(client) {
    if (!this.clients.has(client)) return;
    this.clients.delete(client);
    this._removeFromMap(this.byUser, client.userId, client);
    this._removeFromMap(this.byThread, client.threadId, client);
    this._removeFromMap(this.byIp, client.ip, client);
    if (this.clients.size === 0 && this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  subscribe(req, res, { userId = null, threadId = null, ip = 'unknown' } = {}) {
    this._evictOldest(this.byIp, ip, MAX_CONNS_PER_IP);
    if (userId) this._evictOldest(this.byUser, userId, MAX_CONNS_PER_USER);

    req.socket?.setTimeout?.(0);
    req.socket?.setNoDelay?.(true);
    res.setTimeout?.(0);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();

    const client = {
      res,
      userId: userId || null,
      threadId: threadId || null,
      ip: ip || 'unknown',
      connectedAt: Date.now(),
    };

    this.clients.add(client);
    this._addToMap(this.byUser, client.userId, client);
    this._addToMap(this.byThread, client.threadId, client);
    this._addToMap(this.byIp, client.ip, client);
    this._ensureHeartbeat();

    const cleanup = () => this._removeClient(client);
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);

    try {
      res.write('retry: 4000\n');
      res.write(
        formatSseFrame('connected', {
          ok: true,
          userId: client.userId ? true : false,
          threadId: client.threadId || null,
          ts: Date.now(),
        }),
      );
    } catch {
      cleanup();
    }

    return client;
  }

  sendToClient(client, eventName, data) {
    if (!client || !this.clients.has(client)) return false;
    try {
      if (client.res.writableEnded) {
        this._removeClient(client);
        return false;
      }
      client.res.write(formatSseFrame(eventName, data));
      return true;
    } catch {
      this._removeClient(client);
      return false;
    }
  }

  emitToUser(userId, eventName, data) {
    if (!userId) return 0;
    const set = this.byUser.get(userId);
    if (!set || set.size === 0) return 0;
    const frame = formatSseFrame(eventName, data);
    let sent = 0;
    for (const client of [...set]) {
      try {
        if (!client.res.writableEnded) {
          client.res.write(frame);
          sent += 1;
        } else {
          this._removeClient(client);
        }
      } catch {
        this._removeClient(client);
      }
    }
    return sent;
  }

  emitToThread(threadId, eventName, data) {
    if (!threadId) return 0;
    const set = this.byThread.get(threadId);
    if (!set || set.size === 0) return 0;
    const frame = formatSseFrame(eventName, data);
    let sent = 0;
    for (const client of [...set]) {
      try {
        if (!client.res.writableEnded) {
          client.res.write(frame);
          sent += 1;
        } else {
          this._removeClient(client);
        }
      } catch {
        this._removeClient(client);
      }
    }
    return sent;
  }

  getStats() {
    return {
      totalConnections: this.clients.size,
      users: this.byUser.size,
      threads: this.byThread.size,
    };
  }

  closeAll() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of [...this.clients]) {
      try {
        client.res.end();
      } catch {
        /* ignore */
      }
    }
    this.clients.clear();
    this.byUser.clear();
    this.byThread.clear();
    this.byIp.clear();
  }
}

export function getSseHub(db) {
  if (!db || typeof db !== 'object') {
    throw new TypeError('getSseHub requires a valid db instance');
  }
  let hub = hubsByDb.get(db);
  if (!hub) {
    hub = new SseHub();
    hubsByDb.set(db, hub);
  }
  return hub;
}

export function closeSseHub(db) {
  if (!db || typeof db !== 'object') return;
  const hub = hubsByDb.get(db);
  if (hub) {
    hub.closeAll();
    hubsByDb.delete(db);
  }
}
