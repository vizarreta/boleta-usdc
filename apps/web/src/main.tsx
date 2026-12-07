import { QueryClient, QueryClientProvider, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { request } from "./api.ts";
import type { Session } from "./api.ts";
import { Dashboard } from "./Dashboard.tsx";
import { Pay } from "./Pay.tsx";
import "./styles.css";

function Console() {
  const [session, setSession] = useState<Session>();
  const client = useQueryClient();
  const logout = useCallback(() => {
    setSession(undefined);
    client.clear();
  }, [client]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(logout, session.expiresIn * 1000);
    return () => clearTimeout(timer);
  }, [logout, session]);

  const login = useMutation({
    mutationFn: (body: { username: string; password: string }) => request<Session>("/auth/login", { body }),
    onSuccess: (fresh) => {
      setSession(fresh);
      login.reset();
    },
  });

  if (session) return <Dashboard session={session} onExit={logout} />;
  return <section className="card mx-auto max-w-md">
    <h1>Iniciar sesión</h1>
    <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      login.mutate({ username: String(fields.get("username")), password: String(fields.get("password")) });
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
    }}>
      <label>Usuario<input name="username" autoComplete="username" required minLength={3} maxLength={64} /></label>
      <label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
      <button disabled={login.isPending}>{login.isPending ? "Ingresando…" : "Ingresar"}</button>
      {login.error && <p role="alert">{login.error.message}</p>}
    </form>
  </section>;
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const search = new URLSearchParams(location.search);
const destination = search.get("pay");
const root = document.getElementById("root");
if (!root) throw new Error("No se encontró la raíz de la interfaz.");

createRoot(root).render(<QueryClientProvider client={queryClient}>
  <header className="shell masthead">
    <a className="brand" href={location.pathname}>Boleta-USDC</a>
    <span>Stellar Testnet</span>
  </header>
  <main className="shell content">
    {destination === null ? <Console /> : <Pay destination={destination} name={search.get("name") ?? ""} />}
  </main>
</QueryClientProvider>);
