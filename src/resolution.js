// Preserve the display aspect ratio for portrait, widescreen and 16:9.
export function renderScale(width,height,ratio,quality,target,limit=8192,factor=1){
  const ceiling=Math.min(limit/width,limit/height,Math.sqrt(8294400/(width*height)));
  if([1080,1440,2160].includes(Number(target))){
    return Math.min(ceiling,Number(target)/Math.min(width,height));
  }
  const cap={low:1,medium:1.5,high:2.5}[quality]||1;
  const budget={low:1150000,medium:2400000,high:8294400}[quality]||2073600;

  return Math.min(ceiling,cap,ratio,Math.sqrt(budget/(width*height)))*factor;
}

// Auto only. Count rendered frames so a slow map request, resuming a tab or
// a single compilation hitch cannot cause a string of buffer reallocations.
export class FrameBudget {
  constructor() {
    this.factor=1;
    this.reset();
  }
  reset(){this.slow=0;this.fast=0;}
  reduce(){this.factor=Math.max(.5,this.factor*.75);this.reset();}
  sample(dt){
    if(dt<=0){this.reset();return false;}
    this.slow=dt>1/27?this.slow+1:Math.max(0,this.slow-2);
    this.fast=dt<1/49?this.fast+1:0;
    if(this.slow>=10&&this.factor>.5){
      this.reduce();
      return true;
    }
    if(this.fast>=120&&this.factor<1){
      this.factor=Math.min(1,this.factor+.1);
      this.reset();
      return true;
    }
    return false;
  }
}
