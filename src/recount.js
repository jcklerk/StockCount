const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function recountTargets(store,products,scope,target){
 const codes=Object.keys(store.counts);
 if(scope==='all')return codes;
 if(scope==='category')return codes.filter(b=>(products[b]?.category||'')===target);
 if(scope==='product')return codes.filter(b=>b===target);
 return [];
}
export function startRecount(store,products,scope,target,now=Date.now()){
 if(store.recount)throw new Error('A recount is already in progress.');
 if(!['all','category','product'].includes(scope))throw new Error('Invalid recount scope.');
 const barcodes=recountTargets(store,products,scope,target);
 if(!barcodes.length&&scope!=='all')throw new Error('No matching products to recount.');
 const counts={...store.counts};
 for(const b of barcodes)counts[b]={...counts[b],quantity:0,updated:now};
 return {...store,counts,recount:{scope,target,barcodes,beforeCounts:store.counts,beforeLog:store.log,started:now}};
}
export function recountAllows(store,products,barcode,category){
 const r=store.recount;
 if(!r)return true;
 if(r.scope==='all'||r.barcodes.includes(barcode))return true;
 if(r.scope==='category'&&!own(r.beforeCounts,barcode))return (category??products[barcode]?.category??'')===r.target;
 return false;
}
export function recountRecord(store,barcode){
 if(!store.recount||store.recount.barcodes.includes(barcode))return store.recount;
 return {...store.recount,barcodes:[...store.recount.barcodes,barcode]};
}
export function endRecount(store,cancel=false){
 if(!store.recount)return store;
 const {recount,...rest}=store;
 return cancel?{...rest,counts:recount.beforeCounts,log:recount.beforeLog}:rest;
}
export function recountSummary(store){
 const r=store.recount;
 if(!r)return null;
 return r.barcodes.reduce((a,b)=>{
 const previous=r.beforeCounts[b]?.quantity||0,current=store.counts[b]?.quantity||0;
 return {previous:a.previous+previous,current:a.current+current,products:a.products+1,counted:a.counted+(current>0?1:0)};
 },{previous:0,current:0,products:0,counted:0});
}
