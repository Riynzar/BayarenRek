import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { GlobalHttpExceptionFilter } from './http-exception.filter';

function createMockHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('GlobalHttpExceptionFilter (unit)', () => {
  const filter = new GlobalHttpExceptionFilter();

  it('formats string HttpException cleanly', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new HttpException('Custom error', HttpStatus.BAD_REQUEST), host);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Custom error',
      error: 'BAD_REQUEST',
    });
  });

  it('formats Multer LIMIT_FILE_SIZE as 413 Payload Too Large', () => {
    const { host, status, json } = createMockHost();
    filter.catch({ code: 'LIMIT_FILE_SIZE' }, host);
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 413, error: 'Payload Too Large' }),
    );
  });

  it('formats unexpected errors as 500 Internal Server Error', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new Error('boom'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500 }),
    );
  });
});
