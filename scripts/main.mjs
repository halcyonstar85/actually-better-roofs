import {ID,preset,span,surfacePlacement,detect} from "./presets.mjs";
import {registerInteriorHooks,scheduleInterior,interiorStatus} from "./interior.mjs";
import {registerFloorFilter,floorFilterEnabled,toggleFloorFilter} from "./floor-filter.mjs";
registerInteriorHooks();
registerFloorFilter();
const title="Actually Better Roofs";
const D=()=>foundry.applications.api.DialogV2;
const els=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
function select(name, entries, selected) {const n=els("select");n.name=name;for(const [v,t] of entries){const o=els("option",t);o.value=v;o.defaultSelected=v===selected;o.selected=v===selected;n.append(o);}return n;}
function field(parent,label,input){const row=els("div");row.className="form-group";row.append(els("label",label),input);parent.append(row);}
function levels(scene){return Array.from(scene.levels.values()).sort((a,b)=>a.elevation.bottom-b.elevation.bottom);}
function notify(e){console.error(title+":",e);ui.notifications.error(title+": "+(e.message??e));}
async function choose(scene,manual) {
  const ls=levels(scene);if(ls.length<2)throw new Error("This scene needs at least two levels.");
  const content=els("div");const options=ls.map(l=>[l.id,l.name+" ("+l.elevation.bottom+"–"+l.elevation.top+" ft)"]);
  const initial=scene.initialLevel?.id??(typeof scene.initialLevel==="string"?scene.initialLevel:null);
  const baseLevel=ls.find(l=>l.id===initial&&l.id!==ls.at(-1).id)??ls[0];
  const current=ls.find(l=>l.id===canvas.level?.id&&l.elevation.bottom>baseLevel.elevation.bottom)??ls.at(-1);
  const base=select("base",options.slice(0,-1),baseLevel.id), target=select("target",options.slice(1),current.id);
  if(manual){
    const kind=select("kind",[["stack","Building stack (roof + intermediate floors)"],["roof","Roof only"],["floor","Upper floor only"]],"stack");
    field(content,"Surface type",kind);
  }
  field(content,"Ground floor",base);
  field(content,manual?"Roof level / upper-floor level":"Level to scan",target);
  content.append(els("p",manual?"Building stack: choose the highest roof level. Every level between ground and roof is configured as an upper floor. Use Roof only or Upper floor only for a single surface.":"Choose the level whose image you want to scan."));
  return D().wait({window:{title},content,rejectClose:false,buttons:[{action:"continue",label:"Continue",default:true,callback:(_event,button)=>{
    const fields=button.form?.elements;
    const b=fields?.namedItem("base")?.value,t=fields?.namedItem("target")?.value,k=manual?fields?.namedItem("kind")?.value:undefined;
    if(!b||!t||(manual&&!["stack","roof","floor"].includes(k)))throw new Error("Could not read the selected levels from the dialog. Reopen the tool.");
    return {base:b,target:t,kind:k};
  }},{action:"cancel",label:"Cancel",callback:()=>null}]});
}
function makeBehavior(kind){return {name:kind==="roof"?"Roof surface":"Upper floor surface",type:"defineSurface",disabled:false,system:preset(kind)};}
async function visibility(scene,chain){const target=chain[0];for(const l of chain.slice(1)){const old=Array.from(l.visibility.levels??[]);if(!old.includes(target.id))await l.update({"visibility.levels":[...old,target.id]});}}
function deps(){if(!game.modules.get("mini-region-tweaks")?.active)throw new Error("Enable Mini Region Tweaks 0.4.1 or newer in this world first.");if(!game.user.isGM||!canvas.ready)throw new Error("Open a scene as GM first.");}
async function manual(){
  deps();const scene=canvas.scene,regions=Array.from(canvas.regions.controlled??[]).map(r=>r.document);
  if(!regions.length)throw new Error("Draw or select one or more regions in Region Controls, then click this tool.");
  const behaviors=r=>Array.from(r.behaviors.values());
  const surfaceOnly=r=>behaviors(r).every(b=>b.type==="defineSurface");
  if(regions.some(r=>!surfaceOnly(r)))throw new Error("Selected region contains other behaviors. Select a dedicated surface region instead.");
  const c=await choose(scene,true);if(!c)return;
  const ls=levels(scene),chain=span(ls,c.base,c.target);
  if(c.kind==="stack"&&regions.length!==1)throw new Error("Select exactly one building footprint for Building stack.");
  
  const targets=c.kind==="stack"?chain.slice(0,-1).map((l,i)=>({id:l.id,kind:i===0?"roof":"floor"})):[{id:c.target,kind:c.kind}];
  const shapeKey=r=>JSON.stringify(r.toObject().shapes);
  const plan=[],claimed=new Set();
  for(const r of regions){
    const shapes=r.toObject().shapes,key=shapeKey(r);
    if(!shapes.length)throw new Error("Selected region has no shapes.");
    let rawAvailable=behaviors(r).length===0;
    for(const target of targets){
      const placement=surfacePlacement(ls,c.base,target.id);
      const matches=Array.from(scene.regions.values()).filter(other=>surfaceOnly(other)&&behaviors(other).length>0&&other.elevation.bottom===placement.elevation.bottom&&shapeKey(other)===key);
      if(matches.length>1)throw new Error("Multiple surface regions already have this exact footprint and elevation. Remove the duplicate before continuing.");
      let dest=matches[0]??null;
      if(!dest&&rawAvailable){dest=r;rawAvailable=false;}
      if(dest&&claimed.has(dest.id))throw new Error("Selected regions overlap the same existing surface configuration. Select one footprint at a time.");
      if(dest)claimed.add(dest.id);
      plan.push({dest,shapes,placement,target});
    }
  }
  const creates=plan.filter(p=>!p.dest).length;
  const summary=els("div");
  summary.append(els("p","Selected footprints: "+regions.map(r=>r.name+" ("+r.id+")").join(", ")));
  const details=els("ul");for(const p of plan)details.append(els("li",scene.levels.get(p.target.id).name+" — "+(p.target.kind==="roof"?"Roof":"Upper floor")+" — "+(p.dest?"Update "+p.dest.name:"Create new region")));
  summary.append(details,els("p",creates+" new, "+(plan.length-creates)+" updated. Only the selected footprints are configured. Level visibility is shared across the scene."));
  const ok=await D().confirm({window:{title},content:summary,rejectClose:false});
  if(!ok)return;if(canvas.scene!==scene)throw new Error("Scene changed. Try again.");
  for(const p of plan){
    const kind=p.target.kind,behavior=makeBehavior(kind);
    if(p.dest){
      await p.dest.update(p.placement);
      const old=behaviors(p.dest);
      if(old.length){await old[0].update({name:behavior.name,disabled:false,system:preset(kind)});if(old.length>1)await p.dest.deleteEmbeddedDocuments("RegionBehavior",old.slice(1).map(b=>b.id));}
      else await p.dest.createEmbeddedDocuments("RegionBehavior",[behavior]);
    }else{
      await scene.createEmbeddedDocuments("Region",[{name:"ABR — "+scene.levels.get(p.target.id).name+" — "+kind,color:kind==="roof"?"#55ba76":"#4b9cea",...p.placement,shapes:p.shapes,behaviors:[behavior],flags:{[ID]:{generated:true,kind}}}]);
    }
    await visibility(scene,span(ls,c.base,p.target.id));
  }
  ui.notifications.info(title+": "+plan.length+" independent surface(s) configured.");
}
async function imageCanvas(level){const src=level.background?.src;if(!src)throw new Error("This level has no background artwork. Use selected regions for tiles or other artwork.");
  const t=level.textures;if(t&&(t.rotation!==0||t.scaleX!==1||t.scaleY!==1||t.offsetX!==0||t.offsetY!==0||t.fit!=="fill"||t.anchorX!==.5||t.anchorY!==.5))throw new Error("Transformed level artwork is not supported by detection. Use selected regions.");
  const img=new Image();img.crossOrigin="anonymous";img.src=src;await img.decode();const s=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));const cv=els("canvas");cv.width=Math.max(1,Math.round(img.naturalWidth*s));cv.height=Math.max(1,Math.round(img.naturalHeight*s));const ctx=cv.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,cv.width,cv.height);return cv;
}
async function scan(){deps();const scene=canvas.scene,c=await choose(scene,false);if(!c)return;const ls=levels(scene),chain=span(ls,c.base,c.target),target=chain[0],placement=surfacePlacement(ls,c.base,c.target);
  const src=await imageCanvas(target),ctx=src.getContext("2d"),w=src.width,h=src.height,found=detect(ctx.getImageData(0,0,w,h).data,w,h);
  if(!found.length)throw new Error("No isolated transparent components detected. Use selected regions for opaque or connected artwork.");
  const candidates=found.slice(0,80),content=els("div");content.append(els("p","Found "+found.length+" isolated image components. Review the numbered bounding boxes; choose roof, floor, or skip. Boxes are approximations, not exact outlines. Nothing is applied until you confirm."));
  if(found.length>80)content.append(els("p","Showing the 80 largest components; use selected regions for the rest."));
  const preview=els("canvas");preview.width=w;preview.height=h;Object.assign(preview.style,{width:"100%",height:"auto",maxHeight:"460px",objectFit:"contain",background:"#333"});content.append(preview);
  const list=els("div");Object.assign(list.style,{maxHeight:"240px",overflowY:"auto"});content.append(list);const values=[];
  const draw=()=>{const p=preview.getContext("2d");p.clearRect(0,0,w,h);p.drawImage(src,0,0);p.lineWidth=3;p.font="bold 18px sans-serif";candidates.forEach((r,i)=>{p.strokeStyle=values[i]?.value==="roof"?"#5cda8e":values[i]?.value==="floor"?"#65b7ff":"#efc75e";p.strokeRect(r.x,r.y,r.width,r.height);p.fillStyle="#111";p.fillRect(r.x,r.y,30,22);p.fillStyle="#fff";p.fillText(String(i+1),r.x+3,r.y+17);});};
  candidates.forEach((r,i)=>{const s=select("part"+i,[["skip","Skip"],["roof","Roof"],["floor","Upper floor"]],"skip");values.push(s);s.addEventListener("change",draw);field(list,"#"+(i+1)+" · "+r.width+" × "+r.height,s);});draw();
  const accepted=await D().wait({window:{title:title+" — "+target.name},position:{width:750},content,rejectClose:false,buttons:[{action:"apply",label:"Create selected surfaces",default:true,callback:(_event,button)=>candidates.map((_,i)=>button.form?.elements.namedItem("part"+i)?.value??"skip")},{action:"cancel",label:"Cancel",callback:()=>null}]});if(!accepted)return;
  const chosen=candidates.map((r,i)=>({...r,kind:accepted[i]})).filter(r=>r.kind!=="skip");if(!chosen.length)return;
  if(canvas.scene!==scene)throw new Error("Scene changed. Try again.");
  const dims=scene.dimensions??canvas.dimensions,sx=dims.sceneWidth/w,sy=dims.sceneHeight/h;
  if(![dims.sceneX,dims.sceneY,sx,sy].every(Number.isFinite))throw new Error("Could not determine scene artwork coordinates.");
  const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
  const existing=Array.from(scene.regions.values()).filter(r=>r.elevation.bottom===target.elevation.bottom&&Array.from(r.behaviors.values()).some(b=>b.type==="defineSurface"));
  const rows=[];for(const r of chosen){const shape={type:"rectangle",x:dims.sceneX+r.x*sx,y:dims.sceneY+r.y*sy,width:r.width*sx,height:r.height*sy,rotation:0,anchorX:0,anchorY:0,gridBased:false,hole:false};if(existing.some(e=>e.bounds&&overlap(shape,e.bounds)))throw new Error("A candidate overlaps an existing surface. Use the selected-region tool to update it instead.");if(rows.some(e=>overlap(shape,e.shapes[0])))throw new Error("Selected candidate rectangles overlap. Use exact hand-drawn regions instead.");rows.push({name:"ABR — "+target.name+" — "+r.kind+" "+(rows.length+1),color:r.kind==="roof"?"#55ba76":"#4b9cea",...placement,shapes:[shape],behaviors:[makeBehavior(r.kind)],flags:{[ID]:{generated:true,kind:r.kind}}});}
  const confirmed=await D().confirm({window:{title},content:"<p>Create "+rows.length+" surface regions and expand lower-level visibility? Unclassified artwork on this level may also become visible. Export a scene backup first if needed.</p>",rejectClose:false});if(!confirmed)return;if(canvas.scene!==scene)throw new Error("Scene changed. Try again.");
  await scene.createEmbeddedDocuments("Region",rows);await visibility(scene,chain);ui.notifications.info(title+": Created "+rows.length+" surface(s).");
}
async function repairFloors(){
  deps();const scene=canvas.scene;
  const matches=[];
  for(const r of scene.regions.values()){
    for(const b of r.behaviors.values()){
      if(b.type==="defineSurface" && b.name==="Upper floor surface" && !b.system.isRoof)matches.push(b);
    }
  }
  if(!matches.length){ui.notifications.info(title+": No previously configured upper floors found. Use Configure Selected Regions for other floors.");return;}
  const ok=await D().confirm({window:{title},content:"<p>Repair "+matches.length+" upper-floor surface(s) created using Actually Better Roofs? This changes only their occlusion preset, not roofs, artwork, walls, or stairs.</p>",rejectClose:false});
  if(!ok)return;if(canvas.scene!==scene)throw new Error("Scene changed. Try again.");
  for(const b of matches)await b.update({system:preset("floor")});
  ui.notifications.info(title+": Repaired "+matches.length+" upper-floor surface(s).");
}
async function configureInterior(){
  deps();const scene=canvas.scene,regions=Array.from(canvas.regions.controlled??[]).map(r=>r.document);
  if(regions.length!==1)throw new Error("Draw and select exactly one interior polygon.");
  const r=regions[0];
  if(r.behaviors.size)throw new Error("Use a dedicated empty interior region; roof, floor and staircase regions are not changed.");
  if(r.getFlag(ID,"interiorVisibility")){
    const ok=await D().confirm({window:{title},content:"<p>Remove Interior Visibility from this region? The polygon will be kept.</p>",rejectClose:false});
    if(ok&&canvas.scene===scene){await r.unsetFlag(ID,"interiorVisibility");scheduleInterior();}
    return;
  }
  const ls=levels(scene),content=els("div");
  const level=select("interiorLevel",ls.map(l=>[l.id,l.name+" ("+l.elevation.bottom+"–"+l.elevation.top+" ft)"]),canvas.level?.id??ls[0].id);
  field(content,"Interior floor",level);
  content.append(els("p","Suppress roof reveal through fog while viewing tokens are inside this enclosed interior. Existing roofs, floor surfaces, normal vision and staircase regions are not changed. Experimental."));
  const id=await D().wait({window:{title:title+" — Interior Visibility"},content,rejectClose:false,buttons:[{action:"apply",label:"Mark interior",default:true,callback:(_event,b)=>b.form?.elements.namedItem("interiorLevel")?.value},{action:"cancel",label:"Cancel",callback:()=>null}]});
  if(!id)return;if(canvas.scene!==scene)throw new Error("Scene changed. Try again.");
  const l=ls.find(x=>x.id===id);if(!l)throw new Error("Interior level was not found.");
  if(r.behaviors.size)throw new Error("This region now has behaviors; use a dedicated empty region.");
  await r.update({name:"ABR — Interior — "+l.name,levels:[l.id],elevation:{bottom:l.elevation.bottom,top:l.elevation.top,topInclusive:false},["flags."+ID+".interiorVisibility"]:true});
  scheduleInterior();ui.notifications.info(title+": Interior Visibility configured.");
}
function run(fn){fn().catch(notify);}
Hooks.on("getSceneControlButtons",controls=>{if(!game.user.isGM)return;const group=controls.regions??controls.tokens;if(!group?.tools)return;let order=Object.keys(group.tools).length+100;group.tools["abr-scan"]={name:"abr-scan",title:"Actually Better Roofs: Detect surfaces",icon:"fa-solid fa-house",button:true,order:order++,onChange:()=>run(scan)};group.tools["abr-selected"]={name:"abr-selected",title:"Actually Better Roofs: Configure selected regions",icon:"fa-solid fa-layer-group",button:true,order:order++,onChange:()=>run(manual)};group.tools["abr-repair-floors"]={name:"abr-repair-floors",title:"Actually Better Roofs: Repair upper floors",icon:"fa-solid fa-wrench",button:true,order:order++,onChange:()=>run(repairFloors)};group.tools["abr-current-floor"]={name:"abr-current-floor",title:"Actually Better Roofs: Current Floor Only",icon:"fa-solid fa-filter",toggle:true,active:floorFilterEnabled(),order:order++,onChange:()=>toggleFloorFilter()};group.tools["abr-interior"]={name:"abr-interior",title:"Actually Better Roofs: Interior Visibility",icon:"fa-solid fa-door-closed",button:true,order:order++,onChange:()=>run(configureInterior)};});
Hooks.once("ready",()=>{game.modules.get(ID).api={scan:()=>run(scan),configureSelected:()=>run(manual),repairFloors:()=>run(repairFloors),configureInterior:()=>run(configureInterior),interiorStatus};});
