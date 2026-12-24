FROM docker.io/library/node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# `prepare` needs the sources and git, which are not here
RUN npm ci --ignore-scripts
COPY . .
# One image for any domain (user decision): container-start.sh fills in SITE_URL on
# every start and writes the pages into the volume _site/; the build fails if any
# other file gets the placeholder
RUN VITE_SITE_URL=__SITE_URL__ npm run build \
    && cd dist \
    && test "$(grep -rl __SITE_URL__ . | sort | tr '\n' ' ')" = "./index.html ./s/index.html " \
    && mkdir -p ../site/s _site \
    && mv index.html ../site/ && mv s/index.html ../site/s/ \
    && ln -s _site/index.html index.html \
    && ln -s ../_site/s/index.html s/index.html
# Only files that exist are cached for good (static-web-server.toml). Fails if
# the rule is not found.
RUN assets=$(ls dist/assets | paste -sd,) \
    && sed -i "s|\"/assets/\*\*\"|\"/assets/{$assets}\"|" static-web-server.toml \
    && grep -q '"/assets/{..*}"' static-web-server.toml

# Alpine variant: the entrypoint needs a shell
FROM docker.io/joseluisq/static-web-server:2-alpine
COPY --from=build /app/static-web-server.toml /etc/static-web-server.toml
COPY --from=build /app/dist /public
COPY --from=build /app/site /opt/zeiteisen/site
COPY --chmod=755 container-start.sh /usr/local/bin/zeiteisen-start
# The base image has switched to its own user
USER root
RUN chown 65534:65534 /public/_site
# Writable even with a read-only root filesystem; rewritten on every start
VOLUME /public/_site
ENV SERVER_CONFIG_FILE=/etc/static-web-server.toml
# e.g. https://zeiteisen.example.org
ENV SITE_URL=
# nobody
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/zeiteisen-start"]
