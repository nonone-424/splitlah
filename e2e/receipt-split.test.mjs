import assert from "node:assert/strict";
import test from "node:test";
import { parseReceipt, rowsFromLines } from "../lib/receipt-parse.ts";
import { computeSplit, settleBill } from "../lib/bill.ts";
import { dishFilterSummary } from "../lib/dish-filter.ts";
import { isRecentBill, rememberRoomActivity, HOME_CONTINUE_WINDOW_MS } from "../lib/bill-activity.ts";

// Simulates the real OCR pipeline: vision returns one box per column, so rows
// are built with rowsFromLines (name | qty | unit | line total). The unit
// column disagrees with the line total on two rows — the printed slip itself
// is inconsistent, which is exactly what the parser must survive.
const names = ["爽口拍黄瓜", "夫妻肺片", "凉拌木耳菜", "酱牛肉", "清蒸鲈鱼", "香辣小龙虾",
  "东坡肉", "清炒时蔬", "宫保鸡丁", "蒜蓉粉丝蒸扇贝", "扬州炒饭", "玉米排骨汤"];
const lineAmounts = [18, 46, 25, 66, 108, 108, 68, 32, 38, 68, 29, 18];
const unitPrices = [18, 46, 25, 96, 108, 108, 68, 32, 38, 68, 28, 18];
const lines = [];
names.forEach((name, index) => {
  const y = 0.1 + index * 0.03;
  lines.push({ text: name, x: 0.04, y, h: 0.02 });
  lines.push({ text: "1", x: 0.5, y, h: 0.02 });
  lines.push({ text: `${unitPrices[index]}.00`, x: 0.65, y, h: 0.02 });
  lines.push({ text: `${lineAmounts[index]}.00`, x: 0.82, y, h: 0.02 });
});
lines.push({ text: "小计", x: 0.04, y: 0.5, h: 0.02 });
lines.push({ text: "652.00", x: 0.82, y: 0.5, h: 0.02 });
const receipt = parseReceipt(rowsFromLines(lines));
const bill = {
  mode: "dishes", items: receipt.items, receiptTotalCents: receipt.totalCents,
  serviceCents: 0, sstCents: 0, roundingCents: 0, adjustmentMode: "equal",
  settled: false, payer: { name: "Kai", memberId: "one" },
  members: [
    { id: "one", name: "Kai", colour: "#2948B8", paid: false, claims: receipt.items.slice(0, 5).map(item => item.id) },
    { id: "two", name: "Wei", colour: "#9B5130", paid: false, claims: receipt.items.slice(5, 11).map(item => item.id) },
  ],
};

test("printed totals and every dish line survive parsing", () => {
  assert.equal(receipt.items.length, 12);
  assert.equal(receipt.totalCents, 65200);
  // the slip's own lines add up to 62400, less than the printed total 65200
  assert.equal(receipt.items.reduce((sum, row) => sum + row.cents, 0), 62400);
});

test("a quantity prefix is folded into the dish name", () => {
  const parsed = parseReceipt(["2 x Satay 4.50"]);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].name, "Satay ×2");
  assert.equal(parsed.items[0].cents, 450);
});

test("settlement requires consent for the remaining soup and allocates the exact difference", () => {
  assert.equal(settleBill(bill).settled, false);
  const settled = settleBill(bill, [receipt.items.at(-1).id]);
  assert.ok(settled.settled);
  const result = computeSplit(settled);
  assert.equal(result.allocatedTotalCents, 65200);
  assert.deepEqual(result.shares.map(share => share.adjustmentCents), [1400, 1400]);
  // New rule: the confirmed unclaimed soup goes entirely to the payer (Kai),
  // never spread across members who never picked it. Total still conserved.
  assert.deepEqual(result.shares.map(share => share.totalCents), [21700, 43500]);
});
test("proportional discounts conserve the confirmed amount to the cent", () => {
  const settled = settleBill({...bill, adjustmentMode: "proportional", receiptTotalCents: 61999}, [receipt.items.at(-1).id]);
  const result = computeSplit(settled);
  assert.equal(result.allocatedTotalCents, 61999);
  assert.equal(result.shares.reduce((sum, row) => sum + row.adjustmentCents, 0), -401);
});

test("rounding without a participating payer is allocated across diners and settlement remains frozen",()=>{
  const draft={mode:"dishes",items:[{id:"dish",name:"Dish",cents:1000}],receiptTotalCents:1003,serviceCents:0,sstCents:0,roundingCents:3,payer:{name:"Host",memberId:null},members:[{id:"a",claims:["dish"]},{id:"b",claims:["dish"]}],settled:false};
  const settled=settleBill(draft);
  assert.equal(settled.settled,true);
  assert.equal(computeSplit(settled).allocatedTotalCents,1003);
  assert.deepEqual(computeSplit(settled).shares.map(s=>s.totalCents),[502,501]);
  assert.deepEqual(computeSplit({...settled,receiptTotalCents:9999}),settled.settlement);
});

test("dish filters display the correct before-fee totals for both diners and update after claims", () => {
  const draft = {
    mode: "dishes", settled: false,
    items: [{id:"a",name:"Rice",cents:1200},{id:"b",name:"Soup",cents:2100},{id:"c",name:"Tea",cents:900}],
    receiptTotalCents: 4620, serviceCents: 420, sstCents: 0, roundingCents: 0,
    payer: {name:"A",memberId:"one"},
    members: [{id:"one",claims:["a","b"]},{id:"two",claims:["b"]}],
  };
  const split=computeSplit(draft);
  for (const [id, mine] of [["one",2250],["two",1050]]) {
    assert.equal(dishFilterSummary(draft,id,split,"all").totalCents,4200);
    assert.equal(dishFilterSummary(draft,id,split,"mine").totalCents,mine);
    const unclaimed=dishFilterSummary(draft,id,split,"unclaimed");
    assert.equal(unclaimed.totalCents,900);
    assert.deepEqual(unclaimed.items.map(item=>item.id),["c"]);
  }
  const updated={...draft,members:[draft.members[0],{id:"two",claims:["b","c"]}]};
  const updatedSplit=computeSplit(updated);
  assert.equal(dishFilterSummary(updated,"two",updatedSplit,"mine").totalCents,1950);
  assert.equal(dishFilterSummary(updated,"one",updatedSplit,"unclaimed").totalCents,0);
  assert.equal(dishFilterSummary(updated,"one",updatedSplit,"all").totalCents,4200);
});

test("home continuation expires after five minutes of local inactivity without losing the bill", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const store = new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)}});
  try {
    const draft={roomCode:"ABCDEF12",createdAt:10000};
    assert.equal(isRecentBill(draft,10000+HOME_CONTINUE_WINDOW_MS-1),true);
    assert.equal(isRecentBill(draft,10000+HOME_CONTINUE_WINDOW_MS),false);
    rememberRoomActivity(draft.roomCode,20000);
    assert.equal(isRecentBill(draft,20000+HOME_CONTINUE_WINDOW_MS-1),true);
    assert.equal(isRecentBill(draft,20000+HOME_CONTINUE_WINDOW_MS),false);
    assert.equal(draft.createdAt,10000);
  } finally {
    if(original)Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
  }
});
