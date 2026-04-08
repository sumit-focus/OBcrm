# USER FEEDBACK COLLECTION SYSTEM

## Monitor real user experience and collect feedback

## 1. FEEDBACK COLLECTION ENDPOINTS

### 1.1 Add Feedback API Endpoint (Backend)
```javascript
// Add to monitoring.controller.js
exports.collectFeedback = async (req, res) => {
    try {
        const { type, rating, comment, page, userAgent, timestamp } = req.body;
        const companyId = req.companyId;
        const userId = req.user._id;
        
        const feedback = {
            type, // 'bug', 'feature', 'ux', 'performance'
            rating, // 1-5 stars
            comment,
            page,
            userAgent,
            timestamp: timestamp || new Date(),
            companyId,
            userId,
            status: 'new'
        };
        
        // Save feedback to database or log file
        logger.info('User feedback received', { feedback });
        
        res.json({
            success: true,
            message: 'Feedback collected successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to collect feedback',
            error: error.message
        });
    }
};
```

### 1.2 Add Feedback Route
```javascript
// Add to monitoring.routes.js
router.post('/feedback', monitoringController.collectFeedback);
```

## 2. FRONTEND FEEDBACK WIDGET

### 2.1 Feedback Component
```typescript
// Frontend/components/FeedbackWidget.tsx
'use client';

import { useState } from 'react';

export default function FeedbackWidget() {
    const [isOpen, setIsOpen] = useState(false);
    const [type, setType] = useState('bug');
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const submitFeedback = async () => {
        try {
            const response = await fetch('/api/monitoring/feedback', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    type,
                    rating,
                    comment,
                    page: window.location.pathname,
                    userAgent: navigator.userAgent,
                    timestamp: new Date().toISOString()
                })
            });

            if (response.ok) {
                setSubmitted(true);
                setTimeout(() => {
                    setIsOpen(false);
                    setSubmitted(false);
                    setComment('');
                    setRating(5);
                }, 2000);
            }
        } catch (error) {
            console.error('Failed to submit feedback:', error);
        }
    };

    if (!isOpen) {
        return (
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-4 right-4 bg-blue-600 text-white rounded-full p-3 shadow-lg hover:bg-blue-700 z-50"
                title="Send feedback"
            >
                💬
            </button>
        );
    }

    return (
        <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-xl p-6 w-80 z-50">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Send Feedback</h3>
                <button
                    onClick={() => setIsOpen(false)}
                    className="text-gray-500 hover:text-gray-700"
                >
                    ✕
                </button>
            </div>

            {submitted ? (
                <div className="text-center py-4">
                    <div className="text-green-600 text-xl mb-2">✓</div>
                    <p className="text-gray-600">Thank you for your feedback!</p>
                </div>
            ) : (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1">Type</label>
                        <select
                            value={type}
                            onChange={(e) => setType(e.target.value)}
                            className="w-full border rounded px-3 py-2"
                        >
                            <option value="bug">Bug Report</option>
                            <option value="feature">Feature Request</option>
                            <option value="ux">UX Issue</option>
                            <option value="performance">Performance</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Rating</label>
                        <div className="flex space-x-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                    key={star}
                                    onClick={() => setRating(star)}
                                    className={`text-2xl ${star <= rating ? 'text-yellow-400' : 'text-gray-300'}`}
                                >
                                    ★
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Comment</label>
                        <textarea
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            className="w-full border rounded px-3 py-2 h-24"
                            placeholder="Please describe your feedback..."
                        />
                    </div>

                    <button
                        onClick={submitFeedback}
                        className="w-full bg-blue-600 text-white rounded py-2 hover:bg-blue-700"
                    >
                        Send Feedback
                    </button>
                </div>
            )}
        </div>
    );
}
```

## 3. USER ONBOARDING METRICS

### 3.1 Track User Actions
```javascript
// Add to frontend for tracking
const trackUserAction = (action, data) => {
    fetch('/api/monitoring/track', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
            action,
            data,
            timestamp: new Date().toISOString(),
            page: window.location.pathname
        })
    });
};

// Track key user actions
trackUserAction('user_registered', { timestamp: new Date() });
trackUserAction('user_logged_in', { userId: 'user123' });
trackUserAction('lead_created', { leadId: 'lead456' });
trackUserAction('follow_up_created', { followUpId: 'follow789' });
```

### 3.2 Onboarding Completion Rate
```javascript
// Track onboarding progress
const onboardingSteps = [
    'profile_completed',
    'first_lead_created',
    'first_follow_up_created',
    'dashboard_explored'
];

const trackOnboardingProgress = (step) => {
    const completedSteps = JSON.parse(localStorage.getItem('onboarding_progress') || '[]');
    if (!completedSteps.includes(step)) {
        completedSteps.push(step);
        localStorage.setItem('onboarding_progress', JSON.stringify(completedSteps));
        
        trackUserAction('onboarding_step_completed', {
            step,
            progress: (completedSteps.length / onboardingSteps.length) * 100
        });
    }
};
```

## 4. FEEDBACK ANALYSIS

### 4.1 Feedback Summary Script
```powershell
# Analyze collected feedback
function Get-FeedbackSummary {
    param($backendUrl, $token)
    
    $headers = @{"Authorization"="Bearer $token"}
    
    try {
        $response = Invoke-RestMethod -Uri "$backendUrl/api/monitoring/feedback" -Method GET -Headers $headers
        $feedback = $response.data.feedback
        
        $summary = @{
            Total = $feedback.Count
            ByType = $feedback | Group-Object type | ForEach-Object { 
                @{ $_.Name = $_.Group.Count }
            }
            AverageRating = ($feedback | Measure-Object rating -Average).Average
            Recent = $feedback | Where-Object { 
                [DateTime]$_.timestamp -gt (Get-Date).AddDays(-7)
            } | Measure-Object | Select-Object -ExpandProperty Count
        }
        
        Write-Host "📊 FEEDBACK SUMMARY:"
        Write-Host "Total Feedback: $($summary.Total)"
        Write-Host "Average Rating: $($summary.AverageRating)/5"
        Write-Host "Last 7 Days: $($summary.Recent)"
        Write-Host "By Type:"
        $summary.ByType | ForEach-Object {
            Write-Host "  $($_.Name): $($_.Value)"
        }
        
    } catch {
        Write-Host "❌ Failed to get feedback: $($_.Exception.Message)"
    }
}
```

## 5. ONBOARDING SUCCESS METRICS

### 5.1 Key Performance Indicators
- **Registration Rate**: % of visitors who register
- **Activation Rate**: % of registered users who create first lead
- **Retention Rate**: % of users who return within 7 days
- **Completion Rate**: % of users who complete onboarding
- **Satisfaction Score**: Average feedback rating

### 5.2 Success Criteria
✅ Onboarding SUCCESS when:
- Registration rate > 20%
- Activation rate > 60%
- Retention rate > 40%
- Completion rate > 80%
- Satisfaction score > 4.0/5

## 6. ISSUE RESPONSE PROTOCOL

### 6.1 Priority Levels
- **Critical**: System crash, data loss, security issue
- **High**: Broken core functionality, UX blocker
- **Medium**: Confusing workflow, performance issue
- **Low**: Minor UI issue, enhancement request

### 6.2 Response Times
- **Critical**: 1 hour
- **High**: 4 hours
- **Medium**: 24 hours
- **Low**: 72 hours

## 7. CONTINUOUS IMPROVEMENT

### 7.1 Weekly Review
- Analyze feedback trends
- Identify common issues
- Prioritize fixes
- Update onboarding flow

### 7.2 Monthly Report
- User satisfaction metrics
- Onboarding completion rates
- Feature usage statistics
- Improvement recommendations
