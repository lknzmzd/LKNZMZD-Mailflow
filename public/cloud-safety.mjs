export const FIELDS=['type','title','contact','category','notes','due','priority','status'];
export const DRAFT_TTL_MS=24*60*60*1000;
const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value);
export function validateDraft(value,now=Date.now()){
 if(!value||value.version!==1||!value.target||!value.record)return null;
 if(!Number.isFinite(value.savedAt)||value.savedAt>now+60000||now-value.savedAt>DRAFT_TTL_MS)return null;
 const t=value.target,r=value.record;
 if(!validId(t.workspace)||!validId(t.id)||!Number.isSafeInteger(t.revision)||t.revision<0)return null;
 if(!['Email','Template','Follow-up','Attachment'].includes(r.type)||!['Low','Normal','High'].includes(r.priority)||!['Open','Waiting','Done'].includes(r.status))return null;
 for(const [key,max] of Object.entries({title:200,contact:300,category:100,notes:30000,due:10})){if(typeof r[key]!=='string'||r[key].length>max)return null}
 if(!r.title.trim()||r.due&&!/^\d{4}-\d{2}-\d{2}$/.test(r.due))return null;
 return {version:1,savedAt:value.savedAt,target:{workspace:t.workspace,id:t.id,revision:t.revision},record:Object.fromEntries(FIELDS.map(k=>[k,r[k]]))};
}
export function compareRevisions(target,latest){
 if(!latest)return 'missing';
 if(target.id!==latest.id)return 'wrong-record';
 if(!Number.isSafeInteger(latest.revision)||latest.revision<1)return 'invalid';
 return latest.revision>target.revision?'changed':latest.revision===target.revision?'same':'older';
}
