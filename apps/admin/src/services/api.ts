import axios, { type AxiosError } from "axios";
import { clearToken, getToken } from "../lib/auth.js";

export class HttpApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API ${status}`);
    this.name = "HttpApiError";
  }
}

export const http = axios.create({
  baseURL: "",
  headers: { "Content-Type": "application/json" },
});

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      clearToken();
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.assign("/login");
      }
    }
    return Promise.reject(error);
  },
);

export async function httpJson<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  try {
    const res = await http.request<T>({
      method,
      url: path,
      data: body,
    });
    return res.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      throw new HttpApiError(err.response.status, err.response.data);
    }
    throw err;
  }
}

export async function httpBlob(path: string): Promise<Blob> {
  try {
    const res = await http.get<ArrayBuffer>(path, { responseType: "arraybuffer" });
    const contentType = String(res.headers["content-type"] ?? "application/octet-stream");
    return new Blob([res.data], { type: contentType });
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      throw new HttpApiError(err.response.status, err.response.data);
    }
    throw err;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
