/* BOLITA AI MOBILE 2.0 - lógica local basada en BOLITA AI 1.5 */
const KEY_HISTORY="bolita_ai_history_v2", KEY_CHARADA="bolita_ai_charada_v2";
const STATES=["Florida","Georgia","New York"];
const URLS={"Georgia":"https://lotterylogs.com/states/georgia/results/","Florida":"https://lotterylogs.com/states/florida/results/","New York":"https://lotterylogs.com/states/new-york/results/"};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let history=load(KEY_HISTORY,[]), charada=load(KEY_CHARADA,{});
let toastTimer;
function load(k,fallback){try{const v=localStorage.getItem(k);return v?JSON.parse(v):fallback}catch{return fallback}}
function save(){localStorage.setItem(KEY_HISTORY,JSON.stringify(history));localStorage.setItem(KEY_CHARADA,JSON.stringify(charada));refreshAll()}
function notify(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2600)}
// Indicador de Internet independiente del acceso a las páginas de sorteos.
let lastOnlineState=null;
function showConnectionDialog(online){
 const modal=$("#connectionModal"),card=modal.querySelector(".connection-modal");
 card.classList.toggle("offline",!online);
 $("#connectionModalTitle").textContent=online?"Con conexión":"Sin conexión";
 $("#connectionModalText").textContent=online
  ?"BOLITA AI detecta conexión a Internet. La consulta de cada fuente de sorteos se verifica por separado."
  :"No se detecta conexión a Internet. Puedes seguir usando el historial guardado; la importación web no estará disponible.";
 modal.hidden=false;
}
async function updateConnectionState(showDialog = false) {
    let online = false;

    if (navigator.onLine) {
        try {
            const controller = new AbortController();

            const timeout = setTimeout(() => {
                controller.abort();
            }, 5000);

            await fetch(
                "https://connectivitycheck.gstatic.com/generate_204",
                {
                    method: "GET",
                    mode: "no-cors",
                    cache: "no-store",
                    signal: controller.signal
                }
            );

            clearTimeout(timeout);
            online = true;

        } catch (error) {
            online = false;
        }
    }

    const status = $("#connectionStatus");

    status.classList.toggle("offline", !online);

    $("#connectionText").textContent =
        online ? "ONLINE" : "SIN CONEXIÓN";

    $("#connectionBanner").hidden = online;

    if (
        showDialog ||
        lastOnlineState === null ||
        online !== lastOnlineState
    ) {
        showConnectionDialog(online);
    }

    lastOnlineState = online;
}
$("#connectionModalClose").addEventListener("click",()=>$("#connectionModal").hidden=true);
$("#connectionModal").addEventListener("click",e=>{if(e.target.id==="connectionModal")e.currentTarget.hidden=true});
window.addEventListener("online",()=>updateConnectionState(true));
window.addEventListener("offline",()=>updateConnectionState(true));
updateConnectionState(true);

function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function pad(n){return String(n).padStart(2,"0")}
function parseDate(s){s=String(s||"").trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(m)return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;throw Error("Fecha no válida. Usa AAAA-MM-DD o DD/MM/AAAA.")}
function normalizeRow(r){const date=parseDate(r.fecha), n=Number(String(r.numero).trim());if(!Number.isInteger(n)||n<0||n>99)throw Error("El número debe estar entre 00 y 99.");return {id:r.id||crypto.randomUUID(),fecha:date,numero:pad(n),origen:String(r.origen||"").trim(),resultado_original:String(r.resultado_original||"").trim()}}
function keyOf(r){return `${r.fecha}|${r.numero}|${r.origen}`}
function addRows(rows){const seen=new Set(history.map(keyOf));let added=0;for(const raw of rows){const r=normalizeRow(raw),k=keyOf(r);if(!seen.has(k)){seen.add(k);history.push(r);added++}}history.sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.origen.localeCompare(b.origen));save();return added}
function parseCSV(text){const rows=[];let row=[],field="",quoted=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(quoted){if(c==='"'&&n==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"')quoted=true;else if(c===', '||c===';'){row.push(field);field=""}else if(c===','||c===';'){row.push(field);field=""}else if(c==='\n'||c==='\r'){if(c==='\r'&&n==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=""}else field+=c}row.push(field);if(row.some(x=>x.trim()))rows.push(row);if(!rows.length)return[];const headers=rows.shift().map(x=>x.trim().toLowerCase().replace(/^\ufeff/,""));return rows.map(cols=>Object.fromEntries(headers.map((h,i)=>[h,(cols[i]||"").trim()])))}
function download(name,content,type="text/plain;charset=utf-8"){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
function csvEscape(v){v=String(v??"");return /[",\n;]/.test(v)?`"${v.replace(/"/g,'""')}"`:v}
function toCSV(rows,headers){return "\ufeff"+[headers.join(","),...rows.map(r=>headers.map(h=>csvEscape(r[h])).join(","))].join("\r\n")}
function sortedRows(rows=history){return [...rows].sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.origen.localeCompare(b.origen))}
function counters(rows){const freq=Object.fromEntries(Array.from({length:100},(_,i)=>[pad(i),0]));rows.forEach(r=>freq[r.numero]=(freq[r.numero]||0)+1);return freq}
function analysis(rows=history){if(!rows.length)return null;const list=sortedRows(rows),freq=counters(list),last={};list.forEach((r,i)=>last[r.numero]=i);const delay={};for(let i=0;i<100;i++){const n=pad(i);delay[n]=last[n]===undefined?null:list.length-1-last[n]}
 const flows={};list.forEach(r=>(flows[r.origen||"Sin origen"]??=[]).push(r.numero));const transitions={},lastByOrigin={};for(const [origin,seq] of Object.entries(flows)){for(let i=0;i<seq.length-1;i++){transitions[seq[i]]??={};transitions[seq[i]][seq[i+1]]=(transitions[seq[i]][seq[i+1]]||0)+1}if(seq.length)lastByOrigin[origin]=seq.at(-1)}
 return {list,total:list.length,freq,delay,transitions,lastByOrigin,numbers:list.map(r=>r.numero)}}
function topEntries(obj,cmp,limit=10){return Object.entries(obj).sort(cmp).slice(0,limit)}
function renderRankingList(target,items,subFn,valFn){const el=$(target);if(!items.length){el.innerHTML='<div class="empty">No hay datos disponibles.</div>';return}el.innerHTML=items.map(([n,v],i)=>`<div class="result-item"><span class="rank">${i+1}.</span><span class="ball">${esc(n)}</span><div class="result-meta"><b>${esc(subFn(n,v))}</b><small>${esc(valFn(n,v))}</small></div><span class="result-value">${esc(v)}</span></div>`).join("")}
function refreshAll(){const a=analysis();$("#homeCount").textContent=`${history.length.toLocaleString("es")} RESULTADOS`;$("#historyCount").textContent=`${history.length} registros`;$("#settingsCount").textContent=`${history.length} registros`;renderStats(a);renderHistory();renderCharada();if($("#decenas").classList.contains("active"))renderTens()}
function renderStats(a){if(!a){$("#statsSummary").innerHTML=stat("RESULTADOS","0")+stat("NÚMEROS ÚNICOS","0")+stat("PRIMERA FECHA","—")+stat("ÚLTIMA FECHA","—");["#topFrequent","#topRare","#topDelayed"].forEach(x=>$(x).innerHTML='<div class="empty">Agrega resultados para ver estadísticas.</div>');$("#neverNumbers").innerHTML="";return}
 const unique=Object.values(a.freq).filter(v=>v>0).length;$("#statsSummary").innerHTML=stat("RESULTADOS",a.total.toLocaleString("es"))+stat("NÚMEROS ÚNICOS",unique)+stat("PRIMERA FECHA",a.list[0].fecha)+stat("ÚLTIMA FECHA",a.list.at(-1).fecha);
 const f=topEntries(a.freq,(x,y)=>y[1]-x[1]||x[0].localeCompare(y[0]));renderRankingList("#topFrequent",f,(n,v)=>charada[n]||"Sin significado", (n,v)=>`${(v/a.total*100).toFixed(2)}% del historial`);const rare=topEntries(a.freq,(x,y)=>x[1]-y[1]||x[0].localeCompare(y[0]));renderRankingList("#topRare",rare,(n)=>charada[n]||"Sin significado",()=> "Apariciones históricas");const delayed=Object.entries(a.delay).sort((x,y)=>(y[1]===null?Infinity:y[1])-(x[1]===null?Infinity:x[1])).slice(0,10);renderRankingList("#topDelayed",delayed,(n,v)=>charada[n]||"Sin significado",(_,v)=>v===null?"Nunca registrado":`${v} resultados desde su última aparición`);$("#neverNumbers").innerHTML=Object.entries(a.freq).filter(([,v])=>v===0).map(([n])=>`<span>${n}</span>`).join("")||'<span>Todos tienen apariciones</span>'}
function stat(label,value){return `<div class="stat-card"><small>${label}</small><b>${esc(value)}</b></div>`}
function renderLocalAnalysis(){const a=analysis();if(!a){$("#localAnalysis").innerHTML='<div class="empty"><b>Historial vacío</b>Importa resultados para activar el análisis.</div>';return}const last=a.numbers.at(-1),next=a.transitions[last]||{},nextTotal=Object.values(next).reduce((s,v)=>s+v,0),nextTop=Object.entries(next).sort((x,y)=>y[1]-x[1]).slice(0,10),recent=a.numbers.slice(-20),recentFreq=Object.entries(recent.reduce((o,n)=>(o[n]=(o[n]||0)+1,o),{})).sort((x,y)=>y[1]-x[1]).slice(0,10);
 $("#localAnalysis").innerHTML=`<div class="stats-grid">${stat("ÚLTIMO NÚMERO",last)}${stat("RESULTADOS",a.total.toLocaleString("es"))}</div><div class="panel"><div class="panel-head"><h3>Últimos 10 resultados</h3></div><div class="number-cloud">${a.numbers.slice(-10).reverse().map(n=>`<span>${n} ${esc(charada[n]||"")}</span>`).join("")}</div></div><div class="panel"><div class="panel-head"><h3>Números que históricamente salieron después del ${last}</h3></div>${nextTotal?nextTop.map(([n,v],i)=>`<div class="result-item"><span class="rank">${i+1}.</span><span class="ball">${n}</span><div class="result-meta"><b>${esc(charada[n]||"Sin significado")}</b><small>${v} de ${nextTotal} transiciones observadas</small><div class="bar"><span style="width:${v/nextTotal*100}%"></span></div></div><span class="result-value">${(v/nextTotal*100).toFixed(2)}%</span></div>`).join(""):'<div class="empty">No hay transiciones históricas para ese número.</div>'}</div><div class="panel"><div class="panel-head"><h3>Más frecuentes en los últimos 20 resultados</h3></div>${recentFreq.map(([n,v])=>`<div class="result-item"><span class="ball">${n}</span><div class="result-meta"><b>${esc(charada[n]||"Sin significado")}</b><small>${v} apariciones</small></div></div>`).join("")}</div><p class="disclaimer">Este análisis describe el historial; no predice el próximo sorteo. Los resultados anteriores no cambian las probabilidades de un sorteo independiente.</p>`}
function renderHistory(){const q=($("#historySearch")?.value||"").toLowerCase(),state=$("#historyState")?.value||"";const rows=sortedRows(history).filter(r=>(!state||r.origen.toLowerCase().includes(state.toLowerCase()))&&[r.fecha,r.numero,r.origen,r.resultado_original].join(" ").toLowerCase().includes(q)).reverse();$("#historyTable").innerHTML=rows.length?`<table class="data-table"><thead><tr><th>FECHA</th><th>NÚMERO</th><th>ORIGEN</th><th></th></tr></thead><tbody>${rows.slice(0,250).map(r=>`<tr><td>${r.fecha}</td><td><b>${r.numero}</b></td><td>${esc(r.origen||"—")}</td><td><button class="action-link" data-delete="${r.id}">Eliminar</button></td></tr>`).join("")}</tbody></table>${rows.length>250?`<p class="help">Mostrando 250 de ${rows.length} registros. Usa la búsqueda para filtrar.</p>`:""}`:'<div class="empty">No hay registros que coincidan.</div>'}
function renderRanking(){const a=analysis();if(!a){$("#rankingResults").innerHTML='<div class="empty">No hay historial para calcular el ranking.</div>';return}const recent={};a.numbers.slice(-40).forEach(n=>recent[n]=(recent[n]||0)+1);const next={};Object.values(a.lastByOrigin).forEach(n=>Object.entries(a.transitions[n]||{}).forEach(([k,v])=>next[k]=(next[k]||0)+v));const maxH=Math.max(...Object.values(a.freq),1),maxR=Math.max(...Object.values(recent),1),maxT=Math.max(...Object.values(next),0),rows=[];for(let i=0;i<100;i++){const n=pad(i),h=a.freq[n]/maxH,r=(recent[n]||0)/maxR,t=maxT?(next[n]||0)/maxT:0,score=maxT?h*.4+r*.4+t*.2:h*.5+r*.5;rows.push({n,score,h:a.freq[n],r:recent[n]||0,t:next[n]||0})}rows.sort((x,y)=>y.score-x.score||y.r-x.r||y.h-x.h||x.n.localeCompare(y.n));const lastDate=a.list.at(-1).fecha,dt=new Date(`${lastDate}T12:00:00`);dt.setDate(dt.getDate()+1);const target=dt.toISOString().slice(0,10),limit=Number($("#rankingLimit").value||10);$("#rankingResults").innerHTML=`<div class="notice"><div><b>Fecha de referencia: ${target}</b><p>Último día registrado: ${lastDate} · ${a.total} resultados. Método: 40% historial + 40% últimos 40 + 20% transiciones${maxT?"":" (sin transiciones: 50% + 50%)"}.</p></div></div>`+rows.slice(0,limit).map((r,i)=>`<div class="result-item"><span class="rank">${i+1}.</span><span class="ball">${r.n}</span><div class="result-meta"><b>${esc(charada[r.n]||"Sin significado disponible")}</b><small>Historial ${r.h} · Recientes ${r.r} · Transiciones ${r.t}</small><div class="bar"><span style="width:${r.score*100}%"></span></div></div><span class="result-value">${(r.score*100).toFixed(1)}</span></div>`).join("")+`<p class="disclaimer">El índice es una puntuación comparativa del historial, no una probabilidad real de que salga el número.</p>`}
function tensForState(state){const groups={};history.filter(r=>r.origen.toLowerCase().startsWith(state.toLowerCase()+" ")).forEach(r=>(groups[r.origen]??=[]).push(r));const lastDraws=[],counts={};let total=0;for(const [origin,rows] of Object.entries(groups)){rows.sort((a,b)=>a.fecha.localeCompare(b.fecha));const last=rows.at(-1);lastDraws.push({origin,last});for(let i=0;i<rows.length-1;i++){if(rows[i].numero===last.numero){const dec=Math.floor(Number(rows[i+1].numero)/10)*10,label=`${pad(dec)}-${pad(dec+9)}`;counts[label]=(counts[label]||0)+1;total++}}}return {lastDraws,counts,total,groups}}
function renderTens(){if(!history.length){$("#tensResults").innerHTML='<div class="empty">Carga resultados para calcular decenas.</div>';return}$("#tensResults").innerHTML=STATES.map(state=>{const x=tensForState(state),entries=Object.entries(x.counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));let body=x.lastDraws.length?`<p class="help">Últimos tiros por origen:</p>${x.lastDraws.map(o=>`<div class="result-item"><div class="result-meta"><b>${esc(o.origin)}</b><small>${o.last.fecha}</small></div><span class="ball">${o.last.numero}</span></div>`).join("")}`:'<div class="empty">No hay datos de este estado.</div>';if(x.total){body+=`<h4>Decenas después de repeticiones históricas de esos últimos números</h4>`+entries.map(([d,c],i)=>`<div class="result-item"><span class="rank">${i+1}.</span><div class="result-meta"><b>Decena ${d}</b><small>${c} de ${x.total} casos</small><div class="bar"><span style="width:${c/x.total*100}%"></span></div></div><span class="result-value">${(c/x.total*100).toFixed(2)}%</span></div>`).join("")}else{const fallback={};let count=0;Object.values(x.groups).flat().forEach(r=>{const d=`${pad(Math.floor(Number(r.numero)/10)*10)}-${pad(Math.floor(Number(r.numero)/10)*10+9)}`;fallback[d]=(fallback[d]||0)+1;count++});const f=Object.entries(fallback).sort((a,b)=>b[1]-a[1]);body+=`<p class="help">No hay transiciones específicas suficientes. Distribución histórica general (${count} resultados):</p>`+f.map(([d,c],i)=>`<div class="result-item"><span class="rank">${i+1}.</span><div class="result-meta"><b>Decena ${d}</b><small>${c} resultados</small></div><span class="result-value">${(c/count*100).toFixed(2)}%</span></div>`).join("")}return `<div class="panel"><div class="panel-head"><h3>${state.toUpperCase()}</h3><span class="pill">${x.total} TRANSICIONES</span></div>${body}</div>`}).join("")+`<p class="disclaimer">Porcentajes empíricos del historial, no probabilidades reales ni garantías. Se separan juegos y horarios porque cada origen mantiene su propia secuencia.</p>`}
function words(s){const normalized=String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");const ignore=new Set(["de","del","la","las","el","los","un","una","unos","unas","y","o","a","en","con","por","para","que"]);return new Set((normalized.match(/[a-z0-9]+/g)||[]).filter(w=>!ignore.has(w)))}
function associations(n){const base=words(charada[n]||"");if(!base.size)return[];const a=analysis(),candidates=[];for(let i=0;i<100;i++){const k=pad(i);if(k===n)continue;const shared=[...base].filter(w=>words(charada[k]||"").has(w));if(!shared.length)continue;const transitions=a?.transitions[n]?.[k]||0;candidates.push({n:k,meaning:charada[k],shared,transitions,score:shared.length*10+transitions})}return candidates.sort((x,y)=>y.score-x.score||y.transitions-x.transitions||x.n.localeCompare(y.n)).slice(0,8)}
function renderDateResults(date){const rows=sortedRows(history.filter(r=>r.fecha===date));$("#dateResults").innerHTML=rows.length?rows.map(r=>{const rel=associations(r.numero);return `<div class="panel"><div class="panel-head"><h3>${esc(r.origen||"Resultado")}</h3><span class="ball">${r.numero}</span></div><p class="help">Original: ${esc(r.resultado_original||"No indicado")} · ${r.fecha}<br>Charada: <b>${esc(charada[r.numero]||"Sin significado cargado")}</b></p><h4>Asociaciones de charada</h4>${rel.length?rel.map(x=>`<div class="result-item"><span class="ball">${x.n}</span><div class="result-meta"><b>${esc(x.meaning)}</b><small>Coincidencias: ${esc(x.shared.join(", "))} · transiciones: ${x.transitions}</small></div></div>`).join(""):'<p class="help">No se encontraron significados con palabras compartidas.</p>'}</div>`}).join(""):'<div class="empty">No hay resultados guardados para esta fecha. Importa un CSV o agrega los resultados manualmente.</div>'}
function renderCharada(){const q=($("#charadaSearch")?.value||"").toLowerCase(),entries=Object.entries(charada).filter(([n,m])=>`${n} ${m}`.toLowerCase().includes(q)).sort((a,b)=>a[0].localeCompare(b[0]));$("#charadaCount").textContent=`${Object.keys(charada).length} significados`;$("#charadaResults").innerHTML=entries.length?entries.slice(0,100).map(([n,m])=>`<div class="result-item"><span class="ball">${n}</span><div class="result-meta"><b>${esc(m)}</b></div><button class="action-link" data-edit-charada="${n}">Editar</button></div>`).join(""):'<div class="empty">No hay coincidencias. Importa tu archivo charada.csv.</div>'}
function parseDrawings(state,text){const games=state==="Georgia"?["Cash 3","Cash 4"]:state==="Florida"?["Pick 3","Pick 4"]:["Numbers","Win 4"];const found=[];const clean=text.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g,"\n").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ");for(const game of games){const escaped=game.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");const pattern=new RegExp(`${escaped}[\\s\\S]{0,900}?(Midday|Evening|Night)\\s+(\\d{3,4})(?:\\s+Fireball\\s+\\d)?\\s+Drawn\\s+[A-Za-z]+,\\s+([A-Za-z]+\\s+\\d{1,2},\\s+\\d{4})`,"gi");let m;while((m=pattern.exec(clean))!==null){const d=new Date(m[3]);if(Number.isNaN(d.getTime()))continue;found.push({fecha:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,numero:m[2].slice(-2),origen:`${state} ${game} ${m[1]}`,resultado_original:m[2]})}}return found}
async function tryWebImport(states,feedback="#webMessage"){
 const box=$(feedback);
 box.className="feedback";
 if(!navigator.onLine){box.className="feedback error";box.textContent="Sin conexión a Internet. Conéctate y vuelve a intentarlo, o importa un CSV.";updateConnectionState(true);return}
 if(!states.length){box.className="feedback error";box.textContent="Selecciona al menos un estado.";return}
 box.textContent="Consultando Lottery Logs…";
 let all=[],errors=[];
 for(const state of states){
  try{
   const response=await fetch(URLS[state],{mode:"cors",cache:"no-store"});
   if(!response.ok)throw Error(`HTTP ${response.status}`);
   const page=await response.text(),rows=parseDrawings(state,page);
   if(!rows.length)errors.push(`${state}: hubo respuesta, pero el formato no coincide con el lector actual.`);
   else all.push(...rows);
  }catch(e){
   const msg=String(e?.message||e);
   if(!navigator.onLine)errors.push(`${state}: se perdió la conexión a Internet durante la consulta.`);
   else if(/failed to fetch|networkerror|load failed/i.test(msg))errors.push(`${state}: el navegador no pudo leer Lottery Logs. Lo más probable es un bloqueo CORS; tu Internet puede seguir funcionando.`);
   else errors.push(`${state}: ${msg}`);
  }
 }
 if(all.length){
  const n=addRows(all);box.className="feedback success";
  box.textContent=`Consulta terminada: ${all.length} resultados leídos; ${n} nuevos guardados.${errors.length?"\\nAvisos:\\n"+errors.join("\\n"):""}`;
 }else{
  box.className="feedback error";
  box.textContent=(navigator.onLine
   ?"No se pudo importar ningún resultado. Tu conexión a Internet está activa, pero Lottery Logs puede bloquear las consultas desde páginas web (CORS) o haber cambiado su formato.\\n"
   :"No se pudo importar ningún resultado porque no hay conexión a Internet.\\n")
   +errors.join("\\n")+"\\nAlternativa: descarga/exporta un CSV e impórtalo en esta pantalla.";
 }
}
function refreshActive(){const id=$(".screen.active")?.id;if(id==="analisis")renderLocalAnalysis();if(id==="fuertes")renderRanking();if(id==="decenas")renderTens()}
function go(id){$$(".screen").forEach(s=>s.classList.toggle("active",s.id===id));$$("[data-screen]").forEach(b=>b.classList.toggle("active",b.classList.contains("nav-item")&&b.dataset.screen===id));if(id==="estadisticas")renderStats(analysis());refreshActive();window.scrollTo({top:0,behavior:"smooth"})}
$$("[data-screen]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.screen)));
$("#csvFile").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{const rows=parseCSV(await f.text());if(!rows.length)throw Error("El archivo no contiene filas.");const n=addRows(rows);$("#csvMessage").className="feedback success";$("#csvMessage").textContent=`CSV procesado: ${rows.length} filas leídas; ${n} registros nuevos añadidos.`}catch(err){$("#csvMessage").className="feedback error";$("#csvMessage").textContent=err.message}e.target.value=""});
$("#downloadTemplate").onclick=()=>download("plantilla_resultados.csv","fecha,numero,origen,resultado_original\r\n2026-12-27,07,Florida Pick 3 Midday,407\r\n","text/csv;charset=utf-8");
$("#exportCsv").onclick=()=>{download("resultados.csv",toCSV(sortedRows(),["fecha","numero","origen","resultado_original"]),"text/csv;charset=utf-8");notify("Historial CSV exportado")};
$("#manualDate").value=new Date().toISOString().slice(0,10);$("#queryDate").value=new Date(Date.now()-86400000).toISOString().slice(0,10);
$("#manualForm").onsubmit=e=>{e.preventDefault();try{const state=$("#manualState").value,game=$("#manualGame").value.trim(),origin=state==="Otro"?game||"Otro":`${state}${game?" "+game:""}`;const n=addRows([{fecha:$("#manualDate").value,numero:$("#manualNumber").value,origen:origin,resultado_original:$("#manualOriginal").value}]);$("#manualMessage").className="feedback success";$("#manualMessage").textContent=n?"Resultado guardado correctamente.":"Ese resultado ya existía y no se duplicó.";e.target.reset();$("#manualDate").value=new Date().toISOString().slice(0,10)}catch(err){$("#manualMessage").className="feedback error";$("#manualMessage").textContent=err.message}};
$("#webImport").onclick=()=>tryWebImport($$(".stateCheck:checked").map(x=>x.value));
$("#dateForm").onsubmit=e=>{e.preventDefault();renderDateResults($("#queryDate").value)};
$("#dateWeb").onclick=()=>tryWebImport($$(".stateCheck:checked").map(x=>x.value),"#dateWebMessage");
$("#historySearch").oninput=renderHistory;$("#historyState").onchange=renderHistory;
$("#historyTable").onclick=e=>{const b=e.target.closest("[data-delete]");if(!b)return;const r=history.find(x=>x.id===b.dataset.delete);if(!r||!confirm(`¿Eliminar el resultado ${r.numero} del ${r.fecha}?`))return;history=history.filter(x=>x.id!==r.id);save();notify("Registro eliminado")};
$("#calculateRanking").onclick=renderRanking;
$("#runSimulation").onclick=async()=>{const count=Number($("#simulationCount").value),btn=$("#runSimulation"),progress=$("#simProgress"),bar=progress.querySelector("span");btn.disabled=true;progress.classList.add("show");bar.style.width="0%";$("#simulationResults").innerHTML='<p class="help">Generando números aleatorios…</p>';const counts=new Uint32Array(100),chunk=25000;let done=0;while(done<count){const end=Math.min(done+chunk,count);for(let i=done;i<end;i++)counts[Math.floor(Math.random()*100)]++;done=end;bar.style.width=`${done/count*100}%`;await new Promise(r=>setTimeout(r,0))}const top=Array.from(counts,(v,i)=>({n:pad(i),v})).sort((a,b)=>b.v-a.v||a.n.localeCompare(b.n)).slice(0,10),a=analysis(),historical=a?Object.entries(a.freq).sort((x,y)=>y[1]-x[1]).slice(0,10).map(x=>x[0]):[],overlap=top.map(x=>x.n).filter(n=>historical.includes(n));$("#simulationResults").innerHTML=`<div class="panel-head"><h3>Top 10 de la simulación</h3><span class="muted tiny">${count.toLocaleString("es")} PRUEBAS</span></div>`+top.map((x,i)=>`<div class="result-item"><span class="rank">${i+1}.</span><span class="ball">${x.n}</span><div class="result-meta"><b>${esc(charada[x.n]||"Sin significado")}</b><small>${x.v.toLocaleString("es")} apariciones</small></div><span class="result-value">${(x.v/count*100).toFixed(3)}%</span></div>`).join("")+`<p class="help">Coincidencias con el top 10 histórico: ${overlap.length?overlap.join(", "):"ninguna"} (${overlap.length}/10).</p><p class="disclaimer">La simulación es aleatoria y no predice sorteos reales.</p>`;btn.disabled=false;notify("Simulación terminada")};
$("#charadaSearch").oninput=renderCharada;
$("#charadaFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const rows=parseCSV(await f.text()),next={...charada};for(const r of rows){let n=Number(r.numero);if(n===100)n=0;if(Number.isInteger(n)&&n>=0&&n<=99&&String(r.significado||"").trim())next[pad(n)]=String(r.significado).trim()}charada=next;save();$("#charadaMessage").className="feedback success";$("#charadaMessage").textContent=`Tabla importada. ${Object.keys(charada).length} significados disponibles.`}catch(err){$("#charadaMessage").className="feedback error";$("#charadaMessage").textContent=err.message}e.target.value=""};
$("#charadaForm").onsubmit=e=>{e.preventDefault();const n=Number($("#charadaNumber").value),m=$("#charadaMeaning").value.trim();if(!Number.isInteger(n)||n<0||n>99||!m){notify("Número o significado no válido");return}charada[pad(n)]=m;save();e.target.reset();notify("Significado guardado")};
$("#charadaResults").onclick=e=>{const b=e.target.closest("[data-edit-charada]");if(!b)return;const n=b.dataset.editCharada;$("#charadaNumber").value=n;$("#charadaMeaning").value=charada[n]||"";$("#charadaNumber").focus()};
$("#exportCharada").onclick=()=>download("charada.csv",toCSV(Object.entries(charada).map(([numero,significado])=>({numero,significado})),["numero","significado"]),"text/csv;charset=utf-8");
$("#clearCharada").onclick=()=>{if(confirm("¿Borrar toda la tabla de charada?")){charada={};save();notify("Tabla de charada borrada")}};
function makeReport(){const a=analysis();let out="BOLITA AI MOBILE - INFORME LOCAL\n"+"=".repeat(55)+"\n";out+=`Resultados: ${history.length}\n`;if(a){out+=`Primer resultado: ${a.list[0].fecha}\nÚltimo resultado: ${a.list.at(-1).fecha}\n\nTOP 10 HISTÓRICO\n`;topEntries(a.freq,(x,y)=>y[1]-x[1]).forEach(([n,v],i)=>out+=`${i+1}. ${n} | ${v} | ${(v/a.total*100).toFixed(2)}% | ${charada[n]||""}\n`);out+="\nTOP 10 ATRASADOS\n";Object.entries(a.delay).sort((x,y)=>(y[1]??Infinity)-(x[1]??Infinity)).slice(0,10).forEach(([n,v])=>out+=`${n} | ${v===null?"Nunca":v}\n`)}out+="\nNOTA: los análisis históricos no predicen resultados futuros.\n";return out}
$("#downloadReport").onclick=()=>{download("informe_bolita.txt",makeReport());$("#reportMessage").textContent="Informe TXT generado."};
$("#exportAll").onclick=()=>download("respaldo_bolita_ai.json",JSON.stringify({version:2,history,charada},null,2),"application/json");
$("#restoreJson").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const data=JSON.parse(await f.text());if(!Array.isArray(data.history)||typeof data.charada!=="object")throw Error("El respaldo no tiene el formato esperado.");history=data.history.map(normalizeRow);charada=data.charada;save();$("#reportMessage").textContent="Respaldo restaurado correctamente."}catch(err){$("#reportMessage").textContent="No se pudo restaurar: "+err.message}e.target.value=""};
$("#clearHistory").onclick=()=>{if(confirm("¿Seguro que quieres borrar TODO el historial? Esta acción no se puede deshacer. Exporta un respaldo antes.")){history=[];save();notify("Historial borrado")}};
$("#settingsShortcut")?.addEventListener("click",()=>go("configuracion"));
function refreshAll(){const a=analysis();$("#homeCount").textContent=`${history.length.toLocaleString("es")} RESULTADOS`;$("#historyCount").textContent=`${history.length} registros`;$("#settingsCount").textContent=`${history.length} registros`;renderStats(a);renderHistory();renderCharada()}
refreshAll();renderLocalAnalysis();if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});

window.addEventListener("online", () => {
    updateConnectionState();
});

window.addEventListener("offline", () => {
    updateConnectionState();
});

// Comprobar conexión cada 15 segundos.
setInterval(() => {
    updateConnectionState();
}, 15000);

// Comprobar al iniciar la aplicación.
updateConnectionState();
