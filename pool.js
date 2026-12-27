/* AllGlobe event pool: the rules behind an event room. No page code in here, so the same file runs in the
   browser (room.js), in the relay Worker (pasted in by its build), and in the tests.

   An EVENT is one thing that happened, whichever feeds reported it:
     {id, feed, sourceId, type, title, lat, lon, start, severity, url, agency, sources:[…the same shape, one per feed]}
   A POOL ITEM is one piece of content about an event. Every item names its source and links to it:
     {id, tab:'live'|'photos'|'videos'|'updates', kind, media, title, text, thumb, src, embed, href, source, license,
      ts, lat, lon, scope:'event'|'area', safety, status, verified, warn} */

/* ───────── event identity ───────── */
/* which kind of event each feed reports; feeds that mix kinds (EONET, GDACS) are sorted by their category */
export const FEED_TYPE={quakes:'earthquake',emsc:'earthquake',jma:'earthquake',geonet:'earthquake',volcanoes:'volcano',nzvolc:'volcano',
  fires:'wildfire',nswfires:'wildfire',alerts:'weather',canalerts:'weather',spc:'weather',cyclones:'cyclone',floods:'flood',ukfloods:'flood',
  fema:'declaration',airnow:'air',uaraid:'airraid',launches:'launch',iss:'spacecraft'};
const CAT_TYPE=[[/earthquake/i,'earthquake'],[/wildfire|fire/i,'wildfire'],[/cyclone|storm|hurricane|typhoon/i,'cyclone'],[/volcano/i,'volcano'],[/flood/i,'flood'],[/drought/i,'drought'],[/ice/i,'ice']];
export const typeOf=(feed,it)=>FEED_TYPE[feed]||(CAT_TYPE.find(([re])=>re.test(it?.cat||''))||[])[1]||(feed==='eonet'||feed==='gdacs'?'natural':null);

/* how much weight a feed's word carries: the agency that owns the measurement first, relays of it after */
export const FEED_AUTH={quakes:1,jma:1,geonet:1,volcanoes:1,nzvolc:1,fires:1,nswfires:1,alerts:1,canalerts:1,spc:1,cyclones:1,floods:1,ukfloods:1,fema:1,airnow:1,
  emsc:.9,gdacs:.85,eonet:.8,launches:.7,iss:.9,uaraid:.7};

export const hash=s=>{let a=2166136261,b=5381;s=String(s);for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=(Math.imul(b,33)+c)|0}return(a>>>0).toString(36)+(b>>>0).toString(36)};
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();

/* The id is built from what does not change while an event is live: the feed and the feed's own id for it. When a feed has
   no id of its own, the kind, the title, the place (to a tenth of a degree), and the start hour stand in. Severity and the
   source link are kept on the event but left out of the id, because agencies revise both (a magnitude 5.9 becomes a 6.1). */
export function eventId(feed,it,type){
  const own=it.id!=null&&it.id!==''&&typeof it.id!=='object'?String(it.id):'';
  const key=own||[type,norm(it.t),(+it.lat).toFixed(1),(+it.lon).toFixed(1),Math.floor((it.ts||0)/3600e3)].join('|');
  return feed+'.'+hash(feed+'|'+key)}
export const feedOf=id=>String(id||'').split('.')[0];

export function toEvent(feed,it,agency){
  const type=typeOf(feed,it);if(!type||!isFinite(it.lat)||!isFinite(it.lon))return null;
  /* a forecast point along a cyclone's track is not an event of its own */
  if(feed==='cyclones'&&!it.paths)return null;
  const sourceId=feed==='cyclones'?norm(it.t):it.id;
  const ev={id:eventId(feed,{...it,id:sourceId},type),feed,sourceId:String(it.id??''),type,title:String(it.t||'').trim(),lat:+it.lat,lon:+it.lon,start:it.ts||0,
    severity:it.m==null||isNaN(it.m)?null:+it.m,url:/^https?:\/\//i.test(it.url||'')?it.url:'',agency:agency||feed};
  if(feed==='volcanoes'&&it.raw)ev.raw={notice:it.raw.notice,img:it.raw.img};
  ev.sources=[{...ev}];return ev}

/* ───────── the same event in two feeds ───────── */
export function km(aLat,aLon,bLat,bLon){const R=6371,r=Math.PI/180,dLa=(bLat-aLat)*r,dLo=(bLon-aLon)*r,
  h=Math.sin(dLa/2)**2+Math.cos(aLat*r)*Math.cos(bLat*r)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)))}
/* how close two reports must be, in distance and in time, to be one event. Networks place the same earthquake up to
   ~100 km apart and seconds apart; a named storm is matched by its name; fires and floods are logged days apart. */
export const SAME={earthquake:{km:150,ms:120e3,sev:1.1},cyclone:{km:600,ms:3*864e5,name:true},wildfire:{km:20,ms:10*864e5},volcano:{km:25,ms:30*864e5},
  flood:{km:15,ms:2*864e5},weather:{km:40,ms:3600e3,name:true},natural:{km:20,ms:2*864e5,name:true}};
/* feeds whose severity is a magnitude; the others (GDACS alert levels) are on a scale of their own and are not compared */
const MAG=new Set(['quakes','emsc','jma','geonet']);
const nameKey=(type,t)=>{const n=norm(t).replace(/\b(tropical|storm|cyclone|hurricane|typhoon|depression|post|subtropical|forecast|h|\d+)\b/g,' ').replace(/\s+/g,' ').trim();return type==='cyclone'?n.split(' ').slice(-1)[0]||n:n};
export function sameEvent(a,b){
  if(a.type!==b.type||a.feed===b.feed)return false;const r=SAME[a.type];if(!r)return false;
  if(km(a.lat,a.lon,b.lat,b.lon)>r.km)return false;
  if(a.start&&b.start&&Math.abs(a.start-b.start)>r.ms)return false;
  if(r.sev!=null&&MAG.has(a.feed)&&MAG.has(b.feed)&&a.severity!=null&&b.severity!=null&&Math.abs(a.severity-b.severity)>r.sev)return false;
  if(r.name&&nameKey(a.type,a.title)!==nameKey(b.type,b.title))return false;
  return true}
/* Folds reports of one event into one record. The most authoritative feed's report becomes the event (its id, title, and
   place); the others are kept in .sources. A report only ever joins the event's lead report, never a chain of look-alikes. */
export function dedupe(events){
  const sorted=[...events].sort((a,b)=>(FEED_AUTH[b.feed]||.5)-(FEED_AUTH[a.feed]||.5)||(a.id<b.id?-1:1)),out=[];
  for(const e of sorted){const lead=out.find(o=>sameEvent(o,e)&&!o.sources.some(s=>s.feed===e.feed));
    if(lead)lead.sources.push({...e,sources:undefined});else out.push({...e,sources:[{...e,sources:undefined}]})}
  return out}
/* the event a report belongs to, among everything currently loaded */
export const findEvent=(events,id)=>dedupe(events).find(e=>e.id===id||e.sources.some(s=>s.id===id))||null;

/* ───────── ranking ───────── */
export const KIND_AUTH={official:1,science:.9,news:.5,reference:.35,user:.2};
export const KIND_LABEL={official:'Official',science:'Satellite and science',news:'News',reference:'Reference',user:'Community (unverified)'};
const MEDIA_W={live:1,video:.9,image:.8,text:.6,link:.4};
export function score(item,ev,now=Date.now()){
  const auth=KIND_AUTH[item.kind]??.2;
  const dist=item.lat!=null&&item.lon!=null?Math.exp(-km(ev.lat,ev.lon,item.lat,item.lon)/200):item.scope==='event'?1:.3;
  const time=item.status==='live'?1:item.ts?Math.exp(-Math.max(0,now-item.ts)/(48*3600e3)):.3;
  const media=MEDIA_W[item.media]??.4;
  const eng=Math.min(1,Math.log10(1+Math.max(0,item.votes||0))/3);       // real counts only: 0 until someone votes
  return +(0.30*auth+0.25*dist+0.25*time+0.10*media+0.10*eng).toFixed(4)}
export const distanceOf=(item,ev)=>item.lat!=null&&item.lon!=null?km(ev.lat,ev.lon,item.lat,item.lon):item.scope==='event'?0:null;
/* Official safety information always leads, whatever the sort. After it: most relevant, newest, or closest. */
export function rank(items,ev,sort='relevant',now=Date.now()){
  const s=items.map(i=>({...i,score:score(i,ev,now),km:distanceOf(i,ev)}));
  const by={relevant:(a,b)=>b.score-a.score,newest:(a,b)=>(b.ts||0)-(a.ts||0)||b.score-a.score,closest:(a,b)=>(a.km??1e9)-(b.km??1e9)||b.score-a.score}[sort]||((a,b)=>b.score-a.score);
  const safe=i=>i.safety&&i.kind==='official'?0:1;
  return s.sort((a,b)=>safe(a)-safe(b)||by(a,b)||(a.id<b.id?-1:1))}

/* ───────── every item names its source ───────── */
export function clean(items){const seen=new Set;return(items||[]).filter(i=>{
  if(!i||!i.id||!i.title||!i.source||!/^https:\/\//i.test(i.href||''))return false;          // no source or no link: not shown
  if(i.thumb&&!/^https:\/\//i.test(i.thumb))delete i.thumb;if(i.src&&!/^https:\/\//i.test(i.src))delete i.src;
  if(i.embed&&!embedFor(i.embed)&&!OFFICIAL_EMBED.test(i.embed))delete i.embed;
  if(seen.has(i.id))return false;seen.add(i.id);
  i.verified=i.kind!=='user'&&i.kind!=='news';i.warn=needsWarning(i);return true})}

/* ───────── plans ─────────
   Safety information is never held back. Beyond it the free plan (Android app only) shows a short sample of each tab. */
export const FREE_PER_TAB=2;
export function gate(ranked,plan){
  if(plan!=='free')return{shown:ranked,locked:0};
  const shown=[];let n=0,locked=0;for(const i of ranked){if(i.safety&&i.kind==='official')shown.push(i);else if(n<FREE_PER_TAB){shown.push(i);n++}else locked++}
  return{shown,locked}}

/* ───────── embeds: only a host's own player, never a copy of the file ───────── */
const OFFICIAL_EMBED=/^https:\/\/(www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)/;
export function embedFor(url){let u;try{u=new URL(url)}catch(e){return null}if(u.protocol!=='https:')return null;const h=u.hostname.replace(/^(www|m)\./,'');
  const yt=id=>/^[\w-]{11}$/.test(id||'')?{host:'YouTube',url:`https://www.youtube-nocookie.com/embed/${id}`,page:`https://www.youtube.com/watch?v=${id}`}:null;
  if(h==='youtube.com'||h==='youtube-nocookie.com'){
    if(u.pathname==='/watch')return yt(u.searchParams.get('v'));
    if(u.pathname==='/embed/live_stream'){const c=u.searchParams.get('channel');return/^UC[\w-]{22}$/.test(c||'')?{host:'YouTube',url:`https://www.youtube-nocookie.com/embed/live_stream?channel=${c}`,page:`https://www.youtube.com/channel/${c}/live`}:null}
    const m=/^\/(embed|live|shorts)\/([\w-]{11})$/.exec(u.pathname);return m?yt(m[2]):null}
  if(h==='youtu.be')return yt(u.pathname.slice(1));
  if(h==='vimeo.com'||h==='player.vimeo.com'){const m=/^\/(?:video\/)?(\d{6,12})$/.exec(u.pathname);return m?{host:'Vimeo',url:`https://player.vimeo.com/video/${m[1]}`,page:`https://vimeo.com/${m[1]}`}:null}
  return null}

/* ───────── moderation ───────── */
export const DISASTER=new Set(['earthquake','wildfire','cyclone','volcano','flood','weather','natural','airraid','declaration']);
/* imagery from the public or the press of a disaster is covered until the reader chooses to see it; agency maps and satellite views are not */
export const needsWarning=i=>(i.kind==='user'||i.kind==='news')&&(i.media==='image'||i.media==='video'||i.media==='live');
const SHORTENERS=/^(bit\.ly|t\.co|tinyurl\.com|goo\.gl|ow\.ly|is\.gd|buff\.ly|cutt\.ly|rb\.gy|shorturl\.at)$/i;
const SPAMMY=/\b(casino|betting|crypto|bitcoin|forex|loan|viagra|porn|xxx|escort|giveaway|airdrop|whatsapp me|telegram me|earn \$|work from home|click here|free money|promo code)\b/i;
/* 0 (fine) to 1 (spam). 0.5 and over is held back. The reasons are kept so a moderator can see why. */
export function spamScore({text='',url=''}={}){
  const why=[];let s=0;const t=String(text),links=(t.match(/https?:\/\//gi)||[]).length;
  if(links>1){s+=.3;why.push('several links in the note')}
  if(SPAMMY.test(t)||SPAMMY.test(url)){s+=.6;why.push('advertising words')}
  if(t.length>12&&t.replace(/[^A-Z]/g,'').length/t.replace(/[^A-Za-z]/g,'').length>.7){s+=.2;why.push('mostly capitals')}
  if(/(.)\1{7,}/.test(t)){s+=.2;why.push('repeated characters')}
  if(t.length>600){s+=.2;why.push('very long')}
  let u=null;try{u=new URL(url)}catch(e){}
  if(url&&(!u||u.protocol!=='https:')){s+=.6;why.push('not a secure web link')}
  else if(u){if(SHORTENERS.test(u.hostname.replace(/^www\./,''))){s+=.5;why.push('link shortener hides the destination')}
    if(/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)){s+=.5;why.push('bare network address')}
    if(u.username||u.password){s+=.5;why.push('sign-in details in the link')}}
  return{score:Math.min(1,+s.toFixed(2)),why,held:s>=.5}}
/* a person's own position is only ever kept to about 11 km */
export const coarse=(lat,lon)=>[Math.round(lat*10)/10,Math.round(lon*10)/10];

/* Removes everything that can carry a location or a device name from a photo before it leaves the phone:
   JPEG: the EXIF/XMP (APP1), IPTC (APP13), other APPn notes, and comments. PNG: the eXIf and text chunks.
   Returns {bytes, removed, type}. A file that is neither is refused (returns null). */
export function stripExif(input){
  const b=input instanceof Uint8Array?input:new Uint8Array(input);let removed=0;
  if(b[0]===0xFF&&b[1]===0xD8){const out=[b.subarray(0,2)];let i=2;
    while(i+4<=b.length){if(b[i]!==0xFF)return null;const m=b[i+1];
      if(m===0xDA){out.push(b.subarray(i));i=b.length;break}                                  // image data: the rest is pixels
      if(m===0xD9||(m>=0xD0&&m<=0xD7)||m===0x01){out.push(b.subarray(i,i+2));i+=2;continue}
      const len=(b[i+2]<<8)|b[i+3];if(len<2||i+2+len>b.length)return null;
      const keep=!(m===0xFE||(m>=0xE1&&m<=0xEF));                                             // APP0 (JFIF) stays, APP1 to APP15 and comments go
      if(keep)out.push(b.subarray(i,i+2+len));else removed++;i+=2+len}
    return{bytes:join(out),removed,type:'image/jpeg'}}
  if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47){const out=[b.subarray(0,8)];let i=8;
    while(i+12<=b.length){const len=((b[i]<<24)|(b[i+1]<<16)|(b[i+2]<<8)|b[i+3])>>>0,type=String.fromCharCode(b[i+4],b[i+5],b[i+6],b[i+7]);if(i+12+len>b.length)return null;
      if(/^(eXIf|tEXt|iTXt|zTXt|tIME)$/.test(type))removed++;else out.push(b.subarray(i,i+12+len));i+=12+len}
    return{bytes:join(out),removed,type:'image/png'}}
  return null}
const join=parts=>{const n=parts.reduce((s,p)=>s+p.length,0),o=new Uint8Array(n);let at=0;for(const p of parts){o.set(p,at);at+=p.length}return o};

/* ───────── cache: a pool is kept for ten minutes, and the last copy is shown when the network is gone ───────── */
export const POOL_TTL=10*60e3,POOL_KEEP=20;
export function cachePut(store,id,items,now=Date.now()){const idx=cacheIndex(store).filter(k=>k!==id);idx.unshift(id);
  for(const old of idx.splice(POOL_KEEP))store.removeItem('allglobe.pool.'+old);
  try{store.setItem('allglobe.pool.'+id,JSON.stringify({at:now,items}));store.setItem('allglobe.pool',JSON.stringify(idx))}catch(e){}}
export function cacheGet(store,id,now=Date.now()){try{const c=JSON.parse(store.getItem('allglobe.pool.'+id));if(!c||!Array.isArray(c.items))return null;return{...c,fresh:now-c.at<POOL_TTL}}catch(e){return null}}
const cacheIndex=store=>{try{const a=JSON.parse(store.getItem('allglobe.pool'));return Array.isArray(a)?a:[]}catch(e){return[]}};

/* ───────── where the content comes from ─────────
   Everything below is an agency's own public feed or picture, a satellite view in the public domain, a freely licensed
   photo with its author and licence, or a link out. Nothing is copied to AllGlobe's servers. */
const day=ts=>new Date(ts).toISOString().slice(0,10),D=864e5;
const PD_US='Public domain (U.S. Government work)';
export const CHANNELS={nasa:{id:'UCLA_DiR1FfKNvjuUpBHmylQ',name:'NASA'},usgs:{id:'UCeXH8GZyV3sVqAr45AvupOA',name:'USGS'},noaa:{id:'UCe9IxQeBttZIYl5c43ycf9g',name:'NOAA'}};
const inUS=(lat,lon)=>lat>17&&lat<72&&lon>-170&&lon<-64;

/* content that needs no request to list: the links are worked out from the event itself */
export function staticItems(ev,{now=Date.now(),saver=false}={}){
  const out=[],half={earthquake:1.5,wildfire:1,volcano:1,flood:1.5,cyclone:6,weather:3}[ev.type]||2,px=saver?320:640;
  const box=`${(ev.lat-half).toFixed(3)},${(ev.lon-half).toFixed(3)},${(ev.lat+half).toFixed(3)},${(ev.lon+half).toFixed(3)}`;
  const layers='VIIRS_NOAA20_CorrectedReflectance_TrueColor'+(ev.type==='wildfire'?',VIIRS_NOAA20_Thermal_Anomalies_375m_All':'')+',Coastlines_15m';
  const snap=(d,w)=>`https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&TIME=${d}&BBOX=${box}&CRS=EPSG:4326&LAYERS=${layers}&FORMAT=image/jpeg&WIDTH=${w}&HEIGHT=${w}`;
  const view=d=>`https://worldview.earthdata.nasa.gov/?v=${(ev.lon-half*2).toFixed(2)},${(ev.lat-half).toFixed(2)},${(ev.lon+half*2).toFixed(2)},${(ev.lat+half).toFixed(2)}&t=${d}`;
  if(Math.abs(ev.lat)<82&&['earthquake','wildfire','volcano','flood','cyclone','weather','natural'].includes(ev.type)){
    const y=day(now-D);                                   // yesterday is the newest day NASA has finished stitching
    out.push({id:'wv-'+y,tab:'photos',kind:'science',media:'image',scope:'area',lat:ev.lat,lon:ev.lon,ts:Date.parse(y+'T18:00Z'),title:`From orbit on ${y}${ev.type==='wildfire'?', with heat detections in red':''}`,
      text:'The area as the NOAA-20 satellite saw it. Cloud can hide the ground.',thumb:snap(y,320),src:snap(y,px*2),href:view(y),source:'NASA Worldview (GIBS)',license:'Public domain (NASA)'});
    if(ev.start&&now-ev.start>2*D&&now-ev.start<400*D){const b=day(ev.start-D);
      out.push({id:'wv-'+b,tab:'photos',kind:'science',media:'image',scope:'area',lat:ev.lat,lon:ev.lon,ts:Date.parse(b+'T18:00Z'),title:`From orbit on ${b}, the day before it began`,
        text:'For comparison with the newer view.',thumb:snap(b,320),src:snap(b,px*2),href:view(b),source:'NASA Worldview (GIBS)',license:'Public domain (NASA)'})}}
  /* geostationary weather satellites: a new picture every 5 to 10 minutes */
  if(['cyclone','weather','wildfire','volcano','flood'].includes(ev.type)&&Math.abs(ev.lat)<65){
    const lower48=ev.lat>24&&ev.lat<50&&ev.lon>-125&&ev.lon<-66,east=ev.lon>-105&&ev.lon<-15,west=ev.lon<=-105||ev.lon>165;
    if(east||west){const sat=east?'GOES19':'GOES18',name=east?'GOES-East':'GOES-West',sec=lower48?'CONUS':'FD',base=`https://cdn.star.nesdis.noaa.gov/${sat}/ABI/${sec}/GEOCOLOR/`;
      out.push({id:'goes-'+sat+sec,tab:'live',kind:'official',media:'live',scope:'area',status:'updating',refresh:300,title:`${name} satellite, ${lower48?'continental U.S.':'full disk'}`,
        text:`A new picture about every ${lower48?5:10} minutes.`,thumb:base+(lower48?'625x375.jpg':'339x339.jpg'),src:base+(saver?(lower48?'625x375.jpg':'678x678.jpg'):(lower48?'1250x750.jpg':'1808x1808.jpg')),
        href:`https://www.star.nesdis.noaa.gov/GOES/${lower48?'conus':'fulldisk'}.php?sat=${east?'G19':'G18'}`,source:'NOAA NESDIS / STAR',license:PD_US})}}
  /* agency broadcasts, through YouTube's own player. Nothing here says they are on air: the player shows whether they are. */
  const live=(c,why)=>out.push({id:'yt-'+c,tab:'live',kind:'official',media:'live',scope:'area',status:'unknown',title:`${CHANNELS[c].name} live broadcast`,text:why,
    embed:`https://www.youtube-nocookie.com/embed/live_stream?channel=${CHANNELS[c].id}`,href:`https://www.youtube.com/channel/${CHANNELS[c].id}/live`,source:CHANNELS[c].name+' on YouTube',license:'Shown in YouTube\u2019s player'});
  if(ev.type==='spacecraft'||ev.type==='launch')live('nasa','NASA streams launches, spacewalks, and views from the station. It only plays while NASA is on air.');
  if(ev.type==='volcano'&&/k[iī]lauea|mauna loa|hawai/i.test(ev.title))live('usgs','The Hawaiian Volcano Observatory streams the summit during eruptions. It only plays while USGS is on air.');
  /* the agency's own page for the event, and the reports others have filed for it */
  for(const s of ev.sources||[])if(s.url)out.push({id:'rec-'+s.feed,tab:'updates',kind:'official',media:'link',scope:'event',ts:s.start||0,title:`${s.agency}: official record`,
    text:s.title+(s.severity!=null&&ev.type==='earthquake'?` (magnitude ${s.severity.toFixed(1)})`:''),href:s.url,source:s.agency,license:'Link to the source'});
  return out}

/* content that takes a request. fetchJson(url) must return parsed JSON or throw. Each source fails on its own. */
export async function fetchItems(ev,{fetchJson,now=Date.now(),saver=false,radar}={}){
  const jobs=[],src=f=>ev.sources.find(s=>s.feed===f),ok=u=>/^https:\/\//i.test(u||'');
  /* USGS: the maps and the revisions for one earthquake */
  const usgs=src('quakes');
  if(usgs&&/^[a-z]{2}[a-z0-9]{4,}$/i.test(usgs.sourceId))jobs.push((async()=>{
    const j=await fetchJson(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail/${usgs.sourceId}.geojson`),p=j.properties,P=p.products||{},page=p.url||usgs.url,out=[];
    const pic=(prod,file,title,text)=>{const pr=P[prod]?.[0],c=pr?.contents?.[file];if(c&&ok(c.url))out.push({id:'usgs-'+prod+'-'+file,tab:'photos',kind:'official',media:'image',scope:'event',ts:+pr.updateTime||p.updated,title,text,thumb:c.url,src:c.url,href:`${page}/${prod==='losspager'?'pager':prod}`,source:'USGS',license:PD_US})};
    pic('shakemap','download/intensity.jpg','ShakeMap: how hard the ground shook','Estimated shaking intensity around the epicenter.');
    pic('dyfi',`${usgs.sourceId}_ciim_geo.jpg`,'Did You Feel It? map','Intensity worked out from reports people sent to USGS.');
    pic('losspager','exposure.png','PAGER: people exposed to shaking','How many people felt each level of shaking.');
    pic('ground-failure','jessee_2018.png','Landslide estimate','Where landslides were likely, from a USGS model.');
    const names={shakemap:'ShakeMap',dyfi:'Did You Feel It? map',losspager:'PAGER impact estimate','ground-failure':'Landslide and liquefaction estimate','moment-tensor':'Fault solution',origin:'Location and magnitude',finite_fault:'Rupture model'};
    for(const[k,n]of Object.entries(names)){const pr=P[k]?.[0];if(pr)out.push({id:'usgs-upd-'+k,tab:'updates',kind:'official',media:'text',scope:'event',ts:+pr.updateTime,title:`${n} ${k==='origin'?'reviewed':'published'}`,text:k==='origin'?`Magnitude ${(+p.mag).toFixed(1)}. Status: ${p.status}.`:'',href:`${page}/${k==='losspager'?'pager':k==='origin'?'origin/detail':k}`,source:'USGS',license:PD_US})}
    if(p.tsunami)out.push({id:'usgs-tsunami',tab:'updates',kind:'official',media:'text',scope:'event',safety:true,ts:p.time,title:'Tsunami information was issued for this earthquake',text:'Check tsunami.gov for whether a warning, an advisory, or no threat applies to your coast.',href:'https://www.tsunami.gov/',source:'NOAA Tsunami Warning Centers',license:PD_US});
    if(p.alert)out.push({id:'usgs-pager',tab:'updates',kind:'official',media:'text',scope:'event',ts:p.updated,title:`PAGER alert level: ${p.alert}`,text:'An estimate of deaths and losses, from green (little) to red (severe).',href:`${page}/pager`,source:'USGS',license:PD_US});
    out.push({id:'usgs-dyfi-form',tab:'updates',kind:'official',media:'link',scope:'event',ts:0,title:'Felt it? Tell USGS',text:p.felt?`${p.felt} people have reported so far.`:'Your report helps map the shaking.',href:`${page}/tellus`,source:'USGS',license:'Link to the source'});
    return out})());
  /* National Weather Service: the bulletin itself, which carries the safety instructions */
  const nws=src('alerts');
  if(nws&&/^https:\/\/api\.weather\.gov\/alerts\//.test(nws.sourceId))jobs.push((async()=>{
    const a=(await fetchJson(nws.sourceId)).properties,out=[],page=ok(a['@id'])?a['@id']:nws.sourceId;
    if(a.instruction)out.push({id:'nws-do',tab:'updates',kind:'official',media:'text',scope:'event',safety:true,ts:Date.parse(a.sent)||0,title:'What to do',text:a.instruction,href:page,source:a.senderName||'National Weather Service',license:PD_US});
    out.push({id:'nws-text',tab:'updates',kind:'official',media:'text',scope:'event',safety:/warning/i.test(a.event||''),ts:Date.parse(a.sent)||0,title:a.headline||a.event,text:[a.areaDesc,a.description].filter(Boolean).join('\n\n'),href:page,source:a.senderName||'National Weather Service',license:PD_US});
    return out})());
  /* the nearest weather radar, for anything the weather drives */
  if(radar&&inUS(ev.lat,ev.lon)&&['weather','cyclone','flood','wildfire'].includes(ev.type))jobs.push((async()=>{
    const near=(await radar()).map(s=>({...s,d:km(ev.lat,ev.lon,s.lat,s.lon)})).sort((a,b)=>a.d-b.d)[0];if(!near||near.d>300)return[];
    const base=`https://radar.weather.gov/ridge/standard/${near.id}_`;
    return[{id:'radar-'+near.id,tab:'live',kind:'official',media:'live',scope:'area',status:'updating',refresh:240,lat:near.lat,lon:near.lon,title:`Weather radar: ${near.name} (${near.id})`,text:'The last hour of radar, replayed. A new scan every few minutes.',
      thumb:base+'0.gif',src:saver?base+'0.gif':base+'loop.gif',href:`https://radar.weather.gov/station/${near.id}/standard`,source:'NOAA / National Weather Service',license:PD_US}]})());
  /* volcano observatories: the notice and the observatory's photo */
  const vol=src('volcanoes');
  if(vol?.raw){if(ok(vol.raw.notice))jobs.push(Promise.resolve([{id:'hans-notice',tab:'updates',kind:'official',media:'link',scope:'event',safety:true,ts:vol.start,title:'Current observatory notice',text:'The volcano observatory\u2019s own statement on activity and hazards.',href:vol.raw.notice,source:'USGS Volcano Hazards Program',license:PD_US}]));
    if(ok(vol.raw.img))jobs.push(Promise.resolve([{id:'hans-img',tab:'photos',kind:'official',media:'image',scope:'area',ts:0,lat:ev.lat,lon:ev.lon,title:ev.title,text:'A USGS photograph of the volcano. It may be older than this event.',thumb:vol.raw.img,src:vol.raw.img,href:vol.url||'https://www.usgs.gov/programs/VHP',source:'USGS Volcano Hazards Program',license:PD_US}]))}
  /* freely licensed photographs taken nearby, each with its author and licence. They show the place, not always the event. */
  if(!saver&&['earthquake','wildfire','volcano','flood','cyclone','natural'].includes(ev.type))jobs.push((async()=>{
    const j=await fetchJson(`https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${ev.lat.toFixed(4)}%7C${ev.lon.toFixed(4)}&ggsradius=10000&ggslimit=12&ggsnamespace=6&prop=imageinfo%7Ccoordinates&iiprop=url%7Cextmetadata%7Cmime&iiurlwidth=320&format=json&origin=*`);
    return Object.values(j.query?.pages||{}).map(p=>{const ii=p.imageinfo?.[0],m=ii?.extmetadata||{},lic=m.LicenseShortName?.value,who=text(m.Artist?.value).slice(0,80),c=p.coordinates?.[0];
      if(!ii||!/^image\/(jpeg|png)$/.test(ii.mime||'')||!lic||!ok(ii.thumburl)||/^File:ISS\d+-E-/.test(p.title))return null;   // astronaut frames are tagged to the ground point below the station, not to a place
      const taken=Date.parse((m.DateTimeOriginal?.value||'').replace(' ','T'))||0,since=taken&&ev.start&&taken>=ev.start;
      return{id:'commons-'+p.pageid,tab:'photos',kind:'reference',media:'image',scope:'area',ts:taken,lat:c?.lat,lon:c?.lon,title:text(m.ObjectName?.value||p.title.replace(/^File:|\.\w+$/g,'')).slice(0,90),
        text:since?'Taken nearby since this event began.':`A photograph of this area${taken?', taken '+day(taken):''}. It does not show this event.`,thumb:ii.thumburl,src:ii.url,href:ii.descriptionurl,
        source:`Wikimedia Commons${who?' · '+who:''}`,license:lic}}).filter(Boolean)})());
  const done=await Promise.allSettled(jobs),failed=done.filter(r=>r.status==='rejected').length;
  return{items:done.flatMap(r=>r.status==='fulfilled'?r.value:[]),failed}}
const text=h=>String(h||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();

/* the whole pool for one event: listed content, fetched content, and whatever the server holds for it */
export async function buildPool(ev,opt={}){
  const fixed=staticItems(ev,opt);let got={items:[],failed:0};
  if(opt.fetchJson)got=await fetchItems(ev,opt);
  return{items:clean([...fixed,...got.items,...(opt.extra||[])]),failed:got.failed}}
export const TABS=[['live','Live'],['photos','Photos'],['videos','Videos'],['updates','Updates'],['discuss','Discuss']];
