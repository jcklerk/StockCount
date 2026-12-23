import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Barcode,Box,Store,Plus,Download,Search,ScanLine,Camera,Minus,X,Check,ChevronDown,Package,History,Pencil,Trash2,ArrowUpDown,Menu,HardDrive,CheckCircle2,Keyboard,AlertCircle,Upload,Share2,Copy,Link2,Settings2,RotateCcw,Tag} from 'lucide-react';
import {BrowserMultiFormatReader} from '@zxing/browser';
import {BarcodeFormat,DecodeHintType} from '@zxing/library';
import './style.css';
import {BARCODE_TYPES,ALL_FORMATS,normalizeFormats,identifyBarcode,formatLabel} from './barcodes.js';
import {recountTargets,startRecount,recountAllows,recountRecord,endRecount,recountSummary} from './recount.js';
import {optionalText,barcodeError,parsePrice,csvPrice,encodeStore,decodeStore,parseCSV,importGroups} from './inventory.js';

const KEY='stockcount.v1';
const initial={stores:[{id:'main',name:'Main store',counts:{},log:[]}],products:{},active:'main'};
function read(){try{const d=JSON.parse(localStorage.getItem(KEY));if(d?.stores?.length&&d.products&&d.stores.some(s=>s.id===d.active))return d}catch{}return initial}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const fmt=n=>n.toLocaleString();
const money=v=>v==null?'—':new Intl.NumberFormat('en-NL',{style:'currency',currency:'EUR'}).format(v/100);
const time=v=>new Date(v).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const quote=v=>'"'+String(v??'').replace(/^[\s]*[=+\-@\t\r]/,m=>"'"+m).replaceAll('"','""')+'"';
function App(){
 const [data,setData]=useState(read),[code,setCode]=useState(''),[query,setQuery]=useState(''),[modal,setModal]=useState(null),[name,setName]=useState(''),[quantity,setQuantity]=useState('1'),[error,setError]=useState(''),[notice,setNotice]=useState(null),[saveError,setSaveError]=useState(false),[sort,setSort]=useState('recent'),[mobile,setMobile]=useState(false),[tab,setTab]=useState('inventory');
 const [productCode,setProductCode]=useState(''),[category,setCategory]=useState(''),[categoryFilter,setCategoryFilter]=useState('all'),[recountScope,setRecountScope]=useState('all'),[recountTarget,setRecountTarget]=useState('');
 const [purchase,setPurchase]=useState(''),[selling,setSelling]=useState(''),[scanError,setScanError]=useState(''),[groups,setGroups]=useState(null),[importMode,setImportMode]=useState('current'),[shareLink,setShareLink]=useState(''),[pastedLink,setPastedLink]=useState('');
 const scanRef=useRef(null),videoRef=useRef(null),timer=useRef(null),fileRef=useRef(null),importRequest=useRef(0);
 const enabledFormats=normalizeFormats(data.barcodeFormats);
 const manualFormat=enabledFormats.includes(data.scanFormat)?data.scanFormat:'auto';
 const s=data.stores.find(x=>x.id===data.active)||data.stores[0];
 const rows=Object.entries(s.counts).map(([barcode,item])=>({barcode,...item,name:data.products[barcode]?.name||barcode,productCode:data.products[barcode]?.productCode||'',category:data.products[barcode]?.category||'',format:data.products[barcode]?.format||identifyBarcode(barcode,ALL_FORMATS).format}));
 const categories=[...new Set(Object.values(data.products).map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const storeCategories=[...new Set(rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b));
 const activeRecount=s.recount,summary=recountSummary(s);
 const scopeText=activeRecount?(activeRecount.scope==='all'?'All products':activeRecount.scope==='category'?'Category: '+(activeRecount.target||'Uncategorized'):'Product: '+(data.products[activeRecount.target]?.name||activeRecount.target)):'';
 const shown=rows.filter(r=>(categoryFilter==='all'||categoryFilter==='category:'+r.category)&&(r.name+' '+r.barcode+' '+r.productCode+' '+r.category).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='quantity'?b.quantity-a.quantity:b.updated-a.updated);
 const total=rows.reduce((n,r)=>n+r.quantity,0);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(data));setSaveError(false)}catch{setSaveError(true)}},[data]);
 useEffect(()=>{if(!modal&&tab==='inventory')scanRef.current?.focus()},[modal,data.active,tab]);
 useEffect(()=>{if(!modal)return;const h=e=>{if(e.key==='Escape')setModal(null)};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[modal]);
 function flash(message){setNotice(message);clearTimeout(timer.current);timer.current=setTimeout(()=>setNotice(null),4000)}
 function switchStore(id){setCategoryFilter('all');setScanError('');setData(d=>({...d,active:id}));setQuery('');setCode('');setMobile(false);setNotice(null);setTab('inventory')}
 function change(barcode,amount,productName,absolute=false,prices={},format,metadata){
  if(!recountAllows(s,data.products,barcode,metadata?.category)){setScanError('This product is outside the active recount scope.');return}
  const at=Date.now();
  setData(d=>({...d,products:productName||format||metadata?{...d.products,[barcode]:{...(own(d.products,barcode)?d.products[barcode]:{}),...(productName?{name:productName}:{}),...(format?{format}:{}),...(metadata||{})}}:d.products,stores:d.stores.map(st=>{
   if(st.id!==s.id)return st;
   const before=own(st.counts,barcode)?st.counts[barcode].quantity:0;
   const after=Math.max(0,absolute?amount:before+amount);
   return {...st,...(st.recount?{recount:recountRecord(st,barcode)}:{}),counts:{...st.counts,[barcode]:{...(own(st.counts,barcode)?st.counts[barcode]:{}),quantity:after,updated:at,...prices}},log:[{barcode,delta:after-before,quantity:after,at},...st.log].slice(0,100)}
  })}));
 }
 function toggleFormat(id){
  setScanError('');setData(d=>{const current=normalizeFormats(d.barcodeFormats);const next=current.includes(id)?current.filter(x=>x!==id):[...current,id];if(!next.length)return d;return {...d,barcodeFormats:next,scanFormat:next.includes(d.scanFormat)?d.scanFormat:'auto'}})
 }
 function scan(raw,detectedFormat){
  const b=raw.trim(); if(!b)return;
  const storedFormat=own(data.products,b)?data.products[b].format:undefined;
  const explicit=detectedFormat||(manualFormat!=='auto'?manualFormat:storedFormat||'auto');
  const identified=identifyBarcode(b,enabledFormats,explicit);
  const invalid=identified.error;
  if(invalid){setScanError(invalid);setCode(b);setModal(null);scanRef.current?.focus();scanRef.current?.select();return}
  if(own(data.products,b)&&!recountAllows(s,data.products,b)){setScanError('This product is outside the active recount scope.');setCode(b);setModal(null);return}
  if(!own(data.products,b)&&activeRecount?.scope==='product'){setScanError('Only the selected product can be counted during this recount.');setCode(b);setModal(null);return}
  setCode('');setError('');setScanError('');
  if(own(data.products,b)){change(b,1,undefined,false,{},identified.format);flash(data.products[b].name+' · +1 counted');setModal(null);scanRef.current?.focus()}
  else{open({type:'newProduct',barcode:b,format:identified.format})}
 }
 function open(m,n='',q='1'){setName(n);setProductCode(data.products[m.barcode]?.productCode||'');setCategory(data.products[m.barcode]?.category||(m.type==='newProduct'&&activeRecount?.scope==='category'?activeRecount.target:''));setQuantity(String(q));setPurchase(csvPrice(s.counts[m.barcode]?.purchase));setSelling(csvPrice(s.counts[m.barcode]?.selling));setError('');setModal(m)}
 function beginRecount(){
  setError('');setRecountScope('all');setRecountTarget('');setModal({type:'startRecount'});
 }
 function confirmRecount(){
  try{
   const next=startRecount(s,data.products,recountScope,recountTarget);
   setData(d=>({...d,stores:d.stores.map(st=>st.id===s.id?next:st)}));
   setCategoryFilter('all');setQuery('');setCode('');setScanError('');setTab('inventory');setModal(null);flash('Recount started');
  }catch(e){setError(e.message)}
 }
 function resolveRecount(cancel){
  setData(d=>({...d,stores:d.stores.map(st=>st.id===s.id?endRecount(st,cancel):st)}));
  setCategoryFilter('all');setScanError('');setModal(null);flash(cancel?'Original quantities restored':'Recount completed');
 }
 function showShare(){
  setError('');
  const invalid=rows.find(r=>barcodeError(r.barcode,ALL_FORMATS,r.format||'auto'));
  if(invalid){setScanError('Cannot share: '+invalid.barcode+' is not a valid supported barcode. Remove or correct it first.');return}
  const link=new URL(location.href);link.search='';link.hash='store='+encodeStore(s,data.products);
  setShareLink(link.href);setModal({type:'share'});
 }
 async function copyShare(){try{await navigator.clipboard.writeText(shareLink);flash('Share link copied')}catch{setError('Clipboard unavailable. Select and copy the link manually.')}}
 function readSharedLink(value){
  const token=value.trim().match(/(?:^|#)store=([A-Za-z0-9_-]+)$/)?.[1];
  if(!token)throw new Error('Invalid StockCount share link.');
  return decodeStore(token,enabledFormats)
 }
 function stageShared(value,fromURL=false){
  try{const group=readSharedLink(value);setGroups([group]);setImportMode('new');setError('');setModal({type:'sharedImport'})}
  catch(e){setError('Could not read shared store: '+e.message);setGroups(null);setModal({type:'pasteLink'})}
  if(fromURL)history.replaceState(null,'',location.pathname+location.search)
 }
 useEffect(()=>{if(location.hash.startsWith('#store='))stageShared(location.href,true);const h=()=>{if(location.hash.startsWith('#store='))stageShared(location.href,true)};window.addEventListener('hashchange',h);return()=>window.removeEventListener('hashchange',h)},[data.barcodeFormats]);
 function openImport(){setGroups(null);setImportMode(activeRecount?'new':'current');setError('');setModal({type:'csvImport'});importRequest.current++}
 async function readCSVFile(file){
  if(!file)return;const request=++importRequest.current;setGroups(null);setError('');setImportMode(activeRecount?'new':'current');
  if(file.size>5_000_000){setError('CSV file is too large (maximum 5 MB).');return}
  try{const result=parseCSV(await file.text(),enabledFormats);if(request!==importRequest.current)return;setGroups(result);if(result.length>1)setImportMode('new')}
  catch(e){if(request===importRequest.current)setError(e.message)}
 }
 function confirmImport(){
  if(!groups)return;
  if(activeRecount&&importMode==='current'){setError('Finish or cancel the recount before importing into this store.');return}
  setCategoryFilter('all');setData(d=>importGroups(d,groups,{current:importMode==='current'}));setQuery('');setCode('');setScanError('');setTab('inventory');setModal(null);flash('Imported '+groups.reduce((n,g)=>n+g.items.length,0)+' products');
 }
 function submit(e){
  e.preventDefault();const n=name.trim(),q=Number(quantity);const type=modal.type;
  if(['store','renameStore','newProduct','editProduct'].includes(type)&&!n){setError('Enter a name to continue.');return}
  if(['newProduct','editProduct'].includes(type)&&(!Number.isSafeInteger(q)||q<0||quantity.trim()==='')){setError('Enter a valid whole number.');return}
  if(type==='store'){if(data.stores.some(st=>st.name.toLowerCase()===n.toLowerCase())){setError('A store with this name already exists.');return}const id=crypto.randomUUID();setData(d=>({...d,active:id,stores:[...d.stores,{id,name:n,counts:{},log:[]}]}));setQuery('');setCode('');setTab('inventory');flash('Store created')}
  if(type==='renameStore'){if(data.stores.some(st=>st.id!==s.id&&st.name.toLowerCase()===n.toLowerCase())){setError('A store with this name already exists.');return}setData(d=>({...d,stores:d.stores.map(st=>st.id===s.id?{...st,name:n}:st)}));flash('Store renamed')}
  if(['newProduct','editProduct'].includes(type)){
   let prices,metadata;try{prices={purchase:parsePrice(purchase),selling:parsePrice(selling)};metadata={productCode:optionalText(productCode),category:optionalText(category)}}catch(e){setError(e.message);return}
   if(!recountAllows(s,data.products,modal.barcode,metadata.category)){setError('This product is outside the active recount scope.');return}
   change(modal.barcode,q,n,true,prices,modal.format,metadata);flash(type==='newProduct'?n+' added · '+q+' counted':'Product updated')
  }
  if(type==='remove'){setData(d=>({...d,stores:d.stores.map(st=>{if(st.id!==s.id)return st;const counts={...st.counts};delete counts[modal.barcode];return {...st,counts}})}));flash('Product removed from this store')}
  if(type==='deleteStore'){setData(d=>{const stores=d.stores.filter(st=>st.id!==s.id);return {...d,stores,active:stores[0].id}});setQuery('');flash('Store deleted')}
  setModal(null);
 }
 function exportCSV(all=false){
  const lines=[['Store','Barcode','Barcode type','Product name','Product code','Category','Quantity','Purchase price','Selling price','Last updated']];
  for(const st of all?data.stores:[s]) for(const [b,r] of Object.entries(st.counts))lines.push([st.name,b,formatLabel(data.products[b]?.format||identifyBarcode(b,ALL_FORMATS).format||''),data.products[b]?.name||b,data.products[b]?.productCode||'',data.products[b]?.category||'',r.quantity,csvPrice(r.purchase),csvPrice(r.selling),new Date(r.updated).toISOString()]);
  const blob=new Blob(['\ufeff'+lines.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(all?'all-stores':s.name.replace(/[^\w-]+/g,'-'))+'-inventory.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);flash('CSV exported');
 }
 useEffect(()=>{
  if(modal?.type!=='camera')return;let stopped=false,controls;const hints=new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS,BARCODE_TYPES.filter(f=>enabledFormats.includes(f.id)).map(f=>BarcodeFormat[f.zxing]));
  const reader=new BrowserMultiFormatReader(hints);
  if(!navigator.mediaDevices?.getUserMedia){setError('Camera access is not available in this browser. Use manual entry instead.');return}
  reader.decodeFromVideoDevice(undefined,videoRef.current,(result,err,ctrl)=>{if(result&&!stopped){stopped=true;ctrl.stop();const key=BarcodeFormat[result.getBarcodeFormat()];const format=BARCODE_TYPES.find(f=>f.zxing===key)?.id;scan(result.getText(),format||'unsupported')}}).then(c=>{controls=c;if(stopped)c.stop()}).catch(()=>{if(!stopped)setError('Unable to access the camera. Check permissions or use manual entry.')});
  return()=>{stopped=true;controls?.stop();const el=videoRef.current;el?.srcObject?.getTracks().forEach(t=>t.stop())};
 },[modal?.type]);
 return <div className="shell">
  {mobile&&<div className="shade" onClick={()=>setMobile(false)}/>}
  <aside className={mobile?'sidebar open':'sidebar'}>
   <div className="brand"><div className="brand-icon"><Barcode size={25}/></div><div>Stock<span>Count</span><small>Inventory management</small></div></div>
   <div className="side-label">YOUR STORES <button className="plain side-add" title="Add store" onClick={()=>open({type:'store'})}><Plus size={18}/></button></div>
   <div className="store-list">{data.stores.map(st=><button key={st.id} className={'store '+(st.id===s.id?'active':'')} onClick={()=>switchStore(st.id)}><Store size={19}/><span>{st.name}</span>{st.id===s.id&&<span className="active-dot"/>}</button>)}</div>
   <button className="add-store" onClick={()=>open({type:'store'})}><Plus size={18}/> Add store</button>
   <div className="side-label second-label">WORKSPACE</div>
   <button className={'store nav '+(tab==='inventory'?'selected':'')} onClick={()=>{setTab('inventory');setMobile(false)}}><Package size={18}/><span>Inventory</span></button>
   <button className={'store nav '+(tab==='history'?'selected':'')} onClick={()=>{setTab('history');setMobile(false)}}><History size={18}/><span>Recent activity</span></button>
   <div className="side-bottom"><button className="store nav" onClick={()=>{open({type:'barcodeSettings'});setMobile(false)}}><Settings2 size={18}/><span>Barcode settings</span></button><button className="store nav" onClick={()=>{setPastedLink('');open({type:'pasteLink'});setMobile(false)}}><Link2 size={18}/><span>Import share link</span></button><button className="store nav" onClick={()=>exportCSV(true)}><Download size={18}/><span>Export all stores</span></button><div className="local"><HardDrive size={19}/><div><strong>Local storage</strong><small>Data stays on this device</small></div></div></div>
  </aside>
  <main>
   <header className="top"><div className="crumb"><button className="plain mobile-toggle" aria-label="Open menu" onClick={()=>setMobile(true)}><Menu/></button><Store size={17}/><span>Stores</span><span className="slash">/</span><strong>{s.name}</strong></div><div className={'save-status '+(saveError?'bad':'')}>{saveError?<AlertCircle size={16}/>:<CheckCircle2 size={16}/>} {saveError?'Storage failed':'Saved on device'}</div></header>
   <div className="content">
    <div className="heading"><div><div className="eyebrow"><Store size={15}/> STORE INVENTORY</div><h1>{s.name}</h1><p>Scan products and keep track of your inventory.</p></div><div className="heading-actions"><button className="btn quiet" aria-label="Rename store" title="Rename store" onClick={()=>open({type:'renameStore'},s.name)}><Pencil size={17}/></button>{data.stores.length>1&&!activeRecount&&<button className="btn quiet" aria-label="Delete store" title="Delete store" onClick={()=>open({type:'deleteStore'})}><Trash2 size={17}/></button>}{!activeRecount&&<button className="btn outline" onClick={beginRecount}><RotateCcw size={17}/> Recount</button>}<button className="btn outline" onClick={showShare}><Share2 size={17}/> Share store</button><button className="btn outline" onClick={openImport}><Upload size={17}/> Import CSV</button><button className="btn outline" onClick={()=>exportCSV()}><Download size={18}/> Export CSV</button></div></div>
    <div className="stats"><div className="stat"><div className="stat-icon mint"><Package size={21}/></div><div><span>Unique products</span><strong>{fmt(rows.length)}</strong></div></div><div className="stat"><div className="stat-icon blue"><Box size={21}/></div><div><span>Total items counted</span><strong>{fmt(total)}</strong></div></div><div className="stat"><div className="stat-icon amber"><Store size={21}/></div><div><span>Stores</span><strong>{fmt(data.stores.length)}</strong></div></div></div>
    {activeRecount&&<section className="recount-banner"><div className="recount-heading"><div className="scan-icon"><RotateCcw size={22}/></div><div><h2>Recount in progress</h2><p>{scopeText} · {summary.counted} of {summary.products} products with counted stock</p></div></div><div className="recount-metrics"><span>Previous <strong>{fmt(summary.previous)}</strong></span><span>Counted <strong>{fmt(summary.current)}</strong></span><span>Difference <strong>{summary.current-summary.previous>0?'+':''}{fmt(summary.current-summary.previous)}</strong></span></div><div className="recount-buttons"><button className="btn outline" onClick={()=>open({type:'cancelRecount'})}>Cancel recount</button><button className="btn primary" onClick={()=>open({type:'finishRecount'})}><Check size={17}/> Finish recount</button></div></section>}
    {tab==='inventory'?<>
     <section className="scan-panel"><div className="scan-title"><div className="scan-icon"><ScanLine size={25}/></div><div><h2>Count a product</h2><p>Use a barcode scanner or enter a code manually.</p></div></div><form className="scan-form" onSubmit={e=>{e.preventDefault();scan(code)}}><div className="input-wrap"><Barcode size={25}/><input ref={scanRef} value={code} onChange={e=>{setCode(e.target.value);setScanError('')}} placeholder="Scan or enter barcode" aria-label="Barcode" inputMode={manualFormat==='CODE_128'||(manualFormat==='auto'&&enabledFormats.includes('CODE_128'))?'text':'numeric'} autoComplete="off" aria-invalid={!!scanError}/><kbd>Enter</kbd></div><button className="btn primary" type="submit"><Plus size={21}/> Count item</button><button className="btn camera" type="button" onClick={()=>open({type:'camera'})}><Camera size={20}/> Camera</button></form>{scanError&&<div className="scan-error" role="alert"><AlertCircle size={17}/>{scanError}</div>}<div className="scan-format-row"><label htmlFor="scan-format"><Barcode size={16}/> Barcode type</label><select id="scan-format" value={manualFormat} onChange={e=>{setScanError('');setData(d=>({...d,scanFormat:e.target.value}));scanRef.current?.focus()}}><option value="auto">Auto detect</option>{enabledFormats.map(id=><option key={id} value={id}>{formatLabel(id)}</option>)}</select><button className="plain format-settings" onClick={()=>open({type:'barcodeSettings'})}><Settings2 size={16}/> Settings</button></div><div className="scan-help"><Keyboard size={16}/> <span>Each scan adds 1 item. Enabled: {enabledFormats.map(formatLabel).join(', ')}.</span></div></section>
     <section className="inventory"><div className="section-head"><div><h2>Products <span className="pill">{rows.length}</span></h2><p>Products counted in this store.</p></div><button className="btn outline" onClick={()=>{scanRef.current?.focus();window.scrollTo({top:0,behavior:'smooth'})}}><Plus size={18}/> Add product</button></div><div className="table-tools"><div className="search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, barcode or product code" aria-label="Search products"/></div><div className="sort"><Tag size={16}/><select aria-label="Filter by category" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{storeCategories.map(c=><option key={c} value={'category:'+c}>{c||'Uncategorized'}</option>)}</select><ChevronDown size={14}/></div><div className="sort"><ArrowUpDown size={16}/><select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Recently counted</option><option value="name">Product name</option><option value="quantity">Quantity</option></select><ChevronDown size={14}/></div></div>
     <div className="table-scroll"><table><thead><tr><th>Product name</th><th>Barcode</th><th>Product code</th><th>Category</th><th>Quantity</th>{activeRecount&&<th>Previous count</th>}<th>Purchase price</th><th>Selling price</th><th>Last updated</th><th><span className="sr">Actions</span></th></tr></thead><tbody>{shown.map(r=><tr key={r.barcode} className={activeRecount&&!recountAllows(s,data.products,r.barcode)?'outside-recount':''}><td><div className="product"><div className="product-icon"><Package size={18}/></div><strong>{r.name}</strong></div></td><td className="mono">{r.barcode}{r.format&&<small className="barcode-kind">{formatLabel(r.format)}</small>}</td><td className="mono">{r.productCode||'—'}</td><td>{r.category?<span className="category-tag">{r.category}</span>:<span className="muted">—</span>}</td><td><div className="stepper"><button aria-label={'Decrease '+r.name} disabled={!r.quantity||!recountAllows(s,data.products,r.barcode)} onClick={()=>change(r.barcode,-1)}><Minus size={16}/></button><span>{fmt(r.quantity)}</span><button aria-label={'Increase '+r.name} disabled={!recountAllows(s,data.products,r.barcode)} onClick={()=>change(r.barcode,1)}><Plus size={16}/></button></div></td>{activeRecount&&<td className="muted">{activeRecount.barcodes.includes(r.barcode)?fmt(activeRecount.beforeCounts[r.barcode]?.quantity||0):'—'}</td>}<td className="price">{money(r.purchase)}</td><td className="price">{money(r.selling)}</td><td className="muted">{time(r.updated)}</td><td><div className="row-actions"><button className="plain" title="Edit product" aria-label={'Edit '+r.name} disabled={!recountAllows(s,data.products,r.barcode)} onClick={()=>open({type:'editProduct',barcode:r.barcode},r.name,r.quantity)}><Pencil size={17}/></button><button className="plain danger" title="Remove from store" aria-label={'Remove '+r.name} disabled={!!activeRecount} onClick={()=>open({type:'remove',barcode:r.barcode})}><Trash2 size={17}/></button></div></td></tr>)}</tbody></table></div>
     {!shown.length&&<div className="empty"><div className="empty-icon"><Package size={30}/></div><h3>{query||categoryFilter!=='all'?'No matching products':'No products counted yet'}</h3><p>{query||categoryFilter!=='all'?'Try a different search or category.':'Scan your first barcode to start building your inventory.'}</p>{!query&&<button className="btn outline" onClick={()=>scanRef.current?.focus()}><ScanLine size={18}/> Scan first product</button>}</div>}<div className="table-footer">{shown.length} of {rows.length} products <span>{fmt(total)} total items</span></div></section>
    </>:<section className="inventory"><div className="section-head"><div><h2>Recent activity</h2><p>Latest count changes in {s.name}.</p></div></div>{s.log.length?<div className="activity-list">{s.log.map((a,i)=><div className="activity" key={i}><div className="product-icon"><History size={18}/></div><div><strong>{data.products[a.barcode]?.name||a.barcode}</strong><small>{a.barcode} · {time(a.at)}</small></div><span className={a.delta>=0?'positive':'negative'}>{a.delta>=0?'+':''}{a.delta}</span><span>{a.quantity} total</span></div>)}</div>:<div className="empty"><div className="empty-icon"><History size={30}/></div><h3>No activity yet</h3><p>Count a product to see your activity here.</p></div>}</section>}
   </div>
  </main>
  {notice&&<div className="toast" role="status"><CheckCircle2 size={22}/>{notice}<button className="plain" aria-label="Dismiss" onClick={()=>setNotice(null)}><X size={18}/></button></div>}
  {modal&&<div className="overlay" onClick={()=>setModal(null)}><div className="dialog" role="dialog" aria-modal="true" aria-label={modal.type} onClick={e=>e.stopPropagation()}><button className="plain close" aria-label="Close dialog" onClick={()=>setModal(null)}><X size={22}/></button><div className="dialog-icon">{modal.type==='camera'?<Camera/>:modal.type.toLowerCase().includes('store')?<Store/>:modal.type==='remove'?<Trash2/>:<Package/>}</div><h2>{{store:'Add a store',renameStore:'Rename store',newProduct:'New product',editProduct:'Edit product',remove:'Remove product?',deleteStore:'Delete store?',camera:'Scan with camera',share:'Share store',pasteLink:'Import share link',csvImport:'Import CSV',sharedImport:'Import shared store',barcodeSettings:'Barcode settings',startRecount:'Start recount',finishRecount:'Finish recount?',cancelRecount:'Cancel recount?'}[modal.type]}</h2>
  {modal.type==='startRecount'?<>
    <p>Choose which products to count again. Their quantities will start at zero; all product details and prices are retained.</p>
    <label>Recount scope<select value={recountScope} onChange={e=>{setRecountScope(e.target.value);setRecountTarget(e.target.value==='category'?(storeCategories[0]||''):'');setError('')}}><option value="all">All products</option><option value="category">One product category</option><option value="product">One product</option></select></label>
    {recountScope==='category'&&<label>Category<select value={recountTarget==='__unset__'?'':recountTarget} onChange={e=>setRecountTarget(e.target.value)}>{storeCategories.map(c=><option key={c} value={c}>{c||'Uncategorized'}</option>)}</select></label>}
    {recountScope==='product'&&<label>Product<select value={recountTarget} onChange={e=>setRecountTarget(e.target.value)}><option value="">Select product</option>{[...rows].sort((a,b)=>a.name.localeCompare(b.name)).map(r=><option key={r.barcode} value={r.barcode}>{r.name} · {r.productCode||r.barcode}</option>)}</select></label>}
    <p className="subtle">{recountTargets(s,data.products,recountScope,recountTarget).length} existing products in scope. You can cancel to restore the previous quantities.</p>
    {error&&<p className="error">{error}</p>}
    <div className="dialog-actions"><button className="btn outline" onClick={()=>setModal(null)}>Cancel</button><button className="btn primary" onClick={confirmRecount}><RotateCcw size={17}/> Start recount</button></div>
  </>:['finishRecount','cancelRecount'].includes(modal.type)?<>
    <p>{modal.type==='finishRecount'?'Keep the newly counted quantities? Items not scanned in the selected scope will remain at zero.':'Restore all original counts and prices for this store? Changes to shared product names, codes and categories are retained.'}</p>
    <div className="dialog-actions"><button className="btn outline" onClick={()=>setModal(null)}>Go back</button><button className={'btn '+(modal.type==='cancelRecount'?'destructive':'primary')} onClick={()=>resolveRecount(modal.type==='cancelRecount')}>{modal.type==='cancelRecount'?'Restore previous counts':'Finish recount'}</button></div>
  </>:modal.type==='barcodeSettings'?<>
    <p>Select the barcode formats StockCount should accept. Your selection applies to all stores and is saved on this device.</p>
    <div className="format-options">{BARCODE_TYPES.map(f=><label className={'format-option '+(enabledFormats.includes(f.id)?'enabled':'')} key={f.id}><input type="checkbox" checked={enabledFormats.includes(f.id)} disabled={enabledFormats.length===1&&enabledFormats.includes(f.id)} onChange={()=>toggleFormat(f.id)}/><div><strong>{f.label}</strong><small>{f.hint}</small></div></label>)}</div>
    <p className="subtle">Keep at least one format enabled. With text-only scanners or CSV files, select the exact format if Auto is ambiguous.</p>
    <div className="dialog-actions"><button className="btn outline" onClick={()=>{setData(d=>({...d,barcodeFormats:['EAN_13'],scanFormat:'auto'}));setScanError('')}}>Reset defaults</button><button className="btn primary" onClick={()=>setModal(null)}><Check size={17}/> Done</button></div>
  </>:modal.type==='share'?<>
    <p>Share a snapshot of {s.name} with its product names, codes, categories, counts and prices. Anyone with this link can decode its data; it is not encrypted.</p>
    <label>Share link<textarea readOnly rows={4} value={shareLink} onFocus={e=>e.target.select()}/></label>
    {shareLink.length>8000&&<p className="subtle">This link is long and some apps may truncate it. Use CSV export for large inventories.</p>}
    <p className="subtle">The recipient needs access to StockCount. They can also paste this link into Import share link on their own copy of the app.</p>
    {error&&<p className="error">{error}</p>}
    <div className="dialog-actions"><button className="btn outline" onClick={()=>setModal(null)}>Close</button><button className="btn primary" onClick={copyShare}><Copy size={17}/> Copy link</button></div>
  </>:modal.type==='pasteLink'?<form onSubmit={e=>{e.preventDefault();stageShared(pastedLink)}}>
    <p>Paste a StockCount share link to import a separate copy of a store.</p>
    <label>Share link<textarea autoFocus required rows={4} value={pastedLink} onChange={e=>setPastedLink(e.target.value)}/></label>
    {error&&<p className="error">{error}</p>}
    <div className="dialog-actions"><button className="btn outline" type="button" onClick={()=>setModal(null)}>Cancel</button><button className="btn primary" type="submit">Continue</button></div>
  </form>:['csvImport','sharedImport'].includes(modal.type)?<>
    {modal.type==='csvImport'&&<><p>Choose an exported inventory CSV or a CSV with Barcode, Product name and Quantity columns. Prices, Store, Barcode type, Product code and Category are optional. Barcode types must be enabled in Barcode settings.</p><label>CSV file<input ref={fileRef} type="file" accept=".csv,text/csv,.tsv" onChange={e=>readCSVFile(e.target.files?.[0])}/></label></>}
    {groups&&<><div className="import-summary"><strong>{groups.reduce((n,g)=>n+g.items.length,0)} products · {groups.length} {groups.length===1?'store':'stores'}</strong>{groups.map((g,i)=><div key={i}><Store size={16}/>{g.name||'Unnamed store'} <span>{g.items.length} products</span></div>)}</div>
    {modal.type==='csvImport'&&groups.length===1&&<label>Import destination<select value={importMode} onChange={e=>setImportMode(e.target.value)}><option value="current" disabled={!!activeRecount}>Current store: {s.name}{activeRecount?' (recount in progress)':''}</option><option value="new">Create new store</option></select></label>}
    <p className="subtle">{importMode==='current'?'Matching barcodes will have their quantities and supplied prices replaced. Other products will remain.':'A separate store copy will be created for each store in the file.'} Existing catalog names, codes and categories are retained; missing codes and categories are filled from the import.</p></>}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="dialog-actions"><button className="btn outline" onClick={()=>{importRequest.current++;setModal(null)}}>Cancel</button><button className="btn primary" disabled={!groups} onClick={confirmImport}><Upload size={17}/> Import</button></div>
  </>:modal.type==='camera'?<><p>Hold a barcode in front of your camera.</p><div className="video-wrap"><video ref={videoRef} autoPlay muted playsInline/></div>{error&&<p className="error">{error}</p>}<button className="btn outline full" onClick={()=>setModal(null)}>Use manual entry</button></>:<form onSubmit={submit}>
  {modal.type==='newProduct'&&<p>This barcode is not in your product catalog yet. Add a name to count it.</p>}
  {['newProduct','editProduct'].includes(modal.type)&&<label>Barcode<input className="readonly" value={modal.barcode} readOnly/>{modal.format&&<span className="optional">{formatLabel(modal.format)}</span>}</label>}
  {['store','renameStore','newProduct','editProduct'].includes(modal.type)&&<label>{modal.type.toLowerCase().includes('store')?'Store name':'Product name'}<input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={modal.type.toLowerCase().includes('store')?'e.g. Warehouse':'e.g. Coffee beans'} required/></label>}
  {['newProduct','editProduct'].includes(modal.type)&&<><label>Product code <span className="optional">Optional</span><input value={productCode} onChange={e=>setProductCode(e.target.value)} maxLength={200} placeholder="SIWE-012-74-3941" autoComplete="off"/></label><label>Category <span className="optional">Optional · Select or type a new category</span><input list="category-suggestions" value={category} onChange={e=>setCategory(e.target.value)} maxLength={200} placeholder="e.g. Accessories"/><datalist id="category-suggestions">{categories.map(c=><option key={c} value={c}/>)}</datalist></label></>}
  {['newProduct','editProduct'].includes(modal.type)&&<label>Quantity<input type="number" min="0" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)} required/></label>}
  {['newProduct','editProduct'].includes(modal.type)&&<div className="price-fields"><label>Purchase price (€) <span className="optional">Optional</span><input inputMode="decimal" value={purchase} onChange={e=>setPurchase(e.target.value)} placeholder="0.00"/></label><label>Selling price (€) <span className="optional">Optional</span><input inputMode="decimal" value={selling} onChange={e=>setSelling(e.target.value)} placeholder="0.00"/></label></div>}
  {modal.type==='editProduct'&&<p className="subtle">The product name, product code and category are shared across stores. Quantity and prices apply only to {s.name}.</p>}
  {modal.type==='remove'&&<p>Remove {data.products[modal.barcode]?.name||modal.barcode} and its count from {s.name}? Other stores are unaffected.</p>}
  {modal.type==='deleteStore'&&<p>Delete {s.name} and all its counts and activity? This cannot be undone.</p>}
  {error&&<p className="error">{error}</p>}<div className="dialog-actions"><button className="btn outline" type="button" onClick={()=>setModal(null)}>Cancel</button><button className={'btn '+(['remove','deleteStore'].includes(modal.type)?'destructive':'primary')} type="submit">{{store:'Create store',renameStore:'Save name',newProduct:'Add & count',editProduct:'Save changes',remove:'Remove product',deleteStore:'Delete store'}[modal.type]}</button></div></form>}
  </div></div>}
 </div>
}
createRoot(document.getElementById('root')).render(<App/>);
