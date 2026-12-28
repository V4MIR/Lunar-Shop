const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const variants = [
  ['standard', 'Лунная лавка.html', 'prototype.html'],
  ['stocked', 'Лунная лавка — нулевой прогресс.html', 'prototype-stocked.html'],
  ['unlocked', 'Лунная лавка — всё открыто.html', 'prototype-unlocked.html'],
];
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const checkedOutHandoff = path.resolve(__dirname, '..');

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  });
  const files = {};
  const starts = {};
  let catalog;
  try {
    for (const [id, source, published] of variants) {
      const inputFile = path.join(root, process.argv[2] ? source : published);
      const fromRoot = await fs.readFile(inputFile, 'utf8');

      const normalized = value => value.replace(/\r\n/g,'\n');

      files[id] = {
        file: published,
        sha256Utf8WithLf: createHash('sha256').update(normalized(fromRoot)).digest('hex'),
      };

      const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => errors.push(request.url()));
      await page.goto(pathToFileURL(inputFile).href);
      await page.getByRole('button',{name:'Новая игра',exact:true}).click();
      await page.getByRole('button',{name:/^Слот 1/}).click();
      if (id === 'standard') await page.getByRole('button',{name:'Начать',exact:true}).click();
      await page.getByRole('button',{name:'Открыть ЗАКАЗЫ',exact:true}).click();
      starts[id] = await page.evaluate(() => {
        const ingredientIds = [...plants, ...shopItems, ...Object.values(grindRecipes)].map(item => item.id);
        return {
          saveNamespace: legacySaveKey,
          coins, completedOrders, legacyProgress,
          reputation: reputation(),
          availableProgress: orderProgress(),
          firstDeliveries: [...completedPotionOrders].sort(),
          bedStates: beds.map(bed => bed.state),
          ingredients: Object.fromEntries(ingredientIds.map(id => [id, ingredientCount(id)])),
          products: Object.fromEntries([...Object.keys(potionData), ...Object.keys(essenceRecipes)].map(id => [id, potionCount(id)])),
          upgradeLevels,
          gardenAutomation, brewAutoStart: brewAutomation, grindAutoStart: grindAutomation,
          mirrorStock, reputationBase, distillAutoStart:distillAutomation, afterFair:{...afterFair,completed:[...afterFair.completed],used:[...afterFair.used],practiced:[...afterFair.practiced]}, fairRoute: fairProject.route,
          fairDeliveries: fairProject.delivered,
          visibleOrderCount: orders.length,
          startingOrders: completedOrders < introOrderCount ? orders : null,
        };
      });

      const fromPage = await page.evaluate(() => {
        const crops = plants.map(plant => {
          const {id, name, orders, seconds, icon} = plant;
          return {
            id, name, requiredProgress: orders, growSeconds: seconds, description: ingredientDescriptions[id],
            inventorySprite: icon ?? ingredientIcon(id),
            sproutSprite: garden + 'Растения/' + (id === 'mintleaf' ? 'mintleaf_seedling.png' : 'seedling_' + id + '.png'),
            matureSprite: garden + 'Растения/mature_' + id + '.png',
          };
        });
        return {
          groups: potionGroups.map(([id,name]) => ({id,name})),
          crops,
          bedPrices,
          shopItems: shopItems.map(({id,name,price,orders,description}) => ({
            id,name,unitPrice:price,requiredProgress:orders,description,sprite:ingredientIcon(id),
          })),
          grinding: Object.entries(grindRecipes).map(([inputId, item]) => ({
            inputId,outputId:item.id,outputName:item.name,requiredProgress:item.orders,
            description:item.description ?? ingredientDescriptions[item.id],sprite:ingredientIcon(item.id),
          })),
          potions: Object.entries(potionData).map(([id, potion]) => ({
            id, name:potion.name, group:potion.group, description:potion.description,
            requiredProgress:potion.orders, baseBrewSeconds:brewSeconds[id], baseOrderReward:potionRewards[id],
            ingredients:recipeCosts[id],sprite:potion.asset ?? common + 'Предметы/Зелья/' + potion.icon,
          })),
          keyDeliveries: progressionGoals.map(goal => ({
            unblocksProgressAt:goal.orders,offerFromProgress:goal.offerAt,acceptedPotionIds:goal.recipes,
            title:goal.title,customer:goal.customer,instruction:goal.instruction,unlockTitle:goal.unlockTitle,
            bonusCoins:goal.bonus,
          })),
          upgrades: Object.entries(upgradeCatalog).map(([groupId, group]) => ({
            groupId,name:group.label,sprite:group.icon,...(group.lockedAt ? {requiredProgress:group.lockedAt} : {}),
            items: group.items.map(({id,name,icon,description,prices,effects,lockedAt}) => ({
              id,name,sprite:icon,description,pricesByLevel:prices,effectsByLevel:effects,...(lockedAt ? {requiredProgress:lockedAt} : {}),
            })),
          })),
          essences: {
            durationSeconds:distillDuration/1000,
            recipes:Object.entries(essenceRecipes).map(([id,item]) => ({
              id,name:item.name,description:item.description,inputPotionIds:item.inputs,sprite:item.asset,
            })),
          },
          fair: {routes:fairRoutes,bonusByDelivery:fairBonuses},
          afterFair: {events:afterFairEvents,perks:afterFairPerks,dockOrderBonus,nightRoutes},
          mirror:{sprite:mirrorFlower,seconds:mirrorCycleSeconds,harvestTarget:mirrorHarvestTarget,samples:[...mirrorSamples()]},
          orders: {introOrderCount,introPairSize,newPotionPoints,replaceCooldownSeconds:orderReplacementCooldown/1000,customersBySlot:orderCustomers,repeatedTeaOrder:{slotIndex:0,potionId:"tea",quantity:1,ingredients:{mintleaf:repeatTeaMintleaf},baseReward:potionRewards.tea,fromCompletedIntroOrders:introOrderCount}},
          saving: {offlineLimitSeconds:offlineLimit/1000,autoHarvestTarget},
          cropDraw: {plantFoot,seedlingBounds},
          itemDraw: {potionBounds:inventoryPotionBounds,ingredientBounds:inventoryIngredientBounds},
        };
      });
      assert.deepEqual(errors, [], source);
      if (catalog) assert.deepEqual(fromPage, catalog, 'All variants must agree on the catalogs');
      else catalog = fromPage;
      await context.close();
      console.log(source, 'loaded; data extracted');
    }
  } finally {
    await browser.close();
  }
  assert.ok(catalog.crops.length > 0);
  assert.ok(catalog.shopItems.length > 0);
  assert.ok(catalog.grinding.length > 0);
  assert.ok(catalog.potions.length > 21);
  assert.ok(catalog.essences.recipes.length > 2);
  assert.ok(catalog.upgrades.reduce((sum, group) => sum + group.items.length,0) > 16);
  assert.equal(starts.standard.visibleOrderCount, 2);
  assert.equal(starts.stocked.visibleOrderCount, 2);
  assert.equal(starts.unlocked.fairDeliveries, 2);
  for (const potion of catalog.potions) {
    assert.ok(potion.baseBrewSeconds && (potion.id === 'legacy' || potion.baseOrderReward) && potion.ingredients, potion.id);
    for (const ingredient of Object.keys(potion.ingredients)) assert.ok(ingredient in starts.unlocked.ingredients || ingredient in starts.unlocked.products, ingredient);
  }
  for (const [type, records] of Object.entries(catalog)) {
    if (!Array.isArray(records)) continue;
    for (const record of records) {
      if (record === null || typeof record !== 'object') continue;
      const sprites = [...Object.values(record).filter(value => typeof value === 'string' && value.endsWith('.png')),
                       ...(record.items?.map(item => item.sprite) ?? [])];
      for (const sprite of sprites) await fs.access(path.join(root, sprite));
    }
  }
  for (const essence of catalog.essences.recipes) {
    await fs.access(path.join(root, essence.sprite));
    for (const input of essence.inputPotionIds) assert.ok(catalog.potions.some(potion => potion.id === input), input);
  }
  const result = {sourceFiles:files, newGames:starts, ...catalog};
  await fs.writeFile(path.join(checkedOutHandoff, 'UNITY-DATA.json'), JSON.stringify(result,null,2)+'\n', 'utf8');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
