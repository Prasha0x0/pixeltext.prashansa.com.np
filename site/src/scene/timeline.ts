export const reviewTime = 7;
const unit = (value:number) => Math.max(0, Math.min(1,value));
function smooth(value:number) { const t=unit(value); return t*t*(3-2*t); }
function ease(start:number,end:number,time:number) {return smooth((time-start)/(end-start));}

export function scanPosition(seconds:number) {return unit((seconds-4)/6);}
export function liftPosition(seconds:number) {return Math.max(0,Math.min(1.2,(seconds-4)/6));}
export function readingTime(elapsed:number) {return 4+unit(elapsed/2.5)*7.2;}
export function wordPose(scan:number,bottom:number,confidence:number) {
  const progress = smooth((scan-bottom)/.17);
  return {progress,height:progress*(.22+.73*unit(confidence/100)),
    tremor:confidence<90 ? progress*.013*Math.sin(scan*120+bottom*39) : 0};
}

/** Opening on a word already read lets the end return to the same relief. */
export function frameAt(seconds:number) {
  const t=((seconds%21)+21)%21;
  const back=1-ease(17.5,21,t);
  return {
    elapsed:t,
    chapter:t<4?'paper':t<9.35?'scan':t<17?'proof':'return',
    track:ease(0,3.2,t)*(1-ease(3.2,5,t)),
    sweep:ease(3.2,9.8,t)*back,
    widen:Math.sin(Math.PI*ease(3.2,9.8,t)),
    settle:ease(11.5,15,t),
    proofExit:ease(17.5,19.65,t),
    returnInk:ease(19.65,21,t),
    portraitWide:1-ease(3.4,5.5,t)+ease(17.5,20.7,t),
    portraitSettle:ease(10.6,13.4,t),
    pullback:ease(11.4,15.6,t)*(1-ease(17.4,20.5,t)),
    mark:ease(9.35,9.85,t)*back,
    fall:ease(9.95,10.65,t)*back,
    glide:ease(15.6,17.6,t)*(1-ease(17.7,20.5,t)),
  };
}
