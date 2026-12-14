import { useEffect, useRef, useState } from 'react';
import { Gem, Crown, Zap } from 'lucide-react';
import { subscribeMotion, experience, wakeMotion } from '@/lib/experience';
import { deviceTilt } from '@/lib/motion';
import song from '@/assets/arafat.mp3';

export function BrandStage({logo}:{logo:string}) {
 const ref=useRef<HTMLDivElement>(null);
 const logoRef=useRef<HTMLImageElement>(null);
 const discRef=useRef<HTMLDivElement>(null);
 const audioRef=useRef<HTMLAudioElement|null>(null);
 const [playing,setPlaying]=useState(false);
 useEffect(()=>{const el=ref.current;if(!el)return;let visible=true;let x=0,y=0;const io=new IntersectionObserver(([e])=>{visible=Boolean(e?.isIntersecting);el.dataset['offscreen']=String(!visible);if(visible)wakeMotion();});io.observe(el);const off=subscribeMotion(dt=>{if(document.documentElement.dataset['graphics']!=='high'){el.style.transform='none';return false;}if(!visible||experience.reduced||experience.lite){el.style.transform='none';return false;}const tx=(deviceTilt.enabled?deviceTilt.x:experience.x)*9;const ty=(deviceTilt.enabled?deviceTilt.y:experience.y)*7+Math.min(experience.scroll,650)*.025;const k=1-Math.exp(-5*dt);x+=(tx-x)*k;y+=(ty-y)*k;el.style.transform=`translate3d(${x}px,${y}px,0) rotateY(${x*.35}deg) rotateX(${-y*.2}deg)`;return Math.abs(tx-x)+Math.abs(ty-y)>.01;});return()=>{off();io.disconnect();};},[]);
 // Spin is JS-driven so it runs in both Low and High graphics (Low disables CSS animations).
 useEffect(()=>{
  const img=logoRef.current,disc=discRef.current;if(!img||!disc)return;
  if(!playing){img.style.transform='';disc.style.transform='translate(-50%,-50%) scale(.6)';disc.style.opacity='0';return;}
  let raf=0;const start=performance.now();
  const tick=(now:number)=>{const t=(now-start)/1000;const out=Math.min(1,t/0.6);
   img.style.transform=`translateZ(12px) rotate(${t*90}deg)`;
   disc.style.opacity=String(out);
   disc.style.transform=`translate(calc(-50% + ${out*70}px),-50%) scale(${.6+out*.4}) rotate(${t*240}deg)`;
   raf=requestAnimationFrame(tick);};
  raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
 },[playing]);
 useEffect(()=>()=>{const a=audioRef.current;if(a){a.pause();a.src='';}audioRef.current=null;},[]);
 const toggle=()=>{
  let a=audioRef.current;
  if(!a){a=new Audio(song);a.loop=false;a.volume=0.45;a.onended=()=>{setPlaying(false);};audioRef.current=a;}
  if(playing){a.pause();a.currentTime=0;setPlaying(false);return;}
  a.currentTime=0;a.play().then(()=>setPlaying(true)).catch(()=>setPlaying(false));
 };
 return <div ref={ref} className="brand-sculpture"><div className="brand-orbit orbit-one" aria-hidden="true"/><div className="brand-orbit orbit-two" aria-hidden="true"/><div className="crest-float"><div className="crest-prism"><div className="crest-side"/><div ref={discRef} className="cassette-disc" aria-hidden="true"><span className="cassette-hole"/></div><button type="button" className="crest-play" onClick={toggle} aria-pressed={playing} aria-label={playing?'Stop ARAFAT song':'Play ARAFAT song'}><img ref={logoRef} src={logo} alt="" width={192} height={192}/></button></div></div><div className="floating-token token-one" aria-hidden="true"><Gem/></div><div className="floating-token token-two" aria-hidden="true"><Crown/></div><div className="floating-token token-three" aria-hidden="true"><Zap/></div></div>;
}
