$body = @{
    task = "Explain competitor research means in two sentences."
} | ConvertTo-Json

Invoke-RestMethod `
    -Uri "http://localhost:3000/api/ai/test" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body `
    -TimeoutSec 20
