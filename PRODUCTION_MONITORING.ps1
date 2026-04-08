# PRODUCTION MONITORING DASHBOARD

## Real-time system health and performance monitoring

## 1. MONITORING SETUP

### 1.1 Backend Health Monitoring
```powershell
# Continuous health check script
function Start-HealthMonitoring {
    param($backendUrl, $intervalSeconds = 60)
    
    while ($true) {
        try {
            $response = Invoke-RestMethod -Uri "$backendUrl/api/health" -Method GET
            $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            
            $status = @{
                timestamp = $timestamp
                status = $response.status
                uptime = $response.uptime
                mongo = $response.mongo
                memory = $response.memory
                cpu = $response.cpu
            }
            
            Write-Host "✅ [$timestamp] Health: $($status.status) | Uptime: $($status.uptime)ms | MongoDB: $($status.mongo)"
            
            # Log to file
            $status | ConvertTo-Json | Out-File -FilePath "logs/health-monitor.log" -Append
            
        } catch {
            $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            $error = @{
                timestamp = $timestamp
                status = "ERROR"
                error = $_.Exception.Message
            }
            
            Write-Host "❌ [$timestamp] Health Check Failed: $($_.Exception.Message)"
            $error | ConvertTo-Json | Out-File -FilePath "logs/health-monitor.log" -Append
        }
        
        Start-Sleep $intervalSeconds
    }
}

# Start monitoring
Start-HealthMonitoring -backendUrl "https://your-backend-service.onrender.com"
```

### 1.2 Error Monitoring
```powershell
# Monitor error logs
function Start-ErrorMonitoring {
    param($backendUrl, $intervalSeconds = 300) # 5 minutes
    
    while ($true) {
        try {
            $token = "your-admin-token" # Get from login
            $headers = @{"Authorization"="Bearer $token"}
            
            $response = Invoke-RestMethod -Uri "$backendUrl/api/monitoring/errors" -Method GET -Headers $headers
            $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            
            $errorStats = @{
                timestamp = $timestamp
                total = $response.data.total
                recent = $response.data.recent
                byType = $response.data.byType
            }
            
            if ($errorStats.recent -gt 0) {
                Write-Host "⚠️ [$timestamp] Recent Errors: $($errorStats.recent)"
                $errorStats | ConvertTo-Json | Out-File -FilePath "logs/error-monitor.log" -Append
            } else {
                Write-Host "✅ [$timestamp] No Recent Errors"
            }
            
        } catch {
            Write-Host "❌ Error Monitoring Failed: $($_.Exception.Message)"
        }
        
        Start-Sleep $intervalSeconds
    }
}
```

### 1.3 Performance Monitoring
```powershell
# Monitor API response times
function Start-PerformanceMonitoring {
    param($backendUrl, $intervalSeconds = 300)
    
    $endpoints = @(
        "/api/health",
        "/api/auth/login",
        "/api/dashboard/stats",
        "/api/leads",
        "/api/follow-ups"
    )
    
    while ($true) {
        $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        $performanceData = @{
            timestamp = $timestamp
            endpoints = @()
        }
        
        foreach ($endpoint in $endpoints) {
            try {
                $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
                $response = Invoke-RestMethod -Uri "$backendUrl$endpoint" -Method GET
                $stopwatch.Stop()
                
                $perf = @{
                    endpoint = $endpoint
                    responseTime = $stopwatch.ElapsedMilliseconds
                    status = $response.success ? "SUCCESS" : "ERROR"
                }
                
                $performanceData.endpoints += $perf
                
                if ($perf.responseTime -gt 2000) {
                    Write-Host "⚠️ Slow Response: $endpoint - $($perf.responseTime)ms"
                }
                
            } catch {
                $perf = @{
                    endpoint = $endpoint
                    responseTime = 9999
                    status = "ERROR"
                    error = $_.Exception.Message
                }
                
                $performanceData.endpoints += $perf
                Write-Host "❌ Endpoint Error: $endpoint - $($_.Exception.Message)"
            }
        }
        
        $performanceData | ConvertTo-Json | Out-File -FilePath "logs/performance-monitor.log" -Append
        Start-Sleep $intervalSeconds
    }
}
```

## 2. LOG ANALYSIS

### 2.1 Error Log Analysis
```powershell
function Analyze-ErrorLogs {
    param($logPath = "logs/errors.json")
    
    if (-not (Test-Path $logPath)) {
        Write-Host "No error logs found"
        return
    }
    
    $errors = Get-Content $logPath | ConvertFrom-Json
    $now = Get-Date
    $last24h = $now.AddHours(-24)
    
    $recentErrors = $errors | Where-Object { [DateTime]$_.timestamp -gt $last24h }
    $errorsByType = $recentErrors | Group-Object type | Sort-Object Count -Descending
    $errorsByHour = $recentErrors | Group-Object { [DateTime]$_.timestamp.Hour } | Sort-Object Name
    
    Write-Host "📊 ERROR ANALYSIS (Last 24 Hours)"
    Write-Host "Total Errors: $($recentErrors.Count)"
    Write-Host ""
    Write-Host "By Type:"
    $errorsByType | ForEach-Object {
        Write-Host "  $($_.Name): $($_.Count)"
    }
    Write-Host ""
    Write-Host "By Hour:"
    $errorsByHour | ForEach-Object {
        Write-Host "  $($_.Name):00 - $($_.Count) errors"
    }
}
```

### 2.2 Performance Analysis
```powershell
function Analyze-PerformanceLogs {
    param($logPath = "logs/performance-monitor.log")
    
    if (-not (Test-Path $logPath)) {
        Write-Host "No performance logs found"
        return
    }
    
    $logs = Get-Content $logPath | ConvertFrom-Json
    $last24h = $logs | Where-Object { [DateTime]$_.timestamp -gt (Get-Date).AddHours(-24) }
    
    $endpointStats = @{}
    
    foreach ($log in $last24h) {
        foreach ($endpoint in $log.endpoints) {
            if (-not $endpointStats.ContainsKey($endpoint.endpoint)) {
                $endpointStats[$endpoint.endpoint] = @{
                    totalRequests = 0
                    totalResponseTime = 0
                    errors = 0
                    avgResponseTime = 0
                }
            }
            
            $stats = $endpointStats[$endpoint.endpoint]
            $stats.totalRequests++
            $stats.totalResponseTime += $endpoint.responseTime
            if ($endpoint.status -eq "ERROR") {
                $stats.errors++
            }
        }
    }
    
    # Calculate averages
    foreach ($key in $endpointStats.Keys) {
        $stats = $endpointStats[$key]
        $stats.avgResponseTime = [math]::Round($stats.totalResponseTime / $stats.totalRequests, 2)
    }
    
    Write-Host "📊 PERFORMANCE ANALYSIS (Last 24 Hours)"
    Write-Host ""
    
    $endpointStats.GetEnumerator() | Sort-Object { $_.Value.avgResponseTime } -Descending | ForEach-Object {
        $endpoint = $_.Key
        $stats = $_.Value
        $errorRate = if ($stats.totalRequests -gt 0) { [math]::Round(($stats.errors / $stats.totalRequests) * 100, 2) } else { 0 }
        
        Write-Host "Endpoint: $endpoint"
        Write-Host "  Requests: $($stats.totalRequests)"
        Write-Host "  Avg Response: $($stats.avgResponseTime)ms"
        Write-Host "  Error Rate: $errorRate%"
        Write-Host ""
    }
}
```

## 3. ALERTING SYSTEM

### 3.1 Alert Configuration
```powershell
# Alert thresholds
$alertThresholds = @{
    errorRate = 5 # 5% error rate
    responseTime = 3000 # 3 seconds
    downtimeMinutes = 5 # 5 minutes downtime
    memoryUsage = 80 # 80% memory usage
    cpuUsage = 80 # 80% CPU usage
}

# Alert function
function Send-Alert {
    param($message, $severity = "WARNING")
    
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $alert = @{
        timestamp = $timestamp
        severity = $severity
        message = $message
    }
    
    # Log alert
    $alert | ConvertTo-Json | Out-File -FilePath "logs/alerts.log" -Append
    
    # Send notification (implement your preferred notification method)
    Write-Host "🚨 ALERT [$severity] $message"
    
    # Example: Send to Slack, email, or monitoring service
    # Send-SlackMessage -Message $message -Channel "#alerts"
}
```

### 3.2 Automated Health Checks
```powershell
function Start-HealthAlerts {
    param($backendUrl, $intervalSeconds = 60)
    
    $consecutiveErrors = 0
    $lastHealthyTime = Get-Date
    
    while ($true) {
        try {
            $response = Invoke-RestMethod -Uri "$backendUrl/api/health" -Method GET
            
            if ($response.status -eq "healthy") {
                $consecutiveErrors = 0
                $lastHealthyTime = Get-Date
                
                # Check performance metrics
                if ($response.memory -gt $alertThresholds.memoryUsage) {
                    Send-Alert -Message "High memory usage: $($response.memory)%" -severity "WARNING"
                }
                
                if ($response.cpu -gt $alertThresholds.cpuUsage) {
                    Send-Alert -Message "High CPU usage: $($response.cpu)%" -severity "WARNING"
                }
                
            } else {
                $consecutiveErrors++
                Send-Alert -Message "Unhealthy status: $($response.status)" -severity "ERROR"
            }
            
        } catch {
            $consecutiveErrors++
            $downtime = (Get-Date) - $lastHealthyTime
            
            if ($consecutiveErrors -eq 1) {
                Send-Alert -Message "Service down: $($_.Exception.Message)" -severity "CRITICAL"
            } elseif ($downtime.TotalMinutes -gt $alertThresholds.downtimeMinutes) {
                Send-Alert -Message "Service down for $($downtime.TotalMinutes) minutes" -severity "CRITICAL"
            }
        }
        
        Start-Sleep $intervalSeconds
    }
}
```

## 4. MONITORING DASHBOARD

### 4.1 Real-time Dashboard
```powershell
function Show-MonitoringDashboard {
    param($backendUrl)
    
    while ($true) {
        Clear-Host
        
        Write-Host "🚀 CRM SYSTEM MONITORING DASHBOARD" -ForegroundColor Green
        Write-Host "======================================" -ForegroundColor Green
        Write-Host ""
        
        # Health Status
        try {
            $health = Invoke-RestMethod -Uri "$backendUrl/api/health" -Method GET
            Write-Host "🟢 HEALTH: $($health.status.ToUpper())" -ForegroundColor Green
            Write-Host "   Uptime: $($health.uptime)ms"
            Write-Host "   MongoDB: $($health.mongo)"
            Write-Host "   Memory: $($health.memory)%"
            Write-Host "   CPU: $($health.cpu)%"
        } catch {
            Write-Host "🔴 HEALTH: DOWN" -ForegroundColor Red
            Write-Host "   Error: $($_.Exception.Message)"
        }
        
        Write-Host ""
        
        # Error Status
        try {
            $token = "your-admin-token"
            $headers = @{"Authorization"="Bearer $token"}
            $errors = Invoke-RestMethod -Uri "$backendUrl/api/monitoring/errors" -Method GET -Headers $headers
            Write-Host "📊 ERRORS: $($errors.data.total) total, $($errors.data.recent) recent" -ForegroundColor $(if ($errors.data.recent -gt 0) {"Yellow"} else {"Green"})
        } catch {
            Write-Host "📊 ERRORS: Unable to fetch" -ForegroundColor Yellow
        }
        
        Write-Host ""
        
        # Recent Activity
        $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Write-Host "🕐 LAST UPDATE: $timestamp"
        Write-Host ""
        
        Write-Host "Press Ctrl+C to exit monitoring"
        
        Start-Sleep 30
    }
}
```

## 5. LOG RETENTION

### 5.1 Log Cleanup
```powershell
function Start-LogCleanup {
    param($logDir = "logs", $retentionDays = 30)
    
    while ($true) {
        $cutoffDate = (Get-Date).AddDays(-$retentionDays)
        
        Get-ChildItem $logDir -Filter "*.log" | ForEach-Object {
            if ($_.LastWriteTime -lt $cutoffDate) {
                Remove-Item $_.FullName -Force
                Write-Host "🗑️ Deleted old log: $($_.Name)"
            }
        }
        
        # Run daily
        Start-Sleep (24 * 60 * 60)
    }
}
```

## 6. MONITORING SUCCESS CRITERIA

✅ Monitoring COMPLETE when:
- Health checks running continuously
- Error tracking active
- Performance metrics collected
- Alert system functional
- Log analysis working
- Dashboard displaying real-time data

## 7. NEXT STEPS

After monitoring is active:
1. Monitor system for 24 hours
2. Analyze initial data
3. Set up alert notifications
4. Create monitoring reports
5. Proceed to stability phase
