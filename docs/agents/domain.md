# Domain docs

Use a single-context layout: root `GLOSSARY.md` and `docs/adr/`. Read the glossary when present and ADRs relevant to the work. Create these lazily when terms or architecture decisions genuinely crystallize, not as empty scaffolding.

Read the current `AGENTS.md`, `NEXI_CURRENT_STATE.md`, `docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md`, and `docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md`. Review the owning product, architecture, acceptance and domain-specific documents and actual source. Existing canonical NEXI docs govern behavior; the glossary defines vocabulary, and an ADR records consequential tradeoffs. They are not duplicate product specifications.

Use canonical terminology in tickets, hypotheses and tests. Challenge conflicting or ambiguous terms against source and owner decisions. Flag ADR conflicts explicitly; don't silently supersede governing authority. Preserve the mobile-first Public, desktop Admin and Backend-owned financial boundaries. No new product or financial policy without explicit approval.
