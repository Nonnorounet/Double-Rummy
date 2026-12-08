const DR=require(process.argv[2]);
let seed=1;const rng=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const t0=Date.now();let errs=0,turns=0,stuck=0,outs=[0,0,0,0,0,0,0];
for(let g=0;g<200;g++){
  const n=2+g%5; const s=DR.newGame(Array.from({length:n},(_,i)=>({name:'B'+i,kind:'bot'})),g%n,rng);
  let steps=0;
  while(s.phase!=='gameEnd'){
    if(s.phase==='roundEnd'){DR.act(s,0,{type:'next'});continue;}
    const p=s.turn,a=DR.botStep(s,p);const e=DR.act(s,p,a);
    if(e){errs++; if(errs<5)console.log('err',e,JSON.stringify(a)); DR.act(s,p,{type:'discard',card:s.hands[p][0].id});}
    turns++; if(++steps>20000){stuck++;break;}
    const total=s.pack.length+s.discard.length+s.hands.flat().length+s.table.reduce((a,g)=>a+g.cards.length,0);
    if(total!==108){console.log('LOST CARDS',total);process.exit(1)}
    const ids=new Set([...s.pack,...s.discard,...s.hands.flat(),...s.table.flatMap(g=>g.cards)].map(c=>c.id)); if(ids.size!==108){console.log('dup');process.exit(1)}
  }
  if(s.phase==='gameEnd') s.roundPts && outs[6]++;
}
console.log({errs,turns,stuck,ms:Date.now()-t0,avgTurnsPerGame:turns/200});
// rule checks
const A=DR.analyse,c=(r,s,id)=>({id:id??Math.random(),r,s});
console.log('run A23',!!A([c(1,'H'),c(2,'H'),c(3,'H')]),'QKA',!!A([c(12,'H'),c(13,'H'),c(1,'H')]),'KA2',!!A([c(13,'H'),c(1,'H'),c(2,'H')]),
 'set dup',!!A([c(7,'H'),c(7,'H'),c(7,'S')]),'2 jokers',!!A([c(7,'H'),c(0,'J'),c(0,'J')]),'gap J',JSON.stringify(A([c(5,'S'),c(0,'J'),c(7,'S')]).cards.map(x=>x.v)),
 'mixed suit run',!!A([c(5,'S'),c(6,'H'),c(7,'S')]));
const g={...A([c(5,'S'),c(6,'S'),c(7,'S')]),id:0};
console.log('add 8',!!DR.tryAdd(g,[c(8,'S')]),'add 9',!!DR.tryAdd(g,[c(9,'S')]),'add J',!!DR.tryAdd(g,[c(0,'J')]),'add 4,8',!!DR.tryAdd(g,[c(4,'S'),c(8,'S')]));
