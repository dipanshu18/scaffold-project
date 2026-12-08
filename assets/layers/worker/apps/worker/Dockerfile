# Build context is the REPO ROOT (trimmed by the root .dockerignore):
#   docker build -f apps/worker/Dockerfile -t worker .
#
# The image is ONE compiled Bun binary with no node_modules, exactly like apps/api.
# The worker is INTERNAL-ONLY: it needs no public domain, and the only port it opens is
# the health probe. Anything a bundled module reads off disk relative to its own file
# breaks inside the binary; embed it or COPY it beside the executable below.
#
# Migrations are deliberately NOT copied: the db layer documents that they run as the
# backend's pre-deploy step (`<binary> migrate`). A second migrator racing the first
# would buy nothing; the worker only needs the schema to be current when it starts.
FROM oven/bun:__BUN_VERSION__ AS build
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile
RUN bun build apps/worker/src/main.ts --compile --minify-syntax --minify-whitespace \
	--sourcemap --outfile /out/worker

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
	&& rm -rf /var/lib/apt/lists/* && useradd --system --uid 10001 app
WORKDIR /app
COPY --from=build /out/worker ./worker
USER app
ENV NODE_ENV=production
CMD ["/app/worker"]
