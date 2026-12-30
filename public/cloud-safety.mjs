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

export function recordFingerprint(record){
 if(!record||typeof record!=='object')return null;
 return JSON.stringify([record.id,...FIELDS.map(key=>record[key])]);
}
export function unchangedCandidates(reviewed,current){
 if(!Array.isArray(reviewed)||!Array.isArray(current))return false;
 const byId=new Map(current.map(r=>[r.id,r]));
 return reviewed.every(r=>byId.has(r.id)&&recordFingerprint(r)===recordFingerprint(byId.get(r.id)));
}
export function sameCloudListing(before,after){
 if(!Array.isArray(before)||!Array.isArray(after)||before.length!==after.length)return false;
 const map=new Map(before.map(r=>[r.id,r.revision]));
 return map.size===before.length&&after.every(r=>map.has(r.id)&&map.get(r.id)===r.revision);
}

export function planImportRetry({reviewWorkspace,currentWorkspace,reviewed,local,cloud}){
 if(typeof reviewWorkspace!=='string'||reviewWorkspace!==currentWorkspace)return {ok:false,reason:'workspace'};
 if(!Array.isArray(reviewed)||!Array.isArray(local)||!Array.isArray(cloud))return {ok:false,reason:'invalid'};
 if(!unchangedCandidates(reviewed,local))return {ok:false,reason:'local-changed'};
 const ids=new Set(),duplicates=new Set();
 for(const r of cloud){if(!r||typeof r.id!=='string')return {ok:false,reason:'invalid'};if(ids.has(r.id))duplicates.add(r.id);ids.add(r.id)}
 if(duplicates.size)return {ok:false,reason:'duplicate-cloud-ids'};
 const pending=reviewed.filter(r=>!ids.has(r.id));
 return {ok:true,pending,alreadyPresent:reviewed.length-pending.length};
}

export async function collectCloudPages(workspace,fetchPage,{maxPages=100,pageSize=100}={}){
 if(!validId(workspace))throw Error('Invalid workspace ID');
 const records=[],seen=new Set(),cursors=new Set();let cursor='';
 for(let page=1;page<=maxPages;page++){
  const result=await fetchPage(workspace,cursor);
  if(!result||!Array.isArray(result.records)||result.records.length>pageSize)throw Error('Invalid cloud page');
  let previous=cursor;
  for(const record of result.records){
   if(!record||!validId(record.id)||!Number.isSafeInteger(record.revision)||record.revision<1||record.id<=previous||seen.has(record.id))throw Error('Invalid, duplicate or unordered cloud record');
   seen.add(record.id);previous=record.id;records.push(record);
  }
  if(result.nextCursor===null)return {records,pages:page};
  if(typeof result.nextCursor!=='string'||!validId(result.nextCursor)||!result.records.length||result.nextCursor!==previous||cursors.has(result.nextCursor))throw Error('Invalid pagination cursor');
  cursors.add(result.nextCursor);cursor=result.nextCursor;
 }
 throw Error('Cloud records exceed pagination safety limit');
}

export function draftReplacementDecision(existing,nextTarget){
 if(!existing)return 'proceed';
 if(!nextTarget||!validId(nextTarget.workspace)||!validId(nextTarget.id))return 'blocked';
 if(existing.target.workspace===nextTarget.workspace&&existing.target.id===nextTarget.id&&existing.target.revision===nextTarget.revision)return 'same';
 return 'confirm';
}
