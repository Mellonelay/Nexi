import test from "node:test";
import assert from "node:assert/strict";
import { estimateLoanRepayment } from "../../../frontend/app/lib/trading-states.ts";
test("loan estimates retain exact decimal principal and accepted term rate",()=>{
  assert.deepEqual(estimateLoanRepayment("9007199254740993.1", "0.1"),
    {interest:"900719925474099.31",total:"9907919180215092.41"});
  assert.deepEqual(estimateLoanRepayment("0.01", "1e-8"),{interest:"0.0000000001",total:"0.0100000001"});
  assert.deepEqual(estimateLoanRepayment("12.50", "0"),{interest:"0",total:"12.5"});
  assert.equal(estimateLoanRepayment("1","-0.1"),null);
  assert.equal(estimateLoanRepayment("0","0.1"),null);
});
