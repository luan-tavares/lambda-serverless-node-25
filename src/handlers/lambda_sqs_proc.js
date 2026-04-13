import { readFileSync } from 'node:fs';

try {
    const input = readFileSync(0, 'utf-8');/** */
    const event = JSON.parse(input || '{}');
    const records = Array.isArray(event.Records) ? event.Records : [];

    if (records.length === 0) {
        console.error('⚠️ Nenhum recorde encontrado.');
        process.stdout.write(JSON.stringify({ batchItemFailures: [] }));
        process.exit(0);
    }

    const TOTAL_TIMEOUT_MS = parseInt(process.env.LAMBDA_TIMEOUT_MS || '3000');
    const STARTED_AT = Date.now();
    const getRemaining = () => Math.max(0, TOTAL_TIMEOUT_MS - (Date.now() - STARTED_AT));
    const GORDURA_PCT = 0.15;
    const GORDURA_MINIMA_MS = 2000;
    const MARGEM_FINAL_MS = Math.max(GORDURA_MINIMA_MS, TOTAL_TIMEOUT_MS * GORDURA_PCT);
    const DEADLINE = Date.now() + TOTAL_TIMEOUT_MS - MARGEM_FINAL_MS;

    const failures = [];
    let tempoTotal = 0;
    let processados = 0;

    for (const record of records) {

        const restante = DEADLINE - Date.now();
        const tempoEstimado = processados === 0 ? 0 : Math.ceil(tempoTotal / processados);

        if (processados > 0 && restante < tempoEstimado) {
            console.error(`📨 Processando ${record.messageId}`);
            console.error(`⏳ Parando: tempo restante (${restante}ms) < média estimada (${tempoEstimado}ms)`);
            failures.push({ itemIdentifier: record.messageId });
            continue;
        }

        try {
            console.error(`📨 Processando ${record.messageId}`);
            console.error(`📝 Conteúdo: ${record.body}`);
            const t0 = Date.now();
            await processar(record);
            tempoTotal += Date.now() - t0;
            processados++;
        } catch (err) {
            console.error(`❌ Falha ao processar ${record.messageId}:`, err.message);
            failures.push({ itemIdentifier: record.messageId });
        }
    }

    process.stdout.write(JSON.stringify({ batchItemFailures: failures }));

} catch (err) {
    console.error('❌ Erro fatal no worker:', err.message);
    process.stdout.write(JSON.stringify({ batchItemFailures: [] }));
}

async function processar(record) {
    if (record.body.includes('fail')) throw new Error('Erro simulado');
    await new Promise(res => setTimeout(res, 300 + Math.random() * 100));
}
