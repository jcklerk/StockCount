import {identifyBarcode,ALL_FORMATS,DEFAULT_FORMATS} from './barcodes.js';
export function barcodeError(value,formats=DEFAULT_FORMATS,explicit='auto'){
  return identifyBarcode(value,formats,explicit).error||'';
}
export function parsePrice(value) {
  if(value===undefined||value===null||String(value).trim()==='')return null;
  const raw=String(value).trim().replace(',','.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw new Error('Prices must be non-negative with at most two decimal places.');
  const cents=Math.round(Number(raw)*100);
  if(!Number.isSafeInteger(cents))throw new Error('Price is too large.');
  return cents;
}
export function optionalText(value){
 if(value===undefined||value===null)return '';
 if(typeof value!=='string')throw new Error('Product code and category must be text.');
 const clean=value.trim();
 if(clean.length>200||/[\x00-\x1f\x7f]/.test(clean))throw new Error('Product code and category must be at most 200 characters on one line.');
 return clean;
}
export function csvPrice(cents){return cents==null?'':(cents/100).toFixed(2)}
export function encodeStore(store, products){
  const payload={version:1,name:store.name,items:Object.entries(store.counts).map(([barcode,r])=>({barcode,name:products[barcode]?.name||barcode,...(products[barcode]?.format?{format:products[barcode].format}:{}),...(products[barcode]?.productCode?{productCode:products[barcode].productCode}:{}),...(products[barcode]?.category?{category:products[barcode].category}:{}),quantity:r.quantity,purchase:csvPrice(r.purchase),selling:csvPrice(r.selling)}))};
  const bytes=new TextEncoder().encode(JSON.stringify(payload));
  let str='';for(const byte of bytes)str+=String.fromCharCode(byte);
  return btoa(str).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function validateItem(item,formats=DEFAULT_FORMATS){
  if(typeof item.barcode!=='string')throw new Error('Barcode must be text.');
  const barcode=item.barcode.trim(),result=identifyBarcode(barcode,formats,item.format||'auto');
  if(result.error)throw new Error(barcode+': '+result.error);
  if(typeof item.name!=='string'||!item.name.trim())throw new Error(barcode+': Product name is required.');
  if(typeof item.quantity!=='number'&&!/^\d+$/.test(String(item.quantity).trim()))throw new Error(barcode+': Quantity must be a whole number.');
  const quantity=Number(item.quantity);
  if(!Number.isSafeInteger(quantity)||quantity<0)throw new Error(barcode+': Quantity must be a non-negative whole number.');
  return {barcode,name:item.name.trim(),quantity,format:result.format,...(item.productCode!==undefined?{productCode:optionalText(item.productCode)}:{}),...(item.category!==undefined?{category:optionalText(item.category)}:{}),purchase:parsePrice(item.purchase),selling:parsePrice(item.selling)};
}
export function decodeStore(encoded,formats=DEFAULT_FORMATS){
  if(encoded.length>2000000)throw new Error('Shared store is too large.');
  const str=atob(encoded.replaceAll('-','+').replaceAll('_','/'));
  const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(str,c=>c.charCodeAt(0))));
  if(d?.version!==1||typeof d.name!=='string'||!d.name.trim()||!Array.isArray(d.items))throw new Error('Invalid shared store data.');
  const items=d.items.map(item=>validateItem(item,formats)),seen=new Set();
  for(const item of items){if(seen.has(item.barcode))throw new Error('Duplicate barcode in shared store.');seen.add(item.barcode)}
  return {name:d.name.trim(),items};
}
function parseRows(text,sep){
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
    if(c===sep){row.push(cell);cell='';closed=false}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';closed=false}
    else if(closed){if(c!==' '&&c!=='\t')throw new Error('Unexpected text after a quoted CSV field.')}
    else if(c==='"'&&cell==='')quoted=true;
    else if(c==='"')throw new Error('Unexpected quote in CSV field.');
    else cell+=c;
  }
  if(quoted)throw new Error('Unclosed quote in CSV file.');
  if(cell||row.length||closed){row.push(cell);rows.push(row)}
  return rows.filter(r=>r.some(c=>c.trim()!==''));
}
const aliases={productCode:['product code','productcode','sku','item code','article number','artikelnummer','artikelcode','productnummer'],category:['category','product category','categorie','productcategorie','product groep','product group'],format:['barcode type','barcode format','format','type','barcodetype'],store:['store','store name','winkel','winkelnaam'],barcode:['barcode','ean','ean13','ean 13','ean code','gtin','streepjescode'],name:['product name','product','name','productnaam','naam'],quantity:['quantity','count','qty','aantal','voorraad'],purchase:['purchase price','cost price','purchase','inkoopprijs'],selling:['selling price','sale price','retail price','selling','verkoopprijs']};
function header(v){return v.trim().toLowerCase().replace(/[_-]/g,' ').replace(/\s+/g,' ')}
export function parseCSV(raw,formats=DEFAULT_FORMATS){
  const text=raw.replace(/^\ufeff/,'');
  let rows,idx;
  for(const sep of [',',';','\t']){
    try{
      const candidate=parseRows(text,sep);
      const h=candidate[0]?.map(header)||[];
      const map=Object.fromEntries(Object.entries(aliases).map(([k,a])=>[k,h.findIndex(x=>a.includes(x))]));
      if(map.barcode!==-1&&map.name!==-1&&map.quantity!==-1){rows=candidate;idx=map;break}
    }catch{}
  }
  if(!rows)throw new Error('CSV must have Barcode, Product name and Quantity column headers. Optional: Store, Barcode type, Product code, Category, Purchase price, Selling price.');
  if(rows.length<2)throw new Error('The CSV has no product rows.');
  const groups=new Map();
  for(let i=1;i<rows.length;i++){
    const r=rows[i];if(r.length!==rows[0].length)throw new Error('Row '+(i+1)+': Incorrect number of columns.');
    const get=k=>idx[k]===-1?undefined:r[idx[k]];
    try{
      const item=validateItem({barcode:get('barcode'),format:get('format'),name:get('name'),productCode:get('productCode'),category:get('category'),quantity:get('quantity'),purchase:get('purchase'),selling:get('selling')},formats);
      if(idx.purchase===-1)delete item.purchase;
      if(idx.selling===-1)delete item.selling;
      const name=(get('store')||'').trim();
      if(!groups.has(name))groups.set(name,[]);
      const items=groups.get(name);
      if(items.some(x=>x.barcode===item.barcode))throw new Error('Duplicate barcode '+item.barcode+'.');
      items.push(item);
    }catch(e){throw new Error('Row '+(i+1)+': '+e.message)}
  }
  return [...groups].map(([name,items])=>({name,items}));
}
export function importGroups(data,groups,{current=false}={}){
  const products={...data.products},stores=[...data.stores],at=Date.now();
  let active=data.active;
  for(const group of groups){
    let st;
    if(current){st=stores.find(s=>s.id===active);if(st.recount)throw new Error('Finish or cancel the recount before importing into this store.');}
    else{
      const base=group.name||'Imported store';let name=base,n=2;
      while(stores.some(s=>s.name.toLowerCase()===name.toLowerCase()))name=base+' ('+n+++')';
      st={id:crypto.randomUUID(),name,counts:{},log:[]};stores.push(st);active=st.id;
    }
    const counts={...st.counts};
    for(const item of group.items){
      const known=Object.prototype.hasOwnProperty.call(products,item.barcode)?products[item.barcode]:null;
      const product={...(known||{name:item.name,format:item.format})};
      if(!product.productCode&&item.productCode)product.productCode=item.productCode;
      if(!product.category&&item.category)product.category=item.category;
      Object.defineProperty(products,item.barcode,{value:product,writable:true,enumerable:true,configurable:true});
      const old=Object.prototype.hasOwnProperty.call(counts,item.barcode)?counts[item.barcode]:{};
      Object.defineProperty(counts,item.barcode,{value:{...old,quantity:item.quantity,updated:at,...('purchase' in item?{purchase:item.purchase}:{}),...('selling' in item?{selling:item.selling}:{})},writable:true,enumerable:true,configurable:true});
    }
    stores[stores.findIndex(x=>x.id===st.id)]={...st,counts};
  }
  return {...data,products,stores,active};
}
