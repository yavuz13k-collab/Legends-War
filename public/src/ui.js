const SVG_NS="http://www.w3.org/2000/svg";
const SVG_TAGS=new Set(["svg","g","path","ellipse","circle"]);
const SVG_ATTRIBUTES=new Set(["class","viewBox","role","aria-label","cx","cy","rx","ry","fill","opacity","d","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-opacity","r"]);

export function setSafeSvg(target,markup) {
  if(!target)return;
  const source=String(markup??"");
  if(!source.trimStart().startsWith("<svg")){target.textContent=source;return;}
  const Parser=target.ownerDocument?.defaultView?.DOMParser||globalThis.DOMParser;
  if(!Parser){target.textContent="";return;}
  const parsed=new Parser().parseFromString(source,"image/svg+xml");
  const root=parsed.documentElement;
  if(!root||root.localName!=="svg"||parsed.querySelector("parsererror")){target.textContent="";return;}
  const build=(node,doc)=>{
    if(node.nodeType===3)return doc.createTextNode(node.textContent||"");
    if(node.nodeType!==1||!SVG_TAGS.has(node.localName))return null;
    const safe=doc.createElementNS(SVG_NS,node.localName);
    for(const attr of Array.from(node.attributes)){
      if(!SVG_ATTRIBUTES.has(attr.name))continue;
      if(/javascript:|url\s*\(|data:/i.test(attr.value))continue;
      safe.setAttribute(attr.name,attr.value);
    }
    for(const child of Array.from(node.childNodes)){
      const safeChild=build(child,doc);if(safeChild)safe.append(safeChild);
    }
    return safe;
  };
  const safe=build(root,target.ownerDocument);
  if(safe)target.replaceChildren(safe);else target.textContent="";
}

export function renderControlBindings({host,settings,defaultBindings,onRebind}) {
  if(!host)return;
  host.replaceChildren();
  const entries=[["attack","Normal saldırı"],["skill0","Özel güç 1"],["skill1","Özel güç 2"],["skill2","Özel güç 3"],["skill3","Süper güç"],["guard","Korunma"],["heal","Can yenileme"],["jump","Zıplama / uçuş"]];
  for(const [id,label] of entries){
    const row=host.ownerDocument.createElement("div");row.className="binding-row";
    const name=host.ownerDocument.createElement("span");name.textContent=label;
    const button=host.ownerDocument.createElement("button");button.type="button";button.className="binding-btn";
    const key=String(settings.bindings[id]??defaultBindings[id]);
    button.textContent=key===" "?"SPACE":key.toUpperCase();
    button.addEventListener("click",()=>onRebind?.(id,button));
    row.append(name,button);host.append(row);
  }
}

export function bindTouchControls({state,root=document,setHeld}) {
  root.querySelectorAll("[data-action]").forEach(button=>{
    const action=button.dataset.action;
    button.addEventListener("pointerdown",event=>{
      if(event.button!==undefined&&event.button!==0)return;
      event.preventDefault();event.stopPropagation();button.classList.add("pressed");
      if(action==="attack")setHeld("attack",true);
      else if(action==="guard")setHeld("guard",true);
      else if(action==="jump")state.pendingJump=true;
      else if(action==="heal")state.pendingHeal=true;
      else if(action.startsWith("skill-"))state.pendingSkill=Number(action.slice(6));
      try{button.setPointerCapture?.(event.pointerId);}catch{}
    });
    const release=event=>{
      event.preventDefault();button.classList.remove("pressed");
      if(action==="attack")setHeld("attack",false);
      if(action==="guard")setHeld("guard",false);
    };
    button.addEventListener("pointerup",release);
    button.addEventListener("pointercancel",release);
    button.addEventListener("lostpointercapture",()=>{
      if(action==="attack"||action==="guard")setHeld(action,false);
      button.classList.remove("pressed");
    });
  });
  const joystick=root.querySelector("#joystick"),knob=root.querySelector("#joystick-knob");
  if(!joystick||!knob)return;
  const update=event=>{
    const rect=joystick.getBoundingClientRect();
    const radius=Math.max(1,Math.min(rect.width,rect.height)*.42);
    let x=(event.clientX-(rect.left+rect.width/2))/radius;
    let z=(event.clientY-(rect.top+rect.height/2))/radius;
    const length=Math.hypot(x,z);
    if(length>1){x/=length;z/=length;}
    const travel=Math.min(rect.width,rect.height)*.25;
    state.stick={x,z};knob.style.transform="translate("+x*travel+"px,"+z*travel+"px)";
  };
  joystick.addEventListener("pointerdown",event=>{
    if(event.button!==undefined&&event.button!==0)return;
    event.preventDefault();event.stopPropagation();state.joystickPointer=event.pointerId;
    try{joystick.setPointerCapture(event.pointerId);}catch{}update(event);
  });
  joystick.addEventListener("pointermove",event=>{
    if(state.joystickPointer===event.pointerId)update(event);
  });
  const reset=event=>{
    if(event&&state.joystickPointer!==null&&event.pointerId!==state.joystickPointer)return;
    state.joystickPointer=null;state.stick={x:0,z:0};knob.style.transform="translate(0,0)";
  };
  joystick.addEventListener("pointerup",reset);
  joystick.addEventListener("pointercancel",reset);
  joystick.addEventListener("lostpointercapture",reset);
}
