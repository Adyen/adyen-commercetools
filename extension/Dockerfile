# Pinned by digest (multi-arch index of node:26-alpine); Renovate keeps the digest current.
FROM node:26-alpine@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb
LABEL org.opencontainers.image.authors="Professional Services <ps-dev@commercetools.com>"

# The base image does not contain the fixed busybox packages yet (CVE-2026-124747).
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client

WORKDIR /app

COPY . /app

# Install production dependencies only, then drop the package managers from the runtime image:
# the service is started with plain `node` and never needs npm/yarn at runtime, and the npm
# bundled in the base image carries its own vulnerable transitive packages.
RUN npm ci --omit=dev --ignore-scripts \
 && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg /root/.npm
CMD [ "node", "src/init.js" ]
