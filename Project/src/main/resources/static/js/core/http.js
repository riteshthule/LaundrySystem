/**
 * Clean Laundry HTTP Client
 *
 * Shared API communication and error handling.
 */

const API_BASE = "/api";
const DEFAULT_TIMEOUT = 15000;


/* =========================
   1. API Error
========================= */

export class ApiError extends Error {

    constructor(message, options = {}) {
        super(message);

        this.name = "ApiError";

        this.status = options.status ?? 0;
        this.code = options.code ?? "UNKNOWN_ERROR";

        this.fieldErrors = options.fieldErrors ?? {};
        this.outcomeUnknown = options.outcomeUnknown ?? false;
    }
}


/* =========================
   2. Shared Request
========================= */

export async function request(path, options = {}) {

    const {
        method = "GET",
        body,
        signal,
        timeout = DEFAULT_TIMEOUT,
        responseType = "json"
    } = options;

    const requestMethod = method.toUpperCase();

    const isWrite = !["GET", "HEAD", "OPTIONS"]
        .includes(requestMethod);

    const controller = new AbortController();

    let timedOut = false;

    const abortRequest = () => controller.abort();

    if (signal?.aborted) {
        controller.abort();
    } else {
        signal?.addEventListener("abort", abortRequest, {
            once: true
        });
    }

    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeout);

    const headers = {
        Accept: responseType === "blob"
            ? "*/*"
            : "application/json"
    };

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    try {

        const response = await fetch(
            `${API_BASE}${path}`,
            {
                method: requestMethod,
                headers,
                body: body === undefined
                    ? undefined
                    : JSON.stringify(body),
                signal: controller.signal
            }
        );

        /* =========================
           3. API Error Response
        ========================= */

        if (!response.ok) {

            let errorData = {};

            try {
                errorData = await response.json();
            } catch {
                // The response may not contain JSON.
            }

            throw new ApiError(
                errorData?.message ||
                getErrorMessage(response.status),
                {
                    status: response.status,
                    code: errorData?.code || "HTTP_ERROR",
                    fieldErrors: errorData?.fieldErrors || {},
                    outcomeUnknown:
                        isWrite && response.status >= 500
                }
            );
        }

        /* =========================
           4. Successful Response
        ========================= */

        if (
            response.status === 204 ||
            requestMethod === "HEAD"
        ) {
            return null;
        }

        if (responseType === "blob") {
            return await response.blob();
        }

        if (responseType === "text") {
            return await response.text();
        }

        try {
            return await response.json();
        } catch (error) {

            if (controller.signal.aborted) {
                throw error;
            }

            throw new ApiError(
                "The local application returned an unexpected response.",
                {
                    status: response.status,
                    code: "INVALID_RESPONSE",
                    outcomeUnknown: isWrite
                }
            );
        }

    } catch (error) {

        if (error instanceof ApiError) {
            throw error;
        }

        /* =========================
           5. Timeout Handling
        ========================= */

        if (timedOut) {

            throw new ApiError(
                isWrite
                    ? "The result is unknown. Check the record before trying again."
                    : "The local application took too long to respond. Please retry.",
                {
                    code: "REQUEST_TIMEOUT",
                    outcomeUnknown: isWrite
                }
            );
        }

        /* =========================
           6. Cancelled Requests
        ========================= */

        if (controller.signal.aborted) {

            throw new ApiError(
                isWrite
                    ? "The request was cancelled. Check the record before trying again."
                    : "Request cancelled.",
                {
                    code: "REQUEST_CANCELLED",
                    outcomeUnknown: isWrite
                }
            );
        }

        /* =========================
           7. Connection Failure
        ========================= */

        throw new ApiError(
            isWrite
                ? "Connection lost. The result is unknown. Check the record before retrying."
                : "Cannot reach the local Clean Laundry application.",
            {
                code: "CONNECTION_ERROR",
                outcomeUnknown: isWrite
            }
        );

    } finally {

        clearTimeout(timer);

        signal?.removeEventListener(
            "abort",
            abortRequest
        );
    }
}


/* =========================
   8. Friendly Error Messages
========================= */

function getErrorMessage(status) {

    switch (status) {

        case 400:
            return "Please check the entered details.";

        case 404:
            return "The requested record was not found.";

        case 409:
            return "This record has changed. Review the latest details before continuing.";

        case 500:
            return "The local application encountered an error.";

        case 503:
            return "The local application is temporarily unavailable.";

        default:
            return "Something went wrong. Please try again.";
    }
}


/* =========================
   9. GET Request
========================= */

export function get(path, options = {}) {

    return request(path, {
        ...options,
        method: "GET"
    });
}


/* =========================
   10. POST Request
========================= */

export function post(path, body, options = {}) {

    return request(path, {
        ...options,
        method: "POST",
        body
    });
}


/* =========================
   11. PUT Request
========================= */

export function put(path, body, options = {}) {

    return request(path, {
        ...options,
        method: "PUT",
        body
    });
}


/* =========================
   12. DELETE Request
========================= */

export function del(path, options = {}) {

    return request(path, {
        ...options,
        method: "DELETE"
    });
}


/* =========================
   13. Query Parameters
========================= */

export function buildQuery(params = {}) {

    const query = new URLSearchParams();

    for (const [key, value] of Object.entries(params)) {

        if (
            value !== undefined &&
            value !== null &&
            value !== ""
        ) {
            query.set(key, String(value));
        }
    }

    const queryString = query.toString();

    return queryString ? `?${queryString}` : "";
}