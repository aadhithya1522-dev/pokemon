/* Shared implementation: the intentional bug is ONLY the missing selection guard.
   No cache, external API, or hardcoded downstream identifiers. */
const HUB = 'https://api-hub-50046202742.development.catalystappsail.in';
const API = HUB + '/api/pokeapi/v2/';
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title = name => String(name).replaceAll('-', ' ');
const english = entries => entries?.find(entry => entry.language?.name === 'en');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let mode = 'fixed', selectionVersion = 0, modeEpoch = 0, selected = 25, demoGeneration = 0;
const logs = [];
const sections = ['art','profile','stats','species','types','ability','evolution','items'];
// All IDs in the documented 1–1025 range are selectable; names come from responses.
for (let id = 1; id <= 1025; id++) {
  const option = document.createElement('option'); option.value = id;
  option.textContent = `#${String(id).padStart(4,'0')}${id===25?' · Pikachu':id===1?' · Bulbasaur':id===133?' · Eevee':''}`;
  $('selector').append(option);
}
function permitted(context) {
  // FIX: mode epoch invalidates ALL work on mode switch, even work from bugged mode.
  if (context.epoch !== modeEpoch) return false;
  // FIX: same token follows every branch; stale success/error/loading writes are rejected.
  return context.mode === 'bugged' || context.token === selectionVersion;
}
function write(context, id, html, row) {
  // FIX: every asynchronous DOM update, including images and errors, goes through here.
  const apply = permitted(context);
  if (row) { row.disposition = apply ? 'applied' : 'ignored'; renderLog(); }
  if (apply && $(id)) $(id).innerHTML = html;
  return apply;
}
function renderLog() {
  $('log').innerHTML = logs.slice(-150).reverse().map(row => `<tr><td>${escapeHTML(row.purpose)}<small>${escapeHTML(row.url)}</small></td><td>${row.token}</td><td>${row.start}<br>→ ${row.end || 'pending'}</td><td>${escapeHTML(row.status)}<br>${row.ms ?? '—'} ms</td><td>${row.delay ? row.delay+' ms client processing only' : 'none'}</td><td class="${row.disposition}">${row.disposition}</td></tr>`).join('');
}
function newRow(context, purpose, url, delay=0) {
  const row = {purpose,url,token:context.token,start:new Date().toISOString().slice(11,23),status:'pending',disposition:'pending',delay};
  logs.push(row); renderLog(); return row;
}
async function request(context, path, purpose, processingDelay=0) {
  const url = API + path;
  const row = newRow(context,purpose,url,processingDelay);
  const start = performance.now();
  try {
    const response = await fetch(url);
    row.status = response.status;
    // HTTP failures do not reject fetch automatically.
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${purpose} could not be loaded.`);
    const data = await response.json();
    row.end = new Date().toISOString().slice(11,23); row.ms = Math.round(performance.now()-start);
    row.disposition = processingDelay ? 'client delay' : 'received'; renderLog();
    // Explicit demo-only response-processing delay; excluded from fetch duration above.
    if (processingDelay) await sleep(processingDelay);
    if (!permitted(context)) { row.disposition='ignored'; renderLog(); return null; }
    return {data,row};
  } catch(error) {
    row.end = new Date().toISOString().slice(11,23); row.ms=Math.round(performance.now()-start);
    row.status = row.status === 'pending' ? 'network failure' : row.status;
    row.disposition=permitted(context)?'error received':'ignored'; renderLog();
    error.row=row; throw error;
  }
}
function errorView(error) { return `<div class="error">${escapeHTML(error.message)}<br>Use “Retry selection” to reload the current Pokémon.</div>`; }
async function branch(context, section, work) {
  try { await work(); }
  catch(error) { write(context,section,errorView(error),error.row); }
}
function blocked(context, section, message) { write(context,section,`<p class="empty">${escapeHTML(message)}</p>`); }
function image(context, id, name, item=false) {
  const url = item ? `${HUB}/api/pokeapi/item-sprite/${encodeURIComponent(id)}.png` : `${HUB}/api/pokeapi/sprite/${id}.png`;
  const row = newRow(context,item?'Item image':'Pokémon artwork',url);
  const start=performance.now(); const img=new Image(); img.alt=name;
  img.onload=()=>{
    row.end=new Date().toISOString().slice(11,23); row.ms=Math.round(performance.now()-start); row.status='image loaded (HTTP status unavailable)';
    // FIX: image load handlers are asynchronous, so they must check the same token.
    if (!permitted(context)) { row.disposition='ignored'; renderLog(); return; }
    const target=item?document.querySelector(`[data-item="${id}"]`):$('art');
    if(target) {target.replaceChildren(img);row.disposition='applied';} else row.disposition='ignored'; renderLog();
  };
  img.onerror=()=>{row.end=new Date().toISOString().slice(11,23);row.ms=Math.round(performance.now()-start);row.status='image failure';
    if(item){row.disposition=permitted(context)?'applied (text retained)':'ignored';renderLog();}
    else write(context,'art','<p class="empty">Artwork unavailable. Retry selection.</p>',row);
  };
  img.src=url;
}
function showPokemon(context,p,row) {
  write(context,'profile',`<h2>${escapeHTML(title(p.name))}</h2><div class="pills">${p.types.map(t=>`<span class="pill ${escapeHTML(t.type.name)}">${escapeHTML(t.type.name)}</span>`).join('')}</div><div class="metrics"><div><b>${p.height/10} <small>METRES / HEIGHT</small></b></div><div><b>${p.weight/10} <small>KG / WEIGHT</small></b></div></div><p class="source">PROFILE SOURCE: ${escapeHTML(p.name)} / TOKEN ${context.token}</p>`,row);
  write(context,'number',`#${String(p.id).padStart(4,'0')}`);
  write(context,'stats',p.stats.map(s=>`<div class="stat"><span class="stat-name">${escapeHTML(title(s.stat.name))}</span><strong>${s.base_stat}</strong><span class="track"><i style="width:${Math.min(100,s.base_stat/255*100)}%"></i></span></div>`).join(''));
  image(context,p.id,p.name);
  if(permitted(context)) {const option=$('selector').querySelector(`option[value="${p.id}"]`);if(option) option.textContent=`#${String(p.id).padStart(4,'0')} · ${title(p.name)}`;}
}
async function loadSpecies(context,p) {
  try {
    const result=await request(context,'pokemon-species/'+encodeURIComponent(p.species.name),'Species'); if(!result) return;
    const {data:s,row}=result;
    write(context,'species',`<h3 class="subhead">${escapeHTML(english(s.genera)?.genus || s.name)}</h3><p class="copy">${escapeHTML((english(s.flavor_text_entries)?.flavor_text || 'No English description available.').replace(/[\n\f\r]/g,' '))}</p><p class="source">SOURCE: ${escapeHTML(s.name)} / TOKEN ${context.token}</p>`,row);
    // FIX: do not start dependent evolution work for an obsolete selection.
    if(!permitted(context)) return;
    const chainId=new URL(s.evolution_chain.url).pathname.split('/').filter(Boolean).pop();
    if(!/^\d+$/.test(chainId)) throw new Error('Species returned an invalid evolution chain pointer.');
    await loadEvolution(context,chainId);
  } catch(error) {
    write(context,'species',errorView(error),error.row);
    blocked(context,'evolution','Evolution unavailable because species data failed.');
    blocked(context,'items','Item lookup skipped: required parent data unavailable.');
  }
}
function flatten(node,parent='',depth=0) {
  return [{node,parent,depth},...(node.evolves_to||[]).flatMap(child=>flatten(child,node.species.name,depth+1))];
}
async function loadEvolution(context,chainId) {
  await branch(context,'evolution',async()=>{
    const result=await request(context,'evolution-chain/'+chainId,'Evolution chain'); if(!result)return;
    const nodes=flatten(result.data.chain);
    write(context,'evolution',`<div class="tree">${nodes.map(({node,parent,depth})=>{
      const d=node.evolution_details?.[0];
      const condition=d?.item?.name?title(d.item.name):d?.min_level?'Level '+d.min_level:d?.min_happiness?'Friendship '+d.min_happiness:title(d?.trigger?.name||'Base form');
      return `<div class="stage"><small>STAGE ${depth+1}${parent?' · FROM '+escapeHTML(title(parent)):''}</small><strong>${escapeHTML(title(node.species.name))}</strong><small>${escapeHTML(condition)}</small></div>`;
    }).join('')}</div><p class="source">CHAIN ${chainId} / TOKEN ${context.token} · CONDITIONS SHOW FIRST RETURNED VARIANT</p>`,result.row);
    const names=[...new Set(nodes.flatMap(({node})=>(node.evolution_details||[]).map(d=>d.item?.name).filter(Boolean)))];
    if(!names.length){blocked(context,'items','No evolution item in this chain. Item request skipped.');return;}
    // FIX: only the current selection may start dependent item requests.
    if(!permitted(context))return;
    write(context,'items',names.map(name=>`<div id="item-${name}"><p class="loading">Loading ${escapeHTML(title(name))}…</p></div>`).join(''));
    await Promise.allSettled(names.map(name=>branch(context,'item-'+name,async()=>{
      const item=await request(context,'item/'+encodeURIComponent(name),'Evolution item: '+name);if(!item)return;
      write(context,'item-'+name,`<div class="item"><span data-item="${escapeHTML(name)}"></span><div><h3 class="subhead">${escapeHTML(title(item.data.name))}</h3><p class="copy">${escapeHTML(english(item.data.effect_entries)?.short_effect||'No English item description available.')}</p></div></div>`,item.row);
      image(context,name,title(name),true);
    })));
  });
  // Stop an orphaned item loading indicator if evolution failed.
  if(permitted(context) && $('evolution').querySelector('.error')) blocked(context,'items','Item lookup skipped: evolution data failed.');
}
async function loadTypes(context,p) {
  // Each type has its own target and error handling; one failed type cannot erase another.
  write(context,'types',p.types.map(t=>`<div id="type-${t.type.name}"><p class="loading">Loading ${escapeHTML(t.type.name)}…</p></div>`).join(''));
  await Promise.allSettled(p.types.map(t=>branch(context,'type-'+t.type.name,async()=>{
    const result=await request(context,'type/'+encodeURIComponent(t.type.name),'Type: '+t.type.name);if(!result)return;
    const d=result.data.damage_relations;
    const group=(label,values)=>`<div class="match"><label>${label}</label><div class="pills">${values.length?values.map(v=>`<span class="pill">${escapeHTML(v.name)}</span>`).join(''):'<span class="empty">None</span>'}</div></div>`;
    write(context,'type-'+t.type.name,`<h3 class="subhead">${escapeHTML(t.type.name)} — individual type relations</h3>${group('ATTACKS DEAL 2× TO',d.double_damage_to)}${group('RECEIVES 2× FROM',d.double_damage_from)}${group('IMMUNE TO',d.no_damage_from)}<p class="source">TOKEN ${context.token} · NOT COMBINED DUAL-TYPE MULTIPLIERS</p>`,result.row);
  })));
}
async function loadAbility(context,p) {
  await branch(context,'ability',async()=>{
    const ability=p.abilities.find(a=>!a.is_hidden);
    if(!ability){blocked(context,'ability','No non-hidden ability returned.');return;}
    const result=await request(context,'ability/'+encodeURIComponent(ability.ability.name),'Ability');if(!result)return;
    if(context.failAbility){const error=new Error('Simulated ability failure (demo only). The HTTP request succeeded; other sections stay available.');error.row=result.row;result.row.status+=' + simulated failure';throw error;}
    const a=result.data;
    write(context,'ability',`<span class="pill">FIRST NON-HIDDEN ABILITY</span><h3 class="subhead" style="margin-top:18px">${escapeHTML(title(a.name))}</h3><p class="copy">${escapeHTML(english(a.effect_entries)?.short_effect||english(a.flavor_text_entries)?.flavor_text||'No English ability description available.')}</p><p class="source">SOURCE: ${escapeHTML(p.name)} / TOKEN ${context.token}</p>`,result.row);
  });
}
async function selectPokemon(id,options={}) {
  selected=Math.max(1,Math.min(1025,Number(id))); $('selector').value=selected;
  // FIX: every selection, including Retry and A → B → A, gets a NEW version.
  const context={token:++selectionVersion,epoch:modeEpoch,mode,failAbility:!!options.failAbility};
  $('previous').disabled=selected===1;$('next').disabled=selected===1025;
  sections.forEach(section=>write(context,section,'<p class="loading">Loading…</p>'));
  write(context,'number','—');
  $('notice').textContent=`Selected #${selected} · ${mode==='fixed'?'guard enabled':'unguarded responses'}${options.delay?' · older response: 6000 ms demo-only client delay':''}${options.failAbility?' · simulated ability failure enabled for this selection':''}`;
  try {
    const result=await request(context,'pokemon/'+selected,'Pokémon profile',options.delay||0);if(!result)return;
    showPokemon(context,result.data,result.row);
    // FIX: a stale parent must not launch any downstream branch.
    if(!permitted(context))return;
    // Calls are invoked before awaiting: species, every type, and ability overlap.
    await Promise.allSettled([loadSpecies(context,result.data),loadTypes(context,result.data),loadAbility(context,result.data)]);
  } catch(error) {
    write(context,'profile',errorView(error),error.row);
    ['art','stats','species','types','ability','evolution','items'].forEach(section=>blocked(context,section,'Unavailable: Pokémon profile failed. Retry the current selection.'));
  }
}
function manualSelect(id,options={}){demoGeneration++;return selectPokemon(id,options);}
$('selector').onchange=()=>manualSelect($('selector').value);
$('previous').onclick=()=>manualSelect(selected-1);
$('next').onclick=()=>manualSelect(selected+1);
$('retry').onclick=()=>manualSelect(selected);
$('failure').onclick=()=>manualSelect(selected,{failAbility:true});
$('race').onclick=async()=>{
  const generation=++demoGeneration;
  selectPokemon(25,{delay:6000});
  await sleep(180);
  if(generation!==demoGeneration)return;
  selectPokemon(1);
  $('notice').textContent='Race demo: Pikachu → Bulbasaur after 180 ms. Pikachu processing delayed 6000 ms on this client only. Wait for both chains; compare selected #1 with the displayed profile.';
};
function switchMode(nextMode){
  modeEpoch++; // FIX: invalidate pending requests and image handlers across mode changes.
  mode=nextMode;demoGeneration++;
  $('fixed').classList.toggle('active',mode==='fixed');$('bugged').classList.toggle('active',mode==='bugged');
  $('fixed').setAttribute('aria-pressed',mode==='fixed');$('bugged').setAttribute('aria-pressed',mode==='bugged');
  $('modeNote').textContent=mode==='fixed'?'Selection guard enabled · latest selection wins.':'Intentional bug · old responses can overwrite the screen.';
  selectPokemon(selected);
}
$('fixed').onclick=()=>switchMode('fixed');$('bugged').onclick=()=>switchMode('bugged');
$('clearLog').onclick=()=>{logs.length=0;renderLog();};
selectPokemon(selected);
