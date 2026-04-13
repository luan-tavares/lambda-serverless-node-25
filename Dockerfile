# Dockerfile baseado na imagem Node.js 25 oficial
# Simula o comportamento de AWS Lambda com diretórios /var/runtime e /var/task

FROM node:25-slim

RUN apt update && apt install -y  curl

RUN apt-get update && apt-get install -y \
    libnspr4 \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpangocairo-1.0-0 \
    libpango-1.0-0 \
    libcairo2 \
    libatspi2.0-0 \
    libgtk-3-0 \
    fonts-liberation \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN apt-get update && apt-get install -y \
    fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*


# Criar diretórios esperados pelo Lambda
RUN mkdir -p /var/runtime /var/task /tmp/storage \
    && chmod -R 777 /tmp/storage

# Runtime
WORKDIR /var/runtime/
COPY ./src/runtime/bootstrap_prod.js /var/runtime/bootstrap
COPY ./src/runtime/libs /var/runtime/libs
RUN chmod +x /var/runtime/bootstrap


# Handlers
WORKDIR /var/task
COPY ./src .
RUN npm install -g nodemon
RUN npm install

# Executa o bootstrap que simula o Lambda
CMD ["/var/runtime/bootstrap"]