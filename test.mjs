// Node-only integration harness. Uses inspected hub JSON fixtures, NOT live Network evidence.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const fixtures={};
for(const name of fs.readdirSync(new URL('./evidence/',import.meta.url))) if(name.endsWith('.json')&&name!=='timings.json') fixtures[name.slice(0,-5)]=JSON.parse(fs.readFileSync(new URL('./evidence/'+name,import.meta.url)));
const results=[];
function environment(){
 const elements=new Map();
 function element(id){if(!elements.has(id))elements.set(id,{innerHTML:'',value:'',textContent:'',classList:{toggle(){}},setAttribute(){},append(){},replaceChildren(){},querySelector(){return null;}});return elements.get(id);}
 const document={getElementById:element,createElement:()=>({}),querySelector:()=>({replaceChildren(){}})};
 const calls=[];
 const fallback=(key)=> key.startsWith('pokemon-species/')?{...fixtures['pokemon-species-pikachu'],name:key.split('/')[1],evolution_chain:{url:'https://pokeapi.co/api/v2/evolution-chain/1/'}}: key==='evolution-chain/1'?{chain:{species:{name:'bulbasaur'},evolves_to:[],evolution_details:[]}}: key.startsWith('type/')?fixtures['type-electric']:fixtures['ability-static'];
 const context=vm.createContext({document,Image:class{set src(v){queueMicrotask(()=>this.onload?.());}},URL,console,performance,setTimeout:(fn,ms)=>setTimeout(fn,ms===6000?160:ms===180?5:ms),fetch:async url=>{const key=url.split('/v2/')[1];const call={key,start:performance.now()};calls.push(call);await new Promise(r=>setTimeout(r,key.startsWith('pokemon/')?20:10));call.end=performance.now();const data=fixtures[key.replace('/','-')]||fallback(key);return{ok:true,status:200,json:async()=>data};}});
 vm.runInContext(fs.readFileSync(new URL('./app.js',import.meta.url),'utf8'),context);
 const run=code=>vm.runInContext(code,context);
 return{run,elements,calls};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
{
 const e=environment();await wait(100);
 const pokemon=e.calls.find(c=>c.key==='pokemon/25');
 const branches=e.calls.filter(c=>['pokemon-species/pikachu','type/electric','ability/static'].includes(c.key));
 assert.equal(branches.length,3);assert(branches.every(c=>c.start>=pokemon.end));assert(Math.max(...branches.map(c=>c.start))<Math.min(...branches.map(c=>c.end)));
 const species=e.calls.find(c=>c.key==='pokemon-species/pikachu'),chain=e.calls.find(c=>c.key==='evolution-chain/10'),item=e.calls.find(c=>c.key==='item/thunder-stone');assert(chain.start>=species.end);assert(item.start>=chain.end);
 results.push('PASS chain ordering and parallel branch overlap (fixture harness)');
 for(const mode of ['bugged','fixed']){await e.run(`switchMode('${mode}')`);e.run("document.getElementById('race').onclick()");await wait(260);const profile=e.elements.get('profile').innerHTML;assert(profile.includes(mode==='bugged'?'pikachu':'bulbasaur'));results.push('PASS '+mode+' race final profile (fixture harness)');}
 e.run('selectPokemon(25)');e.run('selectPokemon(1)');await e.run('selectPokemon(25)');assert(e.elements.get('profile').innerHTML.includes('pikachu'));results.push('PASS fixed rapid A → B → A');
 await e.run('selectPokemon(25,{failAbility:true})');assert(e.elements.get('ability').innerHTML.includes('Simulated ability failure'));assert(!e.elements.get('species').innerHTML.includes('error'));await e.run('selectPokemon(25)');assert(!e.elements.get('ability').innerHTML.includes('Simulated'));results.push('PASS isolated simulated ability failure and Retry');
 const before=e.calls.filter(c=>c.key.startsWith('item/')).length;await e.run('selectPokemon(1)');assert(e.elements.get('items').innerHTML.includes('No evolution item'));assert.equal(e.calls.filter(c=>c.key.startsWith('item/')).length,before);results.push('PASS no-item skip (synthetic no-item chain fixture)');
 e.run("selectPokemon(25,{delay:6000,failAbility:true})");await e.run('selectPokemon(1)');await wait(230);assert(!e.elements.get('ability').innerHTML.includes('Simulated'));results.push('PASS obsolete failure cannot overwrite latest selection');
 e.run("switchMode('bugged'); selectPokemon(25,{delay:6000}); switchMode('fixed')");await wait(250);assert(e.run('logs.filter(r=>r.disposition===\'ignored\').length')>0);results.push('PASS mode switch invalidates obsolete work');
}
console.log(results.join('\n'));
fs.writeFileSync(new URL('./evidence/test-results.txt',import.meta.url),results.join('\n')+'\n');
