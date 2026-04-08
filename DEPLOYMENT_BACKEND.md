# BACKEND DEPLOYMENT INSTRUCTIONS - RENDER

## 1. VERIFICATION STEPS (Execute in Render Dashboard)

### 1.1 Check Repository Connection
- Navigate to: https://dashboard.render.com
- Verify: obcrms-bit/OBcrms repository connected
- Confirm: Branch is `release/production-launch`

### 1.2 Environment Variables Required
Set these in Render Environment Variables:

```
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/trust-education-crm?retryWrites=true&w=majority
JWT_SECRET=<generated_base64_secret>
NODE_ENV=production
PORT=5001
FRONTEND_URL=https://your-frontend-domain.vercel.app
FRONTEND_URLS=https://your-frontend-domain.vercel.app,https://*.vercel.app
BACKEND_URL=https://your-backend-service.onrender.com
SOCKET_ORIGIN=https://your-frontend-domain.vercel.app
```

### 1.3 Deploy Actions
1. Switch to branch: `release/production-launch`
2. Click "Manual Deploy" 
3. Wait for deployment completion
4. Copy the live backend URL

## 2. POST-DEPLOYMENT VALIDATION

### 2.1 Health Check
```bash
curl https://your-backend-service.onrender.com/health
```

Expected Response:
```json
{"status":"healthy","uptime":1234.567,"timestamp":"2026-04-05T10:30:00.000Z","mongo":"connected"}
```

### 2.2 API Validation
```bash
# Test login
curl -X POST https://your-backend-service.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"tenant.admin@trusteducationdemo.com","password":"Trust@2026!"}'

# Test follow-ups endpoint
curl -X GET https://your-backend-service.onrender.com/api/follow-ups \
  -H "Authorization: Bearer <token>"

# Test error monitoring
curl -X GET https://your-backend-service.onrender.com/api/monitoring/errors \
  -H "Authorization: Bearer <token>"
```

## 3. TROUBLESHOOTING

### 3.1 Common Issues
- **MongoDB Connection**: Check MONGO_URI format and credentials
- **Port Conflicts**: Ensure PORT=5001 in Render
- **CORS Issues**: Verify FRONTEND_URLS includes live domain
- **Build Failures**: Check logs in Render dashboard

### 3.2 Log Monitoring
- Render Dashboard → Services → Your Service → Logs
- Look for: "Server running on port", "MongoDB connected", "Swagger docs"

## 4. SUCCESS CRITERIA

✅ Backend is LIVE when:
- Health endpoint returns 200 + valid JSON
- Login API works with real credentials
- Follow-ups API returns data
- Error monitoring endpoint accessible
- No critical errors in logs
- Service status: "Live" in Render dashboard

## 5. NEXT STEPS

Once backend is validated:
1. Note the live backend URL
2. Proceed to Phase 3: Frontend Deployment
3. Update FRONTEND environment with backend URL
4. Validate full system integration
