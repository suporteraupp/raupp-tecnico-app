import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('ERRO SUPABASE: Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ambiente.');
} else if (SUPABASE_ANON_KEY.startsWith('sb_secret_')) {
  console.error('ERRO SUPABASE: Não utilize uma chave secreta (sb_secret_*) no navegador. Utilize a chave Publishable ou anon public.');
}

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY || 'missing-anon-key'
);

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.startsWith('sb_secret_')
);

export const formatAuthUser = (supabaseUser) => {
  if (!supabaseUser) return null;
  const displayName =
    supabaseUser.user_metadata?.nome ||
    supabaseUser.user_metadata?.full_name ||
    supabaseUser.email?.split('@')[0] ||
    'Técnico';

  return {
    id: supabaseUser.id,
    nome: displayName,
    email: supabaseUser.email || ''
  };
};

export const clearLegacyAuthStorage = () => {
  try {
    localStorage.removeItem('raupp_tech_token');
    localStorage.removeItem('raupp_tech_user');
  } catch {
    // Ignora falha de acesso ao localStorage
  }
};

export const ensureAuthSession = async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
  } catch (err) {
    console.warn('Erro ao verificar sessão Supabase:', err);
    return null;
  }
};
