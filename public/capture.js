'use strict';
window.captureMail=function(container,mail){
 const box=document.createElement('div');box.className='actions';
 for(const type of ['Email','Follow-up','Template']){
 const button=document.createElement('button');button.textContent='Save as '+type;
 button.onclick=()=>{
 if(!confirm('Save this message to unencrypted local Mailflow storage on this device?'))return;
 try{
 const key='mailflow-v1',raw=localStorage.getItem(key),rows=JSON.parse(raw||'[]');
 const valid=r=>r&&typeof r.id==='string'&&['Email','Template','Follow-up','Attachment'].includes(r.type)&&['title','contact','category','notes','due','priority','status'].every(k=>typeof r[k]==='string')&&r.title.trim()&&['Open','Waiting','Done'].includes(r.status)&&['Normal','High','Low'].includes(r.priority);
 if(!Array.isArray(rows)||!rows.every(valid)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Existing workspace is invalid. Restore a backup first.');
 const d=new Date();d.setDate(d.getDate()+3);const due=type==='Follow-up'?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';
 const record={id:crypto.randomUUID(),type,title:((type==='Follow-up'?'Follow up: ':'')+(mail.subject||'(No subject)')).slice(0,200),contact:String(mail.from||'').slice(0,300),category:mail.provider,notes:String(mail.body||'').slice(0,30000),due,priority:'Normal',status:'Open'};
 if(rows.some(r=>r.type===type&&r.title===record.title&&r.contact===record.contact&&r.notes===record.notes&&r.category===record.category)){alert('An identical record already exists.');return}
 localStorage.setItem(key,JSON.stringify([record,...rows]));button.textContent='Saved locally';
 }catch(e){alert(e.message||'Unable to save record')}
 };box.append(button)}
 const ai=document.createElement('button');ai.textContent='Process with AI';ai.onclick=()=>{if(!confirm('Open the AI assistant with this message? Text will stay in this tab until you explicitly submit it.'))return;try{sessionStorage.setItem('mailflow-ai-input',String(mail.body||'').slice(0,12000));location.href='assistant.html'}catch{alert('Unable to transfer message')}};box.append(ai);container.append(box);
};
