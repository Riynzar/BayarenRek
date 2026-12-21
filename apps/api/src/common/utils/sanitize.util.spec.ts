import { plainToInstance } from 'class-transformer';
import { SanitizeText, stripHtml } from './sanitize.util';

class SampleDto {
  @SanitizeText()
  title!: unknown;
}

describe('sanitize.util', () => {
  it('strips HTML tags and trims strings while preserving non-strings', () => {
    expect(stripHtml('  <b>Halo</b> <script>x</script> rek  ')).toBe('Halo x rek');

    const strInstance = plainToInstance(SampleDto, { title: ' <i>Sate</i> ' });
    expect(strInstance.title).toBe('Sate');

    const numInstance = plainToInstance(SampleDto, { title: 123 });
    expect(numInstance.title).toBe(123);
  });
});
