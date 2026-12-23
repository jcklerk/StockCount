import test from 'node:test';
import assert from 'node:assert/strict';
import {barcodeError,parsePrice,csvPrice,encodeStore,decodeStore,parseCSV,importGroups} from '../src/inventory.js';
const code='8715999123525', second='4006381333931';
test('validates length, digits, checksum and leading zeroes',()=>{
 assert.equal(barcodeError(code),'');
 assert.equal(barcodeError('0000000000000'),'');
 for(const b of ['871599912352','87159991235250','8715999123526','87159991235a5'])assert.ok(barcodeError(b));
});
test('optional prices and cents',()=>{
 assert.equal(parsePrice(''),null);assert.equal(parsePrice('2,50'),250);assert.equal(parsePrice('0'),0);
 assert.equal(csvPrice(250),'2.50');assert.equal(csvPrice(null),'');
 for(const p of ['-2','1.999','abc','Infinity'])assert.throws(()=>parsePrice(p));
});
test('URL-safe base64 store snapshot round-trips unicode, optional and zero prices',()=>{
 const store={name:'Café 東京',counts:{[code]:{quantity:0,purchase:0,selling:259},[second]:{quantity:3}}};
 const encoded=encodeStore(store,{[code]:{name:'Crème 🍫'},[second]:{name:'Product'}});
 assert.match(encoded,/^[A-Za-z0-9_-]+$/);
 assert.deepEqual(decodeStore(encoded),{name:store.name,items:[{barcode:code,name:'Crème 🍫',quantity:0,format:'EAN_13',purchase:0,selling:259},{barcode:second,name:'Product',quantity:3,format:'EAN_13',purchase:null,selling:null}]});
 assert.throws(()=>decodeStore('invalid'));
});
test('CSV quoted fields, multiline, comma decimals, missing and optional prices',()=>{
 const [group]=parseCSV('Store;Barcode;Product name;Quantity;Purchase price;Selling price\r\n"Store";'+code+';"Café; ""test""\nsecond line";2;1,20;');
 assert.equal(group.name,'Store');assert.equal(group.items[0].name,'Café; "test"\nsecond line');assert.equal(group.items[0].purchase,120);assert.equal(group.items[0].selling,null);
 const [legacy]=parseCSV('Barcode,Product name,Quantity\n'+code+',Test,1');
 assert.equal('purchase' in legacy.items[0],false);
 assert.throws(()=>parseCSV('Barcode,Product name,Quantity\n'+code+',Test,-1'));
 assert.throws(()=>parseCSV('Barcode,Product name,Quantity\n123,Test,1'));
 assert.throws(()=>parseCSV('Barcode,Product name,Quantity\n'+code+',Test,1\n'+code+',Test,2'));
});
test('import merges quantities and supplied prices, keeps catalog name and untouched rows',()=>{
 const data={active:'main',products:{[code]:{name:'Existing'}},stores:[{id:'main',name:'Main',counts:{[code]:{quantity:8,purchase:234,selling:345},[second]:{quantity:4}},log:[]}]};
 const groups=parseCSV('Barcode,Product name,Quantity,Selling price\n'+code+',Imported,2,');
 const merged=importGroups(data,groups,{current:true});
 assert.equal(merged.stores[0].counts[code].quantity,2);
 assert.equal(merged.stores[0].counts[code].purchase,234);
 assert.equal(merged.stores[0].counts[code].selling,null);
 assert.equal(merged.stores[0].counts[second].quantity,4);
 assert.equal(merged.products[code].name,'Existing');
 assert.equal(data.stores[0].counts[code].quantity,8);
 const copied=importGroups(data,[{...groups[0],name:'Main'}]);
 assert.equal(copied.stores.length,2);assert.equal(copied.stores[1].name,'Main (2)');assert.equal(copied.stores[0].counts[code].quantity,8);
});
