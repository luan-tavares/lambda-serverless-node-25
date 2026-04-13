import { Readable } from 'stream';
import { ServerResponse } from 'http';

// Corpo da "requisição simulada"
const mockBody = JSON.stringify({ nome: 'Luan' });
const buffer = Buffer.from(mockBody, 'utf-8');

// Criando um req simulado (Readable)
const req = new Readable({
    read: function () {
        this.push(buffer);
        this.push(null);
    }
});
req.method = 'POST';
req.url = '/teste';
req.headers = {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(buffer)
};

///dasd
// Criando um res simulado
const chunks = [];
const res = new ServerResponse(req);

res.write = (chunk) => {
    chunks.push(Buffer.from(chunk));
};


res.end = (chunk) => {
    if (chunk) chunks.push(Buffer.from(chunk));
    const responseBody = Buffer.concat(chunks).toString('utf8');
    console.log('📤 Resposta simulada:');
    console.log(`Status: ${res.statusCode}`);
    console.log('Body:', responseBody);
};

// Simula processamento da "aplicação"
req.on('data', chunk => {
    console.log('📥 Recebido chunk:', chunk.toString());
});

req.on('end', () => {
    const response = {
        ok: true,
        received: mockBody
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(response));
});
