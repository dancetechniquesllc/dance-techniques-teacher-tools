/* Frame metadata and recurring availability. Capture/compositing stays in Photo Frames. */
(function(root){
 'use strict';
 const defaults={
  valentines:{start:'02-01',end:'02-14'},stPatricks:{start:'03-01',end:'03-17'},spring:{start:'03-01',end:'05-31'},
  easter:{holiday:'easter',startOffset:-14,endOffset:0},summer:{start:'06-01',end:'08-31'},backToSchool:{start:'08-01',end:'09-30'},
  fall:{start:'09-01',end:'11-30'},halloween:{start:'10-01',end:'10-31'},thanksgiving:{holiday:'thanksgiving',start:'11-01',endOffset:0},
  winter:{start:'12-01',end:'02-last'},christmas:{start:'12-01',end:'12-31'},newYear:{start:'12-26',end:'01-07'}
 };
 const specifications={
  'birthday-ballerina':{categories:['celebrations']},'birthday-boy':{categories:['celebrations']},'class-star':{categories:['celebrations']},'first-day-of-dance':{categories:['celebrations']},
  'ballet-skill-of-the-week':{categories:['skills']},'tap-skill-of-the-week':{categories:['skills']},'first-position':{categories:['skills']},
  'group-photo':{categories:['groups'],orientation:'landscape',aspectRatio:3/2},
  'twinkle-toes-group':{categories:['seasonal','groups'],orientation:'landscape',aspectRatio:4/3,seasonal:'christmas'},
  'christmas-group':{categories:['seasonal','groups'],orientation:'landscape',aspectRatio:1672/941,seasonal:'christmas'},
  'christmas-tree':{categories:['seasonal'],seasonal:'christmas'},'santa-hat':{categories:['seasonal'],seasonal:'christmas'},
  halloween:{categories:['seasonal'],seasonal:'halloween',availability:{fromYear:2027}},
  thanksgiving:{categories:['seasonal'],seasonal:'thanksgiving',availability:{fromYear:2027,start:'11-01',end:'11-30',holiday:null}},
  'group-thankful':{categories:['seasonal','groups'],orientation:'landscape',aspectRatio:3/2,seasonal:'thanksgiving',availability:{fromYear:2027,start:'11-01',end:'11-30',holiday:null}},
  'hispanic-heritage':{categories:['seasonal'],seasonal:'heritage',availability:{fromYear:2027,start:'09-01',end:'10-31'}},
  measurements:{categories:['recital'],aspectRatio:3/4,availability:{start:'12-01',end:'01-31',initialWindow:{start:'2026-11-01',end:'2026-12-31'}}},
  'last-day-of-dance':{categories:['seasonal','celebrations'],availability:{years:[2026],start:'05-01',end:'05-31'}},
  'last-day-of-dance-2027':{categories:['seasonal','celebrations'],availability:{years:[2027],start:'05-01',end:'05-31'}}
 };
 const categories=[['all','All'],['faves','Faves'],['seasonal','Seasonal'],['celebrations','Celebrations'],['skills','Skills'],['recital','Recital'],['everyday','Everyday'],['groups','Groups']];
 const key=date=>date.toISOString().slice(0,10);
 const localDay=(date=new Date(),timeZone='America/Chicago')=>{
  const parts=new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('-');
 };
 const easter=year=>{
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
  return new Date(Date.UTC(year,month-1,day,12));
 };
 const holidayDate=(holiday,year)=>{
  if(holiday==='easter')return easter(year);
  if(holiday==='thanksgiving'){const d=new Date(Date.UTC(year,10,1,12));d.setUTCDate(1+(4-d.getUTCDay()+7)%7+21);return d;}
  return null;
 };
 const monthDay=(value,year)=>{
  if(!/^\d{2}-(\d{2}|last)$/.test(value||''))return null;
  const [month,day]=value.split('-');return day==='last'?new Date(Date.UTC(year,Number(month),0,12)):new Date(Date.UTC(year,Number(month)-1,Number(day),12));
 };
 function isAvailable(frame,date=new Date(),timeZone='America/Chicago'){
  if(frame.active===false||frame.archived)return false;
  const rule=frame.availability||{},today=localDay(date,timeZone),year=Number(today.slice(0,4));
  if(rule.manualOverride===false)return false;if(rule.manualOverride===true)return true;
  if(rule.fromYear&&year<rule.fromYear||rule.untilYear&&year>rule.untilYear||rule.years&&!rule.years.includes(year))return false;
  if(rule.initialWindow&&today>=rule.initialWindow.start&&today<=rule.initialWindow.end)return true;
  if(rule.annual===false)return (!rule.startDate||today>=rule.startDate)&&(!rule.endDate||today<=rule.endDate);
  if(!rule.start&&!rule.end&&!rule.holiday)return true;
  for(const anchor of [year-1,year,year+1]){
   const holiday=holidayDate(rule.holiday,anchor);
   let start=rule.start?monthDay(rule.start,anchor):holiday?new Date(holiday):null;
   let end=rule.end?monthDay(rule.end,anchor):holiday?new Date(holiday):null;
   if(!start||!end)continue;
   if(!rule.start&&holiday)start.setUTCDate(start.getUTCDate()+Number(rule.startOffset||0));
   if(!rule.end&&holiday)end.setUTCDate(end.getUTCDate()+Number(rule.endOffset||0));
   if(end<start){end=monthDay(rule.end,anchor+1);if(!end)continue;}
   if(today>=key(start)&&today<=key(end))return true;
  }
  return false;
 }
 function createRegistry(entries){return entries.map(([name,asset,options,year],index)=>{
  const id=asset.split('/').pop().replace(/\.[^.]+$/,'');const spec={...(specifications[id]||{}),...(options&&typeof options==='object'?options:{})};
  const availability={annual:true,...(defaults[spec.seasonal]||{}),...(spec.availability||{})};
  if(typeof options==='string')Object.assign(availability,{years:[Number(year)],start:options.padStart(2,'0')+'-01',end:options.padStart(2,'0')+'-last'});
  return {id,name,asset,thumbnail:asset,categories:spec.categories||['everyday'],orientation:spec.orientation||'portrait',aspectRatio:spec.aspectRatio||2/3,active:true,archived:false,displayPriority:index,seasonal:spec.seasonal||null,...spec,availability};
 });}
 const cleanPreferences=value=>({favorites:[...new Set(Array.isArray(value?.favorites)?value.favorites.filter(x=>typeof x==='string'):[])].slice(0,200),recent:[...new Set(Array.isArray(value?.recent)?value.recent.filter(x=>typeof x==='string'):[])].slice(0,20),lastUsed:typeof value?.lastUsed==='string'?value.lastUsed:null});
 const visibleFrames=(registry,prefs={},category='all',date=new Date(),timeZone)=>{
  const p=cleanPreferences(prefs);return registry.filter(frame=>isAvailable(frame,date,timeZone)&&(category==='all'||category==='faves'?category!=='faves'||p.favorites.includes(frame.id):frame.categories.includes(category))).sort((a,b)=>{
   if(category==='all'){const ai=p.recent.indexOf(a.id),bi=p.recent.indexOf(b.id);if(ai>=0||bi>=0)return (ai<0?999:ai)-(bi<0?999:bi);const seasonal=Number(b.categories.includes('seasonal'))-Number(a.categories.includes('seasonal'));if(seasonal)return seasonal;}
   return a.displayPriority-b.displayPriority||a.name.localeCompare(b.name);
  });
 };
 const api={defaults,categories,createRegistry,isAvailable,visibleFrames,localDay,holidayDate,cleanPreferences};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.DTPhotoFrameLibrary=api;
})(typeof window==='undefined'?globalThis:window);
