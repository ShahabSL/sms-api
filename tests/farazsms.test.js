jest.mock('axios');

const axios = require('axios');
const farazsms = require('../src/providers/farazsms');
const smsService = require('../src/services/smsService');

const API_KEY = 'test-farazsms-api-key';
const LINE_NUMBER = '3000123456';
const BASE_URL = 'https://api.iranpayamak.com';

describe('farazsms provider', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.FARAZSMS_API_KEY = API_KEY;
    process.env.FARAZSMS_LINE_NUMBER = LINE_NUMBER;
    process.env.FARAZSMS_NUMBER_FORMAT = 'english';
    process.env.FARAZSMS_BASE_URL = BASE_URL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('sendSimple', () => {
    it('sends a simple SMS and returns a success payload', async () => {
      axios.mockResolvedValue({
        data: {
          status: 'success',
          message: '',
          data: {
            id: 101,
            type: 'simple',
            status: 'in-queue'
          }
        }
      });

      const result = await farazsms.sendSimple(['09120000000'], 'Hello from Faraz SMS');

      expect(result.success).toBe(true);
      expect(result.data.messageId).toBe(101);
      expect(result.data.to).toEqual(['09120000000']);
      expect(result.data.from).toBe(LINE_NUMBER);
      expect(axios).toHaveBeenCalledTimes(1);
      expect(axios).toHaveBeenCalledWith({
        method: 'post',
        url: `${BASE_URL}/ws/v1/sms/simple`,
        headers: {
          'Api-Key': API_KEY,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        data: {
          text: 'Hello from Faraz SMS',
          recipients: ['09120000000'],
          line_number: LINE_NUMBER,
          number_format: 'english'
        }
      });
    });

    it('accepts a single recipient string', async () => {
      axios.mockResolvedValue({
        data: {
          status: 'success',
          message: '',
          data: { id: 102, status: 'sent' }
        }
      });

      const result = await farazsms.sendSimple('09120000000', 'Single recipient');

      expect(result.success).toBe(true);
      expect(axios.mock.calls[0][0].data.recipients).toEqual(['09120000000']);
    });

    it('returns a validation error when text is missing', async () => {
      const result = await farazsms.sendSimple(['09120000000'], '');

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.error).toMatch(/text is required/);
      expect(axios).not.toHaveBeenCalled();
    });

    it('returns a validation error when recipients are missing', async () => {
      const result = await farazsms.sendSimple([], 'Hello');

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.error).toMatch(/recipients are required/);
      expect(axios).not.toHaveBeenCalled();
    });

    it('returns an API error when Faraz SMS responds with status error', async () => {
      axios.mockResolvedValue({
        data: {
          status: 'error',
          message: 'Invalid line number',
          data: null
        }
      });

      const result = await farazsms.sendSimple(['09120000000'], 'Hello');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid line number');
      expect(result.statusCode).toBe(400);
    });

    it('returns an API error when the HTTP request fails', async () => {
      axios.mockRejectedValue({
        response: {
          status: 401,
          data: {
            status: 'error',
            message: 'Unauthorized'
          }
        }
      });

      const result = await farazsms.sendSimple(['09120000000'], 'Hello');

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(401);
      expect(result.error).toBe('Unauthorized');
    });
  });

  describe('sendPattern', () => {
    it('sends a pattern SMS with attributes', async () => {
      axios.mockResolvedValue({
        data: {
          status: 'success',
          message: '',
          data: {
            id: 202,
            type: 'pattern',
            status: 'sent'
          }
        }
      });

      const result = await farazsms.sendPattern(
        'PATTERN_CODE',
        '09120000000',
        { var1: 'val1' }
      );

      expect(result.success).toBe(true);
      expect(result.data.messageId).toBe(202);
      expect(axios).toHaveBeenCalledWith({
        method: 'post',
        url: `${BASE_URL}/ws/v1/sms/pattern`,
        headers: {
          'Api-Key': API_KEY,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        data: {
          code: 'PATTERN_CODE',
          recipient: '09120000000',
          attributes: { var1: 'val1' },
          line_number: LINE_NUMBER,
          number_format: 'english'
        }
      });
    });

    it('returns a validation error when the pattern code is missing', async () => {
      const result = await farazsms.sendPattern('', '09120000000', { var1: 'val1' });

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.error).toMatch(/code is required/);
      expect(axios).not.toHaveBeenCalled();
    });

    it('returns an API error when pattern sending fails', async () => {
      axios.mockRejectedValue({
        response: {
          status: 422,
          data: {
            status: 'error',
            message: 'The code field is invalid.'
          }
        }
      });

      const result = await farazsms.sendPattern('BAD_CODE', '09120000000', { var1: '1' });

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(422);
      expect(result.error).toBe('The code field is invalid.');
    });
  });

  describe('getBalance', () => {
    it('returns account credit on success', async () => {
      axios.mockResolvedValue({
        data: {
          status: 'success',
          message: null,
          data: {
            balanceAmount: 5000,
            balanceCount: 25,
            details: [{ count: 25, rate: 200, amount: 5000 }]
          }
        }
      });

      const result = await farazsms.getBalance();

      expect(result.success).toBe(true);
      expect(result.data.balanceAmount).toBe(5000);
      expect(axios).toHaveBeenCalledWith({
        method: 'get',
        url: `${BASE_URL}/ws/v1/account/balance`,
        headers: {
          'Api-Key': API_KEY,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        data: undefined
      });
    });
  });

  describe('configuration', () => {
    it('returns an error when the API key is not configured', async () => {
      delete process.env.FARAZSMS_API_KEY;

      const result = await farazsms.sendSimple(['09120000000'], 'Hello');

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/API key is not configured/);
      expect(axios).not.toHaveBeenCalled();
    });
  });
});

describe('smsService farazsms export', () => {
  it('exports the farazsms provider', () => {
    expect(smsService.farazsms).toBe(farazsms);
    expect(typeof smsService.farazsms.sendSimple).toBe('function');
    expect(typeof smsService.farazsms.sendPattern).toBe('function');
    expect(typeof smsService.farazsms.getBalance).toBe('function');
  });
});
