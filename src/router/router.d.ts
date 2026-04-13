import type { ServerResponse } from "http";

export type MeuTipo = IncomingMessage & {
    body?: any;
    connection?: any;
    _metrics: Record<string, any>
};

declare const router: () => {
    route: string;
    handle: (req: MeuTipo, res: ServerResponse<MeuTipo>) => void;
};

export default router;