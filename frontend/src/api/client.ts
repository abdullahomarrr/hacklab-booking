/** Something the backend refused, with a message that can be shown as is. */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }
}

const NO_CONNECTION = 'We could not reach the server. Check your connection, then reload the page.';
const SERVER_PROBLEM = 'Something went wrong on our side. Please try again in a minute.';

const send = async <T>(method: string, path: string, body?: object): Promise<T> => {
    let response: Response;
    try {
        response = await fetch(`/api${path}`, {
            method,
            headers: body && { 'Content-Type': 'application/json' },
            body: body && JSON.stringify(body),
        });
    } catch {
        throw new ApiError(0, NO_CONNECTION);
    }
    // An expired sign-in or a proxy error can answer with a web page instead of JSON.
    const data = await response.json().catch(() => null);
    if (!response.ok || data === null) {
        throw new ApiError(response.status, data?.message ?? (response.status >= 500 ? SERVER_PROBLEM : NO_CONNECTION));
    }
    return data;
};

export const api = {
    get: <T>(path: string) => send<T>('GET', path),
    post: <T>(path: string, body: object = {}) => send<T>('POST', path, body),
    put: <T>(path: string, body: object = {}) => send<T>('PUT', path, body),
    delete: <T>(path: string) => send<T>('DELETE', path),
};
