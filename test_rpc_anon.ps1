$SUPABASE_URL = "https://kvidtdqphevzxbpbkadq.supabase.co"
$SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2aWR0ZHFwaGV2enhicGJrYWRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3MzMyMTcsImV4cCI6MjA4NjMwOTIxN30.KFT6tRunlVxwfs1K-qvkSa0YgWJ68ED4sT2dzzM0r2s"

Invoke-RestMethod -Uri "$SUPABASE_URL/rest/v1/rpc/get_logistics_config_safely" `
    -Method Post `
    -Headers @{ 
    "apikey"        = $SUPABASE_ANON_KEY
    "Authorization" = "Bearer $SUPABASE_ANON_KEY"
} | ConvertTo-Json
