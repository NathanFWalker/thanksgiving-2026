/* Thanksgiving live plan.
   The admin page publishes the ticked steps to a free message relay (ntfy.sh);
   the viewer page listens to the same channel. The channel name below is the
   only "key", so anyone who has it could change the ticks. */
(function(){
const TOPIC="turkeyday-4d71353e0f281e76";
const BASE="https://ntfy.sh/"+TOPIC;
const ADMIN=document.body.dataset.mode==="admin";
const KEY="thanksgiving-2026-live";

const S=[
 {id:"brine",t:"10:00",label:"Now",st:"prep",text:"Pull the turkey from the brine, pat it dry, truss it, and leave it uncovered in the fridge to air-dry. Mom mixes the dip."},
 {id:"stuffing",t:"11:00",st:"prep",text:"Assemble the stuffing. Peel and cube the potatoes and hold them in cold water."},
 {id:"charcoal",t:"12:30",st:"rotisserie",text:"Light the charcoal. When the coals are ashed over, in about 20 minutes, bank them to the sides with a drip pan in the middle and get the turkey on the spit."},
 {id:"rotis-on",t:"13:00",st:"rotisserie",text:"Rotisserie turkey on. Expect 1½ to 2 hours, and add fresh charcoal about every 45 minutes."},
 {id:"preheat",t:"13:15",st:"oven",text:"Preheat the oven to 350°F."},
 {id:"boneless-in",t:"13:30",st:"oven",text:"Boneless turkey into the oven."},
 {id:"cooler",t:"14:00",st:"cooler",text:"Fill the cooler with hot tap water to preheat it."},
 {id:"ham-in",t:"14:30",st:"oven",text:"Ham into the oven, covered. Dump the cooler water and start checking the rotisserie turkey."},
 {id:"rotis-off",t:"14:45",label:"~2:45",st:"rotisserie",text:"Rotisserie turkey off when the thigh reads 165°F, any time from 2:30 to 3:00. Wrap it in foil and put it in the cooler with towels."},
 {id:"boneless-out",t:"14:45",st:"cooler",text:"Boneless turkey out at 160°F in the breast, 175°F in the thigh. Wrap it in foil and add it to the cooler."},
 {id:"sides-in",t:"15:00",st:"oven",text:"Stuffing and sweet potatoes into the oven. Put the potato water on to boil."},
 {id:"gravy",t:"15:15",st:"stove",text:"Start the gravy. Potatoes go into the boiling water."},
 {id:"ham-glaze",t:"15:20",st:"airfryer",text:"Ham out of the oven at about 125°F. Glaze and top it, then air fry about 10 minutes to 140°F."},
 {id:"sweet-top",t:"15:30",st:"oven",text:"Top the sweet potatoes and put them back in the oven."},
 {id:"mash",t:"15:40",st:"stove",text:"Drain the potatoes and whip them in the KitchenAid with butter and cream. Carve both turkeys."},
 {id:"rolls",t:"15:45",st:"oven",text:"Stuffing and sweet potatoes out. Rolls in."},
 {id:"eat",t:"16:00",st:"table",text:"Eat."}
];
const ST={prep:"Prep",rotisserie:"Rotisserie",oven:"Oven",stove:"Stove",airfryer:"Air fryer",cooler:"Cooler",table:"Table"};
const MENU=[
 ["To start",[["Chips and French onion dip","Mom"],["Charcuterie board","Joey"]]],
 ["Mains",[["Rotisserie turkey, 13 lb",""],["Oven-roasted boneless turkey",""],["Glazed ham, 3.5 lb",""]]],
 ["Sides",[["Stuffing",""],["Sweet potatoes",""],["Mashed potatoes",""],["Gravy",""],["Green bean casserole","Joey's friend"],["Cranberry sauce","made"],["Salad","Joey"],["Rolls","Michelle"]]],
 ["Dessert and drinks",[["Costco desserts","bought"],["Sodas","ready"],["Booze","Jim and Michelle"]]]
];
const TEMPS=[["Rotisserie turkey","165°F in the thigh"],["Boneless turkey","160°F breast, 175°F thigh"],["Ham","125°F out of the oven, 140°F after the air fryer"]];
const NOTES=[
 "Glaze the ham last and keep it out of the cooler afterwards. Watch it in the air fryer, because sugar glazes burn fast.",
 "When guests arrive, set out the chips, dip and charcuterie, and plug in the green bean casserole crock pot."
];

/* chart rows: [label, colour key, [[start, minutes, label, lane, classes]]] */
const T0=750,SPAN=210; /* chart runs 12:30 to 4:00 */
const ROWS=[
 ["Rotisserie","rotisserie",[["12:30",30,"Charcoal",0,"open"],["13:00",90,"Rotisserie turkey",0],["14:30",30,"Off at 165°F",0,"open"]]],
 ["Oven","oven",[["13:15",15,"Preheat",0,"short left"],["13:30",75,"Boneless turkey",0],["15:00",45,"Stuffing",0],
                 ["14:30",50,"Ham, covered",1],["15:45",12,"Rolls",1,"short left"],
                 ["15:00",30,"Sweet potatoes",2],["15:30",15,"Topped",2]]],
 ["Stove","stove",[["15:00",40,"Boil potatoes",0],["15:15",35,"Gravy",1]]],
 ["Air fryer","airfryer",[["15:20",12,"Glaze ham",0,"short"]]],
 ["Cooler","cooler",[["14:00",30,"Hot water",0],["14:30",15,"",0,"open"],["14:45",55,"Rotisserie turkey",0],["14:45",55,"Boneless turkey",1]]],
 ["Counter","table",[["15:40",18,"Whip potatoes, carve",0,"short left"]]]
];

const $=id=>document.getElementById(id);
const mins=t=>{const a=t.split(":");return a[0]*60+ +a[1]};
const clock=t=>{const a=t.split(":");return((+a[0]+11)%12+1)+":"+a[1]};
const hm=ms=>{const d=new Date(ms);return((d.getHours()+11)%12+1)+":"+String(d.getMinutes()).padStart(2,"0")};
function rel(d){
  const a=Math.abs(d),h=Math.floor(a/60),m=a%60;
  const span=((h?h+" h ":"")+(m||!h?m+" min":"")).trim();
  return d>0?"in "+span:d===0?"now":span+" ago";
}

/* ---- state ---- */
let done=new Set(),stamp=0;
let online=false,sending=false,failed=false,retry=0;

function backup(){try{localStorage.setItem(KEY,JSON.stringify({d:[...done],t:stamp}))}catch(e){}}
function valid(st){return st&&Array.isArray(st.d)&&typeof st.t==="number"?st:null}
function apply(st){
  if(!valid(st)||!(st.t>stamp))return;
  done=new Set(st.d);stamp=st.t;
  backup();paint();
}
function parse(line){
  try{
    const m=JSON.parse(line);
    return m.event==="message"?valid(JSON.parse(m.message)):null;
  }catch(e){return null}
}

/* ---- sync ---- */
async function load(){
  let best=null;
  try{
    const r=await fetch(BASE+"/json?poll=1&since=12h",{cache:"no-store"});
    if(!r.ok)throw new Error("bad response");
    (await r.text()).split("\n").forEach(l=>{
      const st=l&&parse(l);
      if(st&&(!best||st.t>best.t))best=st;
    });
    online=true;
    if(best)apply(best);
  }catch(e){online=false}
  status();
  return best;
}
function listen(){
  if(!("EventSource" in window))return;
  const es=new EventSource(BASE+"/sse");
  es.onopen=()=>{online=true;status()};
  es.onmessage=e=>{online=true;apply(parse(e.data));status()};
  es.onerror=()=>{online=false;status()};
}
async function publish(){
  clearTimeout(retry);
  sending=true;status();
  try{
    const r=await fetch(BASE,{method:"POST",body:JSON.stringify({d:[...done],t:stamp})});
    if(!r.ok)throw new Error("bad response");
    failed=false;online=true;
  }catch(e){
    failed=true;
    retry=setTimeout(publish,5000);
  }
  sending=false;status();
}
function status(){
  const el=$("sync");
  let cls="ok",msg;
  if(ADMIN){
    if(sending){cls="";msg="Sending"}
    else if(failed){cls="bad";msg="Couldn't send that. Trying again every 5 seconds."}
    else if(!online){cls="bad";msg="Offline. Ticks will send when the connection is back."}
    else msg=stamp?"Everyone can see this. Last change at "+hm(stamp)+".":"Connected. Nothing ticked off yet.";
  }else{
    if(!online){cls="bad";msg="Reconnecting. What you see may be out of date."}
    else msg=stamp?"Live. Last change at "+hm(stamp)+".":"Live. Nothing ticked off yet.";
  }
  el.className="sync "+cls;
  el.textContent=msg;
}

/* ---- render ---- */
const ol=$("steps");
S.forEach(s=>{
  const li=document.createElement("li");
  li.className="step";
  li.style.setProperty("--st","var(--"+s.st+")");
  const inner='<span class="time">'+(s.label||clock(s.t))+'</span><span class="what"><span class="station">'+ST[s.st]+'</span><span class="text">'+s.text+'</span></span>';
  if(ADMIN){
    li.innerHTML='<label class="row">'+inner+'<input type="checkbox"></label>';
    li.querySelector("input").addEventListener("change",e=>{
      if(e.target.checked)done.add(s.id);else done.delete(s.id);
      stamp=Date.now();
      backup();paint();publish();
    });
  }else{
    li.innerHTML='<div class="row">'+inner+'<span class="mark" role="img"></span></div>';
  }
  ol.appendChild(li);
});
$("temps").innerHTML=TEMPS.map(r=>"<dt>"+r[0]+"</dt><dd>"+r[1]+"</dd>").join("");
$("menu").innerHTML=MENU.map(g=>"<h3>"+g[0]+"</h3><ul>"+g[1].map(d=>"<li><span>"+d[0]+'</span><span class="who">'+d[1]+"</span></li>").join("")+"</ul>").join("");
$("notes").innerHTML=NOTES.map(n=>"<li>"+n+"</li>").join("");

(function chart(){
  let h='<div class="overlay">';
  for(let m=T0;m<=T0+SPAN;m+=30){
    h+='<div class="tick" style="--m:'+(m-T0)+'"><span>'+clock(Math.floor(m/60)+":"+String(m%60).padStart(2,"0"))+'</span></div>';
  }
  h+='</div>';
  ROWS.forEach(r=>{
    const lanes=Math.max(...r[2].map(b=>b[3]))+1;
    h+='<div class="grow" style="--c:var(--'+r[1]+')"><div class="rlabel">'+r[0]+'</div><div class="track" style="--lanes:'+lanes+'">';
    r[2].forEach(b=>{
      h+='<div class="gbar '+(b[4]||"")+'" style="--s:'+(mins(b[0])-T0)+';--d:'+b[1]+';--lane:'+b[3]+'"><span>'+b[2]+'</span></div>';
    });
    h+='</div></div>';
  });
  h+='<div class="overlay"><div class="nowline" id="nowline" hidden><span>now</span></div></div>';
  $("chart").innerHTML=h;
})();

function paint(){
  const n=new Date(),now=n.getHours()*60+n.getMinutes();
  const line=$("nowline");
  line.hidden=!(now>=T0&&now<=T0+SPAN);
  line.style.setProperty("--m",now-T0);
  const idx=S.findIndex(s=>!done.has(s.id));
  let count=0;
  [...ol.children].forEach((li,i)=>{
    const d=done.has(S[i].id);
    if(d)count++;
    li.classList.toggle("is-done",d);
    li.classList.toggle("is-next",i===idx);
    const box=li.querySelector("input");
    if(box)box.checked=d;
    const mark=li.querySelector(".mark");
    if(mark)mark.setAttribute("aria-label",d?"Done":"Not done yet");
  });
  $("count").textContent=count+" of "+S.length+" steps done";
  $("fill").style.width=(count/S.length*100)+"%";

  const s=S[idx];
  if(!s){
    $("nt").textContent="Done";
    $("nx").textContent="Everything is ticked off. Time to eat.";
    $("nr").hidden=true;
    return;
  }
  $("nt").textContent=s.label||clock(s.t);
  $("nx").textContent=s.text;
  $("nr").hidden=s.label==="Now";
  $("nr").textContent=rel(mins(s.t)-now);
}

/* ---- admin: untick everything (two taps) ---- */
const reset=$("reset");
if(reset){
  let armed=0;
  reset.addEventListener("click",()=>{
    if(!reset.classList.contains("armed")){
      reset.classList.add("armed");
      reset.textContent="Tap again to untick everything";
      armed=setTimeout(()=>{reset.classList.remove("armed");reset.textContent="Untick everything"},4000);
      return;
    }
    clearTimeout(armed);
    reset.classList.remove("armed");
    reset.textContent="Untick everything";
    done=new Set();stamp=Date.now();
    backup();paint();publish();
  });
}

/* ---- start ---- */
try{apply(JSON.parse(localStorage.getItem(KEY)))}catch(e){}
paint();
status();
(async()=>{
  const remote=await load();
  /* admin's saved copy is newer than what the relay has (or the relay forgot): send it again */
  if(ADMIN&&stamp&&(!remote||remote.t<stamp))publish();
  listen();
})();
setInterval(paint,20000);
setInterval(load,30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){load();paint()}});
})();
