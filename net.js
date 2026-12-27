// Сеть: комнаты по коду, отправка только изменившихся полей 15 раз в секунду, переподключение
const Net=(()=>{const sock=window.io?io():null;let room=null;
 function make(a){const players=new Map(),subs=[],pending={},sent={};let token=a.token,myId=a.id;
  const put=({id,p})=>{const o=players.get(id)||{peer:id,kind:'viewer',presence:{}};o.presence={...o.presence,...p};o.updatedAt=Date.now();players.set(id,o)};
  const load=list=>{players.clear();list.forEach(put)};load(a.players);
  const changed=()=>subs.forEach(f=>f());
  const timer=setInterval(()=>{if(!sock.connected)return;const out={};for(const k in pending){const j=JSON.stringify(pending[k]);if(j!==sent[k]){sent[k]=j;out[k]=pending[k]}}if(Object.keys(out).length)sock.emit('s',out)},66);
  return{code:a.code,seed:a.seed,alt:a.alt,put,changed,del(id){players.delete(id);changed()},
   peers:()=>[...players.values()].map(o=>({...o,sameTab:o.peer===myId})),
   presence(x){Object.assign(pending,x);return Promise.resolve()},
   onPeers(f){subs.push(f)},
   rejoin(done){sock.emit('join',{code:a.code,nick:pending.n,token},r=>{if(r.ok){token=r.token;myId=r.id;load(r.players);for(const k in sent)delete sent[k];changed()}done(r)})},
   stop(){clearInterval(timer)},
   leave(){this.stop();if(room===this)room=null;sock.emit('leave');return Promise.resolve()}}}
 const ask=(ev,m)=>new Promise(done=>{if(!sock||!sock.connected)return done({error:'offline'});sock.timeout(8000).emit(ev,m,(e,a)=>done(e?{error:'offline'}:a))});
 const api={online:()=>!!sock&&sock.connected,onStatus:()=>{},onLost:()=>{},
  async open(ev,m){const a=await ask(ev,m);if(a.ok){room=make(a);room.presence({n:m.nick})}return{...a,room}}};
 if(sock){sock.on('state',m=>{if(!room)return;const before=room.peers().length;room.put(m);if(room.peers().length!==before||m.p.n)room.changed()});
  sock.on('gone',id=>room&&room.del(id));sock.on('disconnect',()=>api.onStatus());
  sock.on('connect',()=>{if(room){const r=room;r.rejoin(a=>{if(!a.ok&&room===r){r.stop();room=null;api.onLost()}api.onStatus()})}else api.onStatus()})}
 return api})();
