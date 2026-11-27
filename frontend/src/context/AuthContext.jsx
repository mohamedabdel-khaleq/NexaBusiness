import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getCurrentUser } from "../services/auth.service";

const AuthContext = createContext(null);

const getStoredToken = () =>
  localStorage.getItem("token") || sessionStorage.getItem("token");

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(getStoredToken);
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()));
  const [verificationError, setVerificationError] = useState(false);
  const [verificationAttempt, setVerificationAttempt] = useState(0);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    let isCurrent = true;

    getCurrentUser(token)
      .then(({ user: currentUser }) => {
        if (isCurrent) {
          setUser(currentUser);
          setVerificationError(false);
        }
      })
      .catch((error) => {
        if (!isCurrent) {
          return;
        }

        if (error.response?.status === 401) {
          setUser(null);
          setVerificationError(false);
          localStorage.removeItem("token");
          sessionStorage.removeItem("token");
          setToken(null);
        } else {
          setVerificationError(true);
        }
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [token, verificationAttempt]);

  const updateUser = useCallback((updates) => {
    setUser((currentUser) =>
      currentUser ? { ...currentUser, ...updates } : currentUser
    );
  }, []);

  const retryAuthentication = useCallback(() => {
    if (!token) {
      return;
    }

    setVerificationError(false);
    setIsLoading(true);
    setVerificationAttempt((attempt) => attempt + 1);
  }, [token]);

  const login = (userData, accessToken, rememberMe) => {
    const storage = rememberMe ? localStorage : sessionStorage;
    const otherStorage = rememberMe ? sessionStorage : localStorage;

    otherStorage.removeItem("token");
    storage.setItem("token", accessToken);

    setToken(accessToken);
    setUser(userData);
    setVerificationError(false);
    setIsLoading(false);
  };

  const logout = () => {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");

    setToken(null);
    setUser(null);
    setVerificationError(false);
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        verificationError,
        login,
        logout,
        updateUser,
        retryAuthentication,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Keep the hook beside its provider for existing imports.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
