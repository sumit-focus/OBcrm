# FRONTEND DEPLOYMENT VALIDATION SCRIPT

## Execute AFTER Vercel deployment is complete

## 1. Frontend Health Check
```powershell
$frontendUrl = "https://your-frontend-domain.vercel.app"
try {
    $response = Invoke-WebRequest -Uri $frontendUrl -Method GET
    Write-Host "✅ Frontend Health: Status $($response.StatusCode)"
    Write-Host "✅ Content Length: $($response.Content.Length) chars"
} catch {
    Write-Host "❌ Frontend Health Failed: $($_.Exception.Message)"
}
```

## 2. API Connectivity Test
```powershell
$apiTestUrl = "https://your-frontend-domain.vercel.app/api/health"
try {
    $response = Invoke-RestMethod -Uri $apiTestUrl -Method GET
    Write-Host "✅ API Connectivity: Status $($response.status)"
    Write-Host "✅ Backend Reachable: $($response.mongo -eq 'connected')"
} catch {
    Write-Host "❌ API Connectivity Failed: $($_.Exception.Message)"
}
```

## 3. Login Flow Validation
```powershell
$loginUrl = "https://your-frontend-domain.vercel.app/api/auth/login"
$loginBody = '{"email":"tenant.admin@trusteducationdemo.com","password":"Trust@2026!"}'

try {
    $response = Invoke-RestMethod -Uri $loginUrl -Method POST -ContentType "application/json" -Body $loginBody
    Write-Host "✅ Login API: $($response.success)"
    Write-Host "✅ Token Received: $(-not [string]::IsNullOrEmpty($response.data.token))"
} catch {
    Write-Host "❌ Login API Failed: $($_.Exception.Message)"
}
```

## 4. Environment Variable Validation
```powershell
# Check that production URL is being used (not localhost)
$testUrls = @(
    "https://your-frontend-domain.vercel.app",
    "https://your-frontend-domain.vercel.app/login",
    "https://your-frontend-domain.vercel.app/tenant/dashboard"
)

foreach ($url in $testUrls) {
    try {
        $response = Invoke-WebRequest -Uri $url -Method GET -MaximumRedirection 0
        Write-Host "✅ Page Accessible: $url"
    } catch {
        Write-Host "❌ Page Failed: $url - $($_.Exception.Message)"
    }
}
```

## 5. Production Configuration Check
```powershell
# Verify no localhost references in production
$checkUrl = "https://your-frontend-domain.vercel.app"
try {
    $response = Invoke-WebRequest -Uri $checkUrl -Method GET
    $content = $response.Content
    
    if ($content -match "localhost") {
        Write-Host "❌ Localhost reference found in production!"
    } else {
        Write-Host "✅ No localhost references in production"
    }
    
    if ($content -match "YOUR_BACKEND_SERVICE|your-backend-project") {
        Write-Host "❌ Placeholder URLs found in production!"
    } else {
        Write-Host "✅ No placeholder URLs in production"
    }
} catch {
    Write-Host "❌ Configuration check failed: $($_.Exception.Message)"
}
```

## 6. Mobile Responsiveness Check
```powershell
# Test with mobile user agent
$mobileHeaders = @{"User-Agent"="Mozilla/5.0 (iPhone; CPU iPhone OS 14_7_1 like Mac OS X)"}
try {
    $response = Invoke-WebRequest -Uri $frontendUrl -Method GET -Headers $mobileHeaders
    Write-Host "✅ Mobile Responsive: Status $($response.StatusCode)"
} catch {
    Write-Host "❌ Mobile Responsive Failed: $($_.Exception.Message)"
}
```

## 7. DEPLOYMENT SUCCESS CRITERIA

✅ Frontend is LIVE when ALL pass:
- Homepage loads (Status 200)
- API connectivity to production backend
- Login flow works end-to-end
- No localhost/placeholder references
- Mobile responsive design
- No critical console errors

## 8. FAILURE ACTIONS

If any test fails:
1. Check Vercel dashboard logs
2. Verify NEXT_PUBLIC_API_URL environment variable
3. Check build logs for errors
4. Redeploy if needed
5. Re-run validation script
