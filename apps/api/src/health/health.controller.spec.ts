import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns ok status with BayarenRek! display name', () => {
    const controller = new HealthController();
    const result = controller.check();

    expect(result.status).toBe('ok');
    expect(result.app).toBe('BayarenRek!');
    expect(typeof result.timestamp).toBe('string');
  });
});
