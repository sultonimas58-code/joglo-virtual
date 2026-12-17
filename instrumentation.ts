export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { applyProxy } = await import("./lib/net");
    applyProxy();
    const { startWorker } = await import("./lib/worker");
    startWorker();
  }
}
