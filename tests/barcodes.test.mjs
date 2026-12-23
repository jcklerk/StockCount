import test from 'node:test';
import assert from 'node:assert/strict';
import {ALL_FORMATS,normalizeFormats,identifyBarcode} from '../src/barcodes.js';
import {parseCSV,encodeStore,decodeStore} from '../src/inventory.js';
test('each retail format and Code 128 have independent validation',()=>{
 for(const [code,id] of [['8715999123525','EAN_13'],['96385074','EAN_8'],['036000291452','UPC_A'],['04252614','UPC_E'],['10012345000017','ITF_14'],['ABC-123','CODE_128']]){
   assert.equal(identifyBarcode(code,ALL_FORMATS,id).format,id,code);
   if(id!=='CODE_128')assert.ok(identifyBarcode(code.slice(0,-1)+((Number(code.at(-1))+1)%10),ALL_FORMATS,id).error);
 }
});
test('settings migrate to EAN-13, filter unknown values, and retain selection after JSON roundtrip',()=>{
 assert.deepEqual(normalizeFormats(undefined),['EAN_13']);
 assert.deepEqual(normalizeFormats([]),['EAN_13']);
 const saved=JSON.parse(JSON.stringify({barcodeFormats:['EAN_8','UPC_A','invalid']}));
 assert.deepEqual(normalizeFormats(saved.barcodeFormats),['EAN_8','UPC_A']);
 assert.ok(identifyBarcode('8715999123525',saved.barcodeFormats).error);
 assert.equal(identifyBarcode('96385074',saved.barcodeFormats).format,'EAN_8');
});
test('auto preserves check-digit validation and explicit choice can disambiguate Code 128',()=>{
 const formats=['EAN_13','CODE_128'];
 assert.ok(identifyBarcode('8715999123526',formats).error);
 assert.equal(identifyBarcode('8715999123526',formats,'CODE_128').format,'CODE_128');
 assert.equal(identifyBarcode('ABC-123',formats).format,'CODE_128');
 assert.ok(identifyBarcode('036000291452',formats,'UPC_A').error);
});
test('CSV honors enabled types; share links preserve explicit format',()=>{
 const csv='Barcode,Barcode type,Product name,Quantity\n036000291452,UPC-A,Test,2';
 assert.throws(()=>parseCSV(csv));
 assert.equal(parseCSV(csv,['UPC_A'])[0].items[0].format,'UPC_A');
 const code='8715999123526';
 const link=encodeStore({name:'Warehouse',counts:{[code]:{quantity:1}}},{[code]:{name:'Bin',format:'CODE_128'}});
 assert.throws(()=>decodeStore(link));
 assert.equal(decodeStore(link,['CODE_128']).items[0].format,'CODE_128');
});
