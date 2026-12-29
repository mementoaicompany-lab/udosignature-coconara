import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const dir = join(homedir(), '.config', 'udosignature');
const file = join(dir, 'coco-reviews.token');
const args = process.argv.slice(2);
const store = args[0] === '--store' ? args.splice(0, 2)[1] : 'coconara';
const [action, arg] = args;
if (action === 'init' && process.argv.length === 3) {
  mkdirSync(dir, {recursive:true, mode:0o700});
  writeFileSync(file, randomBytes(32).toString('hex'), {flag:'wx', mode:0o600});
  console.log('관리용 키 파일을 만들었어요.', file);
  process.exit(0);
}
if (!['coconara','dalkom'].includes(store) || args.length > 2 ||
    !['list','approve','reject','remove'].includes(action) ||
    (action !== 'list' && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(arg))) {
  console.error('node moderate.mjs [--store coconara|dalkom] list [cursor] | approve UUID | reject UUID | remove UUID');
  process.exit(1);
}
const token = readFileSync(file, 'utf8').trim();
const endpoint = store === 'dalkom' ? '/dalkom/moderation' : '/moderation';
const url = new URL(endpoint, 'https://feedback.udosignature.com');
if (action === 'list' && arg) url.searchParams.set('cursor', arg);
const result = await fetch(url, {
  method:action === 'list' ? 'GET' : 'POST',
  redirect:'error',
  headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
  body:action === 'list' ? undefined : JSON.stringify({action,id:arg}),
  signal:AbortSignal.timeout(15000)
});
if (!result.ok) {
  console.error('작업에 실패했어요. 관리용 키와 후기 상태를 확인해 주세요.', result.status);
  process.exit(1);
}
console.log(JSON.stringify(await result.json(), null, 2));
