// D&D Parfums · gestión de usuarios (crear administrador inicial, crear/quitar usuarios, cambiar contraseñas).
// Comparte el proyecto Supabase de Alfonsos: usa tablas propias (ddp_profiles, ddp_records).
// El código de configuración está en la tabla privada ddp_private (no está en este repositorio).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const action = String(body.action || "");
    const adminCount = async () => {
      const { count } = await admin.from("ddp_profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
      return count ?? 0;
    };
    // Si el correo ya tiene cuenta (por ejemplo, en Alfonsos), se comprueba su contraseña y solo se le da el rol en D&D.
    const existingId = async (email: string, password: string) => {
      const pub = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await pub.auth.signInWithPassword({ email, password });
      return error || !data.user ? null : data.user.id;
    };
    const createWithRole = async (email: string, password: string, role: string) => {
      let id: string | null = null, created = false;
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (data?.user) { id = data.user.id; created = true; }
      else if (error && /already|registered|exists/i.test(error.message)) {
        id = await existingId(email, password);
        if (!id) return reply({ error: "Ese correo ya tiene cuenta. Escribe su contraseña actual." }, 400);
      } else return reply({ error: error?.message || "No se pudo crear el usuario." }, 400);
      const ins = await admin.from("ddp_profiles").upsert({ id, email, role });
      if (ins.error) {
        if (created) await admin.auth.admin.deleteUser(id!);
        return reply({ error: "No se pudo asignar el rol." }, 500);
      }
      return reply({ ok: true });
    };

    if (action === "status") return reply({ needsSetup: (await adminCount()) === 0 });

    if (action === "setup") {
      if ((await adminCount()) > 0) return reply({ error: "Ya existe un administrador." }, 403);
      const sc = await admin.from("ddp_private").select("v").eq("k", "setup_code").maybeSingle();
      const code = String(sc.data?.v || "").trim().toUpperCase();
      if (!code || String(body.code || "").trim().toUpperCase() !== code) return reply({ error: "Código de configuración incorrecto." }, 403);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!validEmail(email)) return reply({ error: "Correo no válido." }, 400);
      if (password.length < 8) return reply({ error: "La contraseña debe tener al menos 8 caracteres." }, 400);
      return await createWithRole(email, password, "admin");
    }

    // Desde aquí, solo administradores
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return reply({ error: "Inicia sesión." }, 401);
    const me = await admin.from("ddp_profiles").select("role").eq("id", u.user.id).maybeSingle();
    if (me.data?.role !== "admin") return reply({ error: "Solo el administrador puede hacer esto." }, 403);

    if (action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!validEmail(email)) return reply({ error: "Correo no válido." }, 400);
      if (password.length < 8) return reply({ error: "La contraseña debe tener al menos 8 caracteres." }, 400);
      return await createWithRole(email, password, body.role === "admin" ? "admin" : "seller");
    }
    if (action === "remove") {
      const id = String(body.user_id || "");
      if (!id || id === u.user.id) return reply({ error: "No puedes quitarte a ti mismo." }, 400);
      const { error } = await admin.from("ddp_profiles").delete().eq("id", id);
      if (error) return reply({ error: error.message }, 400);
      // Solo se borra la cuenta si no la usa también Alfonsos
      const alf = await admin.from("profiles").select("id").eq("id", id).maybeSingle();
      if (!alf.data) await admin.auth.admin.deleteUser(id);
      return reply({ ok: true });
    }
    if (action === "setpass") {
      const id = String(body.user_id || "");
      const password = String(body.password || "");
      if (!id) return reply({ error: "Falta el usuario." }, 400);
      if (password.length < 8) return reply({ error: "La contraseña debe tener al menos 8 caracteres." }, 400);
      const mine = await admin.from("ddp_profiles").select("id").eq("id", id).maybeSingle();
      if (!mine.data) return reply({ error: "Ese usuario no es de D&D Parfums." }, 404);
      const alf = await admin.from("profiles").select("id").eq("id", id).maybeSingle();
      if (alf.data) return reply({ error: "Esta cuenta también se usa en Alfonsos: cambia su contraseña desde allí." }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      return error ? reply({ error: error.message }, 400) : reply({ ok: true });
    }
    return reply({ error: "Acción desconocida." }, 400);
  } catch (_e) {
    return reply({ error: "Error del servidor." }, 500);
  }
});
