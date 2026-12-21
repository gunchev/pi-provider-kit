# Use bash syntax, mitigates dash's printf on Debian.
# Not `SHELL:=/usr/bin/env bash`: GNU make < 4.4 splits that on the space and fails 127.
SHELL := $(shell command -v bash 2>/dev/null || echo /bin/bash)
export TOP:=$(shell dirname "$(abspath $(lastword $(MAKEFILE_LIST)))")
name:=$(shell node -p 'JSON.parse(require("fs").readFileSync("$(TOP)/package.json","utf8")).name' 2>/dev/null)
VERSION ?= $$(node -p 'require("./package.json").version' 2>/dev/null)
# The pi installation `make link` points node_modules at.
PI_HOME ?= $(HOME)/.pi/agent/install
PI_VER ?= $$(cat "$(PI_HOME)/current-version" 2>/dev/null)
# The pi packages the library imports. Add one here when the source imports it,
# so a missing peerDependency fails at `make link` instead of at runtime.
PI_PKGS := pi-ai
# Releases go to `latest`; the `next` pilot tag was retired (nothing installed by
# it, and `latest` had tracked the 0.1.x line all along). Pass TAG=next to revive it.
TAG ?= latest
# The version a release target bumps to.
V ?=
# The branch the release commit lands on: the current one.
BRANCH ?= $(shell git symbolic-ref --short HEAD 2>/dev/null || echo master)

.DEFAULT_GOAL := help

.PHONY: help
help:
	@echo
	@echo "▍Help"
	@echo "▀▀▀▀▀▀"
	@echo
	@echo "Available targets:"
	@echo "    setup:              npm install the dev dependencies"
	@echo "    link:               point node_modules at the installed pi instead (optional: PI_VER=X.Y.Z);"
	@echo "                        a later npm install prunes these links, so run link last"
	@echo
	@echo "    test:               run the tests"
	@echo "    typecheck:          tsc --noEmit over the sources"
	@echo "    check:              typecheck + test"
	@echo "    preflight:          cross-repo release checks (pi version, sync, docs links)"
	@echo "    sync-pi:            rewrite the tested-pi spans to the installed version"
	@echo
	@echo "    graph:              refresh the trail graph (.trail/cache/) after big code changes"
	@echo
	@echo "    build:              compile src/ to dist/ (JS + .d.ts, what npm ships)"
	@echo "    pack:               build, then show what the npm tarball would ship (dry run)"
	@echo "    publish:            check + pack, then publish to npm (TAG=$(TAG))"
	@echo "    release:            check, bump, commit and tag a release (required: V=X.Y.Z)"
	@echo
	@echo "    clean:              clean the build tree"
	@echo "    distclean (dc):     clean everything (even node_modules)"
	@echo
	@printf "Makefile debug info:\n\t- name=%q\n\t- VERSION=%q\n\t- node=%q\n\t- pi=%q\n\t- PI_VER=%q\n\n" \
		"$(name)" "$(VERSION)" "$$(node --version 2>/dev/null)" "$$(pi --version 2>/dev/null)" "$(PI_VER)"


.PHONY: setup
setup:
	# --legacy-peer-deps keeps npm from fetching the "*" pi peer; `make link` provides it.
	npm install --ignore-scripts --legacy-peer-deps


.PHONY: link
link:
	@[ -n "$(PI_VER)" ] || { echo "Error: no pi version in $(PI_HOME)/current-version; set PI_VER=X.Y.Z"; exit 1; }
	@[ -d "$(PI_HOME)/releases/$(PI_VER)/node_modules/@earendil-works" ] || \
		{ echo "Error: pi $(PI_VER) is not installed in $(PI_HOME)/releases/"; exit 1; }
	mkdir -p node_modules/@earendil-works
	for pkg in $(PI_PKGS); do \
		dest="node_modules/@earendil-works/$$pkg"; \
		if [ -e "$$dest" ] && [ ! -L "$$dest" ]; then \
			echo "Error: $$dest is a real install; run 'npm uninstall @earendil-works/$$pkg' first."; exit 1; \
		fi; \
		rm -f "$$dest"; \
		ln -s "$(PI_HOME)/releases/$(PI_VER)/node_modules/@earendil-works/$$pkg" "$$dest"; \
	done


.PHONY: test
test:
	npm test


.PHONY: typecheck
typecheck:
	npm run typecheck


.PHONY: check
check: typecheck test


.PHONY: preflight
preflight:
	node tools/preflight.mjs


.PHONY: sync-pi
sync-pi:
	node tools/preflight.mjs --sync-pi


.PHONY: graph
graph:
	trail build


.PHONY: build
build:
	# A stale dist/ would ship old code: rebuild from a clean tree every time.
	rm -rf dist
	npx tsc -p tsconfig.build.json


.PHONY: pack
pack: build check
	npm pack --dry-run


.PHONY: publish
publish: check pack
	@npm whoami >/dev/null 2>&1 || { echo "Error: not logged in to npm."; exit 1; }
	npm publish --tag "$(TAG)"


.PHONY: release
release: check
	@[ -n "$(V)" ] || { echo "Error: V is not set.  Usage: make V=X.Y.Z release"; exit 1; }
	@[[ "$(V)" =~ ^[0-9]+\.[0-9]+\.[0-9]+$$ ]] || { echo "Error: V must be X.Y.Z (got $(V))."; exit 1; }
	@if [ "$$(printf '%s\n%s\n' "$(VERSION)" "$(V)" | sort -V | tail -1)" != "$(V)" ] || [ "$(V)" = "$(VERSION)" ]; then \
		echo "Error: V ($(V)) must be greater than the current $(VERSION)."; exit 1; fi
	@[ -z "$$(git status --porcelain)" ] || { echo "Error: the working tree is dirty; commit or stash first."; exit 1; }
	@! git rev-parse -q --verify "refs/tags/v$(V)" >/dev/null || { echo "Error: tag v$(V) exists."; exit 1; }
	# --no-git-tag-version: npm version would commit and tag on its own, and the
	# following git commit/tag would then fail.
	npm version "$(V)" --no-git-tag-version
	git add -A
	git commit -m "release v$(V)"
	git tag -a "v$(V)" -m "release v$(V)"
	@echo "Tagged v$(V) on $(BRANCH). Push when a remote exists."


.PHONY: clean
clean:
	rm -f *.tgz *.tsbuildinfo
	rm -rf dist coverage


.PHONY: distclean
distclean: clean
	# node_modules may hold real packages (setup) or only links (link); rm does not follow links.
	rm -rf node_modules


.PHONY: dc
dc: distclean
