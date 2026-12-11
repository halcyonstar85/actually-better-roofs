import {ID} from "./presets.mjs";

// Experimental, local-only suppression of Mini Region Tweaks' roof fog reveal.
// Never change shared behavior documents or fog exploration at runtime.
const patches=new Map();
let frame=0, lastScene=null, suppressing=false, warning=false, lastError=null;
function restore(model,patch){
  const current=Object.getOwnPropertyDescriptor(model,"isRoof");
  if(current?.get!==patch.get)return;
  if(patch.original) {
    const d={...patch.original};
    if("value" in d)d.value=patch.value;
    Object.defineProperty(model,"isRoof",d);
  }else delete model.isRoof;
}
function release(){
  let changed=false;
  for(const [model,patch] of patches){try{restore(model,patch);changed=true;}catch(e){console.warn(ID,"Could not restore roof reveal property",e);}}
  patches.clear();return changed;
}
function originalValue(model){
  const p=patches.get(model);
  return p?p.value:model.isRoof;
}
function patch(model){
  if(patches.has(model))return true;
  const d=Object.getOwnPropertyDescriptor(model,"isRoof");
  if(d&&!d.configurable)return false;
  if(!d&&!Object.isExtensible(model))return false;
  // A local instance override, not a schema or persisted document mutation.
  const p={original:d,value:model.isRoof,get:()=>false};
  try{
    Object.defineProperty(model,"isRoof",{configurable:true,enumerable:d?.enumerable??false,get:p.get,set(v){p.value=v;}});
    patches.set(model,p);return true;
  }catch(e){console.warn(ID,"Roof reveal override unavailable",e);return false;}
}
function interiorRegions(scene){
  return Array.from(scene.regions.values()).filter(r=>r.getFlag(ID,"interiorVisibility")===true&&!r.hidden);
}
function viewingTokens(){
  const level=canvas.level?.id;
  if(!level)return [];
  const suitable=t=>t.document.level===level&&t.document.sight?.enabled&&!t.document.hidden;
  const selected=(canvas.tokens?.controlled??[]).filter(suitable);
  if(selected.length)return selected;
  if(game.user.isGM)return [];
  return (canvas.tokens?.placeables??[]).filter(t=>t.isOwner&&suitable(t));
}
function inside(token,regions){
  return regions.some(r=>Array.from(r.levels??[]).includes(token.document.level)&&token.document.testInsideRegion(r));
}
function refresh(){
  frame=0;lastError=null;
  const scene=canvas.ready?canvas.scene:null;
  if(lastScene!==scene){release();lastScene=scene;suppressing=false;warning=false;}
  if(!scene)return;
  const regions=interiorRegions(scene),tokens=viewingTokens();
  // If one user views multiple tokens, preserve exterior reveal when any is outside.
  const want=!!game.modules.get("mini-region-tweaks")?.active&&tokens.length>0&&tokens.every(t=>inside(t,regions));
  let changed=false;
  if(want){
    const roofs=new Set();
    for(const r of scene.regions.values())for(const b of r.behaviors.values()){
      if(!b.disabled&&["defineSurface","cutHole"].includes(b.type)&&originalValue(b.system)===true)roofs.add(b.system);
    }
    for(const [model,p] of patches)if(!roofs.has(model)){restore(model,p);patches.delete(model);changed=true;}
    for(const model of roofs){
      if(patches.has(model))continue;
      if(patch(model))changed=true;
      else if(!warning){warning=true;console.warn(ID,"Mini Region Tweaks roof field cannot be overridden on this build.");if(game.user.isGM)ui.notifications.warn("Actually Better Roofs: Interior Visibility could not override a roof reveal field on this build. Existing roofs are unchanged.");}
    }
  }else changed=release();
  suppressing=want;
  if(changed)canvas.perception.update({refreshVision:true,refreshOcclusion:true,refreshLighting:true});
}
export function scheduleInterior(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{try{refresh();}catch(e){release();suppressing=false;lastError=String(e);console.error(ID,"Interior Visibility",e);}});
}
export function interiorStatus(){
  const scene=canvas.ready?canvas.scene:null,tokens=scene?viewingTokens():[];
  const marked=scene?Array.from(scene.regions.values()).filter(r=>r.getFlag(ID,"interiorVisibility")===true):[];
  return {active:suppressing,overriddenRoofFields:patches.size,dependencyActive:!!game.modules.get("mini-region-tweaks")?.active,lastError,viewedLevel:canvas.level?.id,viewingTokens:tokens.map(t=>({name:t.document.name,level:t.document.level,elevation:t.document.elevation})),interiors:marked.map(r=>({name:r.name,id:r.id,eligible:!r.hidden,active:r.active??null,hidden:r.hidden,levels:Array.from(r.levels??[]),elevation:r.elevation.toObject?.()??r.elevation,tokenChecks:tokens.map(t=>{try{return {token:t.document.name,levelMatches:Array.from(r.levels??[]).includes(t.document.level),inside:t.document.testInsideRegion(r)};}catch(e){return {token:t.document.name,error:String(e)};}})}))};
}
export function registerInteriorHooks(){
  for(const hook of ["canvasReady","controlToken","refreshToken","updateToken","createToken","deleteToken","createRegion","updateRegion","deleteRegion","createRegionBehavior","updateRegionBehavior","deleteRegionBehavior","updateLevel"])Hooks.on(hook,scheduleInterior);
  Hooks.on("canvasTearDown",()=>{if(frame)cancelAnimationFrame(frame);frame=0;release();lastScene=null;suppressing=false;});
}
