/* AllGlobe event room: what opens under an event's summary. It pools content about the event into five tabs
   (Live, Photos, Videos, Updates, Discuss). The rules (identity, ranking, moderation, sources) live in pool.js.

   Nothing here invents content. Until the community service is switched on (ctx.api.community), saves, follows,
   reactions, votes, reports, and suggestions are kept on this device only, and the room says so. */
import * as P from './pool.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ago=(ts,now)=>{if(!ts)return'';const s=(now-ts)/1e3;return s<0?'':s<90?'just now':s<5400?`${Math.round(s/60)} min ago`:s<172800?`${Math.round(s/3600)} h ago`:s<60*86400?`${Math.round(s/86400)} d ago`:new Date(ts).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})};
const REASONS=[['broken','Broken or not loading'],['wrong','Not about this event'],['graphic','Graphic or disturbing'],['spam','Spam or advertising'],['copyright','Copyright concern'],['child','Child safety concern'],['other','Something else']];
const REACTIONS=[['care','Thinking of those affected'],['concerned','Concerned'],['useful','This room is useful']];

const CSS=`
#right.wide{width:min(760px,calc(100vw - 32px))}
.rm{border-top:1px solid var(--line);padding:14px 16px 20px;font-size:12.5px;color:var(--dim)}
.rm h4{margin:0 0 6px;font:700 15px/1.2 var(--disp);letter-spacing:.06em;color:var(--cream)}
.rm a{color:var(--gold)}
.rm-also{margin:0 0 8px}
.rm-acts,.rm-tools,.rm-row,.rm-ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.rm-acts{margin:8px 0 12px}
.rm-btn{padding:8px 11px 6px;min-height:34px;border-radius:9px;border:1px solid var(--line);font:600 10px/1 var(--disp);letter-spacing:.12em;text-transform:uppercase;color:var(--cream);background:rgba(10,4,18,.35)}
.rm-btn:hover{border-color:var(--gold);color:var(--gold)}
.rm-btn[aria-pressed=true]{background:rgba(255,138,61,.2);border-color:rgba(255,138,61,.6);color:var(--gold)}
.rm-btn:disabled{opacity:.4;cursor:default}
.rm-tabs{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--line);margin:0 -16px;padding:0 12px}
.rm-tab{flex:none;padding:11px 10px 9px;min-height:40px;font:600 11px/1 var(--disp);letter-spacing:.12em;text-transform:uppercase;color:var(--dim);border-bottom:2px solid transparent}
.rm-tab[aria-selected=true]{color:var(--gold);border-bottom-color:var(--orange)}
.rm-tab em{font-style:normal;opacity:.6;margin-left:4px}
.rm-tools{margin:10px 0 4px}
.rm-tools select{padding:6px 8px;border-radius:8px;background:rgba(10,4,18,.5);border:1px solid var(--line);font-size:12px}
.rm-tools select option{background:#2a1433}
.rm-status{margin:8px 0;padding:8px 10px;border-radius:9px;background:rgba(255,198,107,.1);border:1px solid rgba(255,198,107,.3);color:var(--cream)}
.rm-status:empty{display:none}
.rm-empty{padding:22px 8px;text-align:center}
.rm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}
.rm-card{min-width:0;border:1px solid var(--line);border-radius:12px;background:rgba(10,4,18,.42);overflow:hidden}
.rm-list .rm-card{margin-top:8px}
.rm-card.safety{border-color:rgba(255,59,92,.7);background:rgba(255,59,92,.09)}
.rm-card.open{grid-column:1/-1}
.rm-meta{padding:9px 10px 10px}
.rm-meta b{display:block;color:var(--cream);font-size:13px;overflow-wrap:anywhere}
.rm-meta p{margin:5px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.rm-meta p.clamp{display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
.rm-meta small{display:block;color:var(--mute);font-size:11px;margin:5px 0 7px;overflow-wrap:anywhere}
.rm-tag{display:inline-block;margin:0 5px 5px 0;padding:4px 7px 2px;border-radius:99px;font:700 9px/1 var(--disp);letter-spacing:.14em;text-transform:uppercase;background:rgba(255,255,255,.12);color:var(--cream)}
.rm-tag.safety{background:#ff3b5c;color:#fff}.rm-tag.unv{background:#ffc66b;color:#2a0f1c}.rm-tag.live{background:#ff3b5c;color:#fff}
.rm-link{font-size:11.5px;margin-right:4px}
.rm-x{font-size:11.5px;color:var(--mute);text-decoration:underline;padding:6px 2px;min-height:30px}
.rm-x:hover{color:var(--cream)}
.rm-x[aria-pressed=true]{color:var(--gold)}
.rm-thumb,.rm-cover,.rm-ph,.rm-play{display:block;width:100%;position:relative;background:#120817;color:var(--cream);text-align:center}
.rm-thumb img,.rm-play img,.rm-full{display:block;width:100%;height:auto}
.rm-thumb img{aspect-ratio:4/3;object-fit:cover}
.rm-cover,.rm-ph{padding:26px 10px;min-height:96px;font-size:12px}
.rm-stage{position:relative;margin-top:8px;border-radius:12px;overflow:hidden;background:#120817;border:1px solid var(--line)}
.rm-stage:fullscreen{display:grid;place-items:center;border:0;border-radius:0}
.rm-stage:fullscreen img,.rm-stage:fullscreen iframe{max-height:100vh;width:100%;object-fit:contain}
.rm-stage iframe{display:block;width:100%;aspect-ratio:16/9;border:0}
.rm-play img{aspect-ratio:16/9;object-fit:cover;opacity:.55}
.rm-play span{position:absolute;inset:0;display:grid;place-items:center;font:700 12px/1.3 var(--disp);letter-spacing:.12em;text-transform:uppercase;padding:10px}
.rm-play.noimg{min-height:150px}
.rm-broken{padding:24px 12px;text-align:center;color:var(--cream)}
.rm-ctl{margin:8px 0}
.rm-form{margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:12px;background:rgba(10,4,18,.42)}
.rm-form label{display:block;margin:8px 0 4px;font:600 10px/1 var(--disp);letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
.rm-form input[type=url],.rm-form textarea,.rm-form select{width:100%;padding:8px 9px;border-radius:8px;border:1px solid var(--line);background:rgba(10,4,18,.5);color:var(--cream);font:inherit}
.rm-form select option{background:#2a1433}
.rm-form textarea{min-height:58px;resize:vertical}
.rm-note{margin:8px 0;font-size:11.5px;color:var(--mute)}
.rm-err{color:#ff9f9f;margin:6px 0}
.rm-prev{max-width:160px;border-radius:8px;display:block;margin:8px 0}
@media (max-width:720px){#right.wide{height:86vh}.rm{padding:12px 12px 18px}.rm-tabs{margin:0 -12px;padding:0 8px}.rm-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.rm-btn{min-height:38px}}
`;
function styleOnce(doc){if(doc.getElementById('rm-css'))return;const s=doc.createElement('style');s.id='rm-css';s.textContent=CSS;doc.head.appendChild(s)}

/* ───────── what this device remembers ───────── */
const KEY='allglobe.room';
function readState(store){let s={};try{s=JSON.parse(store.getItem(KEY))||{}}catch(e){}
  return{saved:{},follow:{},hidden:{},reports:[],votes:{},react:{},outbox:[],saver:null,...s}}
const writeState=(store,s)=>{try{store.setItem(KEY,JSON.stringify(s))}catch(e){}};
const slim=ev=>({id:ev.id,feed:ev.feed,sourceId:ev.sourceId,type:ev.type,title:ev.title,lat:ev.lat,lon:ev.lon,start:ev.start,severity:ev.severity,url:ev.url,agency:ev.agency,raw:ev.raw,
  sources:(ev.sources||[]).map(s=>({id:s.id,feed:s.feed,sourceId:s.sourceId,type:s.type,title:s.title,lat:s.lat,lon:s.lon,start:s.start,severity:s.severity,url:s.url,agency:s.agency,raw:s.raw}))});
export const savedEvents=store=>Object.values(readState(store).saved).sort((a,b)=>b.at-a.at);

/* the U.S. weather radar sites, fetched once a month */
function radarList(ctx){return async()=>{const k='allglobe.radar';try{const c=JSON.parse(ctx.store.getItem(k));if(c&&ctx.now()-c.at<30*864e5&&c.list.length)return c.list}catch(e){}
  const j=await ctx.fetchJson('https://api.weather.gov/radar/stations?stationType=WSR-88D'),list=j.features.filter(f=>f.geometry).map(f=>({id:f.properties.id,name:f.properties.name,lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0]}));
  try{ctx.store.setItem(k,JSON.stringify({at:ctx.now(),list}))}catch(e){}return list}}
const saverOn=(S,ctx)=>S.saver??!!ctx.saveData;
/* what the page may leave out when it calls in */
const full=ctx=>ctx.__full?ctx:{__full:true,now:()=>Date.now(),store:globalThis.localStorage,plan:()=>'web',canVoice:()=>true,toast:()=>{},paywall:()=>{},say:()=>{},api:{community:false,base:''},...ctx};

/* Builds the pool for one event: from the cache when it is fresh, from the sources otherwise, and from the last
   saved copy when the network is gone. Returns {items, note}. */
export async function loadPool(ev,ctx,{force=false}={}){
  ctx=full(ctx);
  const S=readState(ctx.store),saver=saverOn(S,ctx),cached=P.cacheGet(ctx.store,ev.id,ctx.now());
  if(cached&&cached.fresh&&!force)return{items:P.clean(cached.items),note:''};
  const offline=ctx.online&&!ctx.online();
  if(offline&&cached)return{items:P.clean(cached.items),note:`You are offline. Showing what was saved ${ago(cached.at,ctx.now())||'earlier'}.`};
  let extra=[],apiNote='';
  if(ctx.api?.community)try{extra=((await ctx.fetchJson(`${ctx.api.base}/events/${encodeURIComponent(ev.id)}/pool`)).items||[]).map(i=>({...i,kind:i.kind==='official'?'user':i.kind||'user'}))}catch(e){apiNote=' Community content could not be loaded.'}
  const pool=await P.buildPool(ev,{now:ctx.now(),saver,fetchJson:offline?null:ctx.fetchJson,radar:radarList(ctx),extra});
  if(offline)return{items:pool.items,note:'You are offline. Pictures and live feeds will load when you reconnect.'};
  if(pool.failed&&cached&&cached.items.length>pool.items.length)return{items:P.clean(cached.items),note:`Some sources did not answer. Showing what was saved ${ago(cached.at,ctx.now())||'earlier'}.`};
  P.cachePut(ctx.store,ev.id,pool.items,ctx.now());
  return{items:pool.items,note:(pool.failed?`${pool.failed} ${pool.failed===1?'source':'sources'} did not answer, so some content may be missing.`:'')+apiNote}}

/* ───────── the room ───────── */
export function mountRoom(box,ev,ctx){
  const doc=box.ownerDocument;styleOnce(doc);
  ctx=full(ctx);
  let S=readState(ctx.store),items=[],note='',loading=true,tab='updates',sort='relevant',kind='all',live={id:null,loaded:false,playing:false},timer=null,gone=false,first=true;
  const open=new Set,revealed=new Set,reporting=new Set,broken=new Set,showHidden={on:false};
  const save=()=>writeState(ctx.store,S),now=()=>ctx.now();
  /* your own video suggestions sit in the Videos tab for you alone, marked as not sent */
  const mine=()=>S.outbox.filter(o=>o.eventId===ev.id).map(o=>{const e=P.embedFor(o.url);return e?{id:'mine-'+P.hash(o.url),tab:'videos',kind:'user',media:'video',scope:'event',ts:o.at,title:o.note||`${e.host} video you suggested`,text:'Your suggestion. Only you can see it here: it has not been sent or reviewed.',embed:e.url,href:e.page,source:`${e.host} · suggested by you`,license:`Shown in ${e.host}\u2019s player`,mine:true}:null}).filter(Boolean);
  const all=()=>P.clean([...items,...mine()]).map(i=>({...i,votes:(i.votes||0)+(S.votes[ev.id+'/'+i.id]?1:0)}));
  const inTab=t=>all().filter(i=>i.tab===t&&(showHidden.on||!S.hidden[ev.id+'/'+i.id]));
  const view=t=>{const r=P.rank(inTab(t).filter(i=>kind==='all'||i.kind===kind),ev,sort,now());return P.gate(r,ctx.plan())};
  const hiddenCount=()=>all().filter(i=>S.hidden[ev.id+'/'+i.id]).length;

  const tags=i=>`${i.safety&&i.kind==='official'?'<span class="rm-tag safety">Safety</span>':''}${i.status==='live'?'<span class="rm-tag live">Live</span>':''}${i.verified?'':'<span class="rm-tag unv">Unverified</span>'}<span class="rm-tag">${esc(P.KIND_LABEL[i.kind]||i.kind)}</span>`;
  const credit=i=>{const d=i.km!=null&&i.scope!=='event'?`${i.km<1?'under 1':Math.round(i.km)} km from the event`:'',t=ago(i.ts,now());return[esc(i.source),esc(i.license||''),t&&esc(t),d].filter(Boolean).join(' · ')};
  const foot=i=>{const k=ev.id+'/'+i.id,up=!!S.votes[k];return`<div class="rm-row"><a class="rm-link" href="${esc(i.href)}" target="_blank" rel="noopener noreferrer">Open at source ↗</a>
    ${i.tab==='updates'&&!i.mine?`<button class="rm-x" data-up="${esc(i.id)}" aria-pressed="${up}">${up?'Marked helpful':'Helpful'}</button>`:''}
    ${S.hidden[k]?`<button class="rm-x" data-unhide="${esc(i.id)}">Show again</button>`:`<button class="rm-x" data-report="${esc(i.id)}">Report</button>`}</div>${reporting.has(i.id)?reportForm(i):''}`};
  const reportForm=i=>`<div class="rm-form" data-rf="${esc(i.id)}"><label for="rr-${esc(i.id)}">What is wrong with it?</label><select id="rr-${esc(i.id)}">${REASONS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>
    <div class="rm-row" style="margin-top:8px"><button class="rm-btn" data-send-report="${esc(i.id)}">Report and hide</button><button class="rm-x" data-cancel-report="${esc(i.id)}">Cancel</button></div></div>`;
  const media=i=>{if(i.media==='text'||i.media==='link')return'';const saver=saverOn(S,ctx);
    if(i.warn&&!revealed.has(i.id))return`<button class="rm-cover" data-reveal="${esc(i.id)}">This may show a disaster scene, and it has not been checked by AllGlobe.<br><u>Show it</u></button>`;
    if(i.embed)return open.has(i.id)?frame(i):`<button class="rm-play${i.thumb&&!saver?'':' noimg'}" data-view="${esc(i.id)}">${i.thumb&&!saver?`<img src="${esc(i.thumb)}" alt="" loading="lazy" decoding="async">`:''}<span>▶ Load the player</span></button>`;
    if(open.has(i.id))return`<img class="rm-full" src="${esc(i.src||i.thumb)}" alt="${esc(i.title)}" decoding="async" data-full="${esc(i.id)}">`;
    if(saver||!i.thumb)return`<button class="rm-ph" data-view="${esc(i.id)}">Data saver is on.<br><u>Show this picture</u></button>`;
    return`<button class="rm-thumb" data-view="${esc(i.id)}" aria-label="Enlarge: ${esc(i.title)}"><img src="${esc(i.thumb)}" alt="" loading="lazy" decoding="async" data-thumb="${esc(i.id)}"></button>`};
  const frame=i=>`<iframe src="${esc(i.embed)}${i.embed.includes('?')?'&':'?'}autoplay=1&playsinline=1&enablejsapi=1" title="${esc(i.title)}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"></iframe>`;
  const card=i=>{const long=(i.text||'').length>320;return`<article class="rm-card${i.safety&&i.kind==='official'?' safety':''}${open.has(i.id)?' open':''}" data-id="${esc(i.id)}">${media(i)}<div class="rm-meta">${tags(i)}<b>${esc(i.title)}</b>
    ${i.text?`<p class="${long&&!open.has('t:'+i.id)?'clamp':''}">${esc(i.text)}</p>${long?`<button class="rm-x" data-more="${esc(i.id)}">${open.has('t:'+i.id)?'Show less':'Read all'}</button>`:''}`:''}
    <small>${credit(i)}</small>${foot(i)}</div></article>`};
  const lockNote=n=>n?`<div class="rm-status">${n} more ${n===1?'item is':'items are'} part of AllGlobe Plus. Safety information is always shown. <button class="rm-btn" data-plans>See plans</button></div>`:'';
  const emptyText={live:'No live feed is available near this event. AllGlobe only lists a feed when an agency publishes one that covers the area.',photos:'No pictures have been pooled for this event yet.',
    videos:'No videos have been pooled for this event yet. Videos only appear here in their host\u2019s own player, from an official source or after review.',updates:'No updates have been pooled for this event yet. The official record is linked in the summary above.'};

  function liveTab(){const{shown,locked}=view('live');if(!shown.length)return`<div class="rm-empty">${emptyText.live}</div>${lockNote(locked)}`;
    let cur=shown.find(i=>i.id===live.id&&!broken.has(i.id))||shown.find(i=>!broken.has(i.id));
    if(!cur)return`<div class="rm-stage"><div class="rm-broken">None of the feeds for this event are answering right now. Try again in a few minutes.</div></div><div class="rm-ctl"><button class="rm-btn" data-retry>Try again</button></div>`;
    if(cur.id!==live.id)live={id:cur.id,loaded:false,playing:false};
    const badge=cur.status==='live'?'<span class="rm-tag live">Live</span>':cur.status==='updating'?`<span class="rm-tag">New picture about every ${Math.round((cur.refresh||300)/60)} min</span>`:'<span class="rm-tag">Plays only while on air</span>';
    const hasT=cur.thumb&&!saverOn(S,ctx),stage=!live.loaded?`<button class="rm-play${hasT?'':' noimg'}" data-load>${hasT?`<img src="${esc(cur.thumb)}" alt="" loading="lazy" decoding="async">`:''}<span>▶ ${cur.embed?'Load the player':'Load the live picture'}</span></button>`
      :cur.embed?frame(cur):`<img class="rm-full" data-feed="${esc(cur.id)}" src="${esc(live.playing?cur.src:cur.thumb||cur.src)}" alt="${esc(cur.title)}" decoding="async">`;
    return`<div class="rm-stage" data-stage="${esc(cur.id)}">${stage}</div>
      <div class="rm-ctl"><button class="rm-btn" data-pp ${live.loaded?'':'disabled'} aria-pressed="${live.loaded&&!live.playing}">${live.loaded&&!live.playing?'Play':'Pause'}</button><button class="rm-btn" data-fs ${live.loaded?'':'disabled'}>Fullscreen</button><button class="rm-btn" data-broken="${esc(cur.id)}">Report broken feed</button></div>
      <div class="rm-meta" style="padding:0">${badge}${tags(cur)}<b>${esc(cur.title)}</b>${cur.text?`<p>${esc(cur.text)}</p>`:''}<small>${credit(cur)}</small><a class="rm-link" href="${esc(cur.href)}" target="_blank" rel="noopener noreferrer">Open at source ↗</a></div>
      ${shown.length>1?`<div class="rm-note">Switch feed</div><div class="rm-row">${shown.map(i=>`<button class="rm-btn" data-feed-pick="${esc(i.id)}" aria-pressed="${i.id===cur.id}" ${broken.has(i.id)?'disabled':''}>${esc(i.title)}${broken.has(i.id)?' (not answering)':''}</button>`).join('')}</div>`:''}${lockNote(locked)}`}
  function discussTab(){const r=S.react[ev.id]||{},out=S.outbox.filter(o=>o.eventId===ev.id),on=ctx.api.community;
    return`<p class="rm-note">${on?'Suggestions are reviewed by a moderator before anyone else sees them.':'Public discussion is not open yet: it needs sign-in and moderators first. Until then nothing below leaves this device, and no one else\u2019s comments or totals are shown because there are none.'}</p>
      <div class="rm-row">${REACTIONS.map(([k,l])=>`<button class="rm-btn" data-react="${k}" aria-pressed="${!!r[k]}">${l}</button>`).join('')}</div>
      <p class="rm-note">${Object.keys(r).length?'Your reaction is saved on this device.':'Reactions are saved on this device.'}</p>
      <div class="rm-form"><h4>Suggest a link</h4><p class="rm-note">A page, a YouTube or Vimeo video, or an official update about this event. AllGlobe links to the source and never copies it.</p>
        <label for="rm-url">Link</label><input id="rm-url" type="url" inputmode="url" placeholder="https://" autocomplete="off" maxlength="500">
        <label for="rm-txt">What it shows (optional)</label><textarea id="rm-txt" maxlength="280"></textarea><div class="rm-err" id="rm-err" role="alert"></div>
        <button class="rm-btn" data-suggest>${on?'Send for review':'Save suggestion'}</button></div>
      ${out.length?`<div class="rm-form"><h4>Your suggestions</h4>${out.map((o,n)=>`<div class="rm-row" style="margin:6px 0"><a class="rm-link" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${esc(o.url.slice(0,60))}</a><span>${o.status==='sent'?'Sent for review':'Saved on this device, not sent'}</span><button class="rm-x" data-drop="${n}">Remove</button></div>`).join('')}</div>`:''}
      <div class="rm-form"><h4>Share a photo you took</h4><p class="rm-note">Photo uploads open together with moderation. You can check a photo now: AllGlobe removes the hidden location and device details before a photo is ever sent, and this shows you the result. The photo stays on your device.</p>
        <input type="file" accept="image/jpeg,image/png" data-photo aria-label="Choose a photo to check"><div id="rm-photo"></div></div>
      <p class="rm-note">If someone is in danger, call your local emergency number. To report an image of a child being harmed, use <a href="https://report.cybertip.org/" target="_blank" rel="noopener noreferrer">report.cybertip.org</a>.</p>`}
  function listTab(t){const{shown,locked}=view(t),grid=t!=='updates';
    return(shown.length?`<div class="${grid?'rm-grid':'rm-list'}">${shown.map(card).join('')}</div>`:`<div class="rm-empty">${kind!=='all'&&inTab(t).length?'Nothing from that kind of source. Choose "All sources".':emptyText[t]}</div>`)+lockNote(locked)}

  function render(){if(gone)return;const S2=S,saved=!!S2.saved[ev.id],fol=!!S2.follow[ev.id],also=(ev.sources||[]).filter(s=>s.feed!==ev.feed),hid=hiddenCount(),kinds=[...new Set(inTab(tab).map(i=>i.kind))];
    const keep=doc.activeElement&&box.contains(doc.activeElement)?doc.activeElement.id:null,url=box.querySelector('#rm-url')?.value,txt=box.querySelector('#rm-txt')?.value;
    box.innerHTML=`<section class="rm" data-ev="${esc(ev.id)}"><h4>Event room</h4>
      ${also.length?`<p class="rm-also">The same event is also reported by ${also.map(s=>s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.agency)} ↗</a>`:esc(s.agency)).join(', ')}. Their reports are pooled here.</p>`:''}
      <div class="rm-acts"><button class="rm-btn" data-save aria-pressed="${saved}">${saved?'Saved':'Save'}</button><button class="rm-btn" data-follow aria-pressed="${fol}" title="Tells you when new content is pooled for this event, while AllGlobe is open">${fol?'Following':'Follow'}</button>
        <button class="rm-btn" data-share>Share</button><button class="rm-btn" data-read>Read updates aloud</button><button class="rm-btn" data-saver aria-pressed="${saverOn(S,ctx)}" title="Loads no pictures until you ask, and smaller ones when you do">Data saver</button><button class="rm-btn" data-wide>Wider</button></div>
      <div class="rm-tabs" role="tablist" aria-label="Event room">${P.TABS.map(([k,l])=>`<button class="rm-tab" role="tab" id="rm-t-${k}" aria-selected="${k===tab}" aria-controls="rm-body" data-tab="${k}">${l}${k==='discuss'?'':`<em>${loading?'…':inTab(k).length}</em>`}</button>`).join('')}</div>
      <div class="rm-status" role="status">${loading?'Gathering content from the sources…':esc(note)}</div>
      ${tab==='discuss'?'':`<div class="rm-tools"><label>Sort <select data-sort aria-label="Sort"><option value="relevant">Most relevant</option><option value="newest">Newest</option><option value="closest">Closest</option></select></label>
        <label>From <select data-kind aria-label="Filter by kind of source"><option value="all">All sources</option>${kinds.map(k=>`<option value="${k}">${esc(P.KIND_LABEL[k]||k)}</option>`).join('')}</select></label>
        ${hid?`<button class="rm-x" data-hidden>${showHidden.on?'Hide':'Show'} ${hid} hidden</button>`:''}</div>`}
      <div class="rm-body" id="rm-body" role="tabpanel" aria-labelledby="rm-t-${tab}">${tab==='live'?liveTab():tab==='discuss'?discussTab():listTab(tab)}</div></section>`;
    const so=box.querySelector('[data-sort]'),ki=box.querySelector('[data-kind]');if(so)so.value=sort;if(ki)ki.value=[...ki.options].some(o=>o.value===kind)?kind:'all';
    if(url!=null&&box.querySelector('#rm-url')){box.querySelector('#rm-url').value=url;box.querySelector('#rm-txt').value=txt||''}
    if(keep)doc.getElementById(keep)?.focus();
    box.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>onImgError(img),{once:true}));
    tick()}
  function onImgError(img){const feed=img.dataset.feed;
    if(feed){markBroken(feed,'The feed did not load.');return}
    if(img.dataset.full){const c=img.closest('.rm-card');img.outerHTML=`<div class="rm-broken">This picture is not loading. <u>Open at source</u> below to see it there.</div>`;c?.classList.add('open');return}
    const b=img.closest('.rm-thumb,.rm-play');if(b){img.remove();b.classList.add('noimg','rm-ph');if(!b.querySelector('span'))b.insertAdjacentHTML('beforeend','Preview not available.<br><u>Try the full picture</u>')}}
  function markBroken(id,msg){if(broken.has(id))return;broken.add(id);const more=view('live').shown.some(i=>!broken.has(i.id));
    ctx.toast(more?`${msg} Switched to another feed.`:msg);live={id:null,loaded:false,playing:false};render()}
  /* a live picture is fetched again on its own schedule while it is playing and the page is in view */
  function tick(){clearInterval(timer);timer=null;if(tab!=='live'||!live.loaded||!live.playing)return;const cur=all().find(i=>i.id===live.id);if(!cur||cur.embed||!cur.refresh)return;
    timer=setInterval(()=>{if(doc.hidden||gone)return;const img=box.querySelector('img[data-feed]');if(img){img.addEventListener('error',()=>onImgError(img),{once:true});img.src=cur.src+(cur.src.includes('?')?'&':'?')+'t='+Math.floor(now()/1e3)}},cur.refresh*1e3)}
  const player=cmd=>{const f=box.querySelector('.rm-stage iframe');if(!f)return;const yt=f.src.includes('youtube');try{f.contentWindow.postMessage(yt?JSON.stringify({event:'command',func:cmd==='pause'?'pauseVideo':'playVideo',args:[]}):JSON.stringify({method:cmd}),yt?'https://www.youtube-nocookie.com':'https://player.vimeo.com')}catch(e){}};

  async function report(id,reason){const k=ev.id+'/'+id,item=all().find(i=>i.id===id),rec={eventId:ev.id,itemId:id,reason,href:item?.href||'',at:now(),sent:false};
    S.hidden[k]=1;reporting.delete(id);
    if(ctx.api.community)try{await ctx.post(`${ctx.api.base}/reports`,{eventId:ev.id,itemId:id,reason,href:rec.href});rec.sent=true}catch(e){}
    S.reports.push(rec);S.reports=S.reports.slice(-200);save();
    ctx.toast(rec.sent?'Reported to the moderators and hidden.':'Hidden on this device. The report is saved and goes to moderators once reporting is switched on.');render()}
  async function suggest(){const url=box.querySelector('#rm-url').value.trim(),text=box.querySelector('#rm-txt').value.trim(),err=box.querySelector('#rm-err');
    if(!/^https:\/\/[^\s]+\.[^\s]+/i.test(url)){err.textContent='Enter a full link that starts with https://';return}
    const sp=P.spamScore({text,url});if(sp.held){err.textContent='This was not saved: '+sp.why.join(', ')+'.';return}
    if(S.outbox.some(o=>o.eventId===ev.id&&o.url===url)){err.textContent='You already suggested that link.';return}
    const o={eventId:ev.id,url,note:text,at:now(),status:'local'};
    if(ctx.api.community)try{await ctx.post(`${ctx.api.base}/events/${encodeURIComponent(ev.id)}/contributions`,{url,note:text});o.status='sent'}catch(e){}
    S.outbox.push(o);S.outbox=S.outbox.slice(-50);save();box.querySelector('#rm-url').value='';box.querySelector('#rm-txt').value='';
    ctx.toast(o.status==='sent'?'Sent for review. Thank you.':'Saved on this device. It is not sent anywhere yet.');render()}
  async function checkPhoto(file){const out=box.querySelector('#rm-photo');if(!file)return;
    if(file.size>12e6){out.innerHTML='<p class="rm-err">That photo is over 12 MB. Choose a smaller one.</p>';return}
    const res=P.stripExif(await file.arrayBuffer());if(!res){out.innerHTML='<p class="rm-err">That file is not a JPEG or PNG photo, so it cannot be checked.</p>';return}
    const u=URL.createObjectURL(new Blob([res.bytes],{type:res.type}));
    out.innerHTML=`<img class="rm-prev" src="${u}" alt="Your photo with hidden details removed"><p class="rm-note">${res.removed?`Removed ${res.removed} hidden ${res.removed===1?'block':'blocks'} of details (such as where and on what device it was taken).`:'This photo carried no hidden details.'} It has not been uploaded.</p>`}

  box.onclick=async e=>{const t=e.target.closest('button,[data-tab]');if(!t||!box.contains(t))return;const d=t.dataset;
    if(d.tab){tab=d.tab;kind='all';render();return}
    if('save'in d){if(S.saved[ev.id])delete S.saved[ev.id];else S.saved[ev.id]={ev:slim(ev),at:now()};save();ctx.onSaved&&ctx.onSaved();render();return}
    if('follow'in d){if(S.follow[ev.id])delete S.follow[ev.id];else{const ids=Object.keys(S.follow);if(ids.length>=10)delete S.follow[ids[0]];S.follow[ev.id]={ev:slim(ev),seen:all().map(i=>i.id),at:now()};ctx.toast('Following. You will be told about new content while AllGlobe is open.')}save();render();return}
    if('share'in d){const url=ctx.shareUrl?ctx.shareUrl(ev.id):doc.location.href,nav=doc.defaultView.navigator;
      try{if(nav.share)await nav.share({title:ev.title,text:`${ev.title} on AllGlobe`,url});else{await nav.clipboard.writeText(url);ctx.toast('Link copied.')}}catch(err){if(err?.name!=='AbortError')ctx.toast('Copy this link: '+url)}return}
    if('read'in d){if(!ctx.canVoice()){ctx.paywall('voice');return}const u=view('updates').shown.filter(i=>i.text||i.title).slice(0,3);
      if(!u.length){ctx.toast('There are no updates to read yet.');return}ctx.say(`${ev.title}. ${u.length} ${u.length===1?'update':'updates'}.`);u.forEach(i=>ctx.say(`${i.title}. ${(i.text||'').replace(/\s+/g,' ').slice(0,300)} Source: ${i.source}.`));return}
    if('saver'in d){S.saver=!saverOn(S,ctx);save();ctx.toast(S.saver?'Data saver is on: pictures load only when you ask.':'Data saver is off.');refresh(true);return}
    if('wide'in d){ctx.expand&&ctx.expand();return}
    if('plans'in d){ctx.paywall('pool');return}
    if('hidden'in d){showHidden.on=!showHidden.on;render();return}
    if('retry'in d){broken.clear();render();return}
    if('load'in d){live.loaded=true;live.playing=true;render();return}
    if('pp'in d){live.playing=!live.playing;player(live.playing?'play':'pause');if(!box.querySelector('.rm-stage iframe'))render();else{t.textContent=live.playing?'Pause':'Play';t.setAttribute('aria-pressed',!live.playing)}return}
    if('fs'in d){const st=box.querySelector('.rm-stage');try{if(doc.fullscreenElement)await doc.exitFullscreen();else await(st.requestFullscreen?st.requestFullscreen():st.webkitRequestFullscreen())}catch(err){ctx.toast('Fullscreen is not available here. Use "Open at source".')}return}
    if(d.broken){S.reports.push({eventId:ev.id,itemId:d.broken,reason:'broken',at:now(),sent:false});S.reports=S.reports.slice(-200);save();markBroken(d.broken,'Thanks. That feed is marked as not working on this device.');return}
    if(d.feedPick){live={id:d.feedPick,loaded:false,playing:false};render();return}
    if(d.view){open.add(d.view);render();return}
    if(d.reveal){revealed.add(d.reveal);render();return}
    if(d.more){const k='t:'+d.more;open.has(k)?open.delete(k):open.add(k);render();return}
    if(d.up){const k=ev.id+'/'+d.up;if(S.votes[k])delete S.votes[k];else S.votes[k]=1;save();tell({kind:'helpful',item:d.up,on:!!S.votes[k]});render();return}
    if(d.report){reporting.add(d.report);render();return}
    if(d.cancelReport){reporting.delete(d.cancelReport);render();return}
    if(d.sendReport){await report(d.sendReport,box.querySelector(`[data-rf="${CSS_ESC(d.sendReport)}"] select`).value);return}
    if(d.unhide){delete S.hidden[ev.id+'/'+d.unhide];save();render();return}
    if(d.react){const r=S.react[ev.id]=S.react[ev.id]||{};if(r[d.react])delete r[d.react];else r[d.react]=1;tell({kind:d.react,on:!!r[d.react]});if(!Object.keys(r).length)delete S.react[ev.id];save();render();return}
    if('suggest'in d){await suggest();return}
    if(d.drop!=null){const mineIdx=S.outbox.map((o,n)=>[o,n]).filter(([o])=>o.eventId===ev.id)[+d.drop];if(mineIdx){S.outbox.splice(mineIdx[1],1);save();render()}return}};
  box.onchange=e=>{const t=e.target;if(t.matches('[data-sort]')){sort=t.value;render()}else if(t.matches('[data-kind]')){kind=t.value;render()}else if(t.matches('[data-photo]'))checkPhoto(t.files[0])};
  /* reactions and votes go to the server only when the community service is on; either way they are kept on the device */
  const tell=b=>{if(ctx.api.community&&ctx.post)ctx.post(`${ctx.api.base}/events/${encodeURIComponent(ev.id)}/reactions`,b).catch(()=>{})};
  const CSS_ESC=s=>doc.defaultView.CSS?.escape?doc.defaultView.CSS.escape(s):String(s).replace(/["\\]/g,'\\$&');

  async function refresh(force){loading=true;render();let r;try{r=await loadPool(ev,ctx,{force})}catch(e){r={items:[],note:'The sources could not be reached. Try again in a moment.'}}
    if(gone)return;items=r.items;note=r.note;loading=false;S=readState(ctx.store);
    if(S.follow[ev.id]){S.follow[ev.id].seen=[...new Set([...(S.follow[ev.id].seen||[]),...items.map(i=>i.id)])];save()}
    /* open on the tab that has something to say: safety and updates first, then pictures, then a live feed */
    if(first){first=false;tab=['updates','photos','live'].find(t=>inTab(t).length)||'updates'}render()}
  refresh(false);
  return{destroy(){gone=true;clearInterval(timer);box.onclick=box.onchange=null;box.replaceChildren()},refresh:()=>refresh(true),event:ev}}

/* While AllGlobe is open, looks again at each followed event every five minutes and says when something new was pooled. */
export function watchFollowed(ctx,every=5*60e3){
  ctx=full(ctx);
  const run=async()=>{const S=readState(ctx.store);for(const[id,f]of Object.entries(S.follow)){
    try{const r=await loadPool(f.ev,ctx,{force:true}),seen=new Set(f.seen||[]),fresh=r.items.filter(i=>!seen.has(i.id));
      if(fresh.length&&!/offline/i.test(r.note)){const top=P.rank(fresh,f.ev,'relevant',ctx.now())[0];ctx.notify&&ctx.notify(f.ev,`${fresh.length} new in ${f.ev.title}`,`${top.title} · ${top.source}`);
        const now=readState(ctx.store);if(now.follow[id]){now.follow[id].seen=[...seen,...fresh.map(i=>i.id)].slice(-400);writeState(ctx.store,now)}}}catch(e){}}};
  const t=setInterval(()=>{if(!(ctx.hidden&&ctx.hidden()))run()},every);return{run,stop:()=>clearInterval(t)}}
