import {ID} from "./presets.mjs";

// Client-only rendering: leave all documents, vision sources, fog and regions intact.
// Hide upper level artwork while every viewing token is inside a marked interior.
const hidden=new Map();
let frame=0,lastScene=null,active=false,lastError=null,checks=[];
function restore(){
  let changed=false;
  for(const [mesh,original] of hidden){
    if(!mesh.destroyed){mesh.renderable=original;changed=true;}
  }
  hidden.clear();return changed;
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
function marked(scene){
  return Array.from(scene.regions.values()).filter(r=>r.getFlag(ID,"interiorVisibility")===true&&!r.hidden);
}
function contains(t,r){
  return Array.from(r.levels??[]).includes(t.document.level)&&t.document.testInsideRegion(r);
}
function url(s){if(!s)return null;try{return decodeURI(new URL(s,document.baseURI).href);}catch{return String(s);}}
function imageSources(level){return [url(level.background?.src),url(level.foreground?.src)].filter(Boolean);}
function meshSource(m){return url(m.sourceElement?.currentSrc||m.sourceElement?.src||m.texture?.baseTexture?.resource?.url);}
function refresh(){
  frame=0;lastError=null;
  const scene=canvas.ready?canvas.scene:null;
  if(lastScene!==scene){restore();lastScene=scene;active=false;}
  if(!scene)return;
  const tokens=viewingTokens(),interiors=marked(scene),level=canvas.level;
  const want=!!level&&tokens.length>0&&tokens.every(t=>interiors.some(r=>contains(t,r)));
  const primary=canvas.primary;
  if(!primary){restore();active=false;return;}
  const meshes=Array.from(primary.levelTextures??[]);
  const higher=Array.from(scene.levels.values()).filter(l=>Number(l.elevation.bottom)>=Number(level?.elevation.top));
  const upperSources=new Set(higher.flatMap(imageSources));
  const otherSources=new Set(Array.from(scene.levels.values()).filter(l=>!higher.includes(l)).flatMap(imageSources));
  const higherElevations=new Set(higher.map(l=>Number(l.elevation.bottom)));
  const wanted=new Set();
  checks=meshes.map(m=>{
    const source=meshSource(m),elevation=Number(m.elevation);
    const current=m===primary.background||m===primary.foreground;
    // Prefer source identity; only fall back to elevation when no source is exposed.
    const isUpper=!current&&(source?upperSources.has(source)&&!otherSources.has(source):higherElevations.has(elevation));
    if(want&&isUpper&&!m.destroyed)wanted.add(m);
    return {source,elevation:Number.isFinite(elevation)?elevation:null,current,isUpper};
  });
  let changed=false;
  for(const [m,original] of hidden)if(!wanted.has(m)){
    if(!m.destroyed)m.renderable=original;hidden.delete(m);changed=true;
  }
  for(const m of wanted){
    if(!hidden.has(m)){hidden.set(m,m.renderable);changed=true;}
    if(m.renderable!==false){m.renderable=false;changed=true;}
  }
  active=want;
  if(changed)primary.renderDirty=true;
}
export function scheduleInterior(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{try{refresh();}catch(e){restore();active=false;lastError=String(e);if(canvas.primary)canvas.primary.renderDirty=true;console.error(ID,"Interior Visibility",e);}});
}
export function interiorStatus(){
  return {active,hiddenLevelTextures:hidden.size,lastError,viewedLevel:canvas.level?.id,
    viewingTokens:canvas.ready?viewingTokens().map(t=>({name:t.document.name,level:t.document.level,elevation:t.document.elevation})):[],
    interiors:canvas.ready?marked(canvas.scene).map(r=>({name:r.name,id:r.id,levels:Array.from(r.levels??[])})):[],
    levelTextures:checks};
}
export function registerInteriorHooks(){
  for(const hook of ["canvasReady","controlToken","refreshToken","updateToken","createToken","deleteToken","createRegion","updateRegion","deleteRegion","createRegionBehavior","updateRegionBehavior","deleteRegionBehavior","updateLevel","refreshVision"])Hooks.on(hook,scheduleInterior);
  Hooks.on("canvasTearDown",()=>{if(frame)cancelAnimationFrame(frame);frame=0;restore();lastScene=null;active=false;checks=[];});
}
