export type ProviderKey = "muse" | "manus";
export type Provider = {
  key: ProviderKey;
  name: string;
  color: string;
  site: string;
  base: string;
  keyHint: string;
  keyUrl: string;
  image: boolean;
  video: boolean;
  durations: number[];
  ratios: string[];
  note?: string;
  login: boolean; // butuh login username/password (Muse) selain API key
};

export const PROVIDERS: Provider[] = [
  {
    key: "muse", name: "Muse AI (Meta)", color: "#1e6bff", site: "https://www.meta.ai",
    base: "https://api.meta.ai/v1", keyHint: "Kunci API Muse (MODEL_API_KEY) dari dev.meta.ai setelah login akun Muse Anda", keyUrl: "https://dev.meta.ai",
    image: true, video: true, durations: [5, 10, 15, 30], ratios: ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"],
    note: "Login akun Muse dipakai untuk membuka akun & mengambil kunci API. Generate memakai kunci API akun Muse Anda.",
    login: true,
  },
  {
    key: "manus", name: "Manus", color: "#5b5bd6", site: "https://manus.im",
    base: "https://api.manus.ai", keyHint: "Manus API key (Settings → API di manus.im)", keyUrl: "https://manus.im/app?settings=api",
    image: true, video: true, durations: [5, 10, 15, 30], ratios: ["9:16", "16:9", "1:1"],
    note: "Cukup API key. Agen Manus membuat hasil (biasanya 2-10 menit, memakai kredit akun Manus).",
    login: false,
  },
];
export const getProvider = (k: string) => PROVIDERS.find((p) => p.key === k);
