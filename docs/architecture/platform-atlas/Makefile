.PHONY: validate render evidence clean-rendered

LIKEC4 ?= likec4
D2 ?= d2
PLANTUML ?= plantuml
NODE ?= node
SCRIPT_DIR := $(CURDIR)/scripts
RENDER_DIR := $(CURDIR)/rendered

D2_SOURCES := source/public-frontend.d2 source/backend-platform.d2 source/admin-console.d2 source/platform-topology.d2
PUML_SOURCES := source/convert-flow.puml source/options-lifecycle.puml source/sqlite-financial-core.puml source/sqlite-market-async.puml

validate:
	$(LIKEC4) validate model
	$(LIKEC4) gen d2 model --outdir generated/likec4-d2
	@set -eu; for f in $(D2_SOURCES) generated/likec4-d2/index.d2 generated/likec4-d2/platform.d2; do $(D2) validate "$$f"; done
	$(PLANTUML) -checkonly $(PUML_SOURCES)
	$(NODE) $(SCRIPT_DIR)/evidence-census.mjs --check

evidence:
	$(NODE) $(SCRIPT_DIR)/evidence-census.mjs --refresh

render: validate
	mkdir -p $(RENDER_DIR)
	$(D2) --layout elk --pad 32 --theme 0 source/public-frontend.d2 $(RENDER_DIR)/public-frontend.svg
	$(D2) --layout elk --pad 32 --theme 0 source/backend-platform.d2 $(RENDER_DIR)/backend-platform.svg
	$(D2) --layout elk --pad 32 --theme 0 source/admin-console.d2 $(RENDER_DIR)/admin-console.svg
	$(D2) --layout elk --pad 32 --theme 0 source/platform-topology.d2 $(RENDER_DIR)/platform-topology.svg
	$(D2) --layout elk --pad 32 --theme 0 generated/likec4-d2/platform.d2 $(RENDER_DIR)/c4-platform.svg
	$(PLANTUML) --svg --output-dir $(RENDER_DIR) $(PUML_SOURCES)

clean-rendered:
	rm -f $(RENDER_DIR)/public-frontend.svg $(RENDER_DIR)/backend-platform.svg $(RENDER_DIR)/admin-console.svg $(RENDER_DIR)/platform-topology.svg $(RENDER_DIR)/c4-platform.svg $(RENDER_DIR)/convert-flow.svg $(RENDER_DIR)/options-lifecycle.svg $(RENDER_DIR)/sqlite-financial-core.svg $(RENDER_DIR)/sqlite-market-async.svg
