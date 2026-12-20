const axios = require('axios');
require('../config/env');

const DEFAULT_BASE_URL = 'https://api.iranpayamak.com';
const DEFAULT_NUMBER_FORMAT = 'english';

/**
 * @typedef {Object} FarazSmsResult
 * @property {boolean} success
 * @property {Object} [data]
 * @property {string} [error]
 * @property {number} [statusCode]
 * @property {Object} [details]
 */

/**
 * Build request headers for the Faraz SMS web service.
 * Authentication uses the case-sensitive `Api-Key` header.
 *
 * @param {string} apiKey
 * @returns {{ 'Api-Key': string, 'Content-Type': string, Accept: string }}
 */
function buildHeaders(apiKey) {
  return {
    'Api-Key': apiKey,
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
}

/**
 * Resolve runtime configuration from environment variables.
 *
 * @returns {{ apiKey: string|undefined, lineNumber: string|undefined, numberFormat: string, baseUrl: string }}
 */
function getConfig() {
  return {
    apiKey: process.env.FARAZSMS_API_KEY,
    lineNumber: process.env.FARAZSMS_LINE_NUMBER,
    numberFormat: process.env.FARAZSMS_NUMBER_FORMAT || DEFAULT_NUMBER_FORMAT,
    baseUrl: (process.env.FARAZSMS_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '')
  };
}

/**
 * Normalize a recipient value into an array of phone numbers.
 *
 * @param {string|string[]} recipients
 * @returns {string[]}
 */
function normalizeRecipients(recipients) {
  if (Array.isArray(recipients)) {
    return recipients.map((value) => String(value).trim()).filter(Boolean);
  }

  if (recipients === undefined || recipients === null || recipients === '') {
    return [];
  }

  return [String(recipients).trim()].filter(Boolean);
}

/**
 * Map an Axios/API failure into the gateway result shape used by other providers.
 *
 * @param {Error & { response?: { status: number, data: any }, request?: any }} error
 * @param {string} fallbackMessage
 * @returns {FarazSmsResult}
 */
function mapRequestError(error, fallbackMessage) {
  if (error.response) {
    const responseData = error.response.data;
    let errorMessage = fallbackMessage;

    if (responseData && typeof responseData === 'object') {
      errorMessage = responseData.message || `Faraz SMS API error: ${JSON.stringify(responseData)}`;
    } else if (responseData) {
      errorMessage = `Faraz SMS API error: ${JSON.stringify(responseData)}`;
    }

    return {
      success: false,
      error: errorMessage,
      statusCode: error.response.status,
      details: responseData
    };
  }

  if (error.request) {
    return {
      success: false,
      error: 'No response received from Faraz SMS API',
      statusCode: 502
    };
  }

  return {
    success: false,
    error: error.message || fallbackMessage,
    statusCode: 500
  };
}

/**
 * Interpret a Faraz SMS JSON payload.
 *
 * @param {any} payload
 * @returns {{ ok: boolean, error?: string }}
 */
function interpretApiPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid response from Faraz SMS API' };
  }

  if (payload.status === 'error') {
    return {
      ok: false,
      error: payload.message || 'Faraz SMS API returned an error'
    };
  }

  return { ok: true };
}

/**
 * Perform an authenticated Faraz SMS HTTP request.
 *
 * @param {'get'|'post'} method
 * @param {string} path
 * @param {Object} [data]
 * @returns {Promise<import('axios').AxiosResponse>}
 */
async function request(method, path, data) {
  const config = getConfig();

  if (!config.apiKey) {
    const error = new Error('Faraz SMS API key is not configured');
    error.statusCode = 500;
    throw error;
  }

  return axios({
    method,
    url: `${config.baseUrl}${path}`,
    headers: buildHeaders(config.apiKey),
    data
  });
}

/**
 * Send a simple SMS through Faraz SMS.
 *
 * @param {string|string[]} recipients Recipient phone number(s) in `09xxxxxxxxx` format
 * @param {string} text Message body
 * @param {string} [lineNumber] Sender line; defaults to `FARAZSMS_LINE_NUMBER`
 * @param {string} [numberFormat] `english` or `persian`
 * @returns {Promise<FarazSmsResult>}
 */
async function sendSimple(recipients, text, lineNumber, numberFormat) {
  const config = getConfig();
  const toNumbers = normalizeRecipients(recipients);
  const fromLine = lineNumber || config.lineNumber;
  const format = numberFormat || config.numberFormat;

  if (!text) {
    return {
      success: false,
      error: 'Missing required fields: text is required',
      statusCode: 400
    };
  }

  if (toNumbers.length === 0) {
    return {
      success: false,
      error: 'Missing required fields: recipients are required',
      statusCode: 400
    };
  }

  if (!fromLine) {
    return {
      success: false,
      error: 'Missing required fields: line_number is required',
      statusCode: 400
    };
  }

  try {
    const response = await request('post', '/ws/v1/sms/simple', {
      text,
      recipients: toNumbers,
      line_number: fromLine,
      number_format: format
    });

    const payload = response.data;
    const interpreted = interpretApiPayload(payload);

    if (!interpreted.ok) {
      return {
        success: false,
        error: interpreted.error,
        statusCode: 400,
        details: payload
      };
    }

    const sendResult = payload.data || {};

    return {
      success: true,
      data: {
        messageId: sendResult.id || payload.id || 'unknown',
        status: sendResult.status || payload.status || 'sent',
        to: toNumbers,
        from: fromLine,
        timestamp: new Date().toISOString(),
        details: payload
      }
    };
  } catch (error) {
    console.error('Error sending SMS via Faraz SMS:', error.response ? error.response.data : error.message);

    if (error.statusCode && !error.response && !error.request) {
      return {
        success: false,
        error: error.message,
        statusCode: error.statusCode
      };
    }

    return mapRequestError(error, 'Failed to send SMS');
  }
}

/**
 * Send a pattern / OTP SMS through Faraz SMS.
 *
 * @param {string} code Pattern code
 * @param {string} recipient Recipient phone number in `09xxxxxxxxx` format
 * @param {Object<string, string>} [attributes] Pattern variable values
 * @param {string} [lineNumber] Sender line; defaults to `FARAZSMS_LINE_NUMBER`
 * @param {string} [numberFormat] `english` or `persian`
 * @returns {Promise<FarazSmsResult>}
 */
async function sendPattern(code, recipient, attributes, lineNumber, numberFormat) {
  const config = getConfig();
  const toNumber = recipient ? String(recipient).trim() : '';
  const fromLine = lineNumber || config.lineNumber;
  const format = numberFormat || config.numberFormat;
  const patternAttributes = attributes && typeof attributes === 'object' ? attributes : {};

  if (!code) {
    return {
      success: false,
      error: 'Missing required fields: code is required',
      statusCode: 400
    };
  }

  if (!toNumber) {
    return {
      success: false,
      error: 'Missing required fields: recipient is required',
      statusCode: 400
    };
  }

  if (!fromLine) {
    return {
      success: false,
      error: 'Missing required fields: line_number is required',
      statusCode: 400
    };
  }

  try {
    const response = await request('post', '/ws/v1/sms/pattern', {
      code,
      recipient: toNumber,
      attributes: patternAttributes,
      line_number: fromLine,
      number_format: format
    });

    const payload = response.data;
    const interpreted = interpretApiPayload(payload);

    if (!interpreted.ok) {
      return {
        success: false,
        error: interpreted.error,
        statusCode: 400,
        details: payload
      };
    }

    const sendResult = payload.data || {};

    return {
      success: true,
      data: {
        messageId: sendResult.id || payload.id || 'unknown',
        status: sendResult.status || payload.status || 'sent',
        to: [toNumber],
        from: fromLine,
        timestamp: new Date().toISOString(),
        details: payload
      }
    };
  } catch (error) {
    console.error('Error sending pattern SMS via Faraz SMS:', error.response ? error.response.data : error.message);

    if (error.statusCode && !error.response && !error.request) {
      return {
        success: false,
        error: error.message,
        statusCode: error.statusCode
      };
    }

    return mapRequestError(error, 'Failed to send pattern SMS');
  }
}

/**
 * Fetch Faraz SMS account balance / credit.
 *
 * @returns {Promise<FarazSmsResult>}
 */
async function getBalance() {
  try {
    const response = await request('get', '/ws/v1/account/balance');
    const payload = response.data;
    const interpreted = interpretApiPayload(payload);

    if (!interpreted.ok) {
      return {
        success: false,
        error: interpreted.error,
        statusCode: 400,
        details: payload
      };
    }

    return {
      success: true,
      data: payload.data || payload
    };
  } catch (error) {
    console.error('Error fetching Faraz SMS balance:', error.response ? error.response.data : error.message);

    if (error.statusCode && !error.response && !error.request) {
      return {
        success: false,
        error: error.message,
        statusCode: error.statusCode
      };
    }

    return mapRequestError(error, 'Failed to fetch Faraz SMS balance');
  }
}

/**
 * Official Faraz SMS provider.
 *
 * @type {{
 *   sendSimple: typeof sendSimple,
 *   sendPattern: typeof sendPattern,
 *   getBalance: typeof getBalance
 * }}
 */
const farazsms = {
  sendSimple,
  sendPattern,
  getBalance
};

module.exports = farazsms;
module.exports.farazsms = farazsms;
module.exports.sendSimple = sendSimple;
module.exports.sendPattern = sendPattern;
module.exports.getBalance = getBalance;
