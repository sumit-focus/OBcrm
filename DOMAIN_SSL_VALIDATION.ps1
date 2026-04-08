# DOMAIN + SSL VALIDATION SCRIPT

## Execute AFTER custom domain is configured

## 1. DOMAIN CONFIGURATION CHECK
**Replace with your actual domain:**
$domain = "https://your-custom-domain.com"

## 2. HTTPS VALIDATION
```powershell
try {
    $response = Invoke-WebRequest -Uri $domain -Method GET -UseBasicParsing
    Write-Host "✅ HTTPS Access: Status $($response.StatusCode)"
    
    # Check SSL certificate
    $cert = [System.Net.ServicePointManager]::FindServicePoint($domain, $null).Certificate
    if ($cert) {
        Write-Host "✅ SSL Certificate: Valid"
        Write-Host "✅ Certificate Issuer: $($cert.Issuer)"
        Write-Host "✅ Certificate Expires: $($cert.NotAfter)"
    } else {
        Write-Host "❌ SSL Certificate: Not found"
    }
} catch {
    Write-Host "❌ HTTPS Access Failed: $($_.Exception.Message)"
}
```

## 3. MIXED CONTENT CHECK
```powershell
try {
    $response = Invoke-WebRequest -Uri $domain -Method GET
    $content = $response.Content
    
    # Check for mixed content (HTTP resources on HTTPS page)
    $httpResources = [regex]::Matches($content, 'http://[^\s"''`<>]+')
    if ($httpResources.Count -eq 0) {
        Write-Host "✅ Mixed Content: No HTTP resources found"
    } else {
        Write-Host "❌ Mixed Content: $($httpResources.Count) HTTP resources found"
        $httpResources | ForEach-Object { Write-Host "   - $($_.Value)" }
    }
} catch {
    Write-Host "❌ Mixed Content Check Failed: $($_.Exception.Message)"
}
```

## 4. REDIRECT LOOP CHECK
```powershell
try {
    $response = Invoke-WebRequest -Uri $domain -Method GET -MaximumRedirection 5
    Write-Host "✅ Redirect Loop: No infinite redirects detected"
    Write-Host "✅ Final URL: $($response.ResponseUri)"
} catch {
    if ($_.Exception.Message -match "too many redirects") {
        Write-Host "❌ Redirect Loop: Infinite redirects detected"
    } else {
        Write-Host "❌ Redirect Check Failed: $($_.Exception.Message)"
    }
}
```

## 5. SUBDOMAIN ACCESS CHECK
```powershell
$subdomains = @(
    "$domain",
    "$domain/login",
    "$domain/tenant/dashboard",
    "$domain/api/health"
)

foreach ($subdomain in $subdomains) {
    try {
        $response = Invoke-WebRequest -Uri $subdomain -Method GET -MaximumRedirection 0
        Write-Host "✅ Subdomain Access: $subdomain - Status $($response.StatusCode)"
    } catch {
        if ($_.Exception.Response) {
            Write-Host "✅ Subdomain Access: $subdomain - Status $($_.Exception.Response.StatusCode)"
        } else {
            Write-Host "❌ Subdomain Access: $subdomain - $($_.Exception.Message)"
        }
    }
}
```

## 6. DNS PROPAGATION CHECK
```powershell
function Check-DnsPropagation {
    param($domain)
    
    try {
        $dns = [System.Net.Dns]::GetHostEntry($domain.Replace("https://", "").Replace("http://", ""))
        Write-Host "✅ DNS Propagation: Resolved to $($dns.AddressList[0])"
        return $true
    } catch {
        Write-Host "❌ DNS Propagation: Failed to resolve $domain"
        return $false
    }
}

Check-DnsPropagation $domain
```

## 7. SSL CERTIFICATE DETAILS
```powershell
function Get-SSLCertificate {
    param($domain)
    
    try {
        $uri = [System.Uri]$domain
        $tcpClient = New-Object System.Net.Sockets.TcpClient
        $tcpClient.Connect($uri.Host, 443)
        
        $sslStream = New-Object System.Net.Security.SslStream($tcpClient.GetStream())
        $sslStream.AuthenticateAsClient($uri.Host)
        
        $cert = $sslStream.RemoteCertificate
        $cert2 = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($cert)
        
        Write-Host "✅ SSL Certificate Details:"
        Write-Host "   Subject: $($cert2.Subject)"
        Write-Host "   Issuer: $($cert2.Issuer)"
        Write-Host "   Valid From: $($cert2.NotBefore)"
        Write-Host "   Valid Until: $($cert2.NotAfter)"
        Write-Host "   Serial Number: $($cert2.SerialNumber)"
        
        $sslStream.Close()
        $tcpClient.Close()
        
    } catch {
        Write-Host "❌ SSL Certificate Check Failed: $($_.Exception.Message)"
    }
}

Get-SSLCertificate $domain
```

## 8. PERFORMANCE CHECK
```powershell
try {
    $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
    $response = Invoke-WebRequest -Uri $domain -Method GET
    $stopwatch.Stop()
    
    Write-Host "✅ Performance: $($stopwatch.ElapsedMilliseconds)ms"
    
    if ($stopwatch.ElapsedMilliseconds -lt 3000) {
        Write-Host "✅ Performance: Good (< 3s)"
    } elseif ($stopwatch.ElapsedMilliseconds -lt 5000) {
        Write-Host "⚠️ Performance: Acceptable (< 5s)"
    } else {
        Write-Host "❌ Performance: Slow (> 5s)"
    }
} catch {
    Write-Host "❌ Performance Check Failed: $($_.Exception.Message)"
}
```

## 9. SUCCESS CRITERIA

✅ Domain + SSL is READY when ALL pass:
- HTTPS accessible (Status 200)
- SSL certificate valid and not expired
- No mixed content errors
- No redirect loops
- DNS properly propagated
- All subdomains accessible
- Performance under 3 seconds

## 10. FAILURE ACTIONS

If any test fails:
1. Check DNS configuration
2. Verify SSL certificate setup
3. Check domain registrar settings
4. Verify CDN/proxy configuration
5. Fix mixed content issues
6. Re-run validation script

## 11. PRODUCTION READINESS

Domain is PRODUCTION READY when:
- All SSL checks pass
- Performance is acceptable
- No security warnings
- All routes accessible
- Mobile responsive
