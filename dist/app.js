/* 지도: Leaflet / 공개 위치: OpenStreetMap contributors (ODbL) */
const $ = id => document.getElementById(id);
const KEY = 'gildam-simple-v1';
let saved = { bins: [], full: {} }, map, cluster, selected, selectionMarker, origin, userMarker;
let activeType = 'all', limit = 20, toastTimer, markers = new Map();
try { const data = JSON.parse(localStorage.getItem(KEY)); if (data && Array.isArray(data.bins) && data.full && typeof data.full === 'object') saved = data; } catch {}
saved.types = saved.types && typeof saved.types === 'object' ? saved.types : {};
const valid = b => b && Number.isFinite(b.lat) && Number.isFinite(b.lng) && b.lat >= 33 && b.lat <= 39 && b.lng >= 124 && b.lng <= 132;
saved.bins = saved.bins.filter(valid);
const basic = (window.BIN_DATA?.bins || []).filter(valid).map(b => ({ ...b, type: '확인 필요', source: 'OpenStreetMap · 야외 여부 확인 필요', date: window.BIN_DATA.date }));
basic.forEach(b => { if(['일반','재활용','담배꽁초'].includes(saved.types[b.id])) b.type=saved.types[b.id]; });
const allBins = () => [...basic, ...saved.bins];
const escapeText = (tag, text, className) => { const el = document.createElement(tag); el.textContent = text; if(className) el.className = className; return el; };
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 5500); }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(saved)); return true; } catch { toast('저장 공간이 부족하거나 저장이 차단됐어요. 이번 화면에만 반영됩니다. 내보내기로 보관해 주세요.'); return false; } }
function isFull(b) { return Number(saved.full[b.id]) > Date.now(); }
function distance(a, b) { const r = Math.PI / 180, dlat = (b.lat-a.lat)*r, dlng = (b.lng-a.lng)*r; const v = Math.sin(dlat/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlng/2)**2; return 6371000*2*Math.asin(Math.min(1,Math.sqrt(v))); }
function point() { return origin || map?.getCenter() || {lat:37.5665,lng:126.978}; }
function showDistance(b) { const d = distance(point(),b); return d < 1000 ? `${Math.round(d)}m` : `${(d/1000).toFixed(1)}km`; }
function matches(b) { const q = $('search').value.trim().toLowerCase(); return (activeType === 'all' || b.type === activeType) && `${b.name} ${b.address || ''}`.toLowerCase().includes(q); }
function action(text, callback) { const btn = escapeText('button', text); btn.type = 'button'; btn.onclick = callback; return btn; }
function fullButton(b) { return action(isFull(b) ? '비워졌어요' : '가득 참 제보', () => { if(isFull(b)) delete saved.full[b.id]; else saved.full[b.id] = Date.now()+24*60*60*1000; persist(); render(); toast(isFull(b) ? '이 기기에 24시간 동안 표시돼요.' : '상태를 미확인으로 되돌렸어요.'); }); }
function popup(b) {
  const box = document.createElement('div'); box.append(escapeText('strong',b.name));
  box.append(escapeText('p', b.address || `위도 ${b.lat.toFixed(5)} · 경도 ${b.lng.toFixed(5)}`));
  box.append(escapeText('p', `${b.type} · ${isFull(b) ? '가득 참 제보 (내 기기)' : '상태 미확인'}`));
  box.append(escapeText('p', `${b.source || '내 기기 제보'}${b.date ? ' · 자료 기준 '+b.date : ''}`));
  const link = escapeText('a','카카오맵 도보 길 안내'); link.href = `https://map.kakao.com/link/to/${encodeURIComponent(b.name)},${b.lat},${b.lng}`; link.target = '_blank'; link.rel = 'noopener noreferrer'; box.append(link, fullButton(b)); return box;
}
function renderMarkers() {
  if (!map) return;
  cluster.clearLayers(); markers.clear();
  for (const b of allBins().filter(matches)) {
    const icon = L.divIcon({className:`bin-icon${isFull(b)?' full':b.local?' local':''}`,html:'♧',iconSize:[30,30],iconAnchor:[15,15]});
    const marker = L.marker([b.lat,b.lng],{icon,title:b.name}).bindPopup(() => popup(b)); cluster.addLayer(marker); markers.set(b.id,marker);
  }
}
function showBin(b) { if(!map) { toast('지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); return; } const marker = markers.get(b.id); map.setView([b.lat,b.lng],17,{animate:false}); if(marker) cluster.zoomToShowLayer(marker,()=>marker.openPopup()); }
function renderList() {
  const matching = allBins().filter(matches), bounds = map?.getBounds();
  // 검색어가 있으면 지도 밖의 등록 자료도 검색합니다.
  const bins = matching.filter(b => $('search').value.trim() || !bounds || bounds.contains([b.lat,b.lng])).sort((a,b)=>distance(point(),a)-distance(point(),b));
  $('count').textContent = bins.length.toLocaleString(); $('total').textContent = `등록 ${allBins().length.toLocaleString()}곳`;
  $('sort-note').textContent = origin ? '내 위치에서 직선거리순' : '지도 중심에서 직선거리순';
  $('scope').textContent = `${$('search').value.trim()?'전체 등록 정보 검색':'현재 지도 안'} · ${Math.min(limit,bins.length)}곳 표시 · 실제 도보 거리와 달라요`;
  $('list').replaceChildren();
  if(!bins.length) $('list').append(escapeText('p','등록된 정보가 없어요. 지도를 움직이거나 검색·종류를 바꿔 보세요.','empty'));
  for(const b of bins.slice(0,limit)) {
    const card = document.createElement('article'); card.className = 'card';
    const top = document.createElement('div'); top.className = 'card-top'; top.append(escapeText('span','♧','bin-symbol'));
    const body = document.createElement('div'); body.className = 'card-body'; body.append(escapeText('h3',b.name),escapeText('p',b.address || `위도 ${b.lat.toFixed(5)} · 경도 ${b.lng.toFixed(5)}`));
    body.append(escapeText('p',`${showDistance(b)} · ${b.type}`));
    body.append(escapeText('span',isFull(b)?'가득 참 제보':b.local?'내 기기 · 검토 전':'상태 미확인',`badge${isFull(b)?' full':''}`));
    top.append(body); card.append(top);
    const actions = document.createElement('div'); actions.className='card-actions'; actions.append(action('지도에서 보기',()=>showBin(b)),fullButton(b)); card.append(actions); $('list').append(card);
  }
  $('more').hidden = bins.length <= limit;
}
function render() { renderMarkers(); renderList(); }
try {
  map = L.map('map',{zoomControl:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView([37.5665,126.978],13); L.control.zoom({position:'topright'}).addTo(map);
  const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자'}).addTo(map);
  tiles.on('tileerror',()=>{ $('map-error').hidden=false; });
  cluster = L.markerClusterGroup({showCoverageOnHover:false,maxClusterRadius:45}); map.addLayer(cluster);
  map.on('moveend',()=>{limit=20;renderList();});
  map.on('click',e=>{ selected=e.latlng; if(selectionMarker) selectionMarker.remove(); selectionMarker=L.marker(selected).addTo(map).bindPopup('선택한 위치 · 상단의 쓰레기통 제보를 눌러 주세요').openPopup(); });
} catch { $('map-error').hidden = false; $('refresh').disabled=true; }
$('search').oninput = () => {limit=20; render();};
document.querySelectorAll('[data-type]').forEach(btn=>btn.onclick=()=>{activeType=btn.dataset.type;document.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));limit=20;render();});
const regions={seoul:[37.5665,126.978],busan:[35.1796,129.0756],daegu:[35.8714,128.6014],incheon:[37.4563,126.7052],gwangju:[35.1595,126.8526],daejeon:[36.3504,127.3845],jeju:[33.4996,126.5312]};
$('region').onchange=()=>{if(!map)return;origin=null;userMarker?.remove();if($('region').value==='all')map.fitBounds([[33.1,124.5],[38.7,131.5]],{animate:false});else map.setView(regions[$('region').value],13,{animate:false});};
$('locate').onclick=()=>{if(!navigator.geolocation){toast('위치 기능을 지원하지 않아요. 지역을 선택해 주세요.');return;} $('locate').disabled=true;navigator.geolocation.getCurrentPosition(pos=>{origin={lat:pos.coords.latitude,lng:pos.coords.longitude};if(map){userMarker?.remove();userMarker=L.circleMarker(origin,{radius:8,color:'#fff',weight:3,fillColor:'#3284da',fillOpacity:1}).addTo(map).bindPopup('내 위치');map.setView(origin,16);}renderList();$('locate').disabled=false;},()=>{toast('위치를 가져오지 못했어요. 지역을 선택하거나 지도를 움직여 주세요.');$('locate').disabled=false;},{timeout:10000,maximumAge:60000});};
$('more').onclick=()=>{limit+=20;renderList();};
$('report').onclick=()=>{if(!selected){toast('먼저 지도에서 쓰레기통이 있는 위치를 눌러 주세요.');return;}$('coordinates').textContent=`위도 ${selected.lat.toFixed(6)} · 경도 ${selected.lng.toFixed(6)}`;$('report-dialog').showModal();};
$('close').onclick=()=>$('report-dialog').close();
function duplicate(b,list) { return list.some(x=>x.type===b.type && distance(x,b)<8); }
$('report-form').onsubmit=e=>{e.preventDefault();const name=$('name').value.trim();if(!name){$('name').setCustomValidity('이름을 입력해 주세요.');$('name').reportValidity();return;}const b={id:crypto.randomUUID(),lat:selected.lat,lng:selected.lng,name,address:$('address').value.trim(),type:$('type').value,source:'시민 제보 · 검토 전',date:new Date().toISOString().slice(0,10),local:true};if(!valid(b)){toast('국내 길가 쓰레기통 위치를 선택해 주세요.');return;}if(duplicate(b,allBins())){toast('8m 이내에 같은 종류의 위치가 있어요. 기존 정보를 확인해 주세요.');return;}saved.bins.push(b);const stored=persist();render();$('report-dialog').close();$('report-form').reset();selectionMarker?.remove();selected=null;showBin(b);if(stored)toast('이 브라우저에 새 위치를 저장했어요. 다른 사용자에게는 공유되지 않아요.');};
$('name').oninput=()=>$('name').setCustomValidity('');
// 따옴표, 쉼표와 줄바꿈을 지원하는 작은 CSV 파서.
function parseCSV(text) { const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(x=>x.trim()))rows.push(row);row=[];value='';}else value+=c;}if(quoted)throw Error('CSV의 따옴표가 닫히지 않았어요.');row.push(value);if(row.some(x=>x.trim()))rows.push(row);return rows;}
function kind(text='') { if(/재활용|recycl/i.test(text))return '재활용';if(/담배|cigarette/i.test(text))return '담배꽁초';if(/일반|general|waste/i.test(text))return '일반';return '확인 필요'; }
const csvCell=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
$('csv').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>5*1024*1024)throw Error('5MB 이하 CSV 파일을 선택해 주세요.');const buffer=await file.arrayBuffer();let text=new TextDecoder('utf-8').decode(buffer);if(text.includes('\uFFFD'))text=new TextDecoder('euc-kr').decode(buffer);const rows=parseCSV(text.replace(/^\uFEFF/,''));if(rows.length<2)throw Error('제목 행 아래에 실제 데이터를 넣어 주세요.');const headers=rows.shift().map(v=>v.trim().toLowerCase().replace(/[\s_]/g,''));const col=(...names)=>headers.findIndex(h=>names.includes(h));const lat=col('위도','lat','latitude'),lng=col('경도','lng','lon','longitude');if(lat<0||lng<0)throw Error('위도·경도 또는 lat·lng 열이 필요해요.');const name=col('이름','name','설치장소명','세부위치','상세위치'),addr=col('도로명주소','소재지도로명주소','주소','address','소재지지번주소'),type=col('수거쓰레기종류','휴지통종류','종류','type'),date=col('데이터기준일자','데이터기준일','date'),source=col('출처','관리기관명','관리기관','source');let added=0,skipped=0;const current=allBins();for(const row of rows){const b={id:crypto.randomUUID(),lat:row[lat]?.trim()?Number(row[lat]):NaN,lng:row[lng]?.trim()?Number(row[lng]):NaN,name:row[name]?.trim()||'길가 쓰레기통',address:row[addr]?.trim()||'',type:kind(row[type]),date:row[date]?.trim()||'',source:row[source]?.trim()||`CSV: ${file.name}`,local:true};if(!valid(b)||duplicate(b,current)){skipped++;continue;}saved.bins.push(b);current.push(b);added++;}const stored=persist();render();if(added&&map){const addedBins=saved.bins.slice(-added);map.fitBounds(L.latLngBounds(addedBins.map(b=>[b.lat,b.lng])),{maxZoom:16,padding:[35,35]});}if(stored)toast(`${added}곳 추가 · 중복 후보/좌표 오류 ${skipped}건 제외. 이 기기에 저장했어요.`);}catch(err){toast(err.message||'CSV를 읽지 못했어요.');}finally{e.target.value='';}};
$('export').onclick=()=>{const rows=[['이름','위도','경도','도로명주소','수거쓰레기종류','데이터기준일자','출처'],...saved.bins.map(b=>[b.name,b.lat,b.lng,b.address,b.type,b.date,b.source])];const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(v=>csvCell(/^[=+@\-]/.test(String(v))?'\t'+v:v)).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='길담_추가위치.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('refresh').onclick=async()=>{
  if(!map)return;const bounds=map.getBounds();if(distance(bounds.getSouthWest(),bounds.getNorthEast())>12000){toast('지도를 동네 크기로 확대해 주세요. 조회 범위는 대각선 12km 이하예요.');return;}
  const btn=$('refresh');btn.disabled=true;btn.textContent='공개 위치를 확인하는 중…';
  try{const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].join(',');const query=`[out:json][timeout:25];nwr["amenity"="waste_basket"]["indoor"!="yes"]["access"!="private"]["access"!="no"](${bbox});out center tags;`;const response=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:query}),signal:AbortSignal.timeout(35000)});if(!response.ok)throw Error('공개 데이터 서버가 응답하지 않아요. 잠시 후 다시 시도해 주세요.');const data=await response.json();if(data.remark)throw Error('조회가 시간 안에 완료되지 않았어요. 지도를 더 확대해 다시 시도해 주세요.');let added=0,updated=0;const existing=new Set(allBins().map(b=>b.id));for(const el of data.elements||[]){const tags=el.tags||{},id=`${el.type}/${el.id}`,location=el.center||el;const b={id,name:tags.name||'길가 쓰레기통',lat:location.lat,lng:location.lon,address:[tags['addr:street'],tags['addr:housenumber']].filter(Boolean).join(' '),type:kind(tags.waste),source:'OpenStreetMap · 현장 확인 필요',date:new Date().toISOString().slice(0,10),local:true};if(!valid(b))continue;if(existing.has(id)){const prior=basic.find(x=>x.id===id)||saved.bins.find(x=>x.id===id);if(prior && b.type!=='확인 필요' && prior.type==='확인 필요'){prior.type=b.type;saved.types[id]=b.type;updated++;}continue;}saved.bins.push(b);existing.add(id);added++;}const stored=persist();render();if(stored)toast(`${added}곳 추가 · 종류 ${updated}곳 보완. 공개 자료이며 실제 설치 확인은 필요해요.`);}catch(err){toast(err.name==='TimeoutError'?'응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.':err.message||'데이터를 가져오지 못했어요.');}finally{btn.disabled=false;btn.textContent='이 지역 정보 더 불러오기';}
};
render();setInterval(()=>{const expired=Object.keys(saved.full).filter(id=>!Number.isFinite(Number(saved.full[id]))||Number(saved.full[id])<=Date.now());if(expired.length){expired.forEach(id=>delete saved.full[id]);persist();render();}},60000);
