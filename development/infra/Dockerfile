# Local synthetic fixture only. Not a production image.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node services ./services
COPY --chown=node:node apps/web ./apps/web
COPY --chown=node:node apps/admin ./apps/admin
COPY --chown=node:node infra ./infra
COPY --chown=node:node tests ./tests
RUN mkdir -p /app/.data && chown node:node /app/.data
USER node
EXPOSE 18823
CMD ["npm","run","dev"]
