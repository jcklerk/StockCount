export const BARCODE_TYPES=[
 {id:'EAN_13',label:'EAN-13',hint:'13 digits · European retail',length:13,zxing:'EAN_13'},
 {id:'EAN_8',label:'EAN-8',hint:'8 digits · Small products',length:8,zxing:'EAN_8'},
 {id:'UPC_A',label:'UPC-A',hint:'12 digits · North American retail',length:12,zxing:'UPC_A'},
 {id:'UPC_E',label:'UPC-E',hint:'8 digits · Compact UPC',length:8,zxing:'UPC_E'},
 {id:'ITF_14',label:'ITF-14',hint:'14 digits · Shipping cartons',length:14,zxing:'ITF'},
 {id:'CODE_128',label:'Code 128',hint:'Variable length · Inventory labels',zxing:'CODE_128'}
];
export const ALL_FORMATS=BARCODE_TYPES.map(f=>f.id);
export const DEFAULT_FORMATS=['EAN_13'];
export function normalizeFormats(formats){
 const valid=Array.isArray(formats)?ALL_FORMATS.filter(x=>formats.includes(x)):[];
 return valid.length?valid:[...DEFAULT_FORMATS];
}
export function formatLabel(id){return BARCODE_TYPES.find(f=>f.id===id)?.label||id}
export function normalizeFormat(value){
 const v=String(value||'').trim().toUpperCase().replace(/[-_ ]/g,'');
 return ALL_FORMATS.find(f=>f.replaceAll('_','')===v);
}
function gtinChecksum(value){
 const sum=[...value.slice(0,-1)].reverse().reduce((s,n,i)=>s+Number(n)*(i%2===0?3:1),0);
 return (10-sum%10)%10===Number(value.at(-1));
}
function expandUPCE(value){
 const [ns,a,b,c,d,e,f,check]=value;
 if('012'.includes(f))return ns+a+b+f+'0000'+c+d+e+check;
 if(f==='3')return ns+a+b+c+'00000'+d+e+check;
 if(f==='4')return ns+a+b+c+d+'00000'+e+check;
 return ns+a+b+c+d+e+'0000'+f+check;
}
function validateType(value,id){
 const f=BARCODE_TYPES.find(t=>t.id===id);
 if(!f)return 'Unknown barcode type.';
 if(id==='CODE_128')return /^[\x20-\x7e]{1,256}$/.test(value)?'':'Code 128 must contain 1–256 printable ASCII characters.';
 if(value.length!==f.length||!/^\d+$/.test(value))return f.label+' requires exactly '+f.length+' digits.';
 if(id==='UPC_E'&&!/^[01]/.test(value))return 'UPC-E must start with number system 0 or 1.';
 const valid=gtinChecksum(id==='UPC_E'?expandUPCE(value):value);
 return valid?'':'Invalid '+f.label+' check digit.';
}
// Text-only input cannot determine a physical symbology. Prefer enabled
// retail formats for retail-length numeric strings, without falling back
// to Code 128 on an invalid checksum. Explicit selection resolves ambiguity.
export function identifyBarcode(value,formats=DEFAULT_FORMATS,explicit='auto'){
 const enabled=normalizeFormats(formats);
 if(typeof value!=='string'||!value.trim())return {error:'Enter a barcode.'};
 if(explicit!=='auto'){
  const id=normalizeFormat(explicit);
  if(!id)return {error:'Unknown barcode type: '+explicit};
  if(!enabled.includes(id))return {error:formatLabel(id)+' is disabled. Enable it in Barcode settings.'};
  const error=validateType(value,id);return error?{error}:{format:id};
 }
 const retail=BARCODE_TYPES.filter(f=>f.length&&enabled.includes(f.id));
 if(/^\d+$/.test(value)){
  const matches=retail.filter(f=>f.length===value.length);
  if(matches.length){
   const valid=matches.find(f=>!validateType(value,f.id));
   return valid?{format:valid.id}:{error:matches.map(f=>validateType(value,f.id)).join(' ')};
  }
  if(retail.length&&[8,12,13,14].includes(value.length))return {error:'This barcode length is not enabled. Select the correct format in Barcode settings or explicitly select Code 128.'};
 }
 if(enabled.includes('CODE_128')){
  const error=validateType(value,'CODE_128');return error?{error}:{format:'CODE_128'};
 }
 return {error:'Barcode does not match the enabled formats ('+enabled.map(formatLabel).join(', ')+').'};
}
