# FIRST USER ONBOARDING SCRIPT

## Execute on LIVE system (replace URLs with actual deployed URLs)

## 1. SYSTEM CONFIGURATION
$frontendUrl = "https://your-frontend-domain.vercel.app"
$backendUrl = "https://your-backend-service.onrender.com"

## 2. TEST TENANT/USER CREATION

### 2.1 Create Test Tenant
```powershell
$tenantBody = @{
    name = "Test Education Center"
    email = "admin@testcenter.com"
    phone = "+1234567890"
    address = "123 Test Street, Test City"
    subscriptionType = "premium"
    status = "active"
} | ConvertTo-Json

try {
    # First login as super admin to create tenant
    $adminLogin = @{
        email = "super.admin@trusteducationdemo.com"
        password = "Trust@2026!"
    } | ConvertTo-Json
    
    $adminResponse = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" -Method POST -ContentType "application/json" -Body $adminLogin
    $adminToken = $adminResponse.data.token
    $adminHeaders = @{"Authorization"="Bearer $adminToken"}
    
    # Create tenant
    $tenantResponse = Invoke-RestMethod -Uri "$backendUrl/api/companies" -Method POST -Headers $adminHeaders -ContentType "application/json" -Body $tenantBody
    Write-Host "✅ Test Tenant Created: $($tenantResponse.success)"
    $tenantId = $tenantResponse.data.company._id
    Write-Host "✅ Tenant ID: $tenantId"
    
} catch {
    Write-Host "❌ Tenant Creation Failed: $($_.Exception.Message)"
}
```

### 2.2 Create Test User
```powershell
$userBody = @{
    name = "Test Counselor"
    email = "counselor@testcenter.com"
    password = "Test@2026!"
    role = "counselor"
    companyId = $tenantId
    phone = "+1234567891"
    status = "active"
} | ConvertTo-Json

try {
    $userResponse = Invoke-RestMethod -Uri "$backendUrl/api/auth/register" -Method POST -ContentType "application/json" -Body $userBody
    Write-Host "✅ Test User Created: $($userResponse.success)"
    $userId = $userResponse.data.user._id
    Write-Host "✅ User ID: $userId"
    
} catch {
    Write-Host "❌ User Creation Failed: $($_.Exception.Message)"
}
```

## 3. USER ONBOARDING WORKFLOW

### 3.1 Login as Test User
```powershell
$testLogin = @{
    email = "counselor@testcenter.com"
    password = "Test@2026!"
} | ConvertTo-Json

try {
    $testResponse = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" -Method POST -ContentType "application/json" -Body $testLogin
    Write-Host "✅ Test User Login: $($testResponse.success)"
    $userToken = $testResponse.data.token
    $userHeaders = @{"Authorization"="Bearer $userToken"}
    
} catch {
    Write-Host "❌ Test User Login Failed: $($_.Exception.Message)"
}
```

### 3.2 Complete User Workflow
```powershell
# Step 1: Access Dashboard
try {
    $dashboardResponse = Invoke-RestMethod -Uri "$backendUrl/api/dashboard/stats" -Method GET -Headers $userHeaders
    Write-Host "✅ Dashboard Access: $($dashboardResponse.success)"
    Write-Host "✅ Leads Count: $($dashboardResponse.data.leadsCount)"
} catch {
    Write-Host "❌ Dashboard Access Failed: $($_.Exception.Message)"
}

# Step 2: Create Lead
$leadBody = @{
    name = "Student Test User"
    email = "student@test.com"
    mobile = "+1234567892"
    interestedFor = "Computer Science"
    courseLevel = "Bachelor"
    stream = "Technology"
    branchName = "Main Branch"
} | ConvertTo-Json

try {
    $leadResponse = Invoke-RestMethod -Uri "$backendUrl/api/leads" -Method POST -Headers $userHeaders -ContentType "application/json" -Body $leadBody
    Write-Host "✅ Lead Creation: $($leadResponse.success)"
    $studentLeadId = $leadResponse.data.lead._id
} catch {
    Write-Host "❌ Lead Creation Failed: $($_.Exception.Message)"
}

# Step 3: Create Follow-up
$follwupBody = @{
    leadId = $studentLeadId
    scheduledAt = (Get-Date).AddDays(1).ToString("yyyy-MM-ddTHH:mm:ss")
    type = "email"
    notes = "Initial follow-up with student"
    priority = "high"
} | ConvertTo-Json

try {
    $followupResponse = Invoke-RestMethod -Uri "$backendUrl/api/follow-ups" -Method POST -Headers $userHeaders -ContentType "application/json" -Body $follwupBody
    Write-Host "✅ Follow-up Creation: $($followupResponse.success)"
    $followUpId = $followupResponse.data.followUp._id
} catch {
    Write-Host "❌ Follow-up Creation Failed: $($_.Exception.Message)"
}

# Step 4: Complete Follow-up
$completeBody = @{completionNotes = "Successfully contacted student"} | ConvertTo-Json
try {
    $completeResponse = Invoke-RestMethod -Uri "$backendUrl/api/leads/$studentLeadId/followups/$followUpId/complete" -Method PATCH -Headers $userHeaders -ContentType "application/json" -Body $completeBody
    Write-Host "✅ Follow-up Completion: $($completeResponse.success)"
} catch {
    Write-Host "❌ Follow-up Completion Failed: $($_.Exception.Message)"
}
```

## 4. FRONTEND USER ONBOARDING

### 4.1 Browser Onboarding Test
```javascript
// Run this in browser console on live site
console.log('🚀 USER ONBOARDING TEST');

// Test registration flow
const registrationTest = async () => {
    try {
        // Fill registration form
        const nameInput = document.querySelector('input[name="name"], input[placeholder*="name"]');
        const emailInput = document.querySelector('input[name="email"], input[type="email"]');
        const passwordInput = document.querySelector('input[name="password"], input[type="password"]');
        
        if (nameInput && emailInput && passwordInput) {
            nameInput.value = 'Test User';
            emailInput.value = 'testuser@example.com';
            passwordInput.value = 'Test@2026!';
            
            console.log('✅ Registration form filled');
            console.log('📝 Submit registration to continue');
        } else {
            console.error('❌ Registration form not found');
        }
    } catch (error) {
        console.error('❌ Registration test failed:', error);
    }
};

// Test login flow
const loginTest = async () => {
    try {
        const emailInput = document.querySelector('input[name="email"], input[type="email"]');
        const passwordInput = document.querySelector('input[name="password"], input[type="password"]');
        const submitButton = document.querySelector('button[type="submit"]');
        
        if (emailInput && passwordInput && submitButton) {
            emailInput.value = 'counselor@testcenter.com';
            passwordInput.value = 'Test@2026!';
            
            console.log('✅ Login form filled');
            
            // Monitor successful login
            const observer = new MutationObserver(() => {
                if (window.location.href.includes('/dashboard')) {
                    console.log('✅ Login successful - redirected to dashboard');
                    observer.disconnect();
                    
                    // Test dashboard functionality
                    setTimeout(() => {
                        const createLeadButton = document.querySelector('[data-testid="create-lead"], .create-lead, button:contains("Create Lead")');
                        if (createLeadButton) {
                            console.log('✅ Create Lead button found');
                        } else {
                            console.warn('⚠️ Create Lead button not found');
                        }
                        
                        const leadsSection = document.querySelector('[href*="lead"], .lead-section');
                        if (leadsSection) {
                            console.log('✅ Leads section accessible');
                        } else {
                            console.warn('⚠️ Leads section not found');
                        }
                    }, 2000);
                }
            });
            
            observer.observe(document.body, { childList: true, subtree: true });
            
        } else {
            console.error('❌ Login form not found');
        }
    } catch (error) {
        console.error('❌ Login test failed:', error);
    }
};

// Run tests
registrationTest();
loginTest();
```

## 5. REAL USER ONBOARDING CHECKLIST

### 5.1 User Experience Validation
- [ ] Registration process is intuitive
- [ ] Login flow works smoothly
- [ ] Dashboard loads with relevant data
- [ ] Lead creation is straightforward
- [ ] Follow-up management is clear
- [ ] No confusing error messages
- [ ] Mobile experience is usable

### 5.2 Data Validation
- [ ] User data persists correctly
- [ ] Lead data saves properly
- [ ] Follow-up data tracks correctly
- [ ] No data loss during operations
- [ ] Tenant isolation works

### 5.3 Performance Validation
- [ ] Pages load within 3 seconds
- [ ] Forms submit quickly
- [ ] No loading spinners hang
- [ ] API responses are fast

## 6. ONBOARDING SUCCESS CRITERIA

✅ User Onboarding COMPLETE when:
- Test tenant created successfully
- Test user can register/login
- Complete workflow works end-to-end
- Frontend UI is intuitive
- No critical UX issues
- Data persists correctly

## 7. ONBOARDING ISSUES TRACKING

### 7.1 Common Issues to Monitor
- Registration failures
- Login problems
- Dashboard loading issues
- Lead creation errors
- Follow-up management problems
- Mobile usability issues

### 7.2 Issue Resolution Process
1. Document issue with screenshots
2. Reproduce issue consistently
3. Identify root cause
4. Fix minimal code changes
5. Test fix thoroughly
6. Deploy fix
7. Verify fix works

## 8. NEXT STEPS

After successful onboarding:
1. Onboard 1-2 real users
2. Monitor their experience
3. Collect feedback
4. Address any issues
5. Proceed to monitoring phase
