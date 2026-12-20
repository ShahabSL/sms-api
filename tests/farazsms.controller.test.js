jest.mock('../src/services/smsService');

const smsService = require('../src/services/smsService');
const smsController = require('../src/controllers/smsController');

function createResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };

  return res;
}

describe('Faraz SMS controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects a simple send when required fields are missing', async () => {
    const req = { body: { to: '09120000000' } };
    const res = createResponse();

    await smsController.sendFarazSMS(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(smsService.sendFarazSMS).not.toHaveBeenCalled();
  });

  it('returns provider data after a successful simple send', async () => {
    smsService.sendFarazSMS.mockResolvedValue({
      success: true,
      data: {
        messageId: 101,
        status: 'sent',
        to: ['09120000000'],
        from: '3000123456'
      }
    });

    const req = {
      body: {
        to: '09120000000',
        message: 'Hello'
      }
    };
    const res = createResponse();

    await smsController.sendFarazSMS(req, res);

    expect(smsService.sendFarazSMS).toHaveBeenCalledWith('09120000000', 'Hello', undefined, undefined);
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.messageId).toBe(101);
  });

  it('rejects a pattern send when the recipient is missing', async () => {
    const req = { body: { code: 'PATTERN_CODE' } };
    const res = createResponse();

    await smsController.sendFarazPatternSMS(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/code and recipient are required/);
    expect(smsService.sendFarazPatternSMS).not.toHaveBeenCalled();
  });

  it('returns provider errors from pattern sending', async () => {
    smsService.sendFarazPatternSMS.mockResolvedValue({
      success: false,
      error: 'The code field is invalid.',
      statusCode: 422
    });

    const req = {
      body: {
        code: 'BAD_CODE',
        recipient: '09120000000',
        attributes: { var1: '1' }
      }
    };
    const res = createResponse();

    await smsController.sendFarazPatternSMS(req, res);

    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({
      success: false,
      error: 'The code field is invalid.'
    });
  });
});
