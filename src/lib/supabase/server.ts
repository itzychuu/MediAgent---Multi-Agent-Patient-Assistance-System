import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

function isPlaceholderSupabaseUrl(url: string): boolean {
  return (
    url.includes("your-project-id.supabase.co") ||
    url.includes("placeholder")
  );
}

export async function createClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing Supabase configuration. Please ensure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set in .env.local."
    );
  }

  if (isPlaceholderSupabaseUrl(supabaseUrl)) {
    throw new Error(
      "Supabase URL is still set to the placeholder value (your-project-id.supabase.co). Please set your real NEXT_PUBLIC_SUPABASE_URL in .env.local and restart the dev server."
    );
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if middleware is refreshing sessions.
        }
      },
    },
  });
}
