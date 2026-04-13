#!/usr/local/bin/node

import { stdin, stdout, stderr } from 'node:process';
import { Readable } from 'stream';
import { ServerResponse } from 'http';
import { performance } from 'perf_hooks';
import router from '../router/router.js';

let data = '';
const start = performance.now();

stdin.on('data', chunk => data += chunk);
stdin.on('end', async () => {
    try {
        const parseStart = performance.now();
        const event = JSON.parse(data);
        const parseEnd = performance.now();

        const mockStart = performance.now();
        const { req, res } = createMockReqRes(event, {
            parseStart,
            parseEnd,
            start
        });
        const mockEnd = performance.now();

        console.error(`🔔 ${req.method} ${req.url}\n📦 Body: ${req.body}`);

        const routerStart = performance.now();
        const app = router();
        const routerEnd = performance.now();

        req._metrics = {
            start,
            parseStart,
            parseEnd,
            mockStart,
            mockEnd,
            routerStart,
            routerEnd,
            handleStart: performance.now()
        };

        app.handle(req, res);

    } catch (err) {
        stderr.write(`❌ Erro no worker_apigateway: ${err?.message || err}\n`);
        stdout.write(JSON.stringify({ statusCode: 500, body: 'Erro interno' }));
        process.exit(1);
    }
});

function createMockReqRes(event, timings) {
    const {
        rawPath,
        requestContext,
        headers = {},
        body,
        queryStringParameters = {}
    } = event;

    const method = requestContext?.http?.method || 'GET';
    const path = rawPath + buildQuery(queryStringParameters);

    const content = typeof body === 'string' ? body : JSON.stringify(body || {});
    const buffer = Buffer.from(content, 'utf-8');

    const req = new Readable({
        read() {
            this.push(buffer);
            this.push(null);
        }
    });

    req.url = path;
    req.method = method;
    req.headers = {
        ...headers,
        'content-type': headers['content-type'] || 'application/json',
        'content-length': Buffer.byteLength(buffer)
    };
    req.body = buffer;
    req.connection = {};

    const chunks = [];
    const res = new ServerResponse(req);

    res.write = (chunk) => {
        chunks.push(Buffer.from(chunk));
    };

    res.end = (chunk) => {
        if (chunk) chunks.push(Buffer.from(chunk));
        const responseBody = Buffer.concat(chunks).toString('utf8');

        const result = {
            statusCode: res.statusCode || 200,
            headers: res.getHeaders(),
            body: responseBody
        };

        const end = performance.now();
        const m = req._metrics;
        console.error(
            `⏱️ Tempo total: ${(end - m.start).toFixed(2)}ms | ` +
            `parse: ${(m.parseEnd - m.parseStart).toFixed(2)}ms | ` +
            `mock: ${(m.mockEnd - m.mockStart).toFixed(2)}ms | ` +
            `router: ${(m.routerEnd - m.routerStart).toFixed(2)}ms | ` +
            `handle: ${(end - m.handleStart).toFixed(2)}ms`
        );

        stdout.write(JSON.stringify(result));
        process.exit(0);
    };

    res.writeHead = res.writeHead.bind(res);

    return { req, res };
}

function buildQuery(params) {
    const query = new URLSearchParams(params).toString();
    return query ? `?${query}` : '';
}
