import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCommercialEmail} from '../lib/email-parser.ts';

test('select latest quotation, preserve tiers and RTL lead time', () => {
 const email = `Subject: Harness prototype
Fri, Nov 6, 2026
To: Buyer <buyer@synthetic.example>
Part Number: DEMO-987
להלן המחירים לקיט:
1 = $480
10 = $410
זמן אספקה: 4-6 שבועות
[Quoted text hidden]
Fri, Nov 20, 2026
To: Buyer <buyer@synthetic.example>
להלן המחירים לקיט:
$530 = 1
$465 = 10
$420 = 30
350 = 50
שבועות. 8-10 זמן אספקה:
[Quoted text hidden]
Mon, Nov 23, 2026
Thanks for the update!`;
 const result = parseCommercialEmail(email);
 assert.equal(result.record.company, 'Synthetic');
 assert.equal(result.record.date, '2026-11-20');
 assert.equal(result.record.currency, 'USD');
 assert.equal(result.record.lines[0].part, 'DEMO-987');
 assert.equal(result.record.lines[0].lead, '8-10 weeks');
 assert.deepEqual(result.record.lines[0].priceTiers, [{qty:1,price:530},{qty:10,price:465},{qty:30,price:420},{qty:50,price:350}]);
 assert.equal(result.record.lines[0].qty,0);
 assert.ok(result.warnings.some(w=>w.includes('Multiple quotation')));
});
test('labeled supplier offer', () => {
 const r=parseCommercialEmail('Supplier: Demo Fabrication\nPart Number: HAR-555\nQuantity: 15 pcs\nUnit price: EUR 9.90\nLead Time: 3 weeks','supplier').record;
 assert.equal(r.company,'Demo Fabrication');
 assert.equal(r.currency,'EUR');
 assert.equal(r.lines[0].qty,15);
 assert.equal(r.lines[0].price,9.9);
 assert.equal(r.lines[0].lead,'3 weeks');
});
test('missing values are flagged rather than guessed', () => {
 const r=parseCommercialEmail('Please discuss the prototype.');
 assert.equal(r.record.company,'');
 assert.equal(r.record.currency,'');
 assert.equal(r.record.lines[0].part,'');
 assert.ok(r.warnings.some(w=>w.includes('No explicit unit price')));
});
