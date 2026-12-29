import { DurableObject } from 'cloudflare:workers';

const COCO = {
  name:'coconara', prefix:'', origin:'https://coconara.udosignature.com', brand:'코코나라',
  field:'vehicle', choices:['pami', 'open', 'coco', 'other'], prompt:'이용하신 차량을 선택해 주세요.'
};
const DALKOM = {
  name:'dalkom', prefix:'/dalkom', origin:'https://dalkom-aje.udosignature.com', brand:'달콤아재',
  field:'menu', choices:['peanut', 'hallabong', 'latte', 'other'], prompt:'드신 메뉴를 선택해 주세요.'
};
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const MAX_BYTES = 8192;
const encoder = new TextEncoder();

// One serialized book per store. The public methods select a fixed set of columns;
// a visitor cannot supply status, source, timestamps or any other trusted field.
export class ReviewBook extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Derive the schema solely from the object's permanent ID. Never take a
    // column name or a choice list from an HTTP request or RPC argument.
    const store = ctx.id.equals(env.BOOK.idFromName(DALKOM.name)) ? DALKOM : COCO;
    this.field = store.field;
    const choices = store.choices.map(choice => "'" + choice + "'").join(', ');
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY NOT NULL,
        created_ms INTEGER NOT NULL,
        source TEXT NOT NULL DEFAULT 'direct',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
        ${this.field} TEXT NOT NULL CHECK (${this.field} IN (${choices})),
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        nickname TEXT NOT NULL CHECK (length(nickname) BETWEEN 1 AND 16),
        body TEXT NOT NULL CHECK (length(body) BETWEEN 10 AND 1000)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS review_queue ON reviews (status, created_ms DESC, id DESC);
      CREATE INDEX IF NOT EXISTS review_dedupe ON reviews (nickname, created_ms DESC);
      CREATE INDEX IF NOT EXISTS review_stars ON reviews (rating) WHERE status = 'approved';
    `);
  }

  submit({ rating, nickname, [this.field]: choice, body }) {
    const now = Date.now();
    const same = this.sql.exec(
      'SELECT 1 FROM reviews WHERE nickname=? AND created_ms>=? AND body=? LIMIT 1',
      nickname, now - 86400000, body
    ).toArray();
    if (same.length) return false;
    this.sql.exec(
      `INSERT INTO reviews(id, created_ms, rating, nickname, ${this.field}, body) VALUES(?,?,?,?,?,?)`,
      crypto.randomUUID(), now, rating, nickname, choice, body
    );
    return true;
  }

  list(pending, cursor) {
    const size = pending ? 20 : 6;
    const params = [pending ? 'pending' : 'approved'];
    if (cursor) params.push(cursor.ms, cursor.id);
    const rows = this.sql.exec(`
      SELECT id, created_ms, source, rating, nickname, ${this.field}, body FROM reviews
      WHERE status=? ${cursor ? 'AND (created_ms, id) < (?,?)' : ''}
      ORDER BY created_ms DESC, id DESC LIMIT ?
    `, ...params, size + 1).toArray();
    const last = rows[size - 1];
    const page = {
      items: rows.slice(0, size).map(({created_ms, ...item}) => ({
        ...item, createdAt: new Date(created_ms).toISOString()
      })),
      nextCursor: rows.length > size ? `${last.created_ms}_${last.id}` : null
    };
    if (pending) return page;
    const stats = this.sql.exec(
      "SELECT count(*) AS total, round(avg(rating), 1) AS average FROM reviews WHERE status='approved'"
    ).one();
    return { ...page, ...stats };
  }

  moderate(action, id) {
    const query = {
      approve: "UPDATE reviews SET status='approved' WHERE id=? AND status='pending'",
      reject: "DELETE FROM reviews WHERE id=? AND status='pending'",
      remove: "DELETE FROM reviews WHERE id=? AND status='approved'"
    }[action];
    return this.sql.exec(query, id).rowsWritten > 0;
  }
}

class Invalid extends Error {
  constructor(status, error, message) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

function bad(message = '입력한 내용을 다시 확인해 주세요.') {
  throw new Invalid(400, 'invalid', message);
}

function parseCursor(url) {
  const cursor = url.searchParams.get('cursor');
  if (!cursor) return null;
  const [ms, id, ...extra] = cursor.split('_');
  if (!/^\d{13}$/.test(ms) || !UUID.test(id) || extra.length) bad('후기 목록을 새로 열어 주세요.');
  return { ms: Number(ms), id };
}

async function readJson(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new Invalid(415, 'content_type', 'JSON 형식만 지원합니다.');
  }
  const size = Number(request.headers.get('Content-Length'));
  const tooBig = new Invalid(413, 'too_large', '글이 너무 길어요. 조금 줄여 주세요.');
  if (size > MAX_BYTES) throw tooBig;
  if (!request.body) bad();
  const reader = request.body.getReader();
  const data = new Uint8Array(MAX_BYTES);
  let used = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (used + value.length > MAX_BYTES) {
      await reader.cancel();
      throw tooBig;
    }
    data.set(value, used);
    used += value.length;
  }
  let result;
  try {
    result = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(data.subarray(0, used)));
  } catch {
    bad();
  }
  if (!result || Array.isArray(result) || typeof result !== 'object') bad();
  return result;
}

function clean(value, min, max, message) {
  if (typeof value !== 'string') bad(message);
  const str = value.normalize('NFC').trim().replace(/\r\n?/g, '\n');
  const count = Array.from(str).length;
  if (count < min || count > max || !/[\p{L}\p{N}]/u.test(str) ||
      /[<>\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(str)) bad(message);
  return str;
}

function validate(input, store) {
  const { rating, website } = input;
  const choice = input[store.field];
  if ((website !== undefined && website !== '') ||
      Object.keys(input).some(k => !['nickname','body','rating',store.field,'website'].includes(k))) bad();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) bad('별점을 선택해 주세요.');
  if (!store.choices.includes(choice)) bad(store.prompt);
  const nickname = clean(input.nickname, 1, 16, '닉네임은 1~16자로 적어 주세요.');
  if (/[\n\u2028\u2029]/u.test(nickname)) bad('닉네임을 한 줄로 적어 주세요.');
  const body = clean(input.body, 10, 1000, '후기는 10~1,000자로 적어 주세요.');
  const normalized = (nickname + '\n' + body).normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  if (/@|https?:|www\.|[a-z0-9-]+\.(?:com|net|org|kr|io|ly|me|co|shop|app|xyz|info)\b/i.test(normalized)
      || /(?:0\d{8,10}|82\d{9,10}|\d{13})/.test(normalized.replace(/[\s().+-]/g, ''))) {
    bad('연락처와 개인정보, 인터넷 주소를 지우고 다시 시도해 주세요.');
  }
  return { rating, nickname, [store.field]:choice, body };
}

function authorized(request, token) {
  if (!token || token.length < 32) return false;
  const expected = encoder.encode('Bearer ' + token);
  const actual = encoder.encode(request.headers.get('Authorization') || '');
  return expected.length === actual.length && crypto.subtle.timingSafeEqual(expected, actual);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { method } = request;
    const origin = request.headers.get('Origin');
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      'Vary': 'Origin'
    };
    const send = (status, data) => Response.json(data, {status, headers});
    const store = url.pathname.startsWith('/dalkom/') ? DALKOM : COCO;
    const deny = () => send(403, { error:'forbidden', message:store.brand + ' 홈페이지에서 다시 시도해 주세요.' });
    const missing = () => send(404, { error:'missing', message:'대상을 찾을 수 없어요.' });
    const admin = url.pathname === store.prefix + '/moderation';
    try {
      if (admin) {
        if (origin !== null || !authorized(request, env.REVIEW_MODERATION_TOKEN)) return deny();
      } else {
        if (url.pathname !== store.prefix + '/reviews') return missing();
        const local = env.DEV === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        if (origin === store.origin || local) headers['Access-Control-Allow-Origin'] = origin;
        else if (origin !== null || method !== 'GET') return deny();
        if (method === 'OPTIONS') {
          return new Response(null, {status:204, headers:{
            ...headers,
            'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers':'Content-Type',
            'Access-Control-Max-Age':'600'
          }});
        }
      }
      if (method !== 'GET' && method !== 'POST') {
        headers.Allow = admin ? 'GET, POST' : 'GET, POST, OPTIONS';
        return send(405, {error:'method', message:'지원하지 않는 요청입니다.'});
      }
      if (!admin) {
        // Ephemeral edge counters only. The store receives no IP, cookie or user agent.
        const limiter = method === 'POST' ? env.WRITE_LIMIT : env.READ_LIMIT;
        const address = request.headers.get('CF-Connecting-IP') || 'unknown';
        const {success} = await limiter.limit({key:store === COCO ? address : 'dalkom:' + address});
        if (!success) {
          headers['Retry-After'] = '60';
          return send(429, {error:'rate_limit', message:'요청이 많아요. 1분 뒤에 다시 시도해 주세요.'});
        }
      }
      const book = env.BOOK.getByName(store.name);
      if (method === 'GET') return send(200, await book.list(admin, parseCursor(url)));
      const input = await readJson(request);
      if (admin) {
        const {action,id} = input;
        if (!['approve','reject','remove'].includes(action) || typeof id !== 'string' || !UUID.test(id)) bad();
        return await book.moderate(action,id) ? send(200, {action,id}) : missing();
      }
      if (!await book.submit(validate(input, store))) {
        return send(409, {error:'duplicate', message:'같은 후기가 이미 접수되었어요.'});
      }
      return send(201, {status:'pending'});
    } catch (e) {
      if (e instanceof Invalid) return send(e.status, {error:e.error, message:e.message});
      return send(503, {error:'unavailable', message:'잠시 후 다시 시도해 주세요.'});
    }
  }
};
