import { DEMO_MODE } from "./mode.js";
import { get, post, put, buildQuery } from "./http.js";
import { demoRequest } from "./demo.js";

export async function read(path, params = {}, signal) {
    if (DEMO_MODE) return demoRequest("GET", path, params);
    return get(path + buildQuery(params), { signal });
}
export async function write(path, body = {}, method = "POST") {
    if (DEMO_MODE) return demoRequest(method, path, body);
    return method === "PUT" ? put(path, body) : post(path, body);
}
export function download(path, params = {}) {
    return "/api" + path + buildQuery(params);
}
