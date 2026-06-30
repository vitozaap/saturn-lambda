# syntax=docker/dockerfile:1

# ---- build stage: compile + bundle into a single dist/index.js ----
FROM node:24-slim AS build
WORKDIR /build

# Install deps first for layer caching.
COPY package.json package-lock.json ./
RUN npm ci

# Build the bundle.
COPY tsconfig.json tsup.config.ts ./
COPY src ./src
RUN npm run build

# Amazon RDS CA bundle — verified against at runtime
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem ./global-bundle.pem

FROM public.ecr.aws/lambda/nodejs:24

# The bundle is self-contained, so no node_modules is needed — just the entry
# file and the CA bundle, both under LAMBDA_TASK_ROOT (/var/task).
COPY --from=build /build/dist/index.js ${LAMBDA_TASK_ROOT}/index.js
COPY --from=build /build/global-bundle.pem ${LAMBDA_TASK_ROOT}/global-bundle.pem


CMD ["index.handler"]
