// Preserve the display aspect ratio for portrait, widescreen and 16:9.
export function renderScale(width,height,ratio,quality,target,limit=8192){
  const ceiling=Math.min(limit/width,limit/height,Math.sqrt(8294400/(width*height)));
  if([1080,1440,2160].includes(Number(target))){
    return Math.min(ceiling,Number(target)/Math.min(width,height));
  }
  const cap={low:1,medium:1.5,high:2.5}[quality]||1;
  const budget={low:1150000,medium:2400000,high:8294400}[quality]||2073600;
  const min=quality==='high'&&width>=900?Math.sqrt(2073600/(width*height)):1;
  return Math.min(ceiling,cap,Math.max(min,ratio),Math.sqrt(budget/(width*height)));
}
