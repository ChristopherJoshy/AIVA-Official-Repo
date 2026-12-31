(()=>{
const $=id=>document.getElementById(id),root=$('suite'),title=$('home-section-title'),sc=$('home-scroll'),house=window.householdDevices,T=document.createElement('div'),S=document.createElement('div')
T.id='saTools';title.after(T);S.id='saSheet';S.hidden=T.hidden=true;$('home').append(S)
const names=['Christopher','Anita','Arjun','Guest'],roles=['Administrator','Adult','Child','Temporary'],now=Date.now()
let db={u:0,users:{},access:{},rules:{},privacy:[],requests:[{u:2,k:'Television',why:'Use living room TV',time:now-120000},{u:0,k:'File modification',why:'Save Project Presentation.pptx to the computer',time:now-300000},{u:3,k:'Camera',why:'View camera',result:'Expired',time:now-86400000}],log:[]}
try{db=JSON.parse(localStorage.getItem('saV2'))||db}catch{}
let u,P,v,path=[],page='',tab=0,thread,action,current,draft='',file,voice='',rec,muted=false,editing=-1,hold,pressed=false
const E=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const paths={history:'M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l4 2',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4',send:'M12 20V4M5 11l7-7 7 7',camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0'}
const icon=k=>'<svg class="od-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[k]?'<path d="'+paths[k]+'"/>':'<use href="#icon-'+k+'"/>')+'</svg>'
const b=(a,t,c='')=>'<button data-sa="'+E(a)+'" class="'+c+'">'+t+'</button>',ib=(a,k,t)=>'<button class="icon" data-sa="'+a+'" title="'+t+'" aria-label="'+t+'">'+icon(k)+'</button>',bar=(...x)=>'<div class="saBar">'+x.join('')+'</div>',h=t=>'<h3>'+t+'</h3>',sm=t=>'<small>'+t+'</small>',g=x=>'<div class="saGroup">'+x+'</div>',row=(a,t,k='settings',value='')=>b(a,icon(k)+'<span>'+t+'</span>'+sm(E(value))+icon('chevron'),'saRow'),date=t=>new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),dev=()=>house.all(),admin=()=>u===0
function user(){u=db.u;P=db.users[u]??={v:{Name:names[u],Email:names[u].toLowerCase()+'@example.com'},memory:['Prefer short morning updates'],chats:['Robot check','Day plan','Device help','Getting started'].map((name,i)=>({name,time:now-[0,1,4,12][i]*86400000,m:[{text:['Where is AIVA?','Plan my day','How do I pair?','What can you do?'][i],mine:true},{text:['In the hallway.','Review reminders and choose a priority.','My Home → Devices → Pair new device.','I can check devices or prepare tasks.'][i]}]}))}
v=P.v;thread=null;draft='';file=null;editing=-1;apply()}
function save(){try{localStorage.setItem('saV2',JSON.stringify(db))}catch{if($('saNote'))$('saNote').textContent='Storage full or blocked. Session only.'}}
function apply(){const el=document.documentElement;el.classList.toggle('saLight',v.Appearance==='Light'||v.Appearance==='System default'&&matchMedia('(prefers-color-scheme: light)').matches);el.classList.toggle('saReduce',!!v['Reduce motion']);el.style.fontSize=(v['Text size']||16)+'px'}
user()
function close(){S.hidden=true;S.innerHTML=''}
function modal(t,s,fn){S.innerHTML='<section role="dialog" aria-modal="true">'+bar(h(E(t)),ib('close','close','Close'))+s+'<p id="saError" role="alert"></p></section>';S.hidden=false;action=fn;S.querySelector('input,select,button.selected')?.focus()}
const confirm=(t,s,fn)=>modal(t,'<p>'+E(s)+'</p>'+bar(b('ok','Confirm','selected'),b('close','Cancel')),fn)
function edit(t,x,fn){modal(t,'<label>'+E(t)+'<input id="saField" value="'+E(x)+'" maxlength="120"></label>'+b('ok','Save','selected'),()=>{let a=$('saField').value.trim();if(!a)return $('saError').textContent='Enter a value.';fn(a);close();draw()})}
let picks={}
function pick(k,list){picks[k]=list;return row('choose:'+k,k,'settings',v[k]??list[0])}
const sw=(k,on=false,obj=v)=>'<label class="saRow"><span>'+E(k)+'</span><input type="checkbox" role="switch" data-toggle="'+E(k)+'" '+((obj[k]??on)?'checked':'')+'></label>'
const field=(k,type,d,attrs='')=>'<label>'+k+' <output>'+(type==='range'?v[k]??d:'')+'</output><input type="'+type+'" data-pref="'+k+'" '+attrs+' value="'+E(v[k]??d)+'"></label>'
function go(x){path.push([page,tab,sc.scrollTop,current]);page=x;tab=0;close();draw();sc.scrollTop=0}
function back(){let prev=path.pop();if(prev){[page,tab,,current]=prev;draw();sc.scrollTop=prev[2]}}
$('close-home-section').addEventListener('click',e=>{if(root.hidden)return;if(!S.hidden||path.length){e.stopImmediatePropagation();S.hidden?back():close()}},true)
window.showSuite=t=>{stop();close();path=[];tab=0;title.style.fontSize="";page=['Chat','Permissions','Settings'].includes(t)?t:'';root.hidden=T.hidden=!page;sc.classList.remove('saChat');if(page)draw()}
const access={'Device access':['Microphone','Camera','Location','Notifications','Files and media','Contacts','Local network'],'Connected devices':['Personal computer','Mobile devices','Television','Smart home devices','Robot controls','Robot camera'],'Personal data':['Conversation history','Personal memory','Calendar','Tasks and reminders','Career assessment data','Activity history'],'Autonomous actions':['Proactive suggestions','Background task execution','Device automation','Robot movement','File modification','External communication','Cloud AI processing']}
const keys=Object.values(access).flat(),privacy=['Camera','Microphone','Personal memory','Proactive suggestions','Cloud AI processing'],rules=[...access['Connected devices'],'Robot movement','Camera','Microphone','Tasks and reminders','Educational assistance','Career assessment data','External communication','Require approval']
const cat=k=>Object.keys(access).find(g=>access[g].includes(k))||'Members',device=k=>k.includes('Robot')?'AIVA Robot':cat(k)==='Connected devices'?k:'Primary device'
const state=k=>db.privacy.includes(k==='Robot camera'?'Camera':k)?'Restricted':db.access[k]||(['Conversation history','Smart home devices','Robot controls','Tasks and reminders','Notifications'].includes(k)?'Allowed':'Ask every time')
function log(k,result,who=u){db.log.unshift({k,result,who,time:Date.now(),device:device(k)});save()}
if(!db.log.length){log('Microphone','Allowed');log('Robot camera','Denied')}
const rule=i=>db.rules[i]??={}
const initial=(i,k)=>k==='Require approval'?i>1:i===1||['Educational assistance','Tasks and reminders'].includes(k)
function permitted(k){let r=rule(u),n=new Date().toTimeString().slice(0,5),a=r.from||'00:00',z=r.to||'23:59'
if(['Disabled','Restricted'].includes(state(k)))return false
if(admin()||db.requests.some(x=>x.u===u&&x.k===k&&(x.result==='Until revoked'||x.until>Date.now()||x.result==='Once')))return true
return (a<=z?n>=a&&n<=z:n>=a||n<=z)&&(r[k]??initial(u,k))}
function permissions(){
return '<p>Manage who can access your devices, data and AIVA features.</p>'+g(row('privacy','Privacy Mode','permissions',db.privacy.length?'Active':'Off'))+(db.privacy.length?sm('Suspended · '+db.privacy.join(', '))+b('resume','Resume normal mode'):'')+'<div class="saBar saTabs">'+['AIVA Access','Members','Requests'].map((t,i)=>b('tab:'+i,t,i===tab?'selected':'')).join('')+'</div>'+(tab===1?members():tab===2?requests():Object.entries(access).map(([a,list])=>h(a)+g(list.map(k=>row('permission:'+k,k,{'Camera':'camera','Microphone':'mic','Location':'my-home','Notifications':'notifications','Personal computer':'laptop','Mobile devices':'phone','Television':'tv','Conversation history':'chat','Robot camera':'camera','Calendar':'calendar','Tasks and reminders':'tasks'}[k]||'permissions',state(k))).join(''))).join(''))}
function members(){return h('Household')+sm('Private messages and memories stay with each profile.')+g(names.map((n,i)=>row('member:'+i,E(db.users[i]?.v.Name||n),'person',roles[i])).join(''))}
function member(i){let r=rule(i);return h(names[i]+' · '+roles[i])+(!admin()||i===0?sm('Administrator settings are restricted.'):g(rules.map(k=>sw(k,initial(i,k),r)).join(''))+h('Access hours')+['from','to'].map((k,j)=>'<label>'+k+'<input type="time" data-hours="'+k+'" value="'+(r[k]||['00:00','23:59'][j])+'"></label>').join(''))}
function requests(){let html=['',''];db.requests.forEach((r,i)=>{if(r.until<Date.now())r.result='Expired';if(!admin()&&r.u!==u)return
html[r.result?1:0]+=g('<div style="padding:14px">'+(r.u?names[r.u]:'AIVA')+' · '+E(r.why)+sm(device(r.k)+' · '+date(r.time))+(r.result?sm(r.result)+(r.until>Date.now()||r.result==='Until revoked'?b('deny:'+i,'Revoke'):''):admin()?bar(b('allow:'+i,'Allow once'),b('review:'+i,'Review'),b('deny:'+i,'Deny')):'Awaiting approval')+'</div>')})
return h('Pending')+(html[0]||'No pending requests')+h('History')+html[1]}
let permissionKey;function permission(k){let os=access['Device access'].includes(k),last=db.log.find(x=>x.k===k&&x.result==='Allowed')
let why='Hear spoken commands|Capture selected images|Use location for nearby routines|Show alerts|Read selected files|Find recipients by name|Find devices on Wi-Fi|Interact with laptop|Read phone battery|Control playback|Read and change appliance states|Check status and controls|View robot camera|Reopen your own messages|Recall preferences|Check availability|Create tasks and reminders|Explain shared results|Review access events|Suggest routines|Run approved tasks while away|Apply appliance routines|Drive the robot|Create or change files|Send messages|Process prompts remotely'.split('|')
modal(k,icon('permissions')+'<p>'+why[keys.indexOf(k)]+'. '+device(k)+'</p>'+sm('AIVA rule · '+state(k)+' · Last allowed '+(last?date(last.time):'Never'))+(os?'<p>Your browser controls actual access separately.</p>'+b('system','Open system settings'):'')+(admin()?g(['Allowed','Ask every time','Disabled'].map(x=>row('grant:'+x,x,'permissions')).join('')):sm('Administrator required')))
permissionKey=k}
function logPage(){let logs=db.log.filter(x=>admin()||x.who===u)
return ['Member','Device','Category'].map((k,i)=>'<select aria-label="'+k+'" id="saLog'+i+'"><option value="">All · '+k+'</option>'+[...new Set(logs.map(x=>[names[x.who],x.device,cat(x.k)][i]))].map(x=>'<option>'+x+'</option>').join('')+'</select>').join('')+logs.map(x=>'<p data-log="'+[names[x.who],x.device,cat(x.k)].join('|')+'">'+E(x.k)+' · '+E(x.result)+sm(names[x.who]+' · '+x.device+' · '+date(x.time))+'</p>').join('')}

const groups={'Personalization':['Appearance','Language','Voice & Speech','Assistant Preferences','Notifications'],'AIVA Intelligence':['Memory & Personalization','Proactive Assistance','AI Processing','Wake Word'],'Devices & Household':['Connected Devices','Robot Settings','Smart Home','Household Members'],'Privacy & Data':['Permissions','Privacy & Security','Data Management','Backup & Restore'],'System':['Connectivity','Storage','Software Updates','Help & Support','About AIVA']}
const languages=['English','Malayalam','Hindi','Spanish'],link=k=>row('go:'+k,k),settings=()=>'<input id="saSearch" type="search" placeholder="Search settings" aria-label="Search settings">'+g(b('go:Account',(P.photo?'<img class="saFace" src="'+P.photo+'">':'<div class="saFace">'+E(v.Name[0])+'</div>')+'<span>'+E(v.Name)+sm(E(v.Email)+' · '+roles[u])+'</span>'+icon('chevron'),'saRow'))+Object.entries(groups).map(([t,list])=>'<section>'+h(t)+g(list.map((x,i)=>row('go:'+x,x,['settings','chat','mic','person','notifications'][i],v[x]||'')).join(''))+'</section>').join('')
const toggleList=s=>g(s.split('|').map(k=>sw(k)).join('')),range=(k,d)=>field(k,'range',d,'min="0" max="100"'),editRow=k=>row('edit:'+k,k,'edit',v[k]||'Set')
const robot=()=>v['Robot name']||'AIVA Robot',connected=()=>!db.off
function detail(){
switch(page){
case 'Account':return row('photo','Profile picture','person')+g(['Name','Email','Household'].map(editRow).join(''))+pick('Authentication',['Device lock','Ask at sign-in'])+sm('Sample profiles · Authentication is simulated.')+row('profiles','Switch profile','person')+b('out','Sign out')
case 'Appearance':return bar(...['Dark','Light','System default'].map((k,i)=>b('theme:'+k,'<span style="border:1px solid #888;border-radius:6px;padding:8px;background:'+['#161616;color:white','#eee;color:black','var(--surface)'][i]+'">Aa</span>'+k,(v.Appearance||'Dark')===k?'selected':'')))+field('Text size','range',16,'min="14" max="21"')+sw('Reduce motion')
case 'Language':return pick('Language',languages)+sm('Language preference for AIVA. Interface text is in English.')
case 'Voice & Speech':return pick('Assistant voice',['Default',...(window.speechSynthesis?.getVoices()||[]).map(x=>x.name)])+b('preview','Preview voice')+range('Speaking speed',50)+range('Response volume',80)+pick('Input language',languages)+sw('Spoken responses')+sw('Voice feedback')
case 'Assistant Preferences':return editRow('Assistant name')+pick('Response style',['Friendly','Professional','Casual'])+pick('Response length',['Balanced','Concise','Detailed'])+pick('Preferred language',languages)+pick('Preferred device',['This phone',robot(),...dev().map(x=>x.name)])
case 'Notifications':return toggleList('Task reminders|Scheduled activities|AI task completion|Permission requests|Device alerts|Robot alerts|Career Guide updates|Proactive suggestions|Sound|Vibration')
case 'Memory & Personalization':return 'AIVA can use your saved notes to personalize replies on this profile.'+sw('Remember preferences',true)+sw('Personal memory')+pick('Retention',['Until removed','30 days','90 days'])+h('Saved memories')+(P.memory.map((x,i)=>row('memory:'+i,E(x),'edit')).join('')||'No saved memories')+bar(b('remember','Add memory'),b('clearMemory','Clear memory'))
case 'Proactive Assistance':return toggleList('Enable proactive assistance|Task suggestions|Contextual reminders|Routine suggestions')+pick('Frequency',['Balanced','Low','High'])+field('Quiet from','time','22:00')+field('Quiet until','time','07:00')
case 'AI Processing':return pick('AI Processing',['Local','Automatic','Cloud-assisted'])+'Local sample commands run on this device. Automatic uses local commands here. Cloud AI is unavailable. No prompts are sent to a cloud assistant.'
case 'Wake Word':return editRow('Wake phrase')+sm('Always-on listening unavailable in this browser.')
case 'Connected Devices':case 'Smart Home':return g(row('go:Robot Settings',E(robot()),'sensor',connected()?'Connected':'Offline')+dev().map((d,i)=>row('device:'+i,E(d.name),d.kind,d.off?'Offline':'Connected')).join(''))+b('pair','+ Add a device')
case 'Device':{let d=dev()[current];return h(E(d.name))+sm(d.off?'Offline':d.connection)+g(row('rename','Rename','edit')+row('preferred','Preferred response device','check',v['Preferred device']===d.name?'Selected':'')+link('Permissions'))+bar(b('disconnect',d.off?'Reconnect':'Disconnect'),b('remove','Remove device'))}
case 'Robot Settings':return editRow('Robot name')+sm((connected()?'Connected · 100%':'Offline')+' · Sample firmware 1.4')+bar(connected()?b('stop','Emergency stop','selected'):'',b('offline',connected()?'Disconnect':'Reconnect'))+sm(db.stopped?'Simulation stopped · obstacle avoidance active':'Simulated controls · Obstacle avoidance always active')+range('Movement speed',25)+pick('Camera preferences',['Ask every time','Disabled'])+range('Speaker volume',60)+sw('Automatic docking')+row('diagnostics','Device diagnostics','sensor')
case 'Household Members':return members()
case 'Privacy & Security':return link('Permissions')+row('privacy','Privacy Mode','permissions')+pick('Auto-lock',['On exit','After 5 minutes'])+sm('Sample lock preference only.')
case 'Data Management':case 'Storage':return h((new Blob([JSON.stringify(P)]).size/1024).toFixed(1)+' KB · This profile')+row('go:History','Conversation history','history',P.chats.length)+sm('Generated files remain in your downloads. Temporary attachments are cached in this session.')+pick('Chat retention',['Until deleted','30 days','90 days'])+g(row('export','Export personal data','file')+row('cache','Clear cache','refresh')+row('deleteData','Delete profile data','close'))
case 'Backup & Restore':return sm('Local snapshot of this profile only.')+bar(b('backup','Back up now'),b('restore','Restore backup'))
case 'Connectivity':return (navigator.onLine?'Browser online':'Offline')+' · AIVA hardware is simulated.'+link('Connected Devices')
case 'Software Updates':return 'Update service unavailable in this prototype.'+b('check','Check again')
case 'Help & Support':return '<details><summary>Pair a device</summary>Open My Home, select Pair new device and confirm the Wi-Fi code.</details><details><summary>Control access</summary>Use Permissions to manage requests and privacy.</details>'+link('Permissions')
case 'About AIVA':return '<center>'+h('AIVA')+'Prototype 1.0 · Sample firmware 1.4</center><p>A personal assistant for family life, learning and household devices.</p>'+link('Software Updates')+'<details><summary>Privacy policy</summary>Sample conversations and preferences are stored locally. Browser voice recognition may use an external service.</details><details><summary>Terms of service</summary>For demonstration only. No live robot protection or emergency control.</details><details><summary>Open-source licenses</summary>Pixelify Sans · OFL. jsPDF and PptxGenJS · MIT.</details>'
case 'Member':return member(current)
case 'Activity':return logPage()
case 'History':return historyPage()
default:return page==='Settings'?settings():permissions()}}
function historyPage(){if(!permitted('Conversation history'))return 'History restricted'
let sets=['Today','Yesterday','Previous 7 days','Older conversations'].map(()=>[])
P.chats.forEach((c,i)=>{let days=Math.floor((new Date().setHours(24,0,0,0)-c.time)/86400000);sets[Math.min(3,days>7?3:days>1?2:days)].push(i)})
return '<input id="saSearch" placeholder="Search conversations" aria-label="Search conversations">'+sets.map((ids,j)=>!ids.length?'':'<section>'+h(['Today','Yesterday','Previous 7 days','Older conversations'][j])+g(ids.sort((a,b)=>Number(!!P.chats[b].pin)-Number(!!P.chats[a].pin)||P.chats[b].time-P.chats[a].time).map(i=>row('thread:'+i,E(P.chats[i].name),'chat',P.chats[i].pin?'Pinned':'')).join(''))+'</section>').join('')+(P.chats.length?'':'No conversations yet.')}
const wave=()=>'<div class="saWave '+(voice?'talk':'')+'">'+[8,18,28,15,42,26,34,12,24,16,8].map((x,i)=>'<i style="height:'+x+'px;animation-delay:-'+i*.16+'s"></i>').join('')+'</div>'
const light=()=>dev().find(d=>d.id==='light')
function message(m,i){let a=m.kind,t=m.text
return '<div class="saMsg '+(m.mine?'mine':'')+'" data-msg="'+i+'" tabindex="0">'+(m.mine?'':bar(icon('spark'),E(v['Assistant name']||'AIVA')))+E(t)+(m.image?'<img src="'+m.image+'" alt="Selected attachment">':'')+sm(date(m.time||thread.time))+(m.ask?bar(b('yes:'+i,'Allow once'),b('no:'+i,'Deny')):a==='light'?b('toggleLight',light()?.on?'Turn off':'Turn on'):a==='robot'?bar(b('home','View robot'),b('go:Robot Settings','Open controls')):a==='task'?bar(b('task:'+i,'View task'),b('task:'+i,'Edit')):a==='camera'&&permitted('Robot camera')?camera(false):'')+'</div>'}
function camera(big){return '<div style="padding:12px;background:#333;color:white;text-align:center"><svg viewBox="0 0 240 115" width="100%" aria-label="Simulated hallway"><path d="M0 0L82 28H158L240 0M0 115L82 85H158L240 115M82 28V85M158 28V85M104 85V42H139V85M45 98V33L64 40V91M184 94V42L210 28V104" fill="none" stroke="#bbb"/></svg>Simulated hallway preview</div>'+(big?'':b('expand','Expand'))}
function chat(){return '<div id="saFeed">'+(voice?'<div class="saEmpty">'+wave()+h(voice)+bar(b('mute',muted?'Unmute':'Mute'),b('interrupt','Interrupt'),b('end','End voice'))+'</div>':thread?.m.length?thread.m.map(message).join(''):'<div class="saEmpty">'+wave()+h('How can I help you?')+bar(...['Control a device','Plan my day','Ask a question','Check on my robot'].map((x,i)=>b('chip:'+i,x)))+'</div>')+'</div>'+(file?b('drop',E(file.name)+' ×'):'')+'<div id="saCompose">'+ib('attach','plus','Attachments')+'<textarea rows="1" id="saText" placeholder="Ask AIVA anything..." aria-label="Message">'+E(draft)+'</textarea><div id="saSend">'+sendButton()+'</div></div>'}
function sendButton(){return draft.trim()||file?ib('send','send','Send'):ib('voice','mic','Voice conversation')}
function draw(){if(!page)return;save();let c=page==='Chat';sc.classList.toggle('saChat',c);title.textContent=page;title.style.fontSize='1.38rem'
if(c)title.insertAdjacentHTML('beforeend',sm(navigator.onLine?'Connected to AIVA · Simulation':'Offline · Local only'))
T.innerHTML=c?ib('go:History','history','History')+ib('new','plus','New conversation'):page==='Permissions'?ib('go:Activity','history','Activity'):''
root.innerHTML='<div role="status" id="saNote"></div>'+(P.out?b('profiles','Sign in · Sample profiles'):c?chat():detail())
if($('saFeed'))$('saFeed').scrollTop=$('saFeed').scrollHeight}
function stop(){voice='';rec?.abort();rec=null;window.speechSynthesis?.cancel()}
function say(t){if(!window.speechSynthesis)return modal('Speech unavailable','Use text in this browser.')
let a=new SpeechSynthesisUtterance(t);a.volume=(v['Response volume']??80)/100;a.rate=.5+(v['Speaking speed']??50)/100;a.voice=speechSynthesis.getVoices().find(x=>x.name===v['Assistant voice'])||null
if(voice){voice='Speaking';draw();a.onend=()=>{if(voice)listen()}}
speechSynthesis.speak(a)}
function listen(){let R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R||!permitted('Microphone'))return modal('Voice unavailable','Check microphone permission or continue typing.')
stop();muted=false;voice='Listening';draw();let r=rec=new R();r.lang=['en-IN','ml-IN','hi-IN','es-ES'][Math.max(0,languages.indexOf(v['Input language']))]
r.onresult=e=>{if(rec!==r)return;rec=null;voice='Understanding';send(e.results[0][0].transcript)}
r.onend=r.onerror=()=>{if(r===rec){rec=null;voice='';draw();$('saNote').textContent='Listening ended. Check access or try again.'}}
try{r.start()}catch{r.onerror()}}
function send(t){if(!t&&!file)return
if(!thread){thread={name:(t||file.name).slice(0,40),time:Date.now(),m:[]};if(permitted('Conversation history'))P.chats.unshift(thread)}
let c=thread;c.time=Date.now();if(editing>=0)c.m.splice(editing);editing=-1
let m={text:'Processing…',time:Date.now()}
c.m.push({mine:true,text:t+(file?'\n'+file.name:''),image:file?.image,time:c.time},m);file=null;draft='';draw()
setTimeout(()=>{if(thread!==c||!c.m.includes(m)){m.text='Interrupted';save();return}
let k=/camera|feed/i.test(t)?'Robot camera':/light/i.test(t)?'Smart home devices':/presentation|create.*task/i.test(t)?'Tasks and reminders':/robot|where.*aiva/i.test(t)?'Robot controls':/send|email/i.test(t)?'External communication':/save|delete|modify/i.test(t)?'File modification':''
m.k=k;m.cmd=t
if(k&&!permitted(k)){m.text='Access restricted · '+k;log(k,'Denied')}
else if(k&&(state(k)==='Ask every time'||rule(u)['Require approval']||['Robot camera','External communication','File modification','Tasks and reminders'].includes(k))){m.ask=true;m.text='Permission required · '+(k==='Robot camera'?'Show a simulated camera preview for this message?':k==='Tasks and reminders'?'Add Project Presentation to My Workflow for Friday at 5 PM?':k+' · '+t+' (simulation only)')}
else execute(m)
if(voice)voice='Responding';draw();if(voice||v['Spoken responses'])say(m.text)},550)}
function execute(m){let k=m.k;m.ask=false
if(k&&!permitted(k)){m.text='Permission denied';return}
if(k){let grant=db.requests.find(x=>x.u===u&&x.k===k&&x.result==='Once');if(grant)grant.result='Used';log(k,'Allowed')}
if(k==='Smart home devices'){let d=light();if(!d||d.off){m.text='Living room light unavailable';return}
d.on=!/off/i.test(m.cmd);d.state=d.on?'On':'Off';house.refresh();m.text='Living room light · '+d.state+'\nVerified in simulation';m.kind='light'}
else if(k==='Robot controls'){m.text=connected()?'AIVA is in the hallway.':'Robot unavailable';if(connected())m.kind='robot'}
else if(k==='Robot camera'){if(!connected()||v['Camera preferences']==='Disabled'){m.text='Camera unavailable';return}m.text='One-time sample preview';m.kind='camera'}
else if(k==='Tasks and reminders'){let w=window.aivaWorkflowBridge,d=new Date();d.setHours(17,0,0,0);d.setDate(d.getDate()+((5-d.getDay()+7)%7));if(d<Date.now())d.setDate(d.getDate()+7)
m.id='chat-'+Date.now();w.state.tasks.push({id:m.id,name:'Project Presentation',project:'AIVA',duration:60,deadline:+d,priority:'medium',slot:null,completed:false,reminder:null,prerequisite:null})
if(window.aivaWorkflowData.store(w.state)&&w.state.tasks.some(x=>x.id===m.id)){w.render();m.kind='task';m.text='Task created · Project Presentation\nFriday, 5:00 PM · Local task only'}else{w.state.tasks.pop();m.text='Failed to save task'}}
else if(k)m.text='Execution unavailable. No file changed or message sent.'
else m.text=/plan|day/i.test(m.cmd)?'Today’s priorities\n'+(window.aivaWorkflowBridge.state.tasks.filter(x=>!x.completed).slice(0,3).map(x=>'• '+x.name).join('\n')||'No pending tasks.'):/device/i.test(m.cmd)?dev().map(x=>'• '+x.name+' · '+x.state).join('\n'):'I can check devices, plan your day or locate AIVA. General AI answers and file analysis are unavailable in this simulation.'}

function upload(k){let input=document.createElement('input');input.type='file';if(k!=='Documents')input.accept='image/*';if(k==='Camera')input.capture='environment'
input.onchange=()=>{let f=input.files[0];if(!f)return;let owner=P;close();$('saNote').textContent='Loading attachment…'
if(f.size>1500000&&k==='photo')return modal('Image too large','Choose a photo under 1.5 MB.')
if(!f.type.startsWith('image/')||f.size>1500000){file={name:f.name+' · metadata only'};draw();return}
let r=new FileReader();r.onload=()=>{if(P!==owner)return;if(k==='photo')P.photo=r.result;else file={name:f.name,image:r.result};draw()};r.onerror=()=>modal('Attachment failed','Choose another file.');r.readAsDataURL(f)};input.click()}
function menu(i){let m=thread.m[i];modal('Message',g((m.mine?['Copy','Edit','Retry','Read aloud','Delete']:['Copy','Retry','Read aloud','Delete']).map(k=>row('msg:'+i+':'+k,k,'chat')).join('')))}
function handle(e){
if(e.target===S)return close()
let btn=e.target.closest('[data-sa]');if(!btn)return
let [a,x,y]=btn.dataset.sa.split(':'),i=+x,m=thread?.m[i],r=db.requests[i],d=dev()[current]
const commit=fn=>{fn();close();draw()},check=(t,s,fn)=>confirm(t,s,()=>commit(fn))
switch(a){
case 'close':return close()
case 'ok':return action?.()
case 'go':if(page==='Chat')stop();return go(x)
case 'tab':tab=i;break
case 'permission':return permission(x)
case 'system':return modal('System settings','A browser preview cannot open system settings directly. Open site controls beside the address bar and select Permissions.')
case 'grant':return check(permissionKey,'Change AIVA access to '+x+'?',()=>{db.access[permissionKey]=x;log(permissionKey,x)})
case 'member':current=i;return go('Member')
case 'privacy':if(!admin())return modal('Restricted','Administrator required.')
return modal('Privacy Mode','Suspend selected capabilities. Other permitted features stay active.'+privacy.map((k,j)=>'<label class="saRow"><span>'+k+'</span><input type="checkbox" data-private="'+j+'" '+(!db.privacy.length||db.privacy.includes(k)?'checked':'')+'></label>').join('')+b('ok','Apply privacy mode','selected'),()=>commit(()=>{db.privacy=[...S.querySelectorAll('[data-private]:checked')].map(n=>privacy[n.dataset.private])}))
case 'resume':return check('Resume normal mode','Restore previous access rules?',()=>db.privacy=[])
case 'review':return modal(r.why,g(['Once','15 minutes','1 hour','Until revoked'].map(t=>row('allow:'+i+':'+t,t,'history')).join('')))
case 'allow':case 'deny':return check(r.why,a==='deny'?'Deny or revoke this request?':'Grant sample access · '+(y||'Once')+'?',()=>{r.result=a==='deny'?'Denied':y||'Once';r.until=y==='15 minutes'?Date.now()+900000:y==='1 hour'?Date.now()+3600000:null;log(r.k,r.result,r.u)})
case 'choose':current=x;return modal(x,g(picks[x].map((t,j)=>row('choice:'+j,E(t),'check',t===v[x]?'Selected':'')).join('')))
case 'choice':v[current]=picks[current][i];close();break
case 'theme':v.Appearance=x;apply();break
case 'edit':return edit(x,v[x],t=>v[x]=t)
case 'photo':return upload('photo')
case 'profiles':return modal('Choose sample profile',sm('Simulated sign-in · no identity verification')+g(names.map((n,j)=>row('user:'+j,n,'person',roles[j])).join('')))
case 'user':stop();db.u=i;user();P.out=false;close();path=[];page='Settings';break
case 'out':return check('Sign out','Leave this sample profile?',()=>{P.out=true;path=[];page='Settings'})
case 'preview':return say('Hello, I am '+(v['Assistant name']||'AIVA'))
case 'remember':return edit('Add memory','',t=>P.memory.push(t))
case 'memory':return modal(P.memory[i],bar(b('change:'+i,'Edit'),b('forget:'+i,'Remove')))
case 'change':return edit('Memory',P.memory[i],t=>P.memory[i]=t)
case 'forget':return check('Remove memory',P.memory[i],()=>P.memory.splice(i,1))
case 'clearMemory':return check('Clear personal memory','Delete all saved notes for this profile?',()=>P.memory=[])
case 'device':current=i;return go('Device')
case 'rename':return edit('Device name',d.name,t=>{d.name=t.replace(/[<>&"]/g,'');house.refresh()})
case 'preferred':v['Preferred device']=d.name;break
case 'disconnect':return check('Connection',d.off?'Reconnect?':'Disconnect this device?',()=>{d.off=!d.off;if(d.off){d.before={on:d.on,state:d.state,health:d.health,healthLabel:d.healthLabel,connection:d.connection,signal:d.signal};Object.assign(d,{on:false,state:'Unavailable',health:'offline',healthLabel:'Offline',connection:'Offline',signal:'None'})}else Object.assign(d,d.before);house.refresh()})
case 'remove':return confirm('Remove device',d.name,()=>{house.remove(d);if(d.id.startsWith('paired-')){pairedIds.delete(d.id.slice(7));renderLists()}close();back()})
case 'home':case 'pair':close();homeNavButtons[0].click();if(a==='pair')$('close-home').click();return
case 'stop':db.stopped=true;break
case 'offline':return check('Robot connection',connected()?'Disconnect simulated robot?':'Reconnect simulated robot?',()=>{db.off=!db.off;document.querySelector('.home-status span').textContent=db.off?'Offline':'Connected'})
case 'diagnostics':return modal('Diagnostics',connected()?'Sample Wi-Fi strong · Battery 100% · Avoidance active':'Robot offline')
case 'check':return modal('Unable to check','No update server connected.')
case 'backup':return check('Local backup','Replace any previous snapshot?',()=>{db['backup'+u]=structuredClone(P)})
case 'restore':if(!db['backup'+u])return modal('No backup','Create a local backup first.')
return check('Restore backup','Replace current profile data?',()=>{db.users[u]=structuredClone(db['backup'+u]);user()})
case 'deleteData':return check('Delete personal data','Remove this profile’s local chat, memory, preferences and backup? Shared Workflow data stays intact.',()=>{delete db.users[u];delete db['backup'+u];user();P.memory=[];P.chats=[]})
case 'cache':return check('Clear cached attachments','Remove temporary attachments?',()=>{file=null;P.chats.forEach(c=>c.m.forEach(m=>delete m.image))})
case 'export':return check('Export profile','Download this profile including private messages?',()=>{let el=document.createElement('a');el.href=URL.createObjectURL(new Blob([JSON.stringify(P,null,2)],{type:'application/json'}));el.download='AIVA-profile.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000)})
case 'thread':return modal(P.chats[i].name,bar(b('open:'+i,'Open'),b('renameChat:'+i,'Rename'),b('pin:'+i,P.chats[i].pin?'Unpin':'Pin'),b('deleteChat:'+i,'Delete')))
case 'open':thread=P.chats[i];draft='';file=null;editing=-1;close();path=[];page='Chat';break
case 'renameChat':return edit('Conversation name',P.chats[i].name,t=>P.chats[i].name=t)
case 'pin':P.chats[i].pin=!P.chats[i].pin;close();break
case 'deleteChat':return check('Delete conversation',P.chats[i].name,()=>{if(thread===P.chats[i])thread=null;P.chats.splice(i,1)})
case 'new':stop();thread=null;draft='';file=null;editing=-1;break
case 'chip':if(i===2){$('saText').focus();return}return send(['Show devices','Plan my day','','Where is my robot?'][i])
case 'send':stop();return send(draft.trim())
case 'drop':file=null;break
case 'attach':return modal('Attach',g(['Camera','Gallery','Documents','Connected devices'].map((k,j)=>row('attachType:'+k,k,['camera','phone','file','wifi'][j])).join('')))
case 'attachType':if(x==='Connected devices')return modal(x,g(dev().map((d,j)=>row('attachDevice:'+j,E(d.name),d.kind)).join('')))
if(!permitted(x==='Camera'?'Camera':'Files and media'))return modal('Access denied','Review Permissions.')
return upload(x)
case 'attachDevice':file={name:dev()[i].name+' · '+dev()[i].state};close();break
case 'voice':return modal('Voice conversation','Browser speech recognition may send audio to its speech service.'+b('ok','Allow once','selected'),()=>{close();listen()})
case 'end':stop();break
case 'interrupt':return listen()
case 'mute':if(muted)return listen();stop();muted=true;voice='Muted';break
case 'yes':m.ask=false;m.text='Executing…';draw();setTimeout(()=>{if(thread?.m.includes(m)){execute(m);draw()}},350);return
case 'no':m.ask=false;m.text='Permission denied';log(m.k,'Denied');break
case 'toggleLight':return send(light()?.on?'Turn off living room light':'Turn on living room light')
case 'expand':if(permitted('Robot camera'))return modal('Robot camera',camera(true));return
case 'task':otherOptions[0].click();window.aivaWorkflowBridge.openManual(m.id,$('wf-tab-tasks'));return
case 'msg':close()
if(y==='Copy')return navigator.clipboard?.writeText(m.text).catch(()=>modal('Copy manually',E(m.text)))
if(y==='Read aloud')return say(m.text)
if(y==='Delete')return check('Delete message','Remove this message?',()=>thread.m.splice(i,1))
if(y==='Retry')return send(m.mine?m.text:thread.m[i-1]?.text||'')
draft=m.text;editing=i;draw();$('saText').focus();return
}
draw()}
T.onclick=S.onclick=root.onclick=handle
root.addEventListener('pointerdown',e=>{let el=e.target.closest('[data-msg]');if(el&&!e.target.closest('button'))hold=setTimeout(()=>menu(+el.dataset.msg),600)})
for(let ev of ['pointerup','pointercancel','pointermove'])root.addEventListener(ev,()=>clearTimeout(hold))
root.oncontextmenu=e=>{let el=e.target.closest('[data-msg]');if(el){e.preventDefault();menu(+el.dataset.msg)}}
document.addEventListener('keydown',e=>{if(root.hidden)return;if(e.key==='Escape'&&!S.hidden)close();if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){if(e.target.id==='saText'){e.preventDefault();stop();send(draft.trim())}else if(e.target.id==='saField')action();else if(e.target.dataset.msg)menu(+e.target.dataset.msg)}})
root.oninput=e=>{let t=e.target
if(t.id==='saText'){draft=t.value;t.style.height='auto';t.style.height=t.scrollHeight+'px';$('saSend').innerHTML=sendButton()}
if(t.id==='saSearch'){let count=0;root.querySelectorAll('section').forEach(s=>{let any=false;s.querySelectorAll('.saRow').forEach(r=>{let [a,n]=r.dataset.sa.split(':');r.hidden=!(r.textContent+(a==='thread'?P.chats[n].m.map(m=>m.text).join(' '):'')).toLowerCase().includes(t.value.toLowerCase());if(!r.hidden)any=true});s.hidden=!any;if(any)count++});$('saNote').textContent=count?'':'No matches'}
if(t.dataset.pref){v[t.dataset.pref]=t.value;if(t.type==='range')t.previousElementSibling.textContent=t.value;apply();save()}}
root.onchange=e=>{let t=e.target,k=t.dataset.toggle
if(page==='Member'&&(k||t.dataset.hours)){let value=k?t.checked:t.value,key=k||t.dataset.hours;t.checked=!t.checked;return confirm('Change access',names[current]+' · '+key+' → '+value,()=>{rule(current)[key]=value;log(key,String(value));close();draw()})}
if(k){v[k]=t.checked;apply();save()}
if(t.id.startsWith('saLog')){let n=0;root.querySelectorAll('[data-log]').forEach(p=>{p.hidden=p.dataset.log.split('|').some((x,i)=>$('saLog'+i).value&&$('saLog'+i).value!==x);if(!p.hidden)n++});$('saNote').textContent=n?'':'No matching events'}}
window.visualViewport?.addEventListener('resize',()=>{if(page==='Chat')$('saText')?.scrollIntoView({block:'nearest'})})
for(let event of ['online','offline'])window.addEventListener(event,()=>{if(page==='Chat')draw()})
})()
