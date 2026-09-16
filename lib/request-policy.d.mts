export function mutationAllowed(request: Request): boolean;
export function fileSignatureMatches(bytes: Uint8Array, mime: string): boolean;
export function safeDownloadName(name: string): string;
