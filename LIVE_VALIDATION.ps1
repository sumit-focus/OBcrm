# LIVE SYSTEM VALIDATION CHECKLIST

## Execute AFTER both backend and frontend are deployed

## 1. LIVE URL CONFIGURATION
**Replace these with actual deployed URLs:**
- Backend: https://your-backend-service.onrender.com
- Frontend: https://your-frontend-domain.vercel.app

## 2. CRITICAL USER WORKFLOW TEST

### 2.1 Login Test
```powershell
$frontendUrl = "https://your-frontend-domain.vercel.app"
$backendUrl = "https://your-backend-service.onrender.com"

# Test login via backend API
$loginBody = '{"email":"tenant.admin@trusteducationdemo.com","password":"Trust@2026!"}'
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" -Method POST -ContentType "application/json" -Body $loginBody
    Write-Host "✅ LIVE Login: $($response.success)"
    $token = $response.data.token
} catch {
    Write-Host "❌ LIVE Login Failed: $($_.Exception.Message)"
    exit
}
```

### 2.2 Dashboard Load Test
```powershell
$headers = @{"Authorization"="Bearer $token"}
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/dashboard/stats" -Method GET -Headers $headers
    Write-Host "✅ LIVE Dashboard: $($response.success)"
    Write-Host "✅ Data Retrieved: $($response.data.leadsCount) leads"
} catch {
    Write-Host "❌ LIVE Dashboard Failed: $($_.Exception.Message)"
}
```

### 2.3 Lead Creation Test
```powershell
$uniquePhone = "+1$(Get-Random -Minimum 2000000000 -Maximum 9999999999)"
$uniqueEmail = "live-test-$(Get-Random -Minimum 1000 -Maximum 9999)@test.com"
$leadBody = @{
    name = "Live Test User"
    email = $uniqueEmail
    mobile = $uniquePhone
    interestedFor = "Live Test Course"
    courseLevel = "Live Test Level"
    stream = "Live Test Stream"
    branchName = "Live Test Branch"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/leads" -Method POST -Headers $headers -ContentType "application/json" -Body $leadBody
    Write-Host "✅ LIVE Lead Creation: $($response.success)"
    $leadId = $response.data.lead._id
    Write-Host "✅ Lead ID: $leadId"
} catch {
    Write-Host "❌ LIVE Lead Creation Failed: $($_.Exception.Message)"
}
```

### 2.4 Lead Assignment Test
```powershell
$assignBody = @{assignedCounsellor = "test-counsellor"} | ConvertTo-Json
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/leads/$leadId" -Method PUT -Headers $headers -ContentType "application/json" -Body $assignBody
    Write-Host "✅ LIVE Lead Assignment: $($response.success)"
} catch {
    Write-Host "❌ LIVE Lead Assignment Failed: $($_.Exception.Message)"
}
```

### 2.5 Follow-up Creation Test
```powershell
$follwupBody = @{
    leadId = $leadId
    scheduledAt = (Get-Date).AddDays(1).ToString("yyyy-MM-ddTHH:mm:ss")
    type = "phone_call"
    notes = "Live test follow-up"
    priority = "normal"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/follow-ups" -Method POST -Headers $headers -ContentType "application/json" -Body $follwupBody
    Write-Host "✅ LIVE Follow-up Creation: $($response.success)"
    $followUpId = $response.data.followUp._id
} catch {
    Write-Host "❌ LIVE Follow-up Creation Failed: $($_.Exception.Message)"
}
```

### 2.6 Follow-up Completion Test
```powershell
$completeBody = @{completionNotes = "Live test completion"} | ConvertTo-Json
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/leads/$leadId/followups/$followUpId/complete" -Method PATCH -Headers $headers -ContentType "application/json" -Body $completeBody
    Write-Host "✅ LIVE Follow-up Completion: $($response.success)"
} catch {
    Write-Host "❌ LIVE Follow-up Completion Failed: $($_.Exception.Message)"
}
```

### 2.7 Logout Test
```powershell
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/logout" -Method POST -Headers $headers
    Write-Host "✅ LIVE Logout: $($response.success)"
} catch {
    Write-Host "❌ LIVE Logout Failed: $($_.Exception.Message)"
}
```

## 3. FRONTEND VALIDATION

### 3.1 Frontend Load Test
```powershell
try {
    $response = Invoke-WebRequest -Uri $frontendUrl -Method GET
    Write-Host "✅ Frontend Load: Status $($response.StatusCode)"
    Write-Host "✅ Content Length: $($response.Content.Length) chars"
} catch {
    Write-Host "❌ Frontend Load Failed: $($_.Exception.Message)"
}
```

### 3.2 Frontend Login Test
```powershell
# Test login page accessibility
try {
    $response = Invoke-WebRequest -Uri "$frontendUrl/login" -Method GET
    Write-Host "✅ Login Page: Status $($response.StatusCode)"
} catch {
    Write-Host "❌ Login Page Failed: $($_.Exception.Message)"
}
```

## 4. ERROR MONITORING TEST
```powershell
# Test error monitoring endpoint
try {
    $response = Invoke-RestMethod -Uri "$backendUrl/api/monitoring/errors" -Method GET -Headers $headers
    Write-Host "✅ Error Monitoring: $($response.success)"
    Write-Host "✅ Error Count: $($response.data.total)"
} catch {
    Write-Host "❌ Error Monitoring Failed: $($_.Exception.Message)"
}
```

## 5. SUCCESS CRITERIA

✅ SYSTEM IS LIVE when ALL pass:
- Login works on live backend
- Dashboard loads with real data
- Lead creation succeeds
- Lead assignment works
- Follow-up creation/completion works
- Logout works
- Frontend loads without errors
- Error monitoring functional

## 6. FAILURE ACTIONS

If any test fails:
1. Check backend logs in Render dashboard
2. Check frontend logs in Vercel dashboard
3. Verify environment variables
4. Check database connectivity
5. Fix issue and redeploy
6. Re-run validation checklist
