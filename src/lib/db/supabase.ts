import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function isRealEnvValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.includes("tu-proyecto.supabase.co")) return false;
  if (trimmed.startsWith("tu-")) return false;
  return true;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return isRealEnvValue(url) && isRealEnvValue(key);
}

let cachedClient: SupabaseClient | null = null;

/**
 * Devuelve el cliente de Supabase usando service_role en el servidor (o anon key como respaldo).
 * Retorna `null` cuando las variables de entorno aún no están configuradas, activando el
 * repositorio local persistente en `/tmp/aula-granola-state.json`.
 */
export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )!.trim();

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}
