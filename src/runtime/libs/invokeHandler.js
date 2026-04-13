import path from 'path';
import { pathToFileURL } from 'url';

export default async function (payload, headers) {
    function createContext() {
        const deadlineMs = Number(headers['lambda-runtime-deadline-ms']);

        return {
            callbackWaitsForEmptyEventLoop: true,
            functionName: process.env.AWS_LAMBDA_FUNCTION_NAME || '',
            functionVersion: process.env.AWS_LAMBDA_FUNCTION_VERSION || '',
            invokedFunctionArn: headers['lambda-runtime-invoked-function-arn'] || '',
            memoryLimitInMB: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || '128',
            awsRequestId: headers['lambda-runtime-aws-request-id'] || '',
            logGroupName: process.env.AWS_LAMBDA_LOG_GROUP_NAME || '',
            logStreamName: process.env.AWS_LAMBDA_LOG_STREAM_NAME || '',
            getRemainingTimeInMillis: () => Math.max(deadlineMs - Date.now(), 0)
        };
    }

    function selectWorker() {
        const base = process.env.LAMBDA_TASK_ROOT;
        if (payload?.Records) return path.join(base, "handlers", 'sqs.js');
        if (payload?.rawPath) return path.join(base, "handlers", 'apigateway.js');
        if (payload?.artisan) return path.join(base, "handlers", 'worker_artisan.js');
        return path.join(base, "handlers", 'generic.js');
    }

    try {
        const handlerPath = selectWorker();

        const module = await import(pathToFileURL(handlerPath).href);

        const handler = module.default;

        if (typeof handler !== 'function') {
            throw new Error(`Arquivo ${handlerPath} não exporta função handler`);
        }

        const context = createContext();

        const handlerStart = process.hrtime.bigint();
        const response = await handler(payload, context);
        const handlerEnd = process.hrtime.bigint();

        const timeMs = Number(handlerEnd - handlerStart) / 1E6;

        console.error(`⏱️ handler executado em ${(timeMs).toFixed(2)}ms`);

        return typeof response === 'object' ? response : { result: response };
    } catch (err) {
        console.error('⚠️ Falha ao executar handler:', err?.message || err);
        return { batchItemFailures: [] };
    }
}


