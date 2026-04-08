const axios = require('axios');

async function testLeadCreation() {
  try {
    // Login first
    const loginResponse = await axios.post('http://localhost:5001/api/auth/login', {
      email: 'tenant.admin@trusteducationdemo.com',
      password: 'Trust@2026!'
    });
    
    const token = loginResponse.data.data.token;
    const headers = { Authorization: `Bearer ${token}` };
    
    // Test different payload variations
    const testPayloads = [
      {
        name: 'Test Lead User',
        email: 'test@example.com',
        mobile: '+1234567890',
        interestedFor: 'Business Management',
        courseLevel: 'Bachelors',
        stream: 'Management',
        branchName: 'Head Office'
      },
      {
        firstName: 'Test',
        lastName: 'Lead',
        email: 'test2@example.com',
        mobile: '+1234567891',
        interestedFor: 'Business Management',
        courseLevel: 'Bachelors',
        stream: 'Management',
        branchName: 'Head Office'
      },
      {
        name: 'Test Lead User',
        firstName: 'Test',
        lastName: 'Lead',
        email: 'test3@example.com',
        mobile: '+1234567892',
        interestedFor: 'Business Management',
        courseLevel: 'Bachelors',
        stream: 'Management',
        branchName: 'Head Office'
      }
    ];
    
    for (let i = 0; i < testPayloads.length; i++) {
      console.log(`\n=== Test Payload ${i + 1} ===`);
      console.log(JSON.stringify(testPayloads[i], null, 2));
      
      try {
        const response = await axios.post('http://localhost:5001/api/leads', testPayloads[i], { headers });
        console.log('✅ SUCCESS:', response.data.success);
        if (response.data.success) {
          console.log('Lead ID:', response.data.data.data._id);
        }
      } catch (error) {
        console.log('❌ FAILED:', error.response?.data?.message || error.message);
        console.log('Status:', error.response?.status);
      }
    }
    
  } catch (error) {
    console.error('Login failed:', error.message);
  }
}

testLeadCreation();
