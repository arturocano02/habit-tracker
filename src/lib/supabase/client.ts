import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

declare global {
  // eslint-disable-next-line no-var
  var __supabaseClient: ReturnType<typeof createClient<Database>> | undefined;
}

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY,
);

export const getSupabaseBrowserClient = () => {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase client missing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }

  if (!globalThis.__supabaseClient) {
    globalThis.__supabaseClient = createClient<Database>(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
        },
      },
    );
  }

  return globalThis.__supabaseClient;
};

