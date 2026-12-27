const assert=require('node:assert/strict');
const L=require('../js/logic.js'), G=require('../js/guidance.js'), T=require('../js/tiny.js'), D=require('../js/discover.js');
const old=L.clean({schema:1,projects:[{id:'old',name:'Existing',stages:[{id:'s1',name:'Setup',phase:0}],tasks:[{id:'one',stageId:'s1',title:'Existing step',done:true,notes:'Keep me'}],income:[{id:'sale',gross:100,fees:10}]}],ideas:[{id:'i1',title:'Keep idea'}]});
assert.equal(old.schema,2);assert.equal(old.projects[0].tasks[0].notes,'Keep me');assert(old.projects[0].tasks[0].done);assert.equal(old.ideas[0].title,'Keep idea');assert.deepEqual(old.discover,[]);
assert.equal(T.stages.length,5);assert.equal(T.steps.length,11);
for(const t of [...T.steps,...G.digital,...G.service]){const links=T.websites(t.key,t.title);assert(links.length>0,t.key);assert(links.every(x=>x.url.startsWith('https://')),t.key);}
assert.deepEqual(T.websites('tiny-payment').slice(0,3).map(x=>x.name),['Paystack','PayPal','Payfast']);
const newProj=L.cleanProject({...T.start(),name:'Test',id:'tiny'});assert.equal(newProj.tasks.length,11);assert(newProj.tasks.every(t=>newProj.stages.some(s=>s.id===t.stageId)));
const p=old.projects[0];assert.equal(T.addTo(p,L.uid),11);assert.equal(T.addTo(p,L.uid),0);assert.equal(p.tasks[0].notes,'Keep me');assert(p.tasks[0].done);
const rows=D.pick(old);assert.equal(rows.length,3);old.discover.push(...rows);rows[0].status='liked';rows[1].status='notfor';rows[2].status='saved';const next=D.pick(old);assert.equal(next.length,3);assert(!next.some(x=>old.discover.some(y=>x.id===y.id)));assert.equal(D.signals(old)[rows[0].category].liked,1);
const i=L.clean({ideas:[{title:'Saved idea',discoverId:rows[2].id}]}).ideas[0];const linked=L.cleanProject({name:'Linked',discoverId:i.discoverId,income:[{gross:100,fees:1}]});old.projects.push(linked);assert.equal(D.signals(old)[rows[2].category].sales,1);
const backup=L.readFile(JSON.stringify({app:'alivio',schema:2,data:old})).data;assert.equal(backup.discover.length,3);assert.equal(backup.projects.at(-1).discoverId,rows[2].id);assert.equal(L.merge(old,backup),0);
assert.equal(D.AIrows([{title:'<script>',category:'Marketing',buyer:'B',problem:'P',workflow:'W',test:'T',model:'Service'}],L.uid,[]).length,1);assert.equal(D.AIrows([{title:'Missing data'}],L.uid,[]).length,0);
console.log('PASS: 55 checklist steps, links, project attachment, legacy data, Discover ranking, sales signals and backup round trip');
