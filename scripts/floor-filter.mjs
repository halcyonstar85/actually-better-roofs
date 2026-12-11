// GM-only, client-side editing filter. Never alter RegionDocuments.
let enabled=false,installed=false;
function excluded(region){
  if(!enabled||!game.user?.isGM||region.isPreview)return false;
  const level=canvas.level,d=region.document;
  if(!level||!d||region.scene!==canvas.scene)return false;
  const assigned=Array.from(d.levels??[]);
  if(assigned.length&&!assigned.includes(level.id))return true;
  const bottom=d.elevation?.bottom;
  if(bottom===null||bottom===undefined||!Number.isFinite(bottom))return false;
  return bottom<level.elevation.bottom||bottom>=level.elevation.top;
}
function refresh(){
  for(const r of canvas.regions?.placeables??[]){
    if(excluded(r)&&r.controlled)r.release();
    r.renderFlags.set({refreshState:true,refreshVisibility:true});
  }
}
export function floorFilterEnabled(){return enabled;}
export function toggleFloorFilter(){
  if(!installed){ui.notifications.warn("Actually Better Roofs: Region filter is unavailable on this Foundry build.");return;}
  enabled=!enabled;
  refresh();
  ui.notifications.info("Current Floor Only: "+(enabled?"On":"Off"));
}
export function registerFloorFilter(){
  Hooks.once("init",()=>{
    const proto=CONFIG.Region.objectClass?.prototype;
    if(!proto)return;
    const keys=["isVisible","isInteractable"];
    const descriptors=keys.map(key=>Object.getOwnPropertyDescriptor(proto,key));
    if(descriptors.some(d=>!d?.get||!d.configurable)){console.warn("Actually Better Roofs: region filter unavailable");return;}
    keys.forEach((key,i)=>{
      const d=descriptors[i];
      Object.defineProperty(proto,key,{...d,get(){return !excluded(this)&&d.get.call(this);}});
    });
    installed=true;
  });
  Hooks.on("canvasReady",()=>{if(enabled)refresh();});
  Hooks.on("updateLevel",()=>{if(enabled&&canvas.ready)refresh();});
  Hooks.on("updateRegion",()=>{if(enabled&&canvas.ready)refresh();});
}
