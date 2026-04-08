# FRONTEND DEPLOYMENT INSTRUCTIONS - VERCEL

## 1. VERIFICATION STEPS (Execute in Vercel Dashboard)

### 1.1 Check Repository Connection
- Navigate to: https://vercel.com/dashboard
- Verify: obcrms-bit/OBcrms repository connected
- Confirm: Branch is `release/production-launch`

### 1.2 Environment Variables Required
Set these in Vercel Environment Variables:

```
NEXT_PUBLIC_API_URL=https://your-backend-service.onrender.com/api
```

**IMPORTANT**: Use the LIVE backend URL from Render deployment

### 1.3 Deploy Actions
1. Switch to branch: `release/production-launch`
2. Click "Redeploy" or "Deploy"
3. Wait for deployment completion
4. Copy the live frontend URL

## 2. POST-DEPLOYMENT VALIDATION

### 2.1 Frontend Health Check
```bash
curl https://your-frontend-domain.vercel.app
```

Expected Response:
- Status 200
- HTML content with React app
- No 500/404 errors

### 2.2 API Connectivity Test
```bash
# Test that frontend can reach backend
curl https://your-frontend-domain.vercel.app/api/health
```

Expected Response:
- Should proxy to backend health endpoint
- Return same JSON as direct backend call

## 3. BROWSER VALIDATION

### 3.1 Load Frontend in Browser
1. Open: https://your-frontend-domain.vercel.app
2. Check:
   - Page loads without blank screen
   - No "Application error" messages
   - Login page appears
   - No console errors

### 3.2 Login Flow Test
1. Enter credentials: tenant.admin@trusteducationdemo.com / Trust@2026!
2. Click login
3. Expected:
   - Redirect to dashboard
   - No "Network Error"
   - Dashboard data loads

## 4. SUCCESS CRITERIA

✅ Frontend is LIVE when:
- Homepage loads successfully
- Login page accessible
- API calls reach production backend
- No localhost references in network tab
- Console shows no critical errors
- Responsive design works on mobile

## 5. TROUBLESHOOTING

### 5.1 Common Issues
- **API Errors**: Check NEXT_PUBLIC_API_URL in Vercel
- **Build Failures**: Check Vercel build logs
- **Blank Screen**: Check console for JavaScript errors
- **404 Errors**: Verify routing configuration

### 5.2 Log Monitoring
- Vercel Dashboard → Projects → Your Project → Logs
- Look for: "Build completed", "Function invoked", successful API calls

## 6. NEXT STEPS

Once frontend is validated:
1. Note the live frontend URL
2. Proceed to Phase 4: Live System Validation
3. Test full user workflow on live URLs
4. Validate cross-browser compatibility
