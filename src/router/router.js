import express from 'express';

export default function () {
    const app = express();

    app.use(express.json());

    // Rota GET /ping
    app.get('/pingo', (req, res) => {
        return res.json({ pongo: true });
    });

    // Rota POST /echo
    app.post('/echo', (req, res) => {
        const body = req.body;
        return res.json({ received: body });
    });

    // Rota POST /echo
    app.post('/echo2', (req, res) => {
        const body = req.body;
        return res.json({ "a": 1 });
    });/**d */

    return app;
}
