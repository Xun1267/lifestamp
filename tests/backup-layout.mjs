// Run with PLAYWRIGHT_MODULE pointing to an installed Playwright module.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const base = process.env.TEST_URL || 'http://127.0.0.1:3000';
const key = 'reading-time-shelf-v2';
const output = '/tmp/bookshelf-sync-qa';
await mkdir(output, { recursive: true });
try {
  const source = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await source.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 230;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#d9c9ad'; ctx.fillRect(0, 0, 160, 230);
    ctx.fillStyle = '#302f28'; ctx.font = '24px serif'; ctx.fillText('阅读测试', 30, 80);
    const image = canvas.toDataURL('image/png');
    return {
      works: [{id:'w1', title:'测试书籍与完整阅读记录', originalTitle:'Test', author:'作者', category:'文学', tags:['推理','重读'], coverStyle:{background:'#d9c9ad',ink:'#302f28',accent:'#716b4b',mark:'书',ratio:.7}}],
      editions: [{id:'e1',workId:'w1',versionTitle:'第一版',translator:'译者',publisher:'出版机构',publicationYear:'2020',isbn:'9781234567890',language:'中文',pageCount:'360',coverImage:image}, {id:'e2',workId:'w1',versionTitle:'修订版'}],
      readingRecords: [{id:'r1',editionId:'e1',readingNumber:1,startedAt:'2024-07-01',finishedAt:'2024-08-15',datePrecision:'day'}, {id:'r2',editionId:'e2',readingNumber:2,finishedAt:'2025',datePrecision:'year'}],
      readingBlocks: [{id:'b1',readingRecordId:'r1',type:'text',content:'完整笔记\n第二行。',sortOrder:1},{id:'b2',readingRecordId:'r1',type:'image',imageUrl:image,caption:'图片说明',sortOrder:2}]
    };
  });
  await page.evaluate(({key,data}) => localStorage.setItem(key,JSON.stringify(data)), {key,data});
  await page.reload();
  await page.getByRole('button',{name:'更多',exact:true}).click();
  await page.getByRole('button',{name:'备份与迁移',exact:true}).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button',{name:'导出备份',exact:true}).click();
  const download = await downloadEvent;
  const text = await readFile(await download.path(),'utf8');
  const exported = JSON.parse(text);
  assert.equal(exported.version,1);
  assert.deepEqual(exported.library,data);
  console.log('Export: all metadata, multiple editions, rereads, notes and embedded images preserved');

  const destination = await browser.newContext({viewport:{width:390,height:844}});
  const target = await destination.newPage();
  target.on('pageerror',e=>errors.push(e.message));
  await target.goto(base+'/#/backup');
  const original = {...data, works:data.works.map(w=>({...w,title:'目的设备原有书籍'}))};
  await target.evaluate(({key,original})=>localStorage.setItem(key,JSON.stringify(original)),{key,original});
  await target.reload();
  const read = () => target.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const upload = async payload => {
    await target.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(typeof payload==='string'?payload:JSON.stringify(payload))});
  };
  await upload(text);
  await target.getByRole('button',{name:'确认覆盖并恢复'}).waitFor();
  assert.deepEqual(await read(),original);
  await target.getByRole('button',{name:'取消',exact:true}).click();
  assert.deepEqual(await read(),original);
  console.log('Preview/cancel: destination data unchanged');
  const invalid = [
    '{bad', { ...exported, version:999 },
    {...data,readingBlocks:undefined},
    {...data,works:[data.works[0],data.works[0]]},
    {...data,editions:[{...data.editions[0],workId:'missing'}]},
    {...data,editions:[{...data.editions[0],coverImage:'https://example.com/cover.jpg'},data.editions[1]]},
    {...data,editions:[{...data.editions[0],coverImage:'data:image/png;base64,broken'},data.editions[1]]},
    {...data,readingRecords:[{...data.readingRecords[0],finishedAt:'2024-02-31'}]},
  ];
  for (const value of invalid) {
    await upload(value);
    await target.getByRole('alert').waitFor();
    assert.deepEqual(await read(),original);
    assert.equal(await target.getByRole('button',{name:'确认覆盖并恢复'}).count(),0);
  }
  console.log('Invalid JSON, future version, missing fields, duplicate IDs, dangling reference, external/corrupt images, invalid date: safely rejected');
  await upload(text);
  await target.getByRole('button',{name:'确认覆盖并恢复'}).waitFor();
  await target.evaluate(()=>{ window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => {throw new DOMException('Full','QuotaExceededError');}; });
  await target.getByRole('button',{name:'确认覆盖并恢复'}).click();
  await target.getByRole('alert').waitFor();
  assert.deepEqual(await read(),original);
  await target.evaluate(()=>{Storage.prototype.setItem = window.__setItem;});
  console.log('Quota failure: no overwrite');
  await target.getByRole('button',{name:'确认覆盖并恢复'}).click();
  await target.getByText('恢复完成，书籍、图片和阅读信息已同步。').waitFor();
  assert.deepEqual(await read(),data);
  await target.getByRole('navigation',{name:'收藏切换'}).getByRole('button',{name:'书籍',exact:true}).click();
  await target.getByRole('button',{name:data.works[0].title,exact:true}).waitFor();
  await target.reload();
  assert.deepEqual(await read(),data);
  await destination.setOffline(true);
  await target.getByRole('button',{name:data.works[0].title,exact:true}).click();
  await target.locator('.note-image img').waitFor();
  assert.equal(await target.locator('img').evaluateAll(images=>images.every(img=>img.complete && img.naturalWidth>0)),true);
  await destination.setOffline(false);
  await target.goto(base+'/#/backup');
  await upload(data); // Original unversioned format remains supported.
  await target.getByRole('button',{name:'确认覆盖并恢复'}).click();
  assert.deepEqual(await read(),data);
  console.log('Cross-device restore + reload + offline cover/note rendering + legacy backup: passed');
  await target.screenshot({path:output+'/backup-mobile.png',fullPage:true});

  const many = {works:[],editions:[],readingRecords:[],readingBlocks:[]};
  for(let i=0;i<13;i++) {
    many.works.push({...data.works[0],id:'w'+i,title:i%2?'长书名用于检查横板是否挡住文字与多排均匀分布（全两册）':'短书名',coverStyle:{...data.works[0].coverStyle,ratio:i%2?.65:.8}});
    many.editions.push({...data.editions[0],id:'e'+i,workId:'w'+i,coverImage:i%3?undefined:data.editions[0].coverImage});
    many.readingRecords.push({id:'r'+i,editionId:'e'+i,readingNumber:1,finishedAt:'2026-08',datePrecision:'month'});
  }
  await page.evaluate(({key,many})=>localStorage.setItem(key,JSON.stringify(many)),{key,many});
  await page.goto(base+'/#/'); await page.reload();
  for(const width of [1440,1280,1200,1024,1000,768,600,390,320]) {
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForFunction(()=>document.querySelectorAll('.shelf-row')[0]?.querySelectorAll('.book-slot').length === (innerWidth<=600?2:innerWidth<=1000?3:innerWidth<=1200?4:5));
    const failures = await page.evaluate(()=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth)errors.push('horizontal overflow');
      for(const row of document.querySelectorAll('.shelf-row')) {
        const board=row.querySelector('.shelf-board').getBoundingClientRect();
        const slots=[...row.querySelectorAll('.book-slot')].map(e=>e.getBoundingClientRect());
        if(slots.some(s=>Math.abs(s.width-slots[0].width)>1))errors.push('uneven slots');
        for(const slot of row.querySelectorAll('.book-slot')) {
          const cover=slot.querySelector('.book-cover').getBoundingClientRect(),title=slot.querySelector('.book-title').getBoundingClientRect();
          if(Math.abs(cover.bottom-board.top)>1)errors.push('cover not resting on shelf');
          if(title.top-board.bottom<15)errors.push('title touches shelf');
          if(Math.abs(title.x+title.width/2-cover.x-cover.width/2)>1)errors.push('off-center title');
        }
      }
      return errors;
    });
    assert.deepEqual(failures,[],String(width));
    if([1440,390].includes(width))await page.screenshot({path:output+`/shelf-${width}.png`,fullPage:true});
  }
  // One-book state keeps the same column width and stable shelf baseline.
  await page.evaluate(({key,many})=>{many.works=many.works.slice(0,1);many.editions=many.editions.slice(0,1);many.readingRecords=many.readingRecords.slice(0,1);localStorage.setItem(key,JSON.stringify(many));},{key,many});
  await page.reload();
  assert.equal(await page.locator('.shelf-board').count(),1);
  assert.equal(await page.locator('.book-slot').count(),1);
  assert.deepEqual(errors,[]);
  console.log('9 widths, 13 books, uneven last row, single book, varied cover ratios and long titles: passed');
  console.log('Screenshots: '+output);
} finally { await browser.close(); }
