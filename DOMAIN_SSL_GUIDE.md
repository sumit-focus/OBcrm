# DOMAIN + SSL CONFIGURATION GUIDE

## 1. CUSTOM DOMAIN SETUP

### 1.1 Vercel Frontend Domain
1. Go to Vercel Dashboard → Your Project → Settings → Domains
2. Add custom domain: `your-domain.com`
3. Configure DNS records:
   ```
   A record: your-domain.com → 76.76.21.21
   A record: www.your-domain.com → 76.76.21.21
   CNAME: api.your-domain.com → your-backend-service.onrender.com
   ```

### 1.2 Render Backend Domain
1. Go to Render Dashboard → Your Service → Settings → Custom Domains
2. Add custom domain: `api.your-domain.com`
3. Configure DNS records:
   ```
   CNAME: api.your-domain.com → your-backend-service.onrender.com
   ```

## 2. SSL CERTIFICATE

### 2.1 Automatic SSL
- Vercel provides free SSL certificates
- Render provides free SSL certificates
- Certificates are automatically renewed

### 2.2 SSL Validation
- Certificate should be issued by Let's Encrypt or similar
- No expiration warnings
- No certificate chain errors

## 3. DNS PROPAGATION

### 3.1 DNS Records
```
Type: A
Name: @
Value: 76.76.21.21
TTL: 3600

Type: A  
Name: www
Value: 76.76.21.21
TTL: 3600

Type: CNAME
Name: api
Value: your-backend-service.onrender.com
TTL: 3600
```

### 3.2 Propagation Time
- DNS changes typically take 5-30 minutes
- SSL certificate provisioning takes 10-15 minutes
- Full propagation may take up to 24 hours

## 4. SECURITY CONFIGURATION

### 4.1 HTTPS Redirect
- Configure automatic HTTP → HTTPS redirect
- Ensure all resources use HTTPS
- No mixed content warnings

### 4.2 Security Headers
```
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
```

## 5. TESTING PROCEDURE

### 5.1 Browser Testing
1. Open `https://your-domain.com`
2. Check for SSL certificate (padlock icon)
3. Verify no security warnings
4. Test all subdomains

### 5.2 Command Line Testing
Run `DOMAIN_SSL_VALIDATION.ps1` to verify:
- HTTPS accessibility
- SSL certificate validity
- Mixed content check
- DNS propagation
- Performance metrics

## 6. TROUBLESHOOTING

### 6.1 Common Issues
- **DNS not propagated**: Wait 24 hours, check DNS records
- **SSL certificate error**: Check certificate validity, reissue if needed
- **Mixed content**: Update HTTP resources to HTTPS
- **Redirect loops**: Check server configuration

### 6.2 Monitoring
- Monitor SSL certificate expiration
- Check domain renewal dates
- Monitor DNS resolution
- Track performance metrics

## 7. SUCCESS CRITERIA

✅ Domain is LIVE when:
- HTTPS works perfectly
- SSL certificate valid
- No security warnings
- All subdomains accessible
- Performance under 3 seconds
- Mobile responsive

## 8. MAINTENANCE

### 8.1 Ongoing Tasks
- Monitor SSL certificate expiration
- Renew domain registration
- Update DNS records if needed
- Monitor security headers

### 8.2 Backup Domains
- Keep backup domains ready
- Test failover procedures
- Monitor uptime
