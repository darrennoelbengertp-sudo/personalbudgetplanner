
window.WEALTH_CONFIG = {
  SUPABASE_URL: "https://sjewhlcyuyfxfloepqem.supabase.co",

  // Your Supabase publishable key
  SUPABASE_ANON_KEY: "sb_publishable_TCuDSIRIQwVHZiH-8stqWQ_TcUebJZB",

  RECEIPT_BUCKET: "receipts"
};

if (!window.supabase || !window.supabase.createClient) {
  throw new Error("Supabase library failed to load.");
}

window.db = window.supabase.createClient(
  window.WEALTH_CONFIG.SUPABASE_URL,
  window.WEALTH_CONFIG.SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
