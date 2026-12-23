"use client";

import { useEffect } from "react";

export default function AuthSession() {
  useEffect(() => {
    const onExpired = () => {
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    };
    window.addEventListener("lexiai:auth-expired", onExpired);
    return () => window.removeEventListener("lexiai:auth-expired", onExpired);
  }, []);

  return null;
}
