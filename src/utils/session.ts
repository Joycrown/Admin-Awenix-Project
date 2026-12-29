import axios, { AxiosHeaders, InternalAxiosRequestConfig } from "axios";

/**
 * Keeps API requests signed in. Access tokens are short-lived, so when the
 * backend answers 401 we get a new one and repeat the request once.
 */
const endpoint = import.meta.env.VITE_AWENIX_BACKEND_URL;

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

interface SessionHandlers {
  onRefreshed: (accessToken: string) => void;
  onExpired: () => void;
}

type RetriableConfig = InternalAxiosRequestConfig & { retried?: boolean };

let tokens: Tokens = { accessToken: "", refreshToken: "" };
let refreshing: Promise<string | null> | null = null;
let handlers: SessionHandlers = { onRefreshed: () => {}, onExpired: () => {} };

export const setSessionTokens = ({ accessToken, refreshToken }: Tokens) => {
  tokens = { accessToken, refreshToken };
};

export const setSessionHandlers = (next: SessionHandlers) => {
  handlers = next;
};

const isSignedRequest = (config: InternalAxiosRequestConfig) =>
  Boolean(config.url?.startsWith(endpoint)) &&
  AxiosHeaders.from(config.headers).has("Authorization");

const requestNewToken = async () => {
  const { refreshToken } = tokens;
  if (!refreshToken) return null;

  try {
    const res = await axios.post(
      `${endpoint}/token/refresh`,
      new URLSearchParams({ refresh_token: refreshToken })
    );
    // The user logged out, or in as someone else, while we were waiting
    if (tokens.refreshToken !== refreshToken) return null;

    tokens.accessToken = res.data.access_token;
    handlers.onRefreshed(tokens.accessToken);
    return tokens.accessToken;
  } catch (error) {
    // Only a rejected token ends the session. Being offline must not log anyone out.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const rejected = status === 400 || status === 401;
    if (rejected && tokens.refreshToken === refreshToken) handlers.onExpired();
    return null;
  }
};

const refreshAccessToken = () => {
  refreshing ??= requestNewToken().finally(() => {
    refreshing = null;
  });
  return refreshing;
};

/**
 * Ends the session on time even if the page is left open and idle. The server has the
 * final say, so a device with the wrong clock isn't logged out. Returns a clean-up function.
 */
export const watchSessionEnd = (endsAt: number) => {
  let checking = false;
  const check = async () => {
    if (checking || Date.now() < endsAt) return;
    checking = true;
    const stillValid = await refreshAccessToken();
    checking = false;
    if (stillValid) stop(); // This device's clock is ahead. Requests will notice the real end.
  };
  const stop = () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
  };
  // Phones pause timers in the background, so also check when the page is shown again
  const timer = setInterval(check, 30_000);
  document.addEventListener("visibilitychange", check);
  check();
  return stop;
};

axios.interceptors.request.use((config) => {
  if (tokens.accessToken && isSignedRequest(config)) {
    config.headers.set("Authorization", `Bearer ${tokens.accessToken}`);
  }
  return config;
});

axios.interceptors.response.use(undefined, async (error) => {
  const config: RetriableConfig | undefined = error.config;
  if (
    error.response?.status !== 401 ||
    !config ||
    config.retried ||
    !isSignedRequest(config)
  ) {
    throw error;
  }

  const usedToken = config.headers.get("Authorization");
  const alreadyRefreshed =
    tokens.accessToken !== "" && usedToken !== `Bearer ${tokens.accessToken}`;

  if (!alreadyRefreshed && !(await refreshAccessToken())) throw error;

  config.retried = true;
  return axios(config);
});
