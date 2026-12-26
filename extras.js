// Map, live park times, weather, countdown, euro converter and starter packing list.
const PARKS=[
  {id:'dae968d5-630d-4719-8b06-3d107e944401',name:'Disneyland Park'},
  {id:'ca888437-ebb4-4d50-aed2-d227f7096968',name:'Disney Adventure World'}
];
const API='https://api.themeparks.wiki/v1/entity/';
const $=id=>document.getElementById(id);
const PLACEHOLDER=[48.86872,2.781826]; // the feed uses this spot when it has no real location
let places=[],live={},hours={},liveAt=0,liveError=false,liveBusy=null,map=null,layer=null,pinLayer=null,meLayer=null,pinMode=false,kind='ATTRACTION';
const cacheGet=(k,maxMs)=>{try{const c=JSON.parse(localStorage.getItem(k));return c&&Date.now()-c.t<maxMs?c.d:null}catch(e){return null}};
const cacheSet=(k,d)=>{try{localStorage.setItem(k,JSON.stringify({t:Date.now(),d}))}catch(e){}};
async function getJSON(url){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
  try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}
}
const tidy=n=>String(n).replace(/[®™©"*]/g,'').replace(/,? presented by .*$/i,'').trim();
const sameName=(a,b)=>tidy(a).toLowerCase()===tidy(b).toLowerCase();
const onWishlist=n=>db.rides.some(r=>sameName(r.name,n));

async function loadPlaces(){
  if(places.length)return;
  let list=cacheGet('dlp-places',864e5);
  if(!list){
    try{
      const got=await Promise.all(PARKS.map(p=>getJSON(API+p.id+'/children')));
      list=[];
      got.forEach((d,i)=>d.children.forEach(c=>{
        const la=c.location?.latitude,ln=c.location?.longitude,name=tidy(c.name);
        if(/reserved viewing|performing arts/i.test(name)||list.some(x=>x.name===name&&x.park===PARKS[i].name))return;
        const real=la&&ln&&!(la===PLACEHOLDER[0]&&ln===PLACEHOLDER[1])&&!/parade|cavalcade/i.test(name);
        list.push({id:c.id,name,type:c.entityType,park:PARKS[i].name,la:real?la:null,ln:real?ln:null});
      }));
      cacheSet('dlp-places',list);
    }catch(e){list=cacheGet('dlp-places',Infinity)||[]}
  }
  places=list;
  const opts=t=>[...new Set(places.filter(p=>p.type===t).map(p=>p.name))].sort().map(n=>`<option value="${esc(n)}">`).join('');
  $('rideNames').innerHTML=opts('ATTRACTION');$('foodNames').innerHTML=opts('RESTAURANT');
}
function loadLive(force){
  if(liveBusy)return liveBusy;
  if(!force&&Date.now()-liveAt<240000)return Promise.resolve();
  liveBusy=(async()=>{
    try{
      const [a,b]=await Promise.all([Promise.all(PARKS.map(p=>getJSON(API+p.id+'/live'))),Promise.all(PARKS.map(p=>getJSON(API+p.id+'/schedule').catch(()=>null)))]);
      live={};a.forEach(d=>d.liveData.forEach(x=>live[x.id]=x));
      b.forEach((d,i)=>{if(d)hours[PARKS[i].name]=d.schedule});
      liveAt=Date.now();liveError=false;
    }catch(e){liveError=true}
    liveBusy=null;
  })();
  return liveBusy;
}
const parisDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris'}).format(new Date());
const clock=s=>s.slice(11,16);
function waitOf(p){
  const x=live[p.id];if(!x)return null;
  if(x.status==='DOWN')return{text:'Stopped for now',cls:'off'};
  if(x.status==='REFURBISHMENT')return{text:'Closed for works',cls:'off'};
  if(x.status!=='OPERATING')return{text:'Closed',cls:'off'};
  const m=x.queue?.STANDBY?.waitTime;
  return m==null?{text:'Open',cls:'ok'}:{text:m+' min',mins:m,cls:m<=20?'ok':m<=45?'mid':'busy'};
}
const nextShows=x=>(x?.showtimes||[]).filter(s=>new Date(s.startTime)>new Date()).map(s=>clock(s.startTime));

/* ---------- Live times ---------- */
async function showLive(force){
  if(!liveAt)$('liveNote').textContent='Getting the latest times…';
  await Promise.all([loadPlaces(),loadLive(force)]);renderLive();if(map)drawPlaces();
}
function renderLive(){
  $('liveNote').textContent=liveError?(liveAt?'Could not refresh. Showing times from '+new Date(liveAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+'.':'Live times are not available right now. Try again in a few minutes.'):liveAt?'Updated '+new Date(liveAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+'. Show times are Paris time.':'';
  if(!liveAt){$('liveBoard').innerHTML='';return}
  const only=$('liveWish').checked;
  $('liveBoard').innerHTML=PARKS.map(p=>{
    const today=(hours[p.name]||[]).filter(h=>h.date===parisDay()),open=today.find(h=>h.type==='OPERATING');
    const rides=places.filter(x=>x.park===p.name&&x.type==='ATTRACTION'&&waitOf(x)&&(!only||onWishlist(x.name))).map(x=>({...x,w:waitOf(x)})).sort((a,b)=>(a.w.cls==='off')-(b.w.cls==='off')||(b.w.mins??-1)-(a.w.mins??-1)||a.name.localeCompare(b.name));
    const shows=places.filter(x=>x.park===p.name&&x.type==='SHOW').map(x=>({...x,t:nextShows(live[x.id])})).filter(x=>x.t.length).sort((a,b)=>a.t[0].localeCompare(b.t[0]));
    return `<div class="card"><h3>${esc(p.name)}</h3><p class="muted parkhours">${open?`Open today ${clock(open.openingTime)} to ${clock(open.closingTime)}`:'No opening hours listed for today'}</p>${rides.length?rides.map(r=>`<div class="wait"><span>${onWishlist(r.name)?'<b class="star" title="On the wishlist">★</b> ':''}${esc(r.name)}</span><b class="pill ${r.w.cls}">${r.w.text}</b></div>`).join(''):`<div class="empty">${only?'Nothing from your wishlist in this park yet.':'No ride times listed.'}</div>`}${!only&&shows.length?`<h4>Still to come today</h4>${shows.map(s=>`<div class="wait"><span>${esc(s.name)}</span><span class="muted">${s.t.slice(0,3).join(', ')}</span></div>`).join('')}`:''}</div>`;
  }).join('');
}

/* ---------- Map ---------- */
async function showMap(){
  if(!window.L){$('mapNote').textContent='The map could not load. Refresh and try again.';return}
  if(!map){
    map=L.map('mapBox',{zoomControl:false}).setView([48.8695,2.7772],15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    L.control.zoom({position:'bottomright'}).addTo(map);
    layer=L.layerGroup().addTo(map);pinLayer=L.layerGroup().addTo(map);meLayer=L.layerGroup().addTo(map);
    map.on('click',e=>{if(pinMode)addPin(e.latlng.lat,e.latlng.lng)});
  }
  setTimeout(()=>map.invalidateSize(),60);
  drawPins();
  await Promise.all([loadPlaces(),loadLive()]);
  if(!places.length)$('mapNote').textContent='Ride positions are not available right now, but the map and your own pins still work.';
  drawPlaces();
}
const dirLink=(la,ln)=>`https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=walking`;
function drawPlaces(){
  layer.clearLayers();
  const q=$('mapSearch').value.trim().toLowerCase();
  const hits=places.filter(p=>p.la&&(q?p.name.toLowerCase().includes(q):kind==='WISH'?onWishlist(p.name):p.type===kind));
  hits.forEach(p=>{
    const w=p.type==='ATTRACTION'?waitOf(p):null,wish=onWishlist(p.name),label=wish?'★':w?.mins!=null?w.mins:p.type==='RESTAURANT'?'🍴':p.type==='SHOW'?'♪':'';
    const shows=p.type==='SHOW'?nextShows(live[p.id]).slice(0,3).join(', '):'';
    const btn=p.type==='ATTRACTION'?(wish?'<span>★ On the wishlist</span>':`<button class="btn small" onclick="wishFromMap('${p.id}')">Add to wishlist</button>`):p.type==='RESTAURANT'?`<button class="btn small" onclick="foodFromMap('${p.id}')">Add to dining</button>`:'';
    L.marker([p.la,p.ln],{title:p.name,icon:L.divIcon({className:'',html:`<div class="mk ${p.type} ${w?w.cls:''}">${label}</div>`,iconSize:[30,30],iconAnchor:[15,15]})})
      .bindPopup(`<strong>${esc(p.name)}</strong><br><small>${esc(p.park)}</small>${w?`<br>Queue: <b>${w.text}</b>`:''}${shows?`<br>Next: <b>${shows}</b>`:''}<div class="pop">${btn}<a href="${dirLink(p.la,p.ln)}" target="_blank" rel="noopener">Directions</a></div>`).addTo(layer);
  });
  if(places.length)$('mapNote').textContent=!hits.length?(kind==='WISH'&&!q?'Nothing on the wishlist yet. Tap a ride and choose Add to wishlist.':'Nothing found.'):kind==='ATTRACTION'&&!q?'Numbers are the queue in minutes. Tap one for details.':'Tap a marker for details.';
  if(q&&hits.length)map.fitBounds(hits.map(p=>[p.la,p.ln]),{maxZoom:18,padding:[40,40]});
}
function setKind(k,b){kind=k;$('mapSearch').value='';document.querySelectorAll('#mapKinds button').forEach(x=>x.classList.toggle('active',x===b));drawPlaces()}
function wishFromMap(id){const p=places.find(x=>x.id===id);if(!p||onWishlist(p.name))return;db.rides.push({id:Date.now()+Math.random(),name:p.name,priority:'Must do',family:'Everyone',park:p.park,done:false});persist();map.closePopup();drawPlaces()}
function foodFromMap(id){const p=places.find(x=>x.id===id);if(!p)return;db.food.push({id:Date.now()+Math.random(),name:p.name,when:'',family:'Everyone',status:'Idea'});persist();map.closePopup();$('mapNote').textContent=p.name+' added to Food & dining.'}
function togglePin(on){pinMode=on??!pinMode;$('pinBtn').textContent=pinMode?'Cancel':'Drop a pin';$('mapBox').classList.toggle('pinning',pinMode);if(pinMode)$('mapNote').textContent='Tap the map where you want the pin.'}
function addPin(la,ln,suggest=''){togglePin(false);const name=(prompt('What is this place?',suggest)||'').trim();if(!name)return;db.pins.push({id:Date.now()+Math.random(),name,la,ln});persist();$('mapNote').textContent=name+' pinned.'}
function drawPins(){
  if(pinLayer){pinLayer.clearLayers();db.pins.forEach(p=>L.marker([p.la,p.ln],{title:p.name,zIndexOffset:500,icon:L.divIcon({className:'',html:'<div class="mk PIN">⚑</div>',iconSize:[32,32],iconAnchor:[16,16]})}).bindPopup(`<strong>${esc(p.name)}</strong><div class="pop"><a href="${dirLink(p.la,p.ln)}" target="_blank" rel="noopener">Directions</a></div>`).addTo(pinLayer))}
  $('pinList').innerHTML=db.pins.length?db.pins.map(p=>`<div class="item"><div class="grow"><strong>${esc(p.name)}</strong></div><button class="btn ghost small" onclick="goPin(${p.id})">Show</button><button class="btn ghost small" onclick="remove('pins',${p.id})">Remove</button></div>`).join(''):'<div class="empty">No pins yet. Find your hotel above, or drop a pin for a meeting point.</div>';
}
function goPin(id){const p=db.pins.find(x=>x.id===id);if(p&&map){map.setView([p.la,p.ln],17);$('mapBox').scrollIntoView({block:'center',behavior:'smooth'})}}
async function findPlace(e){
  e.preventDefault();const q=$('placeQuery').value.trim(),box=$('placeResults');if(!q)return;box.innerHTML='<p class="muted">Searching…</p>';
  let r=null;
  try{r=(await getJSON('https://photon.komoot.io/api/?limit=5&lat=48.87&lon=2.78&q='+encodeURIComponent(q))).features.map(f=>({name:f.properties.name||q,where:[f.properties.street,f.properties.city,f.properties.country].filter(Boolean).join(', '),la:f.geometry.coordinates[1],ln:f.geometry.coordinates[0]}))}
  catch(_){try{r=(await getJSON('https://nominatim.openstreetmap.org/search?format=json&limit=5&q='+encodeURIComponent(q))).map(x=>({name:x.name||q,where:x.display_name,la:+x.lat,ln:+x.lon}))}catch(_){}}
  window.found=r||[];
  box.innerHTML=r?(r.length?r.map((x,i)=>`<div class="item"><div class="grow"><strong>${esc(x.name)}</strong><small>${esc(x.where)}</small></div><button class="btn small" onclick="pinFound(${i})">Pin it</button></div>`).join(''):'<p class="muted">Nothing found. Try adding the town, such as Chessy or Paris.</p>'):'<p class="muted">Search is not working right now. You can still drop a pin by hand.</p>';
}
function pinFound(i){const x=found[i];map.setView([x.la,x.ln],16);addPin(x.la,x.ln,x.name);$('placeResults').innerHTML='';$('placeQuery').value=''}
function findMe(){
  if(!navigator.geolocation){$('mapNote').textContent='This device cannot share its location.';return}
  $('mapNote').textContent='Finding you…';
  navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.latitude,p.coords.longitude];meLayer.clearLayers();L.circleMarker(ll,{radius:9,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1}).bindPopup('You are here').addTo(meLayer);map.setView(ll,17);$('mapNote').textContent='The blue dot is you. Only this device can see it.'},()=>{$('mapNote').textContent='Could not get your location. Check that location is allowed for this site.'},{enableHighAccuracy:true,timeout:15000});
}
function showParks(){map.setView([48.8695,2.7772],15);map.closePopup()}

/* ---------- Overview: countdown and weather ---------- */
function renderCountdown(){
  const a=db.details?.arrival,b=$('statTwo'),l=$('statTwoLabel');
  if(!a){b.textContent='1';l.textContent='Big family';return}
  const n=Math.round((Date.parse(a+'T00:00Z')-Date.parse(new Date().toLocaleDateString('en-CA')+'T00:00Z'))/864e5);
  b.textContent=n>0?n:n===0?'Today!':'✦';l.textContent=n>0?(n===1?'Day to go':'Days to go'):n===0?'We are off':'Trip started';
}
const SKY=c=>c===0?['☀️','Sunny']:c<=2?['🌤️','Some cloud']:c===3?['☁️','Cloudy']:c<=48?['🌫️','Fog']:c<=57?['🌦️','Drizzle']:c<=67?['🌧️','Rain']:c<=77?['🌨️','Snow']:c<=82?['🌧️','Showers']:c<=86?['🌨️','Snow showers']:['⛈️','Thunder'];
async function loadWeather(){
  let d=cacheGet('dlp-weather',36e5);
  try{if(!d){d=(await getJSON('https://api.open-meteo.com/v1/forecast?latitude=48.8705&longitude=2.7765&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FParis&forecast_days=7')).daily;cacheSet('dlp-weather',d)}}
  catch(e){$('weather').innerHTML='<p class="muted">The forecast is not available right now.</p>';return}
  $('weather').innerHTML=d.time.map((t,i)=>{const s=SKY(d.weather_code[i]);return `<div class="day"><b>${new Date(t+'T12:00Z').toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'})}</b><span class="sky" role="img" aria-label="${s[1]}">${s[0]}</span><b>${Math.round(d.temperature_2m_max[i])}°</b><small>${Math.round(d.temperature_2m_min[i])}°</small><small>${d.precipitation_probability_max[i]??0}% rain</small></div>`}).join('');
}

/* ---------- Budget: euros ---------- */
let rate=null;
async function loadRate(){
  const c=cacheGet('dlp-rate',432e5);
  try{rate=c||(await getJSON('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=GBP'));if(!c)cacheSet('dlp-rate',rate)}catch(e){rate=cacheGet('dlp-rate',Infinity)}
  $('rateNote').textContent=rate?`€1 = £${rate.rates.GBP.toFixed(3)} (${new Date(rate.date+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'})}). Your card may charge a little more.`:'The exchange rate is not available right now.';convert();
}
function convert(){const e=Number($('euros').value);$('pounds').textContent=rate&&e>0?gbp(e*rate.rates.GBP):'£0.00'}
function useEuros(){const e=Number($('euros').value);if(!rate||!(e>0))return;$('costAmount').value=(e*rate.rates.GBP).toFixed(2);$('costName').focus()}

/* ---------- Packing ---------- */
const BASICS=['Passports','Travel insurance details','Park tickets and hotel booking','European plug adaptors','Phone chargers and power banks','Warm coats, hats and gloves','Waterproofs or ponchos','Comfy walking shoes','Refillable water bottles','Medicines and plasters','Snacks for the queues'];
function addBasics(){const add=BASICS.filter(n=>!db.packing.some(p=>sameName(p.name,n)));if(!add.length){alert('Those are all on the list already.');return}add.forEach(name=>db.packing.push({id:Date.now()+Math.random(),name,family:'Shared',done:false}));persist()}

function renderWho(){$('whosGoing').textContent=db.people.length?db.people.map(p=>p.name).join(', '):'All in it together.'}
function renderExtras(){renderWho();renderCountdown();drawPins();if(liveAt)renderLive();if(map&&places.length)drawPlaces()}
function onTab(name){if(name==='map')showMap();if(name==='live')showLive();if(name==='budget'&&!rate)loadRate();if(['rides','people','dining'].includes(name))loadPlaces()}
$('rideName').addEventListener('change',()=>{const p=places.find(x=>sameName(x.name,v('rideName')));if(p)$('ridePark').value=p.park});
setInterval(()=>{if(document.hidden)return;if(!$('live').classList.contains('hidden'))showLive();else if(!$('map').classList.contains('hidden')&&map)loadLive().then(drawPlaces)},60000);
renderExtras();loadWeather();
