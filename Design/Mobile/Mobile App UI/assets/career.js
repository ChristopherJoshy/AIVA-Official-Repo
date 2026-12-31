function careerGuide(){
const $=id=>document.getElementById(id),root=$('career'),scroll=$('home-scroll'),tools=document.createElement('div')
tools.id='cgTools';tools.hidden=true;$('home-section-title').after(tools)
const tabs=['Overview','Assessment','Careers','Roadmap','Progress']
const data=[
'Software Engineering|Technology|Coding|BTech or BSc Computer Science|3–4|Logic, debugging|Build and test apps|Computer science|Developer, QA engineer|Web or mobile systems|Build a calculator|Choose two numbers. Write addition and division functions. Test zero as the divisor.|Browser and code editor|30|M38 30H142V92H38ZM24 99H156M74 47L58 60L74 73M106 47L122 60L106 73M96 42L84 78',
'Robotics Engineering|Engineering|Building|BTech Mechatronics|4|Electronics, coding|Design and test moving machines|Physics|Automation engineer, controls specialist|Sensors or motion control|Build a sensor-controlled car|In a simulator, connect a distance sensor to a motor controller. Stop the motor below 15 cm. Test three distances.|Circuit simulator|60|M44 34H136V96H44ZM90 34V16M84 16H96M34 52V78M146 52V78M64 55H72M108 55H116M72 78H108M58 96V105M122 96V105',
'Artificial Intelligence|Technology|Coding|BTech Computer Science|4|Patterns, statistics|Train and evaluate models|Mathematics|ML engineer, model evaluator|Language or vision|Sort pictures by features|Choose ten drawings. Write a sorting rule. Test it on unseen drawings and note mistakes.|Paper and pencils|25|M40 30L90 20L140 60L90 100L40 90V30L90 60L40 90M90 20V100M90 60H140M40 30L90 100M40 90L90 20',
'UI/UX Design|Design|Drawing|BDes Interaction Design|4|Empathy, prototyping|Research and improve digital experiences|Art|Product designer, UX researcher|Accessibility or interaction|Sketch a music player|Draw play and search screens. Ask a friend to find a song. Revise confusing controls.|Paper and pen|25|M56 10H124V110H56ZM68 24H112V58H68ZM68 70H100M68 82H90M90 98H92M104 72L148 88L130 92L124 108Z',
'Data Science|Analytics|Patterns|BSc Statistics|3–4|Statistics, visualization|Explain trends in data|Mathematics|Analyst, data scientist|Forecasting or visualization|Chart a week of rainfall|Collect seven daily readings. Draw a bar chart. Explain the largest change.|Spreadsheet|30|M36 16V98H152M54 84V66H68V84ZM86 84V46H100V84ZM118 84V28H132V84ZM48 48L84 26L100 30L130 10',
'Architecture|Design|Building|BArch|5|Spatial reasoning, sketching|Plan spaces and review designs|Mathematics|Architect, urban designer|Housing or sustainable design|Design a small house|Draw a floor plan on a grid. Add doors and windows. Trace a walk through each room.|Graph paper|45|M28 60L90 12L152 60M44 48V104H136V48M80 104V66H104V104M56 60H68V76H56Z',
'Graphic Design|Design|Drawing|Diploma in Graphic Design|1–3|Typography, composition|Create visual messages|Art|Illustrator, brand designer|Print or branding|Make a digital poster|Pick a school event. Arrange a title, date and illustration. Check readability at phone size.|Drawing app|30|M48 12H132V108H48ZM62 28H118M62 40H96M62 90L86 54L106 90ZM104 60H118V74H104Z',
'Entrepreneurship|Business|People|Project portfolio|Variable|Listening, budgeting|Validate ideas and plan costs|Economics|Founder, product manager|Social enterprise or retail|Pitch a business idea|Find a small everyday problem. Interview a friend. Write a solution and estimate its cost.|Notebook|20|M32 46L46 20H134L148 46ZM42 46V102H138V46M56 60H84V86H56ZM104 102V60H124V102M70 20L62 46M110 20L118 46',
'Climate Data Analysis|Analytics|Patterns|BSc Environmental Science|3–4|Research, statistics|Map environmental changes|Geography|Climate analyst, GIS specialist|Mapping or modelling|Map shade at school|Sketch a map. Mark shade at two times. Compare the patterns.|Paper and pencil|35|M42 94Q28 26 138 16Q148 112 42 94L114 40M72 72V44M90 58H118'
].map(x=>x.split('|'))
const names=['Arjun Thomas','Mira Thomas','Dev Thomas','Anya Thomas'],dates=['24 Dec 2025','24 Jun 2026','24 Sep 2026','24 Dec 2026'],dimensions=['Analytical thinking','Creativity','Technical aptitude','Communication','Leadership','Social interests','Problem solving']
const scores=[[78,76,67,64,69,61,74],[84,79,75,68,71,64,80],[89,82,80,70,74,66,85],[92,85,90,72,76,68,89]]
const icon=n=>`<svg class="od-icon" aria-hidden="true"><use href="#icon-${n}"/></svg>`
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const b=(a,t,c='')=>`<button type="button" data-go="${a}" class="${c}">${t}</button>`, row=(...s)=>`<div class="row">${s.join('')}</div>`, card=(s,c='')=>`<article class="${c}">${s}</article>`,h=t=>`<h2>${t}</h2>`,fold=(t,s)=>`<details><summary>${t}</summary>${s}</details>`,select=(id,t,list,v)=>`<label>${t}<select id="${id}">${list.map((x,i)=>`<option value="${i}" ${i==v?'selected':''}>${x}</option>`).join('')}</select></label>`
let db={};try{db=JSON.parse(localStorage.getItem('career1'))||{}}catch{}
let child=db.child||0,p,tab=0,page='',stack=[],job=0,dim=0,year=3,period=0,filters=[0,0,0],query='',saved=false,notice='',activity='',minutes=30,chat=[],preview=3
function persist(){try{localStorage.setItem('career1',JSON.stringify(db))}catch{}}
function profile(){db.child=child;p=db[child]??={saved:[],compare:[],visited:[],done:{},stars:{},edits:{},feedback:{},road:child===1?6:1,status:['Complete','Complete','Not started','In progress'][child],step:child===3?1:0};job=p.road;chat=[];tab=0;stack=[];page='';year=preview=3;period=0;filters=[0,0,0];query='';saved=false}
profile()
const who=()=>names[child].split(' ')[0],ready=()=>p.status==='Complete',art=i=>`<svg class="art" viewBox="0 0 180 120" role="img" aria-label="${data[i][0]}"><path stroke="#eee" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round" d="${data[i][14]}"/></svg>`
function avatar(){return `<svg class="avatar" viewBox="0 0 20 20" role="img" aria-label="${who()}"><path fill="#111" d="M4 4H6V2H14V4H16V${child%2?17:10}H4Z"/><path fill="#ccc" d="M5 8H8V6H13V8H15V13H13V15H7V13H5Z"/><path stroke="#111" d="M8 9V11M12 9V11M9 13H11"/><path fill="#888" d="M3 20V17H7V16H13V17H17V20"/></svg>`}
const rec=()=>child?[6,3,5,7,4]:[1,0,2,3,4],align=i=>!ready()?'Explore freely':rec().indexOf(i)<0?'Worth exploring':rec().indexOf(i)<2?'Strong alignment':'Good alignment'
const vals=(y=3)=>child?[74,94,71,88,77,86,81]:scores[y]
const insight=()=>child?'Mira enjoys visual storytelling and listening to others. Design projects could help her explore both interests.':'Arjun combines logical reasoning with a curiosity about how things move. A small robotics project could help him discover whether he prefers building, coding or both.'
const parent=()=>`Ask ${who()} which part felt most enjoyable. Offer time to try another idea, including one outside ${child?'design':'engineering'}.`
const why=i=>!ready()?'Try this activity to discover what feels interesting.':`${data[i][6]}. ${rec().includes(i)?`${who()} can apply ${child?'visual thinking':'problem solving'} through ${data[i][5].toLowerCase()}.`:'Explore a different mix of skills together.'}`
const evidence=['Found the rule in a sequence','Sketched three solutions','Tested a circuit in simulation','Explained a design to a peer','Organised a group exercise','Chose a paired challenge','Revised a failed prototype']
const tips=['Solve a logic puzzle','Sketch an alternative','Test a sensor','Give a short talk','Lead a team project','Interview a friend','Plan a timed challenge']
function radar(y=3,interactive=true){
const point=(i,r)=>[150+Math.sin(i*Math.PI/3)*r,120-Math.cos(i*Math.PI/3)*r].join(',')
return `<svg class="chart" viewBox="0 0 300 240">${[20,40,60,80].map(r=>`<polygon points="${dimensions.slice(0,6).map((_,i)=>point(i,r)).join(' ')}" stroke="#666" fill="none"/>`).join('')}<polygon fill="#ffffff30" stroke="white" stroke-width="2" points="${vals(y).slice(0,6).map((v,i)=>point(i,v*.8)).join(' ')}"/>${['Logic','Creative','Technical','Speaking','Leading','Social'].map((l,i)=>`<g ${interactive?`data-go="dim:${i}" style="cursor:pointer"`:''}><circle cx="${point(i,vals(y)[i]*.8).replace(',','" cy="')}" r="4" fill="white"/><text x="${point(i,108).replace(',','" y="')}" text-anchor="middle" fill="white" font-size="12">${l} ${vals(y)[i]}</text></g>`).join('')}</svg>`+(interactive?`<div class="grid">${dimensions.slice(0,6).map((x,i)=>b('dim:'+i,x,dim===i?'active':'')).join('')}</div>`+card(`<strong>${dimensions[dim]} · ${vals()[dim]}/100</strong><p>${['Spotting patterns','Generating ideas','Using tools','Sharing ideas','Guiding others','Enjoying collaboration'][dim]}. ${evidence[dim]}.</p>Try next · ${tips[dim]}`):'')}
function tile(i,tryIt=false){
let d=data[i]
return card(art(i)+`<small>${d[1]} · ${tryIt?'Hands-on':align(i)}</small><h3>${d[0]}</h3>`+(tryIt?`<p>${d[10]}</p><small>${i===1?'Intermediate':'Beginner'} · ${d[13]} min · ${d[12]}</small><p>Practice ${d[5].toLowerCase()}.</p>`+row(b('start:'+i,'Start activity','primary'),b('add:'+i,'Add to My Workflow')):`<small>${d[5]}</small><p>${why(i)}</p>`+row(b('detail:'+i,'Explore','primary'),b('save:'+i,p.saved.includes(i)?'★ Saved':'☆ Save'),b('compare:'+i,p.compare.includes(i)?'☑ Compare':'☐ Compare'))))}
function overview(){
return card(`<strong>${icon('spark')} AIVA Career Insight</strong><p>${insight()}</p>`+row(b('tab:1','Detailed analysis'),b('ask','Ask AIVA','primary')),'insight')+h('Career DNA')+radar()+h('Key strengths')+row(...vals().map((v,i)=>v>=85?`<span class="tag">${icon('check')} ${dimensions[i]}</span>`:''))+h('Recommended careers')+`<div class="rail">${rec().map(i=>tile(i)).join('')}</div>`+row(b('tab:2','View all careers'),b('try','Try a Career'))+h('Areas to develop')+['Public speaking','Team collaboration','Time management'].map((x,i)=>fold(x,['Explain a project in two minutes.','Build in pairs and swap roles.','Break a project into 15-minute steps.'][i])).join('')+h('Recommended next step')+card(`<p>Invite ${who()} to try this challenge together.</p><strong>${data[rec()[0]][10]}</strong>`+row(b('start:'+rec()[0],'Explore activity'),b('add:'+rec()[0],'Add to My Workflow')))+h('In Their Own Words')+card(row(avatar(),who())+`<p>“${child?'I want to tell stories through posters and design apps that everyone can use.':'I want to build intelligent robots that can help people in everyday life.'}”</p><small>Shared with you · ${child?'Art and English · drawing comics · graphic and interaction design':'Physics and maths · coding games · robotics and software'}</small><p>${child?'Design connects storytelling with empathy.':'Robotics brings together coding and hands-on experiments.'}</p>`)+h('Parent guidance')+parent()+fold('View more','Set aside one hour each weekend. Let your child choose the project and decide what to share. Celebrate experiments even when they fail.')
}
function assessment(){return (p.visited.length>=3?card('Assessment update recommended if interests have changed.'):'')+h('Assessment results')+`<small>24 December 2026 · Fictional school assessment</small>`+radar()+dimensions.map((x,i)=>`<p>${x} · ${vals()[i]}/100</p><progress value="${vals()[i]}" max="100"></progress>`).join('')+h('AIVA interpretations')+['Interest assessment','Aptitude assessment','Personality and preferences','Academic interests','Practical skills','Learning preferences','Strengths and development'].map((x,i)=>{let k=(child?[1,0,5,3,2,4,6]:[2,0,4,1,6,5,3])[i];return fold(x,`<small>24 Dec 2026 · ${['Interest survey','Pattern puzzles','Team exercise','Subject interview','Project task','Paired trial','Presentation'][i]}</small><p>Measures ${['preferred activities','reasoning','group preferences','subject curiosity','applied skills','preferred practice formats','skills to practise'][i]}. ${evidence[k]}.</p><p>${dimensions[k]} (${vals()[k]}/100) suggests ${vals()[k]>=85?'a current strength':'room to build confidence through practice'}. ${tips[k]}.</p>`+b('detail:'+rec()[i%5],data[rec()[i%5]][0]))}).join('')+b('request','Request new assessment')}
const choices=[['All categories',...new Set(data.map(d=>d[1]))],['All interests',...new Set(data.map(d=>d[2]))],['All routes','Degree','Diploma','Portfolio']]
function results(){return [rec(),[0,1,3,5,6],[8],[2,4,7]].map((ids,k,groups)=>{
let list=ids.filter(i=>!groups.slice(0,k).flat().includes(i)&&(!saved||p.saved.includes(i))&&data[i].join(' ').toLowerCase().includes(query.toLowerCase())&&filters.every((v,j)=>!v||choices[j][v]===(j===2?(i===7?'Portfolio':i===6?'Diploma':'Degree'):data[i][j+1])))
return list.length?h([ready()?'Recommended for '+who():'Explore careers','Related opportunities','Emerging careers','Other careers'][k])+list.map(i=>tile(i)).join(''):''}).join('')||card(saved&&!p.saved.length?'No saved careers yet. Tap Save on a career.':'No matches. Try fewer filters.')}
function careers(){return `<label>Search careers<input id="cgSearch" value="${esc(query)}" type="search"></label>`+fold('Filters',choices.map((x,i)=>select('filter'+i,['Category','Interest','Education'][i],x,filters[i])).join('')+b('clear','Reset filters'))+row(b('saved','★ Saved',saved?'active':''),b('try','Try a Career'))+`<div id="cgResults">${results()}</div>`}
const pathway=i=>['Grade 10','Higher secondary · '+data[i][7],data[i][3],'Projects and internships',data[i][0]]
function detail(){let d=data[job];return art(job)+h(d[0])+`<small>${d[1]} · ${align(job)}</small><p>${why(job)}</p>`+fold('A typical day',`${d[6]}. Discuss requirements, prototype a solution and review it with colleagues. ${job<5?'Studio or office work.':'Project and field work.'}`)+fold('Skills and strengths',`${ready()?who()+' can draw on '+dimensions[vals().indexOf(Math.max(...vals()))].toLowerCase()+'. ':''}Practise ${d[5]} through this project: ${d[10]}.`)+h('Education pathway')+`<div class="path">${pathway(job).map(x=>`<p>○ ${x}</p>`).join('')}</div>`+fold('Alternative routes & entry',`${d[3]} · ${d[4]} ${job===7?'duration':'years (example)'}. ${job===5?'Explore architectural visualization as a related design route. Check professional registration requirements.':job===7?'Try a business degree or a mentored project.':'Explore a related degree or a project-based foundation course.'} ${[0,1,2].includes(job)?'Some Indian engineering programs use JEE Main.':job===5?'Check NATA eligibility.':'Check course-specific tests and portfolio requirements.'} Verify entry rules with each institution.`)+fold('Opportunities & outlook',`${d[9]} · ${d[8]}. Demand varies by region and specialization. No verified local salary or hiring forecast available.`)+fold('Alternative careers',data.map((x,i)=>i!==job&&x[2]===d[2]?b('detail:'+i,x[0]):'').join('')||b('tab:2','Explore other paths'))+`<div class="dock">${b('save:'+job,p.saved.includes(job)?'Saved ★':'Save career')+b('road:'+job,'Explore roadmap')+b('ask','Ask AIVA')}</div>`}
function comparison(){let ids=p.compare
return h('Compare careers')+`<div style="overflow:auto"><table>${['Career','Alignment','Skills','Years','Education','Maths','Creativity','Technology','Workplace','Opportunities','Salary'].map((x,k)=>`<tr><th>${x}</th>${ids.map(i=>{let d=data[i];return `<td>${[d[0],align(i),d[5],d[4],d[3],[3,6,7].includes(i)?'Basic':'Advanced',[3,5,6].includes(i)?'Visual':'Problem solving',i<5?'High':'Applied',i===1?'Lab & field':i>=5?'Studio & field':'Office or remote',d[8],'Unavailable'][k]}</td>`}).join('')}</tr>`).join('')}</table></div>`+card('✧ AIVA · Each path rewards practice and teamwork. '+ids.map(i=>`${data[i][0]} emphasizes ${data[i][5].toLowerCase()}.`).join(' ')+` Ask ${who()} which kind of daily work sounds more enjoyable.`)+b('ask','Ask AIVA')}
const milestones=i=>i===1?['Explore basic electronics','Learn beginner programming',data[i][10],'Enter a robotics competition','Explore engineering programs','Build an advanced robot']:[`Explore ${data[i][0]}`,`Practise ${data[i][5]}`,data[i][10],'Present a school project','Explore '+data[i][3],'Shadow a professional']
const key=i=>p.road+'-'+i,title=i=>p.edits[key(i)]||milestones(p.road)[i]
function roadmap(){let d=data[p.road]
return select('route','Career pathway',data.map(x=>x[0]),p.road)+`<div class="path">`+milestones(p.road).map((_,i)=>fold(['Current stage','Next 3 months','Next 6 months','Next 12 months','Higher education','Long-term goals'][i]+`<small>${p.done[key(i)]?'✓ Completed':i===0?'◐ In progress':'○ Upcoming'}</small>`+esc(title(i)),`<p>${['List three questions and talk to a mentor.','Follow a beginner lesson and repeat it independently.',d[11],'Share a prototype and collect feedback.','Compare curricula and admission criteria.','Interview a practitioner about day-to-day work.'][i]}</p><small>${i===2?d[12]:'Notebook and internet'} · ${i===2?d[13]:45} min</small><a target="_blank" rel="noopener" href="https://www.khanacademy.org/search?page_search_query=${encodeURIComponent(d[7])}">Explore ${d[7]} lessons ↗</a>`+row(b('star:'+i,p.stars[key(i)]?'★ Saved':'☆ Save'),b('done:'+i,p.done[key(i)]?'Reopen':'Complete'),b('task:'+i,'Add to My Workflow'),b('remind:'+i,'Set reminder'))+`<label>Customize milestone<input id="edit${i}" value="${esc(title(i))}"></label>`+b('edit:'+i,'Apply change'))).join('')+'</div>'}
function progress(){
let first=[2,1,0,0][period],list=child?[3]:[0,1,2,3].slice(first),pts=list.map((y,i)=>`${24+i*240/(list.length-1)},${120-vals(y)[dim]}`)
return select('period','History',['Last 3 months','Last 6 months','Last year','All time'],period)+(child?card('One assessment available. Trends need at least two results.'):card('✧ AIVA · Arjun moved from coding puzzles toward robotics. Technical aptitude rose from '+vals(first)[2]+' to 90. Ask which projects felt most rewarding.')+select('metric','Skill trend',dimensions,dim)+`<svg class="chart" viewBox="0 0 288 150"><polyline points="${pts.join(' ')}" stroke="white" fill="none"/>${list.map((y,i)=>`<g data-go="year:${y}" transform="translate(${pts[i].replace(',',' ')})"><circle r="6" fill="white"/><text y="-12" text-anchor="middle" fill="white">${vals(y)[dim]}</text></g>`).join('')}</svg>`+row(...list.map(y=>b('year:'+y,dates[y].slice(3),year===y?'active':'')))+h('Compared with December 2026')+dimensions.map((x,i)=>`<p>${x} · ${vals(year)[i]} → ${vals()[i]}</p>`).join(''))+h('Assessment history')+list.reverse().map(y=>fold(dates[y],`<p>${child?'Visual storytelling':y<2?'Coding puzzles':'Robotics projects'}</p>`+b('report:'+y,'Preview report'))).join('')+h('Milestones')+`<progress max="6" value="${milestones(p.road).filter((_,i)=>p.done[key(i)]).length}"></progress>`+card(Object.keys(p.done).filter(k=>p.done[k]).map(k=>esc(p.edits[k]||milestones(+k[0])[+k[2]])).join(' · ')||'Complete a roadmap milestone to see it here.')+h('Activities & shared feedback')+card(Object.entries(p.feedback).map(([i,v])=>data[i][10]+' · '+esc(v)).join('<br>')||'No completed activities yet.')+h('Paths explored')+row(...p.visited.map(i=>b('detail:'+i,data[i][0])))}
const questions=['Why this career?','Which stream after Grade 10?','How can I help?','What skills should we develop?','Alternatives to engineering?','Compare robotics and computer science','Have interests changed?','Affordable activities?']
function answer(q){let i=questions.indexOf(q),d=data[job]
if(i<0)i=[/why|recommend/i,/stream|grade|subject/i,/support|help/i,/skill/i,/alternative/i,/compare|difference/i,/change|history/i,/cheap|afford|activit/i].findIndex(r=>r.test(q))
return [why(job),`Explore ${d[7]} alongside subjects ${who()} enjoys. Check specific course requirements before choosing a stream.`,parent(),`Try ${d[5]} through a small project.`, 'Try interaction design, entrepreneurship or data analysis.','Robotics mixes circuits, mechanics and code. Computer science focuses on algorithms and software. Both reward patient debugging.',child?'One assessment is too little to infer a trend.':'Arjun now mentions robotics more often than coding puzzles.',`Try ${d[10].toLowerCase()} using ${d[12].toLowerCase()}.`][i]||'I can explain this sample report. Choose a suggested question below.'}
function report(){
let old=preview!==3,r=old?[0,1]:rec(),v=vals(preview)
return [['Career Guide',names[child]+' | '+(child?'13, Grade 8':'15, Grade 10')+' | '+dates[preview]],['Executive summary',old?'Explore programming and engineering with short experiments.':insight()],['Assessment results',dimensions.map((x,i)=>x+' '+v[i]+'/100').join(' | ')],['Career DNA','First six dimensions, scored out of 100'],['Strengths',dimensions.filter((x,i)=>v[i]>=80).join(', ')],['Career recommendations',r.map(i=>data[i][0]).join(', ')],['Educational pathways',r.slice(0,2).map(i=>pathway(i).join(' > ')).join('\\n')],['Practice',tips[v.indexOf(Math.min(...v))]],['Personal roadmap',milestones(old?0:p.road).map((x,i)=>old?x:title(i)).join(' > ')],['Parent guidance',parent()],['Method and limits','Sample school surveys, projects and reasoning exercises. AIVA interpretations are exploration prompts. Scores reflect one moment and cannot predict a career.']]}
function pdf(){let doc=new window.jspdf.jsPDF(),y=22
for(let [t,s] of report()){
let lines=doc.setFontSize(11).splitTextToSize(s.replaceAll('–','-'),165)
if(y+lines.length*6+16>275){doc.addPage();y=22}
doc.setFontSize(16).text(t,22,y);y+=8;doc.setFontSize(11).text(lines,22,y);y+=lines.length*6+8
if(t==='Career DNA'){if(y>212){doc.addPage();y=34}
let points=vals(preview).slice(0,6).map((v,i)=>[100+v*.25*Math.sin(i*Math.PI/3),y+26-v*.25*Math.cos(i*Math.PI/3)])
points.forEach(([x,z],i)=>{doc.line(100,y+26,x,z);doc.line(x,z,...points[(i+1)%6]);doc.setFontSize(9).text(dimensions[i].split(' ')[0],x,z+(i===0?-3:5))});y+=65}}
return doc}
function screen(){
let d=data[job]
switch(page){
case 'profiles':return h('Choose child')+names.map((x,i)=>card(b('child:'+i,x)+(db[i]?.status||['Complete','Complete','Not started','In progress'][i]))).join('')+b('unlink','Switch to unlinked household')
case 'more':return h('Options')+row(b('profiles','Switch child'),b('request','Request assessment'),b('try','Try a Career'),b('book','Saved careers'),b('stars','Saved milestones'),b('offline','Offline access'),b('error','Report recovery'))
case 'stars':return h('Saved milestones')+(Object.keys(p.stars).filter(k=>p.stars[k]).map(k=>b('road:'+k[0],esc(p.edits[k]||milestones(+k[0])[+k[2]]))).join('')||'No milestones saved yet.')
case 'offline':return h('Offline')+'Saved profiles and local activities remain available. Online lessons require a connection.'+b('back','Continue locally')
case 'error':return h('Report unavailable')+'If generation fails, retry from the saved assessment.'+b('report:3','Retry')
case 'request':return h('Request new assessment')+card(`Invite ${who()} to complete a new interest survey and practical exercise. Existing results stay available. This request stays on this device.`+b('confirmRequest','Confirm request'))
case 'detail':return detail()
case 'comparison':return comparison()
case 'try':return h('Try a Career')+data.map((_,i)=>tile(i,true)).join('')
case 'start':return art(job)+h(d[10])+card(`${d[12]} · ${d[13]} min<p>${d[11]}</p>`+b('finish','Mark activity complete','primary'))
case 'feedback':return h('How did it feel?')+'Optional for '+who()+'. Only share if you want your parent to see your answers.'+select('fun','Enjoyment',['Loved it','Okay','Not for me'],0)+select('level','Difficulty',['Easy','Just right','Hard'],1)+select('again','Explore further?',['Yes','Maybe','No'],1)+row(b('shareFeedback','Share with parent'),b('back','Skip'))
case 'ask':return h('Ask AIVA')+`<small>Local sample conversation · ${who()} · ${d[0]}</small>`+chat.map(([q,a])=>card(`<strong>${esc(q)}</strong><p>${a}</p>`+row(b('detail:'+job,'View career'),b('pair','Compare careers'),b('road:'+job,'Explore roadmap'),b('add:'+job,'Schedule activity')))).join('')+`<label>Ask about this report<input id="question"></label>`+b('send','Ask')+h('Suggested questions')+row(...questions.map((q,i)=>b('question:'+i,q)))
case 'task':return h('Review My Workflow task')+card(`<strong>${esc(activity)}</strong><p>${who()} · ${minutes} minutes · Medium priority</p>Unscheduled · No deadline<label>Reminder ${required?'required':'(optional)'}<input type="datetime-local" id="when"></label>`+row(b('confirm','Confirm & add','primary'),b('back','Cancel')))
case 'loading':return h('Generating report…')
case 'report':return h('Report ready')+row(b('pdf','Download PDF','primary'),b('print','Print report'),b('share','Share report'))+h('Report preview')+report().map(([t,s])=>card(`<strong>${t}</strong><p>${esc(s)}</p>`+(t==='Career DNA'?radar(preview,false):''))).join('')
case 'share':return h('Share personal report?')+card(`This PDF includes ${who()}’s name, grade, scores and recommendations. Choose a trusted recipient only.`+row(b('external','Continue to share'),b('back','Cancel')))
}
return [overview,assessment,careers,roadmap,progress][tab]()}
let required=false
function render(reset=false){
let top=scroll.scrollTop,opened=[...root.querySelectorAll('details')].map(x=>x.open)
persist()
tools.innerHTML=db.empty?'':`<button data-go="report:3" aria-label="Download report">⇩</button><button data-go="more" aria-label="More options">•••</button>`
root.innerHTML=(navigator.onLine?'':'<small>Offline · local data only</small>')+`<p role="status" id="cgNotice">${notice}</p>`+(db.empty?h('No child linked')+b('link','Link a sample profile'):(!page?row(avatar(),`<div class="od-fill"><strong>${names[child]}</strong><small>${[15,13,12,14][child]} years old · Grade ${[10,8,7,9][child]}</small><small>${ready()?'Last assessed · 24 December 2026':p.status}</small></div>`,b('profiles','Switch ⌄'))+`<div class="rail tabs">${tabs.map((x,i)=>b('tab:'+i,x,i===tab?'active':'')).join('')}</div>`:'')+(p.requested?'<small>New assessment requested locally</small>':'')+(!ready()&&(!page&&tab!==2||['report','loading','ask'].includes(page))?card(h('Assessment '+p.status.toLowerCase())+'Insufficient assessment data for personalized results. No history yet.'+`<progress value="${p.step}" max="3"></progress>`+b('begin',p.step?'Continue assessment':'Start assessment')):screen())+(!page&&tab===2&&p.compare.length?`<div class="dock">${b('comparison','Compare '+p.compare.length+' / 3','primary')+b('reset','Clear')}</div>`:''))
notice=''
if(!reset)root.querySelectorAll('details').forEach((x,i)=>x.open=!!opened[i])
scroll.scrollTop=reset?0:top
root.querySelector('.tabs .active')?.scrollIntoView({block:'nearest',inline:'nearest'})
scroll.scrollTop=reset?0:top
}
function go(x){stack.push({page,job,tab,top:scroll.scrollTop});page=x;render(true)}
function back(){let s=stack.pop();if(!s)return;({page,job,tab}=s);render(true);scroll.scrollTop=s.top}
function switchTab(i){page='';stack=[];tab=i;render(true)}
function toggle(arr,i){if(arr.includes(i))arr.splice(arr.indexOf(i),1);else arr.push(i)}
function act(e){
let btn=e.target.closest('[data-go]');if(!btn)return
let [a,n]=btn.dataset.go.split(':'),i=Number(n)
switch(a){
case 'tab':return switchTab(i)
case 'back':return back()
case 'child':child=i;profile();return render(true)
case 'unlink':case 'link':db.empty=a==='unlink';return switchTab(0)
case 'detail':case 'start':case 'ask':go(a);if(n!==undefined)job=i;if(a==='detail'&&!p.visited.includes(i))p.visited.push(i);return render(true)
case 'save':toggle(p.saved,i);break
case 'compare':if(p.compare.length>=3&&!p.compare.includes(i))notice='Select up to three careers.';else toggle(p.compare,i);break
case 'comparison':if(p.compare.length<2){$('cgNotice').textContent='Choose at least two careers.';return}return go(a)
case 'pair':p.compare=[1,0];return go('comparison')
case 'reset':p.compare=[];break
case 'book':saved=true;query='';filters=[0,0,0];return switchTab(2)
case 'saved':saved=!saved;break
case 'clear':filters=[0,0,0];query='';saved=false;break
case 'road':p.road=job=i;return switchTab(3)
case 'dim':dim=i;break
case 'year':year=i;break
case 'done':case 'star':{let obj=a==='done'?p.done:p.stars;obj[key(i)]=!obj[key(i)];break}
case 'edit':p.edits[key(i)]=$('edit'+i).value.trim().slice(0,100);break
case 'task':case 'remind':case 'add':required=a==='remind';activity=a==='add'?data[i][10]:title(i);minutes=a==='add'?+data[i][13]:i===2?+data[p.road][13]:45;return go('task')
case 'confirm':{let r=$('when').value?Date.parse($('when').value):null
if(required&&!r||r&&r<=Date.now()){$('cgNotice').textContent='Choose a future reminder time.';return}
let w=window.aivaWorkflowBridge
w.state.tasks.push({id:'career-'+Date.now(),name:activity,project:'Career Guide · '+who(),duration:minutes,priority:'medium',deadline:null,slot:null,prerequisite:null,completed:false,reminder:r})
window.aivaWorkflowData.store(w.state);w.render();notice='Added to My Workflow';return back()}
case 'finish':p.feedback[job]='Completed';page='feedback';return render(true)
case 'shareFeedback':p.feedback[job]=['fun','level','again'].map(id=>$(id).selectedOptions[0].text).join(' · ');return back()
case 'question':case 'send':{let q=a==='send'?$('question').value.trim():questions[i];if(q)chat.unshift([q,answer(q)]);return render(true)}
case 'confirmRequest':p.requested=true;return switchTab(0)
case 'begin':p.step=Math.min(2,p.step+1);p.status='In progress';notice='Sample assessment in progress. Awaiting school results.';break
case 'report':preview=i;go('loading');setTimeout(()=>{if(page==='loading'){page='report';render(true)}},550);return
case 'pdf':case 'print':case 'external':try{let doc=pdf(),name=who()+'-Career-'+dates[preview]+'.pdf'
if(a==='pdf')return doc.save(name)
if(a==='print'){doc.autoPrint();if(!window.open(doc.output('bloburl')))notice='Allow pop-ups or download the PDF to print.';break}
let files=[new File([doc.output('blob')],name,{type:'application/pdf'})]
if(navigator.canShare?.({files}))return navigator.share({files}).catch(()=>{$('cgNotice').textContent='Sharing cancelled or unavailable.'})
notice='Sharing unavailable here. Download the PDF to share manually.';return back()}catch{return go('error')}
default:return go(a)}
let left=root.querySelector('.rail:not(.tabs)')?.scrollLeft
render();let rail=root.querySelector('.rail:not(.tabs)');if(rail)rail.scrollLeft=left||0
}
root.onclick=tools.onclick=act
root.oninput=e=>{if(e.target.id==='cgSearch'){query=e.target.value;$('cgResults').innerHTML=results()}}
root.onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='question')root.querySelector('[data-go="send"]').click()}
root.onchange=e=>{let id=e.target.id,i=+e.target.value;if(id.startsWith('filter'))filters[+id.at(-1)]=i;else if(id==='route')job=p.road=i;else if(id==='period'){period=i;year=[2,1,0,0][i]}else if(id==='metric')dim=i;else return;render()}
document.addEventListener('aiva:career-open',()=>{tools.hidden=false;switchTab(0)})
new MutationObserver(()=>tools.hidden=root.hidden).observe(root,{attributes:true,attributeFilter:['hidden']})
$('close-home-section').addEventListener('click',e=>{if(!root.hidden&&stack.length){e.stopImmediatePropagation();back()}},true)
for(let event of ['online','offline'])window.addEventListener(event,()=>{if(!root.hidden)render()})
}
careerGuide()
