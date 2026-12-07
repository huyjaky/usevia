# --- VIA (keyboard configurator) ---
# build:kbs runs on node, deps/scripts use bun
FROM node:22-bookworm-slim AS via-build
WORKDIR /app
RUN npm install -g bun@1
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY index.html vite.config.ts tsconfig.json tsconfig.node.json ./
COPY scripts scripts
COPY types types
COPY public public
COPY src src
RUN bun run build

# --- Typing test (Monkeytype frontend, see typing/) ---
FROM node:24-alpine AS typing-build
WORKDIR /app
RUN npm install -g pnpm@11.21.0
COPY typing/package.json typing/pnpm-lock.yaml typing/pnpm-workspace.yaml typing/turbo.json ./
COPY typing/packages packages
COPY typing/frontend frontend
# Same-origin API: nginx proxies /api/ to the backend container
ENV BACKEND_URL=/api
RUN pnpm i --frozen-lockfile && pnpm build-fe

# --- One nginx serving both apps ---
FROM nginx:1.27-alpine
# templates/ is run through envsubst at start (TYPING_PORT)
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=via-build /app/dist /usr/share/nginx/via
COPY --from=typing-build /app/frontend/dist /usr/share/nginx/typing
EXPOSE 80 81
