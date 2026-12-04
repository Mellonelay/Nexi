# NEXI — active release and acceptance queue

Use the [current release state](../NEXI_CURRENT_STATE.md), [verification order](plan.md) and [sole product results record](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). Do not maintain duplicate results here.

- [x] Staging built and activated on all three services; origin readbacks recorded.
- [x] Migration 0022 applied and verified; previously applied migrations not repeated.
- [x] Matching runtime inputs passed hosted source/contract gates and CodeQL; withdrawal exactly-once passed in isolated integration.
- [ ] Verify Admin/API ingress from the intended client/access path. Preserve access policy. External probe timeout is not a diagnosed defect.
- [ ] Pin permitted identities/device and exact run scope for authenticated acceptance.
- [ ] Start Admin Binary → Public Options → natural expiry and same-position durable readbacks once authorized.
- [ ] During authorized Convert acceptance, verify the current supported crypto assets plus USDT in both Funding and Spot, direct/inverse and configured-rate paths where available, two-leg USDT pricing with no intermediate Ledger movement, quote expiry/spread, and original-key recovery. Keep NEXI-04-08 NOT_TESTED until evidence is recorded.
- [ ] Continue remaining eligible journeys and overlays; reconcile original Spot/Margin, Mining, Convert, Loan, Deposit and Withdrawal receipts without replay. Do not close remaining product criteria from source or health checks.

R07 is deferred; DEV graph is revision-bound; P7 is closed unless a concrete new organization target appears. See [previous queues](https://github.com/Mellonelay/Nexi/blob/c3d39b86f148217f8a7a1119fa1b021c2f0599da/tasks/todo.md) for original source-slice histories and receipts.
