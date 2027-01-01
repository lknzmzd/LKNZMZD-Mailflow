import {test,expect} from '@playwright/test';
const record={id:'record1',revision:1,type:'Email',title:'Cloud item',contact:'',category:'',notes:'Original',due:'',priority:'Normal',status:'Open'};
async function boot(page){
 await page.route('**/api/workspace**',async route=>{
  const url=new URL(route.request().url());
  if(route.request().method()==='POST')return route.fulfill({status:200,json:{ok:true}});
  return route.fulfill({status:200,json:url.searchParams.has('workspace')?{records:[record],nextCursor:null}:{workspaces:[{id:'workspace1',name:'Testing',role:'owner'}]}});
 });
 await page.goto('/cloud.html');
 await expect(page.getByText('Cloud item')).toBeVisible();
}
test('draft recovery defaults off and does not persist edits',async({page})=>{
 await boot(page);
 await page.getByText('Edit',{exact:true}).click();
 await page.locator('#form [name="notes"]').fill('Sensitive note');
 await expect(page.evaluate(()=>sessionStorage.getItem('mailflow-cloud-unsaved-v1'))).resolves.toBeNull();
 await page.locator('#cancel').click();
});
test('opt-in saves and reload recovers an unsaved draft',async({page})=>{
 await boot(page);
 await page.locator('#draft-recovery').check();
 await page.getByText('Edit',{exact:true}).click();
 await page.locator('#form [name="notes"]').fill('Recover this text');
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('mailflow-cloud-unsaved-v1'))).toContain('Recover this text');
 await page.reload();
 await expect(page.locator('#recover')).toBeVisible();
 await expect(page.locator('#draft-recovery')).not.toBeChecked();
 await page.locator('#recover').click();
 await expect(page.locator('#form [name="notes"]')).toHaveValue('Recover this text');
});
test('declining replacement preserves the saved draft',async({page})=>{
 await boot(page);
 await page.locator('#draft-recovery').check();
 await page.getByText('Edit',{exact:true}).click();
 await page.locator('#form [name="notes"]').fill('Keep this');
 await page.reload();
 await page.once('dialog',dialog=>dialog.dismiss());
 await page.locator('#new').click();
 await expect(page.locator('#editor')).not.toBeVisible();
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('mailflow-cloud-unsaved-v1'))).toContain('Keep this');
});
test('disabling recovery asks before deleting stored draft',async({page})=>{
 await boot(page);
 await page.locator('#draft-recovery').check();
 await page.getByText('Edit',{exact:true}).click();
 await page.locator('#form [name="notes"]').fill('Preserve');
 await page.once('dialog',dialog=>dialog.dismiss());
 await page.locator('#draft-recovery').uncheck();
 await expect(page.locator('#draft-recovery')).toBeChecked();
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('mailflow-cloud-unsaved-v1'))).toContain('Preserve');
});

test('stale edit opens conflict comparison without silently overwriting',async({page})=>{
 let saves=0;
 await page.route('**/api/workspace**',async route=>{
  const url=new URL(route.request().url());
  if(route.request().method()==='POST'){saves++;return route.fulfill({status:409,json:{error:'Revision conflict'}})}
  return route.fulfill({status:200,json:url.searchParams.has('workspace')?{records:[{...record,revision:saves?2:1,notes:saves?'Remote edit':'Original'}],nextCursor:null}:{workspaces:[{id:'workspace1',name:'Testing',role:'owner'}]}});
 });
 await page.goto('/cloud.html');
 await expect(page.getByText('Cloud item')).toBeVisible();
 await page.getByText('Edit',{exact:true}).click();
 await page.locator('#form [name="notes"]').fill('My unsaved edit');
 await page.locator('#save').click();
 await expect(page.locator('#conflict')).toBeVisible();
 await expect(page.locator('#conflict-draft')).toContainText('My unsaved edit');
 await expect(page.locator('#conflict-latest')).toContainText('Remote edit');
 await expect(page.locator('#conflict-overwrite')).toBeEnabled();
 expect(saves).toBe(1);
});
test('interrupted local import stops and preserves local records',async({page})=>{
 let writes=0;
 await page.route('**/api/workspace**',async route=>{
  const url=new URL(route.request().url());
  if(route.request().method()==='POST'){writes++;return route.fulfill({status:writes===1?200:503,json:writes===1?{ok:true}:{error:'Simulated network interruption'}})}
  return route.fulfill({status:200,json:url.searchParams.has('workspace')?{records:[],nextCursor:null}:{workspaces:[{id:'workspace1',name:'Testing',role:'owner'}]}});
 });
 await page.goto('/cloud.html');
 await expect(page.locator('#new')).toBeEnabled();
 await page.evaluate(()=>{
  const base={type:'Email',contact:'',category:'',notes:'Keep local',due:'',priority:'Normal',status:'Open'};
  localStorage.setItem('mailflow-v1',JSON.stringify([{...base,id:'one',title:'First'},{...base,id:'two',title:'Second'}]));
 });
 await page.locator('#migrate').click();
 await expect(page.locator('#migration')).toBeVisible();
 await page.locator('#migration-consent').check();
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('#migration-start').click();
 await expect(page.locator('#migration-status')).toContainText('1 confirmed uploads');
 await expect(page.locator('#migration-status')).toContainText('Stopped');
 expect(writes).toBe(2);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('mailflow-v1')).length)).toBe(2);
});
