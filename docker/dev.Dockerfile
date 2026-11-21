# Базовый образ для разработки: Node 22 + pnpm 12.
# Всё нужное ставится внутрь образа — на хост ничего не попадает.
FROM node:22.23.0-bookworm-slim

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
# Хранилище пакетов pnpm держим в docker-volume, чтобы не качать заново при пересборке.
ENV npm_config_store_dir=/pnpm-store

RUN npm install --global pnpm@12.21.0

WORKDIR /app

CMD ["sleep", "infinity"]
