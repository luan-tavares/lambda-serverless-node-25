import { Readable } from 'stream';
import { ServerResponse } from 'http';
import { performance } from 'perf_hooks';
import router, { type MeuTipo } from '../router/router.js';

type Context = {
    getRemainingTimeInMillis: () => number;
}

type Payload = {

}

export default async function (payload: Payload, context: Context) {
    const data = JSON.stringify(payload);
    const start = performance.now();

    try {
        const parsedEvent = JSON.parse(data);

        const { req, res, resultPromise } = createMockReqRes(parsedEvent);

        const routerStart = performance.now();
        const app = router();
        const routerEnd = performance.now();

        req._metrics = {
            start,
            routerStart,
            routerEnd,
            handleStart: performance.now()
        };

        app.handle(req, res);

        const result = await resultPromise;
        return result;
    } catch (err: any) {
        console.error(`❌ Erro no worker_apigateway: ${err?.message || err}`);
        return { statusCode: 500, body: 'Erro interno' };
    }
}

function createMockReqRes(event: Record<string, any>) {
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
    }) as MeuTipo;

    req.url = path;
    req.method = method;
    req.headers = {
        ...headers,
        'content-type': headers['content-type'] || 'application/json',
        'content-length': Buffer.byteLength(buffer)
    };
    req.body = buffer;
    req.connection = {};

    const chunks: Buffer[] = [];
    const res = new ServerResponse(req);

    const resultPromise = new Promise<Record<string, any>>((resolve) => {
        res.write = ((chunk: any) => {
            chunks.push(Buffer.from(chunk));
        }) as typeof res.write;

        res.end = ((chunk) => {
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
                `router: ${(m.routerEnd - m.routerStart).toFixed(2)}ms | ` +
                `handle: ${(end - m.handleStart).toFixed(2)}ms`
            );

            resolve(result);
        }) as typeof res.end;

        res.writeHead = res.writeHead.bind(res);
    });

    return { req, res, resultPromise };
}

function buildQuery(params: Record<string, string>) {
    const query = new URLSearchParams(params).toString();
    return query ? `?${query}` : '';
}
