import { request } from "../api";

/** Access management always uses the existing HttpOnly browser session. */
export const accessRequest = <T>(path: string, method = "GET", body?: unknown) =>
  request<T>(method, `/access${path}`, body);
