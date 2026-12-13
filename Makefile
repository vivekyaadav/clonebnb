# clonebnb developer commands. PROFILE=dev (single-node ES) or PROFILE=full (3-node ES).
PROFILE ?= dev
# FRONTEND=prod (production build, default) or dev (next dev with hot reload)
FRONTEND ?= prod
COMPOSE_FILES := -f infra/docker-compose.yml $(if $(filter dev,$(FRONTEND)),-f infra/docker-compose.frontend-dev.yml)
DC := docker compose $(COMPOSE_FILES) --env-file .env
# listings_v1 replicas follow the profile: 3-node cluster -> 2 replicas
export ES_REPLICAS := $(if $(filter full,$(PROFILE)),2,0)
EXTRA_PROFILES ?=

.PHONY: help env hooks build up deploy reset-data down restart ps logs seed test test-backend test-frontend garage-init clean

help: ## List commands
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*## "}{printf "  %-15s %s\n",$$1,$$2}'

.env:
	@infra/scripts/gen-env.sh

hooks: ## Enable repo git hooks (blocks AI attribution trailers in commit messages)
	git config core.hooksPath .githooks

env: .env ## Create .env with generated secrets (never overwrites)

build: .env ## Build backend + frontend images
	$(DC) --profile $(PROFILE) build

# ES containers of the *other* profile; removed on `up` so only one topology answers
# on the shared "elasticsearch" DNS alias. Containers only — data volumes are kept.
OTHER_ES := $(if $(filter full,$(PROFILE)),es-single,es01 es02 es03)

up: .env ## Start the stack (PROFILE=dev|full), wait until healthy, bootstrap Garage
	@$(DC) --profile dev --profile full rm --stop --force $(OTHER_ES) >/dev/null 2>&1 || true
	$(DC) --profile $(PROFILE) $(EXTRA_PROFILES) up -d --build --renew-anon-volumes --wait --wait-timeout 300
	@infra/scripts/garage-init.sh
	@echo "clonebnb is up: http://localhost:$$(grep ^GATEWAY_PORT .env | cut -d= -f2)  (mail UI: port $$(grep ^MAILPIT_UI_PORT .env | cut -d= -f2))"

deploy: .env ## Start the stack + Cloudflare Tunnel (public URLs)
	$(MAKE) up EXTRA_PROFILES="--profile tunnel"

down: ## Stop the stack (keeps data volumes)
	$(DC) --profile dev --profile full --profile tunnel --profile test down

restart: down up ## Restart the stack

ps: ## Show service status
	$(DC) --profile $(PROFILE) ps

logs: ## Follow logs (S=service to filter)
	$(DC) --profile $(PROFILE) logs -f --tail=100 $(S)

garage-init: ## (Re)run the idempotent Garage bucket/key bootstrap
	@infra/scripts/garage-init.sh

seed: ## Seed demo data; each service seeds only its own database
	$(DC) exec -T property python -m seed property
	$(DC) exec -T property python -m seed offerings
	$(DC) exec -T property python -m seed extra-homes
	$(DC) exec -T booking python -m seed booking
	$(DC) exec -T booking python -m seed booking-extras
	$(DC) exec -T booking python -m seed extra-stays

reset-data: ## Wipe databases, Kafka and Elasticsearch (keeps photos), then start + seed (asks first)
	@read -p "Delete clonebnb databases, Kafka and ES data (photos are kept)? [y/N] " a && [ "$$a" = y ]
	$(DC) --profile dev --profile full --profile tunnel stop
	$(DC) --profile dev --profile full --profile tunnel rm -f
	for v in property-data booking-data notification-data kafka-data es-single-data es01-data es02-data es03-data; do \
		docker volume rm -f clonebnb_$$v; done
	$(MAKE) up EXTRA_PROFILES="$(EXTRA_PROFILES)"
	$(MAKE) seed

test: test-backend test-frontend ## Run all tests

test-backend: .env ## Lint + pytest in a container (starts Kafka for the integration test)
	$(DC) --profile test run --rm --build backend-tests

test-frontend: .env ## ESLint + TypeScript check
	$(DC) run --rm --no-deps frontend sh -c "npm run lint && npm run typecheck"

clean: ## Stop everything AND delete all data volumes (asks first)
	@read -p "Delete ALL clonebnb data volumes? [y/N] " a && [ "$$a" = y ]
	$(DC) --profile dev --profile full --profile tunnel --profile test down --volumes --remove-orphans
