$SUPABASE_URL = "https://kvidtdqphevzxbpbkadq.supabase.co"
$SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2aWR0ZHFwaGV2enhicGJrYWRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3MzMyMTcsImV4cCI6MjA4NjMwOTIxN30.KFT6tRunlVxwfs1K-qvkSa0YgWJ68ED4sT2dzzM0r2s"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3NzI1NDk5NjcsInN1YiI6IjU1WGN3RUZMTFJVbnphSUcxZ3k2Y2NEZU9wOTMifQ.X-5gzcWV0kdn5mq1efp3d0fZ7ee9dVRPjkPB_BfqwW8"

$body = @{
    action         = "calculate"
    items          = @(
        @{ weight = 0.5; height = 10; width = 15; length = 20; quantity = 1 }
    )
    originZip      = "07033191"
    destinationZip = "01310-000"
    token          = $TOKEN
    totalValue     = 100
} | ConvertTo-Json

$res = Invoke-WebRequest -Uri "$SUPABASE_URL/functions/v1/calculate-shipping" `
    -Method Post `
    -Headers @{ 
    "Authorization" = "Bearer $SUPABASE_ANON_KEY"
    "Content-Type"  = "application/json"
} `
    -Body $body

$res.Content | Out-File "c:\Users\rlmenechini\Downloads\Projeto_onbio\Onbio\prod_shipping_res.json"
