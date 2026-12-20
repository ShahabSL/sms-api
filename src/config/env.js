require('dotenv').config();

module.exports = {
  PORT: process.env.HTTP_PORT || 3000,
  JWT_SECRET: process.env.JWT_SECRET,
  DEMO_USER: process.env.DEMO_USER,
  DEMO_PASSWORD: process.env.DEMO_PASSWORD,
  
  // VoIP Innovations
  VI_API_URL: process.env.VI_API_URL || 'https://backoffice.voipinnovations.com/Services/APIService.asmx',
  VI_API_USERNAME: process.env.VI_API_USERNAME,
  VI_API_PASSWORD: process.env.VI_API_PASSWORD,
  
  // BulkVS
  BULKVS_AUTH_TOKEN: process.env.BULKVS_AUTH_TOKEN,
  BULKVS_FROM_NUMBER: process.env.BULKVS_FROM_NUMBER,

  // Faraz SMS
  FARAZSMS_API_KEY: process.env.FARAZSMS_API_KEY,
  FARAZSMS_LINE_NUMBER: process.env.FARAZSMS_LINE_NUMBER,
  FARAZSMS_NUMBER_FORMAT: process.env.FARAZSMS_NUMBER_FORMAT || 'english',
  FARAZSMS_BASE_URL: process.env.FARAZSMS_BASE_URL || 'https://api.iranpayamak.com'
};