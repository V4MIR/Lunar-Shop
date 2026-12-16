'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const handoffDir = path.resolve(__dirname, '..');
const file = pathToFileURL(path.join(handoffDir, 'prototype.html')).href;
const load = name => JSON.parse(fs.readFileSync(path.join(__dirname, name + '.json'), 'utf8'));
const errors = [];
async function run(browser, snapshot, delta, test) {
  const page = await browser.newPage({offline: true, viewport: {width: 1280, height: 720}});
  page.setDefaultTimeout(4500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => errors.push(r.url()));
  try {
    await page.clock.setFixedTime(new Date(snapshot.savedAt + delta));
    await page.addInitScript(s => {
      localStorage.setItem('lunar-shop:standard:v1:slot:1', JSON.stringify(s));
    }, snapshot);
    await page.goto(file);
    const click = name => page.getByRole('button', {name, exact: typeof name === 'string'}).first().click();
    await click('Продолжить');
    const result = await test(page, click);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await page.close();
  }
}

async function main() {
  const { sourceFiles } = JSON.parse(fs.readFileSync(path.join(handoffDir, 'UNITY-DATA.json'), 'utf8'));
  const prototypes = Object.values(sourceFiles);
  assert.deepEqual(
    prototypes.map(entry => entry.file).sort(),
    ['prototype-stocked.html', 'prototype-unlocked.html', 'prototype.html'],
    'В UNITY-DATA.json должны быть контрольные суммы всех трёх прототипов'
  );
  for (const { file: filename, sha256Utf8WithLf } of prototypes) {
    const html = fs.readFileSync(path.join(handoffDir, filename), 'utf8').replace(/\r\n/g, '\n');
    const actual = createHash('sha256').update(html, 'utf8').digest('hex');
    assert.equal(actual, sha256Utf8WithLf, `SHA-256 не совпадает для ${filename}`);
  }
  console.log('SHA-256 OK — три HTML соответствуют UNITY-DATA.json');

  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || undefined});
  try {
    const key = load('01-key');
    const checkKey = async (before,after) => run(browser, key, 0, async (p, click) => {
      await click('Открыть ЗАКАЗЫ');
      const state = () => p.evaluate(() => [reputation(),orderProgress(),coins,potionCount('wind'),completedOrders]);
      assert.deepEqual(await state(), [...before,100,1,5]);
      await click(/Ветреный эликсир × 1 · Можно сдать/);
      const oldOrder = await p.evaluateHandle(() => orders[1]);
      await click('Выполнить');
      assert.deepEqual(await state(), [...after,161,0,6]);
      assert.equal(await p.evaluate(entry => fulfillOrder(1,entry), oldOrder), false);
      assert.deepEqual(await state(), [...after,161,0,6]);
      await click('Назад');
      await click('Открыть ЛАБОРАТОРИЯ');
      await click('Ступка');
      assert.equal(await p.evaluate(() => labMode), 'mortar');
      const prices = await p.evaluate(() => {
        const feather = shopItems.find(x => x.id === 'wind_feather');
        const basePrice = ingredientCost(feather,3);
        upgradeLevels.bulk = 1;
        return [basePrice, ingredientCost(feather,2), ingredientCost(feather,3)];
      });
      assert.deepEqual(prices,[12,8,11]);
    });
    await checkKey([11,11],[14,14]);
    key.legacyProgress = 14;
    await checkKey([14,11],[14,14]);
    console.log('01 OK — репутация, ограничение, разовая сдача, опт');

    for (const warm of [true,false]) {
      const fair = load('02-fair');
      const route = warm ? 'warm' : 'caravan';
      const check = async (p, click) => {
        await click('Открыть ЗАКАЗЫ');
        await click('Лунная ярмарка');
        await click(warm ? 'Выбрать маршрут «Тёплый прилавок»' : 'Выбрать маршрут «Защита для ночного каравана»');
        const order = /Торговец Савва · Смешанный × 2 · Можно сдать/;
        await click(order);
        const state = () => p.evaluate(() => [fairProject.route, fairProject.delivered, coins,
          potionCount(fairProject.route === 'warm' ? 'winter_warmth' : 'stone_skin'), potionCount('healing_draught')]);
        await click('Выполнить');
        assert.deepEqual(await state(), [route,1,warm ? 226 : 269,1,1]);
        await click('Выполнить');
        assert.deepEqual(await state(), [route,2,warm ? 487 : 553,0,0]);
        await click('После ярмарки');
        await click(warm ? 'Выбрать событие «Огни на переправе»' : 'Выбрать событие «Сад после заморозка»');
        await click(warm ? order : /Садовница Лея · Смешанный × 2 · Можно сдать/);
        await click('Выполнить');
        assert.deepEqual(await p.evaluate(() => [coins,afterFair.route,afterFair.done,potionCount('lunar_essence'),potionCount('solar_essence')]),
          warm ? [657,'crossing',true,0,1] : [703,'orchard',true,1,0]);
        await click('После ярмарки');
        if (warm) {
          const options = p.getByRole('button',{name:/^Взять заказ:/});
          assert.equal(await options.count(),2);
          await options.first().click();
          assert.equal(await p.evaluate(() => orders[1].goal),'dock');
          const extra = await p.evaluate(() => potionRewards[orders[1].id] + 90);
          await click('Выполнить');
          assert.deepEqual(await p.evaluate(() => [coins,afterFair.practiced.has('crossing')]),[657+extra,true]);
        } else {
          await click('К грядкам');
          await click('Двойной урожай');
          await click('Грядка 1');
          assert.deepEqual(await p.evaluate(() => afterFair.boost),{bed:0,remaining:2});
          await p.locator('#garden-bed-action-0').click();
          await click(/^Мятнолист · 20 сек/);
          for (const [i,total] of [6,12,15].entries()) {
            await p.clock.setFixedTime(new Date(fair.savedAt+20000*(i+1)));
            await click(i < 2 ? 'Собрать и посадить снова: Мятнолист' : 'Собрать Мятнолист');
            assert.deepEqual(await p.evaluate(() => [stock,afterFair.boost?.remaining ?? 0]),[total,i===0 ? 1 : 0]);
          }
          assert.equal(await p.evaluate(() => afterFair.practiced.has('orchard')),true);
        }
      };
      await run(browser, fair, 0, check);
      console.log('02 OK — ' + route + ', обе поставки, событие и награда');
    }
    const cube = load('03-cube');
    for (const auto of [false,true]) {
      if (auto) cube.upgradeLevels.distill_collect = 1;
      await run(browser, cube, 0, async (p, click) => {
        await click('Открыть ЛАБОРАТОРИЯ');
        await click('Перегонный куб');
        await click('Перегнать');
        const state = () => p.evaluate(() => [potionCount('night'),potionCount('dream'),distillBatch?.id ?? null,distillReady,potionCount('lunar_essence')]);
        const active = [0,0,'lunar_essence',null,0];
        const done = [0,0,null,null,1];
        assert.deepEqual(await state(), active);
        await p.clock.setFixedTime(new Date(cube.savedAt+24999));
        assert.deepEqual(await state(), active);
        await p.clock.setFixedTime(new Date(cube.savedAt+25000));
        await p.waitForFunction(() => !distillBatch);
        if (!auto) {
          assert.deepEqual(await state(),[0,0,null,'lunar_essence',0]);
          await click('Собрать эссенцию');
        }
        assert.deepEqual(await state(),done);
      });
      console.log('03 OK — куб, ' + (auto ? 'автосбор' : 'ручной сбор'));
    }

    const offline = load('04-offline');
    const stateOffline = p => p.evaluate(() => [stock,tea,finishedBrews.reduce((n,x)=>n+x.quantity,0),brewQueue.length,
      ...beds.slice(0,2).map(b=>b.end-Date.now())]);
    const after = [2160,0,2,0,20000,5000];
    const saved = await run(browser,offline,10800000, async p => {
      assert.deepEqual(await stateOffline(p),after);
      return p.evaluate(() => JSON.parse(localStorage.getItem('lunar-shop:standard:v1:slot:1')));
    });
    await run(browser,saved,0,async p => assert.deepEqual(await stateOffline(p),after));
    console.log('04 OK — лимит 2 часа, запас, очередь, остатки таймеров, повторный вход');
  } finally {
    await browser.close();
  }
}
main().catch(e => {console.error(e);process.exitCode=1;});
