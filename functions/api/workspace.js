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
 if(request.method!=='GET')return reply({error:'Read-only preview'},405);
 let user;try{user=await identity(request,env)}catch{return reply({error:'Unauthorized'},401)}
 try{
 const workspace=new URL(request.url).searchParams.get('workspace');
 const membership=await env.DB.prepare('SELECT w.id,w.name,m.role FROM users u JOIN memberships m ON m.user_id=u.id JOIN workspaces w ON w.id=m.workspace_id WHERE u.issuer=? AND u.subject=?'+(workspace?' AND w.id=?':'')).bind(...[user.issuer,user.subject,...(workspace?[workspace]:[])]).all();
 if(!workspace)return reply({workspaces:membership.results});
 if(!membership.results.length)return reply({error:'Not found'},404);
 const records=await env.DB.prepare('SELECT r.id,r.type,r.title,r.contact,r.category,r.notes,r.due,r.priority,r.status,r.revision,r.updated_at FROM records r JOIN memberships m ON m.workspace_id=r.workspace_id JOIN users u ON u.id=m.user_id WHERE r.workspace_id=? AND u.issuer=? AND u.subject=? AND r.deleted_at IS NULL ORDER BY r.id LIMIT 200').bind(workspace,user.issuer,user.subject).all();
 return reply({records:records.results,limit:200});
 }catch{return reply({error:'Workspace unavailable'},500)}
}
