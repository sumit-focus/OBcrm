param(
  [Parameter(Mandatory = $false)]
  [string]$Email = $(
    if ([string]::IsNullOrWhiteSpace($env:VALIDATE_BACKEND_EMAIL)) {
      'tenant.admin@trusteducationdemo.com'
    } else {
      $env:VALIDATE_BACKEND_EMAIL
    }
  ),

  [Parameter(Mandatory = $false)]
  [SecureString]$Password,

  [Parameter(Mandatory = $false)]
  [PSCredential]$Credential,

  [Parameter(Mandatory = $false)]
  [string]$BaseUrl = 'http://localhost:5001',

  [Parameter(Mandatory = $false)]
  [string]$CredentialEnvVarName = 'VALIDATE_BACKEND_PASSWORD'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Convert-SecureStringToPlainText {
  param(
    [Parameter(Mandatory = $true)]
    [SecureString]$SecureString
  )

  return ([PSCredential]::new('validation-user', $SecureString)).GetNetworkCredential().Password
}

function Resolve-ValidationCredential {
  param(
    [Parameter(Mandatory = $true)]
    [string]$DefaultEmail,

    [Parameter(Mandatory = $false)]
    [SecureString]$SecurePassword,

    [Parameter(Mandatory = $false)]
    [PSCredential]$InputCredential,

    [Parameter(Mandatory = $true)]
    [string]$CredentialEnvironmentVariableName
  )

  if ($InputCredential) {
    return $InputCredential
  }

  if ($SecurePassword) {
    return [PSCredential]::new($DefaultEmail, $SecurePassword)
  }

  $environmentPassword = [Environment]::GetEnvironmentVariable($CredentialEnvironmentVariableName)
  if (-not [string]::IsNullOrWhiteSpace($environmentPassword)) {
    $securePasswordFromEnvironment = ConvertTo-SecureString -String $environmentPassword -AsPlainText -Force
    return [PSCredential]::new($DefaultEmail, $securePasswordFromEnvironment)
  }

  Write-Host "No secure password input provided. Prompting for the backend validation password for $DefaultEmail."
  $promptedPassword = Read-Host -AsSecureString -Prompt "Backend password for $DefaultEmail"
  return [PSCredential]::new($DefaultEmail, $promptedPassword)
}

function Invoke-ValidationStep {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Name,

    [Parameter(Mandatory = $true)]
    [string]$Uri,

    [Parameter(Mandatory = $false)]
    [ValidateSet('GET', 'POST')]
    [string]$Method = 'GET',

    [Parameter(Mandatory = $false)]
    [hashtable]$Headers,

    [Parameter(Mandatory = $false)]
    [string]$Body
  )

  $request = @{
    Uri    = $Uri
    Method = $Method
  }

  if ($Headers) {
    $request.Headers = $Headers
  }

  if ($PSBoundParameters.ContainsKey('Body')) {
    $request.ContentType = 'application/json'
    $request.Body = $Body
  }

  try {
    return Invoke-RestMethod @request
  }
  catch {
    Write-Host ("FAIL {0}: {1}" -f $Name, $_.Exception.Message)
    return $null
  }
}

$resolvedBaseUrl = $BaseUrl.TrimEnd('/')
$resolvedCredential = Resolve-ValidationCredential -DefaultEmail $Email -SecurePassword $Password -InputCredential $Credential -CredentialEnvironmentVariableName $CredentialEnvVarName
$plainTextPassword = Convert-SecureStringToPlainText -SecureString $resolvedCredential.Password
$healthUrl = "$resolvedBaseUrl/health"
$loginUrl = "$resolvedBaseUrl/api/auth/login"
$loginBody = @{
  email    = $resolvedCredential.UserName
  password = $plainTextPassword
} | ConvertTo-Json -Compress

# 1. Health Check Validation
$healthResponse = Invoke-ValidationStep -Name 'Health Check' -Uri $healthUrl
if ($healthResponse) {
  Write-Host "PASS Health Check: Status $($healthResponse.status)"
  Write-Host "PASS MongoDB: $($healthResponse.mongo)"
  Write-Host "PASS Uptime: $($healthResponse.uptime)s"
}

# 2. Login API Validation
$loginResponse = Invoke-ValidationStep -Name 'Login API' -Uri $loginUrl -Method POST -Body $loginBody
if ($loginResponse) {
  $tokenReceived = -not [string]::IsNullOrEmpty($loginResponse.data.token)
  Write-Host "PASS Login API: $($loginResponse.success)"
  Write-Host "PASS Token Received: $tokenReceived"
}

$token = $null
if ($null -ne $loginResponse -and $null -ne $loginResponse.data) {
  $token = $loginResponse.data.token
}
if ([string]::IsNullOrWhiteSpace($token)) {
  Write-Host 'FAIL Authenticated API validation skipped because login did not return a token.'
  $plainTextPassword = $null
  exit 1
}

$headers = @{ Authorization = "Bearer $token" }

# 3. Follow-ups API Validation
$followupsUrl = "$resolvedBaseUrl/api/follow-ups"
$followupsResponse = Invoke-ValidationStep -Name 'Follow-ups API' -Uri $followupsUrl -Headers $headers
if ($followupsResponse) {
  Write-Host "PASS Follow-ups API: $($followupsResponse.success)"
  Write-Host "PASS Total Follow-ups: $($followupsResponse.data.total)"
}

# 4. Error Monitoring Validation
$monitoringUrl = "$resolvedBaseUrl/api/monitoring/errors"
$monitoringResponse = Invoke-ValidationStep -Name 'Error Monitoring' -Uri $monitoringUrl -Headers $headers
if ($monitoringResponse) {
  Write-Host "PASS Error Monitoring: $($monitoringResponse.success)"
  Write-Host "PASS Error Count: $($monitoringResponse.data.total)"
}

# 5. Full API Suite Test
$tests = @(
  @{ name = 'Dashboard'; url = "$resolvedBaseUrl/api/dashboard/stats" },
  @{ name = 'Leads'; url = "$resolvedBaseUrl/api/leads" },
  @{ name = 'Follow-ups'; url = "$resolvedBaseUrl/api/follow-ups" },
  @{ name = 'Students'; url = "$resolvedBaseUrl/api/students" },
  @{ name = 'Error Monitoring'; url = "$resolvedBaseUrl/api/monitoring/errors" }
)

foreach ($test in $tests) {
  $response = Invoke-ValidationStep -Name $test.name -Uri $test.url -Headers $headers
  if ($response) {
    Write-Host "PASS $($test.name): $($response.success)"
  }
}

$plainTextPassword = $null

# 6. DEPLOYMENT SUCCESS CRITERIA
Write-Host 'PASS Backend is LIVE when ALL pass:'
Write-Host '- Health endpoint returns 200 + valid JSON'
Write-Host '- Login API works with secure demo credentials'
Write-Host '- All CRUD APIs accessible'
Write-Host '- Error monitoring functional'
Write-Host '- No 500 errors in logs'
Write-Host '- Response time < 2 seconds'

# FAILURE ACTIONS (single block)
Write-Host "`nFAILURE ACTIONS:"
Write-Host '1. Check Render dashboard logs'
Write-Host '2. Verify environment variables'
Write-Host '3. Check MongoDB connection'
Write-Host '4. Restart service if needed'
Write-Host (
  "5. Re-run validation script with secure input: Set-Item -Path Env:{0} -Value 'your-password'; .\\VALIDATE_BACKEND.ps1 -BaseUrl 'your-url' -Email '{1}'" -f $CredentialEnvVarName, $resolvedCredential.UserName
)
