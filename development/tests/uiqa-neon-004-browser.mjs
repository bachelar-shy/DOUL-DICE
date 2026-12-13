import assert from 'node:assert/strict';
import {chromium,expect} from 'playwright/test';
import {cssNames,markup,mount,projectedTasks,setup,today,web} from './uiqa-neon-004-fixture.mjs';

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const rows=await projectedTasks(today);
 for(const [width,height] of [[1366,768],[1536,864],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height}});
  try{
   await page.route('**/*',route=>route.abort());
   await page.setContent(markup);
   for(const name of cssNames)await page.addStyleTag({content:web(name)});
   await page.addScriptTag({content:setup});
   for(const name of ['i18n.js','tasks-ui.js','tasks-management-ui.js'])await page.addScriptTag({content:web(name)});
   await page.addScriptTag({content:'window.mountTasks='+mount});
   await page.evaluate(data=>window.mountTasks(data),rows);
   const view=page.locator('.task-view-switch button');
   const list=page.locator('#tasks-list');
   const pager=page.locator('#tasks-pager');
   const detail=page.locator('#tasks-detail');
   const kind=page.locator('select[name=task-kind-filter]');
   const row=id=>list.locator('[data-task-id="'+id+'"]');
   await view.nth(1).click();
   await expect(list.locator('[data-status=overdue] [data-task-id=yesterday]')).toBeVisible();
   await expect(list.locator('[data-status=active] [data-task-id=tomorrow]')).toBeVisible();
   await expect(row('summary')).not.toHaveAttribute('draggable','true');
   if(width===1920){
    await row('yesterday').dragTo(list.locator('[data-status=hold] h3'));
    assert.deepEqual(await page.evaluate(()=>window.fixtureMoves),[{id:'yesterday',action:'hold'}]);
   }
   await row('last').focus();
   await list.evaluate(el=>{el.scrollLeft=el.scrollWidth-el.clientWidth});
   const scrollLeft=await list.evaluate(el=>el.scrollLeft);
   if(width===1366)assert.ok(scrollLeft>0,'narrow desktop scrolls the board');
   await page.keyboard.press('Enter');
   await expect(row('last')).toBeFocused();
   await expect(row('last')).toHaveAttribute('aria-pressed','true');
   await expect(detail.locator('h2')).toHaveText('Last fixture task');
   assert.equal(await list.evaluate(el=>el.scrollLeft),scrollLeft);
   const boardGeometry=await list.evaluate(el=>({
    columns:Array.from(el.children,column=>column.getBoundingClientRect().width),
    boardBottom:el.getBoundingClientRect().bottom,
    paneBottom:el.parentElement.getBoundingClientRect().bottom,
    detailTop:document.getElementById('tasks-detail').getBoundingClientRect().top,
    contentFits:el.closest('#tasks-content').scrollWidth===el.closest('#tasks-content').clientWidth
   }));
   assert.equal(boardGeometry.columns.length,4);
   assert.ok(boardGeometry.columns.every(size=>size>=219.5),JSON.stringify(boardGeometry));
   assert.ok(boardGeometry.contentFits&&boardGeometry.boardBottom<=boardGeometry.paneBottom&&boardGeometry.paneBottom<=boardGeometry.detailTop+1);
   await view.nth(0).click();
   await expect(view.nth(0)).toBeFocused();
   await expect(row('last')).toHaveAttribute('aria-pressed','true');
   const selected=await row('last').boundingBox();
   const scroller=await list.boundingBox();
   const footer=await pager.boundingBox();
   assert.ok(selected.y>=scroller.y-1&&selected.y+selected.height<=Math.min(scroller.y+scroller.height,footer.y)+1,
    JSON.stringify({selected,scroller,footer}));
   for(const language of ['en','ko','vi']){
    await page.evaluate(locale=>{setUiPreference('language',locale);renderTaskView()},language);
    const space=await kind.evaluate(el=>{
     const style=getComputedStyle(el);
     const canvas=document.createElement('canvas').getContext('2d');
     canvas.font=style.fontSize+' '+style.fontFamily;
     const textWidth=Math.max(...[...el.options].map(option=>canvas.measureText(option.textContent).width));
     return {textWidth,available:el.clientWidth-parseFloat(style.paddingInlineStart)-parseFloat(style.paddingInlineEnd)};
    });
    assert.ok(space.available+1>=space.textWidth,JSON.stringify({width,language,...space}));
   }
   await page.evaluate(()=>{setUiPreference('language','en');renderTaskView()});
   await kind.selectOption('followup');
   await expect(list.locator('.task-row')).toHaveCount(1);
   await expect(row('last')).toBeVisible();
   await pager.getByRole('button',{name:'Next page'}).click();
   await expect(pager).toContainText('2 / 2');
   await expect(list.locator('.task-row')).toHaveCount(0);
   console.log('PASS '+width+'x'+height+' board columns, native controls, keyboard selection and list paging');
  }finally{await page.close()}
 }
}finally{await browser.close()}
