const DR=require(process.argv[2]);
let seed=7;const rng=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const per=[[],[],[],[],[],[],[]];
for(let g=0;g<100;g++){const n=2+g%5;const s=DR.newGame(Array.from({length:n},(_,i)=>({name:'B'+i,kind:'bot'})),0,rng);
 let t=0,steps=0; while(s.phase!=='gameEnd'&&steps<30000){ if(s.phase==='roundEnd'){per[s.round].push(t/n);t=0;DR.act(s,0,{type:'next'});continue;}
 const p=s.turn;const a=DR.botStep(s,p);DR.act(s,p,a);if(a.type==='draw')t++;steps++;}
 if(s.phase==='gameEnd')per[6].push(t/n);}
console.log(per.map(a=>a.length+' rounds, avg '+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1)+' turns/player, max '+Math.max(...a).toFixed(0)).join('\n'));
