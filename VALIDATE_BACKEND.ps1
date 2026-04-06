param(
  [Parameter(Mandatory=$false)]
  [string]$Email = "tenant.admin@trusteducationdemo.com",
  
  [Parameter(Mandatory=$false)]
  [string]$Password = "Trust@2026!",
  
  [Parameter(Mandatory=$false)]
  [string]$BaseUrl = "http://localhost:5001"
)

# BACKEND DEPLOYMENT VALIDATION SCRIPT (Secure - uses parameters)

# 1. Health Check Validation
$healthUrl = "$BaseUrl/health"
try {
    $response = Invoke-RestMethod -Uri $healthUrl -Method GET
    Write-Host "✅ Health Check: Status $($response.status)"
    Write-Host "✅ MongoDB: $($response.mongo)"
    Write-Host "✅ Uptime: $($response.uptime)ms"
}
catch {
    Write-Host "❌ Health Check Failed: $($_.Exception.Message)"
}

# 2. Login API Validation
$loginUrl = "$BaseUrl/api/auth/login"
$loginBody = @{email = $Email; password = $Password} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri $loginUrl -Method POST -ContentType "application/json" -Body $loginBody
    Write-Host "✅ Login API: $($response.success)"
    Write-Host "✅ Token Received: $(-not [string]::IsNullOrEmpty($response.data.token))"
}
catch {
    Write-Host "❌ Login API Failed: $($_.Exception.Message)"
}

# 3. Follow-ups API Validation
# First get token
$loginResponse = Invoke-RestMethod -Uri $loginUrl -Method POST -ContentType "application/json" -Body $loginBody
$token = $loginResponse.data.token
$headers = @{"Authorization" = "Bearer $token" }

$followupsUrl = "$baseUrl/api/follow-ups"
try {
    $response = Invoke-RestMethod -Uri $followupsUrl -Method GET -Headers $headers
    Write-Host "✅ Follow-ups API: $($response.success)"
    Write-Host "✅ Total Follow-ups: $($response.data.total)"
}
catch {
    Write-Host "❌ Follow-ups API Failed: $($_.Exception.Message)"
}

# 4. Error Monitoring Validation
$monitoringUrl = "$baseUrl/api/monitoring/errors"
try {
    $response = Invoke-RestMethod -Uri $monitoringUrl -Method GET -Headers $headers
    Write-Host "✅ Error Monitoring: $($response.success)"
    Write-Host "✅ Error Count: $($response.data.total)"
}
catch {
    Write-Host "❌ Error Monitoring Failed: $($_.Exception.Message)"
}

# 5. Full API Suite Test
$baseUrl = "http://localhost:5001"
$token = (Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method POST -ContentType "application/json" -Body $loginBody).data.token
$headers = @{"Authorization" = "Bearer $token" }

$tests = @(
    @{name = "Dashboard"; url = "$baseUrl/api/dashboard/stats" },
    @{name = "Leads"; url = "$baseUrl/api/leads" },
    @{name = "Follow-ups"; url = "$baseUrl/api/follow-ups" },
    @{name = "Students"; url = "$baseUrl/api/students" },
    @{name = "Error Monitoring"; url = "$baseUrl/api/monitoring/errors" }
)

foreach ($test in $tests) {
    try {
        $response = Invoke-RestMethod -Uri $test.url -Method GET -Headers $headers
        Write-Host "✅ $($test.name): $($response.success)"
    }
    catch {
        Write-Host "❌ $($test.name): $($_.Exception.Message)"
    }
}

# 6. DEPLOYMENT SUCCESS CRITERIA
Write-Host "✅ Backend is LIVE when ALL pass:"
Write-Host "- Health endpoint returns 200 + valid JSON"
Write-Host "- Login API works with demo credentials"
Write-Host "- All CRUD APIs accessible"
Write-Host "- Error monitoring functional"
Write-Host "- No 500 errors in logs"
Write-Host "- Response time < 2 seconds"

# FAILURE ACTIONS (single block)
Write-Host "`n❌ FAILURE ACTIONS:"
Write-Host "1. Check Render dashboard logs"
Write-Host "2. Verify environment variables"
Write-Host "3. Check MongoDB connection"
Write-Host "4. Restart service if needed"
Write-Host "5. Re-run validation script: .\VALIDATE_BACKEND.ps1 -BaseUrl 'your-url'"
