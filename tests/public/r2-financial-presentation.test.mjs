import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../../frontend/app/'+f,import.meta.url),'utf8');
test('Mining separates committed principal, recorded rewards and accepted terms from maturity eligibility',()=>{
 const s=read('dashboard/mining/page.tsx');
 assert.match(s,/Committed principal/);
 assert.match(s,/Recorded rewards/);
 assert.match(s,/hasLockedTerms \? 'Accepted daily yield' : 'Current plan daily yield'/);
 assert.match(s,/Maturity reached; redemption not yet confirmed/);
 assert.match(s,/!actionsEnabled \|\| !isMatured \|\| busy !== null \|\| Boolean\(unknown\)/);
});
test('Loan repayment is the first financial action for active loans, with one owner and exact outstanding arithmetic',()=>{
 const s=read('dashboard/loans/page.tsx');
 assert.equal((s.match(/<LoanRepaymentCenter\b/g)??[]).length,1);
 assert.ok(s.indexOf('<LoanRepaymentCenter')<s.indexOf('<LoanProductsPanel'));
 assert.match(s,/Outstanding obligation/);
 assert.match(s,/decimalNonNegativeDifference\(loan.totalRepaymentDecimal \?\? loan.totalRepayment, loan.totalRepaidDecimal\)/);
});
test('Notification times retain authoritative timestamps and receipt navigation closes its overlay',()=>{
 const s=read('components/NotificationsPanel.tsx');
 assert.match(s,/<time dateTime=\{notif.createdAt/);
 assert.match(s,/timeStyle="long"/);
 assert.match(s,/categoryForType\(sourceType\) === "Trading" \? "trade" : "info"/);
 assert.match(s,/nexi-wallet-activity-reference.*onClose\(\)/);
});
