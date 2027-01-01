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
