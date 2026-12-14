/** No network. Throws for unsafe or non-public URL syntax. */
export function validateRssUrl(value: string): string;
/** Validates addresses again for each hop and pins the socket. */
export function fetchRssXml(value: string): Promise<string>;
