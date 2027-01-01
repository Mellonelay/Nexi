# NEXI

NEXI is DEXI’s educational trading research platform. The repository contains three integrated applications in a single monorepo.

| Surface | Source | Guide |
| --- | --- | --- |
| Public · mobile wallet browser | [frontend/](frontend/) | [Design and geometry](frontend/DESIGN.md) |
| Admin · desktop operator console | [Admin/](Admin/) | [Operator guide](docs/admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md) |
| Backend · API and persistence | [backend/](backend/) | [Architecture](docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md), [API contract](docs/contracts/openapi.json) |

## Start here

- [Current engineering and release status](NEXI_CURRENT_STATE.md)
- [Maintained documentation index](docs/README.md)
- [Engineering rules](AGENTS.md), [maintenance plan](tasks/plan.md), [task queue](tasks/todo.md)
- [Test catalog](tests/README.md), [product acceptance](docs/quality/NEXI_PRODUCT_ACCEPTANCE.md), [historical evidence](tasks/evidence/README.md)
- [Deployment and recovery runbook](docs/operations/NEXI_VPS_SQLITE_BULLMQ_RUNBOOK.md)

GitHub main is the persistent source authority; deployed application revisions and evidence are tracked separately. Public is mobile-first; Admin is desktop-first. Existing historical receipts are revision-specific, not instructions to repeat completed work.
