export const local = document.documentElement.dataset.mode === "local";
export type Model = { model: string; remote: boolean; hostname: string };
const headers = { "Content-Type": "application/json", "X-Local-App": "recallmint" };
export const modelInfo = async (): Promise<Model | null> => {
  if (!local) return null;
  const r = await fetch("./api/model", { headers, redirect: "error" });
  if (!r.ok) return null;
  const info = await r.json();
  return info.model ? info : null;
};
export async function assist<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  if (!local) throw new Error("A local installation is required.");
  const res = await fetch("./api/assist", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data as T;
}
export function save(name: string, text: string, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export async function read(file: File, max = 8000000) {
  if (file.size > max) throw new Error("File too large · 文件过大");
  return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");
