export const deviceTilt={x:0,y:0,enabled:false};
export function clampTilt(value:number){return Math.max(-1,Math.min(1,value));}
export function pointerTilt(x:number,y:number,width:number,height:number){return {x:clampTilt(x/Math.max(width,1)*2-1),y:clampTilt(y/Math.max(height,1)*2-1)};}
/** Continuous, reversible depth offset, with no abrupt end-of-scroll clamp. */
export function scrollDepth(scroll:number){return Math.tanh(Math.max(0,scroll)/1800);}
