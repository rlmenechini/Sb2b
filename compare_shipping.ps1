$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3NzI1NDk5NjcsInN1YiI6IjU1WGN3RUZMTFJVbnphSUcxZ3k2Y2NEZU9wOTMifQ.X-5gzcWV0kdn5mq1efp3d0fZ7ee9dVRPjkPB_BfqwW8"
$body = @{
    action         = "calculate"
    items          = @( @{ weight = 0.5; height = 10; width = 15; length = 20; quantity = 1 } )
    originZip      = "07033191"
    destinationZip = "01310-000"
    token          = $TOKEN
    totalValue     = 100
} | ConvertTo-Json

"--- STAGING ---"
$anon_stg = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuZnR3a2xoeGtuYnJuY2V6d2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE1OTYwMTMsImV4cCI6MjA4NzE3MjAxM30.OdUvPkgHr_aH6FEp0WOY0z3HbbvcifqPcXitmdGyhmY"
Invoke-RestMethod -Uri "https://cnftwklhxknbrncezwgi.supabase.co/functions/v1/calculate-shipping" -Method Post -Headers @{"Authorization" = "Bearer $anon_stg" } -Body $body | % { $_.name }

"--- PRODUCTION ---"
$anon_prd = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2aWR0ZHFwaGV2enhicGJrYWRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3MzMyMTcsImV4cCI6MjA4NjMwOTIxN30.KFT6tRunlVxwfs1K-qvkSa0YgWJ68ED4sT2dzzM0r2s"
Invoke-RestMethod -Uri "https://kvidtdqphevzxbpbkadq.supabase.co/functions/v1/calculate-shipping" -Method Post -Headers @{"Authorization" = "Bearer $anon_prd" } -Body $body | % { $_.name }
