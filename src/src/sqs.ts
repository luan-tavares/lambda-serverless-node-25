
type Payload = {
    Records?: RecordData[]
}

type Context = {
    getRemainingTimeInMillis: () => number;
}

type RecordData = {
    body: any,
    messageId: string;
}

export default async function (payload: Payload, context: Context) {
    try {
        const event = payload || {};
        const records = Array.isArray(event.Records) ? event.Records : [];

        if (records.length === 0) {
            console.error('⚠️ Nenhum recorde encontrado.');
            return { batchItemFailures: [] };
        }

        console.error(`🧮 Batch: ${records.length} records`);

        const TOTAL_TIMEOUT_MS = context.getRemainingTimeInMillis() || 10000;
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
            } catch (err: any) {
                console.error(`❌ Falha ao processar ${record.messageId}:`, err?.message || err);

                failures.push({ itemIdentifier: record.messageId });
            }
        }

        return { batchItemFailures: failures };

    } catch (err) {
        if (err instanceof Error) {
            console.error('❌ Erro fatal no worker:', err.message);
        } else {
            console.error('❌ Erro fatal no worker:', err);
        }

        return { batchItemFailures: [] };
    }
}

async function processar(record: RecordData) {
    if (record.body.includes('fail')) throw new Error('Erro simulado');
    await new Promise(res => setTimeout(res, 300 + Math.random() * 100));
}
