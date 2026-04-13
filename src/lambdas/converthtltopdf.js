import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const s3 = new S3Client({ region: 'sa-east-1' });

async function streamToString(stream) {
    const chunks = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf-8');
}

export async function handler(event) {

    const payload = JSON.parse(event);

    const bucket = 'app-globalthings';
    const htmlKey = payload.htmlKey;
    const pdfKey = payload.pdfKey;

    if (!htmlKey || !pdfKey) {
        throw new Error('Informe htmlKey e pdfKey');
    }

    const htmlObject = await s3.send(
        new GetObjectCommand({
            Bucket: bucket,
            Key: htmlKey,
        })
    );

    const html = await streamToString(htmlObject.Body);

    chromium.setGraphicsMode = false;



    const browser = await puppeteer.launch({
        args: [
            ...chromium.args,
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--single-process',
            '--no-zygote',
        ],
        defaultViewport: chromium.defaultViewport,
        executablePath: await chromium.executablePath(),
        headless: true,
    });

    try {

        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'load' });
        await page.emulateMediaType('screen');

        const pdf = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '20px',
                right: '20px',
                bottom: '20px',
                left: '20px',
            },
        });

        await s3.send(
            new PutObjectCommand({
                Bucket: bucket,
                Key: pdfKey,
                Body: Buffer.from(pdf),
                ContentType: 'application/pdf',
            })
        );

        return {
            statusCode: 200,
            body: JSON.stringify({
                message: 'PDF gerado com sucesso',
                bucket,
                htmlKey,
                pdfKey,
            }),
        };
    } finally {
        await browser.close();
    }
}