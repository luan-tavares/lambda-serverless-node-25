# Dockerfile baseado na imagem Node.js 25 oficial
# Simula o comportamento de AWS Lambda com diretórios /var/runtime e /var/task

FROM node:25-slim

RUN apt update && apt install -y  curl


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