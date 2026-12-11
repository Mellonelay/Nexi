import test from "node:test";
import assert from "node:assert/strict";
import { classifyChartWindow } from "../../../frontend/app/lib/chart-window.ts";
const bar=(time,close=10,volume=1)=>({time,open:10,high:12,low:8,close,volume});
test("append requires prior latest at new penultimate timestamp",()=>{
  assert.equal(classifyChartWindow([bar(1)],[bar(2),bar(3)],true),"replace");
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(1),bar(3),bar(4)],true),"replace");
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(1),bar(2,11),bar(3)],true),"append");
});
test("latest correction and bounded history reset preserve timestamp rules",()=>{
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(1),bar(2,11)],true),"latest");
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(2),bar(3)],true),"replace");
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(1),bar(2)],false),"replace");
  assert.equal(classifyChartWindow([bar(1),bar(2)],[bar(1,11),bar(2)],true),"replace");
});

test("inspection windows do not include candles later than the inspected timestamp", async () => {
  const { chartInspectionWindow } = await import("../../../frontend/app/lib/chart-window.ts");
  assert.equal(typeof chartInspectionWindow, "function");
  const candles = [bar(1), bar(2), bar(3)];
  assert.deepEqual(chartInspectionWindow(candles, 2), candles.slice(0, 2));
  assert.equal(chartInspectionWindow(candles, 3), candles);
  assert.equal(chartInspectionWindow(candles, undefined), candles);
  assert.equal(chartInspectionWindow(candles, 0), candles);
});
