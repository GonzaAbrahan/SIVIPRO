import 'server-only';
import {mutationAllowed} from './request-policy.mjs';

/** Fail closed and never serialize database/provider exceptions. */
export function api<A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<Response>) {
  return async (request: Request, ...args: A): Promise<Response> => {
    let response: Response;
    try {
      if (!mutationAllowed(request)) return Response.json({error: 'Origen de solicitud no autorizado'}, {status: 403});
      const isLiquidationPdf = new URL(request.url).pathname.startsWith('/api/liquidaciones-documentos');
      const maximum = isLiquidationPdf && request.headers.get('content-type')?.includes('multipart/form-data') ? 25 * 1024 * 1024 : request.headers.get('content-type')?.includes('multipart/form-data') ? 4 * 1024 * 1024 : 1024 * 1024;
      const length = Number(request.headers.get('content-length') || 0);
      if (length > maximum) return Response.json({error: 'La solicitud supera el límite permitido'}, {status: 413});
      if (request.body && !['GET', 'HEAD'].includes(request.method)) {
        const reader = request.body.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          size += value.length;
          if (size > maximum) { await reader.cancel(); return Response.json({error: 'Solicitud demasiado grande'}, {status: 413}); }
          chunks.push(value);
        }
        const body = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) {body.set(chunk, offset); offset += chunk.length;}
        request = new Request(request.url, {method: request.method, headers: request.headers, body});
      }
      response = await handler(request, ...args);
    } catch (error) {
      const reference = crypto.randomUUID();
      const failure = error instanceof Error ? error : new Error(String(error));
      const details = error && typeof error === 'object' ? error as Record<string, unknown> : {};
      console.error('[api] operation failed', {
        reference,
        method: request.method,
        path: new URL(request.url).pathname,
        name: failure.name,
        message: failure.message,
        code: typeof details.code === 'string' ? details.code : undefined,
        constraint: typeof details.constraint === 'string' ? details.constraint : undefined
      });
      response = Response.json({error: 'No se pudo completar la operación. Intentá nuevamente.', referencia: reference}, {status: 500});
    }
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  };
}
