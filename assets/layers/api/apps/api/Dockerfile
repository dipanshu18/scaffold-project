# Build context is the REPO ROOT (trimmed by the root .dockerignore):
#   docker build -f apps/api/Dockerfile -t api .
#
# The image is ONE compiled Bun binary with no node_modules. Consequences worth knowing:
# - Anything a bundled module reads off disk relative to its own file breaks inside
#   the binary. Embed it (`import x from "./file" with { type: "file" }`) or COPY it
#   beside the executable below.
# - Nothing environment-specific may be baked in at build time: one image is promoted
#   through every environment, so config is read from the environment at runtime.
FROM oven/bun:__BUN_VERSION__ AS build
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile
RUN bun build apps/api/src/main.ts --compile --minify-syntax --minify-whitespace \
	--sourcemap --outfile /out/api

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
	&& rm -rf /var/lib/apt/lists/* && useradd --system --uid 10001 app
WORKDIR /app
COPY --from=build /out/api ./api
# scaffold:dockerfile-runtime
USER app
ENV NODE_ENV=production
CMD ["/app/api"]
