const {Miniflare,convertV4MiniflareOptions} = require('miniflare');
const assert = require('node:assert/strict');
const config = require('./wrangler.json');
const token = require('node:crypto').randomBytes(24).toString('hex');
const origin = 'https://coconara.udosignature.com';
const cafe = 'https://dalkom-aje.udosignature.com';
const good = {rating:4,nickname:'예시',vehicle:'pami',body:'로컬 동작 확인용 후기입니다.',website:''};
const authorization = 'Bearer ' + token;

async function test() {
  const options = {
    scriptPath:require.resolve('./worker.mjs'), modules:true, compatibilityDate:config.compatibility_date,
    durableObjects:{BOOK:{className:'ReviewBook', useSQLite:true}},
    bindings:{REVIEW_MODERATION_TOKEN:token},
    ratelimits:Object.fromEntries(config.ratelimits.map(({name,...value})=>[name,value])),
    cf:false,
  };
  const runtime = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options);
  try {
    let count=0;
    async function check(status, path='/reviews', method='GET', data, extra={origin}, ip='192.0.2.'+(++count)) {
      const headers={'CF-Connecting-IP':ip,'Content-Type':'application/json',...extra};
      const r=await runtime.dispatchFetch('https://feedback.udosignature.com'+path,{
        method, headers, body: typeof data === 'string' ? data : JSON.stringify(data)
      });
      const text=await r.text();
      assert.equal(r.status,status,[method,path,text].join(' '));
      const site = {'/reviews':origin, '/dalkom/reviews':cafe}[path.split('?')[0]];
      assert.equal(r.headers.get('access-control-allow-origin'),site && extra.origin === site ? site : null);
      assert.equal(r.headers.get('cache-control'),'no-store');
      return text && JSON.parse(text);
    }
    const post=(status,data=good,...args)=>check(status,'/reviews','POST',data,...args);
    const queue=async()=> (await check(200,'/moderation','GET',undefined,{authorization})).items;
    const decide=(id,action,status=200)=>check(status,'/moderation','POST',{id,action},{authorization});
    const empty={items:[], nextCursor:null, total:0, average:null};
    assert.deepEqual(await check(200),empty);
    assert.deepEqual(await check(200,'/reviews','GET',undefined,{}),empty);
    await check(204,'/reviews','OPTIONS');
    await check(403,'/reviews','OPTIONS',undefined,{origin:'https://coconara.udosignature.com.bad.test'});
    await check(400,'/reviews?cursor=oops');
    await check(403,'/moderation');
    await check(403,'/moderation','GET',undefined,{authorization,origin});
    await check(403,'/moderation','GET',undefined,{authorization:authorization.slice(0,-1)+'?'});
    await check(405,'/reviews','DELETE');
    await post(403,good,{});
    await post(403,good,{origin:'http://localhost:8932'});
    await post(415,good,{origin,'Content-Type':'text/plain'});
    await post(413,'x'.repeat(8193));
    await post(400,'{');
    for (const attrs of [{body:'짧아요'},{nickname:'x'.repeat(17)},{rating:0},{rating:'5'},{vehicle:'unknown'},
      {website:'bot'},{body:'<img onerror=alert(1)>'},{status:'approved'},{body:'휴대전화 010-1234-5678'},{body:'test@example.org'},{body:'https://example.org'},
      {body:'a'.repeat(1001)},{nickname:'\u0000고객'},{body:'로컬 테스트 \ud800 텍스트입니다.'}]) await post(400,{...good,...attrs});
    assert.deepEqual(await queue(),[]);
    assert.deepEqual(await post(201),{status:'pending'});
    await post(409);
    assert.deepEqual(await check(200),empty);
    const [{id}] = await queue();
    await decide(id,'approve');
    await decide(id,'approve',404);
    await decide(id,'reject',404);
    const page=await check(200);
    assert.equal(page.items[0].id,id);
    assert.equal(page.items[0].source,'direct');
    assert.equal(page.items[0].status,undefined);
    assert.equal(page.total,1);
    assert.equal(page.average,4);
    for (let i=0;i<7;i++) await post(201,{...good,body:good.body+i,rating:2});
    const pending=await queue();
    await decide(pending.shift().id,'reject');
    for (const {id} of pending) await decide(id,'approve');
    assert.deepEqual(await queue(),[]);
    const first=await check(200);
    const second=await check(200,'/reviews?cursor='+first.nextCursor);
    assert.equal(first.total,7);
    assert.equal(first.average,2.3);
    assert.equal(first.items.length,6);
    assert.equal(second.items[0].id,id);
    assert.equal(second.nextCursor,null);
    await decide(id,'remove');
    assert.equal((await check(200)).total,6);
    for (let i=0; i<5; i++) await post(400,{...good,rating:9},{origin},'192.0.2.250');
    await post(429,good,{origin},'192.0.2.250');

    const dessert = {rating:5,nickname:good.nickname,menu:'peanut',body:good.body,website:''};
    const getDesserts = (cursor='') => check(200,'/dalkom/reviews'+cursor,'GET',undefined,{origin:cafe});
    const addDessert = (status, data=dessert, ip) => check(status,'/dalkom/reviews','POST',data,{origin:cafe},ip);
    const cafeQueue = async () => (await check(200,'/dalkom/moderation','GET',undefined,{authorization})).items;
    const moderate = (id,action,status=200) => check(status,'/dalkom/moderation','POST',{action,id},{authorization});
    const untouched = await check(200);
    assert.deepEqual(await getDesserts(),empty);
    assert.deepEqual(await check(200,'/dalkom/reviews','GET',undefined,{}),empty);
    await check(204,'/dalkom/reviews','OPTIONS',undefined,{origin:cafe});
    await check(403,'/dalkom/reviews','OPTIONS',undefined,{origin:cafe+'.example.org'});
    await check(403,'/dalkom/reviews','GET');
    await check(403,'/reviews','GET',undefined,{origin:cafe});
    await check(403,'/dalkom/reviews','POST',dessert);
    await check(403,'/dalkom/reviews','POST',dessert,{});
    await check(403,'/dalkom/reviews','POST',dessert,{origin:'http://localhost:8932'});
    await post(403,good,{origin:cafe});
    await check(403,'/dalkom/moderation','GET',undefined,{});
    await check(403,'/dalkom/moderation','GET',undefined,{authorization:'Bearer wrong'});
    await check(403,'/dalkom/moderation','GET',undefined,{authorization,origin:cafe});
    await check(404,'/dalkom/reviews/','GET',undefined,{origin:cafe});
    await check(404,'/other/reviews');
    await check(400,'/dalkom/reviews?cursor=oops','GET',undefined,{origin:cafe});
    await post(400,{...good,menu:'peanut'});
    for (const props of [{menu:'pami'},{menu:undefined},{menu:null},{menu:['latte']},{vehicle:'pami'},
        {website:'bot'},{source:'direct'},{status:'approved'},{nickname:''},{nickname:'강아지\n별명'},
        {rating:0},{rating:'5'},{body:'짧아요'},{body:'연락주세요 010-1234-5678'}]) {
      await addDessert(400,{...dessert,...props});
    }
    assert.deepEqual(await cafeQueue(),[]);
    // The same IP hit Coco's write limit. Dalkom has an independent counter.
    assert.deepEqual(await addDessert(201,dessert,'192.0.2.250'),{status:'pending'});
    await addDessert(409);
    assert.deepEqual(await getDesserts(),empty);
    assert.deepEqual(await queue(),[]);
    const [item] = await cafeQueue();
    assert.equal(item.menu,'peanut');
    assert.equal(item.vehicle,undefined);
    await decide(item.id,'approve',404);
    await moderate(untouched.items[0].id,'remove',404);
    await moderate(item.id,'approve');
    await moderate(item.id,'approve',404);
    const approved = await getDesserts();
    assert.deepEqual(approved.items,[item]);
    assert.equal(approved.total,1);
    assert.equal(approved.average,5);
    for (const [i,menu] of ['hallabong','latte','other','peanut','hallabong','latte','other'].entries()) {
      await addDessert(201,{...dessert,menu,body:good.body+i,rating:3});
    }
    const pendingDesserts = await cafeQueue();
    assert.equal(pendingDesserts.length,7);
    await moderate(pendingDesserts.shift().id,'reject');
    for (const row of pendingDesserts) await moderate(row.id,'approve');
    const desserts = await getDesserts();
    assert.equal(desserts.total,7);
    assert.equal(desserts.average,3.3);
    assert.equal(desserts.items.length,6);
    assert.deepEqual((await getDesserts('?cursor='+desserts.nextCursor)).items,[item]);
    await moderate(item.id,'remove');
    assert.equal((await getDesserts()).total,6);
    assert.deepEqual(await check(200),untouched);
    assert.deepEqual(await cafeQueue(),[]);
    assert.deepEqual(await queue(),[]);
    console.log('OK: isolated stores, CORS, input checks, private queues, approval/rejection/removal, pagination, aggregates, throttling');
  } finally {await runtime.dispose()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
