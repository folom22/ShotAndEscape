const express=require('express'),http=require('http'),path=require('path'),crypto=require('crypto'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:2e4}),rooms=new Map();
app.use(express.static(path.join(__dirname,'public')));app.get('/health',(q,r)=>r.send('ok'));
const MAX=10,int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,num=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const view=p=>({id:p.id,p:p.state});
function leave(s){const{room:r,me}=s.data;if(!r)return;s.data={};s.leave(r.code);if(r.players.get(me.token)!==me||me.sid!==s.id)return;
 r.players.delete(me.token);io.to(r.code).emit('gone',me.id);if(!r.players.size)r.timer=setTimeout(()=>rooms.delete(r.code),60000)}
function enter(s,r,nick,token,ack){const old=r.players.get(token);if(!old&&r.players.size>=MAX)return ack({error:'full'});clearTimeout(r.timer);
 if(old){const o=io.sockets.sockets.get(old.sid);if(o&&o!==s){o.data={};o.leave(r.code)}}
 const me={token,sid:s.id,id:old?old.id:String(++r.n).padStart(4,'0'),state:{...(old&&old.state),n:nick,on:false},at:Date.now(),up:0};
 r.players.set(token,me);s.data={room:r,me};s.join(r.code);
 ack({ok:true,code:r.code,id:me.id,token,seed:r.seed,alt:r.alt,players:[...r.players.values()].map(view)});s.to(r.code).emit('state',view(me))}
const nickOf=v=>String(v||'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,16)||'Игрок';
// Проверяет каждое поле: всё, что не прошло проверку, отбрасывается
function clean(r,me,m){const out={},st=me.state,now=Date.now();
 if(typeof m.on=='boolean')out.on=m.on;
 if(int(m.l,1,200)&&m.l!==st.l&&m.l<=r.level+1&&(m.l<=r.level||now-r.up>1000)){if(m.l>r.level){r.level=m.l;r.up=now}out.l=m.l;st.d={};st.x=undefined}
 if(num(m.x??st.x,0,20000)&&num(m.y??st.y,0,20000)&&(m.x!==undefined||m.y!==undefined)){const x=m.x??st.x,y=m.y??st.y,dt=Math.min(2,(now-me.at)/1000);
  if(st.x===undefined||(x===96&&y===96)||Math.hypot(x-st.x,y-st.y)<=220*dt+48){out.x=x;out.y=y;me.at=now}}
 if(num(m.a,-1e4,1e4))out.a=m.a;
 if(int(m.fl,0,1))out.fl=m.fl;
 if(int(m.tk,0,1e9))out.tk=m.tk;
 if(int(m.st,0,1e6))out.st=m.st;
 if(m.d&&typeof m.d=='object'){const old=out.l?{}:st.d||{},d={...old};let add=0;for(const[k,v]of Object.entries(m.d).slice(0,500))if(int(+k,0,500)&&int(v,0,600)&&v>(d[k]||0)){add+=v-(d[k]||0);d[k]=v}
  if(add<=3000)out.d=d}
 if(Array.isArray(m.k))out.k=m.k.filter(v=>int(v,0,2)).slice(0,3);
 if(Array.isArray(m.q))out.q=m.q.filter(e=>Array.isArray(e)&&int(e[0],0,20)&&['head','body','leg','arm'].includes(e[1])&&(e[2]===1||e[2]===-1)).slice(0,20);
 // позиции врагов и монстра принимаются только от хоста (самый ранний из играющих)
 const host=![...r.players.values()].some(p=>p!==me&&p.id<me.id&&p.state.on&&now-p.seen<1500);
 const pos=(x,y)=>num(x,0,20000)&&num(y,0,20000);
 if(m.e===null||host&&Array.isArray(m.e))out.e=m.e&&m.e.slice(0,450).filter(e=>Array.isArray(e)&&int(e[0],0,500)&&pos(e[1],e[2]));
 if(m.b===null||host&&Array.isArray(m.b))out.b=m.b&&pos(m.b[0],m.b[1])?[m.b[0],m.b[1]]:null;
 return out}
io.on('connection',s=>{s.data={};let count=0,since=0,tries=0;
 const limited=()=>{const n=Date.now();if(n-since>1000){since=n;count=0}return++count>40};
 s.on('create',(m,ack)=>{if(typeof ack!='function'||limited()||rooms.size>500)return;leave(s);let code;do code=String(crypto.randomInt(10000,1000000));while(rooms.has(code));
  const r={code,seed:crypto.randomInt(1,1e9),alt:!!(m&&m.alt),players:new Map(),n:0,level:1,up:0};rooms.set(code,r);enter(s,r,nickOf(m&&m.nick),crypto.randomUUID(),ack)});
 s.on('join',(m,ack)=>{if(typeof ack!='function'||limited())return;if(++tries>30)return ack({error:'slow'});const r=rooms.get(String(m&&m.code));if(!r)return ack({error:'notfound'});leave(s);
  const token=typeof m.token=='string'&&r.players.has(m.token)?m.token:crypto.randomUUID();enter(s,r,nickOf(m.nick),token,ack)});
 s.on('s',m=>{const{room:r,me}=s.data;if(!r||!m||typeof m!='object'||limited())return;const p=clean(r,me,m);me.seen=Date.now();Object.assign(me.state,p);s.to(r.code).emit('state',{id:me.id,p})});
 s.on('leave',()=>leave(s));s.on('disconnect',()=>leave(s))});
const PORT=process.env.PORT||3000;srv.listen(PORT,()=>console.log('Shot And Escape на порту '+PORT));
