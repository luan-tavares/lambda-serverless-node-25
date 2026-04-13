#!/usr/local/bin/node

import fastify from 'fastify';
import invokeHandler from './libs/invokeHandler.js';
import { randomUUID } from 'crypto';

const app = fastify();
const PORT = 9001;
const MEMORY_SIZE_MB = 256;

async function runWorkerDirect(payload) {
    const startTime = process.hrtime.bigint();

    const headers = {
        "lambda-runtime-invoked-function-arn": "mock-function",
        "lambda-runtime-deadline-ms": Date.now() + 10_000,
        "lambda-runtime-aws-request-id": randomUUID()
    };

    const requestId = headers["lambda-runtime-aws-request-id"];

    console.log(`START RequestId: ${requestId} Version: $LATEST`);

    try {
        const result = await invokeHandler(payload, headers);

        const handlerEnd = process.hrtime.bigint();

        const totalDurationMs = Number(handlerEnd - startTime) / 1_000_000;
        const billedDurationMs = Math.ceil(totalDurationMs);

        console.log(`END RequestId: ${requestId}`);
        console.log(`REPORT RequestId: ${requestId} Duration: ${totalDurationMs.toFixed(2)} ms Billed Duration: ${billedDurationMs} ms Memory Size: ${MEMORY_SIZE_MB} MB Max Memory Used: 112 MB`);

        return typeof result === 'object' ? result : { result };
    } catch (err) {
        console.error(`❌ Erro ao executar handler: ${err.message}`);
        console.log(`END RequestId: ${requestId}`);
        return { error: 'Erro interno no handler' };
    }
}

app.post('/', async (request, response) => {
    const payload = request.body || {};
    const json = await runWorkerDirect(payload);
    return response.code(200).type('application/json').send(json);
});

app.listen({ port: PORT, host: '0.0.0.0' }, () => {
    console.log(`🚀 Fastify ouvindo em http://localhost:${PORT}`);
});
