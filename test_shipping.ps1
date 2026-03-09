
$url = "https://cnftwklhxknbrncezwgi.supabase.co/functions/v1/calculate-shipping"
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNuZnR3a2xoeGtuYnJuY2V6d2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE1OTYwMTMsImV4cCI6MjA4NzE3MjAxM30.OdUvPkgHr_aH6FEp0WOY0z3HbbvcifqPcXitmdGyhmY"
# Updated Token (same as production)
$sf_token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3NzI1NDk5NjcsInN1YiI6IjU1WGN3RUZMTFJVbnphSUcxZ3k2Y2NEZU9wOTMifQ.X-5gzcWV0kdn5mq1efp3d0fZ7ee9dVRPjkPB_BfqwW8"

$body = @{
    action         = "calculate"
    token          = $sf_token
    originZip      = "07033191"
    destinationZip = "07033000"
    totalValue     = 100
    items          = @(
        @{
            quantity = 1
            weight   = 0.5
            height   = 10
            width    = 15
            length   = 20
        }
    )
} | ConvertTo-Json -Depth 10

Invoke-RestMethod -Uri $url -Method Post -Headers @{
    "Authorization" = "Bearer $token"
    "Content-Type"  = "application/json"
} -Body $body | ConvertTo-Json -Depth 10
