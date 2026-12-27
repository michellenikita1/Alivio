/* Local recommendations and optional live AI. No API credentials in this public app. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Discover=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const categories=['Marketing','Design','Spreadsheets','Productivity','Services','Other'];
const B=(id,title,category,buyer,problem,workflow,test,model)=>({id,title,category,buyer,problem,workflow,test,model,source:'Starter'});
const bank=[
B('d-brief','Brief-to-campaign checklist','Marketing','Freelancers preparing recurring campaigns','Scattered client briefs lead to missed deliverables.','Paste a brief; turn it into a structured checklist and approval-ready summary.','Interview 3 freelancers and test a mock brief.','Subscription'),
B('d-supplier','Supplier quote comparator','Spreadsheets','Independent event planners','Comparing supplier quotes by hand is slow.','Enter quotes, compare like-for-like items and export a one-page summary.','Ask 3 planners to time their current process.','One-off download'),
B('d-post','Content repurposing planner','Marketing','Small independent creators','Turning one article into platform-specific posts takes time.','Paste a headline and key points; output a weekly content plan.','Show a sample plan to 5 creators.','One-off download'),
B('d-pricing','Freelancer quote builder','Services','Independent designers','Scope and revision costs get forgotten in quotes.','Choose deliverables and revision rounds; generate a priced scope.','Ask 3 designers to compare a sample quote with theirs.','One-off download'),
B('d-proof','Client-ready results snapshot','Spreadsheets','Solo marketing consultants','Monthly results reports require repeated spreadsheet work.','Paste selected metrics; produce a clean one-page trend summary.','Test with fictitious metrics and 3 consultants.','Subscription'),
B('d-stock','Craft stock reorder helper','Spreadsheets','Independent market stall owners','Materials run out unexpectedly or money sits in stock.','Enter stock and usage; flag items to reorder.','Ask at a local market which stock tasks are still manual.','One-off download'),
B('d-deck','Presentation outline builder','Design','Community organisers and solo businesses','Starting professional decks from scratch wastes time.','Choose goal and audience; provide a slide-by-slide structure with checklist.','Give 3 users a sample outline to try.','One-off download'),
B('d-event','Event promotion pack','Marketing','Independent event hosts','Repeated announcements across channels eat into preparation time.','Enter event details; produce a reusable promotion checklist and assets brief.','Test one event with an interested host.','One-off download'),
B('d-handoff','Project handoff checklist','Productivity','Freelancers delivering digital work','Clients keep asking where files and instructions are.','Generate a clean handoff page from a final deliverables list.','Ask 3 freelancers what gets missed in handoffs.','One-off download'),
B('d-template','Brand consistency mini-audit','Design','Small community organisations','New volunteers use inconsistent fonts and colours.','Upload or enter brand rules; check a simple asset against them.','Use original sample assets; ask 3 volunteers for feedback.','Service'),
B('d-book','Appointment reminder draft kit','Services','Independent appointment-based businesses','No-shows make small schedules unpredictable.','Create a reminder sequence and copy-ready opt-in messages.','Ask owners how they currently handle reminders.','One-off download'),
B('d-review','Feedback theme sorter','Productivity','Small independent makers','Customer feedback gets lost across channels.','Paste anonymised feedback; group repeated issues and build a priority list.','Test with synthetic feedback and a consenting maker.','Subscription')
];
const cleanText=(v,n)=>typeof v==='string'?v.replace(/\p{Extended_Pictographic}|\uFE0F/gu,'').trim().slice(0,n):'';
function clean(row){if(!row||typeof row!=='object')return null;const title=cleanText(row.title,120);if(!title)return null;return {id:/^[\w-]{1,60}$/.test(row.id||'')?row.id:'',title,category:categories.includes(row.category)?row.category:'Other',buyer:cleanText(row.buyer,180),problem:cleanText(row.problem,350),workflow:cleanText(row.workflow,350),test:cleanText(row.test,350),model:['One-off download','Subscription','Service','Other'].includes(row.model)?row.model:'Other',source:row.source==='AI'?'AI':'Starter',status:['saved','liked','notfor','new'].includes(row.status)?row.status:'new'};}
function signals(state){
 const out=Object.fromEntries(categories.map(c=>[c,{liked:0,saved:0,skipped:0,sales:0}]));
 for(const d of state.discover||[]){const r=out[d.category];if(!r)continue;if(d.status==='liked')r.liked++;if(d.status==='saved')r.saved++;if(d.status==='notfor')r.skipped++;for(const p of state.projects||[])if(p.discoverId===d.id)r.sales+=Math.min(10,(p.income||[]).filter(i=>i.gross>i.fees).length);}
 return out;
}
function pick(state,count=3){const seen=new Set((state.discover||[]).map(d=>d.id)),s=signals(state);return bank.filter(d=>!seen.has(d.id)).map((d,n)=>({d,n,score:s[d.category].liked+2*s[d.category].saved-2*s[d.category].skipped+3*s[d.category].sales})).sort((a,b)=>b.score-a.score||a.n-b.n).slice(0,count).map(x=>clean(x.d));}
function AIrows(data,uid,seen){if(!Array.isArray(data))return [];const known=new Set(seen.map(d=>d.title.toLowerCase()));return data.slice(0,5).map(r=>clean({...r,id:uid(),source:'AI',status:'new'})).filter(d=>{if(!d||!d.problem||!d.buyer||!d.workflow||!d.test||known.has(d.title.toLowerCase()))return false;known.add(d.title.toLowerCase());return true;});}
return {categories,bank,clean,signals,pick,AIrows};
});
