// Turns .frames/*.html into site images, social images and 10 short videos.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const R=path.resolve(__dirname,'..'),F=R+'/.frames',S=R+'/site/img',C=R+'/social';
(async()=>{for(const d of[S+'/pins',C+'/pins',C+'/profile',C+'/videos'])fs.mkdirSync(d,{recursive:true});
const jobs=JSON.parse(fs.readFileSync(F+'/jobs.json')).filter(j=>!process.argv[2]||j[0].startsWith(process.argv[2])),b=await chromium.launch(),p=await b.newPage();
for(const[n,w,h]of jobs){await p.setViewportSize({width:w,height:h});await p.goto('file://'+F+'/'+n+'.html');await p.evaluate(()=>document.fonts.ready);
const over=await p.evaluate(()=>{const t=document.querySelector('.t');return t&&(t.scrollHeight>t.clientHeight+2||t.scrollWidth>t.clientWidth+2||document.body.scrollHeight>innerHeight+2)});if(over)console.log('OVERFLOW',n);
const o=n.startsWith('pin__')?S+'/pins/'+n.slice(5)+'.png':n.startsWith('v__')?F+'/'+n+'.png':n=='og'||n=='icon'?S+'/'+n+'.png':C+'/profile/'+n+'.png';await p.screenshot({path:o})}
await b.close();
const T=[3,3,3,3,3,3.5],X=.35;
for(const s of new Set(jobs.filter(j=>j[0].startsWith('v__')).map(j=>j[0].split('__')[1]))){
const a=['-y','-loglevel','error'];T.forEach((t,i)=>a.push('-loop','1','-t',String(t+(i<5?X:0)),'-r','30','-i',`${F}/v__${s}__${i}.png`));
a.push('-f','lavfi','-i','anullsrc=r=44100:cl=stereo');let f='',l='[0:v]',o=0;for(let i=1;i<6;i++){o+=T[i-1];f+=`${l}[${i}:v]xfade=transition=slideleft:duration=${X}:offset=${o}[x${i}];`;l=`[x${i}]`}
a.push('-filter_complex',f+l+'format=yuv420p[v]','-map','[v]','-map','6:a','-shortest','-c:v','libx264','-crf','24','-preset','medium','-c:a','aac','-movflags','+faststart',`${C}/videos/${s}.mp4`);execFileSync('ffmpeg',a)}
for(const f of fs.readdirSync(S+'/pins'))fs.copyFileSync(S+'/pins/'+f,C+'/pins/'+f);console.log('done')})();
