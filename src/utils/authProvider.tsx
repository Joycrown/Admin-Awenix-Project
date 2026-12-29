/* eslint-disable @typescript-eslint/no-explicit-any */
import { createContext, useState, useEffect, useCallback } from "react";
import { useCookies } from "react-cookie";
import { toast } from "react-toastify";
import { userProps } from "./interface";
import { parseJwt } from "./parser";
import { setSessionHandlers, setSessionTokens, watchSessionEnd } from "./session";

const COOKIE_NAME = "awenix_profiler_admin";
// No expiry date, so closing the browser logs staff out
const COOKIE_OPTIONS = { path: "/" };

const signedOutUser: userProps = {
  id: "",
  accessToken: "",
  name: "",
  refreshToken: "",
  userType: "",
  isLogged: false,
};

// Create a new context object
export const AuthContext = createContext({
  user: signedOutUser,
  setUser: (value: userProps) => {
    () => value;
  },
});

// Provider component to wrap your application
export const AuthProvider = ({ children }: any) => {
  const [cookies, setCookie] = useCookies([COOKIE_NAME]);

  // Initialize context state from cookie or default value
  const [user, setUserState] = useState<userProps>(() => {
    const initialUser = cookies[COOKIE_NAME] || signedOutUser;
    setSessionTokens(initialUser);
    return initialUser;
  });

  const setUser = useCallback(
    (value: userProps) => {
      setSessionTokens(value);
      setCookie(COOKIE_NAME, value, COOKIE_OPTIONS);
      setUserState(value);
    },
    [setCookie]
  );

  useEffect(() => {
    setSessionHandlers({
      // Requests pick up the new token by themselves. Only the cookie is updated,
      // because changing `user` would reload pages and reset half-filled forms.
      onRefreshed: (accessToken) =>
        setCookie(COOKIE_NAME, { ...user, accessToken }, COOKIE_OPTIONS),
      onExpired: () => {
        toast.error("Please login again...");
        setUser(signedOutUser);
      },
    });
  }, [user, setCookie, setUser]);

  useEffect(() => {
    const expiry = parseJwt(user.refreshToken)?.exp;
    if (expiry) return watchSessionEnd(expiry * 1000);
  }, [user.refreshToken]);

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};
