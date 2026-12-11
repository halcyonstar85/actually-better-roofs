export const ID = "actually-better-roofs";
export function preset(kind) {
  if (!["roof", "floor"].includes(kind)) throw new Error("Choose roof or floor.");
  const floor = kind === "floor";
  return {placement:"bottom", light:true, move:true, sight:true, sound:true, occlusion:true,
    respectVisibleLevelWalls:false, lineOfSightOcclusion:false, lookDownOcclusion:false,
    hoverOnlyOcclusion:false, exposure:false, culling:floor, isRoof:!floor};
}
export function span(levels, baseId, roofId) {
  const base = levels.find(l=>l.id===baseId), target = levels.find(l=>l.id===roofId);
  if (!base || !target) throw new Error("Could not find the selected ground or target level in this scene.");
  if (!(Number(base.elevation.bottom)<Number(target.elevation.bottom))) throw new Error("Ground floor "+base.name+" ("+base.elevation.bottom+" ft) must be below "+target.name+" ("+target.elevation.bottom+" ft).");
  return levels.filter(l=>l.elevation.bottom>=base.elevation.bottom && l.elevation.bottom<=target.elevation.bottom).sort((a,b)=>b.elevation.bottom-a.elevation.bottom);
}
export function surfacePlacement(levels, baseId, roofId) {
  const chain=span(levels,baseId,roofId), target=chain[0];
  return {levels:chain.map(l=>l.id), elevation:{bottom:target.elevation.bottom,top:target.elevation.top,topInclusive:false}};
}
// Four-neighbour alpha components; approximated by bounding rectangles, never guessed as roofs.
export function detect(rgba,w,h,{threshold=192,minPixels=60,maxCoverage=0.6}={}) {
  const n=w*h, seen=new Uint8Array(n), queue=new Int32Array(n), out=[];
  for(let p=0;p<n;p++) {
    if(seen[p]||rgba[p*4+3]<threshold) continue;
    let head=0,tail=1,minX=w,minY=h,maxX=-1,maxY=-1; queue[0]=p; seen[p]=1;
    while(head<tail) {
      const i=queue[head++],x=i%w,y=(i-x)/w;
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      const visit=j=>{if(!seen[j]&&rgba[j*4+3]>=threshold){seen[j]=1;queue[tail++]=j;}};
      if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(y>0)visit(i-w);if(y<h-1)visit(i+w);
    }
    if(tail>=minPixels&&tail/n<=maxCoverage)out.push({x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1,pixels:tail});
  }
  return out.sort((a,b)=>b.pixels-a.pixels);
}
