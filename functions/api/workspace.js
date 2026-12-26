// Disabled by default. Requires Cloudflare Access in front of this route.
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function identity(request,env){
 const issuer=env.ACCESS_ISSUER,aud=env.ACCESS_AUD;
 if(!issuer||!aud||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))throw Error('configuration');
 const jwt=request.headers.get('Cf-Access-Jwt-Assertion')||'';
 if(jwt.length>16000)throw Error('token');
 const parts=jwt.split('.');if(parts.length!==3)throw Error('token');
 const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)));
 const h=parse(parts[0]),p=parse(parts[1]);
 if(h.alg!=='RS256'||typeof h.kid!=='string')throw Error('algorithm');
 const res=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'error'});if(!res.ok)throw Error('keys');
 const keys=await res.json(),jwk=keys.keys.find(k=>k.kid===h.kid&&k.kty==='RSA');
 if(!jwk)throw Error('key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error('signature');
 const now=Date.now()/1000;
 if(p.iss!==issuer||!(Array.isArray(p.aud)?p.aud.includes(aud):p.aud===aud)||typeof p.exp!=='number'||p.exp<=now||(p.nbf!==undefined&&(typeof p.nbf!=='number'||p.nbf>now))||typeof p.sub!=='string'||!p.sub)throw Error('claims');
 return {issuer,subject:p.sub};
}
export async function onRequest({request,env}){
 if(env.CLOUD_SYNC_ENABLED!=='true'||!env.DB)return reply({error:'Cloud workspace disabled'},503);
 if(!['GET','POST'].includes(request.method))return reply({error:'Method not allowed'},405);
 let user;try{user=await identity(request,env)}catch{return reply({error:'Unauthorized'},401)}
 if(request.method==='POST')return mutate(request,env,user);
 try{
 const workspace=new URL(request.url).searchParams.get('workspace');
 const membership=await env.DB.prepare('SELECT w.id,w.name,m.role FROM users u JOIN memberships m ON m.user_id=u.id JOIN workspaces w ON w.id=m.workspace_id WHERE u.issuer=? AND u.subject=?'+(workspace?' AND w.id=?':'')).bind(...[user.issuer,user.subject,...(workspace?[workspace]:[])]).all();
 if(!workspace)return reply({workspaces:membership.results});
 if(!membership.results.length)return reply({error:'Not found'},404);
 const url=new URL(request.url),cursor=url.searchParams.get('cursor')||'',pageSize=100;
 if(cursor.length>128||cursor&&!/^[a-zA-Z0-9_-]+$/.test(cursor))return reply({error:'Invalid cursor'},400);
 const records=await env.DB.prepare('SELECT r.id,r.type,r.title,r.contact,r.category,r.notes,r.due,r.priority,r.status,r.revision,r.updated_at FROM records r JOIN memberships m ON m.workspace_id=r.workspace_id JOIN users u ON u.id=m.user_id WHERE r.workspace_id=? AND u.issuer=? AND u.subject=? AND r.deleted_at IS NULL AND r.id>? ORDER BY r.id LIMIT ?').bind(workspace,user.issuer,user.subject,cursor,pageSize+1).all();
 const hasMore=records.results.length>pageSize,items=records.results.slice(0,pageSize);
 return reply({records:items,limit:pageSize,nextCursor:hasMore?items[items.length-1].id:null});
 }catch{return reply({error:'Workspace unavailable'},500)}
}

async function mutate(request,env,user){
 if(env.CLOUD_WRITE_ENABLED!=='true')return reply({error:'Cloud writes disabled'},503);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin'},403);
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return reply({error:'JSON required'},415);
 try{
 const reader=request.body?.getReader();if(!reader)return reply({error:'Missing body'},400);
 let size=0,raw='';const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>150000){await reader.cancel();return reply({error:'Input too large'},413)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();
 let d;try{d=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
 const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
 if(!d||!idOk(d.workspace)||!idOk(d.id)||!Number.isSafeInteger(d.revision)||d.revision<0||!['save','delete'].includes(d.action))return reply({error:'Invalid mutation'},400);
 const auth='EXISTS(SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? AND u.issuer=? AND u.subject=? AND m.role IN (\'owner\',\'editor\'))';
 const args=[d.workspace,user.issuer,user.subject];
 const allowed=await env.DB.prepare('SELECT 1 AS allowed WHERE '+auth).bind(...args).first();if(!allowed)return reply({error:'Forbidden'},403);
 let result;
 if(d.action==='delete'){
 if(d.revision<1)return reply({error:'Revision required'},400);
 result=await env.DB.prepare('UPDATE records SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE workspace_id=? AND id=? AND revision=? AND deleted_at IS NULL AND '+auth).bind(d.workspace,d.id,d.revision,...args).run();
 }else{
 const r=d.record,limits={title:200,contact:300,category:100,notes:30000,due:10};
 if(!r||!['Email','Template','Follow-up','Attachment'].includes(r.type)||!['Low','Normal','High'].includes(r.priority)||!['Open','Waiting','Done'].includes(r.status)||!Object.entries(limits).every(([k,n])=>typeof r[k]==='string'&&r[k].length<=n)||!r.title.trim()||(r.due&&!/^\d{4}-\d{2}-\d{2}$/.test(r.due)))return reply({error:'Invalid record'},400);
 const values=[r.type,r.title.trim(),r.contact,r.category,r.notes,r.due,r.priority,r.status];
 if(d.revision===0)result=await env.DB.prepare('INSERT INTO records(workspace_id,id,type,title,contact,category,notes,due,priority,status) SELECT ?,?,?,?,?,?,?,?,?,? WHERE '+auth+' ON CONFLICT(workspace_id,id) DO NOTHING').bind(d.workspace,d.id,...values,...args).run();
 else result=await env.DB.prepare('UPDATE records SET type=?,title=?,contact=?,category=?,notes=?,due=?,priority=?,status=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=? AND revision=? AND deleted_at IS NULL AND '+auth).bind(...values,d.workspace,d.id,d.revision,...args).run();
 }
 if(result.meta.changes!==1)return reply({error:'Conflict or record unavailable. Reload before retrying.'},409);
 return reply({id:d.id,revision:d.revision+1,deleted:d.action==='delete'});
 }catch{return reply({error:'Mutation unavailable'},500)}
}
