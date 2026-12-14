import { useEffect, useRef, type ReactNode, type PointerEvent } from 'react';
import { deviceTilt, pointerTilt } from '@/lib/motion';
import { experience, subscribeMotion, wakeMotion } from '@/lib/experience';
import { cn } from '@/lib/utils';
import { observeViewport } from '@/lib/viewport';
export function Fly({ children, i=0, className }: {children:ReactNode;i?:number;className?:string}) {
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=ref.current;if(!el)return;const off=observeViewport(el,visible=>{el.dataset['offscreen']=String(!visible);if(visible&&!el.classList.contains('in'))el.classList.add('in');});return off;},[]);
 return <div ref={ref} className={cn('fly',className)} style={{animationDelay:`${i%4*65}ms`}}>{children}</div>;
}
export function Tilt({children,className}:{children:ReactNode;className?:string}) {
 const ref=useRef<HTMLDivElement>(null);const target=useRef({x:0,y:0,press:0});const bounds=useRef<DOMRect|null>(null);
 useEffect(()=>{const el=ref.current;if(!el)return;let visible=false,dirty=true;const current={x:0,y:0,press:0};let previousScroll=experience.scroll, drift=0;const unobserve=observeViewport(el,inView=>{visible=inView;el.dataset['offscreen']=String(!visible);if(visible){dirty=true;previousScroll=experience.scroll;wakeMotion();}else{target.current={x:0,y:0,press:0};bounds.current=null;delete el.dataset['pressed'];}});
 const off=subscribeMotion(dt=>{if(!visible)return false;if(experience.reduced){dirty=true;if(el.style.transform!=='none')el.style.transform='none';return false;}const scrollDelta=experience.scroll-previousScroll;previousScroll=experience.scroll;drift+=(Math.max(-.12,Math.min(.12,scrollDelta*.005))-drift)*(1-Math.exp(-9*dt));const x=target.current.x+(deviceTilt.enabled?deviceTilt.x*.28:0);const y=target.current.y+drift+(deviceTilt.enabled?deviceTilt.y*.28:0);const error=Math.abs(x-current.x)+Math.abs(y-current.y)+Math.abs(target.current.press-current.press);if(!dirty&&error<.001&&Math.abs(drift)<.001)return false;dirty=false;const k=1-Math.exp(-13*dt);current.x+=(x-current.x)*k;current.y+=(y-current.y)*k;current.press+=(target.current.press-current.press)*k;
 el.style.transform=`perspective(1000px) rotateX(${-current.y*7}deg) rotateY(${current.x*9}deg) scale(${1-current.press*.018})`;el.style.setProperty('--pointer-x',`${50+current.x*40}%`);el.style.setProperty('--pointer-y',`${50+current.y*40}%`);
 return Math.abs(x-current.x)+Math.abs(y-current.y)+Math.abs(target.current.press-current.press)>.001 || Math.abs(drift)>.001;});return()=>{off();unobserve();};},[]);
 const follow=(e:PointerEvent<HTMLDivElement>)=>{if(experience.reduced)return;if(e.pointerType==='touch'&&e.type==='pointermove')return;const r=bounds.current??e.currentTarget.getBoundingClientRect();bounds.current=r;const p=pointerTilt(e.clientX-r.left,e.clientY-r.top,r.width,r.height);const strength=e.pointerType==='touch'?.4:1;target.current={x:p.x*strength,y:p.y*strength,press:target.current.press};wakeMotion();};
 const reset=()=>{bounds.current=null;target.current={x:0,y:0,press:0};if(ref.current)delete ref.current.dataset['pressed'];wakeMotion();};
 return <div ref={ref} className={cn('tactile-tilt',className)} onPointerMove={follow} onPointerDown={e=>{bounds.current=e.currentTarget.getBoundingClientRect();follow(e);target.current.press=1;e.currentTarget.dataset['pressed']='true';wakeMotion();}} onPointerUp={reset} onPointerLeave={reset} onPointerCancel={reset}>{children}</div>;
}
