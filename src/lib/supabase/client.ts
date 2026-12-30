import { createBrowserClient } from "@supabase/ssr";

function isPlaceholderSupabaseUrl(url: string): boolean {
  return (
    url.includes("your-project-id.supabase.co") ||
    url.includes("placeholder")
  );
}

export function createClient() {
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

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
