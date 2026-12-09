import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../src/backend/server.mjs';
import worker from '../../src/cloudflare/worker.mjs';
import { openTestD1 } from './cloudflare-d1.mjs';

const origin = 'https://trozy.example.test';

function insertVacantRooms(sql, ownerId, propertyId, count) {
  const insert = sql.prepare("INSERT INTO records(collection,id,owner_id,property_id,data) VALUES('rooms',?,?,?,?)");
  for (let i = 1; i <= count; i++) {
    const id = 'bulk-' + String(i).padStart(4,'0');
    insert.run(id,ownerId,propertyId,JSON.stringify({id,ownerId,propertyId,code:'R'+i,status:'vacant'}));
  }
}

// Invoke the production request handlers without opening a port or contacting a provider.
export function openRouteApp(runtime) {
  if (runtime === 'Worker') {
    const { sql, db } = openTestD1();
    const files = new Map(), mail = [];
    const env = {
      DB: db, TROZY_DATA_KEY: 'ab'.repeat(32), TROZY_PUBLIC_URL: origin,
      FILES: {
        put: async (key, bytes) => files.set(key, bytes),
        get: async key => files.get(key) ?? null,
        delete: async key => files.delete(key),
      },
      MAILER: { fetch: async (_url, options) => {
        mail.push(JSON.parse(options.body));
        return new Response(null, { status: 202 });
      } },
    };
    return {
      request: request => worker.fetch(request, env, {}),
      seedRooms: (ownerId, propertyId, count) => insertVacantRooms(sql,ownerId,propertyId,count),
      dispatch: () => worker.scheduled({}, env),
      notifications: () => mail.filter(message => message.subject && message.id),
      lastCode(email, kind) {
        const message = mail.findLast(m => m.to === email && m.kind === kind);
        if (!message) throw Error('Expected a Worker test email for ' + kind);
        return kind === 'reset' ? message.otp : new URL(message.url).searchParams.get('token');
      },
      close: () => sql.close(),
    };
  }
  const app = createApp({ dbPath: ':memory:', seed: false, distPath:fileURLToPath(new URL('./',import.meta.url)), meterReader: {
    status: () => ({automaticAvailable:false,available:false}),
    visionEnabled: () => false,
    run: async () => {throw Object.assign(new Error('Local inference offline'),{status:503});},
  } });
  return {
    seedRooms: (ownerId, propertyId, count) => insertVacantRooms(app.store.db,ownerId,propertyId,count),
    async request(request) {
      const url = new URL(request.url);
      const bytes = request.body && Buffer.from(await request.arrayBuffer());
      const req = Object.assign(Readable.from(bytes ? [bytes] : []), {
        url: url.pathname + url.search, method: request.method, socket: { remoteAddress: '127.0.0.1' },
        headers: { ...Object.fromEntries(request.headers), host: url.host },
      });
      const headers = new Headers();
      let status, body;
      const res = Object.assign(new EventEmitter(), {
        setHeader: (name, value) => headers.set(name, value),
        writeHead(code, values) {
          this.headersSent = true;
          status = code;
          for (const [key, value] of Object.entries(values || {})) headers.set(key, value);
        },
        end(value) { this.writableEnded = true; body = value; },
      });
      await app.handler(req, res);
      return new Response(body, { status, headers });
    },
    lastCode(email, kind) {
      const row = app.store.db.prepare('SELECT token FROM mail_outbox WHERE email=? AND kind=? ORDER BY rowid DESC LIMIT 1').get(email, kind);
      if (!row) throw Error('Expected a local test email for ' + kind);
      return row.token;
    },
    close: () => app.close(),
  };
}

export function apiRequest(app, path, { method = 'GET', json, cookie } = {}) {
  const headers = new Headers();
  if (cookie) headers.set('Cookie', cookie);
  if (json !== undefined) headers.set('Content-Type', 'application/json');
  return app.request(new Request(origin + '/api' + path, {
    method, headers, body: json === undefined ? undefined : JSON.stringify(json),
  }));
}
