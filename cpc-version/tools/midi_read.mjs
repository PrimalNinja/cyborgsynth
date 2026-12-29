import fs from 'node:fs';
function parse(buf){let p=0;const u32=()=>{const v=buf.readUInt32BE(p);p+=4;return v};const u16=()=>{const v=buf.readUInt16BE(p);p+=2;return v};
 if(buf.toString('latin1',0,4)!=='MThd')throw 'x';p=4;u32();const fmt=u16(),nt=u16(),tpb=u16();const notes=[],progs={},tempos=[];
 for(let t=0;t<nt;t++){p+=4;const len=u32();const end=p+len;let tick=0,rs=0;const on={};
  const vl=()=>{let v=0,b;do{b=buf[p++];v=(v<<7)|(b&127)}while(b&128);return v};
  while(p<end){tick+=vl();let st=buf[p];if(st<128){st=rs}else{p++;if(st<0xF0)rs=st}
   if(st===0xFF){const ty=buf[p++];const l=vl();if(ty===0x51)tempos.push([tick,buf.readUIntBE(p,3)]);p+=l}
   else if(st===0xF0||st===0xF7){p+=vl()}
   else{const c=st&15,k=st>>4;if(k===0xC){const g=buf[p++];if(!(c in progs))progs[c]=g}else if(k===0xD){p++}else{const a=buf[p++],b=buf[p++];
     if(k===9&&b>0){(on[c*128+a]??=[]).push([tick,b])}else if(k===8||(k===9&&b===0)){const q=on[c*128+a];if(q&&q.length){const[s,v]=q.shift();notes.push({s,e:tick,n:a,v,c})}}}}}
  p=end}
 notes.sort((a,b)=>a.s-b.s||a.n-b.n);return{tpb,notes,progs,tempos}}
export {parse};
