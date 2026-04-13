#!/usr/local/bin/node

import invokeHandler from './libs/invokeHandler.js';

const BASE_URL = `http://${process.env.AWS_LAMBDA_RUNTIME_API}/2018-06-01/runtime`;

(async function () {
    console.log('📥 Aguardando evento...');
    while (true) {

        try {
            const res = await fetch(`${BASE_URL}/invocation/next`);

            const headers = Object.fromEntries(res.headers.entries());

            const invocationId = res.headers.get('lambda-runtime-aws-request-id');
            const data = await res.text();
            const payload = JSON.parse(data);

            console.log(`📨 Evento ${invocationId} recebido`);

            const result = await invokeHandler(payload, headers);

            await fetch(`${BASE_URL}/invocation/${invocationId}/response`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(result),
            });
        } catch (err) {
            console.error('❌ Erro no ciclo Lambda:', err?.message || err);
        }
    }
})();

